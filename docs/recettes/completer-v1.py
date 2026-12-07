#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Renseigner saison, mode de cuisson et objectif sur les 42 recettes v1.

POURQUOI
Les recettes v1 ne portent aucun bloc `filters`. Les filtres de saison, de
cuisson et d'objectif les écartent donc toutes — non parce qu'elles ne
conviennent pas, mais parce qu'on ignore leur réponse. L'écran le dit
(« 42 recettes mises de côté »), ce qui est honnête mais inconfortable.

CE QUE CE SCRIPT DÉDUIT, ET CE QU'IL REFUSE DE DEVINER
Il ne remplit que ce qui se lit dans la recette elle-même :

  · le MODE DE CUISSON, d'après les verbes des étapes. « Faites revenir à la
    poêle » est une information, pas une opinion ;
  · la SAISON, par l'intersection des saisons des produits frais qu'on ne
    trouve VRAIMENT pas hors saison — une courge, un poireau, des fraises.
    Une recette se fait quand tous ses produits se trouvent. Le concombre et
    la tomate, en rayon toute l'année, ne contraignent rien : voir la note
    sur la doctrine retenue, au-dessus de la table ;
  · l'objectif « Muscle », au seuil réglementaire de « riche en protéines »
    (UE 1924/2006) : les protéines apportent au moins 20 % des calories.

Il ne devine NI le budget, NI le batch cooking, NI « à emporter », NI les
autres objectifs (Transit, Défenses, Thyroïde…). Le budget dépend de l'achat
et pas de la recette ; les objectifs restants demandent les fibres et les
micronutriments, que les recettes v1 ne portent pas. Les inventer
reviendrait à écrire une allégation nutritionnelle sans la mesurer : ces
clés restent absentes, et une clé absente veut dire « on ne sait pas », ce
que l'application sait afficher.

SORTIES
  docs/recettes/recettes-v1/completer-v1.sql   — à passer en production
  docs/recettes/recettes-v1/a-relire.md        — le tableau pour Flora

Usage : python3 docs/recettes/completer-v1.py
"""
import json, os, re, sys, unicodedata, urllib.request
from collections import OrderedDict

RACINE = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SORTIE = os.path.join(RACINE, 'docs', 'recettes', 'recettes-v1')

SAISONS = ["Toute l'année", 'Printemps', 'Été', 'Automne', 'Hiver']
QUATRE = SAISONS[1:]


def sa(s):
    """Sans accent, en minuscules — pour comparer du texte écrit à la main."""
    return unicodedata.normalize('NFD', s or '').encode('ascii', 'ignore').decode().lower()


# ---------------------------------------------------------------------------
# Le mode de cuisson, lu dans les étapes
# ---------------------------------------------------------------------------
#
# L'ordre compte : une recette qui passe au four après un revenu à la poêle
# porte les deux modes, et c'est voulu — la cliente qui n'a pas de four doit
# le voir. Mais « Sans cuisson » ne s'ajoute jamais aux autres : c'est ce qui
# reste quand rien d'autre n'a répondu.
CUISSONS = OrderedDict([
    ('Air fryer',     [r'air\s*fry']),
    ('Four',          [r'\bau four\b', r'enfourn', r'prechauff\w* le four', r'grille-pain']),
    ('Vapeur',        [r'\bvapeur\b']),
    ('Robot cuiseur', [r'robot cuiseur', r'thermomix']),
    ('Poêle',         [r'\bpoele', r'\bwok\b', r'\bsauteuse\b', r'\bplancha\b',
                       r'faire revenir', r'faites revenir', r'\bsaisir\b', r'\bsaisissez\b']),
    # « Faites cuire le quinoa selon les instructions du paquet » ne nomme pas
    # la casserole, mais il n'y a pas d'autre façon de le faire.
    ('Casserole',     [r'\bcasserole', r'\bebullition\b', r'\bbouillir\b', r'mijot',
                       r'\bcocotte\b', r'\bfaitout\b', r'\bmarmite\b',
                       r'cuire le (quinoa|riz|boulgour|millet|sarrasin)',
                       r'cuire les (pates|lentilles|pois chiches|haricots)']),
])


# Des indices qu'il y a cuisson, sans dire laquelle. Ils servent de garde-fou :
# une recette qui cuit sans qu'on sache sur quoi ne doit surtout pas finir en
# « Sans cuisson » — c'est le seul mode que la cliente choisit pour ne PAS
# allumer un appareil, et l'y envoyer par erreur lui gâche son repas.
INDICES_DE_CUISSON = [
    r'\bcuire\b', r'\bcuisez\b', r'\bcuisson\b', r'\bcuit\b', r'\bcuite\b',
    r'\bgaufrier\b', r'\bgrill', r'\brotir\b', r'\brotissez\b', r'\bdorer\b',
    r'\bdorez\b', r'\bchauff', r'\bfondre\b', r'\bmicro-ondes\b', r'\btoaster\b',
]


def cuissons(recette):
    """
    Les modes de cuisson nommés dans les étapes.

    Une recette peut en porter plusieurs, et c'est voulu : « faites revenir
    puis enfournez » demande une poêle ET un four, et la cliente qui n'a pas
    de four doit le voir avant de commencer.

    Le second retour signale le cas gênant : ça cuit, mais aucun des sept
    modes n'est nommé. On préfère alors ne rien écrire plutôt que d'écrire
    « Sans cuisson ».
    """
    texte = sa(' '.join(recette.get('steps') or []))
    trouves = [mode for mode, motifs in CUISSONS.items()
               if any(re.search(m, texte) for m in motifs)]
    if trouves:
        return trouves, ''
    if any(re.search(m, texte) for m in INDICES_DE_CUISSON):
        return [], 'la recette cuit, mais aucun des sept modes n\'est nommé'
    return ['Sans cuisson'], ''


# ---------------------------------------------------------------------------
# La saison, lue dans les produits frais
# ---------------------------------------------------------------------------
#
# Seuls les produits MARQUEURS figurent ici : ceux dont la disponibilité
# commande vraiment la saison d'une recette. La carotte, le citron, l'oignon
# ou l'avocat se trouvent toute l'année et ne contraignent rien — les faire
# figurer avec quatre saisons alourdirait la table sans rien changer.
#
# LA DOCTRINE RETENUE : la disponibilité en rayon, pas la pleine terre.
# Décidée par Jonathan le 7 décembre 2026, après avoir vu les deux résultats.
#
# Le concombre, la tomate, le poivron, la courgette et l'aubergine ne
# poussent en pleine terre qu'en été, mais ils sont en rayon en janvier. Les
# compter comme estivaux classait vingt recettes sur quarante-deux en « Été »
# et n'en laissait que deux en hiver : une cliente qui coche « Hiver » cherche
# une idée pour ce soir, pas une leçon d'agronomie, et un filtre qui rend
# quatre recettes sur soixante-quatre passe pour cassé.
#
# Ne figurent donc ici que les produits qu'on ne trouve VRAIMENT pas hors
# saison. Tout le reste ne contraint rien, et la recette sort « Toute
# l'année » — ce que l'application fait apparaître à chaque saison cochée.
MARQUEURS = {
    'butternut':    ['Automne', 'Hiver'],
    'potimarron':   ['Automne', 'Hiver'],
    'courge':       ['Automne', 'Hiver'],
    'poireau':      ['Automne', 'Hiver'],
    'mache':        ['Automne', 'Hiver'],
    'chou rouge':   ['Automne', 'Hiver'],
    'radis noir':   ['Automne', 'Hiver'],
    'endive':       ['Automne', 'Hiver'],
    'poire':        ['Automne', 'Hiver'],
    'chataigne':    ['Automne'],
    'asperge':      ['Printemps'],
    'petit pois':   ['Printemps'],
    'fraise':       ['Printemps', 'Été'],
    'rhubarbe':     ['Printemps'],
    'framboise':    ['Été'],
    'myrtille':     ['Été'],
    'groseille':    ['Été'],
    'cerise':       ['Été'],
    'peche':        ['Été'],
    'nectarine':    ['Été'],
    'abricot':      ['Été'],
    'melon':        ['Été'],
    'pasteque':     ['Été'],
    'figue':        ['Été', 'Automne'],
    'raisin':       ['Automne'],
}


# Les noms qui contiennent un marqueur sans être ce produit.
#
# « Tomate cerise » n'est pas une cerise : elle est en rayon toute l'année,
# la cerise six semaines par an. Un seul faux ami aujourd'hui, mais il
# suffirait à mettre une salade d'été au mois de juillet uniquement.
JAMAIS_MARQUEUR = {'tomate cerise', 'tomates cerises'}


def saison(recette):
    """
    L'intersection des saisons des produits marqueurs.

    Intersection et non union : une recette se fait quand TOUS ses produits
    se trouvent. Une union mettrait une ratatouille en hiver dès qu'elle
    contient un seul légume d'hiver.

    Deux cas rendent « Toute l'année » : aucun marqueur (la recette ne
    dépend d'aucun produit saisonnier), ou des marqueurs incompatibles. Le
    second mérite un œil humain, et le deuxième retour le signale.
    """
    #
    # Le marqueur doit être un MOT ENTIER du nom de l'ingrédient.
    #
    # Une correspondance par sous-chaîne fait attraper « courgette » par
    # « courge » : six recettes d'été se sont retrouvées classées en automne
    # et en hiver, pour un légume que le script avait confondu avec un
    # autre. Et comme « courgette » n'est plus un marqueur, trier du plus
    # long au plus court n'y changeait rien.
    #
    # Un seul marqueur par ingrédient : le premier trouvé suffit.
    trouves = {}
    for ing in (recette.get('ingredients') or []):
        if ing.get('category') != 'fruits-legumes':
            continue
        nom = sa(ing.get('name', ''))
        if nom.strip() in JAMAIS_MARQUEUR:
            continue
        for marqueur, mois in MARQUEURS.items():
            if re.search(r'\b%s\b' % re.escape(marqueur), nom):
                trouves[marqueur] = mois
                break

    if not trouves:
        return ["Toute l'année"], ''

    commun = set(QUATRE)
    for mois in trouves.values():
        commun &= set(mois)

    if not commun:
        return ["Toute l'année"], 'produits de saisons opposées : %s' % ', '.join(sorted(trouves))
    return [s for s in QUATRE if s in commun], ''


# ---------------------------------------------------------------------------
# L'objectif, au seuil réglementaire
# ---------------------------------------------------------------------------
def themes(recette):
    """
    « Muscle » au seuil de « riche en protéines » du règlement UE 1924/2006 :
    les protéines doivent apporter au moins 20 % de la valeur énergétique.

    Un seuil en grammes serait plus simple et faux : 25 g dans un plat de
    800 kcal ne fait pas une recette protéinée, alors que les mêmes 25 g
    dans une collation de 200 kcal, si. Le seuil légal tient compte des
    deux, c'est pour cela qu'il existe.
    """
    n = recette.get('nutrition') or {}
    kcal, prot = n.get('calories') or 0, n.get('protein') or 0
    return ['Muscle'] if kcal and prot * 4 >= 0.20 * kcal else []


# ---------------------------------------------------------------------------
def lire_les_recettes():
    env = {}
    for ligne in open(os.path.join(RACINE, '.env'), encoding='utf-8'):
        if '=' in ligne and not ligne.strip().startswith('#'):
            cle, _, val = ligne.partition('=')
            env[cle.strip()] = val.strip().strip('"').strip("'")
    url = env['VITE_SUPABASE_URL'] + (
        '/rest/v1/recipes?select=id,title,steps,ingredients,nutrition&format=eq.v1&order=title')
    requete = urllib.request.Request(url, headers={
        'apikey': env['VITE_SUPABASE_ANON_KEY'],
        'Authorization': 'Bearer ' + env['VITE_SUPABASE_ANON_KEY']})
    with urllib.request.urlopen(requete, timeout=30) as r:
        return json.load(r)


def principal():
    recettes = lire_les_recettes()
    if not recettes:
        print('Aucune recette v1 lue — rien à faire.'); return 1
    os.makedirs(SORTIE, exist_ok=True)

    lignes_sql, lignes_md, a_relire = [], [], 0
    for r in recettes:
        s, remarque_s = saison(r)
        c, remarque_c = cuissons(r)
        t = themes(r)
        remarque = ' · '.join(x for x in (remarque_s, remarque_c) if x)
        bloc = {'seasons': s}
        if c:
            bloc['cookingModes'] = c
        if t:
            bloc['themes'] = t
        lignes_sql.append(
            "update recipes set filters = coalesce(filters, '{}'::jsonb) || %s::jsonb\n"
            "  where id = '%s';  -- %s"
            % (sql_texte(json.dumps(bloc, ensure_ascii=False)), r['id'],
               r['title'].replace('\n', ' ')))
        if remarque:
            a_relire += 1
        lignes_md.append('| %s | %s | %s | %s | %s |' % (
            r['title'], ', '.join(s), ', '.join(c), ', '.join(t) or '—',
            ('**à relire** — ' + remarque) if remarque else ''))

    entete = """/*
  Saison, mode de cuisson et objectif des %d recettes v1.

  Généré par docs/recettes/completer-v1.py — ne pas modifier à la main,
  relancer le script.

  Ce que ce script sait et ce qu'il ignore est expliqué en tête du .py. En
  deux mots : la cuisson est lue dans les étapes, la saison est
  l'intersection des saisons de production des produits frais marqueurs, et
  « Muscle » suit le seuil réglementaire de « riche en protéines ». Le
  budget, le batch cooking et « à emporter » ne sont PAS renseignés : ils ne
  se déduisent pas d'une recette, et une clé absente veut dire « on ne sait
  pas », ce que l'application affiche correctement.

  Rejouable : chaque ligne fusionne dans le bloc existant au lieu de le
  remplacer, et repasser le script ne change rien de plus.

  %d recette(s) à relire par Flora : voir a-relire.md.
*/
begin;

""" % (len(recettes), a_relire)

    pied = """

/*
  Contrôle : les recettes v1 qui restent sans saison ou sans cuisson.

  Le script nomme celles qu'il n'a pas su renseigner au lieu de n'en
  donner que le nombre : un « 1 » tout seul ressemble à une panne, alors
  que c'est une recette dont le mode de cuisson n'existe pas dans la liste
  (un gaufrier, par exemple) et qui attend l'avis de Flora. Une clé absente
  vaut « on ne sait pas » : l'application met ces recettes de côté quand on
  filtre sur la cuisson, et le dit à la cliente.
*/
select title as "v1 encore muette",
       case when filters->'seasons'      is null then 'saison'   end as "manque 1",
       case when filters->'cookingModes' is null then 'cuisson'  end as "manque 2"
  from recipes
 where format = 'v1'
   and (filters->'seasons' is null or filters->'cookingModes' is null)
 order by title;

commit;
"""
    chemin_sql = os.path.join(SORTIE, 'completer-v1.sql')
    with open(chemin_sql, 'w', encoding='utf-8') as f:
        f.write(entete + '\n'.join(lignes_sql) + pied)

    chemin_md = os.path.join(SORTIE, 'a-relire.md')
    with open(chemin_md, 'w', encoding='utf-8') as f:
        f.write('# Saison, cuisson et objectif des recettes v1\n\n'
                'Déduit automatiquement par `docs/recettes/completer-v1.py`. '
                'La cuisson vient des étapes, la saison de l\'intersection des produits '
                'frais marqueurs, « Muscle » du seuil réglementaire de « riche en '
                'protéines » (les protéines apportent au moins 20 % des calories).\n\n'
                'Le budget, le batch cooking et « à emporter » ne sont pas renseignés : '
                'ils ne se déduisent pas d\'une recette.\n\n'
                '| Recette | Saison | Cuisson | Objectif | Remarque |\n'
                '|---|---|---|---|---|\n' + '\n'.join(lignes_md) + '\n')

    print('%d recettes traitées.' % len(recettes))
    print('  SQL      : %s' % chemin_sql)
    print('  à relire : %s  (%d signalée(s))' % (chemin_md, a_relire))
    return 0


def sql_texte(s):
    return "'" + s.replace("'", "''") + "'"


if __name__ == '__main__':
    sys.exit(principal())
