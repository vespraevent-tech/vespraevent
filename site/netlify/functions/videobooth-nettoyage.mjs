/* Nettoyage quotidien des vidéos du Vidéobooth : tout ce qui a plus de 7 jours est supprimé de Cloudflare
   (la vidéo reste jointe à l'e-mail envoyé à l'invité). */
import { nettoyerMaintenant } from './videobooth.mjs';

export default async () => {
  try {
    const n = await nettoyerMaintenant();
    return new Response(JSON.stringify({ supprimees: n }), { headers: { 'content-type': 'application/json' } });
  } catch (e) {
    console.error('Nettoyage vidéos impossible :', e.message);
    return new Response('erreur', { status: 500 });
  }
};

export const config = { schedule: '30 3 * * *' };
