# Multilingue Vespra Event — organisation et chiffrage (09/12/2026)

Langues : français (principale), English `/en/`, Español `/es/`, العربية `/ar/` (RTL).
Rien n'est traduit à ce stade. Aucune dépense engagée. Aucun déploiement.

## 1. Volume réel (mesuré dans `site/`, texte visible seulement, hors back-office)

| Groupe | Pages | Mots (≈) | Commentaire |
|---|---|---|---|
| Accueil | 1 | 1 300 | + textes injectés par les scripts (menu, panier, pied de page) ≈ 1 500 mots |
| Catalogue, produits, prestations, packs, « événements clé en main » | 64 | 74 700 | le catalogue contient aussi ses textes dans le JS (`catalogue.html` 204 Ko, `prix-registre.js` 119 Ko) |
| Réservation, formulaires, espace client, merci | 4 | 1 300 | + `reservation-parcours.js` (43 Ko), messages d'erreur, e-mails automatiques |
| Blog | 46 | 62 500 | articles longs |
| Pages villes / salles / zones de livraison | 32 | 36 600 | référencement local en français |
| Autres (FAQ, mentions légales, guides, 404…) | 35 | 33 500 | |
| **Total** | **182** | **≈ 210 000** | le menu et le pied de page sont comptés à chaque page : le contenu unique est environ 30 % plus petit |

## 2. Étapes proposées (chacune livrable et validable seule)

| Étape | Contenu | Langues | Mots uniques (≈) | Charge estimée (mes sessions) |
|---|---|---|---|---|
| 0 — Fondations | générateur de pages, `hreflang`, `dir="rtl"` + feuille RTL, mémorisation du choix, redirections `/en/ /es/ /ar/`, test automatique « aucune page FR cassée » | — | — | 1 à 2 |
| 1 — Accueil | accueil, menu, panier, pied de page, boutons communs | FR→EN, ES, AR | 2 500 | 1 |
| 2 — Produits et prestations | catalogue, fiches, packs, prestataires, « clé en main » | EN, ES, AR | ≈ 45 000 | 5 à 7 |
| 3 — Réservation et formulaires | réservation, devis, espace client, merci, erreurs, e-mails de confirmation | EN, ES, AR | ≈ 4 000 | 2 à 3 |
| 4 — Autres pages | FAQ, mentions légales, guides, 404 | EN, ES, AR | ≈ 20 000 | 2 à 3 |
| 5 — Blog et villes (optionnel) | 46 articles + 67 pages locales | EN, ES, AR | ≈ 70 000 | 6 à 10 |

Recommandation : ne PAS traduire les pages villes et salles (référencement local français : peu de gain, beaucoup de volume), et traduire le blog seulement après l'étape 4 si le trafic étranger le justifie. Les pages non traduites restent en français, sans balise `hreflang` vers une version inexistante (pas de pages dupliquées).

## 3. Organisation technique recommandée

- Un script génère `/en/`, `/es/`, `/ar/` à partir des pages françaises et d'un dictionnaire par page (`i18n/<page>.json`). Aucune page FR n'est modifiée, donc le référencement actuel est préservé.
- Chaque page traduite reçoit `<html lang dir>`, des liens internes vers la même langue, et les `hreflang` (fr, en, es, ar, `x-default` = fr).
- Arabe : `dir="rtl"` + feuille `rtl.css` (marges, alignements, menus, formulaires, tiroir du panier, carrousels) ; mêmes polices, police arabe ajoutée (Noto Naskh / Cairo, Google Fonts).
- Formulaires, panier, comptes : mêmes API ; seule la langue des messages et des e-mails change (paramètre `lang`).
- Le choix de langue se mémorise (`vespra_lang`) et se lit à la prochaine visite ; le sélecteur de l'en-tête est déjà en place (étape 1 du header).
- Le prix et les règles de tarification ne sont jamais traduits ni dupliqués (une seule source).

## 4. Coûts

- **Netlify** : aucun service ni option payante. Un déploiement de production = 15 crédits (comme aujourd'hui), quel que soit le nombre de fichiers : les pages traduites sont des fichiers statiques. Tout est regroupé en UN seul déploiement par étape validée, jamais sans ton « publie ». Bande passante : marginale.
- **Traduction** : produite par moi (consommation de sessions Claude, pas de facture tierce).
- **Relecture par un natif** (recommandée pour l'espagnol et surtout l'arabe, image premium) : facultative, coût variable selon le prestataire ; je te chiffre sur devis réel avant tout engagement, rien n'est estimé ici.
- **Polices** : Google Fonts (gratuit).

## 5. Points à trancher avant l'étape 1

1. Traduction du blog et des pages locales : oui / non / plus tard (recommandé : plus tard).
2. Arabe : relecture native avant publication ?
3. Devis et factures PDF : en français uniquement (recommandé) ou aussi dans la langue du client ?
4. E-mails automatiques : langue du visiteur (recommandé) ou français uniquement ?
