#!/usr/bin/env node
/* Récolte des textes fabriqués par JavaScript (cartes produits, fenêtres produit, devis, messages) sur les pages françaises.
   100 % local : serveur statique temporaire, aucune écriture dans site/. Sortie : i18n/a-traduire/dyn-recolte.json
   Usage : NODE_PATH=$(npm root -g) node i18n/recolter-dynamique.mjs [index.html,catalogue.html]  */
import { readFileSync, writeFileSync, existsSync, statSync, mkdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { segments } from './generer.mjs';
import { createHash } from 'node:crypto';
const ICI = dirname(fileURLToPath(import.meta.url)), SITE = resolve(ICI, '..', 'site');
const pages = (process.argv[2] || 'index.html').split(',');
const norm = (s) => s.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#x27;/g, "'").replace(/&[a-z]+;/g, ' ').replace(/[\s  ]+/g, ' ').trim();
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', json: 'application/json', svg: 'image/svg+xml', webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg', woff2: 'font/woff2' };
const srv = createServer((q, r) => {
  const p = decodeURIComponent(new URL(q.url, 'http://x').pathname);
  if (p.startsWith('/api/') || p.startsWith('/.netlify/')) { r.writeHead(404, { 'content-type': 'application/json' }); return r.end('{}'); }
  for (const c of [p, p + '.html', p.replace(/\/$/, '') + '/index.html']) { const f = join(SITE, c); try { if (statSync(f).isFile()) { r.writeHead(200, { 'content-type': TYPES[f.split('.').pop()] || 'application/octet-stream' }); return r.end(readFileSync(f)); } } catch {} }
  r.writeHead(404); r.end('404');
});
await new Promise((r) => srv.listen(8794, r));
const { chromium } = createRequire(import.meta.url)('playwright');
const b = await chromium.launch();
const trouves = new Map();
for (const page of pages) {
  const statiques = new Set(segments(readFileSync(join(SITE, page), 'utf-8')).map(norm));
  const c = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await c.newPage();
  await p.route(/fonts\.|googletagmanager|google-analytics|instagram/, (r) => r.abort());
  await p.goto('http://localhost:8794/' + page); await p.waitForTimeout(1800);
  const lire = async (etat) => {
    const l = await p.evaluate(() => {
      const out = [], w = document.createTreeWalker(document.documentElement, 5);
      let n; while ((n = w.nextNode())) {
        if (n.nodeType === 3) { const e = n.parentNode; if (/^(SCRIPT|STYLE|NOSCRIPT)$/.test(e.nodeName)) continue; out.push(n.nodeValue); }
        else for (const a of ['alt', 'title', 'placeholder', 'aria-label']) { const v = n.getAttribute && n.getAttribute(a); if (v) out.push(v); }
      }
      return out;
    });
    for (const t of l) { const k = t.replace(/[\s  ]+/g, ' ').trim(); if (k && /[A-Za-zÀ-ÿ]{2}/.test(k) && !statiques.has(k) && !trouves.has(k)) trouves.set(k, { page, etat }); }
  };
  await lire('chargement');
  /* fenêtre produit : un produit à variantes et options */
  const btn = await p.$('[data-popup-product], .pc');
  if (btn) { await btn.scrollIntoViewIfNeeded(); await btn.click({ force: true }).catch(() => {}); await p.waitForTimeout(700); await lire('fenêtre produit'); }
  const ajout = await p.$('#vmAdd, .vm-add, [onclick*="addVM"], [onclick*="vmAdd"]');
  if (ajout) { await ajout.click({ force: true }).catch(() => {}); await p.waitForTimeout(900); await lire('devis'); }
  await p.evaluate(() => { try { typeof openCart === 'function' && openCart(); } catch (e) {} }); await p.waitForTimeout(500); await lire('devis ouvert');
  await c.close();
}
await b.close(); srv.close();
const sortie = Object.fromEntries([...trouves.entries()].sort());
mkdirSync(join(ICI, 'a-traduire'), { recursive: true });
writeFileSync(join(ICI, 'a-traduire', 'dyn-recolte.json'), JSON.stringify(sortie, null, 1));
console.log(trouves.size + ' textes dynamiques (hors textes déjà présents dans la page)');
for (const [k, v] of trouves) console.log(v.etat.padEnd(16), k.slice(0, 110));
