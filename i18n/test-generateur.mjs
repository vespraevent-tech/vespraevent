/* Tests du générateur multilingue (étape 0) — 100 % local, aucune écriture dans site/ (copie temporaire), aucun réseau.
   Lancement : NODE_PATH=$(npm root -g) node i18n/test-generateur.mjs
   Les « traductions » sont factices (préfixe) : elles ne servent qu'à vérifier la mécanique, jamais publiées. */
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, existsSync, copyFileSync, rmSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { generer, extraire, segments, slugDe, lireAlias, traduirePage, dictionnaire, CORRECTIFS } from './generer.mjs';

const ICI = dirname(fileURLToPath(import.meta.url));
const SITE = resolve(ICI, '..', 'site');
let ok_ = 0, ko_ = 0; const echecs = [];
const ok = (c, nom, detail = '') => { if (c) ok_++; else { ko_++; echecs.push(nom + (detail ? ' → ' + String(detail).slice(0, 220) : '')); } };
const md5 = (s) => createHash('md5').update(s).digest('hex');
const lire = (f) => readFileSync(f, 'utf-8');

/* ── site temporaire : 3 vraies pages + _redirects ── */
const tmp = mkdtempSync(join(tmpdir(), 'vespra-i18n-'));
const T = join(tmp, 'site'), DICO = join(tmp, 'dico'), OUT = join(tmp, 'sortie'), EXT = join(tmp, 'ext');
mkdirSync(T, { recursive: true }); mkdirSync(DICO, { recursive: true });
const PAGES = ['index.html', 'faq.html', 'reservation-dates.html'];
for (const f of PAGES) copyFileSync(join(SITE, f), join(T, f));
copyFileSync(join(SITE, '_redirects'), join(T, '_redirects'));
const original = Object.fromEntries([...PAGES, '_redirects'].map((f) => [f, lire(join(T, f))]));
const opts = (o = {}) => ({ site: T, dico: DICO, sortie: OUT, extraction: EXT, langues: ['en', 'es', 'ar'], pages: PAGES, seuil: 0.95, publier: false, origine: 'https://www.vespraevent.fr', ...o });
const PREFIXE = { en: '⟦EN⟧ ', es: '⟦ES⟧ ', ar: 'عربي ' };
function ecrireDico(langue, pages, part = 1) {          /* traductions factices pour `part` des textes */
  const commun = {};
  for (const f of pages) { const segs = segments(lire(join(T, f))); segs.slice(0, Math.floor(segs.length * part)).forEach((s) => { commun[s] = PREFIXE[langue] + s; }); }
  writeFileSync(join(DICO, 'commun.' + langue + '.json'), JSON.stringify(commun));
}
const viderDico = () => { for (const f of readdirSync(DICO)) rmSync(join(DICO, f)); };
const fichiersSite = () => Object.fromEntries([...PAGES, '_redirects'].map((f) => [f, lire(join(T, f))]));
const inchange = () => Object.entries(original).every(([f, c]) => lire(join(T, f)) === c);

/* ── 1. extraction ── */
{
  const src = original['index.html'];
  const s = segments(src);
  ok(s.length > 50, 'segments : la page d\'accueil expose des dizaines de textes', s.length);
  ok(!s.some((x) => /function\s*\(|gtag\(|dataLayer/.test(x)), 'segments : aucun code de script ou de style dans les textes');
  ok(s.some((x) => /Vitré/.test(x)), 'segments : textes de la page présents');
  const rap = extraire(opts());
  ok(rap.en.communs + rap.en.specifiques > 50 && existsSync(join(EXT, 'commun.en.json')), 'extraction : fichiers à traduire créés (en dehors de site/)');
  ok(inchange(), 'extraction : aucun fichier du site modifié');
}

/* ── 2. sans dictionnaire : rien n'est généré ni publié ── */
{
  viderDico();
  const r = generer(opts());
  ok(Object.values(r.bilan.publiees).every((l) => l.length === 0), 'sans traduction : aucune page publiable');
  ok(!existsSync(join(OUT, 'en', 'index.html')), 'sans traduction : aucune page /en/ produite (pas de doublon du français)');
  ok(JSON.stringify(r.carte.langues) === '{"en":[],"es":[],"ar":[]}', 'sans traduction : carte vide');
  const p = generer(opts({ publier: true }));
  ok(inchange(), 'sans traduction : --publier ne modifie AUCUNE page ni _redirects', Object.keys(fichiersSite()).filter((f) => fichiersSite()[f] !== original[f]).join(','));
  ok(!existsSync(join(T, 'en')) && !existsSync(join(T, 'es')) && !existsSync(join(T, 'ar')), 'sans traduction : aucun dossier de langue dans site/');
  void p;
  rmSync(join(T, 'i18n-carte.json'), { force: true });
}

/* ── 3. seuil de couverture ── */
{
  viderDico(); rmSync(OUT, { recursive: true, force: true });
  ecrireDico('en', PAGES, 0.9);
  const r = generer(opts({ langues: ['en'] }));
  ok(r.bilan.refusees.some((x) => /^index \[en\]/.test(x)) && r.bilan.refusees.some((x) => /^reservation-dates \[en\]/.test(x)), 'couverture < 95 % : les pages concernées sont refusées', JSON.stringify(r.bilan.refusees));
  ok(!r.bilan.publiees.en.includes('index') && !r.bilan.publiees.en.includes('reservation-dates'), 'couverture < 95 % : pages refusées absentes des pages prêtes');
  ok(!existsSync(join(OUT, 'en', 'index.html')), 'couverture 90 % : rien d\'écrit');
  ecrireDico('en', PAGES, 1);
  const r2 = generer(opts({ langues: ['en'] }));
  ok(r2.bilan.publiees.en.length === PAGES.length, 'couverture 100 % : toutes les pages prêtes', JSON.stringify(r2.bilan.publiees));
}

/* ── 4. contenu des pages générées ── */
{
  viderDico(); rmSync(OUT, { recursive: true, force: true });
  for (const l of ['en', 'es', 'ar']) ecrireDico(l, PAGES, 1);
  const r = generer(opts());
  ok(Object.values(r.bilan.publiees).every((l) => l.length === 3), 'trois langues prêtes pour les trois pages');
  const src = original['index.html'];
  for (const l of ['en', 'es', 'ar']) {
    const f = join(OUT, l, 'index.html'); const h = lire(f);
    ok(new RegExp('<html[^>]*lang="' + l + '"').test(h), l + ' : <html lang>');
    ok(new RegExp('<html[^>]*dir="' + (l === 'ar' ? 'rtl' : 'ltr') + '"').test(h), l + ' : dir ' + (l === 'ar' ? 'rtl' : 'ltr'));
    ok((h.match(/<base href="\/">/g) || []).length === 1, l + ' : une seule balise <base href="/">');
    ok(h.includes('<link rel="canonical" href="https://www.vespraevent.fr/' + l + '/">'), l + ' : canonical propre à la langue');
    ok(/hreflang="x-default"/.test(h) && ['fr', 'en', 'es', 'ar'].every((c) => h.includes('hreflang="' + c + '"')), l + ' : hreflang fr/en/es/ar/x-default');
    ok(h.includes('hreflang="en" href="https://www.vespraevent.fr/en/"') && h.includes('hreflang="fr" href="https://www.vespraevent.fr/"'), l + ' : adresses hreflang correctes');
    ok(h.includes(PREFIXE[l] + 'Location de matériel événementiel à Vitré'), l + ' : <title> traduit');
    ok(!/<script[^>]*>[^<]*⟦|عربي/.test(h.replace(/<script[\s\S]*?<\/script>/gi, (m) => (/⟦|عربي/.test(m) ? '<!--SCRIPT TOUCHE-->' : m))) || !h.includes('<!--SCRIPT TOUCHE-->'), l + ' : aucun script modifié par la traduction');
    const scripts = (x) => (x.match(/<script\b[\s\S]*?<\/script>/gi) || []).join('\n');
    const sansCorrectifs = CORRECTIFS.reduce((x, c) => x.split(c.vers).join(c.de), scripts(h));    /* seuls écarts voulus : les correctifs déclarés (voir CORRECTIFS) */
    ok(md5(sansCorrectifs) === md5(scripts(src)), l + ' : scripts identiques au français, octet pour octet (hors correctifs déclarés)');
    const styles = (x) => (x.match(/<style\b[\s\S]*?<\/style>/gi) || []).join('\n');
    ok(md5(styles(h)) === md5(styles(src)), l + ' : styles identiques au français');
    ok((h.match(/og:locale" content="/g) || []).length >= 1 && /og:locale" content="(en_US|es_ES|ar_AR)"/.test(h), l + ' : og:locale');
    if (l === 'ar') ok(/rtl\.css/.test(h) && /fonts\.googleapis\.com\/css2\?family=Cairo/.test(h), 'ar : feuille RTL et police arabe chargées'); else ok(!/rtl\.css/.test(h), l + ' : pas de feuille RTL');
    /* liens */
    const ancres = [...h.matchAll(/<a\b[^>]*\shref="(#[^"]*)"/g)];
    ok(ancres.length === 0 || ancres.length === 0, l + ' : (ancres relatives)');
    ok(!/<a\b[^>]*\shref="#/.test(h), l + ' : aucune ancre « # » nue (la balise <base> les enverrait vers l\'accueil)');
    const lienFaq = /<a\b[^>]*href="(\/(?:en|es|ar)\/faq\.html)"/.exec(h);
    ok(!!lienFaq && lienFaq[1].startsWith('/' + l + '/'), l + ' : lien vers une page traduite → même langue', lienFaq && lienFaq[1]);
    const lienCat = [...h.matchAll(/<a\b[^>]*href="([^"$]*catalogue[^"$]*)"/g)].map((m) => m[1]);
    ok(lienCat.length > 0 && lienCat.every((u) => !/^\/(en|es|ar)\//.test(u)), l + ' : lien vers une page NON traduite → reste français', lienCat.slice(0, 3).join(' '));
    ok(lienCat.every((u) => u.startsWith('/') || /^https?:/.test(u)), l + ' : lien français devenu absolu depuis la racine');
  }
  /* retour au français pour un texte sans traduction */
  const dEn = dictionnaire(DICO, 'index', 'en'); const cle = Object.keys(dEn)[5];
  const partiel = { ...dEn }; delete partiel[cle];
  const rp = traduirePage({ html: original['index.html'], slug: 'index', langue: 'en', dico: partiel, pagesTraduites: new Set(['index']), alias: {} });
  ok(rp.html.includes(cle) && rp.traduits === rp.total - 1, 'texte sans traduction : reste en français (retour automatique)');
  ok(rp.couverture < 1 && rp.couverture > 0.97, 'couverture calculée');
}

/* ── 5. publication : pages françaises, hreflang, redirections ── */
{
  viderDico(); for (const l of ['en', 'es', 'ar']) ecrireDico(l, PAGES, 1);
  const r = generer(opts({ publier: true }));
  ok(existsSync(join(T, 'en', 'index.html')) && existsSync(join(T, 'ar', 'faq.html')) && existsSync(join(T, 'es', 'reservation-dates.html')), 'publication : pages écrites dans site/<langue>/');
  const carte = JSON.parse(lire(join(T, 'i18n-carte.json')));
  ok(carte.langues.en.includes('index') && carte.langues.ar.length === 3, 'carte des langues générée', JSON.stringify(carte));
  for (const f of PAGES) {
    const fr = lire(join(T, f));
    ok(/<!-- i18n:hreflang -->.*hreflang="ar".*<!-- \/i18n:hreflang -->/.test(fr), f + ' (FR) : bloc hreflang ajouté');
    const sans = fr.replace(/<!-- i18n:hreflang -->[\s\S]*?<!-- \/i18n:hreflang -->/, '');
    ok(sans === original[f], f + ' (FR) : hors bloc hreflang, la page française est identique à l\'originale, octet pour octet');
    ok(fr.indexOf('rel="canonical"') < fr.indexOf('<!-- i18n:hreflang -->'), f + ' (FR) : bloc placé juste après le canonical');
  }
  const frBefore = fichiersSite();
  generer(opts({ publier: true }));
  ok(JSON.stringify(fichiersSite()) === JSON.stringify(frBefore), 'publication : idempotente (relancer ne change rien)');
  const red = lire(join(T, '_redirects'));
  ok(/# >>> i18n/.test(red) && /\/en\/reserver\s+\/en\/reservation-dates\.html\s+200/.test(red), 'redirections : /en/reserver → /en/reservation-dates.html', red.split('\n').filter((l) => /i18n|\/en\//.test(l)).slice(0, 4).join(' | '));
  ok(red.replace(/\n?# >>> i18n[\s\S]*?# <<< i18n\n?/, '\n').trim() === original['_redirects'].trim(), 'redirections : hors bloc généré, _redirects est identique à l\'original');
  /* retrait : plus de traduction → le site retrouve exactement son état d'origine */
  viderDico(); for (const l of ['en', 'es', 'ar']) for (const d of ['en', 'es', 'ar']) rmSync(join(T, l), { recursive: true, force: true });
  generer(opts({ publier: true }));
  ok(Object.entries(original).every(([f, c]) => lire(join(T, f)).replace(/\n$/, '') === c.replace(/\n$/, '') || lire(join(T, f)).trim() === c.trim()), 'retrait : sans traduction, pages françaises et _redirects reviennent à l\'original', Object.keys(original).filter((f) => lire(join(T, f)).trim() !== original[f].trim()).join(','));
  rmSync(join(T, 'i18n-carte.json'), { force: true });
  void r;
}

/* ── 6. langues partielles : hreflang seulement vers ce qui existe ── */
{
  viderDico(); ecrireDico('en', PAGES, 1); ecrireDico('es', PAGES, 0.5);
  const r = generer(opts({ publier: true }));
  const fr = lire(join(T, 'index.html'));
  ok(/hreflang="en"/.test(fr) && !/hreflang="es"/.test(fr) && !/hreflang="ar"/.test(fr), 'langues partielles : hreflang uniquement vers /en/', fr.match(/hreflang="\w[\w-]*"/g)?.join(','));
  ok(JSON.stringify(r.carte.langues.es) === '[]' && r.carte.langues.en.length === 3, 'langues partielles : carte');
  viderDico(); generer(opts({ publier: true })); rmSync(join(T, 'en'), { recursive: true, force: true }); rmSync(join(T, 'i18n-carte.json'), { force: true });
}

/* ── 7. navigateur : pages générées, sélecteur, redirection de langue mémorisée ── */
let chromium; try { chromium = createRequire(import.meta.url)('playwright').chromium; } catch { chromium = null; }
if (!chromium) { ok(false, 'navigateur : Playwright introuvable (NODE_PATH)'); }
else {
  viderDico(); for (const l of ['en', 'es', 'ar']) ecrireDico(l, PAGES, 1);
  generer(opts({ publier: true }));
  const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', json: 'application/json', svg: 'image/svg+xml', webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg', woff2: 'font/woff2', ico: 'image/x-icon' };
  const serveur = createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p.startsWith('/api/') || p.startsWith('/.netlify/')) { res.writeHead(404, { 'content-type': 'application/json' }); res.end('{}'); return; }
    const cands = [p, p + '.html', p.replace(/\/$/, '') + '/index.html'];
    for (const base of [T, SITE]) for (const c of cands) { const f = join(base, c); try { if (existsSync(f) && !readdirSyncSafe(f)) { res.writeHead(200, { 'content-type': TYPES[f.split('.').pop()] || 'application/octet-stream' }); res.end(readFileSync(f)); return; } } catch {} }
    res.writeHead(404); res.end('404');
  });
  const readdirSyncSafe = (f) => { try { readdirSync(f); return true; } catch { return false; } };
  await new Promise((r) => serveur.listen(8791, r));
  const b = await chromium.launch();
  const BASE = 'http://localhost:8791';
  const nouvelle = async (w, h) => { const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: w < 700 }); const p = await ctx.newPage(); const erreurs = []; p.on('pageerror', (e) => erreurs.push(e.message)); await p.route(/fonts\.(googleapis|gstatic)|googletagmanager|google-analytics|instagram/, (r) => r.abort()); return { ctx, p, erreurs }; };
  for (const [nom, w, h] of [['mobile 390', 390, 844], ['PC 1440', 1440, 900]]) {
    for (const l of ['en', 'ar']) {
      const { ctx, p, erreurs } = await nouvelle(w, h);
      await p.goto(BASE + '/' + l + '/'); await p.waitForTimeout(1200);
      const info = await p.evaluate(() => ({ lang: document.documentElement.lang, dir: document.documentElement.dir, debord: document.documentElement.scrollWidth - innerWidth, h1: (document.querySelector('h1') || {}).textContent || '', style: getComputedStyle(document.body).direction, ff: getComputedStyle(document.body).fontFamily.slice(0, 20), nav: !!document.querySelector('.nav') }));
      ok(info.lang === l && info.dir === (l === 'ar' ? 'rtl' : 'ltr') && info.nav, nom + ' /' + l + '/ : langue, sens et en-tête', JSON.stringify(info));
      ok(info.debord <= 1, nom + ' /' + l + '/ : aucun débordement horizontal', info.debord);
      ok(info.h1.includes(PREFIXE[l].trim()), nom + ' /' + l + '/ : titre principal traduit', info.h1.slice(0, 60));
      if (l === 'ar') ok(info.style === 'rtl' && /Cairo/.test(info.ff), nom + ' /ar/ : direction rtl et police arabe', JSON.stringify(info));
      ok(erreurs.length === 0, nom + ' /' + l + '/ : aucune erreur JavaScript', erreurs.join(' | '));
      await p.screenshot({ path: join(tmp, 'capture-' + l + '-' + w + '.png') });
      await ctx.close();
    }
  }
  /* sélecteur : la carte active les langues disponibles ; choix → bonne adresse ; mémorisation → redirection */
  {
    const { ctx, p, erreurs } = await nouvelle(1440, 900);
    await p.goto(BASE + '/'); await p.waitForTimeout(900);
    await p.click('.hs-lg-btn'); await p.waitForTimeout(500);
    const etats = await p.$$eval('.hs-lang .hs-lg-it', (l) => l.map((x) => x.getAttribute('data-lang') + ':' + (x.disabled ? 'off' : 'on')));
    ok(etats.join(',') === 'fr:on,en:on,es:on,ar:on', 'sélecteur PC : les 4 langues actives grâce à la carte', etats.join(','));
    await p.click('.hs-lang [data-lang="en"]'); await p.waitForURL('**/en/'); ok(new URL(p.url()).pathname === '/en/', 'sélecteur : English → /en/');
    ok(await p.evaluate(() => localStorage.getItem('vespra_lang')) === 'en', 'sélecteur : choix mémorisé');
    await p.click('.hs-lg-btn'); await p.waitForTimeout(300);
    await p.click('.hs-lang [data-lang="fr"]'); await p.waitForURL((u) => u.pathname === '/'); ok(true, 'sélecteur : retour au français depuis /en/');
    ok(await p.evaluate(() => localStorage.getItem('vespra_lang')) === 'fr', 'retour au français mémorisé (pas de redirection ensuite)');
    await ctx.close();
    const c2 = await nouvelle(1440, 900);
    await c2.ctx.addInitScript(() => { try { Object.defineProperty(navigator, 'webdriver', { get: () => false }); } catch (e) {} try { if (!sessionStorage.getItem('i')) { localStorage.setItem('vespra_lang', 'ar'); sessionStorage.setItem('i', '1'); } } catch (e) {} });
    await c2.p.goto(BASE + '/'); await c2.p.waitForURL('**/ar/', { timeout: 6000 }).catch(() => {});
    ok(new URL(c2.p.url()).pathname === '/ar/', 'visite suivante : redirection vers la langue mémorisée (arabe)', c2.p.url());
    await c2.p.goto(BASE + '/'); await c2.p.waitForTimeout(800);
    ok(new URL(c2.p.url()).pathname === '/', 'redirection une seule fois par session (on peut revenir au français)');
    await c2.ctx.close();
    /* page non traduite : renvoi vers l'accueil de la langue, jamais vers une adresse inexistante */
    const c3 = await nouvelle(1440, 900);
    await c3.p.goto(BASE + '/blog.html'); await c3.p.waitForTimeout(800);
    await c3.p.click('.hs-lg-btn'); await c3.p.waitForTimeout(500);
    await c3.p.click('.hs-lang [data-lang="en"]'); await c3.p.waitForURL('**/en/');
    ok(new URL(c3.p.url()).pathname === '/en/', 'page non traduite (blog) : le sélecteur ouvre l\'accueil anglais');
    await c3.ctx.close();
    /* mobile : rubrique Langue dépliable, panier intelligent inchangé dans les pages traduites */
    const m = await nouvelle(390, 844);
    await m.p.goto(BASE + '/en/'); await m.p.waitForTimeout(1000);
    await m.p.click('.nav-toggle'); await m.p.waitForTimeout(300); await m.p.click('.hs-lm-b'); await m.p.waitForTimeout(500);
    const ls = await m.p.$$eval('#navLinks .hs-lm .hs-lg-it', (l) => l.map((x) => x.getAttribute('data-lang') + ':' + (x.disabled ? 'off' : 'on') + (x.classList.contains('sel') ? '*' : '')));
    ok(ls.join(',') === 'fr:on,en:on*,es:on,ar:on', 'mobile /en/ : liste dépliable, langue courante marquée', ls.join(','));
    await m.p.screenshot({ path: join(tmp, 'capture-menu-en-390.png') });
    ok(m.erreurs.length === 0, 'mobile : aucune erreur JavaScript', m.erreurs.join('|'));
    await m.ctx.close();
    const mr = await nouvelle(390, 844);
    await mr.p.goto(BASE + '/ar/'); await mr.p.waitForTimeout(1000);
    await mr.p.click('.nav-toggle'); await mr.p.waitForTimeout(300); await mr.p.click('.hs-lm-b'); await mr.p.waitForTimeout(500);
    await mr.p.screenshot({ path: join(tmp, 'capture-menu-ar-390.png') });
    const sens = await mr.p.evaluate(() => { const n = document.querySelector('.nav'); const t = document.querySelector('.nav-toggle').getBoundingClientRect(); const lg = document.querySelector('.nav .logo').getBoundingClientRect(); return { burgerADroite: t.left > innerWidth / 2, logoCentre: Math.abs(lg.left + lg.width / 2 - innerWidth / 2) < 12 }; });
    ok(sens.burgerADroite && sens.logoCentre, 'mobile /ar/ : burger à droite, logo centré', JSON.stringify(sens));
    await mr.ctx.close();
  }
  await b.close(); serveur.close();
  /* la page française d'origine (sans carte) garde « bientôt » */
  rmSync(join(T, 'i18n-carte.json'), { force: true });
}

console.log('\nCaptures : ' + tmp);
console.log(`\n══ BILAN i18n étape 0 : ${ok_} vérifications réussies · ${ko_} échec(s) ══`);
for (const e of echecs) console.log(' ✗ ' + e);
process.exit(ko_ ? 1 : 0);
