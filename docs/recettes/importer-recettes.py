# -*- coding: utf-8 -*-
"""
Transforme des recettes au format v2 (JSON) en un script SQL à passer en
production.

    python3 docs/recettes/importer-recettes.py mes-recettes.json

Écrit un fichier SQL à côté du JSON. Il se colle dans l'éditeur SQL de
Supabase, comme les autres scripts de `docs/sql-production/`.

Pourquoi un fichier plutôt qu'un envoi direct : seule une administratrice
authentifiée peut écrire dans `recipes`. Passer par un script laisse la main
à Jonathan, garde une trace de ce qui est entré, et permet de relire avant.

**Rien n'est écrit tant que la recette n'est pas vérifiée.** Le script
applique les règles du template : les Paliers (quatre, ou un seul pour une
recette qu'on ne peut pas décliner), les listes fermées, le
contrôle des macros, l'écart à la cible, et surtout l'existence de chaque
code Ciqual dans la table. Une recette fausse ne produit pas de SQL — c'est
tout l'intérêt par rapport à une saisie à la main.
"""
import csv
import json
import os
import sys

ICI = os.path.dirname(os.path.abspath(__file__))
CIQUAL_CSV = os.path.join(ICI, 'donnees', 'Ciqual-2025-app-nutrition.csv')

# --------------------------------------------------------------------------
# Les listes fermées. Elles doivent rester identiques au template et au
# classeur : si l'une bouge, les trois bougent.
# --------------------------------------------------------------------------
CATEGORIES = ['Petit-déjeuner', 'Déjeuner', 'Dîner', 'Collation',
              'Entrée', 'Plat principal', 'Dessert', 'Boisson']
CALIBRAGES = ['Petit-déjeuner', 'Déjeuner', 'Collation', 'Dîner',
              'Entrée ou dessert', 'Sans cible']
EXCLUSIONS = ['Végétarien', 'Végan', 'Sans gluten', 'Sans lactose', 'Sans œuf',
              'Sans fruits à coque', 'Sans arachide',
              'Sans poisson ni fruits de mer', 'Sans féculent']
TEMPS = ['Express', '30 min', 'Plus de 30 min']
BUDGETS = ['économique', 'moyen', 'plaisir']
SAISONS = ["Toute l'année", 'Printemps', 'Été', 'Automne', 'Hiver']
CUISSONS = ['Air fryer', 'Four', 'Robot cuiseur', 'Poêle', 'Casserole',
            'Vapeur', 'Sans cuisson']
THEMES = ['Défenses', 'Énergie', 'Transit', 'Muscle', 'Oméga-3', 'Thyroïde',
          'Métabolisme énergétique']
TERRAINS = ['Hormonal', 'Inflammatoire', 'Circulatoire', 'Métabolique Lent', 'Digestif']
PROFILS = ['Réconfort', 'Sous Pression', 'Rupture', 'En Veille', 'Résistance']
RAYONS = ['fruits-legumes', 'boucherie-charcuterie', 'poisson', 'produits-laitiers',
          'epicerie-salee', 'epicerie-sucree', 'boisson', 'surgeles',
          'boulangerie-patisserie', 'bio-dietetique', 'condiments-assaisonnements']
STATUTS = ['brouillon', 'calculée', 'validée Flora', 'publiée']
PALIERS = ['P1', 'P2', 'P3', 'P4']

# Cibles validées par Flora le 4 décembre 2026, en kcal.
CIBLES = {
    'Petit-déjeuner':    {'P1': 450, 'P2': 540, 'P3': 690, 'P4': 900},
    'Déjeuner':          {'P1': 520, 'P2': 630, 'P3': 800, 'P4': 1050},
    'Collation':         {'P1': 150, 'P2': 180, 'P3': 230, 'P4': 300},
    'Dîner':             {'P1': 380, 'P2': 450, 'P3': 580, 'P4': 750},
    'Entrée ou dessert': {'P1': 120, 'P2': 140, 'P3': 180, 'P4': 240},
}
TOLERANCE_CIBLE = 0.10   # ±10 % par Palier
TOLERANCE_MACROS = 0.05  # ±5 % sur le contrôle


def charger_ciqual():
    """La table Ciqual, par code. Absente, on prévient sans tout bloquer."""
    if not os.path.exists(CIQUAL_CSV):
        return None
    table = {}
    with open(CIQUAL_CSV, encoding='utf-8') as f:
        for ligne in csv.DictReader(f):
            code = (ligne.get('code_ciqual') or '').strip()
            nom = (ligne.get('aliment') or '').strip()
            if code:
                table[code] = nom
    return table


def verifier(recette, ciqual, numero):
    """Tout ce qui cloche dans une recette. Liste vide = bonne à importer."""
    maux = []
    def mal(m):
        """Un même défaut répété sur les 4 Paliers ne se dit qu'une fois :
        trente lignes identiques cachent le reste du diagnostic."""
        if m not in maux:
            maux.append(m)

    titre = recette.get('title') or '(sans titre)'
    if not recette.get('reference') and not recette.get('id'):
        mal("pas de référence (« REC-0001 ») : l'import ne serait pas rejouable")
    if not titre.strip():
        mal('titre vide')
    if recette.get('difficulty') not in ('facile', 'moyen', 'difficile'):
        mal('difficulté « %s » hors liste' % recette.get('difficulty'))
    if recette.get('status') and recette['status'] not in STATUTS:
        mal('statut « %s » hors liste' % recette['status'])

    calibrage = recette.get('calibrationMeal')
    if calibrage not in CALIBRAGES:
        mal('repas de calibrage « %s » hors liste' % calibrage)

    for c in recette.get('categories') or []:
        if c not in CATEGORIES:
            mal('catégorie « %s » hors liste' % c)

    f = recette.get('filters') or {}
    for c in f.get('exclusions') or []:
        if c not in EXCLUSIONS:
            mal('exclusion « %s » hors liste' % c)
    if f.get('time') and f['time'] not in TEMPS:
        mal('temps « %s » hors liste' % f['time'])
    if f.get('budget') and f['budget'] not in BUDGETS:
        mal('budget « %s » hors liste' % f['budget'])
    for s in f.get('seasons') or []:
        if s not in SAISONS:
            mal('saison « %s » hors liste' % s)
    for c in f.get('cookingModes') or []:
        if c not in CUISSONS:
            mal('mode de cuisson « %s » hors liste' % c)
    for th in f.get('themes') or []:
        if th not in THEMES:
            mal('thème « %s » hors liste' % th)

    bp = recette.get('bioportrait') or {}
    for x in bp.get('terrains') or []:
        if x not in TERRAINS:
            mal('terrain « %s » hors liste' % x)
    for x in bp.get('profils') or []:
        if x not in PROFILS:
            mal('profil « %s » hors liste' % x)

    # Le temps affiché doit suivre le temps réel.
    total = (recette.get('prepTime') or 0) + (recette.get('cookTime') or 0)
    attendu = 'Express' if total <= 15 else ('30 min' if total <= 30 else 'Plus de 30 min')
    if f.get('time') and f['time'] != attendu:
        mal('temps « %s » alors que %d min donnent « %s »' % (f['time'], total, attendu))

    # Les Paliers : QUATRE, OU UN SEUL.
    #
    # Décision de Flora du 14 décembre 2026 : on ne décline en quatre versions
    # que si les proportions restent cohérentes. Un dessert, une pâtisserie,
    # n'en ont souvent qu'une — doubler le sucre d'un moelleux ne fait pas un
    # moelleux deux fois plus gros, ça fait un moelleux raté.
    #
    # DEUX OU TROIS PALIERS RESTENT REFUSÉS, et c'est volontaire. Ce n'est pas
    # un choix, c'est un oubli : soit la recette se décline, soit elle ne se
    # décline pas. Entre les deux, l'application servirait à une cliente de P4
    # les quantités d'un autre Palier sans que rien ne le lui dise — le repli
    # fonctionne, et c'est bien le problème : il masque l'oubli au lieu de le
    # signaler. Mieux vaut refuser à l'import, où quelqu'un lit encore.
    tiers = recette.get('tiers') or {}
    presents = [p for p in PALIERS if p in tiers]
    if not presents:
        mal('aucun Palier : il en faut quatre, ou un seul')
    elif len(presents) not in (1, 4):
        mal('%d Paliers (%s) : il en faut quatre, ou un seul — '
            'deux ou trois, c\'est un oubli, pas une version unique'
            % (len(presents), ', '.join(presents)))

    for p in PALIERS:
        bloc = tiers.get(p)
        if not bloc:
            continue
        n = bloc.get('nutrition') or {}
        ing = bloc.get('ingredients') or []
        if not ing:
            mal('%s : aucun ingrédient' % p)

        kcal = n.get('kcal')
        if not kcal:
            mal('%s : pas de kcal' % p)
        else:
            # Contrôle P×4 + G×4 + L×9 + Fibres×2.
            att = (n.get('protein', 0) * 4 + n.get('carbs', 0) * 4
                   + n.get('fat', 0) * 9 + n.get('fibre', 0) * 2)
            ecart = abs(att - kcal) / kcal
            if ecart > TOLERANCE_MACROS:
                mal('%s : les macros ne retombent pas sur les kcal '
                    '(%.0f calculé contre %s annoncé, %.1f %%)' % (p, att, kcal, ecart * 100))

            # Écart à la cible du Palier.
            cibles = CIBLES.get(calibrage)
            if cibles:
                cible = cibles[p]
                e = abs(kcal - cible) / cible
                if e > TOLERANCE_CIBLE:
                    mal('%s : %s kcal pour une cible de %d (%.1f %%, au-delà des 10 %%)'
                        % (p, kcal, cible, e * 100))

        for i in ing:
            nom = i.get('name') or '?'
            if i.get('aisle') not in RAYONS:
                mal('%s : rayon « %s » hors liste' % (nom, i.get('aisle')))
            if not i.get('grams'):
                mal('%s / %s : pas de grammage' % (p, nom))
            code = str(i.get('ciqualCode') or '').strip()
            if not code:
                mal('%s : pas de code Ciqual' % nom)
            elif ciqual is not None:
                if code not in ciqual:
                    mal('%s : le code Ciqual %s n\'existe pas dans la table' % (nom, code))
                else:
                    attendu_nom = ciqual[code]
                    donne = (i.get('ciqualName') or '').strip()
                    if donne and donne.lower() != attendu_nom.lower():
                        mal('%s : le code %s est « %s » dans Ciqual, pas « %s »'
                            % (nom, code, attendu_nom, donne))

    # Une marque citée oblige à la mention.
    cite = any(
        i.get('partner') for p in PALIERS for i in ((tiers.get(p) or {}).get('ingredients') or [])
    ) or any((e or {}).get('partner') for e in (recette.get('steps') or []) if isinstance(e, dict))
    if cite:
        mentions = [x.get('disclosure') for x in (recette.get('partnerProducts') or [])]
        if not any(m and 'ollaboration commerciale' in m for m in mentions):
            mal('cite une marque sans la mention « Collaboration commerciale », '
                'qui est obligatoire')

    # La colonne `steps` est un text[] : elle ne porte que du texte. Une
    # étape qui cite une marque doit donc le faire dans sa phrase, et la
    # marque figure dans partnerProducts. Refuser vaut mieux que perdre le
    # lien en silence au moment de l'insertion.
    for e in (recette.get('steps') or []):
        if isinstance(e, dict) and e.get('partner'):
            mal('porte un lien partenaire sur une étape, que la base ne sait '
                'pas stocker : citez la marque dans le texte de l\'étape et '
                'déclarez-la dans partnerProducts')
            break

    return maux


"""
Les trois colonnes de `recipes` qui sont des tableaux de texte Postgres
(`text[]`) et non du jsonb. Elles datent de la v1 : `steps` depuis la
création de la table, `categories` et `dietary_preferences` ajoutées en
juillet 2025. Leur envoyer du jsonb fait échouer l'insertion entière.
"""
COLONNES_TABLEAU_TEXTE = {'categories', 'dietary_preferences', 'steps'}


def texte_sql(v):
    """Une chaîne SQL, correctement échappée."""
    return "'%s'" % str(v).replace("'", "''")


def tableau_texte(valeurs):
    """Un `text[]` Postgres. Vide, c'est `'{}'`, pas `array[]` (sans type)."""
    if not valeurs:
        return "'{}'::text[]"
    return 'array[%s]::text[]' % ', '.join(texte_sql(v) for v in valeurs)


def litteral(v):
    """Une valeur SQL, correctement échappée."""
    if v is None:
        return 'null'
    if isinstance(v, bool):
        return 'true' if v else 'false'
    if isinstance(v, (int, float)):
        return repr(v)
    if isinstance(v, (dict, list)):
        return "'%s'::jsonb" % json.dumps(v, ensure_ascii=False).replace("'", "''")
    return texte_sql(v)


def sql_de_la_recette(r):
    ref = r.get('reference') or r.get('id')
    cats = r.get('categories') or []
    etapes = [e.get('text') if isinstance(e, dict) else str(e)
              for e in (r.get('steps') or [])]
    colonnes = {
        'reference': ref,
        'title': r.get('title'),
        'description': r.get('description') or '',
        'difficulty': r.get('difficulty'),
        'prep_time': r.get('prepTime') or 0,
        'cook_time': r.get('cookTime') or 0,
        'servings': r.get('servings') or 1,
        'category': cats[0] if cats else 'Général',
        'categories': cats,
        'calibration_meal': r.get('calibrationMeal'),
        'tiers': r.get('tiers') or {},
        'filters': r.get('filters') or {},
        'bioportrait': r.get('bioportrait') or {},
        'steps': etapes,
        'nutrition_point': r.get('nutritionPoint') or '',
        'micronutrient_highlights': r.get('micronutrientHighlights') or [],
        'pro_note': r.get('proNote') or '',
        'partner_products': r.get('partnerProducts') or [],
        'controle': r.get('controle') or {},
        'access': r.get('access') or 'essentiel',
        'status': r.get('status') or 'brouillon',
        'format': 'v2',
        # Les colonnes de la v1 restent vides : une recette v2 n'a pas
        # d'ingrédients à elle, ils sont dans ses Paliers.
        'ingredients': [],
        'variants': [],
        'dietary_preferences': (r.get('filters') or {}).get('exclusions') or [],
        'nutrition': {'calories': 0, 'protein': 0, 'carbs': 0, 'fat': 0},
    }
    noms = list(colonnes)
    maj = [c for c in noms if c != 'reference']
    return (
        '-- %s — %s\n'
        'insert into recipes (%s)\nvalues (%s)\n'
        # L'index unique sur `reference` est partiel (« where reference
        # is not null », pour laisser les 42 recettes v1 sans référence).
        # PostgreSQL n'accepte de s'en servir que si la même condition est
        # répétée ici ; sans elle : ERROR 42P10.
        'on conflict (reference) where reference is not null do update set\n  %s;\n'
    ) % (
        ref, r.get('title'),
        ', '.join(noms),
        ', '.join(
            tableau_texte(colonnes[c]) if c in COLONNES_TABLEAU_TEXTE
            else litteral(colonnes[c])
            for c in noms
        ),
        ',\n  '.join('%s = excluded.%s' % (c, c) for c in maj),
    )


def main():
    if len(sys.argv) < 2:
        print(__doc__)
        return 2
    chemin = sys.argv[1]
    recettes = json.load(open(chemin, encoding='utf-8'))
    if isinstance(recettes, dict):
        recettes = [recettes]

    ciqual = charger_ciqual()
    if ciqual is None:
        print('⚠  %s est absent : les codes Ciqual ne seront pas vérifiés.\n' % CIQUAL_CSV)
    else:
        print('Table Ciqual : %d aliments.\n' % len(ciqual))

    bonnes, refusees = [], 0
    for i, r in enumerate(recettes, 1):
        maux = verifier(r, ciqual, i)
        titre = r.get('title') or '(sans titre)'
        if maux:
            refusees += 1
            print('✗ %s' % titre)
            for m in maux:
                print('    %s' % m)
        else:
            print('✓ %s' % titre)
            bonnes.append(r)

    print()
    if refusees:
        print('%d recette(s) refusée(s). Rien n\'est écrit tant qu\'elles ne sont '
              'pas corrigées : une valeur fausse en production coûte plus cher '
              'qu\'un aller-retour.' % refusees)
        return 1

    sortie = os.path.splitext(chemin)[0] + '.sql'
    with open(sortie, 'w', encoding='utf-8') as f:
        f.write('/*\n  %d recette(s) au format v2, prêtes pour la production.\n'
                '  Généré depuis %s par importer-recettes.py.\n\n'
                '  Rejouable : une recette déjà présente (même référence) est\n'
                '  remplacée, pas dupliquée. En transaction.\n*/\n\nbegin;\n\n'
                % (len(bonnes), os.path.basename(chemin)))
        for r in bonnes:
            f.write(sql_de_la_recette(r) + '\n')
        f.write("select reference, title, status, format\n"
                "  from recipes where reference in (%s)\n order by reference;\n\n"
                % ', '.join(litteral(r.get('reference') or r.get('id')) for r in bonnes))
        f.write('commit;\n')
    print('Écrit : %s' % sortie)
    print('À coller dans l\'éditeur SQL de Supabase.')
    return 0


if __name__ == '__main__':
    sys.exit(main())
