# Générateur multilingue (étape 0) — usage local

- `node i18n/generer.mjs --extraire` : liste les textes à traduire (écrit dans `i18n/extraction/`, jamais dans `site/`).
- Dictionnaires : `i18n/dico/commun.<langue>.json` (texte français exact → traduction) et `<page>.<langue>.json`.
- `node i18n/generer.mjs` : aperçu dans `i18n/sortie/` (aucune écriture dans `site/`).
- `node i18n/generer.mjs --publier` : écrit `site/<langue>/`, bloc hreflang des pages FR, `i18n-carte.json`, bloc `_redirects`.
  À ne lancer qu'avant une publication validée. Sans traduction, rien n'est écrit.
- Une page n'est publiée que si ≥ 95 % de ses textes sont traduits ; texte manquant = français.
- Tests : `NODE_PATH=$(npm root -g) node i18n/test-generateur.mjs` (copie temporaire, traductions factices).

## Textes dynamiques (fiches produits, devis, messages)
- Pages traduites : `i18n-dynamique.js` (site/) traduit à l'affichage les textes fabriqués par JavaScript, sans jamais toucher aux données (devis, prix, références restent français).
- Dictionnaire : `i18n/dico/dyn.<langue>.json` = `{ "textes": {français exact: traduction}, "modeles": {"Voir {0}": "View {0}"} }` ; brouillons dans `i18n/brouillons/dyn.<langue>.json`.
- Le générateur écrit `i18n-dyn.<langue>.js` et charge les deux scripts dans les pages traduites uniquement ; texte absent = français.
- Récolte des textes à traduire : `NODE_PATH=$(npm root -g) node i18n/recolter-dynamique.mjs index.html,catalogue.html`.
- Tests : `NODE_PATH=$(npm root -g) node i18n/test-dynamique.mjs [--captures]`.
