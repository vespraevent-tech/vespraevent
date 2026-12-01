# Vespra Event — règles de travail (à respecter à chaque session)

## Communication avec Thomas (règles permanentes)
- Ne jamais le traiter comme un enfant. Pas de « oui » si ce n'est pas possible : proposer une solution concrète.
- Ce qu'il demande n'est pas forcément la meilleure option : si une meilleure idée existe (libellé de bouton plus pro, autre approche), la proposer et la recommander, le contredire si besoin.
- Réponses brèves : liste à puces très courte de ce qui a été fait. Pas de texte à rallonge, pas de récapitulatif inutile.
- Ensuite, EN MAJUSCULES : erreurs, limites, ce qui n'a pas été vérifié, améliorations proposées, questions.
- Ne pas parler s'il n'y a rien à dire. Ne jamais dire « c'est bon » sans l'avoir vraiment testé : préciser ce qui a été testé (local) et ce qui ne l'a pas été (Netlify réel, tablette, mini-PC).
- Ne pas l'envoyer chercher des solutions ailleurs : avancer ensemble vers un résultat très pro.
- Positionnement : haut de gamme / premium. Pas d'éléments qui font « cheap » (promos agressives, gros boutons, croix énormes, listes déroulantes basiques).

## Livraison
- **RÈGLE (30/11/2026) : ne JAMAIS publier sur Netlify de sa propre initiative.** Chaque déploiement consomme des crédits Netlify de Thomas (il a épuisé les siens en une journée). Travailler en local, tester en local, committer, puis demander « je publie ? » et regrouper TOUS les changements en UN seul déploiement, uniquement sur son accord explicite. Les zips (`/tmp/claude-0/vespra-site-vNNNN.zip`) restent la solution de secours.
- Site statique dans `site/`. Quand Thomas demande explicitement une publication : outil MCP Netlify `deploy-site` (siteId `1c257de3-2d43-4a2d-891c-a0e4758e4961`), puis la commande `npx @netlify/mcp …` renvoyée, lancée depuis `site/` avec `NODE_USE_ENV_PROXY=1`. Vérifier ensuite `https://www.vespraevent.fr/api/version`.
- Vidéos du site : Cloudflare R2 (préfixe `site-medias/`), servies par `/videos/<nom>`, envoyées par l'onglet Vidéos du back-office ou par l'API `/api/admin/medias` (morceaux de 3 Mo assemblés par deux).
- Fonctions Netlify dans `site/netlify/functions/`.
- Stockage (depuis le 30/11/2026, mode « hybride » dans `_stockage.mjs`, interrupteur en base `_system/routage`) : Netlify Blobs = tout le back-office et les données clients (réservations, demandes, clients, devis, comptes, avis, sauvegardes, justificatifs) ; Supabase = uniquement le contenu du site (produits, textes, thème, images `uploads/`, blog, salles, prestataires…) ; Cloudflare R2 = vidéos et photos (vidéos gardées 30 jours par défaut (réglable par session, 7 minimum), voir `videobooth-nettoyage.mjs`). Outil : `/api/admin/stockage/migrer` (état, vérifier, basculer `hybride`/`supabase`). Retour arrière immédiat : `{action:'basculer',mode:'supabase'}`.
- Offre −10 % : 5 produits DIFFÉRENTS (un produit compte une fois, quelle que soit la quantité ou la formule).
- Back-office : `site/studio/`. Appli des bornes photobooth : `site/photobooth/app/` + appli Windows `photobooth-windows/` (mise à jour via `node photobooth-windows/publier-maj.js`).
- Vidéobooth (tablette) : `site/videobooth/`.
- Secrets : jamais dans le code ni la conversation (variables d'environnement Netlify).

## Idées retenues (NE PAS implémenter sans accord)
- Disponibilité des produits selon les dates de l'événement (pastille « disponible / non disponible » dans le catalogue, dates demandées à l'arrivée) — idée d'Ozlaloc, à rediscuter.
- Fusion photobooth + vidéobooth dans un même événement (mode Photo à côté de Vidéo souvenir ; Canon pour les photos, webcam + micro pour les vidéos).
- Cloudflare R2 pour le stockage des photos/vidéos.

## Photos du site (règles permanentes)
- Photos libres de droits (Pexels) envoyées par Thomas : utilisables sans souci ; photo créditée = crédit incrusté dans l'image (ex. « Crédit photo : Le Fotobooth Cela »). Plaques d'immatriculation visibles : toujours les flouter.
- Quand Thomas remplace une photo, la remplacer PARTOUT où l'ancienne apparaissait (fiche produit, catalogue, accueil, pages villes, articles, `prix-registre.js`, `images.js`) et retirer l'ancienne, sauf demande contraire. Toujours lui montrer ensuite un visuel « photo → produit » avant publication.
- **Cabine téléphonique rouge (photos de Thomas, installation en centre commercial le 02/12/2026)** : dès qu'il envoie des photos de la cabine rouge, remplacer les visuels de : fiche Cabine téléphonique (décor seul), Livre d'or audio (variante cabine), Vidéobooth Premium (dans la cabine), ET dans les articles (ex. `article-cabine-telephonique-video.html`, `article-livre-or-audio.html`, `article-videobooth.html`). Cabine entière, sans bandes floues.
- Les photos actuelles de la cabine sont extraites de sa vidéo (`cabine-decor-blanche.webp`, `cabine-decor-rouge.webp`, `cabine-telephonique.webp`, `cabine-telephonique-audio.webp`).
