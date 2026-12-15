# Vespra Event — Cahier des charges de traduction et de relecture (espagnol · arabe)

*Document de travail, à valider par Vespra Event avant tout envoi. Rien n'est engagé : aucune commande, aucun tarif accepté.*

## 1. Contexte
- **Vespra Event** (SARL) : location de matériel événementiel et organisation d'événements, basée à Vitré (Ille-et-Vilaine, France). Clients : particuliers (mariages, anniversaires, gender reveals) et professionnels (séminaires, fêtes, comités).
- Matériel loué : photobooth et vidéobooth, sonorisation, éclairage, effets spéciaux (étincelles froides, fumée lourde, feux d'artifice de jour), barnums et tentes, mobilier, jeux, château gonflable, voitures de collection. Livraison et installation comprises ; prestataires recommandés (traiteur, photographe, etc.).
- **Positionnement : haut de gamme, rassurant, professionnel.** Pas de ton « promo agressive ».
- Le site est en français. Les versions anglaise, espagnole et arabe sont publiées sur `/en/`, `/es/`, `/ar/`.

## 2. Ce qui est demandé
Traduction (ou relecture d'une traduction préparée) des textes du site, du français vers l'espagnol et l'arabe, par un locuteur natif.
- **Phase 1 : page d'accueil** — 275 textes, environ 1 340 mots (liste : `i18n/a-traduire/TEXTES-ACCUEIL.md`).
- Phases suivantes, après validation de la phase 1 : produits et prestations, réservation et formulaires, autres pages. Ordre de grandeur de tout le site : environ 210 000 mots, dont le blog et les pages villes/salles, hors périmètre pour l'instant.
- Hors périmètre : devis et factures PDF (restent en français), articles de blog, pages villes et salles.

## 2 bis. Variantes retenues (décision Vespra Event)
- **Espagnol : espagnol d'Espagne.**
- **Arabe : arabe standard moderne**, compréhensible aussi bien au Maghreb qu'au Moyen-Orient (pas de dialecte).
- **Anglais** : brouillon également préparé (anglais britannique proposé, à confirmer).
- **Relecture complète exigée, pas seulement orthographique** : naturel des formulations, vocabulaire événementiel, sens commercial, appels à l'action, adaptation culturelle.
- Des **brouillons de la page d'accueil** (préparés par un assistant IA, non validés) existent pour les trois langues : le relecteur peut être sollicité en relecture/correction plutôt qu'en traduction complète. Documents : `i18n/relecture/RELECTURE-EN-accueil.md`, `RELECTURE-ES-accueil.md` et `RELECTURE-AR-accueil.md`.

## 3. Ton
Professionnel, naturel, chaleureux, commercial. Phrases courtes. On s'adresse directement au client (« vous » de politesse : *usted* en espagnol ; forme de politesse neutre en arabe). Pas de calque du français : on écrit ce qu'un professionnel local écrirait. Pas d'exclamations superflues, pas de superlatifs creux.

## 4. Fidélité au sens
- Conserver le sens, les chiffres, les prix, les durées et les conditions : « −10 % à partir de 5 produits », « devis sous 24 h », « livraison offerte à Vitré », « 5 heures et 150 km inclus ».
- **Appels à l'action** : garder un verbe d'action court (boutons : « Demander un devis », « Réserver », « Composer votre pack », « Prendre rendez-vous »). Libellé de bouton ≤ longueur du français + 30 % (le bouton est de taille fixe).
- Ne pas ajouter ni retirer d'argument commercial. Une phrase pas claire en français : la signaler, pas la corriger.
- Texte des champs de formulaire et messages d'erreur : même précision que le français (ex. « JJ/MM/AAAA » devient le format local équivalent, à valider).
- Les majuscules du français (titres) ne sont pas une obligation : appliquer l'usage de la langue.

## 5. Ne pas traduire
Nom de la société et de la marque (Vespra Event, Vespra Com), noms de clients cités (Westfield, Netflix, etc.), adresse et e-mail, noms de villes françaises (Vitré, Rennes, Fougères…) — sauf exonyme usuel confirmé par le relecteur, réseaux sociaux (Instagram, Facebook, Google Maps). Ces éléments sont repérés 🔒 dans la liste.

## 6. Vocabulaire événementiel
*Propositions de départ : à confirmer ou corriger par le relecteur natif, qui garde la décision. Un glossaire validé sera fixé avant la phase 2 pour la cohérence de tout le site.*

| Français | Espagnol (proposition) | Arabe (proposition) |
|---|---|---|
| Location de matériel événementiel | alquiler de material para eventos | تأجير معدات المناسبات |
| Photobooth (borne photo) | cabina de fotos / photobooth | كشك تصوير (فوتوبوث) |
| Vidéobooth | cabina de vídeo | كشك فيديو |
| Devis | presupuesto | عرض سعر |
| Barnum / tente | carpa / tienda | خيمة |
| Château gonflable | castillo hinchable | قلعة نفخ |
| Feux d'artifice de jour | fuegos artificiales de día | ألعاب نارية نهارية |
| Étincelles froides | chispas frías | شرارات باردة |
| Machine à fumée lourde | máquina de humo bajo | آلة دخان كثيف |
| Gender reveal | revelación de género | حفل الكشف عن جنس المولود |
| Voiture de collection | coche de colección | سيارة كلاسيكية للإيجار |
| Livraison et installation | entrega e instalación | التوصيل والتركيب |
| Caution | fianza | وديعة ضمان |
| Événement clé en main | evento llave en mano | تنظيم متكامل للمناسبات |
| Prestataires | proveedores | مزوّدو الخدمات |

## 7. Particularités de l'arabe
- **Arabe standard moderne** (décision validée), neutre, compris de tous les pays arabophones, du Maghreb au Moyen-Orient. Éviter les termes propres à un seul pays.
- **Sens de lecture droite-gauche (RTL)** : la page entière est inversée (menu, boutons, flèches, carrousel). Ne pas insérer de caractères de contrôle ni d'espaces pour « forcer » la direction : le site la gère.
- **Éléments latins dans une phrase arabe** (Vespra Event, prix, e-mail) : laisser tels quels ; vérifier à l'aperçu que l'ordre reste lisible.
- **Chiffres** : proposition d'utiliser les chiffres occidentaux (0-9) comme sur le reste du site (prix, dates, téléphone) ; à confirmer. Symbole € placé selon l'usage arabe.
- **Ponctuation** : virgule arabe « ، » et point d'interrogation « ؟ ». Pas de guillemets français.
- **Flèches et symboles** (→, ‹ ›) : indiquer s'il faut les inverser ; le site le fait pour les éléments de navigation.
- Pas de voyelles brèves (tashkeel) sauf nécessité.
- **Longueur** : l'arabe est souvent plus court ; l'espagnol plus long de 15 à 25 % — surveiller les boutons et titres.

## 8. Format de livraison
- On fournit : `index.<langue>.json` (clé = texte français, valeur vide) et la liste lisible. Le relecteur remplit **la valeur** et ne modifie jamais la clé.
- **Conserver les balises et entités** présentes dans une valeur (`&nbsp;`, `&amp;`, `&rarr;`) ; les espaces insécables avant « : » ou « ? » ne sont pas utiles en espagnol et en arabe.
- Un texte à laisser en français : laisser la valeur vide (retour automatique au français).
- Retour en JSON UTF-8 ou en tableur à deux colonnes (français / traduction) ; à convenir.
- Le relecteur peut **ajouter un commentaire** par ligne ambiguë.

## 9. Contrôle qualité
1. Traduction ou relecture par un natif.
2. Contrôle de couverture automatique (chaque texte renseigné, balises intactes).
3. Aperçu local de la page (mise en page, longueur des boutons, arabe en RTL) sur ordinateur, tablette et téléphone, retouches si besoin.
4. Validation finale par Vespra Event avant publication. **Rien n'est publié sans validation.**

## 10. Ce que nous attendons dans votre devis
- Prix par mot ou par page, séparé pour la phase 1 (1 340 mots) et estimation indicative pour les phases suivantes.
- Traduction depuis zéro ou relecture d'une traduction préparée : prix des deux options.
- Délai de la phase 1 ; nombre de tours de corrections inclus ; tarif d'une retouche ultérieure.
- Conditions de paiement, droits d'utilisation des textes, confidentialité.
- Aucun engagement avant acceptation écrite de Vespra Event.
