/* Faux « monde extérieur » : Supabase, R2, Resend, API Netlify, site réel — tout en mémoire, tout journalisé. */
import { magasins, journal } from './faux-blobs.mjs';
export { magasins, journal };

export const reseau = [];                    /* chaque requête qui ATTEINT le « vrai » réseau : {hote, methode, chemin, corps} */
export const supa = new Map();               /* Supabase : store\0key -> ligne */
export const r2 = new Map();
export const panne = { r2: false };          /* true : R2 refuse toute écriture (panne simulée) */                 /* R2 : clé -> {octets, type} */
const multi = new Map();                     /* envois en morceaux */
let etagN = 0;

Object.assign(process.env, {
  URL: 'https://www.vespraevent.fr', RESEND_API_KEY: 're_fake', ADMIN_SECRET: 's3cret-test', ADMIN_PASSWORD: 'pw-test',
  VESPRA_TEST_TOKEN: 't'.repeat(40), NETLIFY_ACCESS_TOKEN: 'nt_fake', NOTIFY_TO: 'destinataire@exemple.test',
  SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_x',
  R2_ENDPOINT: 'https://r2.test', R2_BUCKET: 'vespra', R2_ACCESS_KEY_ID: 'ak', R2_SECRET_ACCESS_KEY: 'sk',
});
delete process.env.STOCKAGE;

const rep = (corps, statut = 200, en = {}) => new Response(corps, { status: statut, headers: en });
const rj = (x, s = 200) => rep(JSON.stringify(x), s, { 'content-type': 'application/json' });
const dec = (s) => decodeURIComponent(s);

async function lireCorps(entree, init) {
  const estReq = typeof Request !== 'undefined' && entree instanceof Request;
  const b = estReq ? await entree.clone().text() : init && init.body;
  if (b == null) return '';
  if (typeof b === 'string') return b;
  if (b instanceof Uint8Array || b instanceof ArrayBuffer) return Buffer.from(b instanceof ArrayBuffer ? new Uint8Array(b) : b).toString('latin1');
  return String(b);
}
function octetsDe(entree, init) {
  const b = init && init.body;
  if (b instanceof Uint8Array) return Buffer.from(b);
  if (b instanceof ArrayBuffer) return Buffer.from(new Uint8Array(b));
  return Buffer.from(typeof b === 'string' ? b : '');
}

/* ── Supabase (REST de la table kv) ── */
function supaFiltre(u) {
  const q = u.searchParams; const f = {};
  for (const c of ['store', 'key', 'etag']) { const v = q.get(c); if (v && v.startsWith('eq.')) f[c] = v.slice(3); else if (v && v.startsWith('like.')) f[c + 'Like'] = v.slice(5).replace(/\*$/, ''); }
  return f;
}
const proj = (l, cols) => { const o = {}; for (const c of String(cols || '*').split(',')) o[c] = l[c] ?? null; return o; };
async function supabase(u, methode, entree, init) {
  const chemin = u.pathname.replace('/rest/v1/', '');
  const corps = await lireCorps(entree, init);
  const pref = String((init && init.headers && (init.headers.Prefer || init.headers.prefer)) || '');
  if (chemin === 'rpc/kv_liste') {
    const b = JSON.parse(corps); const out = [];
    for (const l of supa.values()) if (l.store === b.p_store && l.key.startsWith(b.p_prefix)) out.push({ key: l.key, etag: l.etag });
    out.sort((a, c) => (a.key < c.key ? -1 : 1));
    return rj(out.slice(b.p_depart, b.p_depart + b.p_lot));
  }
  if (chemin.startsWith('kv')) {
    const f = supaFiltre(u); const cols = u.searchParams.get('select');
    const trouve = [...supa.values()].filter((l) => (f.store == null || l.store === f.store) && (f.key == null || l.key === f.key) && (f.keyLike == null || l.key.startsWith(f.keyLike)) && (f.etag == null || l.etag === f.etag));
    if (methode === 'GET') return rj(trouve.sort((a, c) => (a.key < c.key ? -1 : 1)).map((l) => proj(l, cols)));
    if (methode === 'DELETE') { for (const l of trouve) supa.delete(l.store + '\0' + l.key); return rep(null, 204); }
    if (methode === 'PATCH') { const ch = JSON.parse(corps); for (const l of trouve) Object.assign(l, ch); return rj(trouve.map((l) => proj(l, cols))); }
    if (methode === 'POST') {
      const l = JSON.parse(corps); const k = l.store + '\0' + l.key; const existe = supa.has(k);
      if (pref.includes('ignore-duplicates')) { if (existe) return rj([]); supa.set(k, l); return rj([proj(l, cols)], 201); }
      supa.set(k, l); return rep(null, 201);
    }
  }
  return rj({ erreur: 'chemin inconnu ' + chemin }, 400);
}

/* ── R2 (protocole S3) ── */
async function r2req(u, methode, entree, init) {
  if (panne.r2 && ['PUT', 'POST', 'DELETE'].includes(methode)) return rep('SlowDown', 503);
  const rel = dec(u.pathname).replace(/^\/vespra\/?/, '');
  const q = u.searchParams;
  if (methode === 'GET' && q.get('list-type') === '2') {
    const p = q.get('prefix') || '';
    const cles = [...r2.keys()].filter((k) => k.startsWith(p)).sort();
    return rep('<ListBucketResult><IsTruncated>false</IsTruncated>' + cles.map((k) => '<Key>' + k + '</Key>').join('') + '</ListBucketResult>', 200, { 'content-type': 'application/xml' });
  }
  if (methode === 'POST' && q.has('uploads')) { const id = 'up' + (++etagN); multi.set(id, { cle: rel, parts: new Map() }); return rep('<InitiateMultipartUploadResult><UploadId>' + id + '</UploadId></InitiateMultipartUploadResult>'); }
  if (methode === 'PUT' && q.has('partNumber')) { const m = multi.get(q.get('uploadId')); m.parts.set(Number(q.get('partNumber')), octetsDe(entree, init)); return rep(null, 200, { etag: '"p' + q.get('partNumber') + '"' }); }
  if (methode === 'POST' && q.has('uploadId')) { const m = multi.get(q.get('uploadId')); r2.set(m.cle, { octets: Buffer.concat([...m.parts.entries()].sort((a, b) => a[0] - b[0]).map((x) => x[1])), type: '' }); multi.delete(q.get('uploadId')); return rep('<CompleteMultipartUploadResult/>'); }
  if (methode === 'PUT') { r2.set(rel, { octets: octetsDe(entree, init), type: '' }); return rep(null, 200, { etag: '"x"' }); }
  if (methode === 'DELETE') { r2.delete(rel); return rep(null, 204); }
  const o = r2.get(rel);
  if (!o) return rep('<Error><Code>NoSuchKey</Code></Error>', 404);
  if (methode === 'HEAD') return rep(null, 200, { 'content-length': String(o.octets.length) });
  const rg = /^bytes=(\d+)-(\d+)$/.exec((init && init.headers && init.headers.Range) || '');
  return rep(rg ? o.octets.subarray(Number(rg[1]), Number(rg[2]) + 1) : o.octets, rg ? 206 : 200);
}

/* ── le « vrai » réseau : tout passe ici, rien ne sort ── */
export async function reseauReel(entree, init) {
  const estReq = typeof Request !== 'undefined' && entree instanceof Request;
  const u = new URL(estReq ? entree.url : String(entree));
  const methode = String((init && init.method) || (estReq ? entree.method : 'GET')).toUpperCase();
  const corps = ['GET', 'HEAD'].includes(methode) ? '' : await lireCorps(entree, init);
  reseau.push({ hote: u.host, methode, chemin: u.pathname + u.search, corps });
  if (u.host === 'sb.test') return supabase(u, methode, entree, init);
  if (u.host === 'r2.test') return r2req(u, methode, entree, init);
  if (u.host === 'api.resend.com') return rj({ id: 'EMAIL-REEL-ENVOYE' });
  if (u.host === 'api.netlify.com') {
    if (methode === 'GET' && /\/forms$/.test(u.pathname)) return rj([{ id: 'f1', name: 'devis' }]);
    if (methode === 'GET' && /\/submissions$/.test(u.pathname)) return rj([{ id: 'reel1', data: { nom: 'Vraie demande' }, created_at: '2026-01-01T00:00:00Z' }]);
    return rj({ ok: true, REEL: true });
  }
  if (u.host === 'www.vespraevent.fr' || u.host === 'vespraevent.fr') return rep(methode === 'POST' ? 'FORMULAIRE-REEL-RECU' : 'page', 200);
  return rep('ok externe', 200);
}
globalThis.fetch = reseauReel;               /* AVANT l'import de _preprod : c'est ce « vrai réseau » qu'il enveloppe */

/* ── contexte Netlify simulé ── */
export const BROUILLON = 'https://5f3c9a1b2c3d4e5f6a7b8c9d--vespra-event.netlify.app';
export function mode(m) {
  if (m === 'production') globalThis.Netlify = { context: { url: 'https://www.vespraevent.fr/api/x', deploy: { published: true, id: 'prod1', context: 'production' } } };
  else if (m === 'preprod') globalThis.Netlify = { context: { url: BROUILLON + '/api/x', deploy: { published: false, id: 'draft1', context: 'deploy-preview' } } };
  else if (m === 'incertain') delete globalThis.Netlify;
  else if (typeof m === 'object') globalThis.Netlify = m;
}
export function reinitialiserMonde() {
  magasins.clear(); journal.length = 0; reseau.length = 0; supa.clear(); r2.clear(); multi.clear();
}
export const instantane = () => JSON.stringify({
  blobsReels: [...magasins.entries()].filter(([n, m]) => !n.startsWith('pp--') && !n.startsWith('ppx--') && m.size > 0).map(([n, m]) => [n, [...m.entries()]]).sort(),
  supabase: [...supa.entries()].sort(),
  r2Reel: [...r2.entries()].filter(([k]) => !k.startsWith('preprod/')).map(([k, v]) => [k, v.octets.toString('latin1')]).sort(),
});
/* écritures qui atteignent les vrais services depuis la préproduction (doit rester vide) */
export const fuites = () => reseau.filter((r) => {
  const ecrit = !['GET', 'HEAD'].includes(r.methode);
  if (!ecrit) return false;
  if (r.hote === 'sb.test') return !r.chemin.includes('rpc/kv_liste');
  if (r.hote === 'r2.test') return !decodeURIComponent(r.chemin).startsWith('/vespra/preprod/');
  if (r.hote.endsWith('--vespra-event.netlify.app')) return false;      /* la version de test elle-même */
  return true;                                                          /* resend, api.netlify, site réel, autres */
});
