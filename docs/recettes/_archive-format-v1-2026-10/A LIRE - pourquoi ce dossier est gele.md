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
| `generer-classeur-v1-perime.py` | le script qui fabriquait ce classeur v1 |
| `Audit des 43 recettes v1 (octobre 2026).md` | l'audit du 5 octobre 2026 et les arbitrages qu'il demandait |

## `generer-classeur-v1-perime.py` : à quoi s'attendre

Ce script fabrique le classeur **v1**. Le classeur en vigueur a son propre
générateur, `generer-classeur.py`, dans le dossier parent : c'est celui-là qu'on
relance quand une liste change.

Contrairement à ce que cette note affirmait dans sa première version, le script
v1 **ne peut pas écraser le classeur v2** : comme son successeur, il écrit à côté
de lui-même, donc ici, dans ce dossier d'archive, quel que soit l'endroit d'où on
le lance. Le relancer ne fait que réécrire le classeur v1 à l'identique.

Il est renommé pour qu'on ne le confonde pas avec celui du dossier parent, qui
porte le même nom d'origine.

## L'export des recettes v1, et ce qu'il dit

`Export recettes v1 (4 decembre 2026).json` est l'export de la table `recipes`
pris le 4 decembre 2026, avant toute suppression, pour que les recettes v2
puissent s'en inspirer. `Les 42 recettes v1 en clair.md` est le meme contenu en
lisible : titres, ingredients, etapes, nutrition et variantes.

**42 recettes, pas 43.** La base en contenait 42 au moment de l'export (comptage
exact confirme cote serveur). L'audit d'octobre en annoncait 43 : une recette a
donc disparu entre les deux dates, ou le compte de l'audit etait inexact. Si ce
point compte, il se tranche en comparant cet export a l'audit, recette par recette.

## Ce que l'audit de v1 a laisse derriere lui

Verifie dans l'export du 4 decembre 2026 :

- **L'alerte gluten est corrigee.** Les cinq recettes concernees ne listent plus de
  sauce soja mais `Tamari (sauce soja sans gluten)` : l'option A de l'audit a ete
  appliquee, et leur etiquette « Sans gluten » est aujourd'hui exacte. En v2, la
  regle est inscrite dans le template : on ecrit `Tamari`, et un filtre ne se coche
  que s'il est vrai pour les 4 Paliers.
- **Les valeurs nutritionnelles, elles, n'ont pas ete reprises.** Sur les 113 jeux de
  valeurs que contient l'export (42 recettes et leurs variantes), **22 ne
  s'additionnent pas** a plus de 5 % pres : exactement le chiffre de l'audit. Elles
  ont ete saisies a la main. C'est la raison d'etre du format v2, ou plus aucun
  chiffre ne se saisit : tout se calcule par code Ciqual, et le controle
  `P×4 + G×4 + L×9 + Fibres×2` reste affiche en permanence.

Autrement dit : **ne recopiez pas les chiffres de ces recettes.** Les titres, les
ingredients, les etapes et les idees, oui. Les valeurs nutritionnelles, jamais.
