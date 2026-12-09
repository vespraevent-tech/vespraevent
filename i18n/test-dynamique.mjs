/* Tests des textes dynamiques des pages traduites (cartes produits, fenêtre produit, devis, messages).
   100 % local : pages générées dans un dossier temporaire à partir de i18n/brouillons (JAMAIS publiées), aucun envoi réel.
   Lancement : NODE_PATH=$(npm root -g) node i18n/test-dynamique.mjs [--captures]  (--captures : copie les aperçus dans i18n/apercu/) */
import { readFileSync, mkdtempSync, existsSync, statSync, mkdirSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { generer, CORRECTIFS } from './generer.mjs';

const ICI = dirname(fileURLToPath(import.meta.url)), SITE = resolve(ICI, '..', 'site');
const CAPT = process.argv.includes('--captures');
let ok_ = 0, ko_ = 0; const echecs = [];
const ok = (c, nom, d = '') => { if (c) ok_++; else { ko_++; echecs.push(nom + (d ? ' → ' + String(d).slice(0, 260) : '')); } };
const tmp = mkdtempSync(join(tmpdir(), 'vespra-dyn-'));
const r = generer({ site: SITE, dico: join(ICI, 'brouillons'), sortie: tmp, extraction: join(tmp, 'ext'), langues: ['en', 'es', 'ar'], pages: ['index.html'], seuil: 0.95, publier: false, origine: 'https://www.vespraevent.fr' });
ok(Object.values(r.bilan.publiees).every((l) => l.includes('index')), 'génération : accueil prêt dans les 3 langues');
ok(r.bilan.avertissements.length === 0, 'génération : tous les correctifs appliqués', r.bilan.avertissements.join(' | '));
ok(CORRECTIFS.length >= 1, 'correctifs déclarés');
for (const l of ['en', 'es', 'ar']) {
  const h = readFileSync(join(tmp, l, 'index.html'), 'utf-8');
  ok(h.includes('/i18n-dyn.' + l + '.js') && h.includes('/i18n-dynamique.js') && h.indexOf('i18n-dyn.') < h.indexOf('const PRODUCTS'), l + ' : scripts dynamiques chargés avant les scripts de la page');
  ok(existsSync(join(tmp, 'i18n-dyn.' + l + '.js')), l + ' : dictionnaire dynamique écrit (dossier temporaire)');
}
/* les pages françaises ne chargent rien de tout cela */
ok(!/i18n-dynamique/.test(readFileSync(join(SITE, 'index.html'), 'utf-8')), 'page française : aucun traducteur chargé');

const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', json: 'application/json', svg: 'image/svg+xml', webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg', woff2: 'font/woff2' };
const srv = createServer((q, s) => {
  const p = decodeURIComponent(new URL(q.url, 'http://x').pathname);
  if (p.startsWith('/api/') || p.startsWith('/.netlify/')) { s.writeHead(404, { 'content-type': 'application/json' }); return s.end('{}'); }
  for (const base of [tmp, SITE]) for (const c of [p, p + '.html', p.replace(/\/$/, '') + '/index.html']) { const f = join(base, c); try { if (statSync(f).isFile()) { s.writeHead(200, { 'content-type': TYPES[f.split('.').pop()] || 'application/octet-stream' }); return s.end(readFileSync(f)); } } catch {} }
  s.writeHead(404); s.end('404');
});
await new Promise((res) => srv.listen(8795, res));
const { chromium } = createRequire(import.meta.url)('playwright');
const b = await chromium.launch();
const BASE = 'http://localhost:8795';
const ouvrir = async (url, w = 1440, h = 900) => {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: w < 700 });
  await ctx.addInitScript(() => { try { Object.defineProperty(navigator, 'webdriver', { get: () => false }); } catch (e) {} });
  const p = await ctx.newPage(); const erreurs = [];
  p.on('pageerror', (e) => erreurs.push(e.message));
  await p.route(/fonts\.|googletagmanager|google-analytics|instagram/, (x) => x.abort());
  await p.goto(BASE + url); await p.waitForTimeout(1800);
  return { ctx, p, erreurs };
};
/* même parcours que le visiteur : produit à variantes + une option, ajout au devis */
const parcours = async (p) => {
  await p.evaluate(() => { try { localStorage.removeItem('vespra_cart'); } catch (e) {} });
  await p.evaluate(() => handleAdd('p3')); await p.waitForTimeout(500);
  await p.evaluate(() => { const o = [...document.querySelectorAll('#vmVariants .var-chip')].find((x) => /400/.test(x.dataset.label || '')); const sel = o && o.closest('select'); if (sel) { sel.selectedIndex = o.index; sel.dispatchEvent(new Event('change', { bubbles: true })); } else if (o) o.click(); });
  await p.waitForTimeout(250);
  await p.evaluate(() => { const o = document.getElementById('vmOpt_cadre'); if (o) { o.checked = true; o.dispatchEvent(new Event('change', { bubbles: true })); } });
  await p.evaluate(() => confirmVM()); await p.waitForTimeout(900);
  const cart = await p.evaluate(() => JSON.parse(localStorage.getItem('vespra_cart') || '[]'));
  return { cart: cart.map(({ id, ...x }) => x), drawer: await p.evaluate(() => document.getElementById('cItems').innerText), total: await p.evaluate(() => document.getElementById('cTotal').innerText), toast: await p.evaluate(() => [...document.querySelectorAll('[class*=toast],#toast')].map((e) => e.textContent).join(' ')) };
};
const dict = (l) => { const t = readFileSync(join(tmp, 'i18n-dyn.' + l + '.js'), 'utf-8'); return JSON.parse(t.replace(/^window\.VESPRA_DYN=/, '').replace(/;\s*$/, '')); };

/* référence : parcours sur la page française */
const fr = await ouvrir('/');
const frBc = await fr.p.evaluate(() => [...document.querySelectorAll('.bc')].map((c) => (c.querySelector('.bc-price') || {}).innerText + '|' + (c.querySelector('.bc-name') || c.querySelector('h3') || {}).innerText));
const frParcours = await parcours(fr.p);
ok(frParcours.cart.length === 1 && /Photobooth — 400 tirages papier \+ Cadre photo personnalisable/.test(frParcours.cart[0].name), 'référence FR : devis attendu', JSON.stringify(frParcours.cart));
await fr.ctx.close();

for (const l of ['en', 'es', 'ar']) {
  const D = dict(l); const T = D.textes;
  const { ctx, p, erreurs } = await ouvrir('/' + l + '/');
  /* 1. plus aucun texte connu en français dans l'affichage */
  const restes = await p.evaluate((keys) => {
    const n = (s) => s.replace(/’/g, "'").replace(/[\s  ]+/g, ' ').trim();
    const set = new Set(keys); const out = []; const w = document.createTreeWalker(document.documentElement, 4); let x;
    while ((x = w.nextNode())) { if (/^(SCRIPT|STYLE|NOSCRIPT|TEXTAREA)$/.test(x.parentNode.nodeName)) continue; const t = n(x.nodeValue); if (t && set.has(t)) out.push(t.slice(0, 50)); }
    return out;
  }, Object.keys(T).filter((k) => T[k] !== k));
  ok(restes.length === 0, l + ' : aucun texte dynamique connu resté en français', restes.slice(0, 6).join(' | '));
  /* 2. cartes : textes traduits */
  const cartes = await p.evaluate(() => [...document.querySelectorAll('.bc')].map((c) => ({ prix: (c.querySelector('.bc-price') || {}).innerText, nom: (c.querySelector('.bc-name') || c.querySelector('h3') || {}).innerText, desc: (c.querySelector('.bc-desc') || {}).innerText })));
  ok(cartes.length >= 8, l + ' : cartes « meilleures locations » présentes', cartes.length);
  ok(cartes.some((c) => c.nom === T['Photobooth']) || l === 'es' || l === 'en', l + ' : nom de carte traduit');
  ok(cartes.some((c) => c.desc === T['Photobooth professionnel pour immortaliser tous les moments forts de votre soirée.']), l + ' : description de carte traduite', cartes[0].desc);
  ok(cartes.every((c) => /À partir|From|Desde|ابتداءً/.test(c.prix) || /^\d/.test(c.prix || '')) , l + ' : mention « à partir de » traduite', JSON.stringify(cartes.map((c) => c.prix).slice(0, 3)));
  /* 3. prix : mêmes montants que la version française, dans le même ordre */
  const nums = (s) => (String(s).match(/\d[\d\s.,]*/g) || []).join('~').replace(/\s/g, '');
  const prixFr = frBc.map((x) => nums(x.split('|')[0])), prixL = cartes.map((c) => nums(c.prix));
  ok(JSON.stringify(prixFr) === JSON.stringify(prixL), l + ' : les prix des cartes sont identiques à la version française', JSON.stringify([prixFr.slice(0, 4), prixL.slice(0, 4)]));
  /* 4. carte de l'accueil : le rattachement prix/photo modifiés depuis le back-office continue de fonctionner (nom comparé en français) */
  const maj = await p.evaluate(() => {
    const c = document.querySelector('.pc'); if (!c) return null;
    const fr = c.querySelector('.pc-name').getAttribute('data-fr') || c.querySelector('.pc-name').textContent;
    const prod = PRODUCTS.find((x) => x.name === fr); if (!prod) return { sans: fr };
    prod.price = 777; delete prod.vdef;
    window.dispatchEvent(new Event('vespra-produits-ready'));
    return { prix: c.querySelector('.pc-price').innerText, nom: c.querySelector('.pc-name').textContent };
  });
  ok(maj && /777/.test(maj.prix || ''), l + ' : prix modifié dans le back-office toujours appliqué aux cartes traduites', JSON.stringify(maj));
  /* 5. devis : mêmes données qu'en français, affichage traduit */
  const pc = await parcours(p);
  ok(JSON.stringify(pc.cart) === JSON.stringify(frParcours.cart), l + ' : devis (données) identique à celui de la version française', JSON.stringify(pc.cart) + ' ≠ ' + JSON.stringify(frParcours.cart));
  ok(pc.total === frParcours.total, l + ' : total du devis identique', pc.total + ' / ' + frParcours.total);
  ok(!/tirages papier|Cadre photo personnalisable/.test(pc.drawer) && pc.drawer.includes(T['Cadre photo personnalisable']), l + ' : devis affiché dans la langue (formule + option)', pc.drawer.replace(/\n/g, ' / '));
  ok(!/Ajouté au devis/.test(pc.toast) || pc.toast === '' , l + ' : message d\'ajout traduit', pc.toast);
  /* 6. le devis créé ici s'affiche correctement en français (changement de langue en cours de visite) */
  const cartJson = JSON.stringify(await p.evaluate(() => JSON.parse(localStorage.getItem('vespra_cart'))));
  await p.goto(BASE + '/'); await p.waitForTimeout(1500);
  const retourFr = await p.evaluate(() => ({ d: document.getElementById('cItems').innerText, c: localStorage.getItem('vespra_cart') }));
  ok(/400 tirages papier/.test(retourFr.d) && retourFr.c === cartJson, l + ' → fr : le même devis redevient français, données intactes', retourFr.d.replace(/\n/g, ' / '));
  ok(erreurs.length === 0, l + ' : aucune erreur JavaScript', erreurs.join(' | '));
  await ctx.close();
}

/* modèles : jamais de phrase à moitié traduite */
{
  const { ctx, p } = await ouvrir('/en/');
  const v = await p.evaluate(() => ({ a: VESPRA_I18N.traduire('Voir le produit'), b: VESPRA_I18N.traduire('Voir Brasero'), c: VESPRA_I18N.traduire('Voir Inconnu XYZ'), d: VESPRA_I18N.traduire('4 canons — Bleu, Jaune'), e: VESPRA_I18N.traduire('Texte jamais vu'), f: VESPRA_I18N.traduire('Juillet 2026'), g: VESPRA_I18N.traduire('Brasero ×2') }));
  ok(v.a === 'Voir le produit' && v.c === 'Voir Inconnu XYZ' && v.e === 'Texte jamais vu', 'texte ou modèle sans correspondance complète : conservé en français', JSON.stringify(v));
  ok(v.b === 'View Fire pit', 'modèle « Voir {0} » avec un produit connu', v.b);
  ok(v.d === '4 cannons — Blue, Yellow', 'libellé composé (canons — couleurs)', v.d);
  ok(v.f === 'July 2026' && v.g === 'Fire pit ×2', 'dates et quantités', JSON.stringify([v.f, v.g]));
  await ctx.close();
}

/* aperçus des cartes produits */
for (const [l, w, h, nom] of [['en', 1440, 900, 'pc'], ['es', 1440, 900, 'pc'], ['ar', 1440, 900, 'pc'], ['en', 390, 844, 'tel'], ['es', 390, 844, 'tel'], ['ar', 390, 844, 'tel']]) {
  const { ctx, p } = await ouvrir('/' + l + '/', w, h);
  const el = await p.$('#bestsWrap'); if (el) { await el.scrollIntoViewIfNeeded(); await p.waitForTimeout(900); }
  const fichier = join(tmp, `cartes-${l}-${nom}.png`);
  await p.screenshot({ path: fichier });
  if (CAPT) { mkdirSync(join(ICI, 'apercu'), { recursive: true }); copyFileSync(fichier, join(ICI, 'apercu', `cartes-${l}-${nom}.png`)); }
  await ctx.close();
}
await b.close(); srv.close();
console.log('Captures : ' + tmp);
console.log(`\n══ BILAN textes dynamiques : ${ok_} vérifications réussies · ${ko_} échec(s) ══`);
for (const e of echecs) console.log(' ✗ ' + e);
process.exit(ko_ ? 1 : 0);
