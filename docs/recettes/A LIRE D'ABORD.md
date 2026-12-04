# Recettes MAbeautyplus : dossier à transmettre (version 2, 4 décembre 2026)

Ce dossier contient tout ce qu'il faut pour écrire les recettes de l'application **MAbeautyplus Nutrition**
au nouveau format. Il remplace la version d'octobre 2026, rangée dans `_archive-format-v1-2026-10`.

**On repart de zéro.** Les 43 recettes de la version 1 vont être supprimées. On peut s'en inspirer (idées de plats,
noms d'ingrédients), mais aucune de leurs valeurs n'est reprise : tout est recalculé sur Ciqual.

## Ce qui change par rapport à la version 1

| Version 1 | Version 2 |
|---|---|
| 3 versions : « Calories : faibles », originale, « Calories : élevées » | **4 Paliers** (P1 à P4), chacun avec sa liste d'ingrédients |
| Valeurs saisies à la main | **Valeurs calculées depuis Ciqual 2025**, par code Ciqual et poids pesé |
| kcal, protéines, glucides, lipides | + **sucres, saturés, fibres, sel** |
| 8 préférences | Exclusions (dont sans œuf, sans fruits à coque, sans arachide, sans poisson), temps Express / 30 min, budget, batch, à emporter, saison, **mode de cuisson**, thèmes, **BioPortrait** |
| Pas de règle de composition | **4 composantes obligatoires** : protéine, féculent à IG bas, bonne graisse, fibres |
| Pas de cible | **Cible par Palier et par repas**, tolérance ±10 % |
| Contrôle P×4+G×4+L×9 | Contrôle P×4+G×4+L×9+**Fibres×2** (les fibres comptent 2 kcal/g dans Ciqual) |
| Sans lactose : aucun laitage | Sans lactose : fromages très affinés admis |

## Les fichiers

### 1. `Template recettes MAbeautyplus.xlsx` → pour une personne
On saisit le **code Ciqual** et le **poids pesé** de chaque ingrédient, pour chaque Palier. Le classeur affiche
le nom Ciqual (pour vérifier le code), calcule les 8 valeurs nutritionnelles, les additionne par Palier, compare à
la cible et colore l'écart : turquoise dans la tolérance, ambre au-delà. Les menus déroulants empêchent les
valeurs hors liste. La table Ciqual est dans l'onglet « Ciqual » (recherche avec Cmd+F).

### 2. `Template recette MAbeautyplus.md` → pour une IA
Les mêmes règles, qui demandent du **JSON** à 4 Paliers et un tableau de calcul ligne par ligne. Contient la
liste d'autocontrôle à cocher avant toute livraison.

**Les deux documents portent exactement les mêmes règles.** Si l'un change, l'autre aussi.

### 3. `generer-classeur.py` et `donnees/` → pour régénérer le classeur
Le jour où une liste bouge (un filtre, un thème, une cible), on la modifie dans le script et on relance :

    python3 generer-classeur.py

Il lit la table Ciqual dans `donnees/Ciqual-2025-app-nutrition.csv` et installe seul ce qui lui manque.

### 4. `Recettes - ce qui reste a decider.md` → les décisions ouvertes
Ce qui attend encore Flora, et le chantier technique de Jonathan.

## Le piège à ne jamais oublier

**Toutes les valeurs sont pour UNE portion.** Une fournée (granola, barres) : ingrédients pour la fournée,
nutrition pour une portion.

## Ce dont l'application manque le plus

Les **entrées** et les **desserts**, avant de nouveaux plats.

## Mises à jour du 4 décembre 2026 (après-midi)

- **Liens partenaires cliquables** : colonnes « Produit partenaire » et « Lien partenaire » dans les onglets Ingrédients et
  Étapes (ex. « Curcuma en poudre (Curcuma Amoseeds) »). Seul Amoseeds est en place pour l'instant. STARVAC est abandonné.
- **Cibles validées par Flora** : P1 = 1 500 kcal/jour. Entrée ou dessert = 8 % de la journée (P1 120, P2 140, P3 180,
  P4 240 kcal), à la place de la collation. L'écriture peut démarrer sur toutes les catégories.
- **Protocole 4 semaines** : `Protocole 4 semaines - synthese du guide.md` résume le guide clientes (jour 1, attaque sans
  féculent midi et soir, réintroduction S2 midi, S3 soir, équilibre S4) et liste les 42 recettes du guide à refaire en
  familles à 4 Paliers. En attente de Flora : la semaine compatible sera-t-elle déduite automatiquement (recommandé) ?
