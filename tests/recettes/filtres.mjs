/*
  Contrôles du tri des recettes : node tests/recettes/filtres.mjs

  Ce que ces règles décident, c'est ce qu'une cliente voit. Une erreur ne
  casse pas d'écran : elle cache des recettes, et personne ne remarque une
  absence. D'où ce banc.

  Le catalogue d'essai reproduit la vraie difficulté : des recettes v2 qui
  portent saison, cuisson, thème et budget, et des recettes v1 qui n'en
  portent aucun.
*/
import {
  CRITERES_VIDES, trancheDeTemps, correspond, appliquer, options,
  nombreActifs, basculer, actifs, compteInterrupteur, muettes,
} from '../../src/lib/filtresRecettes.ts';

const T = [];
const p = (n, r, d = '') => T.push([n, r, d]);
const C = (sur = {}) => ({ ...CRITERES_VIDES, ...sur });

const v2 = (sur) => ({
  id: sur.id, title: sur.title, description: '', difficulty: 'facile',
  prepTime: sur.prepTime ?? 10, cookTime: sur.cookTime ?? 0,
  servings: 1, categories: sur.categories || [], dietaryPreferences: sur.prefs || [],
  ingredients: sur.ingredients || [], steps: [],
  nutrition: { calories: sur.kcal ?? 400, protein: 0, carbs: 0, fat: 0 },
  createdBy: '', createdAt: '', format: 'v2',
  filters: {
    exclusions: [], time: '', budget: sur.budget || '', batchCooking: !!sur.batch,
    takeAway: !!sur.emporter, seasons: sur.saisons || [],
    cookingModes: sur.cuissons || [], themes: sur.themes || [],
  },
});
const v1 = (sur) => {
  const r = v2(sur);
  delete r.filters;
  r.format = 'v1';
  return r;
};

const CATALOGUE = [
  v2({ id: 'a', title: 'Porridge d\'Avoine', categories: ['Petit-déjeuner'],
       prefs: ['Végétarien', 'Sans gluten'], kcal: 456, prepTime: 5, cookTime: 8,
       saisons: ['Hiver'], cuissons: ['Casserole'], themes: ['Transit'], budget: 'économique',
       batch: true, emporter: false, ingredients: [{ name: 'Flocons d\'avoine' }] }),
  v2({ id: 'b', title: 'Saumon et Riz Complet', categories: ['Déjeuner', 'Plat principal'],
       prefs: ['Sans gluten'], kcal: 518, prepTime: 10, cookTime: 35,
       saisons: ['Toute l\'année'], cuissons: ['Poêle'], themes: ['Oméga-3'], budget: 'plaisir',
       emporter: true, ingredients: [{ name: 'Saumon' }] }),
  v2({ id: 'c', title: 'Compote Pomme-Framboise', categories: ['Dessert', 'Collation'],
       prefs: ['Végan', 'Végétarien', 'Sans gluten'], kcal: 121, prepTime: 5, cookTime: 0,
       saisons: ['Été'], cuissons: ['Sans cuisson'], themes: ['Transit'], budget: 'économique',
       emporter: true, ingredients: [{ name: 'Pomme' }] }),
  v1({ id: 'd', title: 'Salade César', categories: ['Déjeuner'],
       prefs: ['Sans gluten'], kcal: 390, prepTime: 12, cookTime: 0,
       ingredients: [{ name: 'Poulet' }] }),
  v1({ id: 'e', title: 'Gratin Dauphinois', categories: ['Dîner'],
       prefs: ['Végétarien'], kcal: 620, prepTime: 20, cookTime: 45,
       ingredients: [{ name: 'Pomme de terre' }] }),
];
const ids = (rs) => rs.map(r => r.id).join('');
const FAV = ['b', 'e'];

/* --- la tranche de temps, recalculée pour tout le monde ------------------ */

p('5 + 8 minutes donnent Express', trancheDeTemps(CATALOGUE[0]) === 'Express');
p('10 + 35 donnent Plus de 30 min', trancheDeTemps(CATALOGUE[1]) === 'Plus de 30 min');
p('pile 15 minutes restent Express',
  trancheDeTemps({ prepTime: 15, cookTime: 0 }) === 'Express');
p('16 minutes basculent sur 30 min',
  trancheDeTemps({ prepTime: 16, cookTime: 0 }) === '30 min');
p('pile 30 minutes restent 30 min',
  trancheDeTemps({ prepTime: 30, cookTime: 0 }) === '30 min');
p('une recette v1 a quand même une tranche de temps',
  trancheDeTemps(CATALOGUE[3]) === 'Express' && CATALOGUE[3].filters === undefined);
p('le temps manquant ne fait pas planter', trancheDeTemps({}) === 'Express');

/* --- sans critère, on ne cache rien -------------------------------------- */

p('aucun filtre laisse tout passer',
  appliquer(CATALOGUE, C(), FAV).length === 5);
p('aucun filtre ne compte pour zéro', nombreActifs(C()) === 0);
p('et l\'ordre d\'origine est conservé',
  ids(appliquer(CATALOGUE, C(), FAV)) === 'abcde');

/* --- OU sur les moments, ET sur les régimes ------------------------------ */

p('deux moments cochés élargissent (OU)',
  ids(appliquer(CATALOGUE, C({ categories: ['Petit-déjeuner', 'Dîner'] }), FAV)) === 'ae');
p('deux régimes cochés restreignent (ET)',
  ids(appliquer(CATALOGUE, C({ preferences: ['Végan', 'Sans gluten'] }), FAV)) === 'c');
p('un régime seul garde tout ce qui le porte',
  ids(appliquer(CATALOGUE, C({ preferences: ['Sans gluten'] }), FAV)) === 'abcd');

/* --- le piège des recettes v1, celui qui compte -------------------------- */

p('un filtre de saison écarte les v1, qui ne disent rien',
  ids(appliquer(CATALOGUE, C({ saisons: ['Hiver'] }), FAV)) === 'a');
p('un filtre de temps, lui, garde les v1',
  ids(appliquer(CATALOGUE, C({ temps: ['Express'] }), FAV)) === 'acd');
p('Plus de 30 min attrape une v1 longue',
  ids(appliquer(CATALOGUE, C({ temps: ['Plus de 30 min'] }), FAV)) === 'be');
p('batch cooking ne prend pas une v1 pour un non',
  ids(appliquer(CATALOGUE, C({ batchCooking: true }), FAV)) === 'a');
p('à emporter non plus',
  ids(appliquer(CATALOGUE, C({ aEmporter: true }), FAV)) === 'bc');

/* --- la recherche --------------------------------------------------------- */

p('la recherche ignore les accents',
  ids(appliquer(CATALOGUE, C({ recherche: 'cesar' }), FAV)) === 'd');
p('elle ignore la casse',
  ids(appliquer(CATALOGUE, C({ recherche: 'PORRIDGE' }), FAV)) === 'a');
p('elle lit aussi les ingrédients',
  ids(appliquer(CATALOGUE, C({ recherche: 'saumon' }), FAV)) === 'b');
p('plusieurs mots doivent tous être présents',
  ids(appliquer(CATALOGUE, C({ recherche: 'compote pomme' }), FAV)) === 'c');
p('deux mots sans rapport ne rendent rien',
  appliquer(CATALOGUE, C({ recherche: 'compote saumon' }), FAV).length === 0);
p('les espaces seuls ne filtrent pas',
  appliquer(CATALOGUE, C({ recherche: '   ' }), FAV).length === 5);

/* --- favoris, calories, cumul -------------------------------------------- */

p('les favoris seuls ne gardent que les favoris',
  ids(appliquer(CATALOGUE, C({ favorisSeuls: true }), FAV)) === 'be');
p('le plafond de calories exclut au-dessus',
  ids(appliquer(CATALOGUE, C({ caloriesMax: 400 }), FAV)) === 'cd');
p('le plafond est inclusif à la valeur exacte',
  ids(appliquer(CATALOGUE, C({ caloriesMax: 456 }), FAV)) === 'acd');
p('les critères se cumulent',
  ids(appliquer(CATALOGUE, C({ preferences: ['Sans gluten'], temps: ['Express'],
                               caloriesMax: 460 }), FAV)) === 'acd');
p('un cumul impossible rend une liste vide, pas une erreur',
  appliquer(CATALOGUE, C({ saisons: ['Hiver'], preferences: ['Végan'] }), FAV).length === 0);

/* --- le tri ---------------------------------------------------------------- */

p('tri par calories, du plus léger au plus lourd',
  ids(appliquer(CATALOGUE, C({ tri: 'calories' }), FAV)) === 'cdabe');
/*
  Les temps totaux sont 13, 45, 5, 12 et 65 minutes : l'ordre attendu est
  c, d, a, b, e. Trier sur la seule préparation donnerait « acbde » — c'est
  ce que ce contrôle interdit.
*/
p('tri par temps total, pas par préparation seule',
  ids(appliquer(CATALOGUE, C({ tri: 'temps' }), FAV)) === 'cdabe');
/* Compote, Gratin, Porridge, Salade César, Saumon — « Salade » avant « Saumon ». */
p('tri alphabétique à la française',
  ids(appliquer(CATALOGUE, C({ tri: 'alpha' }), FAV)) === 'ceadb');
p('le tri ne change pas le nombre de résultats',
  appliquer(CATALOGUE, C({ tri: 'alpha' }), FAV).length === 5);

/* --- les compteurs d'options, et la règle des facettes -------------------- */

const opts = (d, c = C()) => Object.fromEntries(options(CATALOGUE, c, FAV, d).map(o => [o.valeur, o.nombre]));

p('sans filtre, chaque moment est compté',
  opts('categories')['Déjeuner'] === 2 && opts('categories')['Dîner'] === 1);
p('les options suivent l\'ordre du sens, pas de la fréquence',
  options(CATALOGUE, C(), FAV, 'categories')[0].valeur === 'Petit-déjeuner');

/*
  Le piège des facettes : en cochant « Déjeuner », le compteur de « Dîner »
  ne doit PAS tomber à zéro. Sinon la cliente croit qu'il n'existe aucune
  recette de dîner, alors qu'elle en verrait une en changeant d'avis.
*/
const avecDejeuner = opts('categories', C({ categories: ['Déjeuner'] }));
p('cocher un moment ne met pas les autres moments à zéro',
  avecDejeuner['Dîner'] === 1, JSON.stringify(avecDejeuner));
p('mais un filtre d\'une AUTRE dimension, lui, réduit les compteurs',
  opts('categories', C({ preferences: ['Végan'] }))['Dîner'] === 0);
p('une option qui ne mène nulle part reste listée, à zéro',
  'Dîner' in opts('categories', C({ preferences: ['Végan'] })));
p('le compteur d\'un interrupteur annonce son résultat',
  compteInterrupteur(CATALOGUE, C(), FAV, 'batchCooking') === 1 &&
  compteInterrupteur(CATALOGUE, C(), FAV, 'favorisSeuls') === 2);

/* --- poser et retirer ------------------------------------------------------ */

p('basculer ajoute', basculer(C(), 'saisons', 'Hiver').saisons.join() === 'Hiver');
p('et le même geste retire',
  basculer(basculer(C(), 'saisons', 'Hiver'), 'saisons', 'Hiver').saisons.length === 0);
p('basculer ne touche pas l\'objet d\'origine', (() => {
  const d = C(); basculer(d, 'saisons', 'Hiver'); return d.saisons.length === 0;
})());

const posés = C({ categories: ['Dîner'], preferences: ['Végan'], favorisSeuls: true, caloriesMax: 300 });
p('la pastille compte tout ce qui est posé', nombreActifs(posés) === 4);
p('ni la recherche ni le tri ne comptent comme filtre',
  nombreActifs(C({ recherche: 'pomme', tri: 'alpha' })) === 0);
p('les étiquettes listent chaque filtre posé', actifs(posés).length === 4);
p('une étiquette sait se retirer elle-même',
  actifs(posés).find(a => a.libelle === 'Végan').retirer(posés).preferences.length === 0);
p('l\'étiquette des calories dit le chiffre',
  actifs(posés).some(a => a.libelle === "Jusqu'à 300 kcal"));

/* --- ce qu'on dit quand le résultat s'effondre --------------------------- */

p('sans filtre v2, personne n\'est muet',
  muettes(CATALOGUE, C(), FAV) === 0);
p('un filtre de saison : les 2 recettes v1 sont écartées faute d\'information',
  muettes(CATALOGUE, C({ saisons: ['Hiver'] }), FAV) === 2);
p('un filtre de temps ne rend personne muet, puisqu\'il se recalcule',
  muettes(CATALOGUE, C({ temps: ['Express'] }), FAV) === 0);
p('on ne compte comme muettes que celles qui passent les AUTRES critères',
  muettes(CATALOGUE, C({ saisons: ['Hiver'], categories: ['Dîner'] }), FAV) === 1);
p('batch cooking rend les v1 muettes aussi',
  muettes(CATALOGUE, C({ batchCooking: true }), FAV) === 2);

/* --- résultat --------------------------------------------------------------- */

let echecs = 0;
for (const [nom, ok, detail] of T) {
  if (!ok) echecs++;
  console.log(`${ok ? '  ok  ' : '  ÉCHEC'} ${nom}${detail && !ok ? ` — ${detail}` : ''}`);
}
console.log(`\n${T.length - echecs}/${T.length} contrôles passés.`);
process.exit(echecs ? 1 : 0);
