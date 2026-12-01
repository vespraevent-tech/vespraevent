/* Aligne les réglages du back-office (base) sur les nouvelles photos du site.
   Pourquoi : le back-office a priorité sur le code. Sans cette étape, les anciennes photos
   (ou celles ajoutées depuis le back-office) réapparaissent sur le site publié.
   À lancer APRÈS le déploiement du site (les nouveaux fichiers doivent exister en ligne).
   Usage :  NODE_USE_ENV_PROXY=1 node appliquer.js            → simulation (ne modifie rien)
            (--forcer : réécrit aussi les réglages déjà conformes, pour renouveler leur signature)
            NODE_USE_ENV_PROXY=1 node appliquer.js --appliquer → écrit en base */
const SITE = process.env.SITE || 'https://www.vespraevent.fr';
const API = SITE + '/api/admin';
const APPLIQUER = process.argv.includes('--appliquer');
/* ancienne photo → nouvelle, dans tout réglage qui la cite */
const REMPLACE = {
  'ford-mustang.webp': 'ford-mustang-coupe-profil.webp',
  'ford-mustang-t.webp': 'ford-mustang-coupe-profil-t.webp',
  'citroen-traction.webp': 'citroen-traction-mariage-fleurs.webp',
  'citroen-traction-t.webp': 'citroen-traction-mariage-fleurs-t.webp',
  'citroen-traction-hero.webp': 'citroen-traction-mariage-fleurs.webp',
  'etincelles-froides-situation.webp': 'etincelles-froides-mariage.webp',
  'etincelles-froides-situation-t.webp': 'etincelles-froides-mariage-t.webp',
  'canon-poudre-gender-reveal.webp': 'feux-artifice-jour-gateau.webp',
  'canon-poudre-gender-reveal-plein.webp': 'feux-artifice-jour-gateau.webp',
  'canon-poudre-gender-bleu.webp': 'feux-artifice-jour-gateau.webp',
};
const g = (s, a) => ({ s, a });
/* galeries complètes imposées (la première = photo principale) */
const GALERIES = {
  p22: { photos: [g('feux-artifice-jour-arche.webp', 'Feux d’artifice de jour : poudre colorée au-dessus d’une arche fleurie, première danse des mariés'),
                  g('/api/media/uploads%2Fmul1d87x-5b8b49d7-2f9e-4e37-ab08-6a24fac9ce15-1000073203.png', 'Feux d’artifice de jour : douze tirs de poudre colorée en éventail au-dessus d’une cérémonie'),
                  g('feux-artifice-jour-gateau.webp', 'Feux d’artifice de jour : poudre colorée derrière les mariés, au-dessus du gâteau'),
                  g('feux-artifice-jour-plage.webp', 'Feux d’artifice de jour : poudre colorée sur une plage, mariés au coucher du soleil')], image: 'feux-artifice-jour-arche.webp' },
  p35: { photos: [g('etincelles-froides-mariage.webp', 'Étincelles froides lors d’une première danse de mariage'), g('etincelles-froides.webp', 'Machine à étincelles froides professionnelle'), g('etincelles-froides-lot.webp', 'Lot de deux machines avec sachet et flight case')], image: 'etincelles-froides-mariage.webp' },
  p4: { photos: [g('barnum-3x3-buvette.webp', 'Barnum 3×3 m monté en jardin, avec son stand boissons'), g('barnum-3x3-fond-blanc.webp', 'Barnum 3×3 m avec ses parois blanches'), g('barnum-3x3-parois.webp', 'Barnum 3×3 m — schéma des parois')], image: 'barnum-3x3-buvette.webp' },
  p41: { photos: [g('fumee-lourde-nuage-couple-danse.webp', 'Première danse des mariés dans un nuage de fumée lourde au sol : le marié penche la mariée'), g('fumee-lourde-nuage-couple-enlaces.webp', 'Mariés enlacés au milieu d’un nuage de fumée lourde, invités autour de la piste'), g('fumee-lourde-nuage-confettis-etincelles.webp', 'Ouverture de bal : nuage de fumée lourde au sol, étincelles froides et confettis'), g('fumee-lourde-nuage-mariage.webp', 'Première danse des mariés dans un nuage de fumée lourde, bulles et étincelles froides'), g('machine-fumee-lourde-wlf-2500.webp', 'Machine à fumée lourde effet nuage WLF-2500 avec ses deux sorties'), g('fumee-lourde-nuage.webp', 'Nuage de fumée lourde au sol sous une lumière bleue')], image: 'fumee-lourde-nuage-couple-danse.webp', imgcarte: 'fumee-lourde-nuage-couple-enlaces.webp' },
  p44: { photos: [g('barnum-4x6-ceremonie.webp', 'Barnum 4×6 m monté sur pelouse, banquettes alignées pour une cérémonie'), g('barnum-4x6.webp', 'Barnum 4×6 m'), g('barnum-4x6-parois.webp', 'Barnum 4×6 m avec parois'), g('barnum-4x6-plan.webp', 'Barnum 4×6 m — schéma des parois')], image: 'barnum-4x6-ceremonie.webp', imgcarte: 'barnum-4x6-ceremonie.webp' },
  p10: { photos: [g('telephone-vintage.webp', 'Livre d’or audio posé sur une table, lors d’un mariage'), g('telephone-vintage-2.webp', 'Livre d’or audio — téléphone vintage'), g('cabine-telephonique-audio.webp', 'Le livre d’or audio installé dans la cabine téléphonique (option)')], image: 'telephone-vintage.webp' },
};
const IMAGES_A_RETIRER = ['canon-poudre-gender-bleu.webp', 'canon-poudre-gender-reveal.webp'];
async function lire(c) { const r = await fetch(API + '/data?collection=' + c); if (!r.ok) throw new Error(c + ' ' + r.status); return r.json(); }
async function ecrire(c, item) {
  item = Object.assign({}, item); for (const k of Object.keys(item)) if (k.startsWith('_') || k === 'sig') delete item[k];   /* champs ajoutés par la lecture, pas à renvoyer */
  const r = await fetch(API + '/data', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ collection: c, item }) }); if (!r.ok) throw new Error('écriture ' + item.id + ' ' + r.status + ' ' + (await r.text()).slice(0, 300)); }
(async () => {
  const prods = await lire('produits'); let n = 0;
  for (const doc of prods) {
    if (!doc || !doc.id) continue;
    let nouv = JSON.parse(JSON.stringify(doc));
    let txt = JSON.stringify(nouv);
    for (const [a, b] of Object.entries(REMPLACE)) txt = txt.split(a).join(b);
    nouv = JSON.parse(txt);
    const G = GALERIES[doc.id];
    if (G && doc.type === 'produit') { nouv.photos = JSON.stringify(G.photos); nouv.image = G.image; if (G.imgcarte) nouv.imgcarte = G.imgcarte; }
    const forcer = process.argv.includes('--forcer') && (GALERIES[doc.id] || doc.id === '__categories_catalogue');
    if (forcer || JSON.stringify(nouv) !== JSON.stringify(doc)) {
      n++; console.log((APPLIQUER ? 'MAJ ' : 'à modifier ') + doc.id + ' (' + (doc.type || '') + ')');
      if (APPLIQUER) { try { await ecrire('produits', nouv); } catch (e) { console.log('  (réponse d’erreur, à revérifier : ' + e.message.slice(0, 120) + ')'); } }
    }
  }
  const imgs = await lire('images').catch(() => []);
  for (const o of imgs) if (IMAGES_A_RETIRER.includes(o.id)) {
    console.log((APPLIQUER ? 'SUPPRIME ' : 'à supprimer ') + 'remplacement d’image ' + o.id);
    if (APPLIQUER) await fetch(API + '/data?collection=images&id=' + encodeURIComponent(o.id), { method: 'DELETE' });
  }
  console.log(n + ' réglage(s) produit ' + (APPLIQUER ? 'mis à jour' : 'à mettre à jour') + (APPLIQUER ? '' : ' — simulation, rien n’a été écrit'));
})().catch(e => { console.error('Erreur :', e.message); process.exit(1); });
