# -*- coding: utf-8 -*-
"""
Chercher une ligne Ciqual par mots.

    python3 docs/recettes/chercher-ciqual.py poulet blanc cuit

Sert à trouver le code et le libellé EXACTS d'un ingrédient avant de l'écrire
dans une recette : l'import rejette un code absent de la table, et refuse un
libellé qui ne correspond pas au code. Chercher ici évite l'aller-retour.
"""
import csv
import os
import sys
import unicodedata

ICI = os.path.dirname(os.path.abspath(__file__))
CSV = os.path.join(ICI, 'donnees', 'Ciqual-2025-app-nutrition.csv')


def sans_accent(s):
    return ''.join(c for c in unicodedata.normalize('NFD', s.lower())
                   if unicodedata.category(c) != 'Mn')


def main():
    mots = [sans_accent(m) for m in sys.argv[1:]]
    if not mots:
        print(__doc__)
        return 1
    with open(CSV, encoding='utf-8') as f:
        for l in csv.DictReader(f):
            cible = sans_accent(l['aliment'])
            if all(m in cible for m in mots):
                print('%-8s %-70s %s kcal · P %s · G %s · L %s · F %s' % (
                    l['code_ciqual'], l['aliment'][:70], l['kcal'] or '?',
                    l['proteines_g'] or '?', l['glucides_g'] or '?',
                    l['lipides_g'] or '?', l['fibres_g'] or '?'))
    return 0


if __name__ == '__main__':
    sys.exit(main())
