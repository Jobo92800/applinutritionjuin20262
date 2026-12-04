# -*- coding: utf-8 -*-
"""
Fabrique « Template recettes MAbeautyplus.xlsx », le classeur que la
nutritionniste remplit.

Pourquoi un classeur et non le template Markdown : celui-ci demande du JSON.
C'est le bon format pour alimenter l'application, et le mauvais pour une
diététicienne. Ici elle écrit dans des cases, les listes fermées sont des
menus déroulants — donc impossibles à écrire de travers — et le contrôle des
macros se calcule tout seul, en rouge quand il ne tombe pas juste.

Les règles, le vocabulaire et les listes viennent toutes de
« Template recette MAbeautyplus.md », qui reste la référence.

Régénérer :  python3 docs/recettes/generer-classeur.py
"""
import os
import sys
import subprocess


def _assurer_openpyxl():
    """
    Le script a besoin d'openpyxl, que le Python du système refuse d'installer
    (Homebrew protège ses paquets, PEP 668). Plutôt que d'exiger qu'on le sache,
    on se fabrique un petit environnement à côté du script, une seule fois, et
    on s'y relance. La commande reste donc :

        python3 docs/recettes/generer-classeur.py
    """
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

    # os.execv remplace le processus sans vider les tampons : sans ce flush,
    # les messages ci-dessus se perdent dès que la sortie est redirigée.
    sys.stdout.flush()
    sys.stderr.flush()
    os.execv(py, [py] + sys.argv)


_assurer_openpyxl()

from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.worksheet.datavalidation import DataValidation
from openpyxl.formatting.rule import CellIsRule
from openpyxl.utils import get_column_letter

# ---------- la charte ----------
ENCRE   = '0F4344'   # aqua-encre
AQUA    = '3BBFBF'
ROSE    = 'E8318A'
WASH    = 'F4FBFB'
RAIL    = 'E4F2F2'
TEXTE   = '41595A'
BLANC   = 'FFFFFF'

LIGNES = 80          # de quoi tenir un bon moment

titre_f  = Font(name='Calibri', size=18, bold=True, color=ENCRE)
soustitre_f = Font(name='Calibri', size=11, color=TEXTE)
entete_f = Font(name='Calibri', size=11, bold=True, color=BLANC)
gras_f   = Font(name='Calibri', size=11, bold=True, color=ENCRE)
corps_f  = Font(name='Calibri', size=11, color=TEXTE)
petit_f  = Font(name='Calibri', size=10, color=TEXTE)

entete_fill = PatternFill('solid', fgColor=ENCRE)
accent_fill = PatternFill('solid', fgColor=AQUA)
wash_fill   = PatternFill('solid', fgColor=WASH)
rail_fill   = PatternFill('solid', fgColor=RAIL)

filet = Side(style='thin', color='D3EFEF')
cadre = Border(left=filet, right=filet, top=filet, bottom=filet)

# ---------- les listes fermées ----------
CATEGORIES = ['Petit-déjeuner', 'Déjeuner', 'Dîner', 'Collation',
              'Entrée', 'Plat principal', 'Dessert', 'Boisson']
PREFERENCES = ['Végétarien', 'Végan', 'Sans gluten', 'Sans lactose',
               'Sans féculent', 'Super-aliments', 'Robot de cuisine', 'Air Fryer']
DIFFICULTES = ['facile', 'moyen', 'difficile']
UNITES = ['g', 'ml', 'pièce', 'gousse', 'feuille', 'brin']
RAYONS = ['fruits-legumes', 'boucherie-charcuterie', 'poisson', 'produits-laitiers',
          'epicerie-salee', 'epicerie-sucree', 'boisson', 'surgeles',
          'boulangerie-patisserie', 'bio-dietetique', 'condiments-assaisonnements',
          'complements-alimentaires']
VERSIONS = ['Base', 'Calories : faibles', 'Calories : élevées']

wb = Workbook()

def entete(ws, colonnes, ligne=1):
    """Pose la ligne d'en-tête et fige le volet dessous."""
    for i, (nom, largeur) in enumerate(colonnes, start=1):
        c = ws.cell(row=ligne, column=i, value=nom)
        c.font = entete_f
        c.fill = entete_fill
        c.alignment = Alignment(horizontal='center', vertical='center', wrap_text=True)
        c.border = cadre
        ws.column_dimensions[get_column_letter(i)].width = largeur
    ws.row_dimensions[ligne].height = 34
    ws.freeze_panes = ws.cell(row=ligne + 1, column=1)

def zebre(ws, colonnes, lignes=LIGNES, depart=2):
    """Lignes vides, encadrées, une sur deux teintée — on voit où écrire."""
    for r in range(depart, depart + lignes):
        for i in range(1, colonnes + 1):
            c = ws.cell(row=r, column=i)
            c.border = cadre
            c.font = corps_f
            c.alignment = Alignment(vertical='top', wrap_text=True)
            if (r - depart) % 2 == 1:
                c.fill = wash_fill

def menu(ws, liste, colonne, lignes=LIGNES, depart=2):
    """Un menu déroulant : la valeur hors liste devient impossible à saisir."""
    dv = DataValidation(type='list', formula1='"%s"' % ','.join(liste),
                        allow_blank=True, showErrorMessage=True)
    dv.errorTitle = 'Valeur hors liste'
    dv.error = ("Cette liste est fermée : une autre valeur casserait un filtre "
                "ou ferait disparaître la ligne dans l'application. "
                "Choisissez dans le menu.")
    ws.add_data_validation(dv)
    dv.add('%s%d:%s%d' % (colonne, depart, colonne, depart + lignes - 1))


# ============================================================
#  1. Mode d'emploi
# ============================================================
ws = wb.active
ws.title = "Mode d'emploi"
ws.sheet_view.showGridLines = False
ws.column_dimensions['A'].width = 3
ws.column_dimensions['B'].width = 104

def bloc(ws, lignes):
    r = 2
    for style, texte in lignes:
        c = ws.cell(row=r, column=2, value=texte)
        if style == 'titre':
            c.font = titre_f; ws.row_dimensions[r].height = 30
        elif style == 'section':
            c.font = Font(name='Calibri', size=13, bold=True, color=BLANC)
            c.fill = accent_fill
            c.alignment = Alignment(vertical='center', indent=1)
            ws.row_dimensions[r].height = 26
        elif style == 'gras':
            c.font = gras_f
        elif style == 'alerte':
            c.font = Font(name='Calibri', size=11, bold=True, color='A4105C')
            c.fill = PatternFill('solid', fgColor='FBE8F1')
            c.alignment = Alignment(wrap_text=True, vertical='center', indent=1)
            ws.row_dimensions[r].height = 46
        else:
            c.font = corps_f
            c.alignment = Alignment(wrap_text=True, vertical='top')
            if len(texte) > 95:
                ws.row_dimensions[r].height = 30
        r += 1
    return r

bloc(ws, [
 ('titre', 'Recettes MAbeautyplus — comment remplir ce classeur'),
 ('corps', "Merci de prendre ces recettes en main. Ce classeur n'est pas un formulaire administratif : "
           "c'est ce qui arrive tel quel dans l'application de nos clientes, sur leur téléphone."),
 ('corps', ''),

 ('section', '  En deux minutes'),
 ('corps', ''),
 ('gras',  "Une recette = une ligne dans l'onglet « Recettes », avec un numéro."),
 ('corps', "Ce numéro est le fil qui relie tout. Si votre recette porte le n° 7, ses ingrédients, ses étapes "
           "et ses versions portent le n° 7 dans les autres onglets. C'est la seule chose à ne jamais perdre de vue."),
 ('corps', ''),
 ('gras',  "Quatre onglets à remplir, dans cet ordre :"),
 ('corps', "   1.  Recettes — le titre, le classement, les macros. Une ligne par recette."),
 ('corps', "   2.  Ingrédients — une ligne par ingrédient."),
 ('corps', "   3.  Étapes — une ligne par étape."),
 ('corps', "   4.  Versions — la version allégée et la version copieuse."),
 ('corps', ''),
 ('corps', "L'onglet « Exemple rempli » montre une vraie recette de production traitée de bout en bout. "
           "En cas de doute, c'est la référence. L'onglet « Listes » n'est là que pour mémoire."),
 ('corps', ''),

 ('section', '  La règle qui compte plus que toutes les autres'),
 ('corps', ''),
 ('alerte', "   Les valeurs nutritionnelles sont TOUJOURS pour UNE portion — jamais pour le plat entier.\n"
            "   L'application additionne les calories des repas de la journée sans jamais diviser."),
 ('corps', ''),
 ('corps', "Concrètement :"),
 ('corps', "•  Recette pour une personne (le cas courant) : Portions = 1, ingrédients et macros pour une."),
 ('corps', "•  Préparation en fournée (granola, barres, soupe en bocal) : Portions = le nombre réel, "
           "les ingrédients pour TOUTE la fournée, mais les macros pour UNE portion — et une étape qui le dit "
           "(« Comptez 6 portions, elles se gardent une semaine »)."),
 ('corps', ''),

 ('section', '  Les macros doivent tomber juste'),
 ('corps', ''),
 ('corps', "Les colonnes « Contrôle » et « Écart » se calculent toutes seules : (Protéines × 4) + (Glucides × 4) "
           "+ (Lipides × 9) doit retomber sur les calories annoncées, à 5 % près."),
 ('gras',  "Si la case Écart passe en rouge, c'est qu'une valeur est à revoir. Rien à faire de plus : elle vous le dit."),
 ('corps', "Ce contrôle vaut aussi pour la version allégée et la version copieuse."),
 ('corps', ''),

 ('section', '  Les menus déroulants sont fermés, et c\'est voulu'),
 ('corps', ''),
 ('corps', "Catégorie, préférence, difficulté, unité, rayon : ces colonnes sont des menus. Une valeur écrite à la main "
           "hors liste ne provoque pas d'erreur visible — elle fait silencieusement disparaître la recette d'un filtre, "
           "ou l'ingrédient de la liste de courses de la cliente. D'où le menu."),
 ('corps', ''),

 ('section', '  Le nom des ingrédients : un vocabulaire commun'),
 ('corps', ''),
 ('corps', "La liste de courses regroupe les ingrédients de la semaine en additionnant sur le nom. "
           "« Huile d'olive » et « huile d'olive » feraient donc deux lignes séparées dans le panier de la cliente."),
 ('corps', "Règle : au singulier, première lettre en majuscule, précision entre parenthèses quand elle change le produit "
           "acheté — Poulet (filet), Quinoa (cuit), Epinards (pousses)."),
 ('gras',  "Noms déjà en base, à reprendre à l'identique :"),
 ('corps', "Sel · Poivre · Huile d'olive · Carotte · Gousse d'ail · Jus de citron · Avocat · Poivron rouge · Concombre · "
           "Poulet (filet) · Coriandre · Oeuf (sans tréma) · Courgette · Paprika · Flocons d'avoine · Graines de chia · "
           "Miel · Gingembre · Lait végétal non sucré · Huile de sésame · Sauce soja salée · Tomate · Fruits rouges · Curcuma"),
 ('corps', ''),
 ('corps', "Quantités : toujours un nombre, décimales permises. Jamais « une pincée » — on écrit 0,4 g."),
 ('corps', ''),

 ('section', '  Les deux versions'),
 ('corps', ''),
 ('corps', "Chaque recette existe en trois niveaux : la version de base (dans l'onglet Recettes), une version allégée "
           "et une version copieuse (dans l'onglet Versions). L'application choisit celle qui correspond aux besoins "
           "de la cliente ce jour-là."),
 ('corps', "Les ingrédients de ces deux versions se saisissent dans l'onglet Ingrédients, en changeant la colonne "
           "« Version ». La liste doit être complète à chaque fois, pas seulement ce qui change."),
 ('corps', ''),

 ('section', '  Le ton MAbeautyplus'),
 ('corps', ''),
 ('corps', "On décrit un geste et un repère, jamais un résultat promis."),
 ('corps', "•  À éviter : « recette minceur », « brûle-graisses », « -3 kg », « détox »."),
 ('corps', "•  On dit « rééducation alimentaire », jamais « rééquilibrage alimentaire »."),
 ('corps', "•  MAbeautyplus s'écrit en un seul mot, avec MA en capitales."),
 ('corps', ''),

 ('section', '  Ce dont nous manquons le plus'),
 ('corps', ''),
 ('corps', "Le catalogue tient debout sur les plats principaux. Il est pauvre en entrées et en desserts — "
           "au point que nous avons mis en veille la composition automatique de la semaine, faute de quoi la remplir."),
 ('gras',  "Les entrées et les desserts sont donc la priorité, avant de nouveaux plats."),
 ('corps', ''),
 ('corps', "Repères caloriques, pour une journée à 1 800 kcal : petit-déjeuner ≈ 540 · déjeuner ≈ 720 · dîner ≈ 540 · "
           "collation ≈ 215 · entrée ≈ 145 · dessert ≈ 145. Une entrée ou un dessert accompagne, il ne remplace pas un repas."),
 ('corps', ''),
 ('corps', ''),
 ('corps', "Pour les photos : ne vous en occupez pas, elles sont déposées depuis l'administration."),
])

def controle_macros(ws, col_kcal, col_p, col_g, col_l, col_ctrl, col_ecart, lignes, depart=2):
    """Le contrôle qui se calcule seul, et rougit quand ça ne tombe pas juste."""
    for r in range(depart, depart + lignes):
        # COUNT plutôt que = "" : la cellule vide comparée à "" ne donne pas
        # le même résultat d'un tableur à l'autre, et on se retrouvait avec
        # « 0 » et « 0,0 % » affichés sur chaque ligne encore vierge.
        ws['%s%d' % (col_ctrl, r)] = (
            '=IF(COUNT({p}{r}:{l}{r})<3,"",({p}{r}*4)+({g}{r}*4)+({l}{r}*9))'
            .format(p=col_p, g=col_g, l=col_l, r=r))
        ws['%s%d' % (col_ecart, r)] = (
            '=IF(OR(COUNT({k}{r})=0,{k}{r}=0,{c}{r}=""),"",ABS({c}{r}-{k}{r})/{k}{r})'
            .format(k=col_kcal, c=col_ctrl, r=r))
        ws['%s%d' % (col_ctrl, r)].font = petit_f
        ws['%s%d' % (col_ecart, r)].number_format = '0.0%'
        ws['%s%d' % (col_ecart, r)].alignment = Alignment(horizontal='center')
    plage = '%s%d:%s%d' % (col_ecart, depart, col_ecart, depart + lignes - 1)
    ws.conditional_formatting.add(plage, CellIsRule(
        operator='greaterThan', formula=['0.05'],
        fill=PatternFill('solid', fgColor='FBE8F1'),
        font=Font(bold=True, color='A4105C')))
    ws.conditional_formatting.add(plage, CellIsRule(
        operator='between', formula=['0', '0.05'],
        fill=PatternFill('solid', fgColor='EAF7F7'),
        font=Font(color='1F7F7F')))

# ============================================================
#  2. Recettes
# ============================================================
ws = wb.create_sheet('Recettes')
entete(ws, [
    ('N°', 6), ('Titre', 34), ('Description', 40), ('Difficulté', 12),
    ('Temps\n(min)', 9), ('Portions', 10),
    ('Catégorie 1', 16), ('Catégorie 2', 16), ('Catégorie 3', 16),
    ('Préférence 1', 16), ('Préférence 2', 16), ('Préférence 3', 16),
    ('Calories\n(kcal)', 11), ('Protéines\n(g)', 11), ('Glucides\n(g)', 11), ('Lipides\n(g)', 11),
    ('Contrôle\n(calculé)', 11), ('Écart\n(calculé)', 10),
])
zebre(ws, 18)
menu(ws, DIFFICULTES, 'D')
for col in ('G', 'H', 'I'):
    menu(ws, CATEGORIES, col)
for col in ('J', 'K', 'L'):
    menu(ws, PREFERENCES, col)
controle_macros(ws, 'M', 'N', 'O', 'P', 'Q', 'R', LIGNES)
for r in range(2, 2 + LIGNES):
    ws.cell(row=r, column=1).alignment = Alignment(horizontal='center', vertical='top')
    ws.cell(row=r, column=1).font = gras_f

# ============================================================
#  3. Ingrédients
# ============================================================
ws = wb.create_sheet('Ingrédients')
LI = 600
entete(ws, [
    ('N° recette', 11), ('Version', 20), ('Ingrédient', 34),
    ('Quantité', 11), ('Unité', 12), ('Rayon', 30),
])
zebre(ws, 6, LI)
menu(ws, VERSIONS, 'B', LI)
menu(ws, UNITES, 'E', LI)
menu(ws, RAYONS, 'F', LI)
for r in range(2, 2 + LI):
    ws.cell(row=r, column=1).alignment = Alignment(horizontal='center', vertical='top')
    ws.cell(row=r, column=1).font = gras_f

# ============================================================
#  4. Étapes
# ============================================================
ws = wb.create_sheet('Étapes')
LE = 500
entete(ws, [('N° recette', 11), ('Ordre', 8), ('Étape', 100)])
zebre(ws, 3, LE)
for r in range(2, 2 + LE):
    for c in (1, 2):
        ws.cell(row=r, column=c).alignment = Alignment(horizontal='center', vertical='top')
    ws.cell(row=r, column=1).font = gras_f

# ============================================================
#  5. Versions
# ============================================================
ws = wb.create_sheet('Versions')
LV = 200
entete(ws, [
    ('N° recette', 11), ('Version', 20),
    ('Calories\n(kcal)', 11), ('Protéines\n(g)', 11), ('Glucides\n(g)', 11), ('Lipides\n(g)', 11),
    ('Contrôle\n(calculé)', 11), ('Écart\n(calculé)', 10),
    ('Ce qui change par rapport à la version de base', 56),
])
zebre(ws, 9, LV)
menu(ws, ['Calories : faibles', 'Calories : élevées'], 'B', LV)
controle_macros(ws, 'C', 'D', 'E', 'F', 'G', 'H', LV)
for r in range(2, 2 + LV):
    ws.cell(row=r, column=1).alignment = Alignment(horizontal='center', vertical='top')
    ws.cell(row=r, column=1).font = gras_f

# ============================================================
#  6. Exemple rempli — une vraie recette de production
# ============================================================
"""
Quatre tableaux de formes différentes dans une même grille : les largeurs
se marchent dessus. On fixe donc les colonnes une bonne fois, et tout texte
long vit dans des cellules fusionnées — chaque tableau garde sa mise en page
sans déformer les autres.
"""
ws = wb.create_sheet('Exemple rempli')
ws.sheet_view.showGridLines = False
LARGEURS = {'A': 14, 'B': 26, 'C': 30, 'D': 12, 'E': 12,
            'F': 14, 'G': 14, 'H': 14, 'I': 14, 'J': 14}
for col, l in LARGEURS.items():
    ws.column_dimensions[col].width = l

def bandeau(r, texte, jusqua=10):
    c = ws.cell(row=r, column=1, value=texte)
    c.font = Font(name='Calibri', size=13, bold=True, color=BLANC)
    c.fill = accent_fill
    c.alignment = Alignment(vertical='center', indent=1)
    ws.merge_cells(start_row=r, start_column=1, end_row=r, end_column=jusqua)
    ws.row_dimensions[r].height = 24
    return r + 1

def ligne_entete(r, cellules):
    """cellules : (texte, col_debut, col_fin)"""
    for texte, c1, c2 in cellules:
        c = ws.cell(row=r, column=c1, value=texte)
        c.font = entete_f; c.fill = entete_fill
        c.alignment = Alignment(horizontal='center', vertical='center', wrap_text=True)
        if c2 > c1:
            ws.merge_cells(start_row=r, start_column=c1, end_row=r, end_column=c2)
        for i in range(c1, c2 + 1):
            ws.cell(row=r, column=i).border = cadre
    ws.row_dimensions[r].height = 26
    return r + 1

def ligne_data(r, cellules, teinte=False, hauteur=None):
    for valeur, c1, c2 in cellules:
        c = ws.cell(row=r, column=c1, value=valeur)
        c.font = corps_f
        c.alignment = Alignment(vertical='top', wrap_text=True)
        if c2 > c1:
            ws.merge_cells(start_row=r, start_column=c1, end_row=r, end_column=c2)
        for i in range(c1, c2 + 1):
            cc = ws.cell(row=r, column=i)
            cc.border = cadre
            if teinte:
                cc.fill = wash_fill
    if hauteur:
        ws.row_dimensions[r].height = hauteur
    return r + 1

t = ws.cell(row=1, column=1, value='Exemple rempli — « Omelette au Parmesan et Epinards »')
t.font = titre_f
ws.row_dimensions[1].height = 30
s2 = ws.cell(row=2, column=1,
             value="Recette réelle de l'application, traitée de bout en bout. En cas de doute, c'est la référence.")
s2.font = soustitre_f

# --- l'onglet Recettes, présenté en colonne : une ligne de 18 cases ne se lit pas
r = bandeau(4, "  Onglet « Recettes »  —  ici champ par champ ; dans l'onglet, tout tient sur UNE ligne")
r = ligne_entete(r, [('Colonne', 1, 2), ('Ce qui est écrit', 3, 7)])
for i, (champ, valeur) in enumerate([
        ('N°', 1),
        ('Titre', 'Omelette au Parmesan et Epinards'),
        ('Description', "Une omelette qui tient au corps, prête en dix minutes."),
        ('Difficulté', 'facile'),
        ('Temps (min)', 10),
        ('Portions', 1),
        ('Catégorie 1', 'Petit-déjeuner'),
        ('Catégorie 2', 'Déjeuner'),
        ('Catégorie 3', 'Dîner'),
        ('Préférence 1', 'Sans gluten'),
        ('Préférence 2', 'Sans féculent'),
        ('Calories (kcal)', 380),
        ('Protéines (g)', 26),
        ('Glucides (g)', 13),
        ('Lipides (g)', 25)]):
    r = ligne_data(r, [(champ, 1, 2), (valeur, 3, 7)], teinte=(i % 2 == 1))
r += 1

# --- Ingrédients
ingredients_base = [
    ('Oeuf', 2, 'pièce', 'epicerie-salee'),
    ("Flocons d'avoine", 20, 'g', 'bio-dietetique'),
    ('Jambon cru', 20, 'g', 'boucherie-charcuterie'),
    ('Parmesan', 5, 'g', 'produits-laitiers'),
    ("Huile d'olive", 5, 'g', 'condiments-assaisonnements'),
    ('Epinards (feuilles)', 30, 'g', 'surgeles'),
    ('Sel', 0.3, 'g', 'condiments-assaisonnements'),
    ('Poivre', 0.2, 'g', 'condiments-assaisonnements'),
]
rayon = {n: (u, c) for n, q, u, c in ingredients_base}
faibles = [('Oeuf', 2), ("Flocons d'avoine", 10), ('Jambon cru', 15), ('Parmesan', 5),
           ("Huile d'olive", 3), ('Epinards (feuilles)', 40), ('Sel', 0.3), ('Poivre', 0.2)]
elevees = [('Oeuf', 3), ("Flocons d'avoine", 25), ('Jambon cru', 30), ('Parmesan', 10),
           ("Huile d'olive", 7), ('Epinards (feuilles)', 30), ('Sel', 0.3), ('Poivre', 0.2)]

r = bandeau(r, "  Onglet « Ingrédients »  —  la liste est complète pour CHAQUE version, pas seulement ce qui change")
r = ligne_entete(r, [('N° recette', 1, 1), ('Version', 2, 2), ('Ingrédient', 3, 3),
                     ('Quantité', 4, 4), ('Unité', 5, 5), ('Rayon', 6, 8)])
rangs = ([('Base', n, q, rayon[n][0], rayon[n][1]) for n, q, u, c in
          [(x[0], x[1], x[2], x[3]) for x in ingredients_base]]
         + [('Calories : faibles', n, q, rayon[n][0], rayon[n][1]) for n, q in faibles]
         + [('Calories : élevées', n, q, rayon[n][0], rayon[n][1]) for n, q in elevees])
for i, (version, nom, qte, unite, ray) in enumerate(rangs):
    r = ligne_data(r, [(1, 1, 1), (version, 2, 2), (nom, 3, 3), (qte, 4, 4),
                       (unite, 5, 5), (ray, 6, 8)], teinte=(i % 2 == 1))
r += 1

# --- Étapes
etapes = [
 "Préparez les ingrédients : si vous utilisez des épinards surgelés, laissez-les décongeler et pressez-les pour retirer l'excès d'eau. Coupez la tranche de jambon cru en lanières.",
 "Dans un bol, cassez les œufs. Ajoutez les flocons d'avoine, le parmesan, une pincée de sel et de poivre, puis battez le tout avec une fourchette.",
 "Faites chauffer l'huile d'olive dans une poêle antiadhésive à feu moyen. Ajoutez les épinards et faites-les revenir 1 à 2 minutes jusqu'à ce qu'ils ramollissent.",
 "Répartissez les épinards dans la poêle, ajoutez le jambon cru, puis versez les œufs battus par-dessus. Laissez cuire quelques minutes, retournez, et laissez cuire à nouveau.",
 "Servez chaud, avec une poignée de roquette si vous voulez de la fraîcheur.",
]
r = bandeau(r, "  Onglet « Étapes »")
r = ligne_entete(r, [('N° recette', 1, 1), ('Ordre', 2, 2), ('Étape', 3, 10)])
for i, e in enumerate(etapes):
    r = ligne_data(r, [(1, 1, 1), (i + 1, 2, 2), (e, 3, 10)],
                   teinte=(i % 2 == 1), hauteur=32)
r += 1

# --- Versions
r = bandeau(r, "  Onglet « Versions »")
r = ligne_entete(r, [('N° recette', 1, 1), ('Version', 2, 2), ('Calories', 3, 3),
                     ('Protéines', 4, 4), ('Glucides', 5, 5), ('Lipides', 6, 6),
                     ('Ce qui change', 7, 10)])
for i, (v, k, p_, g_, l_, txt) in enumerate([
        ('Calories : faibles', 310, 24, 8, 20, "Moins de flocons et de jambon, un peu plus d'épinards."),
        ('Calories : élevées', 470, 34, 16, 30, "Un œuf de plus, davantage de jambon et de parmesan.")]):
    r = ligne_data(r, [(1, 1, 1), (v, 2, 2), (k, 3, 3), (p_, 4, 4), (g_, 5, 5),
                       (l_, 6, 6), (txt, 7, 10)], teinte=(i % 2 == 1), hauteur=30)
r += 1

c = ws.cell(row=r, column=1,
            value="Contrôle des macros   ·   base : (26×4)+(13×4)+(25×9) = 381 pour 380 kcal annoncées, écart 0,3 %   ·   "
                  "faibles : 308 pour 310, écart 0,6 %   ·   élevées : 470 pour 470, écart 0,0 %")
c.font = Font(name='Calibri', size=11, bold=True, color='1F7F7F')
c.fill = PatternFill('solid', fgColor='EAF7F7')
c.alignment = Alignment(vertical='center', indent=1)
ws.merge_cells(start_row=r, start_column=1, end_row=r, end_column=10)
ws.row_dimensions[r].height = 24

# ============================================================
#  7. Listes
# ============================================================
ws = wb.create_sheet('Listes')
ws.sheet_view.showGridLines = False
t = ws.cell(row=1, column=1, value='Les listes fermées, pour mémoire')
t.font = titre_f
ws.cell(row=2, column=1, value="Ces valeurs sont déjà dans les menus déroulants. Cet onglet n'est qu'un pense-bête.").font = soustitre_f
for i, (nom, valeurs, largeur) in enumerate([
        ('Catégories', CATEGORIES, 20), ('Préférences', PREFERENCES, 20),
        ('Difficulté', DIFFICULTES, 14), ('Unités', UNITES, 12),
        ('Rayons', RAYONS, 30)]):
    col = i + 1
    c = ws.cell(row=4, column=col, value=nom)
    c.font = entete_f; c.fill = entete_fill; c.border = cadre
    c.alignment = Alignment(horizontal='center', vertical='center')
    ws.column_dimensions[get_column_letter(col)].width = largeur
    for j, v in enumerate(valeurs):
        cc = ws.cell(row=5 + j, column=col, value=v)
        cc.font = corps_f; cc.border = cadre
        if j % 2 == 1:
            cc.fill = wash_fill
ws.row_dimensions[4].height = 24

r = 5 + max(len(CATEGORIES), len(PREFERENCES), len(RAYONS)) + 2
c = ws.cell(row=r, column=1, value="⚠  « autres » et « légumes » ne sont PAS des rayons. Un ingrédient rangé là disparaît "
                                   "silencieusement de la liste de courses de la cliente.")
c.font = Font(name='Calibri', size=11, bold=True, color='A4105C')
c.fill = PatternFill('solid', fgColor='FBE8F1')
ws.merge_cells(start_row=r, start_column=1, end_row=r, end_column=5)
ws.row_dimensions[r].height = 30

sortie = os.path.join(os.path.dirname(os.path.abspath(__file__)),
                      'Template recettes MAbeautyplus.xlsx')
wb.save(sortie)
print('écrit :', sortie)
