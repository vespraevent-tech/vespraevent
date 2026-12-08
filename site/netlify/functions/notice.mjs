/* ════════════════════════════════════════════════════
   NOTICES PAR QR CODE — adresse permanente par produit (ou groupe de produits)
   ────────────────────────────────────────────────────
   GET /n/<nom-court>   ouvre le PDF actuellement enregistré pour cette notice.
   L'adresse ne change jamais : on remplace le PDF dans le back-office (Documents › Notices)
   et le QR code imprimé, collé sur le matériel, ouvre toujours la dernière version.
   ════════════════════════════════════════════════════ */
import { getStore } from './_stockage.mjs';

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
    const store = getStore('vespra-media');
    const cle = `notices-qr/${slug}.pdf`;
    const meta = await store.getMetadata(cle, { consistency: 'strong' });
    if (!meta) return page('Notice bientôt disponible', 'Le document n’est pas encore en ligne. Merci de réessayer plus tard ou de nous contacter.', 404);
    const data = await store.get(cle, { type: 'arrayBuffer', consistency: 'strong' });
    if (!data) return page('Notice bientôt disponible', 'Le document n’est pas encore en ligne.', 404);
    const nom = String(meta.metadata?.nom || slug).replace(/[^\w .()-]+/g, '').trim() || 'notice';
    return new Response(data, { headers: {
      'content-type': 'application/pdf',
      'content-disposition': `inline; filename*=UTF-8''${encodeURIComponent('Notice ' + nom + '.pdf')}`,
      'cache-control': 'public, max-age=60',      /* un PDF remplacé est visible en une minute */
      'x-robots-tag': 'noindex',
    } });
  } catch {
    return page('Service momentanément indisponible', 'Merci de réessayer dans quelques instants.', 503);
  }
};
