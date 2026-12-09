/* ════════════════════════════════════════════════════
   NOTICES PAR QR CODE — adresse permanente par produit (ou groupe de produits)
   ────────────────────────────────────────────────────
   GET /n/<nom-court>   ouvre le PDF actuellement enregistré pour cette notice.
   L'adresse ne change jamais : on remplace le PDF dans le back-office (Documents › Notices)
   et le QR code imprimé, collé sur le matériel, ouvre toujours la dernière version.
   ════════════════════════════════════════════════════ */
import { r2Actif, r2Existe, r2LienTemporaire } from './_r2.mjs';

export const config = { path: '/n/*' };

const page = (titre, texte, status) => new Response(
  `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${titre}</title>`
  + `<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#f4f1ea;font:16px/1.5 Inter,system-ui,sans-serif;color:#1f2a37;text-align:center;padding:24px}main{max-width:420px}h1{font:600 22px Inter,system-ui,sans-serif;color:#0f2237;margin:0 0 10px}p{margin:0;color:#5b6675}</style></head>`
  + `<body><main><h1>${titre}</h1><p>${texte}</p></main></body></html>`,
  { status, headers: { 'content-type': 'text/html; charset=utf-8', 'x-robots-tag': 'noindex', 'cache-control': 'no-store' } });

export default async (request) => {
  const slug = decodeURIComponent(new URL(request.url).pathname.replace(/^\/n\//, '').replace(/\/+$/, '')).toLowerCase();
  if (!/^[a-z0-9-]{1,40}$/.test(slug)) return page('Notice introuvable', 'Ce lien n’est pas valide.', 404);
  try {
    const cle = `notices-qr/${slug}.pdf`;
    if (!r2Actif() || !(await r2Existe(cle))) return page('Notice bientôt disponible', 'Le document n’est pas encore en ligne. Merci de réessayer plus tard ou de nous contacter.', 404);
    /* le PDF part directement de Cloudflare R2 (aucune limite de taille, aucun crédit Netlify pour le fichier) */
    return new Response(null, { status: 302, headers: { Location: await r2LienTemporaire(cle, 3600, '', 'application/pdf'), 'Cache-Control': 'public, max-age=60', 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex' } });
  } catch {
    return page('Service momentanément indisponible', 'Merci de réessayer dans quelques instants.', 503);
  }
};
