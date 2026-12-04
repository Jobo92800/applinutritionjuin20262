# -*- coding: utf-8 -*-
"""
Fabrique « Template recettes MAbeautyplus.xlsx », version 2 (décembre 2026).

Ce qui change par rapport à la version 1 :
- 4 Paliers caloriques au lieu de « Calories : faibles / Version originale /
  Calories : élevées » ;
- les valeurs nutritionnelles ne se saisissent plus à la main : on donne le
  code Ciqual et le poids pesé de chaque ingrédient, le classeur calcule
  kcal, protéines, glucides dont sucres, lipides dont saturés, fibres et sel
  depuis la table Ciqual 2025 embarquée (onglet « Ciqual ») ;
- la cible de chaque Palier vient de l'onglet « Cibles », modifiable, et
  l'écart à la cible se colore tout seul ;
- les nouveaux filtres décidés le 3 décembre 2026 (exclusions, temps,
  budget, saison, mode de cuisson, thèmes, BioPortrait).

Les règles écrites restent dans « Template recette MAbeautyplus.md ».
Si une liste change ici, elle change là-bas aussi.

Régénérer :  python3 generer-classeur.py
(la table Ciqual est lue dans donnees/Ciqual-2025-app-nutrition.csv)
"""
import csv
import os
import sys
import subprocess


def _assurer_openpyxl():
    """Installe openpyxl dans un petit environnement local, une seule fois."""
    try:
        import openpyxl  # noqa: F401
        return
    except ImportError:
        pass
    ici = os.path.dirname(os.path.abspath(__file__))
    venv = os.path.join(ici, '.venv-classeur')
    py = os.path.join(venv, 'Scripts' if os.name == 'nt' else 'bin',
                      'python.exe' if os.name == 'nt' else 'python')
    if not os.path.exists(py):
        print("openpyxl est absent : je prépare un environnement dédié, une seule fois…")
        subprocess.check_call([sys.executable, '-m', 'venv', venv])
        subprocess.check_call([py, '-m', 'pip', 'install', '--quiet', 'openpyxl'])
        print('Prêt.')
    sys.stdout.flush()
    sys.stderr.flush()
    os.execv(py, [py] + sys.argv)


_assurer_openpyxl()

from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.worksheet.datavalidation import DataValidation
from openpyxl.formatting.rule import CellIsRule, FormulaRule
from openpyxl.utils import get_column_letter as L

ICI = os.path.dirname(os.path.abspath(__file__))
CIQUAL_CSV = os.path.join(ICI, 'donnees', 'Ciqual-2025-app-nutrition.csv')

# ---------- la charte MAbeautyplus ----------
ENCRE = '152B2C'
AQUA = '3BBFBF'
ROSE = 'E8318A'
AMBRE = 'B45309'
WASH = 'F4FBFB'
TEXTE = '41595A'
BLANC = 'FFFFFF'
POLICE = 'Poppins'

titre_f = Font(name=POLICE, size=16, bold=True, color=ENCRE)
soustitre_f = Font(name=POLICE, size=10, color=TEXTE)
entete_f = Font(name=POLICE, size=10, bold=True, color=BLANC)
gras_f = Font(name=POLICE, size=10, bold=True, color=ENCRE)
corps_f = Font(name=POLICE, size=10, color=TEXTE)
calc_f = Font(name=POLICE, size=10, italic=True, color='1F7F7F')

entete_fill = PatternFill('solid', fgColor=ENCRE)
calc_entete_fill = PatternFill('solid', fgColor='1F7F7F')
accent_fill = PatternFill('solid', fgColor=AQUA)
wash_fill = PatternFill('solid', fgColor=WASH)
ambre_fill = PatternFill('solid', fgColor='FDF1E3')
vert_fill = PatternFill('solid', fgColor='EAF7F7')

filet = Side(style='thin', color='D3EFEF')
cadre = Border(left=filet, right=filet, top=filet, bottom=filet)

NB_RECETTES = 80          # numéros 1 à 80 préparés dans l'onglet Paliers
LIGNES_REC = NB_RECETTES
LIGNES_ING = 2400         # 80 recettes x 4 Paliers x environ 7 ingrédients
LIGNES_ETP = 600

# ---------- les listes fermées ----------
CATEGORIES = ['Petit-déjeuner', 'Déjeuner', 'Dîner', 'Collation',
              'Entrée', 'Plat principal', 'Dessert', 'Boisson']
REPAS_CALIBRAGE = ['Petit-déjeuner', 'Déjeuner', 'Collation', 'Dîner', 'Entrée ou dessert', 'Sans cible']
PALIERS = ['P1', 'P2', 'P3', 'P4']
OUI_NON = ['Oui', 'Non']
EXCLUSIONS = ['Végétarien', 'Végan', 'Sans gluten', 'Sans lactose', 'Sans œuf',
              'Sans fruits à coque', 'Sans arachide', 'Sans poisson ni fruits de mer',
              'Sans féculent']
DIFFICULTES = ['facile', 'moyen', 'difficile']
BUDGETS = ['économique', 'moyen', 'plaisir']
SAISONS = ["Toute l'année", 'Printemps', 'Été', 'Automne', 'Hiver']
CUISSONS = ['Air fryer', 'Four', 'Robot cuiseur', 'Poêle', 'Casserole', 'Vapeur', 'Sans cuisson']
# Noms provisoires, en attente de validation par Flora (voir « Recettes - ce qui reste a decider.md »).
THEMES = ['Défenses', 'Énergie', 'Transit', 'Muscle', 'Oméga-3', 'Thyroïde', 'Métabolisme énergétique']
TERRAINS = ['Hormonal', 'Inflammatoire', 'Circulatoire', 'Métabolique Lent', 'Digestif']
PROFILS = ['Réconfort', 'Sous Pression', 'Rupture', 'En Veille', 'Résistance']
ACCES = ['essentiel', 'premium']
STATUTS = ['brouillon', 'calculée', 'validée Flora', 'publiée']
ETATS = ['cru', 'cuit']
RAYONS = ['fruits-legumes', 'boucherie-charcuterie', 'poisson', 'produits-laitiers',
          'epicerie-salee', 'epicerie-sucree', 'boisson', 'surgeles',
          'boulangerie-patisserie', 'bio-dietetique', 'condiments-assaisonnements']

# Cibles en kcal par repas (convention MAbeautyplus, répartition 30/35/10/25 %).
# Entrée ou dessert : 8 % de la journée, à la place de la collation (validé par Flora le 4 décembre 2026).
# Modifiables ensuite dans l'onglet « Cibles » du classeur.
CIBLES = {
    'P1': {'Petit-déjeuner': 450, 'Déjeuner': 520, 'Collation': 150, 'Dîner': 380, 'Entrée ou dessert': 120},
    'P2': {'Petit-déjeuner': 540, 'Déjeuner': 630, 'Collation': 180, 'Dîner': 450, 'Entrée ou dessert': 140},
    'P3': {'Petit-déjeuner': 690, 'Déjeuner': 800, 'Collation': 230, 'Dîner': 580, 'Entrée ou dessert': 180},
    'P4': {'Petit-déjeuner': 900, 'Déjeuner': 1050, 'Collation': 300, 'Dîner': 750, 'Entrée ou dessert': 240},
}
TOLERANCE = 0.10

NUTRIMENTS = [('kcal', 'kcal'), ('proteines_g', 'Protéines\n(g)'), ('glucides_g', 'Glucides\n(g)'),
              ('sucres_g', 'dont sucres\n(g)'), ('lipides_g', 'Lipides\n(g)'),
              ('ags_g', 'dont saturés\n(g)'), ('fibres_g', 'Fibres\n(g)'), ('sel_g', 'Sel\n(g)')]

# ---------- lecture de Ciqual ----------
with open(CIQUAL_CSV, encoding='utf-8') as f:
    CIQ = list(csv.DictReader(f))
CIQ_PAR_CODE = {r['code_ciqual']: r for r in CIQ}

wb = Workbook()


# ---------- petits outils ----------
def entete(ws, colonnes, calculees=(), ligne=1):
    for i, (nom, largeur) in enumerate(colonnes, start=1):
        c = ws.cell(row=ligne, column=i, value=nom)
        c.font = entete_f
        c.fill = calc_entete_fill if i in calculees else entete_fill
        c.alignment = Alignment(horizontal='center', vertical='center', wrap_text=True)
        c.border = cadre
        ws.column_dimensions[L(i)].width = largeur
    ws.row_dimensions[ligne].height = 40
    ws.freeze_panes = ws.cell(row=ligne + 1, column=1)


def zebre(ws, nb_col, lignes, depart=2, calculees=()):
    for r in range(depart, depart + lignes):
        for i in range(1, nb_col + 1):
            c = ws.cell(row=r, column=i)
            c.border = cadre
            c.font = calc_f if i in calculees else corps_f
            c.alignment = Alignment(vertical='top', wrap_text=True)
            if (r - depart) % 2 == 1:
                c.fill = wash_fill


def menu(ws, liste, colonne, lignes, depart=2):
    dv = DataValidation(type='list', formula1='"%s"' % ','.join(liste),
                        allow_blank=True, showErrorMessage=True)
    dv.errorTitle = 'Valeur hors liste'
    dv.error = ("Cette liste est fermée : une autre valeur casserait un filtre "
                "ou ferait disparaître la ligne dans l'application. Choisissez dans le menu.")
    ws.add_data_validation(dv)
    dv.add('%s%d:%s%d' % (colonne, depart, colonne, depart + lignes - 1))


def bloc(ws, lignes, col=2):
    r = 2
    for style, texte in lignes:
        c = ws.cell(row=r, column=col, value=texte)
        if style == 'titre':
            c.font = titre_f
            ws.row_dimensions[r].height = 30
        elif style == 'section':
            c.font = Font(name=POLICE, size=12, bold=True, color=BLANC)
            c.fill = accent_fill
            c.alignment = Alignment(vertical='center', indent=1)
            ws.row_dimensions[r].height = 24
        elif style == 'gras':
            c.font = gras_f
            c.alignment = Alignment(wrap_text=True, vertical='top')
        elif style == 'alerte':
            c.font = Font(name=POLICE, size=10, bold=True, color=AMBRE)
            c.fill = ambre_fill
            c.alignment = Alignment(wrap_text=True, vertical='center', indent=1)
            ws.row_dimensions[r].height = 44
        else:
            c.font = corps_f
            c.alignment = Alignment(wrap_text=True, vertical='top')
            if len(texte) > 110:
                ws.row_dimensions[r].height = 15 * (1 + len(texte) // 110)
        r += 1
    return r


# ============================================================
#  1. Mode d'emploi
# ============================================================
ws = wb.active
ws.title = "Mode d'emploi"
ws.sheet_view.showGridLines = False
ws.column_dimensions['A'].width = 3
ws.column_dimensions['B'].width = 110

bloc(ws, [
    ('titre', 'Recettes MAbeautyplus : comment remplir ce classeur (version 2)'),
    ('corps', "Ce classeur arrive tel quel dans l'application de nos clientes. Il remplace la version d'octobre 2026 : "
              "les recettes ont maintenant 4 Paliers, et les valeurs nutritionnelles se calculent seules depuis Ciqual."),
    ('corps', ''),
    ('section', '  En deux minutes'),
    ('corps', ''),
    ('gras', "Une recette = un numéro. Ce numéro relie tous les onglets."),
    ('corps', "Si votre recette porte le n° 7, ses ingrédients, ses étapes et ses textes portent le n° 7 partout."),
    ('corps', ''),
    ('gras', 'Les onglets à remplir, dans cet ordre :'),
    ('corps', "   1.  Recettes : titre, repas de calibrage, catégories, filtres, BioPortrait. Une ligne par recette."),
    ('corps', "   2.  Ingrédients : une ligne par ingrédient ET par Palier (la liste est complète pour chaque Palier)."),
    ('corps', "   3.  Étapes : une ligne par étape, communes aux 4 Paliers."),
    ('corps', "   4.  Textes : point nutrition, points forts, note pro."),
    ('corps', ''),
    ('gras', "Les onglets à lire, jamais à remplir :"),
    ('corps', "   •  Paliers : les valeurs calculées de chaque Palier, l'écart à la cible et le contrôle. Tout est automatique."),
    ('corps', "   •  Cibles : les kcal visées par Palier et par repas. Ne se modifie que sur décision de Flora."),
    ('corps', "   •  Ciqual : la table de composition Ciqual 2025. On y cherche un code avec Cmd+F (Ctrl+F sur PC)."),
    ('corps', "   •  Exemple rempli : une recette traitée de bout en bout. En cas de doute, c'est la référence."),
    ('corps', ''),
    ('section', '  Les 4 Paliers'),
    ('corps', ''),
    ('corps', "Chaque recette existe en 4 Paliers, du plus léger (P1, par exemple une femme sédentaire ménopausée) "
              "au plus élevé (P4, par exemple un homme actif avec un travail physique). Le Palier de la cliente est fixé en centre "
              "à partir de son bilan InBody."),
    ('gras', "Chaque Palier a sa propre liste d'ingrédients complète. Ce n'est pas un coefficient : on garde des quantités entières "
             "et gourmandes, jamais un quart d'œuf."),
    ('corps', "La cible de chaque Palier dépend du « Repas de calibrage » choisi dans l'onglet Recettes. "
              "L'onglet Paliers affiche l'écart : turquoise dans la tolérance de ±10 %, ambre au-delà."),
    ('corps', ''),
    ('section', '  La structure obligatoire de chaque recette (sauf les boissons)'),
    ('corps', ''),
    ('alerte', "   Toujours 4 composantes : une protéine, un féculent à index glycémique bas (céréale complète, légumineuse...),\n"
               "   une bonne graisse (surtout végétale) et des fibres (légumes, fruits). Jamais un repas fait d'un seul nutriment."),
    ('corps', "Le petit-déjeuner est riche en protéines, avec des glucides modérés et de bonnes graisses."),
    ('corps', "Une recette de déjeuner ou de dîner est un repas complet, pas un plat seul."),
    ('corps', ''),
    ('section', '  Comment saisir un ingrédient'),
    ('corps', ''),
    ('corps', "•  Code Ciqual : le code de l'aliment DANS L'ÉTAT OÙ VOUS LE PESEZ. Riz pesé cru = code du riz cru. "
              "Riz pesé cuit = code du riz cuit. La colonne « Aliment Ciqual » affiche le nom correspondant : vérifiez-le."),
    ('corps', "•  Grammes : le poids réellement pesé, toujours en grammes, même pour les huiles et les œufs."),
    ('corps', "•  Équivalent ménager : entre parenthèses dans l'app. Ex. « 1 cuillère à soupe rase », « 2 œufs ». "
              "Pour les huiles, précisez toujours rase ou pleine."),
    ('corps', "•  Nom affiché : au singulier, majuscule initiale, toujours la même orthographe d'une recette à l'autre "
              "(la liste de courses additionne sur ce nom)."),
    ('gras', "On ne calcule jamais une perte à la cuisson en comparant deux lignes Ciqual. Si une conversion cru vers cuit "
             "est nécessaire, on le signale à Flora."),
    ('corps', "Colonne « Manquants » : nombre de valeurs que Ciqual ne renseigne pas pour cet aliment. Elles comptent pour zéro "
              "dans le total : si ce nombre n'est pas 0, signalez-le dans la note de la recette."),
    ('corps', ''),
    ('section', '  Les liens partenaires (affiliation)'),
    ('corps', ''),
    ('corps', "Un produit partenaire s'écrit entre parenthèses après l'ingrédient ou le matériel, et devient un mot cliquable "
              "vers le lien d'affiliation. Ex. : « Curcuma en poudre (Curcuma Amoseeds) », « Mettez dans votre air fryer "
              "(Air fryer [marque]) »."),
    ('corps', "•  Onglet Ingrédients : colonnes « Produit partenaire » (le texte cliquable) et « Lien partenaire »."),
    ('corps', "•  Onglet Étapes : mêmes colonnes, pour le matériel (air fryer, robot cuiseur, boîte repas...)."),
    ('corps', "•  Aujourd'hui seule la marque Amoseeds est en place : lien à écrire [LIEN AMOSEEDS À INSÉRER], code promo -10 %. "
              "Les autres marques s'ajouteront quand les partenariats seront validés."),
    ('gras', "Toute recette avec un lien partenaire affiche « Collaboration commerciale » et le nom de la marque. Obligatoire."),
    ('corps', "Le produit cité ne change pas le calcul : la valeur nutritionnelle vient toujours de Ciqual, jamais de la fiche de la marque."),
    ('corps', ''),
    ('section', '  Les filtres'),
    ('corps', ''),
    ('corps', "On ne coche « Oui » que si c'est vrai pour LES 4 PALIERS."),
    ('corps', "•  Sans gluten : aucun ingrédient contenant du gluten (pas de sauce soja classique : écrire « Tamari »)."),
    ('corps', "•  Sans lactose : aucun ingrédient contenant du lactose. Les fromages très affinés (parmesan, comté vieux) sont admis."),
    ('corps', "•  Végan : aucun produit animal, miel compris (c'est le libellé de l'application pour « végétalien »)."),
    ('corps', "•  Sans arachide est distinct de sans fruits à coque."),
    ('corps', "•  Temps : se calcule seul. Express = 15 minutes maximum en tout ; 30 min = 30 minutes maximum."),
    ('corps', "•  Thèmes : une recette n'entre dans un thème que si elle atteint le seuil légal d'un nutriment qui porte une "
              "allégation autorisée sur ce sujet. Liste provisoire, en attente de validation."),
    ('corps', "•  Terrains et profils BioPortrait : invisibles pour la cliente, ils servent à mettre en avant les recettes "
              "qui lui correspondent. Toutes les recettes restent accessibles."),
    ('corps', ''),
    ('section', '  Le ton MAbeautyplus'),
    ('corps', ''),
    ('corps', "Instructions au vouvoiement, une étape par ligne, phrases très courtes, verbe d'action en tête."),
    ('corps', "On décrit un geste et un repère, jamais un résultat promis. Interdits : « minceur », « brûle-graisses », « détox », "
              "« draine », « booste », toute promesse de soigner. On dit « rééducation alimentaire »."),
    ('corps', "Pas de tiret cadratin. MAbeautyplus s'écrit en un mot, MA en capitales."),
    ('corps', "Tout produit cité avec un lien d'affiliation porte la mention « Collaboration commerciale » et le nom de la marque."),
    ('corps', ''),
    ('section', '  Ce dont nous manquons le plus'),
    ('corps', ''),
    ('gras', "Les entrées et les desserts, avant de nouveaux plats."),
    ('corps', ''),
    ('corps', "Photos : ne vous en occupez pas, elles sont déposées depuis l'administration."),
])

# ============================================================
#  2. Recettes
# ============================================================
ws = wb.create_sheet('Recettes')
cols = [('N°', 6), ('Titre', 34), ('Description', 36), ('Difficulté', 11),
        ('Préparation\n(min)', 11), ('Cuisson\n(min)', 10), ('Total\n(calculé)', 10), ('Temps\n(calculé)', 12),
        ('Portions', 9), ('Repas de\ncalibrage', 15),
        ('Catégorie 1', 15), ('Catégorie 2', 15), ('Catégorie 3', 15)]
cols += [(e, 11) for e in EXCLUSIONS]
cols += [('Budget', 12), ('Batch\ncooking', 9), ('À\nemporter', 9), ('Saison 1', 13), ('Saison 2', 13),
         ('Cuisson 1', 14), ('Cuisson 2', 14), ('Thème 1', 15), ('Thème 2', 15),
         ('Terrain 1', 15), ('Terrain 2', 15), ('Profil 1', 14), ('Profil 2', 14),
         ('Accès', 11), ('Statut', 13)]
CALC_REC = (7, 8)
entete(ws, cols, calculees=CALC_REC)
zebre(ws, len(cols), LIGNES_REC, calculees=CALC_REC)
idx = {nom: i + 1 for i, (nom, _) in enumerate(cols)}
menu(ws, DIFFICULTES, L(idx['Difficulté']), LIGNES_REC)
menu(ws, REPAS_CALIBRAGE, L(idx['Repas de\ncalibrage']), LIGNES_REC)
for k in ('Catégorie 1', 'Catégorie 2', 'Catégorie 3'):
    menu(ws, CATEGORIES, L(idx[k]), LIGNES_REC)
for e in EXCLUSIONS + ['Batch\ncooking', 'À\nemporter']:
    menu(ws, OUI_NON, L(idx[e]), LIGNES_REC)
menu(ws, BUDGETS, L(idx['Budget']), LIGNES_REC)
for k in ('Saison 1', 'Saison 2'):
    menu(ws, SAISONS, L(idx[k]), LIGNES_REC)
for k in ('Cuisson 1', 'Cuisson 2'):
    menu(ws, CUISSONS, L(idx[k]), LIGNES_REC)
for k in ('Thème 1', 'Thème 2'):
    menu(ws, THEMES, L(idx[k]), LIGNES_REC)
for k in ('Terrain 1', 'Terrain 2'):
    menu(ws, TERRAINS, L(idx[k]), LIGNES_REC)
for k in ('Profil 1', 'Profil 2'):
    menu(ws, PROFILS, L(idx[k]), LIGNES_REC)
menu(ws, ACCES, L(idx['Accès']), LIGNES_REC)
menu(ws, STATUTS, L(idx['Statut']), LIGNES_REC)
for r in range(2, 2 + LIGNES_REC):
    ws['G%d' % r] = '=IF(COUNT(E{r}:F{r})=0,"",SUM(E{r}:F{r}))'.format(r=r)
    ws['H%d' % r] = ('=IF(G{r}="","",IF(G{r}<=15,"Express",IF(G{r}<=30,"30 min","Plus de 30 min")))'
                     .format(r=r))
    ws.cell(row=r, column=1).font = gras_f
    ws.cell(row=r, column=1).alignment = Alignment(horizontal='center', vertical='top')

# ============================================================
#  3. Ingrédients
# ============================================================
ws = wb.create_sheet('Ingrédients')
cols = [('N°\nrecette', 9), ('Palier', 8), ('Nom affiché', 28), ('Code\nCiqual', 9),
        ('Aliment Ciqual\n(calculé, à vérifier)', 40), ('État\npesé', 8), ('Grammes', 10),
        ('Équivalent ménager', 26), ('Rayon', 26)]
cols += [(lib + '\n(calculé)', 11) for k, lib in NUTRIMENTS]
cols += [('Manquants\nCiqual', 10), ('Produit partenaire\n(texte cliquable)', 28), ('Lien partenaire', 30)]
CALC_ING = tuple([5] + list(range(10, 10 + len(NUTRIMENTS) + 1)))
entete(ws, cols, calculees=CALC_ING)
zebre(ws, len(cols), LIGNES_ING, calculees=CALC_ING)
menu(ws, PALIERS, 'B', LIGNES_ING)
menu(ws, ETATS, 'F', LIGNES_ING)
menu(ws, RAYONS, 'I', LIGNES_ING)
NB_CIQ = len(CIQ)
FIN = NB_CIQ + 1
for r in range(2, 2 + LIGNES_ING):
    m = 'MATCH($D{r},Ciqual!$A$2:$A${f},0)'.format(r=r, f=FIN)
    ws['E%d' % r] = '=IF($D{r}="","",IFERROR(INDEX(Ciqual!$B$2:$B${f},{m}),"CODE INCONNU"))'.format(r=r, f=FIN, m=m)
    for j, (k, _) in enumerate(NUTRIMENTS):
        col_ciq = L(3 + j)  # Ciqual : A code, B aliment, C kcal ... J sel
        ws['%s%d' % (L(10 + j), r)] = (
            '=IF(OR($D{r}="",$G{r}=""),"",IFERROR(INDEX(Ciqual!${c}$2:${c}${f},{m})*$G{r}/100,""))'
            .format(r=r, c=col_ciq, f=FIN, m=m))
        ws['%s%d' % (L(10 + j), r)].number_format = '0.0'
    ws['%s%d' % (L(10 + len(NUTRIMENTS)), r)] = (
        '=IF($D{r}="","",IFERROR(INDEX(Ciqual!$K$2:$K${f},{m}),""))'.format(r=r, f=FIN, m=m))
    ws.cell(row=r, column=1).font = gras_f
    ws.cell(row=r, column=1).alignment = Alignment(horizontal='center', vertical='top')
col_manq = L(10 + len(NUTRIMENTS))
ws.conditional_formatting.add('%s2:%s%d' % (col_manq, col_manq, LIGNES_ING + 1), CellIsRule(
    operator='greaterThan', formula=['0'], fill=ambre_fill, font=Font(bold=True, color=AMBRE)))
ws.conditional_formatting.add('E2:E%d' % (LIGNES_ING + 1), CellIsRule(
    operator='equal', formula=['"CODE INCONNU"'], fill=ambre_fill, font=Font(bold=True, color=AMBRE)))

# ============================================================
#  4. Étapes
# ============================================================
ws = wb.create_sheet('Étapes')
entete(ws, [('N°\nrecette', 9), ('Ordre', 8), ('Étape (vouvoiement, une action, phrase très courte)', 80),
            ('Produit partenaire\n(matériel, texte cliquable)', 28), ('Lien partenaire', 30)])
zebre(ws, 5, LIGNES_ETP)
for r in range(2, 2 + LIGNES_ETP):
    for c in (1, 2):
        ws.cell(row=r, column=c).alignment = Alignment(horizontal='center', vertical='top')
    ws.cell(row=r, column=1).font = gras_f

# ============================================================
#  5. Textes
# ============================================================
ws = wb.create_sheet('Textes')
entete(ws, [('N°\nrecette', 9), ('Point nutrition\n(ce qu\'apporte la recette, sans promesse)', 44),
            ('Points forts micronutritionnels\n(« source de » / « riche en » seulement si le seuil est atteint)', 44),
            ('Note pro\n(intérêt, astuce, variante, goût)', 40),
            ('Note sur les produits partenaires\n(facultatif)', 32),
            ('Mention affichée', 28)])
zebre(ws, 6, LIGNES_REC)
for r in range(2, 2 + LIGNES_REC):
    ws.cell(row=r, column=1).font = gras_f
    ws.cell(row=r, column=1).alignment = Alignment(horizontal='center', vertical='top')
r = LIGNES_REC + 3
c = ws.cell(row=r, column=2, value=("Dès qu'une recette contient un lien partenaire (onglets Ingrédients ou Étapes), "
                                    "elle affiche « Collaboration commerciale » avec le nom de la marque. Ne jamais l'omettre."))
c.font = Font(name=POLICE, size=10, bold=True, color=AMBRE)
c.fill = ambre_fill
ws.merge_cells(start_row=r, start_column=2, end_row=r, end_column=5)

# ============================================================
#  6. Cibles
# ============================================================
ws = wb.create_sheet('Cibles')
ws.sheet_view.showGridLines = False
ws['A1'] = 'Cibles en kcal par Palier et par repas'
ws['A1'].font = titre_f
ws['A2'] = ("Convention MAbeautyplus (répartition 30 / 35 / 10 / 25 %), pas une norme officielle. "
            "Ne se modifie que sur décision de Flora : l'onglet Paliers suit automatiquement.")
ws['A2'].font = soustitre_f
REPAS4 = ['Petit-déjeuner', 'Déjeuner', 'Collation', 'Dîner', 'Entrée ou dessert']
ws.cell(row=4, column=1, value='Palier')
for j, rp in enumerate(REPAS4):
    ws.cell(row=4, column=2 + j, value=rp)
ws.cell(row=4, column=7, value='Journée')
for c in range(1, 8):
    cc = ws.cell(row=4, column=c)
    cc.font = entete_f
    cc.fill = entete_fill
    cc.alignment = Alignment(horizontal='center')
    cc.border = cadre
    ws.column_dimensions[L(c)].width = 16
for i, p in enumerate(PALIERS):
    r = 5 + i
    ws.cell(row=r, column=1, value=p).font = gras_f
    for j, rp in enumerate(REPAS4):
        ws.cell(row=r, column=2 + j, value=CIBLES[p][rp]).font = corps_f
    ws.cell(row=r, column=7, value='=SUM(B{r}:E{r})'.format(r=r)).font = calc_f
    for c in range(1, 8):
        ws.cell(row=r, column=c).border = cadre
        ws.cell(row=r, column=c).alignment = Alignment(horizontal='center')
ws['A10'] = 'Tolérance par recette (±)'
ws['A10'].font = gras_f
ws['B10'] = TOLERANCE
ws['B10'].number_format = '0%'
ws['A11'] = ("Entrée ou dessert : 8 % de la journée, à la place de la collation (non compté dans « Journée »). « Sans cible » : boissons. "
             "Sans collation dans la journée : 35 / 40 / 25 %, l'app propose un petit complément.")
ws['A11'].font = soustitre_f

# ============================================================
#  7. Paliers (calculé)
# ============================================================
ws = wb.create_sheet('Paliers')
cols = [('N°\nrecette', 9), ('Palier', 8), ('Titre', 30), ('Repas de\ncalibrage', 14), ('Cible\nkcal', 9)]
cols += [(lib, 10) for _, lib in NUTRIMENTS]
cols += [('Écart à la\ncible', 10), ('Contrôle\nP×4+G×4+L×9+F×2', 14), ('Écart\ncontrôle', 10),
         ('Manquants\nCiqual', 10), ('Protéines\n% énergie', 10)]
entete(ws, cols, calculees=tuple(range(3, len(cols) + 1)))
LIGNES_PAL = NB_RECETTES * 4
zebre(ws, len(cols), LIGNES_PAL, calculees=tuple(range(3, len(cols) + 1)))
LI = LIGNES_ING + 1
for k in range(LIGNES_PAL):
    r = 2 + k
    ws['A%d' % r] = k // 4 + 1
    ws['B%d' % r] = PALIERS[k % 4]
    existe = 'COUNTIFS(\'Ingrédients\'!$A$2:$A${li},$A{r},\'Ingrédients\'!$B$2:$B${li},$B{r})>0'.format(li=LI, r=r)
    ws['C%d' % r] = '=IFERROR(INDEX(Recettes!$B$2:$B${n},MATCH($A{r},Recettes!$A$2:$A${n},0))&"","")'.format(
        r=r, n=LIGNES_REC + 1)
    ws['D%d' % r] = '=IFERROR(INDEX(Recettes!$J$2:$J${n},MATCH($A{r},Recettes!$A$2:$A${n},0))&"","")'.format(
        r=r, n=LIGNES_REC + 1)
    ws['E%d' % r] = ('=IFERROR(INDEX(Cibles!$B$5:$F$8,MATCH($B{r},Cibles!$A$5:$A$8,0),'
                     'MATCH($D{r},Cibles!$B$4:$F$4,0)),"")').format(r=r)
    for j in range(len(NUTRIMENTS)):
        col_ing = L(10 + j)
        ws['%s%d' % (L(6 + j), r)] = (
            '=IF({e},SUMIFS(\'Ingrédients\'!${c}$2:${c}${li},\'Ingrédients\'!$A$2:$A${li},$A{r},'
            '\'Ingrédients\'!$B$2:$B${li},$B{r}),"")').format(e=existe, c=col_ing, li=LI, r=r)
        ws['%s%d' % (L(6 + j), r)].number_format = '0' if j == 0 else '0.0'
    # F kcal, G prot, H gluc, I sucres, J lip, K saturés, L fibres, M sel
    # N écart cible, O contrôle, P écart contrôle, Q manquants, R protéines % énergie
    ws['M%d' % r].number_format = '0.00'
    ws['N%d' % r] = '=IF(OR(F{r}="",E{r}=""),"",(F{r}-E{r})/E{r})'.format(r=r)
    ws['N%d' % r].number_format = '+0.0%;-0.0%'
    ws['O%d' % r] = '=IF(F{r}="","",G{r}*4+H{r}*4+J{r}*9+L{r}*2)'.format(r=r)
    ws['O%d' % r].number_format = '0'
    ws['P%d' % r] = '=IF(OR(F{r}="",F{r}=0),"",ABS(O{r}-F{r})/F{r})'.format(r=r)
    ws['P%d' % r].number_format = '0.0%'
    ws['Q%d' % r] = ('=IF({e},SUMIFS(\'Ingrédients\'!${c}$2:${c}${li},\'Ingrédients\'!$A$2:$A${li},$A{r},'
                     '\'Ingrédients\'!$B$2:$B${li},$B{r}),"")').format(e=existe, c=col_manq, li=LI, r=r)
    ws['R%d' % r] = '=IF(OR(F{r}="",F{r}=0),"",G{r}*4/F{r})'.format(r=r)
    ws['R%d' % r].number_format = '0%'
    ws.cell(row=r, column=1).font = gras_f
    ws.cell(row=r, column=1).alignment = Alignment(horizontal='center', vertical='top')
fin = LIGNES_PAL + 1
ws.conditional_formatting.add('N2:N%d' % fin, FormulaRule(
    formula=['AND(N2<>"",ABS(N2)>Cibles!$B$10)'], fill=ambre_fill, font=Font(bold=True, color=AMBRE)))
ws.conditional_formatting.add('N2:N%d' % fin, FormulaRule(
    formula=['AND(N2<>"",ABS(N2)<=Cibles!$B$10)'], fill=vert_fill, font=Font(color='1F7F7F')))
ws.conditional_formatting.add('P2:P%d' % fin, CellIsRule(
    operator='greaterThan', formula=['0.05'], fill=ambre_fill, font=Font(bold=True, color=AMBRE)))
ws.conditional_formatting.add('Q2:Q%d' % fin, CellIsRule(
    operator='greaterThan', formula=['0'], fill=ambre_fill, font=Font(bold=True, color=AMBRE)))

# ============================================================
#  8. Exemple rempli (calculé ici, en Python, sur Ciqual)
# ============================================================
EXEMPLE_TITRE = 'Omelette aux Épinards, Parmesan et Pain Complet'
EXEMPLE_ING = [  # (nom affiché, code, état, rayon, {palier: (grammes, équivalent ménager)})
    ('Oeuf', '22000', 'cru', 'epicerie-salee',
     {'P1': (100, '2 œufs'), 'P2': (100, '2 œufs'), 'P3': (150, '3 œufs'), 'P4': (200, '4 œufs')}),
    ('Epinards (surgelés)', '20083', 'cru', 'surgeles',
     {'P1': (100, ''), 'P2': (100, ''), 'P3': (120, ''), 'P4': (150, '')}),
    ('Parmesan', '12120', 'cru', 'produits-laitiers',
     {'P1': (10, ''), 'P2': (15, ''), 'P3': (20, ''), 'P4': (20, '')}),
    ("Huile d'olive", '17270', 'cru', 'condiments-assaisonnements',
     {'P1': (5, ''), 'P2': (10, ''), 'P3': (10, ''), 'P4': (10, '')}),
    ('Pain complet', '7110', 'cru', 'boulangerie-patisserie',
     {'P1': (50, ''), 'P2': (60, ''), 'P3': (90, ''), 'P4': (120, '')}),
    ('Kiwi', '13021', 'cru', 'fruits-legumes',
     {'P1': (100, '1 kiwi'), 'P2': (100, '1 kiwi'), 'P3': (100, '1 kiwi'), 'P4': (200, '2 kiwis')}),
]
EXEMPLE_ETAPES = [
    "Décongelez les épinards et pressez-les.",
    "Battez les œufs avec le parmesan râpé.",
    "Chauffez l'huile dans une poêle à feu moyen.",
    "Faites revenir les épinards 2 minutes.",
    "Versez les œufs et laissez prendre 3 à 4 minutes.",
    "Pliez l'omelette en deux.",
    "Servez avec le pain grillé et le kiwi.",
]


def total_palier(p):
    t = {k: 0.0 for k, _ in NUTRIMENTS}
    manquants = 0
    for _, code, _, _, q in EXEMPLE_ING:
        rangee = CIQ_PAR_CODE[code]
        for k, _ in NUTRIMENTS:
            if rangee[k] == '':
                manquants += 1
            else:
                t[k] += float(rangee[k]) * q[p][0] / 100
    return t, manquants


ws = wb.create_sheet('Exemple rempli')
ws.sheet_view.showGridLines = False
for col, l in zip('ABCDEFGHIJKLMN', [9, 8, 26, 9, 40, 8, 10, 16, 24, 10, 10, 10, 10, 10]):
    ws.column_dimensions[col].width = l
ws['A1'] = 'Exemple rempli : « %s »' % EXEMPLE_TITRE
ws['A1'].font = titre_f
ws['A2'] = ("Petit-déjeuner, calibré sur les cibles « Petit-déjeuner ». Valeurs calculées sur Ciqual 2025 par le script. "
            "Grammages proposés pour l'exemple : à valider par Flora. Équivalents ménagers à compléter avec le GEM-RCN.")
ws['A2'].font = soustitre_f


def ligne(r, valeurs, entete_=False, teinte=False):
    for i, v in enumerate(valeurs, start=1):
        c = ws.cell(row=r, column=i, value=v)
        c.border = cadre
        c.alignment = Alignment(vertical='top', wrap_text=True)
        if entete_:
            c.font = entete_f
            c.fill = entete_fill
        else:
            c.font = corps_f
            if teinte:
                c.fill = wash_fill
    return r + 1


r = 4
ws.cell(row=r, column=1, value='Onglet « Ingrédients »').font = gras_f
r += 1
r = ligne(r, ['N°', 'Palier', 'Nom affiché', 'Code', 'Aliment Ciqual', 'État', 'Grammes', 'Équivalent', 'Rayon'],
          entete_=True)
i = 0
for p in PALIERS:
    for nom, code, etat, rayon, q in EXEMPLE_ING:
        r = ligne(r, [0, p, nom, int(code), CIQ_PAR_CODE[code]['aliment'], etat, q[p][0], q[p][1], rayon],
                  teinte=(i % 2 == 1))
        i += 1
r += 1
ws.cell(row=r, column=1, value='Onglet « Paliers » (ce que le classeur calcule)').font = gras_f
r += 1
r = ligne(r, ['Palier', 'Cible', 'kcal', 'Prot.', 'Gluc.', 'Sucres', 'Lip.', 'Saturés', 'Fibres', 'Sel',
              'Écart cible', 'Contrôle', 'Manquants'], entete_=True)
for i, p in enumerate(PALIERS):
    t, m = total_palier(p)
    cible = CIBLES[p]['Petit-déjeuner']
    ctrl = t['proteines_g'] * 4 + t['glucides_g'] * 4 + t['lipides_g'] * 9 + t['fibres_g'] * 2
    r = ligne(r, [p, cible, round(t['kcal']), round(t['proteines_g'], 1), round(t['glucides_g'], 1),
                  round(t['sucres_g'], 1), round(t['lipides_g'], 1), round(t['ags_g'], 1),
                  round(t['fibres_g'], 1), round(t['sel_g'], 2),
                  '%+.1f %%' % ((t['kcal'] - cible) / cible * 100), round(ctrl), m], teinte=(i % 2 == 1))
r += 1
ws.cell(row=r, column=1, value='Onglet « Étapes »').font = gras_f
r += 1
r = ligne(r, ['N°', 'Ordre', 'Étape'], entete_=True)
for i, e in enumerate(EXEMPLE_ETAPES):
    r = ligne(r, [0, i + 1, e], teinte=(i % 2 == 1))
r += 1
ws.cell(row=r, column=1, value=("Onglet « Recettes » : Repas de calibrage = Petit-déjeuner · Catégories = Petit-déjeuner, Déjeuner, "
                                "Dîner · Végétarien Oui · Sans gluten Non (pain) · Sans lactose Oui (parmesan affiné) · "
                                "Sans œuf Non · Cuisson 1 = Poêle · Temps : 5 + 10 min = Express")).font = corps_f

# ============================================================
#  9. Listes
# ============================================================
ws = wb.create_sheet('Listes')
ws.sheet_view.showGridLines = False
ws['A1'] = 'Les listes fermées, pour mémoire'
ws['A1'].font = titre_f
listes = [('Catégories', CATEGORIES), ('Repas de calibrage', REPAS_CALIBRAGE), ('Exclusions', EXCLUSIONS),
          ('Budget', BUDGETS), ('Saisons', SAISONS), ('Cuisson', CUISSONS), ('Thèmes (provisoire)', THEMES),
          ('Terrains', TERRAINS), ('Profils', PROFILS), ('Rayons', RAYONS), ('Statuts', STATUTS)]
for i, (nom, valeurs) in enumerate(listes):
    col = i + 1
    c = ws.cell(row=3, column=col, value=nom)
    c.font = entete_f
    c.fill = entete_fill
    c.border = cadre
    c.alignment = Alignment(horizontal='center', wrap_text=True)
    ws.column_dimensions[L(col)].width = 22
    for j, v in enumerate(valeurs):
        cc = ws.cell(row=4 + j, column=col, value=v)
        cc.font = corps_f
        cc.border = cadre
ws.row_dimensions[3].height = 30

# ============================================================
#  10. Ciqual
# ============================================================
ws = wb.create_sheet('Ciqual')
entete(ws, [('Code', 9), ('Aliment', 60)] + [(lib.replace('\n', ' '), 11) for _, lib in NUTRIMENTS]
       + [('Valeurs non\nrenseignées', 11)])
for i, rangee in enumerate(CIQ, start=2):
    ws.cell(row=i, column=1, value=int(rangee['code_ciqual']))
    ws.cell(row=i, column=2, value=rangee['aliment'])
    manq = 0
    for j, (k, _) in enumerate(NUTRIMENTS):
        v = rangee[k]
        if v == '':
            manq += 1
        else:
            ws.cell(row=i, column=3 + j, value=float(v))
    ws.cell(row=i, column=3 + len(NUTRIMENTS), value=manq)
ws.cell(row=len(CIQ) + 3, column=2,
        value=("Source : table Ciqual 2025 (Anses), fichier Ciqual-2025-app-nutrition.csv du projet. "
               "Case vide = valeur non renseignée par Ciqual. « Traces » et « inférieur à » ont été convertis en 0."))

sortie = os.path.join(ICI, 'Template recettes MAbeautyplus.xlsx')
wb.save(sortie)
print('écrit :', sortie)
