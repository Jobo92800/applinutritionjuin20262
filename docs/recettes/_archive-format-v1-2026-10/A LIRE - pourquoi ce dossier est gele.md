# Format v1 des recettes — gelé le 4 décembre 2026

Ce dossier garde la trace du **premier format de recettes**, celui des 43 recettes
mises en ligne entre juin et octobre 2026. Il est conservé pour mémoire et pour
pouvoir relire ce qui a été décidé à l'époque. **Rien ici ne doit servir à écrire
de nouvelles recettes.**

Le format en vigueur est la version 2, dans le dossier parent : 4 Paliers par
recette, nutrition complète calculée sur Ciqual 2025, nouveaux filtres.

## Ce que contient ce dossier

| Fichier | Ce que c'était |
|---|---|
| `Template recette MAbeautyplus (v1).md` | le template JSON v1 : une recette de base et 2 variantes, 4 macros, 12 rayons |
| `Template recettes MAbeautyplus (v1).xlsx` | le classeur v1 à remplir à la main, sans table Ciqual |
| `generer-classeur.py` | le script qui fabriquait ce classeur v1 |
| `Audit des 43 recettes v1 (octobre 2026).md` | l'audit du 5 octobre 2026 et les arbitrages qu'il demandait |

## Le piège : ne relancez pas `generer-classeur.py`

Ce script écrit un fichier qui s'appelle `Template recettes MAbeautyplus.xlsx`.
Lancé depuis le dossier parent, **il écraserait le classeur v2** — et avec lui la
table Ciqual 2025 embarquée et tout le calcul automatique. Il n'existe aucun
script équivalent pour le classeur v2 : celui-ci se modifie à la main.

## Ce que l'audit de v1 a laissé derrière lui

L'audit d'octobre est clos parce que les 43 recettes sont refaites au nouveau
format, pas parce que ses constats étaient faux. Deux d'entre eux valent d'être
relus avant d'écrire la v2, parce que ce sont exactement les erreurs que le
nouveau format cherche à rendre impossibles :

- **Cinq recettes étiquetées « Sans gluten » contenaient de la sauce soja**, qui
  contient du blé. En v2, le template impose d'écrire `Tamari` et de ne cocher un
  filtre que s'il est vrai pour les 4 Paliers.
- **22 recettes sur 43 avaient des valeurs nutritionnelles qui ne s'additionnaient
  pas** (plus de 5 % d'écart). En v2, plus aucun chiffre n'est saisi à la main :
  tout est calculé par code Ciqual, et le contrôle `P×4 + G×4 + L×9 + Fibres×2`
  est affiché en permanence.
