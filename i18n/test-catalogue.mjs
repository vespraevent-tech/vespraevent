/* Test d'intégrité des fiches produits traduites : sur chaque fiche (français, en, es, ar), même parcours
   (1re formule + « Ajouter au devis ») ⇒ le panier enregistré (vespra_cart) doit être IDENTIQUE à celui de la page française.
   100 % local : pages générées dans un dossier temporaire à partir de i18n/brouillons (JAMAIS publiées), aucun envoi réel.
   Lancement : NODE_PATH=$(npm root -g) node i18n/test-catalogue.mjs */
import { readFileSync, readdirSync, mkdtempSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { generer } from './generer.mjs';
const ICI = dirname(fileURLToPath(import.meta.url)), SITE = resolve(ICI, '..', 'site');
const pages = JSON.parse(readFileSync(join(ICI, 'pages.json'), 'utf-8')).pages;
const tmp = mkdtempSync(join(tmpdir(), 'vespra-cat-'));
const r = generer({ site: SITE, dico: join(ICI, 'brouillons'), sortie: tmp, extraction: join(tmp, 'ext'), langues: ['en', 'es', 'ar'], pages, seuil: 0.95, publier: false, origine: 'https://www.vespraevent.fr' });
let ok = 0, ko = 0; const echecs = [];
const t = (c, n, d = '') => { if (c) ok++; else { ko++; echecs.push(n + (d ? ' → ' + String(d).slice(0, 300) : '')); } };
t(r.bilan.refusees.length === 0, 'génération : toutes les pages ≥ 95 % dans les 3 langues', r.bilan.refusees.slice(0, 5).join(', '));
t(r.bilan.avertissements.length === 0, 'génération : correctifs appliqués', r.bilan.avertissements.join(' | '));
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', json: 'application/json', svg: 'image/svg+xml', webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg', woff2: 'font/woff2' };
const srv = createServer((q, s) => {
  const p = decodeURIComponent(new URL(q.url, 'http://x').pathname);
  if (p.startsWith('/api/') || p.startsWith('/.netlify/')) { s.writeHead(404, { 'content-type': 'application/json' }); return s.end('{}'); }
  for (const base of [tmp, SITE]) for (const c of [p, p + '.html', p.replace(/\/$/, '') + '/index.html']) { const f = join(base, c); try { if (statSync(f).isFile()) { s.writeHead(200, { 'content-type': TYPES[f.split('.').pop()] || 'application/octet-stream' }); return s.end(readFileSync(f)); } } catch {} }
  s.writeHead(404); s.end('404');
});
await new Promise((res) => srv.listen(8796, res));
const { chromium } = createRequire(import.meta.url)('playwright');
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.addInitScript(() => { try { Object.defineProperty(navigator, 'webdriver', { get: () => false }); } catch (e) {} });
await ctx.route(/fonts\.|googletagmanager|google-analytics|instagram|facebook/, (x) => x.abort());
const mesure = async (url, indexFormule) => {
  const p = await ctx.newPage(); const err = [];
  p.on('pageerror', (e) => err.push(e.message));
  await p.goto('http://localhost:8796' + url, { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(500);
  await p.evaluate(() => { try { localStorage.removeItem('vespra_cart'); } catch (e) {} });
  const info = await p.evaluate((i) => {
    const bs = [...document.querySelectorAll('[onclick^="selectVariant"]')];
    if (bs[i]) bs[i].click();
    const f = typeof addToCartProduct === 'function';
    if (f) { try { addToCartProduct(); } catch (e) { return { erreur: String(e) }; } }
    return { formules: bs.length, ajout: f };
  }, indexFormule);
  await p.waitForTimeout(250);
  const panier = await p.evaluate(() => JSON.parse(localStorage.getItem('vespra_cart') || '[]').map(({ id, ...x }) => x));
  await p.close(); return { info, panier, err };
};
const fiches = pages.filter((f) => f.startsWith('produit-'));
let comparees = 0, sansAjout = 0;
for (const f of fiches) {
  for (const i of [0, 1]) {
    const fr = await mesure('/' + f, i);
    if (!fr.info.ajout) { sansAjout++; break; }
    if (i >= Math.max(fr.info.formules, 1)) continue;
    for (const l of ['en', 'es', 'ar']) {
      const tr = await mesure('/' + l + '/' + f, i);
      comparees++;
      t(JSON.stringify(tr.panier) === JSON.stringify(fr.panier), f + ' [' + l + '] formule ' + i + ' : panier identique au français', JSON.stringify(tr.panier) + ' ≠ ' + JSON.stringify(fr.panier));
      t(tr.err.length === fr.err.length, f + ' [' + l + '] : aucune erreur JavaScript de plus', tr.err.join(' | '));
    }
  }
}
/* catalogue + accueil : se chargent sans erreur de plus */
for (const f of ['catalogue.html', 'index.html']) {
  const fr = await mesure('/' + f, 0);
  for (const l of ['en', 'es', 'ar']) { const tr = await mesure('/' + l + '/' + f, 0); t(tr.err.length <= fr.err.length, f + ' [' + l + '] : aucune erreur JavaScript de plus', tr.err.join(' | ')); }
}
await b.close(); srv.close();
console.log(`fiches : ${fiches.length} · parcours comparés : ${comparees} · fiches sans bouton d'ajout direct : ${sansAjout}`);
console.log(`${ok} vérifications réussies, ${ko} échec(s)`); echecs.slice(0, 40).forEach((e) => console.log(' ✗ ' + e));
process.exit(ko ? 1 : 0);
