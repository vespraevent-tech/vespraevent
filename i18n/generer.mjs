#!/usr/bin/env node
/* ─────────────────────────────────────────────────────────────────────────────
   Générateur des versions /en/ /es/ /ar/ (étape 0 du multilingue — Vespra Event)

   Principe
   • Les pages françaises ne sont JAMAIS réécrites, sauf le bloc hreflang (entre marqueurs) en mode --publier.
   • Chaque page traduite = page française + dictionnaires (texte français exact → traduction).
     Un texte sans traduction reste en français (retour automatique au français).
   • Garde-fous : une page n'est publiée que si au moins --seuil (95 % par défaut) de ses textes sont traduits
     (pas de pages « à moitié françaises » ni de doublons du français pour Google).
   • Sans --publier, rien n'est écrit dans site/ : la sortie va dans --sortie (dossier de travail).

   Utilisation (depuis le dossier du dépôt) :
     node i18n/generer.mjs --extraire                      → liste les textes à traduire (i18n/a-traduire/)
     node i18n/generer.mjs                                 → génère dans i18n/sortie/ (aperçu local)
     node i18n/generer.mjs --publier                       → écrit site/en|es|ar/, hreflang, carte des langues, redirections

   Dictionnaires : i18n/dico/commun.<langue>.json (textes partagés : menu, pied de page…)
                   i18n/dico/<page>.<langue>.json (textes de la page ; prioritaires)
   Pages à traduire : i18n/pages.json  { "pages": ["index.html", …] }
   ───────────────────────────────────────────────────────────────────────────── */
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ORIGINE = 'https://www.vespraevent.fr';
export const LANGUES = {
  en: { locale: 'en_US', dir: 'ltr' },
  es: { locale: 'es_ES', dir: 'ltr' },
  ar: { locale: 'ar_AR', dir: 'rtl' },
};
const ICI = dirname(fileURLToPath(import.meta.url));
const ATTRS_TEXTE = ['alt', 'title', 'placeholder', 'aria-label'];
const BLOC_DEBUT = '<!-- i18n:hreflang -->', BLOC_FIN = '<!-- /i18n:hreflang -->';

/* ── découpage du HTML (tolérant : les pages n'ont ni <head> ni <body>) ── */
const RE_JETON = /<!--[\s\S]*?-->|<(script|style|svg|noscript|textarea)\b[\s\S]*?<\/\1\s*>|<[^>]+>|[^<]+/gi;
const jetons = (html) => html.match(RE_JETON) || [];
const norm = (t) => t.replace(/\s+/g, ' ').trim();
const aDuTexte = (t) => /[A-Za-zÀ-ÿ\u0600-\u06FF]{2}/.test(t.replace(/&[#\w]+;/g, ' '));

const attr = (tag, nom) => { const m = new RegExp('\\s' + nom + '\\s*=\\s*("([^"]*)"|\'([^\']*)\')', 'i').exec(tag); return m ? (m[2] ?? m[3]) : null; };
const poseAttr = (tag, nom, valeur) => {
  const re = new RegExp('(\\s' + nom + '\\s*=\\s*)("([^"]*)"|\'([^\']*)\')', 'i');
  const v = String(valeur).replace(/"/g, '&quot;');
  return re.test(tag) ? tag.replace(re, (_, a) => a + '"' + v + '"') : tag.replace(/\s*\/?>$/, (f) => ' ' + nom + '="' + v + '"' + f);
};
const echapRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/* ── lecture des dictionnaires ── */
function lireJson(f) { try { return JSON.parse(readFileSync(f, 'utf-8')); } catch { return {}; } }
export function dictionnaire(dossierDico, slug, langue) {
  const commun = lireJson(join(dossierDico, 'commun.' + langue + '.json'));
  const page = lireJson(join(dossierDico, slug + '.' + langue + '.json'));
  const vide = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => typeof v === 'string' && v.trim()));
  return { ...vide(commun), ...vide(page) };
}

/* ── textes dynamiques (fabriqués par JavaScript) : dictionnaire à part, dico/dyn.<langue>.json = { textes, modeles } ── */
export function dictionnaireDyn(dossierDico, langue) {
  const d = lireJson(join(dossierDico, 'dyn.' + langue + '.json'));
  const vide = (o) => Object.fromEntries(Object.entries(o || {}).filter(([, v]) => typeof v === 'string' && v.trim()));
  const r = { lang: langue, textes: vide(d.textes), modeles: vide(d.modeles) };
  return Object.keys(r.textes).length + Object.keys(r.modeles).length ? r : null;
}
export const scriptDyn = (langue, dyn) => 'window.VESPRA_DYN=' + JSON.stringify({ lang: langue, textes: dyn.textes, modeles: dyn.modeles }) + ';\n';

/* ── correctifs appliqués UNIQUEMENT aux pages traduites générées (jamais aux pages françaises) ──
   Chacun doit correspondre exactement une fois, sinon il est signalé dans le bilan. */
export const CORRECTIFS = [
  { pages: ['index'], de: "n.textContent!==p.name", vers: "(n.getAttribute('data-fr')||n.textContent)!==p.name",
    raison: "la page d'accueil rapproche le nom affiché d'une carte du nom du produit pour y remettre prix et photo modifiés dans le back-office ; le nom affiché étant traduit, on compare le texte français d'origine (data-fr)." },
];

/* ── liste des textes traduisibles d'une page française ── */
export function segments(html) {
  const out = new Set();
  const ajoute = (t) => { const k = norm(t); if (k && aDuTexte(k)) out.add(k); };
  for (const j of jetons(html)) {
    if (j[0] !== '<') { ajoute(j); continue; }
    if (/^<!--/.test(j) || /^<(script|style|svg|noscript|textarea)/i.test(j)) continue;
    for (const a of ATTRS_TEXTE) { const v = attr(j, a); if (v != null) ajoute(v); }
    if (/^<meta\b/i.test(j)) {
      const n = (attr(j, 'name') || attr(j, 'property') || '').toLowerCase();
      if (['description', 'og:title', 'og:description', 'og:image:alt', 'twitter:title', 'twitter:description'].includes(n)) { const c = attr(j, 'content'); if (c != null) ajoute(c); }
    }
  }
  return [...out];
}

/* ── redirections : alias « /reserver → reservation-dates.html » ── */
export function lireAlias(site) {
  const f = join(site, '_redirects'); const alias = {};
  if (!existsSync(f)) return alias;
  for (const l of readFileSync(f, 'utf-8').split(/\r?\n/)) {
    if (!l.trim() || l.trim().startsWith('#')) continue;
    const p = l.trim().split(/\s+/);
    if (p.length < 2 || !p[0].startsWith('/') || !p[1].startsWith('/') || /[*:]/.test(p[0] + p[1])) continue;
    const code = parseInt(p[2], 10) || 301;
    if ([200, 301, 302].includes(code)) alias[p[0]] = { cible: p[1], code, brut: p.slice(2).join(' ') };
  }
  return alias;
}
export const slugDe = (chemin) => String(chemin || '').split(/[?#]/)[0].replace(/^\/+/, '').replace(/\/+$/, '').replace(/\.html$/i, '') || 'index';

/* ── transformation d'une page ── */
export function traduirePage({ html, slug, langue, dico, pagesTraduites, alias, origine = ORIGINE, dyn = false }) {
  const L = LANGUES[langue];
  const chemin = '/' + langue + '/' + (slug === 'index' ? '' : slug + '.html');
  let total = 0, traduits = 0;
  const trad = (brut) => {
    const k = norm(brut); if (!k || !aDuTexte(k)) return brut;
    total++;
    const t = dico[k];
    if (t == null) return brut;
    traduits++;
    return brut.replace(/^(\s*)[\s\S]*?(\s*)$/, (_, a, b) => a + t + b);
  };
  const dispo = (cible) => {      /* la page visée existe-t-elle dans cette langue ? */
    const s = slugDe(cible);
    if (pagesTraduites.has(s)) return true;
    const a = alias['/' + s] || alias['/' + s + '.html'];
    return !!a && pagesTraduites.has(slugDe(a.cible));
  };
  const sortie = [];
  for (const j of jetons(html)) {
    if (j[0] !== '<') { sortie.push(trad(j)); continue; }
    if (/^<!--/.test(j) || /^<(script|style|svg|noscript|textarea)/i.test(j)) { sortie.push(j); continue; }
    let t = j;
    for (const a of ATTRS_TEXTE) { const v = attr(t, a); if (v != null && aDuTexte(norm(v))) t = poseAttr(t, a, trad(v)); }
    if (/^<meta\b/i.test(t)) {
      const n = (attr(t, 'name') || attr(t, 'property') || '').toLowerCase();
      if (['description', 'og:title', 'og:description', 'og:image:alt', 'twitter:title', 'twitter:description'].includes(n)) { const c = attr(t, 'content'); if (c != null) t = poseAttr(t, 'content', trad(c)); }
      if (n === 'og:locale') t = poseAttr(t, 'content', L.locale);
      if (n === 'og:url') { const c = attr(t, 'content') || ''; t = poseAttr(t, 'content', origine + chemin.replace(/index\.html$/, '')); void c; }
    }
    /* liens : une page traduite pointe vers sa version dans la même langue, les autres restent françaises ; ancres et requêtes
       se rattachent à la page elle-même (la balise <base href="/"> les enverrait sinon vers l'accueil) */
    if (/^<a\b/i.test(t) || /^<area\b/i.test(t)) {
      const h = attr(t, 'href');
      if (h != null) {
        if (/^(#|\?)/.test(h)) t = poseAttr(t, 'href', chemin + h);
        else if (!/^([a-z][a-z0-9+.-]*:|\/\/)/i.test(h) && !/^javascript:/i.test(h)) {
          const [base, ...reste] = h.split(/(?=[?#])/); const suite = reste.join('');
          const p = base.replace(/^\.\//, '');
          if (dispo(p)) { const s = slugDe(p); t = poseAttr(t, 'href', '/' + langue + '/' + (s === 'index' ? '' : p.replace(/^\/+/, '')) + suite); }
          else if (!p.startsWith('/')) t = poseAttr(t, 'href', '/' + p + suite);
        }
      }
    }
    if (/^<form\b/i.test(t)) { const a = attr(t, 'action'); if (a != null && /^(#|\?)/.test(a)) t = poseAttr(t, 'action', chemin + a); }
    sortie.push(t);
  }
  let r = sortie.join('');
  /* <title> est un nœud texte ordinaire : déjà traité. Langue, sens, base, canonical, hreflang, feuille RTL, police arabe */
  r = r.replace(/<html\b[^>]*>/i, (m) => poseAttr(poseAttr(m, 'lang', langue), 'dir', L.dir));
  if (!/<base\b/i.test(r)) r = r.replace(/(<meta\s+charset[^>]*>)/i, '$1<base href="/">');
  /* textes dynamiques : dictionnaire puis traducteur, chargés avant tout script de la page */
  if (dyn) r = r.replace(/(<base href="\/">)/i, '$1<script src="/i18n-dyn.' + langue + '.js?v=1"></script><script src="/i18n-dynamique.js?v=1"></script>');
  const avertissements = [];
  for (const c of CORRECTIFS) {
    if (!c.pages.includes(slug)) continue;
    const n = r.split(c.de).length - 1;
    if (n === 1) r = r.replace(c.de, () => c.vers); else avertissements.push(slug + ' [' + langue + '] correctif non appliqué (' + n + ' occurrence(s)) : ' + c.de);
  }
  r = r.replace(/<link\b[^>]*\brel=["']canonical["'][^>]*>/i, (m) => poseAttr(m, 'href', origine + chemin.replace(/index\.html$/, '')));
  if (L.dir === 'rtl') {
    const ajout = '<link rel="stylesheet" href="/rtl.css?v=1"><link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700&display=swap">';
    r = /<link\b[^>]*coherence\.css[^>]*>/i.test(r) ? r.replace(/(<link\b[^>]*coherence\.css[^>]*>)/i, '$1' + ajout) : r + ajout;
  }
  return { html: r, total, traduits, couverture: total ? traduits / total : 1, chemin, avertissements };
}

/* ── bloc hreflang (même bloc sur chaque version d'une page) ── */
export function blocHreflang(slugs, canoniqueFr, origine = ORIGINE) {
  const u = new URL(canoniqueFr || (origine + '/'), origine);
  const p = u.pathname;
  const l = [`<link rel="alternate" hreflang="fr" href="${origine}${p}">`];
  for (const [code, ok] of Object.entries(slugs)) if (ok) l.push(`<link rel="alternate" hreflang="${code}" href="${origine}/${code}${p}">`);
  l.push(`<link rel="alternate" hreflang="x-default" href="${origine}${p}">`);
  return BLOC_DEBUT + l.join('') + BLOC_FIN;
}
export function poserHreflang(html, bloc) {
  const re = new RegExp(echapRe(BLOC_DEBUT) + '[\\s\\S]*?' + echapRe(BLOC_FIN));
  if (re.test(html)) return bloc ? html.replace(re, bloc) : html.replace(re, '');
  if (!bloc) return html;
  if (/<link\b[^>]*rel=["']canonical["'][^>]*>/i.test(html)) return html.replace(/(<link\b[^>]*rel=["']canonical["'][^>]*>)/i, '$1' + bloc);
  return html.replace(/(<title\b)/i, bloc + '$1');
}
export const canonique = (html) => { const m = /<link\b[^>]*rel=["']canonical["'][^>]*>/i.exec(html); return m ? attr(m[0], 'href') : null; };

/* ── programme principal ── */
export function generer(opts) {
  const site = resolve(opts.site), dico = resolve(opts.dico), sortie = resolve(opts.sortie);
  const langues = opts.langues.filter((l) => LANGUES[l]);
  const pages = opts.pages;
  const alias = lireAlias(site);
  const bilan = { pages: {}, publiees: {}, refusees: [], alias, avertissements: [] };
  const dynL = Object.fromEntries(langues.map((l) => [l, dictionnaireDyn(dico, l)]));
  const prets = Object.fromEntries(langues.map((l) => [l, new Set()]));     /* pages publiables par langue */
  const resultats = {};
  /* 1re passe : couverture de chaque page dans chaque langue */
  for (const f of pages) {
    const slug = slugDe(f); const src = readFileSync(join(site, f), 'utf-8');
    for (const l of langues) {
      const d = dictionnaire(dico, slug, l);
      const segs = segments(src); const n = segs.filter((s) => d[s] != null).length;
      const cov = segs.length ? n / segs.length : 1;
      (bilan.pages[slug] ||= {})[l] = { segments: segs.length, traduits: n, couverture: Math.round(cov * 1000) / 10 };
      if (cov >= opts.seuil && segs.length) prets[l].add(slug);
      else bilan.refusees.push(slug + ' [' + l + '] ' + Math.round(cov * 1000) / 10 + ' %');
    }
  }
  /* 2e passe : génération (liens internes selon les pages réellement prêtes) */
  for (const f of pages) {
    const slug = slugDe(f); const src = readFileSync(join(site, f), 'utf-8');
    for (const l of langues) {
      if (!prets[l].has(slug)) continue;
      const r = traduirePage({ html: src, slug, langue: l, dico: dictionnaire(dico, slug, l), pagesTraduites: prets[l], alias, dyn: !!dynL[l] });
      bilan.avertissements.push(...r.avertissements);
      let sortieHtml = r.html;
      /* hreflang : toutes les langues prêtes pour cette page */
      const dispo = Object.fromEntries(langues.map((x) => [x, prets[x].has(slug)]));
      sortieHtml = poserHreflang(sortieHtml, blocHreflang(dispo, canonique(src), opts.origine));
      const dest = join(opts.publier ? site : sortie, l, slug === 'index' ? 'index.html' : slug + '.html');
      mkdirSync(dirname(dest), { recursive: true }); writeFileSync(dest, sortieHtml);
      (resultats[slug] ||= {})[l] = r.chemin;
    }
  }
  bilan.publiees = Object.fromEntries(langues.map((l) => [l, [...prets[l]]]));
  /* carte des langues (lue par le sélecteur de l'en-tête) */
  const carte = { version: 1, langues: Object.fromEntries(langues.map((l) => [l, [...prets[l]].sort()])) };
  const dossierCarte = opts.publier ? site : sortie;
  mkdirSync(dossierCarte, { recursive: true });
  writeFileSync(join(dossierCarte, 'i18n-carte.json'), JSON.stringify(carte));
  /* dictionnaires des textes dynamiques (fichier servi aux pages traduites ; retiré s'il n'y a plus de traduction) */
  for (const l of langues) {
    const fd = join(dossierCarte, 'i18n-dyn.' + l + '.js');
    if (dynL[l] && prets[l].size) writeFileSync(fd, scriptDyn(l, dynL[l])); else rmSync(fd, { force: true });
  }
  if (opts.publier) {
    /* hreflang sur les pages françaises correspondantes (balisage entre marqueurs, retiré si plus aucune traduction) */
    for (const f of pages) {
      const slug = slugDe(f); const chemin = join(site, f); const src = readFileSync(chemin, 'utf-8');
      const dispo = Object.fromEntries(langues.map((x) => [x, prets[x].has(slug)]));
      const bloc = Object.values(dispo).some(Boolean) ? blocHreflang(dispo, canonique(src), opts.origine) : '';
      const neuf = poserHreflang(src, bloc);
      if (neuf !== src) writeFileSync(chemin, neuf);
    }
    /* redirections des adresses sans .html (alias) pour les pages traduites */
    const regles = [];
    for (const l of langues) for (const [src, a] of Object.entries(alias)) {
      const sc = slugDe(a.cible); if (!prets[l].has(sc)) continue;
      regles.push(`/${l}${src}   /${l}${a.cible}   ${a.brut}`.replace(/\s+$/, ''));
    }
    const fr = join(site, '_redirects'); let t = existsSync(fr) ? readFileSync(fr, 'utf-8') : '';
    const re = /\n?# >>> i18n \(généré\)[\s\S]*?# <<< i18n\n?/;
    t = t.replace(re, '\n');
    if (regles.length) t = t.replace(/\s*$/, '\n') + '\n# >>> i18n (généré) — ne pas modifier à la main : node i18n/generer.mjs --publier\n' + regles.join('\n') + '\n# <<< i18n\n';
    writeFileSync(fr, t);
  }
  return { bilan, resultats, carte };
}

/* ── --extraire : textes à traduire (jamais les traductions déjà faites) ── */
export function extraire(opts) {
  const site = resolve(opts.site), dico = resolve(opts.dico), dest = resolve(opts.extraction);
  mkdirSync(dest, { recursive: true });
  const commun = {}; const parPage = {};
  for (const f of opts.pages) { const slug = slugDe(f); parPage[slug] = segments(readFileSync(join(site, f), 'utf-8')); for (const s of parPage[slug]) commun[s] = (commun[s] || 0) + 1; }
  const rapport = {};
  for (const l of opts.langues) {
    const dejaCommun = dictionnaire(dico, '__aucune__', l);
    const modele = {}; const specifiques = {};
    for (const [slug, segs] of Object.entries(parPage)) {
      const d = dictionnaire(dico, slug, l);
      const manquants = segs.filter((s) => d[s] == null);
      const partages = manquants.filter((s) => commun[s] > 1), propres = manquants.filter((s) => commun[s] <= 1);
      partages.forEach((s) => { modele[s] = ''; });
      if (propres.length) specifiques[slug] = Object.fromEntries(propres.map((s) => [s, '']));
    }
    void dejaCommun;
    writeFileSync(join(dest, 'commun.' + l + '.json'), JSON.stringify(modele, null, 1));
    for (const [slug, o] of Object.entries(specifiques)) writeFileSync(join(dest, slug + '.' + l + '.json'), JSON.stringify(o, null, 1));
    rapport[l] = { communs: Object.keys(modele).length, specifiques: Object.values(specifiques).reduce((t, o) => t + Object.keys(o).length, 0) };
  }
  return rapport;
}

/* ── ligne de commande ── */
if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const a = process.argv.slice(2); const v = (n, d) => { const i = a.indexOf('--' + n); return i >= 0 ? a[i + 1] : d; };
  const racine = resolve(ICI, '..');
  const conf = lireJson(join(ICI, 'pages.json'));
  const opts = {
    site: v('site', join(racine, 'site')), dico: v('dico', join(ICI, 'dico')), sortie: v('sortie', join(ICI, 'sortie')), extraction: v('extraction', join(ICI, 'a-traduire')),
    langues: v('langues', 'en,es,ar').split(','), pages: v('pages') ? v('pages').split(',') : (conf.pages || []),
    seuil: parseFloat(v('seuil', '0.95')), publier: a.includes('--publier'), origine: v('origine', ORIGINE),
  };
  if (!opts.pages.length) { console.error('Aucune page à traduire : renseigner i18n/pages.json ou --pages a.html,b.html'); process.exit(1); }
  if (a.includes('--extraire')) { console.log(JSON.stringify(extraire(opts), null, 1)); process.exit(0); }
  if (!opts.publier && existsSync(opts.sortie)) rmSync(opts.sortie, { recursive: true, force: true });
  const r = generer(opts);
  console.log(JSON.stringify({ mode: opts.publier ? 'PUBLICATION dans site/' : 'aperçu (rien dans site/)', publiees: r.bilan.publiees, refusees: r.bilan.refusees }, null, 1));
}
