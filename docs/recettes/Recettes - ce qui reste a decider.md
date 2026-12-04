# Recettes : ce qui reste à décider (4 décembre 2026)

L'audit d'octobre 2026 (sauce soja dans 5 recettes « Sans gluten », 22 recettes aux valeurs incohérentes) est
**clos** : les 43 recettes sont supprimées et refaites au nouveau format. Il est archivé dans
`_archive-format-v1-2026-10`.

---

## 1. Pour Flora

| # | Question | Proposition en cours |
|---|---|---|
| 1 | Cible du Palier 1 | plage 1 400 à 1 600 kcal, cible 1 500 (chiffres dictés à confirmer) |
| 2 | Base du calcul protéique (1,6 g/kg) | poids total ou masse maigre InBody ? |
| 3 | Noms des thèmes nutrition | Défenses, Énergie, Transit, Muscle, Oméga-3, Thyroïde, Métabolisme énergétique (sans « boost » ni « anti- » ; sinon avis écrit d'un juriste) |
| 4 | Cibles en kcal des entrées et desserts | aujourd'hui « Sans cible » |
| 5 | Grammages et équivalents ménagers de l'exemple (omelette) | à valider ; équivalents à prendre dans le GEM-RCN |
| 6 | Règle « aucun complément » | maintenue tant que Flora ne la lève pas explicitement |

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
7. **Blocs partenaires** avec lien, code promo et mention « Collaboration commerciale ».
8. **Liste de courses** construite sur le Palier de la cliente.
9. **Jauge journalière** et récapitulatif de la semaine (voir le projet). Données de santé : consentement exprès et
   hébergement HDS à valider avec un juriste avant la mise en production.
10. Suppression des 43 recettes de la version 1 une fois les premières recettes v2 prêtes, pour ne pas laisser
    l'app vide.

## 3. Pour s'inspirer des anciennes recettes

Le dossier ne contient pas les 43 recettes elles-mêmes. Pour les refaire, il faut un **export de la table
`recipes`** (JSON ou CSV) depuis Supabase avant la suppression.
