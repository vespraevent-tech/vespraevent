/* ════════════════════════════════════════════════════════════════════
   PRÉPRODUCTION — isolation complète des données
   ────────────────────────────────────────────────────────────────────
   Une version de test (brouillon Netlify, adresse « <24 caractères>--<site>.netlify.app »)
   utilise le vrai code, les vraies fonctions et les vraies données en LECTURE,
   mais n'écrit JAMAIS dans les données réelles :

   • Netlify Blobs / Supabase : chaque écriture va dans une copie à part (« surcouche ») :
       pp--<stockage>   les fiches créées ou modifiées pendant les tests,
       ppx--<stockage>  les fiches supprimées pendant les tests (la vraie n'est pas touchée).
     Lecture : la surcouche d'abord, puis la vraie donnée.
   • Cloudflare R2 : écritures sous « preprod/… » (voir _r2.mjs), suppressions limitées à ces copies.
   • E-mails (Resend) : aucun e-mail réel ; chacun est enregistré dans pp--courriels
     (consultable via /api/preprod/courriels). Si la variable PREPROD_EMAIL existe,
     une copie marquée [PRÉPROD] est envoyée à cette seule adresse.
   • Formulaires Netlify : jamais envoyés aux vrais formulaires ; enregistrés dans la surcouche
     et traités par le même code que les vraies demandes.
   • API Netlify : lectures permises ; suppressions, purges et modifications simulées.
   • Appels du site vers lui-même (process.env.URL = adresse de production) : renvoyés vers la préproduction.

   Le site en production (www.vespraevent.fr) n'est jamais concerné : sur le domaine réel,
   tout passe directement aux vraies données, comme avant.
   ════════════════════════════════════════════════════════════════════ */
import { getStore as getStoreBlobs } from './_blobs.mjs';

const DOMAINES_PROD = ['www.vespraevent.fr', 'vespraevent.fr'];
function hoteProd() { try { return new URL(String(process.env.URL || '')).host.toLowerCase(); } catch { return ''; } }

function contexte() { try { return (globalThis.Netlify && globalThis.Netlify.context) || null; } catch { return null; } }
export function hoteRequete() {
  const c = contexte();
  try { return c && c.url ? new URL(String(c.url)).host.toLowerCase() : ''; } catch { return ''; }
}
export function origineRequete() {
  const c = contexte();
  try { return c && c.url ? new URL(String(c.url)).origin : ''; } catch { return ''; }
}

/* Vrai uniquement sur une version de test :
   - jamais sur le domaine réel (www.vespraevent.fr, vespraevent.fr, adresse principale du site) ;
   - sinon : version non publiée (deploy.published === false) ou adresse de déploiement « …--site.netlify.app ». */
export function estPreprod() {
  const c = contexte();
  if (!c) return false;
  const h = hoteRequete();
  if (h && (DOMAINES_PROD.includes(h) || h === hoteProd())) return false;
  if (c.deploy && c.deploy.published === false) return true;
  return /--[a-z0-9-]+\.netlify\.app$/.test(h);
}
export function environnement() {
  const c = contexte();
  return {
    environnement: estPreprod() ? 'preprod' : 'production',
    hote: hoteRequete(),
    deploiement: (c && c.deploy && c.deploy.id) || null,
    publie: c && c.deploy ? c.deploy.published : null,
  };
}

/* ── surcouche des stockages ─────────────────────────────────────────── */
const fort = (nom) => ({ name: nom, consistency: 'strong' });
const nomDe = (entree) => (typeof entree === 'string' ? entree : entree && entree.name) || '';
export const PREFIXE_SURCOUCHE = 'pp--';
export const PREFIXE_SUPPRIMES = 'ppx--';
export function storeSurcouche(nom) { return getStoreBlobs(fort(PREFIXE_SURCOUCHE + nom)); }
export function storeSupprimes(nom) { return getStoreBlobs(fort(PREFIXE_SUPPRIMES + nom)); }

/* stockages touchés pendant les tests (pour tout effacer d'un coup) */
async function noterStockage(nom) {
  if (nom === '_preprod') return;
  try { await getStoreBlobs(fort(PREFIXE_SURCOUCHE + '_preprod')).set('stockages/' + nom, '1'); } catch { /* sans gravité */ }
}

class StoreIsole {
  constructor(nom, reel) { this.name = nom; this._reel = reel; }
  get _pp() { return (this._p ||= storeSurcouche(this.name)); }
  get _tb() { return (this._t ||= storeSupprimes(this.name)); }
  async _etat(key) {
    const [m, t] = await Promise.all([this._pp.getMetadata(key), this._tb.getMetadata(key)]);
    return m ? 'pp' : t ? 'supprime' : 'reel';
  }
  async _lire(m, key, o) {
    if (!estPreprod()) return this._reel[m](key, o);
    const e = await this._etat(key);
    if (e === 'pp') return this._pp[m](key, o);
    if (e === 'supprime') return null;
    return this._reel[m](key, o);
  }
  get(key, o) { return this._lire('get', key, o); }
  getWithMetadata(key, o) { return this._lire('getWithMetadata', key, o); }
  getMetadata(key, o) { return this._lire('getMetadata', key, o); }

  async _ecrire(m, key, data, o) {
    if (!estPreprod()) return this._reel[m](key, data, o);
    await noterStockage(this.name);
    const opt = o || {};
    if (opt.onlyIfMatch || opt.onlyIfNew) {
      const e = await this._etat(key);
      if (e === 'pp') return this._pp[m](key, data, opt);           /* l'étiquette vient déjà de la surcouche */
      const { onlyIfMatch, onlyIfNew, ...reste } = opt;
      if (e === 'reel') {
        const r = await this._reel.getMetadata(key, { consistency: 'strong' });
        if (onlyIfNew && r) return { modified: false };
        if (onlyIfMatch && (!r || r.etag !== onlyIfMatch)) return { modified: false };
      } else if (onlyIfMatch) return { modified: false };         /* supprimée pendant les tests */
      const res = await this._pp[m](key, data, { ...reste, onlyIfNew: true });
      if (e === 'supprime' && res && res.modified !== false) await this._tb.delete(key);
      return res;
    }
    const res = await this._pp[m](key, data, opt);
    await this._tb.delete(key).catch(() => {});
    return res;
  }
  set(key, data, o) { return this._ecrire('set', key, data, o); }
  setJSON(key, data, o) { return this._ecrire('setJSON', key, data, o); }

  async delete(key) {
    if (!estPreprod()) return this._reel.delete(key);
    await noterStockage(this.name);
    await this._pp.delete(key).catch(() => {});
    await this._tb.set(key, '1');
  }

  async list(options = {}) {
    if (!estPreprod()) return this._reel.list(options);
    const [r, p, t] = await Promise.all([this._reel.list(options), this._pp.list(options), this._tb.list(options)]);
    const morts = new Set(((t && t.blobs) || []).map((b) => b.key));
    const parCle = new Map();
    for (const b of (r && r.blobs) || []) if (!morts.has(b.key)) parCle.set(b.key, b);
    for (const b of (p && p.blobs) || []) parCle.set(b.key, b);
    const blobs = [...parCle.values()].sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
    const directories = [...new Set([...((r && r.directories) || []), ...((p && p.directories) || [])])].sort();
    return { blobs, directories };
  }
}

/* Enveloppe un stockage réel. En production : simple passage au stockage réel (aucun changement).
   La décision est prise à chaque appel (certains modules ouvrent leurs stockages au chargement). */
export function isoler(reel, entree) {
  const nom = nomDe(entree);
  if (!nom) return reel;
  const s = new StoreIsole(nom, reel);
  return new Proxy(s, {
    get(t, p, rcv) {
      if (p in t) return Reflect.get(t, p, rcv);
      const v = reel[p];
      return typeof v === 'function' ? v.bind(reel) : v;
    },
  });
}
/* Remplaçant de getStore() de _blobs.mjs pour les modules qui l'appelaient directement. */
export function getStore(entree, options) {
  return isoler(getStoreBlobs(entree, options), entree);
}

/* ── appels réseau sortants ──────────────────────────────────────────── */
const json = (x, status = 200) => new Response(JSON.stringify(x), { status, headers: { 'content-type': 'application/json' } });
const alea = () => Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);

async function noterCourriel(url, corps) {
  let d = {};
  try { d = JSON.parse(corps || '{}'); } catch { d = { brut: String(corps || '').slice(0, 2000) }; }
  const liste = Array.isArray(d) ? d : [d];
  const st = storeSurcouche('courriels');
  for (const m of liste) {
    const copie = { ...m };
    if (Array.isArray(copie.attachments)) copie.attachments = copie.attachments.map((a) => ({ filename: a.filename, taille: String(a.content || '').length }));
    await st.setJSON(new Date().toISOString() + '-' + alea(), { quand: new Date().toISOString(), api: url, ...copie });
  }
  return liste;
}

const nomsFormulaires = new Map();   /* identifiant de formulaire Netlify → nom (appris en lisant la liste) */

async function fetchPreprod(FETCH0, entree, init) {
  const estReq = typeof Request !== 'undefined' && entree instanceof Request;
  let url;
  try { url = new URL(estReq ? entree.url : String(entree)); } catch { return FETCH0(entree, init); }
  const methode = String((init && init.method) || (estReq ? entree.method : 'GET')).toUpperCase();

  /* 1. appels du site vers son adresse de production → vers la préproduction */
  const prod = [...DOMAINES_PROD, hoteProd()].filter(Boolean);
  if (prod.includes(url.host.toLowerCase())) {
    const o = origineRequete();
    if (!o) return json({ erreur: 'Préproduction : appel vers la production bloqué' }, 503);
    const nu = new URL(url.pathname + url.search, o);
    if (methode === 'POST' && nu.pathname === '/') nu.pathname = '/api/preprod/formulaire';   /* formulaire Netlify */
    if (estReq) return FETCH0(new Request(nu, entree), init);
    return FETCH0(nu.toString(), init);
  }

  /* 2. e-mails : enregistrés, jamais envoyés aux destinataires prévus */
  if (url.host === 'api.resend.com') {
    if (methode === 'GET') return FETCH0(entree, init);
    const corps = estReq ? await entree.clone().text() : init && init.body;
    const liste = await noterCourriel(url.pathname, typeof corps === 'string' ? corps : '');
    const dest = String(process.env.PREPROD_EMAIL || '').trim();
    if (dest && url.pathname === '/emails') {
      const m = { ...liste[0] };
      const prevu = [].concat(m.to || []).join(', ');
      delete m.cc; delete m.bcc;
      m.to = [dest];
      m.subject = '[PRÉPROD] ' + (m.subject || '') + (prevu ? ' — destinataire prévu : ' + prevu : '');
      const h = { ...((init && init.headers) || {}) };
      return FETCH0('https://api.resend.com/emails', { method: 'POST', headers: h, body: JSON.stringify(m) });
    }
    return json(Array.isArray(liste) && url.pathname.endsWith('/batch') ? { data: liste.map(() => ({ id: 'preprod-' + alea() })) } : { id: 'preprod-' + alea() });
  }

  /* 3. API Netlify : lectures permises (avec les demandes de test ajoutées), le reste simulé */
  if (url.host === 'api.netlify.com') {
    const ch = url.pathname.replace(/^\/api\/v1/, '');
    if (methode === 'GET') {
      const r = await FETCH0(entree, init);
      if (!r.ok) return r;
      if (/^\/sites\/[^/]+\/forms$/.test(ch)) {
        try { for (const f of await r.clone().json()) nomsFormulaires.set(f.id, f.name); } catch { /* sans gravité */ }
        return r;
      }
      const m = /^\/forms\/([^/]+)\/submissions$/.exec(ch);
      if (m) {
        const reelles = await r.json();
        const supprimees = new Set(((await storeSupprimes('soumissions').list()).blobs || []).map((b) => b.key));
        let liste = reelles.filter((s) => !supprimees.has(String(s.id)));
        const page = Number(url.searchParams.get('page') || 1);
        if (page === 1 && !url.searchParams.get('state')) {
          const nom = nomsFormulaires.get(m[1]);
          const st = storeSurcouche('soumissions');
          const test = [];
          for (const b of (await st.list()).blobs || []) {
            const s = await st.get(b.key, { type: 'json' });
            if (s && (s.form_id === m[1] || (nom && s.form_name === nom))) test.push(s);
          }
          test.sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
          liste = [...test, ...liste];
        }
        return json(liste);
      }
      return r;
    }
    const sup = /^\/submissions\/([^/]+)$/.exec(ch);
    if (methode === 'DELETE' && sup) {
      const id = decodeURIComponent(sup[1]);
      if (id.startsWith('pp-')) await storeSurcouche('soumissions').delete(id);
      else await storeSupprimes('soumissions').set(id, '1');
      return new Response(null, { status: 204 });
    }
    console.log('Préproduction : appel API Netlify simulé (non exécuté) :', methode, ch);
    return json({ preprod: true, simule: true });
  }

  return FETCH0(entree, init);
}

/* installé une seule fois par fonction ; sans effet en production (passage direct) */
if (!globalThis.__vespraPreprodFetch) {
  const FETCH0 = globalThis.fetch.bind(globalThis);
  globalThis.__vespraPreprodFetch = true;
  globalThis.__vespraFetchReel = FETCH0;
  globalThis.fetch = function (entree, init) {
    return estPreprod() ? fetchPreprod(FETCH0, entree, init) : FETCH0(entree, init);
  };
}

/* ── soumissions de formulaires en préproduction ────────────────────── */
export async function enregistrerSoumission(nomForm, donnees) {
  const id = 'pp-' + alea();
  const s = {
    id, number: 0, form_name: nomForm, form_id: null, created_at: new Date().toISOString(),
    site_url: origineRequete(), data: { ...donnees }, human_fields: { ...donnees },
    name: donnees.nom || donnees.name || '', email: donnees.email || '', preprod: true,
  };
  for (const [fid, nom] of nomsFormulaires) if (nom === nomForm) s.form_id = fid;
  await storeSurcouche('soumissions').setJSON(id, s);
  await noterStockage('soumissions');
  return s;
}

/* ── effacement de toutes les données de test ──────────────────────── */
export async function effacerSurcouche() {
  const idx = getStoreBlobs(fort(PREFIXE_SURCOUCHE + '_preprod'));
  const noms = new Set(['courriels', 'soumissions', ...((await idx.list({ prefix: 'stockages/' })).blobs || []).map((b) => b.key.slice(10))]);
  let n = 0;
  for (const nom of noms) {
    for (const st of [storeSurcouche(nom), storeSupprimes(nom)]) {
      for (const b of (await st.list()).blobs || []) { await st.delete(b.key); n++; }
    }
  }
  for (const b of (await idx.list()).blobs || []) await idx.delete(b.key);
  return { stockages: [...noms], fiches: n };
}
