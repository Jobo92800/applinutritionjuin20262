/*
  Contrôles du rapprochement photo → recette : node tests/recettes/images.mjs

  Une erreur ici ne casse pas un écran : elle met la photo d'un poisson sur
  une compote. Personne ne le verrait avant une cliente, et il faudrait
  alors reprendre tout le lot à la main. C'est pour ça que ça se teste.
*/
import { indexerParReference, rapprocher } from '../../src/lib/imagesEnLot.ts';

const T = [];
const p = (n, r, d = '') => T.push([n, r, d]);

const RECETTES = [
  { id: 'a', title: 'Porridge', reference: 'REC-0003' },
  { id: 'b', title: 'Œufs brouillés', reference: 'REC-0004', image: 'deja.jpg' },
  { id: 'c', title: 'Compote', reference: 'REC-0022' },
  { id: 'd', title: 'Une recette v1 sans référence' },
];
const index = indexerParReference(RECETTES);

p('les recettes sans référence ne sont pas indexées', index.size === 3);

/* --- le cas qui doit marcher ------------------------------------------- */

const bon = rapprocher('REC-0003-porridge.jpg', index);
p('un nom qui porte la référence trouve sa recette',
  bon.recette?.id === 'a' && bon.probleme === '', JSON.stringify(bon));
p('la référence est remontée en capitales', bon.reference === 'REC-0003');

p('la casse du nom de fichier est ignorée',
  rapprocher('rec-0022-compote.JPG', index).recette?.id === 'c');
p('la référence peut être n\'importe où dans le nom',
  rapprocher('photo finale REC-0004 (retouchée).png', index).recette?.id === 'b');
p('un nom réduit à la référence marche aussi',
  rapprocher('REC-0003.jpg', index).recette?.id === 'a');

/* --- les cas qui doivent échouer, et le dire ---------------------------- */

const inconnue = rapprocher('REC-9999-fantome.jpg', index);
p('une référence absente ne rapproche rien', inconnue.recette === null);
p('et elle dit laquelle', inconnue.probleme.includes('REC-9999'));

const sansRef = rapprocher('photo-du-telephone.jpg', index);
p('un nom sans référence ne rapproche rien', sansRef.recette === null);
p('et il explique quoi écrire', sansRef.probleme.includes('REC-0003'));

/*
  Le piège : deux recettes dont la référence est préfixe l'une de l'autre.
  « REC-003 » ne doit pas attraper la recette « REC-0003 ».
*/
p('une référence plus courte n\'attrape pas une plus longue',
  rapprocher('REC-003-autre.jpg', index).recette === null);

/*
  L'autre piège : un numéro de version dans le nom. « REC-0003-v2.jpg » doit
  rester REC-0003, pas devenir autre chose.
*/
p('un suffixe de version ne change pas la référence',
  rapprocher('REC-0003-v2.jpg', index).reference === 'REC-0003');

/* --- ce que l'écran affiche comme avertissement ------------------------- */

p('on sait qu\'une photo en remplacera une autre',
  rapprocher('REC-0004.jpg', index).recette?.image === 'deja.jpg');
p('et qu\'une autre part de rien',
  rapprocher('REC-0003.jpg', index).recette?.image === undefined);

/* --- résultat ----------------------------------------------------------- */

let echecs = 0;
for (const [nom, ok, detail] of T) {
  if (!ok) echecs++;
  console.log(`${ok ? '  ok  ' : '  ÉCHEC'} ${nom}${detail && !ok ? ` — ${detail}` : ''}`);
}
console.log(`\n${T.length - echecs}/${T.length} contrôles passés.`);
process.exit(echecs ? 1 : 0);
