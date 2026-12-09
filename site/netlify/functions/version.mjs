/* Numéro du zip publié : sert à vérifier que le site (pages) ET les fonctions (serveur) sont bien de la même version.
   GET /api/version  →  { zip: 1526, environnement: 'production' | 'preprod', ... }      et      /version.json (page) → { zip: 1526 }
   environnement : « production » sur www.vespraevent.fr ; « preprod » sur une version de test (données isolées, voir _preprod.mjs) */
import { environnement } from './_preprod.mjs';
export const config = { path: '/api/version' };
export const ZIP = 1638;
export default async () => new Response(JSON.stringify({ zip: ZIP, ...environnement() }), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
