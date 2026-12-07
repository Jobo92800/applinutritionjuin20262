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
