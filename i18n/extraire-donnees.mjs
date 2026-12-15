#!/usr/bin/env node
/* Textes des DONNÉES produits (tableaux PRODUCTS des pages, registre des prix) : noms, descriptions, catégories, formules, options.
   Lecture seule du site ; sortie : i18n/a-traduire/dyn-donnees.json  { texte français: [sources] }
   Usage : node i18n/extraire-donnees.mjs */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
const ICI = dirname(fileURLToPath(import.meta.url)), SITE = resolve(ICI, '..', 'site');
const CLES_TECH = new Set(['id', 'img', 'link', 'page', 'i', 'pg', 'ci', 'ref', 'slug', 'src', 'url', 'icon', 'image', 'images', 'galerie', 'prixPar', 'unite']);
const trouves = new Map();
const note = (t, src) => { const k = String(t).replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/[\s ]+/g, ' ').trim(); if (k.length > 1 && /[A-Za-zÀ-ÿ]{2}/.test(k) && !/\.(webp|jpg|png|html|svg)$/i.test(k) && !/^[a-z0-9_-]+$/.test(k)) { (trouves.get(k) || trouves.set(k, new Set()).get(k)).add(src); } };
const marche = (v, src, cle = '') => {
  if (typeof v === 'string') { if (!CLES_TECH.has(cle)) note(v, src); }
  else if (Array.isArray(v)) v.forEach((x) => marche(x, src, cle));
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) marche(x, src, k);
};
/* tableaux PRODUCTS des pages */
for (const f of ['index.html', 'catalogue.html']) {
  const s = readFileSync(join(SITE, f), 'utf-8');
  const i = s.indexOf('const PRODUCTS=['); if (i < 0) continue;
  let d = 0, j = s.indexOf('[', i);
  for (let k = j; k < s.length; k++) { const c = s[k]; if (c === '[') d++; else if (c === ']') { d--; if (!d) { j = [j, k]; break; } } else if (c === '"' || c === "'" || c === '`') { const q = c; k++; while (k < s.length && s[k] !== q) { if (s[k] === '\\') k++; k++; } } }
  const ctx = { out: null }; vm.createContext(ctx);
  try { vm.runInContext('out=' + s.slice(j[0], j[1] + 1), ctx, { timeout: 2000 }); marche(ctx.out, f); } catch (e) { console.error('Lecture impossible : ' + f + ' — ' + e.message); }
}
/* registre des prix */
{ const w = { window: {} }; vm.createContext(w); vm.runInContext(readFileSync(join(SITE, 'prix-registre.js'), 'utf-8'), w, { timeout: 2000 }); marche(w.window.VESPRA_PRIX_REGISTRE, 'prix-registre.js'); }
const sortie = Object.fromEntries([...trouves].sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => [k, [...v]]));
mkdirSync(join(ICI, 'a-traduire'), { recursive: true });
writeFileSync(join(ICI, 'a-traduire', 'dyn-donnees.json'), JSON.stringify(sortie, null, 1));
const mots = Object.keys(sortie).reduce((n, k) => n + k.split(/\s+/).length, 0);
console.log(Object.keys(sortie).length + ' textes de données produits, environ ' + mots + ' mots');
