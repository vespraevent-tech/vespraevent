/* ════════════════════════════════════════════════════════════════════
   PRÉPRODUCTION — isolation complète des données
   ────────────────────────────────────────────────────────────────────
   Trois états, décidés à CHAQUE appel (jamais mémorisés) par etat() :
     « production » : domaine réel ou version publiée → comportement STRICTEMENT inchangé (passage direct).
     « preprod »    : version de test (brouillon, branche, aperçu) → lecture des vraies données, écriture uniquement dans des copies de test.
     « incertain »  : impossible de savoir → AUCUNE écriture, AUCUN appel sortant qui modifie quoi que ce soit (lecture seule).

   En préproduction :
   • Netlify Blobs / Supabase : toute écriture va dans une surcouche (stockages « pp--<nom> » ; suppressions notées dans « ppx--<nom> »).
     Lecture : la surcouche d'abord, puis la vraie donnée. Une écriture Supabase directe est refusée.
   • Cloudflare R2 : écritures sous « preprod/… » (voir _r2.mjs) ; le vrai fichier n'est jamais écrit ni supprimé.
   • E-mails (Resend) : JAMAIS envoyés ; enregistrés dans pp--courriels (GET /api/preprod/courriels).
   • Formulaires : jamais envoyés aux vrais formulaires Netlify ; enregistrés dans la surcouche.
   • API Netlify : lectures permises, tout le reste simulé.
   • Tout autre appel sortant qui modifie (POST, PUT, PATCH, DELETE) vers un autre service : refusé.
   • Les appels du site vers son adresse de production sont renvoyés vers la version de test.
   ════════════════════════════════════════════════════════════════════ */
import { getStore as getStoreBlobs } from './_blobs.mjs';

const DOMAINES_PROD = ['www.vespraevent.fr', 'vespraevent.fr'];
const REGEX_BROUILLON = /--[a-z0-9-]+\.netlify\.app$/;
const LECTURE = new Set(['GET', 'HEAD']);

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

/* 'production' | 'preprod' | 'incertain'
   Règles (la première qui s'applique) :
     1. version non publiée (deploy.published === false) OU adresse « …--site.netlify.app »  → preprod
     2. version publiée (deploy.published === true) OU domaine réel                          → production
     3. sinon (aucun contexte, adresse inconnue, erreur de lecture)                          → incertain  */
export function etat() {
  try {
    const c = contexte();
    if (!c) return 'incertain';
    const h = hoteRequete();
    const pub = c.deploy ? c.deploy.published : undefined;
    if (pub === false || REGEX_BROUILLON.test(h)) return 'preprod';
    const hp = hoteProd();
    if (pub === true || (h && (DOMAINES_PROD.includes(h) || (hp && h === hp)))) return 'production';
    return 'incertain';
  } catch { return 'incertain'; }
}
export const estPreprod = () => etat() === 'preprod';
export const estProduction = () => etat() === 'production';
export function environnement() {
  const c = contexte();
  return {
    environnement: etat(),
    hote: hoteRequete(),
    deploiement: (c && c.deploy && c.deploy.id) || null,
    publie: c && c.deploy ? c.deploy.published : null,
  };
}
export function erreurBloque(quoi) {
  const e = estPreprod() ? 'préproduction' : 'environnement incertain';
  console.error('BLOQUÉ (' + e + ') :', quoi);
  return new Error('Bloqué (' + e + ') : ' + quoi);
}

/* ── surcouche des stockages ─────────────────────────────────────────── */
export const PREFIXE_SURCOUCHE = 'pp--';
export const PREFIXE_SUPPRIMES = 'ppx--';
const fort = (nom) => {
  if (!nom.startsWith(PREFIXE_SURCOUCHE) && !nom.startsWith(PREFIXE_SUPPRIMES)) throw new Error('Surcouche : nom de stockage de test invalide : ' + nom);
  return { name: nom, consistency: 'strong' };
};
const nomDe = (entree) => (typeof entree === 'string' ? entree : entree && entree.name) || '';
export function storeSurcouche(nom) { return getStoreBlobs(fort(PREFIXE_SURCOUCHE + nom)); }
export function storeSupprimes(nom) { return getStoreBlobs(fort(PREFIXE_SUPPRIMES + nom)); }

async function noterStockage(nom) {
  if (nom === '_preprod') return;
  await getStoreBlobs(fort(PREFIXE_SURCOUCHE + '_preprod')).set('stockages/' + nom, '1');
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
    if (etat() !== 'preprod') return this._reel[m](key, o);       /* production et incertain : lecture directe */
    const e = await this._etat(key);
    if (e === 'pp') return this._pp[m](key, o);
    if (e === 'supprime') return null;
    return this._reel[m](key, o);
  }
  get(key, o) { return this._lire('get', key, o); }
  getWithMetadata(key, o) { return this._lire('getWithMetadata', key, o); }
  getMetadata(key, o) { return this._lire('getMetadata', key, o); }

  async _ecrire(m, key, data, o) {
    const s = etat();
    if (s === 'production') return this._reel[m](key, data, o);
    if (s !== 'preprod') throw erreurBloque('écriture dans ' + this.name + '/' + key);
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
    const s = etat();
    if (s === 'production') return this._reel.delete(key);
    if (s !== 'preprod') throw erreurBloque('suppression de ' + this.name + '/' + key);
    await noterStockage(this.name);
    await this._pp.delete(key).catch(() => {});
    await this._tb.set(key, '1');
  }

  async list(options = {}) {
    if (etat() !== 'preprod') return this._reel.list(options);
    if (options.paginate || options.directories) throw erreurBloque('list(paginate/directories) non pris en charge en préproduction');
    const [r, p, t] = await Promise.all([this._reel.list(options), this._pp.list(options), this._tb.list(options)]);
    const morts = new Set(((t && t.blobs) || []).map((b) => b.key));
    const parCle = new Map();
    for (const b of (r && r.blobs) || []) if (!morts.has(b.key)) parCle.set(b.key, b);
    for (const b of (p && p.blobs) || []) parCle.set(b.key, b);
    const blobs = [...parCle.values()].sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
    return { blobs, directories: [] };
  }
}

/* Enveloppe un stockage réel. Toute méthode inconnue (deleteAll, getListIterator…) est REFUSÉE hors production :
   elle atteindrait le vrai stockage sans passer par la surcouche. */
export function isoler(reel, entree) {
  const nom = nomDe(entree);
  if (!nom) return reel;
  const s = new StoreIsole(nom, reel);
  return new Proxy(s, {
    get(t, p, rcv) {
      if (p in t) return Reflect.get(t, p, rcv);
      const v = reel[p];
      if (typeof v !== 'function') return v;
      return (...a) => {
        if (etat() !== 'production') throw erreurBloque('méthode de stockage non isolée : ' + String(p));
        return v.apply(reel, a);
      };
    },
  });
}
export function getStore(entree, options) {
  return isoler(getStoreBlobs(entree, options), entree);
}

/* ── appels réseau sortants ──────────────────────────────────────────── */
const json = (x, status = 200) => new Response(JSON.stringify(x), { status, headers: { 'content-type': 'application/json' } });
const alea = () => Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
const hoteDe = (v) => { try { return new URL(String(v || '')).host.toLowerCase(); } catch { return ''; } };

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

async function fetchGarde(FETCH0, entree, init) {
  const s = etat();
  if (s === 'production') return FETCH0(entree, init);
  const estReq = typeof Request !== 'undefined' && entree instanceof Request;
  let url;
  try { url = new URL(estReq ? entree.url : String(entree)); } catch { throw erreurBloque('adresse illisible'); }
  const methode = String((init && init.method) || (estReq ? entree.method : 'GET')).toUpperCase();
  const lecture = LECTURE.has(methode);
  const hote = url.host.toLowerCase();
  const prod = [...DOMAINES_PROD, hoteProd()].filter(Boolean);

  /* environnement incertain : lecture seule, tout ce qui modifie est refusé */
  if (s !== 'preprod') {
    if (lecture) return FETCH0(entree, init);
    throw erreurBloque(methode + ' ' + hote + url.pathname);
  }

  /* 1. appels du site vers son adresse de production → vers la version de test (même pour les lectures) */
  if (prod.includes(hote)) {
    const o = origineRequete();
    if (!o) throw erreurBloque('adresse de la version de test inconnue : appel vers la production refusé');
    const nu = new URL(url.pathname + url.search, o);
    if (methode === 'POST' && nu.pathname === '/') nu.pathname = '/api/preprod/formulaire';   /* formulaire Netlify */
    if (estReq) return FETCH0(new Request(nu, entree), init);
    return FETCH0(nu.toString(), init);
  }

  /* 2. lectures : permises */
  if (lecture) return FETCH0(entree, init);

  /* 3. e-mails : enregistrés, jamais envoyés */
  if (hote === 'api.resend.com') {
    const corps = estReq ? await entree.clone().text() : init && init.body;
    const liste = await noterCourriel(url.pathname, typeof corps === 'string' ? corps : '');
    return json(url.pathname.endsWith('/batch') ? { data: liste.map(() => ({ id: 'preprod-' + alea() })) } : { id: 'preprod-' + alea() });
  }

  /* 4. API Netlify : suppressions de soumissions simulées dans la surcouche, le reste simulé */
  if (hote === 'api.netlify.com') {
    const ch = url.pathname.replace(/^\/api\/v1/, '');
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

  /* 5. Supabase : seule la lecture en lot (rpc/kv_liste) peut utiliser POST */
  if (hote === hoteDe(process.env.SUPABASE_URL)) {
    if (methode === 'POST' && url.pathname === '/rest/v1/rpc/kv_liste') return FETCH0(entree, init);
    throw erreurBloque('écriture Supabase directe : ' + methode + ' ' + url.pathname);
  }

  /* 6. Cloudflare R2 : uniquement sous « preprod/ » */
  if (hote === hoteDe(process.env.R2_ENDPOINT)) {
    const bucket = String(process.env.R2_BUCKET || '').trim();
    const rel = decodeURIComponent(url.pathname).replace(/^\/+/, '');
    if (bucket && rel.startsWith(bucket + '/preprod/')) return FETCH0(entree, init);
    throw erreurBloque('écriture R2 hors « preprod/ » : ' + methode + ' ' + url.pathname);
  }

  /* 7. tout autre service : refusé */
  throw erreurBloque(methode + ' ' + hote + url.pathname);
}

/* Lectures de l'API Netlify en préproduction : les demandes de test s'ajoutent, celles supprimées pendant les tests disparaissent. */
async function lectureNetlify(FETCH0, entree, init, url) {
  const r = await FETCH0(entree, init);
  if (!r.ok) return r;
  const ch = url.pathname.replace(/^\/api\/v1/, '');
  if (/^\/sites\/[^/]+\/forms$/.test(ch)) {
    try { for (const f of await r.clone().json()) nomsFormulaires.set(f.id, f.name); } catch { /* sans gravité */ }
    return r;
  }
  const m = /^\/forms\/([^/]+)\/submissions$/.exec(ch);
  if (!m) return r;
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

/* installé une seule fois par processus ; en production : passage direct */
if (!globalThis.__vespraPreprodFetch) {
  const FETCH0 = globalThis.fetch.bind(globalThis);
  globalThis.__vespraPreprodFetch = true;
  globalThis.fetch = function (entree, init) {
    if (etat() === 'preprod') {
      try {
        const estReq = typeof Request !== 'undefined' && entree instanceof Request;
        const u = new URL(estReq ? entree.url : String(entree));
        const m = String((init && init.method) || (estReq ? entree.method : 'GET')).toUpperCase();
        if (u.host.toLowerCase() === 'api.netlify.com' && LECTURE.has(m)) return lectureNetlify(FETCH0, entree, init, u);
      } catch { /* adresse illisible : fetchGarde la refusera */ }
    }
    return fetchGarde(FETCH0, entree, init);
  };
}

/* ── soumissions de formulaires en préproduction ────────────────────── */
export async function enregistrerSoumission(nomForm, donnees) {
  if (etat() !== 'preprod') throw erreurBloque('enregistrement de formulaire hors préproduction');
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
  if (etat() !== 'preprod') throw erreurBloque('effacement de la surcouche hors préproduction');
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
