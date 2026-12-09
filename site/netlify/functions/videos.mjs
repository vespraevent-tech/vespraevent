/* Vidéos et images du site stockées dans Cloudflare R2 : https://www.vespraevent.fr/videos/<nom>
   Le fichier n'est PLUS servi par Netlify (chaque morceau de vidéo consommait des crédits Netlify) : cette fonction ne fait que renvoyer le visiteur
   vers un lien Cloudflare signé (valable 6 h), et le navigateur lit la vidéo directement chez Cloudflare (plages Range comprises).
   La réponse est mise en cache 1 h : la plupart des visites n'appellent même pas la fonction. */
import { r2Actif, r2LienTemporaire } from './_r2.mjs';

export const config = { path: '/videos/*' };
const TYPES = { mp4: 'video/mp4', webm: 'video/webm', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', png: 'image/png' };

export default async (request) => {
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Méthode non autorisée', { status: 405 });
  const nom = decodeURIComponent(new URL(request.url).pathname.replace(/^\/videos\//, ''));
  const ext = (nom.split('.').pop() || '').toLowerCase();
  if (!/^[a-z0-9._-]{1,90}$/.test(nom) || !TYPES[ext] || !r2Actif()) return new Response('Introuvable', { status: 404 });
  const lien = await r2LienTemporaire('site-medias/' + nom, 6 * 3600, '', TYPES[ext]);
  return new Response(null, { status: 302, headers: { Location: lien, 'Cache-Control': 'public, max-age=3600', 'Referrer-Policy': 'no-referrer' } });
};
