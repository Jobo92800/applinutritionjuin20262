# -*- coding: utf-8 -*-
"""
Fabrique des recettes au format v2 à partir d'une définition courte.

    python3 docs/recettes/composer-recettes.py definitions.py sortie.json

POURQUOI CE SCRIPT EXISTE
Une recette v2 porte 4 Paliers × 8 valeurs nutritionnelles, soit 32 nombres
qui doivent tous retomber sur la table Ciqual, sur la cible calorique du
repas, et sur le contrôle des macros. Les écrire à la main, c'est se tromper.

Ici on n'écrit que ce qui relève du métier : les ingrédients, leur code
Ciqual, un grammage de départ, et lesquels suivent la portion. Le reste —
les grammages des 4 Paliers et les 32 valeurs — est CALCULÉ depuis Ciqual.
La recette est donc juste par construction, pas par relecture.

COMMENT LES PALIERS SONT CALCULÉS
On part du grammage de référence (celui de P2, le Palier par défaut) et on
cherche, pour chaque Palier, le coefficient qui amène la recette sur sa
cible. Ce coefficient ne s'applique qu'aux ingrédients qui suivent la
portion : le sel, les épices et l'eau de cuisson ne doublent pas parce que
l'assiette est plus grande. Les grammages obtenus sont ensuite arrondis à
des quantités qu'on peut vraiment peser, puis la nutrition est recalculée
SUR LES GRAMMAGES ARRONDIS — jamais sur la valeur théorique.
"""
import csv
import json
import os
import sys

ICI = os.path.dirname(os.path.abspath(__file__))
CIQUAL_CSV = os.path.join(ICI, 'donnees', 'Ciqual-2025-app-nutrition.csv')
PALIERS = ['P1', 'P2', 'P3', 'P4']

CIBLES = {
    'Petit-déjeuner':    {'P1': 450, 'P2': 540, 'P3': 690, 'P4': 900},
    'Déjeuner':          {'P1': 520, 'P2': 630, 'P3': 800, 'P4': 1050},
    'Collation':         {'P1': 150, 'P2': 180, 'P3': 230, 'P4': 300},
    'Dîner':             {'P1': 380, 'P2': 450, 'P3': 580, 'P4': 750},
    'Entrée ou dessert': {'P1': 120, 'P2': 140, 'P3': 180, 'P4': 240},
}

# Les colonnes Ciqual dont on a besoin, et le nom v2 correspondant.
COLONNES = {
    'kcal': 'kcal', 'protein': 'proteines_g', 'carbs': 'glucides_g',
    'sugars': 'sucres_g', 'fibre': 'fibres_g', 'fat': 'lipides_g',
    'saturates': 'ags_g', 'salt': 'sel_g',
}


def charger_ciqual():
    """La table Ciqual : code -> {aliment, kcal, proteines_g, ...} pour 100 g."""
    table = {}
    with open(CIQUAL_CSV, encoding='utf-8') as f:
        for l in csv.DictReader(f):
            code = (l.get('code_ciqual') or '').strip()
            if not code:
                continue
            ligne = {'aliment': (l.get('aliment') or '').strip()}
            for cle, colonne in COLONNES.items():
                brut = (l.get(colonne) or '').strip().replace(',', '.')
                # Ciqual écrit « < 0,1 » pour une trace : on la compte nulle.
                if brut.startswith('<'):
                    brut = '0'
                try:
                    ligne[cle] = float(brut)
                    ligne.setdefault('manquants', set())
                except ValueError:
                    ligne[cle] = 0.0
                    ligne.setdefault('manquants', set()).add(cle)
            table[code] = ligne
    return table


def arrondir(g):
    """
    Un grammage qu'on peut peser dans une cuisine.

    Au-dessus de 20 g, le gramme près n'a pas de sens sur une balance de
    ménage : on va au pas de 5. Entre 5 et 20 g, au gramme. En dessous — les
    épices, le sel — au demi-gramme, parce que 1 g de sel au lieu de 0,5 g
    double vraiment la valeur affichée.
    """
    if g >= 20:
        return round(g / 5.0) * 5
    if g >= 5:
        return float(round(g))
    return round(g * 2) / 2.0


def menage(household, grams):
    """
    L'équivalent ménager, recalculé pour le grammage du Palier.

    Un équivalent fixe est un mensonge dès le deuxième Palier : « 5 cuillères
    à soupe » écrit une fois vaut pour 60 g d'avoine, pas pour les 115 g du
    Palier 4. Une cliente qui dose à la cuillère se tromperait du simple au
    double, et c'est précisément elle qui lit cette colonne — celle qui n'a
    pas de balance.

    Une chaîne reste telle quelle : « 1 pincée » ne suit pas la portion.
    Un dict {'un', 'des', 'g'} est compté : le pluriel est écrit à la main,
    jamais deviné, parce que « cuillères à soupe » ne s'obtient pas en
    ajoutant un s à la fin de « cuillère à soupe ».
    """
    if not isinstance(household, dict):
        return household or ''
    n = grams / float(household['g'])

    # Certaines unités ne se coupent pas : on ne compte pas une demi-amande
    # ni un demi-centilitre. Elles portent « entier ».
    if household.get('entier'):
        n = max(1, int(round(n)))
    else:
        # Le quart existe en cuisine — un quart de concombre, un quart
        # d'oignon — et sans lui tout ce qui est petit devient « 1/2 »,
        # ce qui fait deux fois trop.
        n = max(0.25, round(n * 4) / 4.0)

    if n == 1:
        return '1 %s' % household['un']
    if n == 0.5:
        return '1/2 %s' % household['un']
    if n in (0.25, 0.75):
        # « 1/4 d'oignon », pas « 1/4 de oignon » : l'élision se fait devant
        # une voyelle et devant le h muet des mots qu'on emploie ici.
        un = household['un']
        de = "d'" if un[0].lower() in 'aeiouéèêôàâîïûh' else 'de '
        return '%s %s%s' % ('1/4' if n == 0.25 else '3/4', de, un)
    entiere, reste = int(n), n - int(n)
    fraction = {0.25: ' 1/4', 0.5: ' 1/2', 0.75: ' 3/4'}.get(round(reste, 2), '')
    texte = '%d%s' % (entiere, fraction)
    return '%s %s' % (texte, household['des'])


def nutrition(ingredients, ciqual):
    """Les 8 valeurs d'une portion, sommées depuis Ciqual sur les grammages."""
    total = {k: 0.0 for k in COLONNES}
    for i in ingredients:
        ligne = ciqual[i['ciqual']]
        part = i['g'] / 100.0
        for k in COLONNES:
            total[k] += ligne[k] * part
    return {
        'kcal': round(total['kcal']),
        'protein': round(total['protein'], 1),
        'carbs': round(total['carbs'], 1),
        'sugars': round(total['sugars'], 1),
        'fat': round(total['fat'], 1),
        'saturates': round(total['saturates'], 1),
        'fibre': round(total['fibre'], 1),
        'salt': round(total['salt'], 2),
    }


def palier(definition, cible, ciqual):
    """
    Les ingrédients d'un Palier, mis à l'échelle puis arrondis.

    La recherche du coefficient est une dichotomie et non une division : les
    ingrédients fixes apportent des calories qui ne bougent pas, donc doubler
    la cible ne double pas le coefficient.
    """
    def essai(k):
        out = []
        for i in definition['ingredients']:
            g = i['g'] * k if i.get('suit_la_portion', True) else i['g']
            out.append(dict(i, g=arrondir(g)))
        return out

    """
    On balaie le coefficient au lieu de le chercher par dichotomie.

    Les grammages sont arrondis, donc les calories d'une recette ne montent
    pas continûment avec le coefficient : elles sautent. Un gramme d'huile
    en plus, c'est 9 kcal d'un coup. Une dichotomie s'arrête sur le bord du
    saut et peut rester loin de la cible du mauvais côté. Un balayage fin
    voit tous les paliers et garde celui qui tombe le plus près.
    """
    meilleur, ecart_min = None, None
    k = 0.05
    while k <= 20.0:
        candidat = essai(k)
        ecart = abs(nutrition(candidat, ciqual)['kcal'] - cible)
        if ecart_min is None or ecart < ecart_min:
            meilleur, ecart_min = candidat, ecart
        k += 0.002
    return meilleur


def composer(definition, ciqual):
    """Une recette v2 complète, à partir de sa définition courte."""
    cibles = CIBLES[definition['calibrationMeal']]
    tiers, controle_ecart, controle_atwater = {}, {}, {}
    manquants = set()

    for p in PALIERS:
        ings = palier(definition, cibles[p], ciqual)
        n = nutrition(ings, ciqual)

        ecart = (n['kcal'] - cibles[p]) / float(cibles[p])
        controle_ecart[p] = '%+.1f %% (cible %d kcal)' % (ecart * 100, cibles[p])

        atwater = n['protein'] * 4 + n['carbs'] * 4 + n['fat'] * 9 + n['fibre'] * 2
        controle_atwater[p] = '%+.1f %%' % ((atwater - n['kcal']) / n['kcal'] * 100)

        tiers[p] = {
            'ingredients': [{
                'id': str(n_ + 1),
                'name': i['name'],
                'ciqualCode': i['ciqual'],
                'ciqualName': ciqual[i['ciqual']]['aliment'],
                'state': i.get('state', 'cru'),
                'grams': i['g'],
                'household': menage(i.get('household'), i['g']),
                'aisle': i['aisle'],
                'source': 'Ciqual',
                'partner': i.get('partner'),
            } for n_, i in enumerate(ings)],
            'nutrition': n,
        }
        for i in ings:
            for cle in ciqual[i['ciqual']].get('manquants', ()):
                manquants.add('%s (%s) : %s non renseigné dans Ciqual, compté 0'
                              % (i['name'], i['ciqual'], cle))

    recette = {k: v for k, v in definition.items()
               if k not in ('ingredients', 'notes_manquantes')}
    recette['tiers'] = tiers
    recette['steps'] = [{'text': t, 'partner': None} for t in definition['steps']]
    recette['controle'] = {
        'ecart_cible': controle_ecart,
        'controle_atwater': controle_atwater,
        'valeurs_manquantes': sorted(manquants) or definition.get('notes_manquantes', []),
        'conversions_cru_cuit_a_signaler': definition.get('conversions', []),
        'ecarts_entre_bases': [],
    }
    return recette


def main():
    if len(sys.argv) != 3:
        print(__doc__)
        return 1
    source, sortie = sys.argv[1], sys.argv[2]
    ciqual = charger_ciqual()

    espace = {}
    with open(source, encoding='utf-8') as f:
        exec(compile(f.read(), source, 'exec'), espace)
    definitions = espace['RECETTES']

    recettes, alertes = [], []
    for d in definitions:
        for i in d['ingredients']:
            if i['ciqual'] not in ciqual:
                alertes.append('%s : code Ciqual %s absent de la table'
                               % (d['id'], i['ciqual']))
        if alertes:
            continue
        r = composer(d, ciqual)
        recettes.append(r)
        for p in PALIERS:
            e = float(r['controle']['ecart_cible'][p].split(' %')[0].replace(',', '.'))
            a = float(r['controle']['controle_atwater'][p].split(' %')[0].replace(',', '.'))
            if abs(e) > 10:
                alertes.append('%s %s : écart à la cible %+.1f %%' % (d['id'], p, e))
            if abs(a) > 5:
                alertes.append('%s %s : contrôle des macros %+.1f %%' % (d['id'], p, a))

    if alertes:
        print('À corriger avant import :')
        for a in alertes:
            print('  ' + a)
        return 1

    with open(sortie, 'w', encoding='utf-8') as f:
        json.dump(recettes, f, ensure_ascii=False, indent=2)
    print('%d recettes composées → %s' % (len(recettes), sortie))
    for r in recettes:
        kcal = ' · '.join('%s %d' % (p, r['tiers'][p]['nutrition']['kcal']) for p in PALIERS)
        print('  %s  %-52s %s' % (r['id'], r['title'][:52], kcal))
    return 0


if __name__ == '__main__':
    sys.exit(main())
