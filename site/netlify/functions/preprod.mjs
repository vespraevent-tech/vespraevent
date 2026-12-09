/* ════════════════════════════════════════════════════
   PRÉPRODUCTION — outils de la version de test
   ────────────────────────────────────────────────────
   GET  /api/preprod/etat         environnement détecté (public, aucune donnée)
   POST /api/preprod/formulaire   reçoit les formulaires du site en préproduction (au lieu des vrais formulaires Netlify)
                                  et les traite avec le même code que les vraies demandes (notification, accusé…)
   GET  /api/preprod/courriels    e-mails qui seraient partis (back-office connecté ou clé de test)
   GET  /api/preprod/soumissions  formulaires reçus pendant les tests (idem)
   POST /api/preprod/effacer      efface toutes les données de test : Blobs/Supabase et R2 (idem)

   Sur le site réel (www.vespraevent.fr), toutes ces adresses répondent 404 : rien n'est actif.
   ════════════════════════════════════════════════════ */
import { createHmac, timingSafeEqual } from 'node:crypto';
import { etat, environnement, enregistrerSoumission, storeSurcouche, effacerSurcouche } from './_preprod.mjs';
import { r2Actif, r2EffacerPreprod } from './_r2.mjs';

export const config = { path: '/api/preprod/*' };

const json = (x, status = 200) => new Response(JSON.stringify(x, null, 1), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow' } });
const egal = (a, b) => { const A = Buffer.from(String(a)), B = Buffer.from(String(b)); return A.length === B.length && timingSafeEqual(A, B); };

/* même connexion que le back-office (cookie vespra_admin) ou clé de test VESPRA_TEST_TOKEN */
function autorise(request) {
  const secret = process.env.ADMIN_SECRET || process.env.ADMIN_PASSWORD || '';
  const ck = (/(?:^|;\s*)vespra_admin=([^;]+)/.exec(request.headers.get('cookie') || '') || [])[1];
  if (ck && secret) {
    const [who, exp, sig] = decodeURIComponent(ck).split('.');
    if (who === 'admin' && Number(exp) > Date.now() && sig && egal(createHmac('sha256', secret).update(who + '.' + exp).digest('hex'), sig)) return true;
  }
  const cle = String(process.env.VESPRA_TEST_TOKEN || '');
  const b = (/^Bearer\s+(.+)$/i.exec(request.headers.get('authorization') || '') || [])[1] || '';
  return cle.length >= 32 && egal(b, cle);
}

async function lireTout(nom) {
  const st = storeSurcouche(nom);
  const out = [];
  for (const b of (await st.list()).blobs || []) out.push(await st.get(b.key, { type: 'json' }));
  return out.filter(Boolean).reverse();
}

export default async (request) => {
  const action = new URL(request.url).pathname.replace(/^\/api\/preprod\/?/, '').replace(/\/+$/, '');
  if (action === 'etat') return json({ ...environnement(), isolation: etat() === 'preprod' ? 'active' : etat() === 'incertain' ? 'lecture seule (environnement incertain)' : 'aucune (données réelles)' });
  if (etat() !== 'preprod') return new Response('Not found', { status: 404 });

  if (action === 'formulaire' && request.method === 'POST') {
    const ct = request.headers.get('content-type') || '';
    let d = {};
    if (ct.includes('json')) d = await request.json().catch(() => ({}));
    else d = Object.fromEntries(new URLSearchParams(await request.text()));
    if (d['bot-field']) return json({ ok: true, ignore: 'robot' });
    const nom = String(d['form-name'] || 'formulaire');
    const s = await enregistrerSoumission(nom, d);
    /* même traitement que pour une vraie demande (notification, accusé de réception), sur les données de test */
    try {
      const notif = (await import('./vespra-notification.mjs')).default;
      await notif.formSubmitted({ data: d, form: { name: nom } });
    } catch (e) { console.error('Préproduction : traitement du formulaire :', e.message); }
    /* envoi classique du navigateur (sans script) : même page de remerciement que sur le site réel */
    if (/text\/html/.test(request.headers.get('accept') || '')) return new Response(null, { status: 303, headers: { Location: '/merci.html' } });
    return json({ ok: true, preprod: true, id: s.id });
  }

  if (!autorise(request)) return json({ erreur: 'Connexion au back-office requise' }, 401);
  if (action === 'courriels') return json(await lireTout('courriels'));
  if (action === 'soumissions') return json(await lireTout('soumissions'));
  if (action === 'effacer' && request.method === 'POST') {
    const r = await effacerSurcouche();
    const fichiers = r2Actif() ? await r2EffacerPreprod() : 0;
    return json({ ok: true, ...r, fichiersR2: fichiers });
  }
  return json({ erreur: 'Action inconnue' }, 404);
};
