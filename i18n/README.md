# Générateur multilingue (étape 0) — usage local

- `node i18n/generer.mjs --extraire` : liste les textes à traduire (écrit dans `i18n/extraction/`, jamais dans `site/`).
- Dictionnaires : `i18n/dico/commun.<langue>.json` (texte français exact → traduction) et `<page>.<langue>.json`.
- `node i18n/generer.mjs` : aperçu dans `i18n/sortie/` (aucune écriture dans `site/`).
- `node i18n/generer.mjs --publier` : écrit `site/<langue>/`, bloc hreflang des pages FR, `i18n-carte.json`, bloc `_redirects`.
  À ne lancer qu'avant une publication validée. Sans traduction, rien n'est écrit.
- Une page n'est publiée que si ≥ 95 % de ses textes sont traduits ; texte manquant = français.
- Tests : `NODE_PATH=$(npm root -g) node i18n/test-generateur.mjs` (copie temporaire, traductions factices).
