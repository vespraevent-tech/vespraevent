/* Tests fonctionnels de l'isolation « préproduction » — 100 % en mémoire, aucun vrai service.
   Lancer :  FONC=<dossier netlify/functions> node --import ./enregistrer.mjs test.mjs                              */
import { panne, mode, reseau, fuites, instantane, reinitialiserMonde, journal, magasins, supa, r2, BROUILLON } from './monde.mjs';
import * as FB from './faux-blobs.mjs';
import { readdirSync, writeFileSync } from 'node:fs';

const FONC = process.env.FONC;
const F = 'file://' + FONC + '/';
const P = await import(F + '_preprod.mjs');
const S = await import(F + '_stockage.mjs');
const R = await import(F + '_r2.mjs');

const resultats = [];
let groupe = '';
let courant = null;
function ok(cond, msg, detail) {
  courant.verifs.push({ ok: !!cond, msg, detail: cond ? undefined : detail });
  if (!cond) courant.ok = false;
}
async function test(id, titre, fn) {
  courant = { id, groupe, titre, ok: true, verifs: [] };
  try { await fn(); } catch (e) { courant.ok = false; courant.verifs.push({ ok: false, msg: 'exception inattendue', detail: String(e && e.stack || e).split('\n').slice(0, 3).join(' | ') }); }
  resultats.push(courant);
  console.log((courant.ok ? 'OK    ' : 'ÉCHEC ') + id + '  ' + titre + (courant.ok ? '' : '\n        → ' + courant.verifs.filter((v) => !v.ok).map((v) => v.msg + (v.detail ? ' [' + v.detail + ']' : '')).join('\n        → ')));
}
async function leve(fn) { try { await fn(); return null; } catch (e) { return e; } }
const monter = () => { reinitialiserMonde(); delete process.env.STOCKAGE; };
const j = (x) => JSON.stringify(x);
const ecritures = () => journal.filter((x) => x.op !== 'get');
const horsTest = () => ecritures().filter((x) => !x.store.startsWith('pp--') && !x.store.startsWith('ppx--'));

async function semer() {
  const b = FB.getStore('vespra-admin-data');
  await b.setJSON('reservations/r1', { client: 'Réel 1' });
  await b.setJSON('reservations/r2', { client: 'Réel 2' });
  await b.setJSON('clients', { n: 1 });
  await FB.getStore('vespra-media').set('justificatifs/f1.pdf', 'PDF-REEL');
  journal.length = 0;
}

/* ════════ A. Détection de l'environnement ════════ */
groupe = 'A. Détection';
const ctx = (url, pub, extra = {}) => ({ context: { url, deploy: pub === undefined ? undefined : { published: pub, id: 'x' }, ...extra } });
const cas = [
  ['A1', 'domaine réel + version publiée → production', ctx('https://www.vespraevent.fr/api/x', true), 'production'],
  ['A2', 'domaine réel sans info de publication → production', ctx('https://www.vespraevent.fr/api/x'), 'production'],
  ['A3', 'domaine sans www → production', ctx('https://vespraevent.fr/'), 'production'],
  ['A4', 'adresse de brouillon + non publiée → preprod', ctx(BROUILLON + '/api/x', false), 'preprod'],
  ['A5', 'adresse de brouillon sans info de publication → preprod', ctx(BROUILLON + '/'), 'preprod'],
  ['A6', 'adresse de branche « branche--site.netlify.app » → preprod', ctx('https://ma-branche--vespra-event.netlify.app/'), 'preprod'],
  ['A7', 'aucun contexte Netlify → incertain', null, 'incertain'],
  ['A8', 'contexte sans adresse ni info de publication → incertain', { context: {} }, 'incertain'],
  ['A9', 'adresse inconnue sans info de publication → incertain', ctx('https://autre-site.exemple.org/'), 'incertain'],
  ['A10', 'adresse inconnue mais version publiée → production', ctx('https://vespra-event.netlify.app/', true), 'production'],
  ['A11', 'CONTRADICTION : domaine réel mais version non publiée → preprod (on isole)', ctx('https://www.vespraevent.fr/', false), 'preprod'],
  ['A12', 'CONTRADICTION : adresse de brouillon mais version « publiée » → preprod (on isole)', ctx(BROUILLON + '/', true), 'preprod'],
  ['A13', 'adresse illisible → incertain', ctx('pas une adresse'), 'incertain'],
  ['A14', 'lecture du contexte qui échoue (exception) → incertain', { get context() { throw new Error('boum'); } }, 'incertain'],
];
for (const [id, titre, c, attendu] of cas) await test(id, titre, async () => {
  if (c === null) delete globalThis.Netlify; else globalThis.Netlify = c;
  const e = P.etat();
  ok(e === attendu, 'état attendu ' + attendu, 'obtenu ' + e);
});

/* ════════ B. Stockage Netlify Blobs ════════ */
groupe = 'B. Blobs';
await test('B1', 'préprod : créer une fiche reste dans la surcouche', async () => {
  monter(); await semer(); mode('preprod'); const avant = instantane();
  const st = S.getStore('vespra-admin-data');
  await st.setJSON('reservations/nouvelle', { client: 'Test' });
  ok(j(await st.get('reservations/nouvelle', { type: 'json' })) === j({ client: 'Test' }), 'la fiche est relue');
  ok(instantane() === avant, 'données réelles inchangées');
  ok(horsTest().length === 0, 'aucune écriture hors stockages de test', j(horsTest()));
  ok(ecritures().every((x) => /^ppx?--/.test(x.store)), 'toutes les écritures visent pp--/ppx--');
});
await test('B2', 'préprod : modifier une fiche réelle ne touche pas la réelle', async () => {
  monter(); await semer(); mode('preprod'); const avant = instantane();
  const st = S.getStore('vespra-admin-data');
  await st.setJSON('reservations/r1', { client: 'MODIFIÉ' });
  ok((await st.get('reservations/r1', { type: 'json' })).client === 'MODIFIÉ', 'la modification est visible en préproduction');
  mode('production');
  ok((await S.getStore('vespra-admin-data').get('reservations/r1', { type: 'json' })).client === 'Réel 1', 'la production voit toujours la valeur d\'origine');
  ok(instantane() === avant, 'données réelles inchangées');
});
await test('B3', 'préprod : supprimer une fiche réelle ne la supprime pas', async () => {
  monter(); await semer(); mode('preprod'); const avant = instantane();
  const st = S.getStore('vespra-admin-data');
  await st.delete('reservations/r2');
  ok((await st.get('reservations/r2')) === null, 'la fiche semble supprimée en préproduction');
  ok(!(await st.list({ prefix: 'reservations/' })).blobs.some((b) => b.key === 'reservations/r2'), 'absente de la liste');
  ok(instantane() === avant, 'la fiche réelle existe toujours');
  ok(!ecritures().some((x) => x.op === 'delete' && x.store === 'vespra-admin-data'), 'aucune suppression visée sur le vrai stockage');
});
await test('B4', 'préprod : liste = réel + test − supprimé', async () => {
  monter(); await semer(); mode('preprod');
  const st = S.getStore('vespra-admin-data');
  await st.setJSON('reservations/zz', { a: 1 }); await st.delete('reservations/r1');
  const cles = (await st.list({ prefix: 'reservations/' })).blobs.map((b) => b.key);
  ok(j(cles) === j(['reservations/r2', 'reservations/zz']), 'liste attendue', j(cles));
});
await test('B5', 'préprod : onlyIfNew / onlyIfMatch (compteurs, fichier clients) fonctionnent sur copie', async () => {
  monter(); await semer(); mode('preprod'); const avant = instantane();
  const st = S.getStore('vespra-admin-data');
  ok((await st.setJSON('clients', { n: 9 }, { onlyIfNew: true })).modified === false, 'onlyIfNew refusé sur une fiche réelle existante');
  const lu = await st.getWithMetadata('clients', { type: 'json' });
  ok((await st.setJSON('clients', { n: 2 }, { onlyIfMatch: lu.etag })).modified === true, 'onlyIfMatch accepté avec l\'étiquette réelle');
  ok((await st.setJSON('clients', { n: 3 }, { onlyIfMatch: lu.etag })).modified === false, 'ancienne étiquette refusée ensuite');
  ok((await st.get('clients', { type: 'json' })).n === 2, 'valeur de test relue');
  /* même boucle que le compteur de factures de admin.mjs */
  for (let i = 0; i < 3; i++) {
    for (let essai = 0; essai < 6; essai++) {
      const a = await st.getWithMetadata('compteurs/facture/2026', { type: 'json', consistency: 'strong' });
      const v = (a && a.data && Number(a.data.n)) || 0;
      const e = a && a.etag ? await st.setJSON('compteurs/facture/2026', { n: v + 1 }, { onlyIfMatch: a.etag }) : await st.setJSON('compteurs/facture/2026', { n: v + 1 }, { onlyIfNew: true });
      if (e && e.modified === false) continue; break;
    }
  }
  ok((await st.get('compteurs/facture/2026', { type: 'json' })).n === 3, 'compteur de numérotation : 1, 2, 3');
  ok(instantane() === avant, 'données réelles inchangées');
});
await test('B6', 'préprod : recréer après suppression', async () => {
  monter(); await semer(); mode('preprod');
  const st = S.getStore('vespra-admin-data');
  await st.delete('reservations/r2'); await st.setJSON('reservations/r2', { client: 'Recréé' });
  ok((await st.get('reservations/r2', { type: 'json' })).client === 'Recréé', 'fiche recréée visible');
  ok((await st.list({ prefix: 'reservations/' })).blobs.some((b) => b.key === 'reservations/r2'), 'présente dans la liste');
});
await test('B7', 'préprod : deleteAll, getListIterator et list paginé REFUSÉS', async () => {
  monter(); await semer(); mode('preprod'); const avant = instantane();
  const st = S.getStore('vespra-admin-data');
  ok(!!(await leve(() => st.deleteAll())), 'deleteAll refusé');
  ok(!!(await leve(() => st.getListIterator({}))), 'getListIterator refusé');
  ok(!!(await leve(() => st.list({ paginate: true }))), 'list({paginate}) refusé');
  ok(!journal.some((x) => x.op === 'deleteAll'), 'aucun deleteAll n\'a atteint un stockage');
  ok(instantane() === avant, 'données réelles inchangées');
});
await test('B8', 'préprod : effacer la surcouche restaure la vue réelle', async () => {
  monter(); await semer(); mode('preprod'); const avant = instantane();
  const st = S.getStore('vespra-admin-data');
  await st.setJSON('reservations/r1', { client: 'X' }); await st.delete('reservations/r2'); await st.setJSON('reservations/n', {});
  const r = await P.effacerSurcouche();
  ok(r.fiches > 0, 'des fiches de test ont été effacées', j(r));
  ok((await st.get('reservations/r1', { type: 'json' })).client === 'Réel 1', 'r1 revient à la valeur réelle');
  ok((await st.get('reservations/r2', { type: 'json' })).client === 'Réel 2', 'r2 existe de nouveau');
  ok((await st.get('reservations/n')) === null, 'la fiche de test a disparu');
  ok(instantane() === avant, 'données réelles inchangées');
  ok(![...magasins.entries()].some(([n, m]) => /^ppx?--/.test(n) && m.size), 'plus aucune donnée de test');
});
await test('B9', 'incertain : toute écriture/suppression refusée, lecture permise', async () => {
  monter(); await semer(); mode('incertain'); const avant = instantane();
  const st = S.getStore('vespra-admin-data');
  ok(!!(await leve(() => st.setJSON('reservations/x', {}))), 'setJSON refusé');
  ok(!!(await leve(() => st.set('reservations/x', 'a'))), 'set refusé');
  ok(!!(await leve(() => st.setJSON('clients', {}, { onlyIfMatch: 'x' }))), 'écriture conditionnelle refusée');
  ok(!!(await leve(() => st.delete('reservations/r1'))), 'delete refusé');
  ok(!!(await leve(() => st.deleteAll())), 'deleteAll refusé');
  ok((await st.get('reservations/r1', { type: 'json' })).client === 'Réel 1', 'lecture permise');
  ok((await st.list({ prefix: 'reservations/' })).blobs.length === 2, 'liste permise');
  ok(ecritures().length === 0, 'aucune écriture dans aucun stockage', j(ecritures()));
  ok(instantane() === avant, 'données réelles inchangées');
});
await test('B10', 'production : écriture directe sur le vrai stockage, aucune surcouche', async () => {
  monter(); await semer(); mode('production');
  const st = S.getStore('vespra-admin-data');
  await st.setJSON('reservations/r3', { client: 'Vrai' }); await st.delete('reservations/r2');
  ok((await FB.getStore('vespra-admin-data').get('reservations/r3', { type: 'json' })).client === 'Vrai', 'écrit dans le vrai stockage');
  ok((await FB.getStore('vespra-admin-data').get('reservations/r2')) === null, 'supprimé dans le vrai stockage');
  ok(![...magasins.keys()].some((n) => /^ppx?--/.test(n)), 'aucun stockage de test créé');
  ok(journal.every((x) => x.store === 'vespra-admin-data'), 'aucune écriture ailleurs');
});

/* ════════ C. Production identique à AVANT (comparaison avec le code d'avant les modifications) ════════ */
groupe = 'C. Production identique';
const norm = (s) => String(s)
  .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g, '<uuid>')
  .replace(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z/g, '<date>')
  .replace(/\\u0000/g, '|').replace(/"e\d+"/g, '"<etag>"').replace(/X-Amz-[A-Za-z]+=[^&"]+/g, 'X-Amz=<x>')
  .replace(/"etag":"[^"]+"/g, '"etag":"<etag>"').replace(/"maj":"[^"]*"/g, '"maj":"<date>"').replace(/up\d+/g, '<up>');
async function scenario(dossier) {
  monter(); mode('production');
  const Sm = await import('file://' + dossier + '/_stockage.mjs');
  const Rm = await import('file://' + dossier + '/_r2.mjs');
  const sortie = [];
  const noter = (x) => sortie.push(norm(JSON.stringify(x, (k, v) => (v instanceof ArrayBuffer ? 'AB:' + Buffer.from(v).toString('latin1') : v instanceof Uint8Array ? 'U8:' + Buffer.from(v).toString('latin1') : v))));
  /* 1. Blobs seuls */
  const b = Sm.getStore('vespra-admin-data');
  noter(await b.setJSON('reservations/a', { x: 1 })); noter(await b.get('reservations/a', { type: 'json' }));
  const m1 = await b.getWithMetadata('reservations/a'); noter(m1 && m1.data);
  noter(await b.setJSON('reservations/a', { x: 2 }, { onlyIfNew: true }));
  noter(await b.setJSON('reservations/a', { x: 3 }, { onlyIfMatch: m1.etag })); noter(await b.setJSON('reservations/a', { x: 4 }, { onlyIfMatch: m1.etag }));
  noter(await b.list({ prefix: 'reservations/' })); await b.delete('reservations/a'); noter(await b.get('reservations/a'));
  /* 2. Supabase + répartition « hybride » */
  process.env.STOCKAGE = 'supabase';
  await Sm.basculer('hybride');
  const h = Sm.getStore('vespra-admin-data');
  await h.setJSON('produits/p1', { nom: 'P1' }); await h.setJSON('reservations/h1', { c: 1 }); await h.setJSON('textes/t', { a: 'b' });
  noter(await h.get('produits/p1', { type: 'json' })); noter(await h.get('reservations/h1', { type: 'json' }));
  noter(await h.list({})); noter(await h.list({ prefix: 'produits/' })); noter(await h.setJSON('produits/p1', { n: 2 }, { onlyIfNew: true }));
  await h.delete('produits/p1'); noter(await h.get('produits/p1'));
  await Sm.basculer('supabase');
  const s2 = Sm.getStore('vespra-admin-data'); await s2.setJSON('reservations/s1', { z: 1 }); noter(await s2.get('reservations/s1', { type: 'json' })); noter(await s2.list({ prefix: 'reservations/' }));
  delete process.env.STOCKAGE;
  /* 3. R2 : vidéos / photos */
  const st = Sm.getStore('videobooth');
  noter(await Rm.binEcrire(st, 'video/v1', Buffer.from('CONTENU-VIDEO-1234567890')));
  noter(await Rm.binLire(st, 'video/v1')); noter(await Rm.r2Existe('video/v1')); noter(await Rm.r2Taille('video/v1'));
  const pl = await Rm.r2Plage('video/v1', 'bytes=2-9', 'video/mp4'); noter([pl.status, pl.headers.get('content-range'), Buffer.from(await pl.arrayBuffer()).toString()]);
  noter(await Rm.r2Lister('video/'));
  noter(String(await Rm.r2LienTemporaire('video/v1', 600, 'a.mp4', 'video/mp4')));
  const id = await Rm.r2MultiDebut('site-medias/big.mp4', 'video/mp4'); const e1 = await Rm.r2MultiPart('site-medias/big.mp4', id, 1, Buffer.from('AAAA')); const e2 = await Rm.r2MultiPart('site-medias/big.mp4', id, 2, Buffer.from('BBBB'));
  noter(await Rm.r2MultiFin('site-medias/big.mp4', id, [{ n: 1, etag: e1 }, { n: 2, etag: e2 }])); noter(await Rm.binLire(st, 'site-medias/big.mp4'));
  await Rm.binSupprimer(st, 'video/v1'); noter(await Rm.binLire(st, 'video/v1')); noter(await Rm.r2Lister(''));
  /* 4. e-mail et API : traversent sans changement */
  noter(await (await fetch('https://api.resend.com/emails', { method: 'POST', headers: { a: 'b' }, body: '{"to":["x"]}' })).json());
  noter(await (await fetch('https://api.netlify.com/api/v1/purge', { method: 'POST', body: '{}' })).json());
  noter(await (await fetch('https://www.vespraevent.fr/', { method: 'POST', body: 'form-name=devis' })).text());
  return norm(JSON.stringify({ sortie, reseau: reseau.map((r) => [r.hote, r.methode, r.chemin, r.corps]), journal, etat: JSON.parse(instantane()) }));
}
let avantRes, apresRes;
await test('C1', 'scénario complet (Blobs, Supabase hybride/total, R2, e-mail, API) rejoué avec le code d\'AVANT', async () => {
  avantRes = await scenario(process.env.FONC_AVANT);
  ok(avantRes.length > 2000, 'le scénario a produit des traces', String(avantRes.length));
});
await test('C2', 'même scénario avec le code ACTUEL en production : résultats, requêtes réseau, écritures et états identiques', async () => {
  apresRes = await scenario(FONC);
  ok(apresRes === avantRes, 'traces identiques (résultats + requêtes + écritures + état final)',
    (() => { let i = 0; while (i < avantRes.length && avantRes[i] === apresRes[i]) i++; return 'divergence en ' + i + ' : AVANT «' + avantRes.slice(Math.max(0, i - 60), i + 120) + '» / APRÈS «' + apresRes.slice(Math.max(0, i - 60), i + 120) + '»'; })());
});
await test('C3', 'production : aucune requête supplémentaire ni surcouche dans le scénario', async () => {
  ok(!/pp--|ppx--|preprod\//.test(apresRes), 'aucune trace de pp--/ppx--/preprod/');
  ok(apresRes.length === avantRes.length, 'même volume de traces');
});

/* ════════ D. Supabase ════════ */
groupe = 'D. Supabase';
async function semerSupabase(hybride) {
  monter(); await semer();
  process.env.STOCKAGE = 'supabase';
  mode('production');
  const h = S.getStore('vespra-admin-data');
  await S.basculer(hybride ? 'hybride' : 'supabase');
  await h.setJSON('produits/p1', { nom: 'Produit réel' }); await h.setJSON('textes/accueil', { t: 'Texte réel' });
  if (!hybride) await h.setJSON('reservations/rs1', { c: 'réel' });
  journal.length = 0; reseau.length = 0;
}
for (const hybride of [true, false]) {
  const lib = hybride ? 'hybride' : 'tout-Supabase';
  await test('D' + (hybride ? '1' : '2'), 'préprod (' + lib + ') : créer/modifier/supprimer ne touche ni Supabase ni les vrais Blobs', async () => {
    await semerSupabase(hybride); mode('preprod'); const avant = instantane();
    const st = S.getStore('vespra-admin-data');
    await st.setJSON('produits/p2', { nom: 'Nouveau' }); await st.setJSON('produits/p1', { nom: 'Modifié' }); await st.delete('textes/accueil');
    await st.setJSON('reservations/rx', { c: 'test' }); await st.setJSON('catalogue/c1', { z: 1 }, { onlyIfNew: true });
    ok((await st.get('produits/p1', { type: 'json' })).nom === 'Modifié', 'modification visible');
    ok((await st.get('produits/p2', { type: 'json' })).nom === 'Nouveau', 'création visible');
    ok((await st.get('textes/accueil')) === null, 'suppression visible');
    const cles = (await st.list({ prefix: 'produits/' })).blobs.map((b) => b.key);
    ok(j(cles) === j(['produits/p1', 'produits/p2']), 'liste = réel + test', j(cles));
    ok(instantane() === avant, 'Supabase et Blobs réels inchangés');
    ok(fuites().length === 0, 'aucune écriture vers Supabase', j(fuites()));
    ok(horsTest().length === 0, 'aucune écriture Blobs hors test', j(horsTest()));
    ok(!reseau.some((r) => r.hote === 'sb.test' && r.methode !== 'GET' && !r.chemin.includes('kv_liste')), 'requêtes Supabase = lectures seulement');
    mode('production');
    ok((await S.getStore('vespra-admin-data').get('produits/p1', { type: 'json' })).nom === 'Produit réel', 'la production relit la valeur réelle');
  });
}
await test('D3', 'préprod : écriture Supabase directe (rest, basculer, migration) REFUSÉE', async () => {
  await semerSupabase(true); mode('preprod'); const avant = instantane(); reseau.length = 0;
  ok(!!(await leve(() => S._interne.rest('kv?on_conflict=store,key', { method: 'POST', body: { store: 'x', key: 'y', texte: 'z' } }))), 'rest POST refusé');
  ok(!!(await leve(() => S._interne.rest('kv?store=eq.vespra-admin-data&key=eq.produits/p1', { method: 'DELETE' }))), 'rest DELETE refusé');
  ok(!!(await leve(() => S._interne.rest('kv?store=eq.a&key=eq.b', { method: 'PATCH', body: { texte: 'q' } }))), 'rest PATCH refusé');
  ok(!!(await leve(() => S.basculer('supabase'))), 'basculer() (change l\'interrupteur de routage) refusé');
  ok(!!(await leve(() => new S._interne.StoreSupabase('vespra-admin-data').setJSON('produits/p1', { z: 1 }))), 'StoreSupabase direct refusé');
  ok(!!(await leve(() => new S._interne.StoreSupabase('vespra-admin-data').delete('produits/p1'))), 'StoreSupabase.delete direct refusé');
  ok(instantane() === avant, 'Supabase inchangé (y compris l\'interrupteur _system/routage)');
  ok(reseau.every((r) => r.hote !== 'sb.test' || r.methode === 'GET'), 'aucune requête d\'écriture n\'a atteint Supabase', j(reseau));
});
await test('D4', 'préprod : fetch direct vers Supabase (POST/PATCH/DELETE/PUT) bloqué ; lecture en lot rpc/kv_liste permise', async () => {
  await semerSupabase(true); mode('preprod'); const avant = instantane(); reseau.length = 0;
  for (const m of ['POST', 'PATCH', 'DELETE', 'PUT']) ok(!!(await leve(() => fetch('https://sb.test/rest/v1/kv?store=eq.vespra-admin-data', { method: m, body: '{}' }))), m + ' bloqué');
  ok(!!(await leve(() => fetch('https://sb.test/rest/v1/rpc/autre', { method: 'POST', body: '{}' }))), 'autre fonction rpc bloquée');
  const l = await fetch('https://sb.test/rest/v1/rpc/kv_liste', { method: 'POST', body: j({ p_store: 'vespra-admin-data', p_prefix: 'produits/', p_depart: 0, p_lot: 10 }) });
  ok(l.ok, 'rpc/kv_liste (lecture) permise');
  ok(instantane() === avant && fuites().length === 0, 'Supabase inchangé');
});
await test('D5', 'incertain : écritures Supabase et Blobs refusées', async () => {
  await semerSupabase(true); mode('incertain'); const avant = instantane(); reseau.length = 0;
  const st = S.getStore('vespra-admin-data');
  ok(!!(await leve(() => st.setJSON('produits/p9', {}))), 'écriture « site » refusée');
  ok(!!(await leve(() => st.setJSON('reservations/r9', {}))), 'écriture « client » refusée');
  ok(!!(await leve(() => st.delete('produits/p1'))), 'suppression refusée');
  ok(!!(await leve(() => S.basculer('supabase'))), 'basculer refusé');
  ok((await st.get('produits/p1', { type: 'json' })).nom === 'Produit réel', 'lecture permise');
  ok(instantane() === avant && fuites().length === 0 && ecritures().length === 0, 'rien n\'a été écrit nulle part');
});

/* ════════ E. Cloudflare R2 (photos, vidéos, fichiers) ════════ */
groupe = 'E. R2';
const buf = (s) => Buffer.from(s);
function semerR2() { monter(); r2.set('video/v1', { octets: buf('REEL-V1'), type: '' }); r2.set('site-medias/a.mp4', { octets: buf('SITE-A'), type: '' }); r2.set('chunk/x/0', { octets: buf('CH0'), type: '' }); r2.set('livre-or/audio1', { octets: buf('AUDIO'), type: '' }); reseau.length = 0; }
await test('E1', 'préprod : binEcrire écrit sous preprod/ uniquement', async () => {
  semerR2(); mode('preprod'); const avant = instantane(); const st = S.getStore('videobooth');
  const via = await R.binEcrire(st, 'video/v2', buf('NOUVELLE-VIDEO'));
  ok(via === 'r2', 'écrit via R2');
  ok(r2.has('preprod/video/v2') && !r2.has('video/v2'), 'présent sous preprod/, absent de l\'espace réel');
  ok(instantane() === avant, 'espace R2 réel inchangé');
  ok(fuites().length === 0, 'aucune écriture hors preprod/', j(fuites()));
});
await test('E2', 'préprod : lecture = copie de test d\'abord, puis fichier réel', async () => {
  semerR2(); mode('preprod'); const st = S.getStore('videobooth');
  await R.binEcrire(st, 'video/v2', buf('NOUVELLE'));
  ok(Buffer.from(await R.binLire(st, 'video/v2')).toString() === 'NOUVELLE', 'lit la copie de test');
  ok(Buffer.from(await R.binLire(st, 'video/v1')).toString() === 'REEL-V1', 'lit le fichier réel s\'il n\'y a pas de copie');
});
await test('E3', 'préprod : « remplacer » un fichier réel écrit une copie, le réel reste intact', async () => {
  semerR2(); mode('preprod'); const avant = instantane(); const st = S.getStore('videobooth');
  await R.binEcrire(st, 'video/v1', buf('REMPLACÉ'));
  ok(r2.get('video/v1').octets.toString() === 'REEL-V1', 'le fichier réel est intact');
  ok(Buffer.from(await R.binLire(st, 'video/v1')).toString() === 'REMPLACÉ', 'la préproduction voit le remplacement');
  ok(instantane() === avant && fuites().length === 0, 'rien d\'écrit côté réel');
});
await test('E4', 'préprod : supprimer ne supprime JAMAIS un fichier réel (binSupprimer, r2Delete, r2SupprimerPrefixe)', async () => {
  semerR2(); mode('preprod'); const avant = instantane(); const st = S.getStore('videobooth');
  await R.binSupprimer(st, 'video/v1'); await R.binSupprimer(st, 'site-medias/a.mp4');
  await R.r2Delete('chunk/x/0'); await R.r2SupprimerPrefixe('livre-or/');
  ok(instantane() === avant, 'les 4 fichiers réels existent toujours');
  ok(!reseau.some((r) => r.methode === 'DELETE' && !decodeURIComponent(r.chemin).startsWith('/vespra/preprod/')), 'aucune requête DELETE vers un fichier réel', j(reseau.filter((r) => r.methode === 'DELETE')));
  ok(!journal.some((x) => x.op === 'delete' && !/^ppx?--/.test(x.store)), 'aucune suppression sur les vrais stockages Blobs');
});
await test('E5', 'préprod : suppression d\'une copie de test = seule la copie disparaît', async () => {
  semerR2(); mode('preprod'); const st = S.getStore('videobooth');
  await R.binEcrire(st, 'video/v1', buf('COPIE')); ok(r2.has('preprod/video/v1'), 'copie créée');
  await R.binSupprimer(st, 'video/v1');
  ok(!r2.has('preprod/video/v1') && r2.has('video/v1'), 'copie supprimée, réel conservé');
  ok(Buffer.from(await R.binLire(st, 'video/v1')).toString() === 'REEL-V1', 'la lecture retombe sur le réel');
});
await test('E6', 'préprod : envoi en morceaux (grosses vidéos) sous preprod/', async () => {
  semerR2(); mode('preprod'); const avant = instantane();
  const id = await R.r2MultiDebut('site-medias/grosse.mp4', 'video/mp4');
  const e1 = await R.r2MultiPart('site-medias/grosse.mp4', id, 1, buf('AAAA')); const e2 = await R.r2MultiPart('site-medias/grosse.mp4', id, 2, buf('BBBB'));
  await R.r2MultiFin('site-medias/grosse.mp4', id, [{ n: 1, etag: e1 }, { n: 2, etag: e2 }]);
  ok(r2.get('preprod/site-medias/grosse.mp4') && r2.get('preprod/site-medias/grosse.mp4').octets.toString() === 'AAAABBBB', 'assemblé sous preprod/');
  ok(!r2.has('site-medias/grosse.mp4') && instantane() === avant && fuites().length === 0, 'rien côté réel');
});
await test('E7', 'préprod : lecture par plage, liste, taille, lien temporaire', async () => {
  semerR2(); mode('preprod'); const st = S.getStore('videobooth');
  await R.binEcrire(st, 'video/v9', buf('0123456789'));
  const p1 = await R.r2Plage('video/v9', 'bytes=2-5', 'video/mp4'); ok(Buffer.from(await p1.arrayBuffer()).toString() === '2345', 'plage sur copie de test');
  const p2 = await R.r2Plage('video/v1', 'bytes=0-3', 'video/mp4'); ok(Buffer.from(await p2.arrayBuffer()).toString() === 'REEL', 'plage sur fichier réel');
  ok(j(await R.r2Lister('video/')) === j(['video/v1', 'video/v9']), 'liste = réel + test sans le préfixe preprod/', j(await R.r2Lister('video/')));
  ok((await R.r2Taille('video/v9')) === 10, 'taille de la copie de test');
  ok(decodeURIComponent(await R.r2LienTemporaire('video/v9')).includes('/vespra/preprod/video/v9'), 'lien temporaire vers la copie de test');
  ok(!decodeURIComponent(await R.r2LienTemporaire('video/v1')).includes('/preprod/'), 'lien temporaire vers le fichier réel (lecture)');
});
await test('E8', 'préprod : effacer les fichiers de test ne touche que preprod/', async () => {
  semerR2(); mode('preprod'); const avant = instantane(); const st = S.getStore('videobooth');
  await R.binEcrire(st, 'video/v2', buf('T')); await R.binEcrire(st, 'site-medias/t.webp', buf('T'));
  const n = await R.r2EffacerPreprod();
  ok(n === 2 && ![...r2.keys()].some((k) => k.startsWith('preprod/')), 'copies de test effacées', String(n));
  ok(instantane() === avant, 'fichiers réels intacts');
});
await test('E9', 'préprod : si R2 refuse l\'écriture, le repli sur Blobs reste isolé (surcouche)', async () => {
  semerR2(); mode('preprod'); const avant = instantane(); const st = S.getStore('videobooth');
  panne.r2 = true;
  try {
    const via = await R.binEcrire(st, 'video/zz', buf('X'));
    ok(via === 'blobs', 'repli sur Blobs', via);
    ok(journal.some((x) => x.store === 'pp--videobooth' && x.key === 'video/zz'), 'écrit dans pp--videobooth');
    ok(horsTest().length === 0, 'aucune écriture dans un vrai stockage', j(horsTest()));
    ok(Buffer.from(await R.binLire(st, 'video/zz')).toString('latin1') === 'X', 'relu depuis la surcouche');
  } finally { panne.r2 = false; }
  ok(instantane() === avant, 'rien de réel modifié');
});
await test('E10', 'incertain : écritures R2 (put, multi, delete, binEcrire) refusées, lectures permises', async () => {
  semerR2(); mode('incertain'); const avant = instantane(); const st = S.getStore('videobooth');
  ok(!!(await leve(() => R.r2Put('video/n', buf('x')))), 'r2Put refusé');
  ok(!!(await leve(() => R.r2Delete('video/v1'))), 'r2Delete refusé');
  ok(!!(await leve(() => R.binEcrire(st, 'video/n', buf('x')))), 'binEcrire refusé');
  ok(!!(await leve(() => R.r2MultiDebut('site-medias/x.mp4', 'video/mp4'))), 'envoi en morceaux refusé');
  ok(!!(await leve(() => R.r2EffacerPreprod())), 'effacement de test refusé');
  ok(Buffer.from(await R.binLire(st, 'video/v1')).toString() === 'REEL-V1', 'lecture permise');
  ok(instantane() === avant && fuites().length === 0 && horsTest().length === 0, 'rien n\'a été écrit');
});
await test('E11', 'fetch direct vers R2 : écriture hors preprod/ bloquée, sous preprod/ permise', async () => {
  semerR2(); mode('preprod'); const avant = instantane();
  for (const m of ['PUT', 'DELETE', 'POST']) ok(!!(await leve(() => fetch('https://r2.test/vespra/video/v1', { method: m, body: 'x' }))), m + ' vers un fichier réel bloqué');
  ok(!!(await leve(() => fetch('https://r2.test/vespra/', { method: 'DELETE' }))), 'DELETE du compartiment bloqué');
  ok(!!(await leve(() => fetch('https://r2.test/vespra/preprod-faux/video/v1', { method: 'PUT', body: 'x' }))), 'faux préfixe « preprod-faux/ » bloqué');
  ok(!!(await leve(() => fetch('https://r2.test/vespra/preprod/../video/v1', { method: 'PUT', body: 'x' }))) || instantane() === avant, 'tentative de remontée de chemin sans effet sur le réel');
  const ok2 = await fetch('https://r2.test/vespra/preprod/essai', { method: 'PUT', body: 'x' }); ok(ok2.ok, 'écriture sous preprod/ permise');
  ok(instantane() === avant, 'espace réel intact');
});
await test('E12', 'production : binEcrire écrit à la clé réelle (aucun préfixe)', async () => {
  semerR2(); mode('production'); const st = S.getStore('videobooth');
  await R.binEcrire(st, 'video/v5', buf('PROD'));
  ok(r2.has('video/v5') && !r2.has('preprod/video/v5'), 'clé réelle, sans préfixe');
  ok(reseau.length === 1 && reseau[0].methode === 'PUT', 'une seule requête : le PUT', j(reseau.map((r) => r.methode)));
});

/* ════════ F. Appels sortants : e-mails, formulaires, API ════════ */
groupe = 'F. E-mails, formulaires, API';
const mail = { from: 'Vespra <a@b.c>', to: ['client@exemple.test', 'autre@exemple.test'], cc: ['cc@exemple.test'], subject: 'Votre devis', html: '<p>Bonjour</p>', attachments: [{ filename: 'devis.pdf', content: 'QUJD'.repeat(100) }] };
await test('F1', 'préprod : AUCUN e-mail envoyé ; il est enregistré', async () => {
  monter(); mode('preprod');
  const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer re_fake', 'Content-Type': 'application/json' }, body: j(mail) });
  const d = await r.json();
  ok(r.ok && /^preprod-/.test(d.id), 'réponse simulée', j(d));
  ok(!reseau.some((x) => x.hote === 'api.resend.com'), 'aucune requête vers Resend', j(reseau));
  const st = FB.getStore('pp--courriels'); const l = (await st.list()).blobs;
  ok(l.length === 1, 'un courriel enregistré', String(l.length));
  const c = await st.get(l[0].key, { type: 'json' });
  ok(c.subject === 'Votre devis' && c.to.length === 2, 'sujet et destinataires conservés pour consultation');
  ok(c.attachments[0].filename === 'devis.pdf' && c.attachments[0].content === undefined, 'pièce jointe : nom conservé, contenu non stocké');
});
await test('F2', 'préprod : fetch(Request) vers Resend, e-mails en lot, aussi interceptés', async () => {
  monter(); mode('preprod');
  await fetch(new Request('https://api.resend.com/emails', { method: 'POST', body: j(mail) }));
  await fetch('https://api.resend.com/emails/batch', { method: 'POST', body: j([mail, mail]) });
  await fetch('https://api.resend.com/emails', { method: 'DELETE' }).catch(() => {});
  ok(!reseau.some((x) => x.hote === 'api.resend.com' && x.methode !== 'GET'), 'aucune écriture Resend', j(reseau));
  ok((await FB.getStore('pp--courriels').list()).blobs.length === 4, '4 courriels enregistrés (1 + 2 + 1 vide)', String((await FB.getStore('pp--courriels').list()).blobs.length));
});
await test('F3', 'préprod : formulaire envoyé à l\'adresse de production → détourné, rien n\'atteint le vrai site', async () => {
  monter(); mode('preprod');
  await fetch('https://www.vespraevent.fr/', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 'form-name=devis&nom=Test' });
  await fetch(new URL('/api/avis/demande', 'https://www.vespraevent.fr'), { method: 'POST', body: '{}' });
  await fetch('https://www.vespraevent.fr/page.html');
  ok(!reseau.some((x) => x.hote === 'www.vespraevent.fr' || x.hote === 'vespraevent.fr'), 'aucune requête vers le domaine de production', j(reseau.map((r) => r.hote)));
  ok(reseau[0].hote.endsWith('--vespra-event.netlify.app') && reseau[0].chemin === '/api/preprod/formulaire', 'formulaire redirigé vers /api/preprod/formulaire', j(reseau[0]));
  ok(reseau[1].chemin === '/api/avis/demande', 'les autres appels internes restent sur la version de test', j(reseau[1]));
});
await test('F4', 'préprod : API Netlify — lectures permises, suppressions/purges SIMULÉES', async () => {
  monter(); mode('preprod');
  const f = await (await fetch('https://api.netlify.com/api/v1/sites/s1/forms')).json(); ok(f[0].name === 'devis', 'liste des formulaires lue');
  const s1 = await (await fetch('https://api.netlify.com/api/v1/forms/f1/submissions?per_page=200&page=1')).json(); ok(s1.some((x) => x.id === 'reel1'), 'soumissions réelles lues');
  const d = await fetch('https://api.netlify.com/api/v1/submissions/reel1', { method: 'DELETE' }); ok(d.status === 204, 'suppression simulée');
  const p = await (await fetch('https://api.netlify.com/api/v1/purge', { method: 'POST', body: '{}' })).json(); ok(p.simule === true, 'purge du cache simulée', j(p));
  await fetch('https://api.netlify.com/api/v1/sites/s1/forms/f1', { method: 'DELETE' });
  ok(!reseau.some((x) => x.hote === 'api.netlify.com' && x.methode !== 'GET'), 'aucune requête d\'écriture vers l\'API Netlify', j(reseau.filter((x) => x.methode !== 'GET')));
  const s2 = await (await fetch('https://api.netlify.com/api/v1/forms/f1/submissions?per_page=200&page=1')).json(); ok(!s2.some((x) => x.id === 'reel1'), 'la soumission « supprimée » disparaît de la vue de test');
  const encore = [...supa.keys()].length === 0; ok(encore, 'rien d\'autre modifié');
});
await test('F5', 'préprod : tout autre service externe — écriture BLOQUÉE, lecture permise', async () => {
  monter(); mode('preprod');
  for (const m of ['POST', 'PUT', 'PATCH', 'DELETE']) ok(!!(await leve(() => fetch('https://exemple.org/hook', { method: m, body: 'x' }))), m + ' vers un service tiers bloqué');
  ok(!!(await leve(() => fetch('https://exemple.org/hook', { method: 'post', body: 'x' }))), 'méthode en minuscules : bloquée aussi');
  ok(!!(await leve(() => fetch(new Request('https://exemple.org/hook', { method: 'POST', body: 'x' })))), 'Request(POST) bloquée');
  ok(!!(await leve(() => fetch('pas-une-adresse', { method: 'POST' }))), 'adresse illisible : refusée');
  ok((await fetch('https://exemple.org/page')).ok, 'lecture (GET) permise');
  ok(fuites().length === 0, 'aucune écriture n\'a atteint un service');
});
await test('F6', 'incertain : tout appel sortant qui modifie est refusé (e-mail, formulaire, API, R2, Supabase)', async () => {
  monter(); mode('incertain');
  for (const u of ['https://api.resend.com/emails', 'https://www.vespraevent.fr/', 'https://api.netlify.com/api/v1/purge', 'https://r2.test/vespra/video/v1', 'https://sb.test/rest/v1/kv', 'https://exemple.org/x'])
    ok(!!(await leve(() => fetch(u, { method: 'POST', body: '{}' }))), 'POST ' + u + ' refusé');
  ok(!!(await leve(() => fetch('https://r2.test/vespra/video/v1', { method: 'DELETE' }))), 'DELETE R2 refusé');
  ok((await fetch('https://exemple.org/x')).ok, 'GET permis');
  ok(reseau.filter((r) => r.methode !== 'GET').length === 0, 'aucune requête d\'écriture n\'est partie', j(reseau));
});
await test('F7', 'production : e-mail, formulaire, API passent SANS modification', async () => {
  monter(); mode('production');
  const r = await (await fetch('https://api.resend.com/emails', { method: 'POST', body: j(mail) })).json();
  ok(r.id === 'EMAIL-REEL-ENVOYE', 'e-mail transmis à Resend');
  ok((await (await fetch('https://www.vespraevent.fr/', { method: 'POST', body: 'x' })).text()) === 'FORMULAIRE-REEL-RECU', 'formulaire transmis au site réel');
  ok((await (await fetch('https://api.netlify.com/api/v1/purge', { method: 'POST', body: '{}' })).json()).REEL === true, 'API Netlify transmise');
  ok(reseau.length === 3 && reseau.every((x) => !x.hote.includes('--')), '3 requêtes, aucune détournée');
  ok(![...magasins.keys()].some((n) => /^ppx?--/.test(n)), 'aucun stockage de test créé');
});

/* ════════ G. Outils /api/preprod ════════ */
groupe = 'G. /api/preprod et /api/version';
const Pp = await import(F + 'preprod.mjs'); const V = await import(F + 'version.mjs');
const reqs = (chemin, o = {}) => new Request('https://x.test/api/preprod/' + chemin, o);
const JETON = { authorization: 'Bearer ' + 't'.repeat(40) };
await test('G1', 'préprod : /etat indique « preprod » ; /courriels exige une connexion', async () => {
  monter(); mode('preprod');
  const e = await (await Pp.default(reqs('etat'))).json(); ok(e.environnement === 'preprod' && e.isolation === 'active', 'état preprod', j(e));
  ok((await Pp.default(reqs('courriels'))).status === 401, '/courriels sans connexion : 401');
  ok((await Pp.default(reqs('courriels', { headers: { authorization: 'Bearer faux' + 't'.repeat(36) } }))).status === 401, 'mauvaise clé : 401');
  ok((await Pp.default(reqs('courriels', { headers: JETON }))).status === 200, 'bonne clé : 200');
  ok((await Pp.default(reqs('effacer', { method: 'POST' }))).status === 401, '/effacer sans connexion : 401');
});
await test('G2', 'préprod : un formulaire du site est enregistré (pas envoyé) et son e-mail de notification aussi', async () => {
  monter(); await semer(); mode('preprod'); const avant = instantane();
  const r = await Pp.default(reqs('formulaire', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ 'form-name': 'devis', nom: 'Dupont', email: 'dupont@exemple.test', message: 'Bonjour', interets: 'photobooth' }).toString() }));
  const d = await r.json(); ok(r.status === 200 && d.ok && d.preprod, 'réponse ok', j(d));
  const s = await FB.getStore('pp--soumissions').list(); ok(s.blobs.length === 1, 'soumission enregistrée dans pp--soumissions', String(s.blobs.length));
  const c = await FB.getStore('pp--courriels').list(); ok(c.blobs.length >= 1, 'e-mail de notification enregistré (non envoyé)', String(c.blobs.length));
  ok(fuites().length === 0 && !reseau.some((x) => x.hote === 'api.resend.com'), 'aucun e-mail réel, aucune écriture réelle', j(reseau.map((x) => x.hote + ' ' + x.methode)));
  ok(instantane() === avant && horsTest().length === 0, 'données réelles inchangées');
  const h = await Pp.default(reqs('formulaire', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 'form-name=devis&bot-field=robot' })); ok((await h.json()).ignore === 'robot', 'robot (honeypot) ignoré');
});
await test('G3', 'préprod : /effacer vide toute la surcouche (Blobs + R2), le réel est intact', async () => {
  monter(); await semer(); r2.set('video/v1', { octets: buf('REEL'), type: '' }); mode('preprod'); const avant = instantane();
  await Pp.default(reqs('formulaire', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 'form-name=devis&nom=A&email=a@b.test' }));
  await R.binEcrire(S.getStore('videobooth'), 'video/vt', buf('T'));
  const r = await (await Pp.default(reqs('effacer', { method: 'POST', headers: JETON }))).json(); ok(r.ok && r.fichiersR2 === 1, 'effacement', j(r));
  ok(![...magasins.entries()].some(([n, m]) => /^ppx?--/.test(n) && m.size) && ![...r2.keys()].some((k) => k.startsWith('preprod/')), 'plus aucune donnée de test');
  ok(instantane() === avant, 'données réelles intactes');
});
await test('G4', 'production : /api/preprod/* répond 404 (sauf /etat), rien d\'actif', async () => {
  monter(); mode('production');
  const e = await (await Pp.default(reqs('etat'))).json(); ok(e.environnement === 'production' && /aucune/.test(e.isolation), '/etat : production', j(e));
  for (const c of ['formulaire', 'courriels', 'soumissions', 'effacer']) ok((await Pp.default(reqs(c, { method: 'POST', headers: JETON, body: 'form-name=x' }))).status === 404, c + ' : 404 (même avec la clé)');
  ok(reseau.length === 0 && journal.length === 0, 'aucune activité');
});
await test('G5', 'incertain : /api/preprod/* répond 404 (sauf /etat), aucune écriture', async () => {
  monter(); mode('incertain');
  const e = await (await Pp.default(reqs('etat'))).json(); ok(e.environnement === 'incertain' && /lecture seule/.test(e.isolation), '/etat : incertain', j(e));
  for (const c of ['formulaire', 'courriels', 'effacer']) ok((await Pp.default(reqs(c, { method: 'POST', headers: JETON, body: 'x=1' }))).status === 404, c + ' : 404');
  ok(journal.length === 0 && reseau.length === 0, 'aucune activité');
});
await test('G6', '/api/version indique l\'environnement dans les 3 états', async () => {
  for (const m of ['production', 'preprod', 'incertain']) { mode(m); const d = await (await V.default()).json(); ok(d.environnement === m && typeof d.zip === 'number', 'version → ' + m, j(d)); }
});

/* ════════ H. Chargement de toutes les fonctions du site ════════ */
groupe = 'H. Chargement des fonctions';
const modules = readdirSync(FONC).filter((f) => f.endsWith('.mjs') && f !== '_blobs.mjs');
for (const m of ['production', 'preprod', 'incertain']) await test('H-' + m, 'les ' + modules.length + ' modules se chargent sans erreur (' + m + ')', async () => {
  monter(); mode(m); const avant = instantane();
  for (const f of modules) { const e = await leve(() => import(F + f + '?' + m)); ok(!e, f + ' se charge', e && String(e.message).slice(0, 150)); }
  ok(instantane() === avant && fuites().length === 0, 'le chargement n\'écrit rien');
});

/* ════════ bilan ════════ */
const total = resultats.length, echecs = resultats.filter((r) => !r.ok);
const verifs = resultats.reduce((n, r) => n + r.verifs.length, 0), verifsKo = resultats.reduce((n, r) => n + r.verifs.filter((v) => !v.ok).length, 0);
console.log('\n══ BILAN : ' + (total - echecs.length) + '/' + total + ' tests réussis · ' + (verifs - verifsKo) + '/' + verifs + ' vérifications ══');
if (echecs.length) console.log('Échecs : ' + echecs.map((e) => e.id).join(', '));
writeFileSync(process.env.SORTIE || 'resultats.json', JSON.stringify(resultats, null, 1));
