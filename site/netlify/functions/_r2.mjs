/* ════════════════════════════════════════════════════
   Cloudflare R2 — stockage des photos et des vidéos
   ────────────────────────────────────────────────────
   R2 parle le protocole S3. Ce fichier signe les requêtes (AWS Signature v4) sans aucune bibliothèque,
   pour que le dossier reste déployable par simple glisser-déposer.

   Variables Netlify (jamais dans le code) :
     R2_ENDPOINT           https://<identifiant>.eu.r2.cloudflarestorage.com   (« .eu. » pour un espace européen)
     R2_BUCKET             nom du compartiment
     R2_ACCESS_KEY_ID      ID de clé d'accès
     R2_SECRET_ACCESS_KEY  clé d'accès secrète
   Tant qu'elles ne sont pas toutes définies, rien ne change : les fichiers restent dans Netlify Blobs.
   ════════════════════════════════════════════════════ */
import { createHash, createHmac } from 'node:crypto';
import { etat, erreurBloque } from './_preprod.mjs';

const env = () => ({
  ep: String(process.env.R2_ENDPOINT || '').trim().replace(/\/+$/, ''),
  bucket: String(process.env.R2_BUCKET || '').trim(),
  ak: String(process.env.R2_ACCESS_KEY_ID || '').trim(),
  sk: String(process.env.R2_SECRET_ACCESS_KEY || '').trim(),
});
export const r2Actif = () => { const e = env(); return !!(e.ep && e.bucket && e.ak && e.sk); };

const sha = (d) => createHash('sha256').update(d).digest('hex');
const hmac = (k, d) => createHmac('sha256', k).update(d).digest();
const enc = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());
const encChemin = (cle) => String(cle).split('/').map(enc).join('/');
const VIDE = sha('');

/* Signature AWS v4. `date` et `region` sont réglables pour le test sur le vecteur officiel. */
export function signer({ method, host, path, query, headers, payloadHash, ak, sk, region = 'auto', service = 's3', date = new Date() }) {
  const amz = date.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const jour = amz.slice(0, 8);
  const h = Object.assign({}, headers || {}, { host, 'x-amz-content-sha256': payloadHash, 'x-amz-date': amz });
  const noms = Object.keys(h).map((k) => k.toLowerCase()).sort();
  const val = (n) => String(h[Object.keys(h).find((x) => x.toLowerCase() === n)]).trim().replace(/\s+/g, ' ');
  const canonH = noms.map((n) => n + ':' + val(n) + '\n').join('');
  const signed = noms.join(';');
  const cq = Object.keys(query || {}).sort().map((k) => enc(k) + '=' + enc(query[k])).join('&');
  const canon = [method, path, cq, canonH, signed, payloadHash].join('\n');
  const portee = jour + '/' + region + '/' + service + '/aws4_request';
  const aSigner = ['AWS4-HMAC-SHA256', amz, portee, sha(canon)].join('\n');
  const cle = hmac(hmac(hmac(hmac('AWS4' + sk, jour), region), service), 'aws4_request');
  const signature = createHmac('sha256', cle).update(aSigner).digest('hex');
  return { amz, headers: h, authorization: 'AWS4-HMAC-SHA256 Credential=' + ak + '/' + portee + ', SignedHeaders=' + signed + ', Signature=' + signature };
}

/* Préproduction : les fichiers écrits pendant les tests vont sous « preprod/… » ; la lecture cherche d'abord là,
   puis le vrai fichier ; une suppression n'efface que la copie de test (le vrai fichier n'est jamais touché). */
export const PREFIXE_PREPROD = 'preprod/';
async function appel(methode, cle, opts = {}) {
  const e = etat();
  if (e === 'production') return appelBrut(methode, cle, opts);
  const lecture = methode === 'GET' || methode === 'HEAD';
  if (e !== 'preprod') {                                   /* environnement incertain : lecture seule */
    if (lecture) return appelBrut(methode, cle, opts);
    throw erreurBloque('R2 ' + methode + ' ' + cle);
  }
  if (!cle) { if (lecture) return appelBrut(methode, cle, opts); throw erreurBloque('R2 ' + methode + ' sur le compartiment'); }
  const pp = PREFIXE_PREPROD + cle;
  if (lecture) {
    const t = await appelBrut('HEAD', pp);
    if (t.ok) return methode === 'HEAD' ? t : appelBrut(methode, pp, opts);
    return appelBrut(methode, cle, opts);
  }
  return appelBrut(methode, pp, opts);        /* PUT, POST (envoi en morceaux), DELETE : toujours la copie de test */
}
async function appelBrut(methode, cle, { query, corps, entetes: sup } = {}) {
  const e = env();
  const u = new URL(e.ep);
  const chemin = '/' + enc(e.bucket) + (cle ? '/' + encChemin(cle) : '');
  const octets = corps == null ? null : (Buffer.isBuffer(corps) ? corps : Buffer.from(corps instanceof ArrayBuffer ? new Uint8Array(corps) : corps));
  const s = signer({ method: methode, host: u.host, path: chemin, query, headers: {}, payloadHash: octets ? sha(octets) : VIDE, ak: e.ak, sk: e.sk });
  const qs = Object.keys(query || {}).sort().map((k) => enc(k) + '=' + enc(query[k])).join('&');
  const entetes = { 'x-amz-content-sha256': s.headers['x-amz-content-sha256'], 'x-amz-date': s.amz, Authorization: s.authorization };
  if (octets) entetes['Content-Length'] = String(octets.length);
  Object.assign(entetes, sup || {});
  return fetch(e.ep + chemin + (qs ? '?' + qs : ''), { method: methode, headers: entetes, body: octets || undefined });
}

/* Lien de téléchargement temporaire (signé dans l'adresse) : le fichier part directement de R2, sans passer par une fonction du site */
export function presigner({ host, path, ak, sk, region = 'auto', secondes = 600, extra = {}, date = new Date() }) {
  const amz = date.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const jour = amz.slice(0, 8);
  const portee = jour + '/' + region + '/s3/aws4_request';
  const q = Object.assign({ 'X-Amz-Algorithm': 'AWS4-HMAC-SHA256', 'X-Amz-Credential': ak + '/' + portee, 'X-Amz-Date': amz, 'X-Amz-Expires': String(secondes), 'X-Amz-SignedHeaders': 'host' }, extra);
  const cq = Object.keys(q).sort().map((k) => enc(k) + '=' + enc(q[k])).join('&');
  const canon = ['GET', path, cq, 'host:' + host + '\n', 'host', 'UNSIGNED-PAYLOAD'].join('\n');
  const aSigner = ['AWS4-HMAC-SHA256', amz, portee, sha(canon)].join('\n');
  const cle = hmac(hmac(hmac(hmac('AWS4' + sk, jour), region), 's3'), 'aws4_request');
  return cq + '&X-Amz-Signature=' + createHmac('sha256', cle).update(aSigner).digest('hex');
}
export async function r2LienTemporaire(cle, secondes = 600, nomFichier = '', typeMime = '') {
  if (etat() === 'preprod' && (await appelBrut('HEAD', PREFIXE_PREPROD + cle)).ok) cle = PREFIXE_PREPROD + cle;
  const e = env(), u = new URL(e.ep);
  const extra = nomFichier ? { 'response-content-disposition': 'attachment; filename="' + String(nomFichier).replace(/"/g, '') + '"' } : {};
  if (typeMime) extra['response-content-type'] = String(typeMime);   /* R2 ne connaît pas le type du fichier : sans cela, les lecteurs reçoivent « binary/octet-stream » */
  return e.ep + '/' + enc(e.bucket) + '/' + encChemin(cle) + '?' + presigner({ host: u.host, path: '/' + enc(e.bucket) + '/' + encChemin(cle), ak: e.ak, sk: e.sk, secondes, extra });
}
export async function r2Existe(cle) {
  const r = await appel('HEAD', cle);
  return r.ok;
}

export async function r2Put(cle, donnees) {
  const r = await appel('PUT', cle, { corps: donnees });
  if (!r.ok) throw new Error('R2 écriture refusée (' + r.status + ') : ' + (await r.text().catch(() => '')).slice(0, 200));
  return true;
}
export async function r2Get(cle) {
  const r = await appel('GET', cle);
  if (r.status === 404) return null;
  if (!r.ok) throw new Error('R2 lecture refusée (' + r.status + ')');
  return r.arrayBuffer();
}
export async function r2Delete(cle) {
  const r = await appel('DELETE', cle);
  if (!r.ok && r.status !== 404) throw new Error('R2 suppression refusée (' + r.status + ')');
  return true;
}
export async function r2Lister(prefixe) {
  if (etat() !== 'preprod') return r2ListerBrut(prefixe);
  const [reelles, test] = await Promise.all([r2ListerBrut(prefixe), r2ListerBrut(PREFIXE_PREPROD + prefixe)]);
  return [...new Set([...reelles, ...test.map((k) => k.slice(PREFIXE_PREPROD.length))])].sort();
}
/* effacement des fichiers de test (préproduction uniquement) */
export async function r2EffacerPreprod() {
  if (etat() !== 'preprod') throw erreurBloque('effacement des fichiers de test hors préproduction');
  const cles = (await r2ListerBrut(PREFIXE_PREPROD)).filter((k) => k.startsWith(PREFIXE_PREPROD));   /* jamais un fichier réel */
  for (const k of cles) await appelBrut('DELETE', k).catch(() => {});
  return cles.length;
}
async function r2ListerBrut(prefixe) {
  const cles = []; let suite = '';
  for (let i = 0; i < 200; i++) {
    const q = { 'list-type': '2', prefix: prefixe };
    if (suite) q['continuation-token'] = suite;
    const r = await appelBrut('GET', '', { query: q });
    if (!r.ok) throw new Error('R2 liste refusée (' + r.status + ')');
    const x = await r.text();
    for (const m of x.matchAll(/<Key>([^<]*)<\/Key>/g)) cles.push(m[1].replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'"));
    const t = /<NextContinuationToken>([^<]*)<\/NextContinuationToken>/.exec(x);
    if (/<IsTruncated>true<\/IsTruncated>/.test(x) && t) suite = t[1].replace(/&amp;/g, '&'); else break;
  }
  return cles;
}
export async function r2SupprimerPrefixe(prefixe) {
  for (const k of await r2Lister(prefixe)) await r2Delete(k).catch(() => {});
}

/* ── points d'entrée utilisés par le reste du site : R2 si configuré, sinon Netlify Blobs ── */
export async function binEcrire(st, cle, donnees) {
  if (r2Actif()) {
    try { await r2Put(cle, donnees); return 'r2'; }
    catch (e) {
      /* repli d'urgence : Cloudflare refuse l'écriture (espace plein, panne…) → la vidéo est gardée dans Netlify Blobs plutôt que perdue.
         La lecture (binLire) et la suppression (binSupprimer) cherchent déjà aux deux endroits. */
      console.error('R2 écriture impossible, repli sur Netlify Blobs :', cle, e && e.message);
      await st.set(cle, donnees); return 'blobs';
    }
  }
  await st.set(cle, donnees); return 'blobs';
}
export async function binLire(st, cle) {
  if (r2Actif()) {
    try { const b = await r2Get(cle); if (b) return b; } catch (e) { console.error('R2 lecture :', e.message); }
  }
  /* repli : fichiers anciens, enregistrés avant R2 */
  return st.get(cle, { type: 'arrayBuffer' }).catch(() => null);
}
export async function binSupprimer(st, cle) {
  if (r2Actif()) await r2Delete(cle).catch((e) => console.error('R2 suppression :', e.message));
  await st.delete(cle).catch(() => {});
}

/* Lecture d'une vidéo par morceaux (Range) servie par le site lui-même : le lecteur du navigateur ne dépend plus d'une adresse Cloudflare tierce.
   Chaque réponse reste sous ~4 Mo (limite des fonctions) ; le navigateur redemande la suite tout seul. */
const MORCEAU = 4 * 1024 * 1024;
export async function r2Plage(cle, enteteRange, typeMime, enTetes = {}) {
  const tete = await appel('HEAD', cle);
  if (!tete.ok) return new Response('Vidéo introuvable', { status: tete.status === 404 ? 404 : 502 });
  const total = Number(tete.headers.get('content-length')) || 0;
  if (!total) return new Response('Vidéo vide', { status: 404 });
  const rg = /^bytes=(\d*)-(\d*)$/.exec(String(enteteRange || ''));
  let d1 = 0, f1 = Math.min(total - 1, MORCEAU - 1), partiel = false;
  if (rg && (rg[1] !== '' || rg[2] !== '')) {
    partiel = true;
    if (rg[1] === '') { d1 = Math.max(0, total - Number(rg[2])); f1 = total - 1; }
    else { d1 = Number(rg[1]); f1 = rg[2] === '' ? total - 1 : Math.min(Number(rg[2]), total - 1); }
    if (d1 > f1 || d1 >= total) return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */' + total } });
    f1 = Math.min(f1, d1 + MORCEAU - 1);
  } else if (total > MORCEAU) partiel = true;
  const r = await appel('GET', cle, { entetes: { Range: 'bytes=' + d1 + '-' + f1 } });
  if (!r.ok) return new Response('Lecture impossible', { status: 502 });
  const corps = new Uint8Array(await r.arrayBuffer());
  const hd = { 'Content-Type': typeMime || 'video/mp4', 'Accept-Ranges': 'bytes', 'Content-Length': String(corps.length), ...enTetes };
  if (!partiel && corps.length === total) return new Response(corps, { status: 200, headers: hd });
  return new Response(corps, { status: 206, headers: { ...hd, 'Content-Range': 'bytes ' + d1 + '-' + (d1 + corps.length - 1) + '/' + total } });
}

/* ── envoi en plusieurs morceaux (gros fichiers : vidéos du site) ──
   Chaque morceau fait au moins 5 Mo (sauf le dernier) : aucune fonction n'a à recoller le fichier. */
export async function r2MultiDebut(cle, typeMime) {
  const r = await appel('POST', cle, { query: { uploads: '' }, entetes: typeMime ? { 'Content-Type': typeMime } : {} });
  const x = await r.text();
  const id = (/<UploadId>([^<]+)<\/UploadId>/.exec(x) || [])[1];
  if (!r.ok || !id) throw new Error('R2 : envoi impossible à démarrer (' + r.status + ')');
  return id;
}
export async function r2MultiPart(cle, uploadId, numero, octets) {
  const r = await appel('PUT', cle, { query: { partNumber: String(numero), uploadId }, corps: octets });
  if (!r.ok) throw new Error('R2 : morceau ' + numero + ' refusé (' + r.status + ')');
  return String(r.headers.get('etag') || '').replace(/"/g, '');
}
export async function r2MultiFin(cle, uploadId, parts) {
  const corps = '<CompleteMultipartUpload>' + parts.map((p) => '<Part><PartNumber>' + p.n + '</PartNumber><ETag>"' + p.etag + '"</ETag></Part>').join('') + '</CompleteMultipartUpload>';
  const r = await appel('POST', cle, { query: { uploadId }, corps: Buffer.from(corps), entetes: { 'Content-Type': 'application/xml' } });
  const x = await r.text();
  if (!r.ok || /<Error>/.test(x)) throw new Error('R2 : assemblage refusé (' + r.status + ') ' + x.slice(0, 160));
  return true;
}
export async function r2Taille(cle) {
  const r = await appel('HEAD', cle);
  return r.ok ? Number(r.headers.get('content-length')) || 0 : 0;
}
