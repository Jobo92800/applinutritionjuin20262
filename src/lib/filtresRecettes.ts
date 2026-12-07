/*
  Trier le catalogue de recettes.

  POURQUOI CE FICHIER EXISTE À PART DE L'ÉCRAN
  Les règles ci-dessous décident ce qu'une cliente voit et ce qu'elle ne voit
  pas. Une erreur ici ne casse rien visiblement : elle cache des recettes.
  Personne ne remarque une absence. C'est exactement le genre de défaut qui
  se teste, et qu'on ne peut pas tester s'il est noyé dans du JSX.

  LE PIÈGE CENTRAL : DEUX FORMATS DE RECETTES
  42 recettes sont au format v1 et ne portent AUCUN bloc `filters` : ni
  saison, ni mode de cuisson, ni thème, ni budget. Filtrer sur « Hiver »
  les fait toutes disparaître — non pas parce qu'elles ne conviennent pas,
  mais parce qu'on ignore leur saison.

  Deux réponses, selon ce qu'on peut savoir :
   · le TEMPS se recalcule pour tout le monde à partir de prepTime + cookTime,
     avec la règle de l'importeur. Il s'applique donc aux 64 recettes ;
   · les autres ne se devinent pas. Le filtre les écarte, et l'écran affiche
     le compte sur chaque option AVANT le clic, pour que l'effondrement du
     résultat ne soit jamais une surprise.
*/
import type { Recipe } from '../types';

export type Tri = 'defaut' | 'calories' | 'temps' | 'alpha';

export interface Criteres {
  recherche: string;
  /** Moment du repas. Plusieurs cochés = l'un OU l'autre. */
  categories: string[];
  /** Régime et exclusions. Plusieurs cochés = tous à la fois (ET). */
  preferences: string[];
  temps: string[];
  saisons: string[];
  cuissons: string[];
  themes: string[];
  budgets: string[];
  difficultes: string[];
  batchCooking: boolean;
  aEmporter: boolean;
  favorisSeuls: boolean;
  caloriesMax: number | null;
  tri: Tri;
}

export const CRITERES_VIDES: Criteres = {
  recherche: '', categories: [], preferences: [], temps: [], saisons: [],
  cuissons: [], themes: [], budgets: [], difficultes: [],
  batchCooking: false, aEmporter: false, favorisSeuls: false,
  caloriesMax: null, tri: 'defaut',
};

/** Les dimensions à cocher, dans l'ordre où l'écran les présente. */
export type Dimension = 'categories' | 'preferences' | 'temps' | 'saisons'
  | 'cuissons' | 'themes' | 'budgets' | 'difficultes';

/*
  L'ordre d'affichage des options.

  On ne range pas par fréquence : « Dîner » en tête parce qu'il y a 50
  recettes de dîner mettrait le petit-déjeuner en cinquième position, alors
  qu'une journée commence par le petit-déjeuner. L'ordre suit le sens, pas
  les données. Une valeur absente de ces listes n'est pas perdue : elle
  s'ajoute à la fin, par ordre alphabétique.
*/
const ORDRE: Record<Dimension, string[]> = {
  categories: ['Petit-déjeuner', 'Déjeuner', 'Dîner', 'Collation', 'Entrée',
               'Plat principal', 'Dessert', 'Boisson'],
  preferences: ['Végétarien', 'Végan', 'Sans gluten', 'Sans lactose', 'Sans œuf',
                'Sans fruits à coque', 'Sans arachide',
                'Sans poisson ni fruits de mer', 'Sans féculent', 'Super-aliments'],
  temps: ['Express', '30 min', 'Plus de 30 min'],
  saisons: ["Toute l'année", 'Printemps', 'Été', 'Automne', 'Hiver'],
  cuissons: ['Sans cuisson', 'Poêle', 'Casserole', 'Four', 'Vapeur',
             'Air fryer', 'Robot cuiseur'],
  themes: ['Énergie', 'Muscle', 'Transit', 'Défenses', 'Oméga-3', 'Thyroïde',
           'Métabolisme énergétique'],
  budgets: ['économique', 'moyen', 'plaisir'],
  difficultes: ['facile', 'moyen', 'difficile'],
};

/**
 * La tranche de temps d'une recette, recalculée plutôt que lue.
 *
 * Les recettes v2 portent déjà le champ, mais on ne s'en sert pas : la
 * valeur stockée et le temps réel pourraient diverger après une correction
 * de `cookTime`, et surtout les 42 recettes v1 ne l'ont pas. Un seul calcul
 * pour tout le monde vaut mieux que deux sources qui se contredisent.
 *
 * La règle est celle de `docs/recettes/importer-recettes.py` : à 15 minutes
 * c'est express, à 30 c'est trente, au-delà c'est plus.
 */
export function trancheDeTemps(recette: Recipe): string {
  const total = (recette.prepTime || 0) + (recette.cookTime || 0);
  if (total <= 15) return 'Express';
  if (total <= 30) return '30 min';
  return 'Plus de 30 min';
}

const sansAccent = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export const SAISONS = ["Toute l'année", 'Printemps', 'Été', 'Automne', 'Hiver'];
const TOUTE_ANNEE = SAISONS[0];

/** Ce que porte une recette pour une dimension donnée. Vide = elle ne dit rien. */
export function valeurs(recette: Recipe, dimension: Dimension): string[] {
  const f = recette.filters;
  switch (dimension) {
    case 'categories':
      return recette.categories || (recette.category ? [recette.category] : []);
    case 'preferences': return recette.dietaryPreferences || [];
    case 'temps': return [trancheDeTemps(recette)];
    case 'saisons': {
      /*
        « Toute l'année » vaut pour chacune des quatre saisons.

        Sans cette ligne, cocher « Hiver » écarterait les recettes marquées
        « Toute l'année » — alors que ce sont précisément celles qu'on peut
        faire en hiver. Onze des vingt-deux recettes v2 sont dans ce cas :
        le filtre en cachait la moitié.

        La règle vaut aussi pour les compteurs, puisqu'ils lisent la même
        fonction. Un compteur qui annoncerait autre chose que ce que le
        filtre donne serait pire que pas de compteur du tout.
      */
      const portees = f?.seasons || [];
      return portees.includes(TOUTE_ANNEE) ? [...SAISONS] : portees;
    }
    case 'cuissons': return f?.cookingModes || [];
    case 'themes': return f?.themes || [];
    case 'budgets': return f?.budget ? [f.budget] : [];
    case 'difficultes': return recette.difficulty ? [recette.difficulty] : [];
  }
}

/*
  « Plusieurs cochés » ne veut pas dire la même chose partout.

  Cocher Déjeuner et Dîner, c'est vouloir l'un OU l'autre — on élargit.
  Cocher Sans gluten et Végan, c'est vouloir les deux À LA FOIS — on
  restreint. Prendre la même règle pour les deux donnerait soit des
  recettes au gluten dans une recherche sans gluten, soit un résultat vide
  dès qu'on coche deux moments de la journée.
*/
const EXIGE_TOUT: Dimension[] = ['preferences'];

function passeLaDimension(recette: Recipe, dimension: Dimension, choisies: string[]): boolean {
  if (choisies.length === 0) return true;
  const portees = valeurs(recette, dimension);
  return EXIGE_TOUT.includes(dimension)
    ? choisies.every(c => portees.includes(c))
    : choisies.some(c => portees.includes(c));
}

/** Les mots cherchés, tous présents, accents et casse ignorés. */
function passeLaRecherche(recette: Recipe, recherche: string): boolean {
  const mots = sansAccent(recherche).split(/\s+/).filter(Boolean);
  if (mots.length === 0) return true;
  const foin = sansAccent([
    recette.title || '',
    recette.description || '',
    ...(recette.ingredients || []).map(i => i.name || ''),
    ...(recette.categories || []),
    ...(recette.dietaryPreferences || []),
  ].join(' '));
  return mots.every(m => foin.includes(m));
}

export function correspond(recette: Recipe, criteres: Criteres, favoris: string[]): boolean {
  if (criteres.favorisSeuls && !favoris.includes(recette.id)) return false;
  if (!passeLaRecherche(recette, criteres.recherche)) return false;

  for (const d of Object.keys(ORDRE) as Dimension[]) {
    if (!passeLaDimension(recette, d, criteres[d])) return false;
  }

  /*
    Batch cooking et « à emporter » n'existent que sur les recettes v2. Une
    v1 ne répond pas « non » : elle ne répond rien. Le filtre l'écarte, et
    le compteur de l'option l'avait annoncé.
  */
  if (criteres.batchCooking && recette.filters?.batchCooking !== true) return false;
  if (criteres.aEmporter && recette.filters?.takeAway !== true) return false;

  if (criteres.caloriesMax !== null) {
    const kcal = recette.nutrition?.calories;
    if (typeof kcal !== 'number' || kcal > criteres.caloriesMax) return false;
  }
  return true;
}

function trier(recettes: Recipe[], tri: Tri): Recipe[] {
  if (tri === 'defaut') return recettes;
  const copie = [...recettes];
  if (tri === 'alpha') {
    return copie.sort((a, b) => (a.title || '').localeCompare(b.title || '', 'fr'));
  }
  if (tri === 'calories') {
    return copie.sort((a, b) => (a.nutrition?.calories ?? Infinity) - (b.nutrition?.calories ?? Infinity));
  }
  const total = (r: Recipe) => (r.prepTime || 0) + (r.cookTime || 0);
  return copie.sort((a, b) => total(a) - total(b));
}

export function appliquer(recettes: Recipe[], criteres: Criteres, favoris: string[]): Recipe[] {
  return trier(recettes.filter(r => correspond(r, criteres, favoris)), criteres.tri);
}

export interface Option { valeur: string; nombre: number }

/**
 * Les options d'une dimension, avec le nombre de recettes derrière chacune.
 *
 * Le compte se fait en appliquant tous les AUTRES filtres, jamais celui de
 * la dimension affichée. C'est la règle des facettes, et elle a une raison
 * précise : si on comptait en tenant compte du filtre courant, cocher
 * « Déjeuner » mettrait aussitôt « Dîner » à zéro, et la cliente croirait
 * qu'il n'existe pas de recette de dîner. Ici elle lit « Dîner 50 » et sait
 * ce qu'elle gagnerait en changeant d'avis.
 *
 * Une option à zéro reste affichée : la faire disparaître déplacerait les
 * autres sous le doigt entre le moment où on vise et le moment où on
 * touche. L'écran la grise, ce qui dit la même chose sans bouger.
 */
export function options(recettes: Recipe[], criteres: Criteres, favoris: string[],
                        dimension: Dimension): Option[] {
  const sansCelleLa: Criteres = { ...criteres, [dimension]: [] };
  const retenues = recettes.filter(r => correspond(r, sansCelleLa, favoris));

  const compte = new Map<string, number>();
  for (const r of recettes) for (const v of valeurs(r, dimension)) {
    if (!compte.has(v)) compte.set(v, 0);
  }
  for (const r of retenues) for (const v of valeurs(r, dimension)) {
    compte.set(v, (compte.get(v) || 0) + 1);
  }

  const rang = ORDRE[dimension];
  return [...compte.entries()]
    .map(([valeur, nombre]) => ({ valeur, nombre }))
    .sort((a, b) => {
      const ia = rang.indexOf(a.valeur), ib = rang.indexOf(b.valeur);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a.valeur.localeCompare(b.valeur, 'fr');
    });
}

/** Combien de recettes passeraient si on activait aussi cet interrupteur. */
export function compteInterrupteur(recettes: Recipe[], criteres: Criteres, favoris: string[],
                                   quoi: 'batchCooking' | 'aEmporter' | 'favorisSeuls'): number {
  return recettes.filter(r => correspond(r, { ...criteres, [quoi]: true }, favoris)).length;
}

/** Le nombre de filtres posés, pour la pastille du bouton. La recherche et le tri n'en sont pas. */
export function nombreActifs(criteres: Criteres): number {
  let n = 0;
  for (const d of Object.keys(ORDRE) as Dimension[]) n += criteres[d].length;
  if (criteres.batchCooking) n++;
  if (criteres.aEmporter) n++;
  if (criteres.favorisSeuls) n++;
  if (criteres.caloriesMax !== null) n++;
  return n;
}

/** Une case cochée se décoche : c'est le même geste qui met et qui enlève. */
export function basculer(criteres: Criteres, dimension: Dimension, valeur: string): Criteres {
  const avant = criteres[dimension];
  return {
    ...criteres,
    [dimension]: avant.includes(valeur)
      ? avant.filter(v => v !== valeur)
      : [...avant, valeur],
  };
}

/**
 * Tout ce qui est posé, à plat, pour la rangée d'étiquettes sous la barre.
 *
 * La cliente doit pouvoir retirer un filtre sans rouvrir le panneau où elle
 * l'a mis : sinon elle ne se souvient plus de ce qui réduit son résultat, et
 * le seul geste qui reste est « tout effacer ».
 */
export function actifs(criteres: Criteres): { cle: string; libelle: string; retirer: (c: Criteres) => Criteres }[] {
  const liste: { cle: string; libelle: string; retirer: (c: Criteres) => Criteres }[] = [];
  for (const d of Object.keys(ORDRE) as Dimension[]) {
    for (const v of criteres[d]) {
      liste.push({ cle: `${d}:${v}`, libelle: v, retirer: c => basculer(c, d, v) });
    }
  }
  if (criteres.favorisSeuls) liste.push({ cle: 'fav', libelle: 'Mes favoris', retirer: c => ({ ...c, favorisSeuls: false }) });
  if (criteres.batchCooking) liste.push({ cle: 'batch', libelle: 'Batch cooking', retirer: c => ({ ...c, batchCooking: false }) });
  if (criteres.aEmporter) liste.push({ cle: 'emporter', libelle: 'À emporter', retirer: c => ({ ...c, aEmporter: false }) });
  if (criteres.caloriesMax !== null) {
    liste.push({ cle: 'kcal', libelle: `Jusqu'à ${criteres.caloriesMax} kcal`, retirer: c => ({ ...c, caloriesMax: null }) });
  }
  return liste;
}

/*
  Les dimensions que seules les recettes v2 renseignent.

  Le temps n'en fait pas partie : il se recalcule. Les moments du repas, les
  régimes et la difficulté non plus : les 64 recettes les portent.
*/
const V2_SEULEMENT: Dimension[] = ['saisons', 'cuissons', 'themes', 'budgets'];

/**
 * Combien de recettes sont écartées faute d'information, et non faute de
 * convenir.
 *
 * Sans ce compte, cocher « Hiver » fait tomber le résultat de 64 à 6 sans
 * que rien ne l'explique, et la cliente en conclut que le catalogue est
 * pauvre. Il ne l'est pas : 42 recettes n'ont simplement pas encore de
 * saison renseignée. Le dire change le sens du chiffre.
 */
export function muettes(recettes: Recipe[], criteres: Criteres, favoris: string[]): number {
  const dimensionsActives = V2_SEULEMENT.filter(d => criteres[d].length > 0);
  const interrupteurs = criteres.batchCooking || criteres.aEmporter;
  if (dimensionsActives.length === 0 && !interrupteurs) return 0;

  const sansLesV2: Criteres = { ...criteres, batchCooking: false, aEmporter: false };
  for (const d of V2_SEULEMENT) sansLesV2[d] = [];

  /*
    Un bloc `filters` partiel ne vaut pas réponse.

    On renseigne la saison et la cuisson des recettes v1 sans connaître leur
    budget ni leur aptitude au batch cooking : le bloc existe alors, mais la
    clé manque. Tester la présence du bloc ferait croire que la recette a
    répondu « non » là où elle n'a rien dit.
  */
  const muette = (r: Recipe, quoi: 'batchCooking' | 'takeAway') =>
    typeof r.filters?.[quoi] !== 'boolean';

  return recettes.filter(r =>
    correspond(r, sansLesV2, favoris) &&
    (dimensionsActives.some(d => valeurs(r, d).length === 0) ||
     (criteres.batchCooking && muette(r, 'batchCooking')) ||
     (criteres.aEmporter && muette(r, 'takeAway'))),
  ).length;
}
