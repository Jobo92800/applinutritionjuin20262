/*
  Contrôles du format v2 des recettes : node tests/recettes/run.mjs

  Aucune connexion à Supabase. On vérifie les deux règles qui décident de ce
  qu'une cliente voit dans son assiette :

   1. à quel Palier elle appartient ;
   2. ce que la recette devient une fois projetée sur ce Palier, puisque tous
      les anciens écrans lisent cette projection et pas les Paliers.

  Une erreur ici ne casse pas un écran : elle affiche à une cliente les
  quantités de quelqu'un d'autre. C'est pour ça que ça se teste.
*/
import {
  CALORIES_DU_PALIER, PALIER_PAR_DEFAUT,
  palierLePlusProche, palierDeLaCliente,
  contenuDuPalier, nutritionHeritee, ingredientsHerites,
} from '../../src/lib/palier.ts';
import {
  caloriesJournalieres, palierDeduit, palierDuProfil, profilRenseigne,
} from '../../src/lib/palierDuProfil.ts';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const T = [];
const p = (n, r, d = '') => T.push([n, r, d]);

/* --- 1. le Palier de la cliente ---------------------------------------- */

p('1 500 kcal donnent P1', palierLePlusProche(1500) === 'P1');
p('1 800 kcal donnent P2', palierLePlusProche(1800) === 'P2');
p('2 300 kcal donnent P3', palierLePlusProche(2300) === 'P3');
p('3 000 kcal donnent P4', palierLePlusProche(3000) === 'P4');

p('1 700 kcal penchent vers P2', palierLePlusProche(1700) === 'P2');
p('2 000 kcal penchent vers P2', palierLePlusProche(2000) === 'P2');
p('au-delà de P4 on reste à P4', palierLePlusProche(5000) === 'P4');
p('en deçà de P1 on reste à P1', palierLePlusProche(900) === 'P1');

/* À égalité, le plus léger : proposer un peu moins vaut mieux que l'inverse. */
const milieu = (CALORIES_DU_PALIER.P1 + CALORIES_DU_PALIER.P2) / 2;
p('à égalité entre deux Paliers, le plus léger gagne', palierLePlusProche(milieu) === 'P1',
  `${milieu} kcal`);

p('sans besoins connus, le Palier par défaut', palierLePlusProche(0) === PALIER_PAR_DEFAUT);
p('besoins absurdes, le Palier par défaut', palierLePlusProche(-200) === PALIER_PAR_DEFAUT);

p('le Palier fixé en centre l\'emporte', palierDeLaCliente('P4', 1500) === 'P4');
p('un Palier vide se déduit des besoins', palierDeLaCliente(null, 2300) === 'P3');
p('un Palier inconnu est ignoré', palierDeLaCliente('P9', 2300) === 'P3');
p('un Palier vide ET pas de besoins', palierDeLaCliente(undefined, 0) === PALIER_PAR_DEFAUT);

/* --- 1 bis. le Palier depuis le profil de la cliente -------------------- */

/*
  Ce qui se joue ici : deux écrans lisent ce module, et ils doivent répondre
  la même chose. L'écran des recettes choisit les grammages avec, et la fiche
  d'administration annonce à l'administratrice le Palier que la cliente
  reçoit. Un désaccord entre les deux ne se verrait pas — ils ne sont jamais
  ouverts ensemble.
*/
const PROFIL_COURANT = { gender: 'femme', age: '31-70', activityLevel: 'moderee', metabolism: 'normal' };

p('un profil vide retombe sur le profil le plus courant',
  caloriesJournalieres(null) === caloriesJournalieres(PROFIL_COURANT),
  `${caloriesJournalieres(null)} contre ${caloriesJournalieres(PROFIL_COURANT)}`);

/*
  Le repli donne P1, PAS `PALIER_PAR_DEFAUT` (P2). Écart mesuré, pas voulu :
  le profil de repli vaut 1 650 kcal, à égale distance de 1 500 et de 1 800,
  et la règle « à égalité, le plus léger » tranche pour P1.

  Ce contrôle fixe ce que le code FAIT, pour qu'un changement se voie. Il ne
  dit pas que c'est juste : une cliente sans questionnaire et sans Palier
  posé en centre reçoit aujourd'hui les grammages de 1 500 kcal. Arbitrage
  attendu de Flora. Si elle tranche pour 1 800, c'est ce contrôle qui dira
  que le changement a bien porté.
*/
p('le repli donne P1 — 1 650 kcal, à égalité, le plus léger gagne',
  palierDeduit(null) === 'P1' && caloriesJournalieres(null) === 1650,
  `${palierDeduit(null)} à ${caloriesJournalieres(null)} kcal`);

p('et ce P1 n\'est pas PALIER_PAR_DEFAUT : les deux chemins divergent',
  PALIER_PAR_DEFAUT === 'P2' && palierDeduit(null) !== PALIER_PAR_DEFAUT);

p('un champ manquant ne fait pas tomber le calcul',
  palierDeduit({ gender: 'homme' }) !== undefined);

p('le Palier posé en centre passe devant le déduit',
  palierDuProfil('P4', PROFIL_COURANT) === 'P4'
  && palierDeduit(PROFIL_COURANT) !== 'P4');

p('un Palier posé qui n\'existe pas est ignoré, pas obéi',
  palierDuProfil('P9', PROFIL_COURANT) === palierDeduit(PROFIL_COURANT));

p('null et chaîne vide valent « aucun Palier posé »',
  palierDuProfil(null, PROFIL_COURANT) === palierDeduit(PROFIL_COURANT)
  && palierDuProfil('', PROFIL_COURANT) === palierDeduit(PROFIL_COURANT));

p('un profil complet est reconnu comme renseigné',
  profilRenseigne(PROFIL_COURANT) === true);

p('un profil incomplet ne l\'est pas — l\'écran doit pouvoir le dire',
  profilRenseigne({ gender: 'femme', age: '31-70' }) === false
  && profilRenseigne(null) === false);

/*
  Un homme actif a besoin de plus qu'une femme sédentaire, et son Palier doit
  suivre. Un module qui rendrait le même Palier pour tout le monde passerait
  tous les contrôles ci-dessus sans rien calculer.
*/
const leger = palierDeduit({ gender: 'femme', age: '71+', activityLevel: 'faible', metabolism: 'ralentissement' });
const lourd = palierDeduit({ gender: 'homme', age: '18-30', activityLevel: 'elevee', metabolism: 'normal' });
p('le profil le plus léger et le plus lourd ne tombent pas au même Palier',
  CALORIES_DU_PALIER[leger] < CALORIES_DU_PALIER[lourd], `${leger} contre ${lourd}`);

/* --- 2. la projection sur un Palier ------------------------------------- */

const ICI = dirname(fileURLToPath(import.meta.url));
const essais = JSON.parse(readFileSync(join(ICI, 'recettes-essai.json'), 'utf8'));
const veloute = essais[0];

p('le jeu d\'essai porte bien ses 4 Paliers',
  ['P1', 'P2', 'P3', 'P4'].every((x) => veloute.tiers[x]));

/* Les kcal annoncées par Flora, Palier par Palier. */
for (const [palier, attendu] of [['P1', 118], ['P2', 141], ['P3', 178], ['P4', 238]]) {
  const n = nutritionHeritee(contenuDuPalier(veloute.tiers, palier).nutrition);
  p(`${palier} projette ${attendu} kcal`, n.calories === attendu, `obtenu ${n.calories}`);
}

/* Deux Paliers ne donnent pas les mêmes quantités : c'est tout l'objet. */
const g = (palier, nom) =>
  contenuDuPalier(veloute.tiers, palier).ingredients.find((i) => i.name === nom)?.grams;
p('les grammages changent d\'un Palier à l\'autre',
  g('P1', 'Potimarron') === 150 && g('P4', 'Potimarron') === 250);

/* Un Palier absent ne doit pas rendre un écran blanc. */
const ampute = { P3: veloute.tiers.P3 };
p('un Palier manquant se replie sur un autre',
  contenuDuPalier(ampute, 'P1').ingredients.length > 0);
p('des Paliers vides ne jettent pas',
  contenuDuPalier(null, 'P2').ingredients.length === 0 &&
  contenuDuPalier(undefined, 'P2').nutrition.kcal === 0);

/* --- 3. les ingrédients tels que les anciens écrans les lisent ---------- */

const herites = ingredientsHerites(contenuDuPalier(veloute.tiers, 'P2').ingredients);
const potimarron = herites.find((i) => i.name === 'Potimarron');

p('le poids pesé devient la quantité, en grammes',
  potimarron.quantity === 150 && potimarron.unit === 'g');
p('le rayon v2 passe tel quel en catégorie',
  potimarron.category === 'fruits-legumes');

/*
  La liste de courses additionne sur le nom : il doit rester propre. Un nom
  qui emporte son équivalent ménager (« Potimarron (1 belle tranche) ») créerait
  une ligne de courses par Palier et par formulation.
*/
p('le nom ne contient pas l\'équivalent ménager',
  herites.every((i) => !i.name.includes('(')));
p('l\'équivalent ménager est à côté, pas perdu',
  potimarron.household === '1 belle tranche');

/*
  L'ÉTAT DE PESÉE (décision de Flora du 14 décembre 2026). 60 g de riz cru
  et 60 g de riz cuit ne sont pas la même chose : l'un donne trois fois
  l'autre dans l'assiette, et les calories de la recette sont calculées sur
  l'état indiqué. Sans la mention, une cliente qui pèse son riz déjà cuit
  mange un tiers de ce qui était prévu, et ne comprend pas pourquoi sa
  courbe ne bouge pas.
*/
p('l\'état dans lequel on pèse arrive jusqu\'à l\'écran',
  potimarron.etat === 'cru');
p('et chaque ingrédient en porte un',
  herites.every((i) => typeof i.etat === 'string' && i.etat.length > 0));

/*
  MAIS PAS DANS LE NOM, et donc pas dans la liste de courses : on y achète
  du riz, pas du riz cru. Le nom reste la clé d'addition.
*/
p('l\'état ne contamine pas le nom',
  herites.every((i) => !/\b(cru|cuit|sec)\b/i.test(i.name)));

const curcuma = herites.find((i) => i.name === 'Curcuma');
p('le lien partenaire survit à la projection',
  curcuma.partner?.brand === 'Amoseeds');
p('un ingrédient sans partenaire n\'en invente pas',
  potimarron.partner === null);

/* --- 4. le contrôle des macros, sur le jeu d'essai ---------------------- */

for (const recette of essais) {
  for (const palier of ['P1', 'P2', 'P3', 'P4']) {
    const n = recette.tiers[palier].nutrition;
    const attendu = n.protein * 4 + n.carbs * 4 + n.fat * 9 + n.fibre * 2;
    const ecart = Math.abs(attendu - n.kcal) / n.kcal;
    p(`${recette.title.slice(0, 28)}… ${palier} : macros cohérentes`,
      ecart <= 0.05, `${(ecart * 100).toFixed(1)} %`);
  }
}

/* --- résultat ----------------------------------------------------------- */

let echecs = 0;
for (const [nom, ok, detail] of T) {
  if (!ok) echecs++;
  console.log(`${ok ? '  ok  ' : '  ÉCHEC'} ${nom}${detail && !ok ? ` — ${detail}` : ''}`);
}
console.log(`\n${T.length - echecs}/${T.length} contrôles passés.`);
process.exit(echecs ? 1 : 0);
