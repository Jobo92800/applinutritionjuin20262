/*
  Le Palier d'une cliente, à partir de son profil.

  POURQUOI CE MODULE EXISTE
  Deux écrans ont besoin de la même réponse, et elle tient en trois étapes :
  lire les quatre champs du profil, en tirer les besoins journaliers, puis le
  Palier le plus proche — sauf si le centre en a posé un, qui l'emporte.

  L'écran des recettes fait ce calcul pour choisir les grammages ; l'écran
  d'administration le fait pour montrer à l'administratrice ce que la cliente
  reçoit aujourd'hui. Recopié des deux côtés, il dériverait : il suffirait
  qu'un repli change ici et pas là pour que la fiche annonce P2 à une cliente
  qui lit P3 dans ses recettes. Et ce désaccord ne se verrait pas — les deux
  écrans ne sont jamais ouverts en même temps.

  `palier.ts` reste sans aucun import, comme sa règle de calcul l'exige : ce
  module est le pont, pas la règle.
*/
/*
  Extensions `.ts` explicites : ce module est chargé tel quel par le banc
  d'essai, que Node exécute sans bundler. Même convention que
  `composerSemaine.ts`, et `allowImportingTsExtensions` la permet.
*/
import { getNutritionRecommendations, type NutritionProfile } from '../utils/nutritionCalculator.ts';
import { palierDeLaCliente, palierLePlusProche, type Palier } from './palier.ts';

/*
  Le profil tel qu'il arrive : rien n'est garanti.

  Une cliente créée en rattrapage depuis l'administration n'a pas encore
  répondu au questionnaire — ses quatre champs sont vides, et elle a pourtant
  des recettes à lire dès sa première connexion.
*/
export interface ProfilNutrition {
  gender?: string | null;
  age?: string | null;
  activityLevel?: string | null;
  metabolism?: string | null;
}

/*
  Les replis, à un seul endroit.

  Une femme de 31 à 70 ans, activité modérée, métabolisme normal : le profil
  le plus courant des clientes des centres.

  ATTENTION, écart connu et non tranché. Ces quatre valeurs mènent à
  1 650 kcal, donc à P1 — à égale distance de 1 500 et de 1 800, la règle
  « à égalité, le plus léger » choisit le plus léger. Mais `palier.ts`
  déclare `PALIER_PAR_DEFAUT = 'P2'` pour le cas « on ne sait rien d'elle ».
  Les deux chemins ne donnent donc pas le même Palier, et c'est celui-ci qui
  s'applique en vrai : `PALIER_PAR_DEFAUT` n'est atteint que si le calcul des
  besoins échoue, ce qui n'arrive pas.

  Conséquence : une cliente qui n'a pas rempli son questionnaire et dont
  personne n'a fixé le Palier reçoit les grammages de 1 500 kcal. C'est
  prudent, et c'est peut-être trop bas. La question est pour Flora ; en
  attendant, le centre peut poser le Palier à la main depuis la fiche
  cliente, ce qui est le vrai chemin.
*/
const REPLIS: NutritionProfile = {
  gender: 'femme',
  age: '31-70',
  activityLevel: 'moderee',
  metabolism: 'normal',
};

/** Les besoins journaliers en kcal, replis compris. */
export function caloriesJournalieres(profil: ProfilNutrition | null | undefined): number {
  const p = profil || {};
  return getNutritionRecommendations({
    gender: (p.gender as NutritionProfile['gender']) || REPLIS.gender,
    age: (p.age as NutritionProfile['age']) || REPLIS.age,
    activityLevel: (p.activityLevel as NutritionProfile['activityLevel']) || REPLIS.activityLevel,
    metabolism: (p.metabolism as NutritionProfile['metabolism']) || REPLIS.metabolism,
  }).dailyTargets.calories;
}

/** Le Palier que l'application déduirait, sans tenir compte de celui du centre. */
export function palierDeduit(profil: ProfilNutrition | null | undefined): Palier {
  return palierLePlusProche(caloriesJournalieres(profil));
}

/**
 * Le Palier qu'une cliente reçoit vraiment.
 *
 * Celui du centre l'emporte ; sinon, celui que ses besoins désignent.
 */
export function palierDuProfil(
  palierFixeEnCentre: string | null | undefined,
  profil: ProfilNutrition | null | undefined,
): Palier {
  return palierDeLaCliente(palierFixeEnCentre, caloriesJournalieres(profil));
}

/*
  Le profil est-il assez renseigné pour que le Palier déduit veuille dire
  quelque chose ?

  Sur un profil vide, `palierDeduit` répond quand même — par les replis. La
  réponse est utilisable (la cliente a bien des recettes), mais l'annoncer
  comme « son Palier » serait mentir : c'est le Palier de personne. L'écran
  d'administration a besoin de faire la différence pour choisir ses mots.
*/
export function profilRenseigne(profil: ProfilNutrition | null | undefined): boolean {
  const p = profil || {};
  return Boolean(p.gender && p.age && p.activityLevel && p.metabolism);
}
