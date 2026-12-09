# Préproduction — journal des tests (étape 1, locale, 100 % en mémoire)

Aucun vrai service touché : faux Netlify Blobs, faux Supabase, faux R2, faux Resend / API Netlify / site réel. Chaque requête est journalisée ; une écriture qui atteint un « vrai » service depuis la préproduction est une fuite (test en échec).

Lancer : `FONC=<site/netlify/functions> FONC_AVANT=<copie de site/netlify/functions du commit 91f300d> node --import ./enregistrer.mjs test.mjs`

## Résultat : 60/60 tests, 330/330 vérifications (09/12/2026, commit de la branche preprod-wip)
- A (14) détection production / preprod / incertain, dont 2 contradictions (on isole) et 1 erreur de lecture.
- B (10) Blobs : créer, modifier, supprimer, lister, onlyIfNew/onlyIfMatch (compteurs), recréer, effacer ; `deleteAll`, itérateur et liste paginée refusés ; incertain = lecture seule ; production = écriture directe.
- C (3) production identique à AVANT : même scénario (Blobs, Supabase hybride et total, R2 dont envoi en morceaux, e-mail, API, formulaire) rejoué avec le code d'avant (91f300d) et le code actuel : résultats, requêtes réseau, écritures et état final identiques.
- D (5) Supabase : aucune écriture (rest, basculer, StoreSupabase direct, fetch direct) ; lecture en lot permise.
- E (12) R2 : écritures sous `preprod/`, suppression jamais sur un fichier réel, plages, liens, panne R2 (repli Blobs isolé), fetch direct bloqué hors `preprod/`.
- F (7) e-mails enregistrés jamais envoyés, formulaires détournés, API Netlify simulée, services tiers bloqués, incertain = tout refusé, production inchangée.
- G (6) `/api/preprod/*` (404 hors préproduction, connexion exigée) et `/api/version`.
- H (3) les 37 modules se chargent dans les 3 états sans rien écrire.

## Les tests savent échouer (sabotages volontaires)
- détection forcée sur « production » : 43 tests échouent ; suppressions R2 sans préfixe : E4, E5 ; blocage « incertain » des appels sortants retiré : F6.

## Défauts trouvés et corrigés pendant ces tests
- `deleteAll()` du stockage Netlify aurait atteint le vrai stockage (enveloppe trop permissive) → refusé hors production.
- Détection : « inconnu = production » → remplacé par 3 états, inconnu = lecture seule.
- Appels sortants : seuls Resend/API Netlify étaient traités → tout appel qui modifie est maintenant refusé par défaut hors production.
- Option d'envoi d'une copie d'e-mail à une adresse de test (`PREPROD_EMAIL`) supprimée : aucun e-mail réel, jamais.
- (banc d'essai, pas le code) stockage vide compté comme modification ; tampon mal copié dans le faux stockage.

## NON couvert / risques restants
1. `Netlify.context` (url, deploy.published) : comportement réel NON vérifié. Si absent dans les fonctions planifiées / en arrière-plan, la PRODUCTION serait « incertaine » donc en lecture seule (sauvegarde, relances, e-mails). À vérifier sur une version de test en lecture seule AVANT toute mise en ligne (retour arrière Netlify gratuit).
2. Netlify Blobs réel (étiquettes, cohérence forte, liste) émulé, pas testé sur le vrai service.
3. Formulaires : le détournement se fait côté navigateur (`theme.js`, NON testé en navigateur) et côté serveur pour les appels internes. Un POST direct sur `/` d'une version de test (hors navigateur) pourrait atteindre les vrais formulaires Netlify : non vérifiable sans version de test.
4. Les stockages de test `pp--*` vivent dans le même compte Blobs que la production (noms distincts) : à effacer (`POST /api/preprod/effacer`).
5. La préproduction LIT les vraies données (clients) : adresse de test non devinable mais sans mot de passe (offre Personnel).
6. `admin.mjs` : seulement chargé, routes non exercées de bout en bout (prévu au Lot 4, sur préproduction isolée).
7. Coût d'un déploiement de test : non confirmé (aperçus et branches : 0 crédit ; brouillon CLI : inconnu).
