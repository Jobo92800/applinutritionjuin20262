/*
  Contrôles des quatre questions du Palier : node tests/palier-questions/run.mjs

  CE QUI SE JOUE ICI, ce sont les quantités servies à chaque cliente.

  Le 18 décembre 2026, en comptant les profils en base : sur 207 clientes,
  171 avaient un profil ENTIÈREMENT VIDE et aucune n'avait de Palier fixé.
  Les replis calculent 1 650 kcal, à égale distance de P1 (1 500) et de P2
  (1 800) ; la règle « à égalité, le plus léger » tranche pour P1. Ces 171
  femmes voyaient donc les quantités du Palier le plus bas, par un hasard
  de calcul et non par une décision.

  La correction retenue n'est pas une moyenne posée en base : c'est de
  demander à chacune. Ces contrôles gardent les trois choses dont ça dépend
  — que l'écran s'ouvre pour les bonnes personnes, qu'on ne puisse pas le
  passer, et que le barème réponde à toutes les combinaisons possibles.
*/
import { readFileSync } from 'node:fs';

let passes = 0, echecs = 0;
const p = (quoi, vrai) => {
  if (vrai) { passes++; console.log('  ok  ', quoi); }
  else { echecs++; console.log('  ÉCHEC', quoi); }
};

const ecran = readFileSync(new URL('../../src/components/QuestionsDuPalier.tsx', import.meta.url), 'utf8');
const app = readFileSync(new URL('../../src/App.tsx', import.meta.url), 'utf8');
const auth = readFileSync(new URL('../../src/contexts/AuthContext.tsx', import.meta.url), 'utf8');

/* --- 1. On demande exactement ce qui sert au Palier --------------------- */
/*
  Ni plus ni moins. Un champ en moins et `profilRenseigne` reste faux : la
  cliente reverrait l'écran à chaque connexion. Un champ en plus (le poids,
  la taille, l'objectif) et on écraserait des mesures prises au centre.
*/
for (const champ of ['gender', 'age', 'activityLevel', 'metabolism']) {
  p(`la question « ${champ} » est posée`, new RegExp(`champ: '${champ}'`).test(ecran));
}
p('on ne demande ni le poids, ni la taille, ni l\'objectif',
  !/currentWeight|heightCm|weightGoal/.test(ecran));

/* --- 2. Aucune échappatoire -------------------------------------------- */
/*
  Les champs existent dans « Mon compte » depuis toujours ; 171 profils
  vides disent ce que vaut un champ qu'on peut ne pas remplir.
*/
/*
  Et on regarde le CODE, pas les commentaires : la première version de ce
  contrôle lisait le fichier entier et échouait sur le mot « passer » du
  commentaire qui explique justement pourquoi il n'y a pas de bouton.
*/
const sansCommentaires = ecran
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/^\s*\/\/.*$/gm, '');
p('aucun bouton pour passer',
  !/[Pp]asser|[Pp]lus tard|[Ii]gnorer|[Ff]ermer/.test(sansCommentaires));
p('les seules actions sont répondre et, à la fin, entrer dans l\'application',
  [...sansCommentaires.matchAll(/onClick=\{([^}]*)\}/g)]
    .every(([, quoi]) => /repondre|onFini/.test(quoi)));
p('ce n\'est pas une fenêtre posée sur l\'application, mais un écran plein',
  /fixed inset-0/.test(ecran) && /return <QuestionsDuPalier/.test(app));

/* --- 3. Elle s'ouvre pour les bonnes personnes -------------------------- */
p('le test porte sur le profil, pas sur le drapeau d\'accueil',
  /!profilRenseigne\(user\?\.profile\)/.test(app));
p('les thérapeutes et les admins ne sont pas interrogés',
  /role !== 'admin' && user\?\.role !== 'therapeute'/.test(app));
p('elle passe après le verrou d\'accès',
  app.indexOf('verrouiller(VERROU_ACCES') < app.indexOf('if (questionsDuPalier)'));
p('et elle ne double pas l\'accueil des nouvelles clientes',
  /!showOnboarding/.test(app));

/* --- 4. L'enregistrement n'écrase rien d'autre -------------------------- */
/*
  `completeOnboarding` écrit aussi le poids, la taille, l'objectif, ET crée
  une première pesée. Sur une cliente qui se pèse depuis des mois, ce serait
  une fausse pesée du jour.
*/
p('une fonction dédiée, pas completeOnboarding',
  /enregistrerLeProfilNutrition/.test(ecran) && !/completeOnboarding/.test(ecran));
p('elle n\'écrit que les quatre colonnes du Palier',
  /activity_level: reponses\.activityLevel/.test(auth)
  && !/enregistrerLeProfilNutrition[\s\S]{0,1400}weight_entries/.test(auth));
p('et ne touche pas au drapeau d\'accueil',
  !/enregistrerLeProfilNutrition[\s\S]{0,900}onboarding_complete/.test(auth));

/* --- 5. Un seul chiffre annoncé ----------------------------------------- */
/*
  La première version en donnait deux : les calories calculées, puis celles
  du Palier. Vu sur le banc d'aperçu : « vos besoins tournent autour de
  1 350 kcal. Vos menus sont calés sur ces quantités-là — environ 1 500 ».
*/
p('on n\'annonce que les calories du Palier',
  /environ \{kcal\} kcal par jour/.test(ecran) && !/caloriesJournalieres\(fini\)/.test(ecran));

/* --- 6. Le barème répond à toutes les réponses possibles ---------------- */
/*
  C'EST CE QUI REND L'ÉCRAN POSSIBLE SANS RIEN ATTENDRE DE PERSONNE. Si une
  seule combinaison tombait dans le repli, la cliente aurait répondu pour
  rien. Vérifié ici une par une, sur le vrai calcul.
*/
const { palierDeduit } = await import('../../src/lib/palierDuProfil.ts');
let combinaisons = 0, replis = 0;
const avertissement = console.warn;
console.warn = () => { replis++; };
for (const gender of ['femme', 'homme'])
  for (const age of ['18-30', '31-70', '71+'])
    for (const activityLevel of ['faible', 'moderee', 'elevee'])
      for (const metabolism of ['normal', 'ralentissement']) {
        combinaisons++;
        palierDeduit({ gender, age, activityLevel, metabolism });
      }
console.warn = avertissement;
p('les 36 combinaisons de réponses existent', combinaisons === 36);
p('et aucune ne tombe dans le repli du barème', replis === 0);

console.log(`\n${passes}/${passes + echecs} contrôles passés.`);
process.exit(echecs ? 1 : 0);
