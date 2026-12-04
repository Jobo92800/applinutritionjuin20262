# Recettes : ce qui reste à décider (4 décembre 2026)

L'audit d'octobre 2026 (sauce soja dans 5 recettes « Sans gluten », 22 recettes aux valeurs incohérentes) est
**clos** : les 43 recettes sont supprimées et refaites au nouveau format. Il est archivé dans
`_archive-format-v1-2026-10`.

---

## 1. Pour Flora

Tranché le 4 décembre 2026 : cible P1 = 1 500 kcal/jour (plage 1 400 à 1 600) ; entrées et desserts = 8 % de
la journée (P1 120, P2 140, P3 180, P4 240 kcal), à la place de la collation. L'écriture peut démarrer sur toutes les
catégories.

| # | Question | Proposition en cours |
|---|---|---|
| 2 | Base du calcul protéique (1,6 g/kg) | poids total ou masse maigre InBody ? |
| 3 | Noms des thèmes nutrition | Défenses, Énergie, Transit, Muscle, Oméga-3, Thyroïde, Métabolisme énergétique (sans « boost » ni « anti- » ; sinon avis écrit d'un juriste) |
| 5 | Grammages et équivalents ménagers de l'exemple (omelette) | à valider ; équivalents à prendre dans le GEM-RCN |
| 6 | Autres marques partenaires (matériel, épicerie) | à contacter ; les liens s'ajouteront aux recettes ensuite |

## 2. Pour Jonathan : faire évoluer l'application

Le nouveau format ne tient pas dans la table `recipes` actuelle. À prévoir :

1. **4 Paliers** au lieu de « base + 2 variantes ». L'app affiche le Palier de la cliente (fixé en centre).
2. **Nutrition complète** par Palier : kcal, protéines, glucides, sucres, lipides, saturés, fibres, sel.
3. **Champs ingrédient** : code Ciqual, état pesé, grammes, équivalent ménager, rayon.
4. **Filtres** : les exclusions (ajout de Sans œuf, Sans fruits à coque, Sans arachide, Sans poisson ni fruits de
   mer), temps (calculé), budget, batch, à emporter, saisons, modes de cuisson, thèmes.
   « Super-aliments », « Robot de cuisine » et « Air Fryer » quittent les préférences : les deux derniers deviennent
   des modes de cuisson, le premier un bloc produit Amoseeds.
5. **Info-bulles** sur Sans gluten (« sans ingrédient contenant du gluten ») et Sans lactose (fromages affinés admis).
6. **Tags BioPortrait** (terrains, profils) invisibles, pour le tri prioritaire.
7. **Liens partenaires cliquables** dans les ingrédients et les étapes (texte entre parenthèses), avec la mention
   « Collaboration commerciale » sur toute recette qui en contient, et une page « Nos partenaires » avec tous les
   liens et codes promo. STARVAC n'est plus utilisé.
8. **Liste de courses** construite sur le Palier de la cliente.
9. **Jauge journalière** et récapitulatif de la semaine (voir le projet). Données de santé : consentement exprès et
   hébergement HDS à valider avec un juriste avant la mise en production.
10. Suppression des 43 recettes de la version 1 une fois les premières recettes v2 prêtes, pour ne pas laisser
    l'app vide.

## 3. Pour s'inspirer des anciennes recettes

**C'est fait.** L'export de la table `recipes` a été pris le 4 décembre 2026, avant toute suppression, et se trouve
dans `_archive-format-v1-2026-10/` : le JSON brut (`Export recettes v1 (4 decembre 2026).json`) et une version
lisible (`Les 42 recettes v1 en clair.md`), à coller directement dans une conversation.

Deux points relevés à cette occasion :

- **42 recettes, pas 43** (comptage exact confirmé côté serveur). L'écart avec l'audit d'octobre n'est pas tranché.
- **22 des 113 jeux de valeurs** de l'export (recettes et variantes) ne s'additionnent pas à plus de 5 % près.
  Chaque ligne concernée est marquée dans la version lisible. On reprend les idées, les ingrédients et les étapes ;
  **jamais les chiffres**.
