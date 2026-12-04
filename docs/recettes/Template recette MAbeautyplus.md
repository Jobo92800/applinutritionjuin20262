# Template : créer une recette pour l'application MAbeautyplus Nutrition (version 2)

> **Comment s'en servir.** Collez ce document entier au début d'une conversation avec une IA, puis demandez une ou
> plusieurs recettes. Il remplace la version d'octobre 2026 (archivée dans `_archive-format-v1-2026-10`).
> Les 43 recettes de la version 1 sont supprimées : on repart de zéro, en s'en inspirant.

> **Pour une personne, pas pour une IA.** Le classeur « Template recettes MAbeautyplus.xlsx » porte exactement les
> mêmes règles, avec des menus déroulants et le calcul automatique sur Ciqual. Les deux documents restent en phase :
> si une liste change ici, elle change dans `generer-classeur.py`, puis on régénère le classeur.

> **Ce qui change pour l'application.** Ce format demande une évolution de la base `recipes` et de l'administration
> (4 Paliers, nutrition complète, nouveaux filtres). C'est le chantier de Jonathan : voir « Recettes - ce qui reste a decider.md ».

---

## 1. Les règles d'or

1. **Aucun chiffre inventé.** Toute valeur nutritionnelle est calculée par script depuis
   `Ciqual-2025-app-nutrition.csv`, par code Ciqual, sur le poids réellement pesé. Jamais de tête.
   USDA ou CoFID seulement pour ce que Ciqual ne mesure pas, en le disant.
2. **Le code Ciqual correspond à l'état pesé.** Riz pesé cru = code du riz cru. On ne calcule jamais une perte à la
   cuisson par le ratio de deux lignes Ciqual. Si une conversion cru vers cuit est nécessaire, on le signale.
3. **Une case vide dans Ciqual n'est pas un zéro.** On la compte pour zéro dans le total, mais on le dit dans
   `controle.valeurs_manquantes`.
4. **Une recette = 1 personne, 4 Paliers.** Chaque Palier a sa propre liste d'ingrédients complète, en quantités
   entières et gourmandes (jamais un quart d'œuf). Ce n'est pas un coefficient.
5. **Toujours 4 composantes (sauf boissons)** : une protéine, un féculent à index glycémique bas (céréale complète,
   légumineuse…), une bonne graisse surtout végétale, des fibres (légumes, fruits). Le petit-déjeuner est riche en
   protéines, avec des glucides modérés. Déjeuner et dîner = repas complet.
6. **Chaque Palier tombe dans sa cible à ±10 %** (tableau §3).
7. **Contrôle de cohérence** : `P×4 + G×4 + L×9 + Fibres×2` doit retomber à ±5 % sur les kcal calculées.
8. **Un filtre ne se coche que s'il est vrai pour les 4 Paliers.**
9. **Autocontrôle avant livraison** (§7) : chaque recette est relue comme par un expert extérieur.

---

## 2. Le format JSON à produire

```json
{
  "id": "REC-0001",
  "title": "",
  "description": "",
  "difficulty": "facile",
  "prepTime": 0,
  "cookTime": 0,
  "servings": 1,
  "calibrationMeal": "Petit-déjeuner",
  "categories": [],
  "filters": {
    "exclusions": [],
    "time": "Express",
    "budget": "moyen",
    "batchCooking": false,
    "takeAway": false,
    "seasons": [],
    "cookingModes": [],
    "themes": []
  },
  "bioportrait": {
    "terrains": [],
    "profils": [],
    "internalNote": ""
  },
  "tiers": {
    "P1": { "ingredients": [], "nutrition": {} },
    "P2": { "ingredients": [], "nutrition": {} },
    "P3": { "ingredients": [], "nutrition": {} },
    "P4": { "ingredients": [], "nutrition": {} }
  },
  "steps": [],
  "nutritionPoint": "",
  "micronutrientHighlights": [],
  "proNote": "",
  "partnerProducts": [],
  "access": "essentiel",
  "status": "brouillon",
  "controle": {}
}
```

### 2.1 Identité et mesures

| Champ | Règle |
|---|---|
| `title` | Majuscules aux mots importants, sans point final, 3 à 7 mots. |
| `description` | Facultatif. Une phrase de 15 à 25 mots, le moment ou le plaisir, jamais une promesse de résultat. |
| `difficulty` | `facile` \| `moyen` \| `difficile`. |
| `prepTime`, `cookTime` | Minutes, entiers. Le temps total = somme des deux. |
| `servings` | `1`. Fournée (granola, barres) : nombre de portions, ingrédients pour la fournée, **nutrition pour UNE portion**, et une étape qui le dit. |
| `calibrationMeal` | `Petit-déjeuner` \| `Déjeuner` \| `Collation` \| `Dîner` \| `Entrée ou dessert` \| `Sans cible`. Fixe la cible des Paliers (§3). |
| Photo | Jamais d'URL : Jonathan la dépose depuis l'admin. |

### 2.2 Classement

`categories`, liste fermée, plusieurs valeurs possibles :

```
Petit-déjeuner · Déjeuner · Dîner · Collation · Entrée · Plat principal · Dessert · Boisson
```

Une boisson gourmande (lait d'or, chocolat chaud enrichi) peut être `["Boisson", "Collation"]`.

`filters.exclusions`, liste fermée :

```
Végétarien · Végan · Sans gluten · Sans lactose · Sans œuf · Sans fruits à coque · Sans arachide ·
Sans poisson ni fruits de mer · Sans féculent
```

Règles de vérité :
- **Végan** (libellé de l'app pour « végétalien ») : aucun produit animal, miel compris.
- **Végétarien** : ni viande ni poisson ; œuf et laitages autorisés.
- **Sans gluten** : aucun ingrédient contenant du gluten. Ni blé, orge, seigle, avoine non certifiée, ni sauce soja
  classique (écrire `Tamari`), seitan, bière, miso non certifié. À l'écran : « Sans gluten » avec une info-bulle
  « sans ingrédient contenant du gluten ».
- **Sans lactose** : aucun ingrédient contenant du lactose. **Les fromages très affinés (parmesan, comté vieux) sont
  admis**, avec une info-bulle qui le précise.
- **Sans arachide** est distinct de **Sans fruits à coque**.
- **Sans féculent** : ni pâtes, riz, pommes de terre, pain, légumineuses, quinoa, avoine.

`filters.time` : calculé sur le temps total. `Express` (15 min max) · `30 min` (30 min max) · `Plus de 30 min`.

`filters.budget` : `économique` · `moyen` · `plaisir` (indicatif).

`filters.batchCooking`, `filters.takeAway` (à emporter) : `true` / `false`.

`filters.seasons` : `Toute l'année` · `Printemps` · `Été` · `Automne` · `Hiver`.

`filters.cookingModes` : `Air fryer` · `Four` · `Robot cuiseur` · `Poêle` · `Casserole` · `Vapeur` · `Sans cuisson`.
Chaque mode est relié à un partenaire dans l'app. On ne coche `Air fryer` ou `Robot cuiseur` que si la recette est
écrite pour l'appareil.

`filters.themes` (**liste provisoire, en attente de validation de Flora**) :
`Défenses` · `Énergie` · `Transit` · `Muscle` · `Oméga-3` · `Thyroïde` · `Métabolisme énergétique`.
Une recette n'entre dans un thème que si elle atteint le seuil légal (« source de ») d'un nutriment qui porte une
allégation autorisée sur ce sujet (règlement 432/2012, à vérifier dans `MAB-dossier-etiquetage.md`).
Une molécule sans allégation autorisée (curcumine, polyphénols, lycopène…) ne justifie jamais un thème.

`bioportrait.terrains` : `Hormonal` · `Inflammatoire` · `Circulatoire` · `Métabolique Lent` · `Digestif`.
`bioportrait.profils` : `Réconfort` · `Sous Pression` · `Rupture` · `En Veille` · `Résistance`.
Tags invisibles pour la cliente : ils mettent en avant les recettes de son BioPortrait, toutes restent accessibles.
`internalNote` explique le choix pour Flora et les thérapeutes, jamais affichée aux clientes.

### 2.3 Les Paliers et leurs ingrédients

Chaque ingrédient :

```json
{ "id": "1", "name": "Oeuf", "ciqualCode": "22000", "ciqualName": "Oeuf cru", "state": "cru",
  "grams": 100, "household": "2 œufs", "aisle": "epicerie-salee", "source": "Ciqual",
  "partner": null }
```

Avec un produit partenaire (affiché « Curcuma en poudre (Curcuma Amoseeds) », la parenthèse est cliquable) :

```json
{ "id": "7", "name": "Curcuma en poudre", "ciqualCode": "…", "ciqualName": "…", "state": "cru",
  "grams": 2, "household": "1 pincée", "aisle": "condiments-assaisonnements", "source": "Ciqual",
  "partner": { "label": "Curcuma Amoseeds", "brand": "Amoseeds", "link": "[LIEN AMOSEEDS À INSÉRER]" } }
```

- `name` : au singulier, majuscule initiale, sans espace autour, précision entre parenthèses quand elle change le
  produit acheté (`Poulet (filet)`, `Epinards (surgelés)`). **Orthographe identique d'une recette à l'autre** :
  la liste de courses additionne sur ce nom. Noms établis : `Sel`, `Poivre`, `Huile d'olive`, `Carotte`,
  `Gousse d'ail`, `Jus de citron`, `Avocat`, `Poivron rouge`, `Concombre`, `Poulet (filet)`, `Coriandre`,
  `Oeuf` (sans tréma), `Courgette`, `Paprika`, `Flocons d'avoine`, `Graines de chia`, `Miel`, `Gingembre`,
  `Lait végétal non sucré`, `Huile de sésame`, `Tamari`, `Tomate`, `Fruits rouges`, `Curcuma`.
- `ciqualCode` / `ciqualName` : la ligne Ciqual utilisée, dans l'état pesé. `ciqualName` recopié de la table.
- `grams` : toujours en grammes, même pour les huiles et les œufs.
- `household` : l'équivalent affiché entre parenthèses (« 1 cuillère à soupe rase », « 2 œufs »).
  Pour les huiles, toujours **rase** ou **pleine**. Équivalences à prendre dans le GEM-RCN, sinon convention
  MAbeautyplus affichée comme telle.
- `aisle` : un des 11 rayons :

  ```
  fruits-legumes · boucherie-charcuterie · poisson · produits-laitiers · epicerie-salee · epicerie-sucree ·
  boisson · surgeles · boulangerie-patisserie · bio-dietetique · condiments-assaisonnements
  ```

  Rangement : sel, poivre, huiles, épices, vinaigre → `condiments-assaisonnements` ; œufs, riz, pâtes,
  légumineuses, conserves → `epicerie-salee` ; flocons, graines, lait végétal, tofu → `bio-dietetique`.
  `autres`, `légumes` et `complements-alimentaires` ne s'utilisent pas.

`nutrition` de chaque Palier, **pour une portion**, calculée par script :

```json
{ "kcal": 0, "protein": 0, "carbs": 0, "sugars": 0, "fat": 0, "saturates": 0, "fibre": 0, "salt": 0 }
```

### 2.4 Étapes

`steps` : tableau d'objets `{ "text": "", "partner": null }`, communs aux 4 Paliers. `partner` sert au matériel :
« Mettez dans votre air fryer (Air fryer [marque]) », même forme que pour les ingrédients. **Une action par étape, phrase très courte, vouvoiement**,
verbe d'action en tête. Pas de numérotation dans le texte (l'app numérote). Pas de quantités (elles sont dans les
ingrédients) ; on donne les temps et les repères visuels.

### 2.5 Textes

- `nutritionPoint` : ce qu'apporte la recette, en langage simple, sans promesse d'effet.
- `micronutrientHighlights` : `[{ "nutrient": "fibres", "claim": "source de", "checkedOn": "pour 100 g" }]`.
  « Source de » ou « riche en » **uniquement si le seuil du règlement 1924/2006 est atteint**, sinon formulation
  descriptive.
- `proNote` : intérêt nutritionnel, astuce, variante ou point de goût.
- `partnerProducts` : la liste récapitulative des marques citées dans la recette, avec code promo :
  `[{ "brand": "Amoseeds", "promo": "-10 %", "disclosure": "Collaboration commerciale" }]`.

**Liens partenaires (décision du 4 décembre 2026).** Un produit partenaire s'écrit entre parenthèses après
l'ingrédient ou le matériel, et la parenthèse est un lien cliquable vers l'affiliation. Dès qu'un ingrédient existe
chez Amoseeds, c'est le produit Amoseeds qui est cité. Aujourd'hui seule la marque Amoseeds est en place
(`[LIEN AMOSEEDS À INSÉRER]`, code -10 %) ; les autres marques (matériel, épicerie) s'ajouteront quand les
partenariats seront validés, on laisse `partner` à `null` d'ici là. Toute recette qui contient un lien affiche
« Collaboration commerciale » avec le nom de la marque : **obligatoire**. Le produit cité ne change jamais le calcul,
qui reste fait sur Ciqual.

### 2.6 Accès et statut

`access` : `essentiel` · `premium`. `status` : `brouillon` · `calculée` · `validée Flora` · `publiée`.

---

## 3. Les cibles des Paliers

Convention MAbeautyplus, pas une norme. Répartition de la journée : petit-déjeuner 30 %, déjeuner 35 %,
collation 10 %, dîner 25 %. Tolérance par recette : ±10 %.

| Palier | Journée | Petit-déjeuner | Déjeuner | Collation | Dîner | Entrée ou dessert |
|---|---|---|---|---|---|---|
| P1 | 1 500 | 450 | 520 | 150 | 380 | 120 |
| P2 | 1 800 | 540 | 630 | 180 | 450 | 140 |
| P3 | 2 300 | 690 | 800 | 230 | 580 | 180 |
| P4 | 3 000 | 900 | 1 050 | 300 | 750 | 240 |

Cibles validées par Flora le 4 décembre 2026. Une entrée ou un dessert vaut 8 % de la journée et prend la place de
la collation.

Sans collation, la journée se répartit 35 / 40 / 25 % et l'app propose un petit complément : les recettes restent
calibrées sur ce tableau. `Sans cible` : boissons.

---

## 4. Le ton

- Clientes : vouvoiement, court, accessible, ton mixte (la clientèle compte aussi des hommes).
- On décrit un geste et un repère, jamais un résultat. Interdits : « minceur », « brûle-graisses », « détox »,
  « draine », « booste le métabolisme », toute promesse de soigner, prévenir ou traiter, tout vocabulaire médical.
- On dit « rééducation alimentaire ». MAbeautyplus en un mot, MA en capitales. Pas de tiret cadratin.
- Aucune source scientifique affichée aux clientes.

---

## 5. Exemple (valeurs calculées sur Ciqual 2025 par script)

Grammages proposés pour l'exemple, à valider par Flora. Équivalents ménagers à compléter avec le GEM-RCN.

**Omelette aux Épinards, Parmesan et Pain Complet** · petit-déjeuner · 5 + 10 min (Express) · poêle.

| Ingrédient | Code Ciqual (état) | P1 | P2 | P3 | P4 |
|---|---|---|---|---|---|
| Oeuf | 22000 Oeuf cru | 100 g (2) | 100 g (2) | 150 g (3) | 200 g (4) |
| Epinards (surgelés) | 20083 Epinard… surgelé, cru | 100 g | 100 g | 120 g | 150 g |
| Parmesan | 12120 Parmesan | 10 g | 15 g | 20 g | 20 g |
| Huile d'olive | 17270 Huile d'olive vierge extra | 5 g | 10 g | 10 g | 10 g |
| Pain complet | 7110 Pain complet ou intégral (T150) | 50 g | 60 g | 90 g | 120 g |
| Kiwi | 13021 Kiwi, chair sans peau, cru | 100 g (1) | 100 g (1) | 100 g (1) | 200 g (2) |

| Palier | Cible | kcal | Prot. | Gluc. | dont sucres | Lip. | dont sat. | Fibres | Sel | Écart cible |
|---|---|---|---|---|---|---|---|---|---|---|
| P1 | 450 | 432 | 24,5 | 32,8 | 11,0 | 19,9 | 5,9 | 9,0 | 1,19 | -4,0 % |
| P2 | 540 | 521 | 26,9 | 37,0 | 11,2 | 26,6 | 7,8 | 9,7 | 1,39 | -3,5 % |
| P3 | 690 | 687 | 38,1 | 49,6 | 12,2 | 33,7 | 10,3 | 12,5 | 2,00 | -0,4 % |
| P4 | 900 | 897 | 49,0 | 73,3 | 22,1 | 39,9 | 11,9 | 18,0 | 2,55 | -0,4 % |

Aucune valeur manquante dans Ciqual pour ces six aliments. Contrôle P×4+G×4+L×9+F×2 : écart de 1,2 à 1,4 %.

Filtres : Végétarien · Sans lactose (parmesan affiné) · Express · Poêle. Pas « Sans gluten » (pain).
Étapes :
1. Décongelez les épinards et pressez-les.
2. Battez les œufs avec le parmesan râpé.
3. Chauffez l'huile dans une poêle à feu moyen.
4. Faites revenir les épinards 2 minutes.
5. Versez les œufs et laissez prendre 3 à 4 minutes.
6. Pliez l'omelette en deux.
7. Servez avec le pain grillé et le kiwi.

---

## 6. Ce que l'on rend pour chaque recette

1. Le JSON complet (§2).
2. Sous le JSON, le tableau de calcul : pour chaque Palier, chaque ingrédient avec sa ligne Ciqual et ses valeurs,
   puis le total, la cible, l'écart et le contrôle.
3. Le bloc `controle` rempli :

```json
"controle": {
  "ecart_cible": { "P1": "", "P2": "", "P3": "", "P4": "" },
  "controle_atwater": { "P1": "", "P2": "", "P3": "", "P4": "" },
  "valeurs_manquantes": [],
  "conversions_cru_cuit_a_signaler": [],
  "ecarts_entre_bases": []
}
```

---

## 7. Autocontrôle avant livraison

Relire chaque recette comme un expert extérieur, et ne la livrer qu'une fois tout coché :

- [ ] Totaux recalculés par script, ligne Ciqual retrouvable pour chaque ingrédient, état pesé cohérent.
- [ ] Chaque Palier dans sa cible à ±10 %, contrôle à ±5 %, valeurs manquantes signalées.
- [ ] 4 composantes présentes à chaque Palier (sauf boisson) ; petit-déjeuner riche en protéines.
- [ ] Quantités entières et réalisables, liste complète à chaque Palier.
- [ ] Chaque filtre vrai pour les 4 Paliers (gluten, lactose, œuf, fruits à coque, arachide, poisson).
- [ ] Allégations « source de » / « riche en » vérifiées sur leur seuil ; aucun thème sans allégation autorisée.
- [ ] Produit Amoseeds cité entre parenthèses dès qu'il existe ; mention « Collaboration commerciale » présente.
- [ ] Aucun mot interdit, aucun vocabulaire médical, aucun tiret cadratin, orthographe relue.
- [ ] Noms d'ingrédients identiques au vocabulaire établi.
