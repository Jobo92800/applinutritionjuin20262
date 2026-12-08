# Scripts SQL passés en production

Tout ce qui est passé à la main sur Supabase « MB Nutrition »
(`epokhtkwibgabwvobusl`) : corrections de **données**, mais aussi colonnes,
contraintes et droits — les scripts 5, 9, 10 et 11 touchent à la structure.

Cette série est donc la liste de ce qui a réellement été appliqué.
`supabase/migrations/` garde la même chose sous un nom horodaté, pour que
l'historique du dépôt décrive la base ; les deux fichiers d'un même
changement sont identiques, octet pour octet.

Chacun s'exécute depuis l'éditeur SQL du projet : coller le fichier entier,
puis Run. Tous sont en transaction (une erreur n'écrit rien), tous sont
rejouables, et tous se terminent par un tableau de contrôle dont chaque
colonne annonce la valeur attendue.

| # | Script | Ce qu'il fait | Passé le |
|---|--------|---------------|----------|
| 1 | Migration recettes de la semaine | Ajoute `podcasts.consigne` et `podcasts.filtres` : l'étape du parcours peut porter une consigne alimentaire et un filtre de recettes. | oct. 2026 |
| 2 | Consignes de la semaine | Remplit ces consignes pour les étapes existantes. | oct. 2026 |
| — | Correction recettes | 34 noms d'ingrédient avec une espace en trop (qui dédoublaient les lignes de courses), 6 noms de variante, 7 `targetCalories` faux, le Bibimbap à 178 g de glucides au lieu de 17, et la recette de test `sfdgsdfg` visible par les clientes. | 21 oct. 2026 |
| 3 | Sauce soja vers tamari | Cinq recettes annonçaient « Sans gluten » en contenant de la sauce soja, qui est brassée avec du blé. Passe l'ingrédient au tamari et réécrit les étapes. | 22 oct. 2026 |
| 4 | Filtres de semaine sans effet | Devait vider trois filtres qui ne triaient rien. **Passé le 7 déc. 2026 : 0 étape trouvée, 0 modifiée.** Les semaines 2, 3 et 4 portaient déjà `{}`. Aucune étape ne porte de catégories seules. Gardé pour mémoire, à ne pas repasser. | sans objet |
| 5 | Recettes au format v2 | Ajoute à `recipes` les colonnes des 4 Paliers (nutrition complète, codes Ciqual, nouveaux filtres, statut, référence) et `profiles.palier`. N'enlève rien : les 42 recettes de la v1 continuent de s'afficher. Une recette non publiée cesse de sortir de la base. | **passé le 7 déc. 2026** |
| 6 | Deux premières recettes v2 | Les deux recettes d'essai de Flora (velouté de potimarron, pomme poêlée). Elles entrent au statut « calculée » : invisibles pour les clientes tant que Flora ne les a pas validées. | **passé le 7 déc. 2026** |
| 7 | Vingt recettes v2 | 20 recettes nouvelles : 3 petits-déjeuners, 5 déjeuners, 5 dîners, 4 collations, 3 entrées/desserts. Nutrition **calculée** depuis la table Ciqual par `composer-recettes.py`, jamais saisie à la main. Toutes au statut « calculée », donc invisibles pour les clientes tant que Flora ne les a pas validées. | **passé le 7 déc. 2026** |
| 8 | Saison et cuisson des recettes v1 | Renseigne `filters` sur les 42 recettes de la v1 : la saison, le ou les modes de cuisson, et l'objectif « Muscle ». Sans lui, l'écran des recettes écrit « 42 recettes mises de côté » dès qu'on filtre sur la saison. Déduit par `../recettes/completer-v1.py`, jamais saisi à la main ; fusionne dans le bloc existant au lieu de l'écraser. Une recette reste à trancher par Flora (un gaufrier n'est aucun des sept modes) : voir `../recettes/recettes-v1/a-relire.md`. | à passer |
| 9 | Nombre de personnes du foyer | Ajoute `profiles.foyer_personnes` (1 à 4, défaut 1) : la liste de courses multiplie les quantités pour un foyer. Ne touche à aucune liste déjà générée. **À passer AVANT de déployer le code** — la lecture tolère la colonne absente (`select *`), l'enregistrement non. | **la colonne est en ligne**, relevé le 8 déc. 2026 — passé sans que cette ligne soit mise à jour |
| 10 | Verrou du profil | Ferme une faille ouverte depuis l'origine : la politique « une cliente modifie sa ligne » ne disait pas *quelles colonnes*, et `role` comme `subscription_tier` sont sur cette ligne — une cliente pouvait donc s'écrire `role: 'admin'`, que le serveur relit pour autoriser l'administration (`admin-parcours.js`). Passe aux droits par colonne : les treize colonnes de son profil nutritionnel pour elle, le reste à la clé de service. Ne change rien pour les clientes, et ne retire aucun rôle déjà pris — le tableau final les compte, à relire. | **passé le 8 déc. 2026** — vérifié : rôle et cure fermés, profil nutritionnel toujours modifiable |
| 11 | Accès cure et abonnement | Ajoute `profiles.acces_cure_jusqu_au` et `profiles.acces_abonnement_jusqu_au` : un accès payant se stocke en date de fin, et les deux droits restent séparés pour que la cure et l'abonnement ne s'écrasent jamais (voir `../abonnement/analyse.md`). Naît vide : aucune cliente ne gagne ni ne perd d'accès le jour où il passe. | **passé le 8 déc. 2026** — 2 colonnes, 2 index, 0 déjà remplie |

## Pour ajouter d'autres recettes v2

Les recettes arrivent en JSON, écrites d'après
`../recettes/Template recette MAbeautyplus.md`. On ne les saisit pas à la
main : `../recettes/importer-recettes.py` les vérifie puis en fait un script
SQL comme le 6.

    python3 docs/recettes/importer-recettes.py mes-recettes.json

Avant de passer un script en production, `npm run test:sql` le rejoue sur un
vrai PostgreSQL (PGlite, en mémoire) à partir du schéma de la v1 : il attrape
les erreurs de type et de contrainte sans toucher à la base de production.
Chaque script y tourne dans une session neuve, comme un Run dans l'éditeur
SQL, et chacun est rejoué une seconde fois pour vérifier qu'il ne change plus
rien.

Deux pièges déjà rencontrés :

Trois colonnes de `recipes` sont des tableaux de texte Postgres (`text[]`) et
non du jsonb : `categories`, `dietary_preferences` et `steps`. Leur envoyer du
jsonb fait échouer l'insertion entière (`ERROR 42804`). Le script d'import s'en
charge ; quiconque écrit du SQL à la main doit y penser.


Il refuse d'écrire quoi que ce soit tant qu'une recette ne tient pas les
règles du template : les 4 Paliers, les listes fermées, l'écart à la cible
(±10 %), le contrôle `P×4+G×4+L×9+F×2` (±5 %), l'existence de chaque code
Ciqual dans la table — et la mention « Collaboration commerciale » dès qu'une
marque est citée. Les scripts qu'il produit sont rejouables : réimporter une
recette corrigée la remplace au lieu de la dupliquer.

## Ce qui reste en suspens

Les 22 incohérences de valeurs nutritionnelles (plus de 5 % d'écart entre les
macros annoncées et le calcul) sont décrites dans
`../recettes/Recettes - ce qui reste a decider.md`. Elles demandent un arbitrage
recette par recette : aucun script ne peut deviner laquelle des deux valeurs
est la bonne.

L'index unique sur `reference` est partiel (`where reference is not null`,
pour laisser les 42 recettes v1 sans référence). Tout `on conflict (reference)`
doit donc répéter cette condition, sinon PostgreSQL refuse (`ERROR 42P10`).
