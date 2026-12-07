/*
  Contrôles de la visite guidée : node tests/visite/run.mjs

  Deux dangers, très différents, et aucun des deux ne casse un écran — ce
  qui est précisément le problème : ils se voient seulement sur le téléphone
  d'une cliente, c'est-à-dire trop tard.

  1. UNE BULLE HORS DE L'ÉCRAN. L'arithmétique de `placerBulle` se vérifie
     ici, sur des écrans de toutes tailles, y compris le cas limite d'une
     bulle plus grande que la fenêtre.

  2. UN ANCRAGE RENOMMÉ. La visite désigne les éléments par leur attribut
     `data-visite`. Le jour où quelqu'un retouche la liste de courses et
     déplace ce `data-visite="courses-generer"`, la visite continue de
     compiler, continue de se lancer, et éclaire le vide. D'où le contrôle
     croisé : on relit les sources et on compare les deux listes.
*/
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import {
  ETAPES, placerBulle, prochainIndex, sauterCetteEtape, MARGE, BORD, RAYON,
} from '../../src/lib/visiteGuidee.ts';

const T = [];
const p = (nom, resultat, detail = '') => T.push([nom, resultat, detail]);

/* ------------------------------------------------------------------ */
/* 1. Le placement de la bulle                                         */
/* ------------------------------------------------------------------ */

const rect = (haut, gauche, largeur, hauteur) => ({ haut, gauche, largeur, hauteur });
const TELEPHONE = { largeur: 375, hauteur: 667 };
const BUREAU = { largeur: 1440, hauteur: 900 };
const BULLE = { largeur: 340, hauteur: 220 };

/** La bulle tient-elle entièrement dans la fenêtre ? */
const dedans = (pos, fenetre, bulle) =>
  pos.haut >= 0
  && pos.gauche >= 0
  && pos.haut + bulle.hauteur <= fenetre.hauteur
  && pos.gauche + bulle.largeur <= fenetre.largeur;

{
  const pos = placerBulle(null, TELEPHONE, BULLE);
  p('sans cible, la bulle est centrée', pos.cote === 'centre' && pos.fleche === -1,
    JSON.stringify(pos));
  p('sans cible, la bulle tient dans l\'écran', dedans(pos, TELEPHONE, BULLE));
}

{
  // Une cible en haut : il y a toute la place dessous.
  const cible = rect(100, 40, 300, 80);
  const pos = placerBulle(cible, TELEPHONE, BULLE);
  p('cible en haut : la bulle se pose dessous', pos.cote === 'bas', JSON.stringify(pos));
  p('cible en haut : la bulle respecte la marge',
    pos.haut === cible.haut + cible.hauteur + MARGE, `haut=${pos.haut}`);
  p('cible en haut : la bulle tient dans l\'écran', dedans(pos, TELEPHONE, BULLE));
}

{
  // Une cible en bas : plus de place dessous, la bulle passe au-dessus.
  const cible = rect(560, 40, 300, 80);
  const pos = placerBulle(cible, TELEPHONE, BULLE);
  p('cible en bas : la bulle bascule au-dessus', pos.cote === 'haut', JSON.stringify(pos));
  p('cible en bas : la bulle ne recouvre pas la cible',
    pos.haut + BULLE.hauteur <= cible.haut, `bas de bulle=${pos.haut + BULLE.hauteur}, cible=${cible.haut}`);
  p('cible en bas : la bulle tient dans l\'écran', dedans(pos, TELEPHONE, BULLE));
}

{
  /*
    Le vrai cas de la bulle de message : un petit bouton collé au coin
    bas-droit. C'est le placement le plus hostile de toute la visite — la
    bulle doit remonter ET rentrer par la gauche.
  */
  const cible = rect(TELEPHONE.hauteur - 90, TELEPHONE.largeur - 90, 72, 72);
  const pos = placerBulle(cible, TELEPHONE, BULLE);
  p('coin bas-droit : la bulle tient dans l\'écran', dedans(pos, TELEPHONE, BULLE),
    JSON.stringify(pos));
  p('coin bas-droit : la flèche reste dans la bulle',
    pos.fleche >= RAYON && pos.fleche <= BULLE.largeur - RAYON, `fleche=${pos.fleche}`);
}

{
  // Une cible qui occupe presque tout l'écran : aucun côté ne tient.
  const cible = rect(20, 10, 355, 620);
  const pos = placerBulle(cible, TELEPHONE, BULLE);
  p('cible géante : la bulle tient quand même dans l\'écran', dedans(pos, TELEPHONE, BULLE),
    JSON.stringify(pos));
}

{
  // Une bulle plus grande que la fenêtre : on colle au bord, sans nombre fou.
  const grosse = { largeur: 500, hauteur: 800 };
  const pos = placerBulle(rect(100, 100, 100, 100), TELEPHONE, grosse);
  p('bulle plus grande que l\'écran : collée au bord, pas de valeur négative',
    pos.haut === BORD && pos.gauche === BORD, JSON.stringify(pos));
}

{
  // Sur un grand écran, la flèche doit viser le centre de la cible.
  const cible = rect(300, 600, 200, 60);
  const pos = placerBulle(cible, BUREAU, BULLE);
  const centreCible = cible.gauche + cible.largeur / 2;
  p('la flèche vise le centre de la cible',
    Math.abs(pos.gauche + pos.fleche - centreCible) < 0.01,
    `flèche à ${pos.gauche + pos.fleche}, centre à ${centreCible}`);
}

{
  // Un balayage : aucune position de cible ne doit sortir la bulle.
  let fautes = 0;
  for (const fenetre of [TELEPHONE, BUREAU, { largeur: 768, hauteur: 1024 }]) {
    for (let y = -40; y < fenetre.hauteur + 40; y += 17) {
      for (let x = -40; x < fenetre.largeur + 40; x += 23) {
        for (const [l, h] of [[40, 40], [300, 90], [200, 400]]) {
          const pos = placerBulle(rect(y, x, l, h), fenetre, BULLE);
          if (!dedans(pos, fenetre, BULLE)) fautes++;
          if (pos.fleche < RAYON || pos.fleche > BULLE.largeur - RAYON) fautes++;
        }
      }
    }
  }
  p('balayage de toutes les positions de cible : la bulle ne sort jamais',
    fautes === 0, `${fautes} fautes`);
}

/* ------------------------------------------------------------------ */
/* 2. L'avance dans le scénario                                        */
/* ------------------------------------------------------------------ */

p('avancer depuis la première étape', prochainIndex(0, 1) === 1);
p('reculer depuis la première étape ne mène nulle part', prochainIndex(0, -1) === null);
p('avancer depuis la dernière étape termine la visite',
  prochainIndex(ETAPES.length - 1, 1) === null);

const etapeObligatoire = { id: 'x', page: null, cible: 'quelque-chose', titre: 't', texte: 'x' };
const etapeFacultative = { ...etapeObligatoire, facultative: true };
const etapeSansCible = { id: 'y', page: null, cible: null, titre: 't', texte: 'x', facultative: true };

p('une étape obligatoire se montre même sans sa cible',
  sauterCetteEtape(etapeObligatoire, false) === false);
p('une étape facultative se saute si sa cible est absente',
  sauterCetteEtape(etapeFacultative, false) === true);
p('une étape facultative se montre si sa cible est là',
  sauterCetteEtape(etapeFacultative, true) === false);
p('une étape sans cible ne se saute jamais',
  sauterCetteEtape(etapeSansCible, false) === false);

/* ------------------------------------------------------------------ */
/* 3. Le scénario lui-même                                             */
/* ------------------------------------------------------------------ */

const ids = ETAPES.map(e => e.id);
p('les identifiants d\'étape sont uniques', new Set(ids).size === ids.length);
p('la visite tient en une dizaine d\'étapes', ETAPES.length >= 8 && ETAPES.length <= 16,
  `${ETAPES.length} étapes`);
p('la première étape accueille sans rien désigner',
  ETAPES[0].cible === null && ETAPES[0].page === 'dashboard');

/* Les pages, telles que App.tsx les connaît. */
const PAGES = ['dashboard', 'recipes', 'podcasts', 'profil', 'calendar', 'shopping',
  'progress', 'account', 'aide', 'admin'];
const pagesInconnues = ETAPES.filter(e => e.page && !PAGES.includes(e.page)).map(e => e.id);
p('chaque étape ouvre une page qui existe', pagesInconnues.length === 0,
  pagesInconnues.join(', '));

p('aucune étape n\'emmène dans l\'administration',
  ETAPES.every(e => e.page !== 'admin'));

const tropLongues = ETAPES.filter(e => e.texte.length > 220).map(e => `${e.id} (${e.texte.length})`);
p('chaque explication tient en deux ou trois phrases', tropLongues.length === 0,
  tropLongues.join(', '));

const vides = ETAPES.filter(e => !e.titre.trim() || !e.texte.trim()).map(e => e.id);
p('aucune étape muette', vides.length === 0, vides.join(', '));

/*
  Les clics étant neutralisés pendant la visite, aucun texte ne doit demander
  un geste : « appuyez ici » sur un bouton qui ne répond pas fait croire que
  l'application est cassée.
*/
const IMPERATIFS = /\b(appuyez|cliquez|tapez|touchez|choisissez|cochez|entrez|dites|ouvrez|allez|glissez|sélectionnez)\b/i;
/*
  « Vous écrivez à votre centre » est un indicatif : il décrit, il ne commande
  pas. On retire donc les « vous + verbe » avant de chercher l'impératif,
  sans quoi le contrôle refuserait des phrases parfaitement justes.
*/
const quiDemandent = ETAPES
  .filter(e => IMPERATIFS.test(e.texte.replace(/\bvous\s+\S+/gi, '')))
  .map(e => e.id);
p('aucune étape ne demande un geste qui ne répondrait pas',
  quiDemandent.length === 0, quiDemandent.join(', '));

/* ------------------------------------------------------------------ */
/* 4. Le contrôle croisé des ancrages                                  */
/* ------------------------------------------------------------------ */

const sources = [];
const parcourir = (dossier) => {
  for (const nom of readdirSync(dossier)) {
    const chemin = join(dossier, nom);
    if (statSync(chemin).isDirectory()) parcourir(chemin);
    else if (/\.(tsx|ts)$/.test(nom)) sources.push(chemin);
  }
};
parcourir('src');

const poses = new Set();
for (const chemin of sources) {
  // On ne compte que les ancrages posés sur un élément, pas ceux que la
  // visite elle-même lit dans ses sélecteurs.
  if (chemin.endsWith('components/VisiteGuidee.tsx')) continue;
  const texte = readFileSync(chemin, 'utf8');
  for (const m of texte.matchAll(/data-visite="([^"]+)"/g)) poses.add(m[1]);
}

const demandees = ETAPES.map(e => e.cible).filter(Boolean);
const manquants = demandees.filter(c => !poses.has(c));
p('chaque étape désigne un ancrage qui existe dans le code',
  manquants.length === 0, manquants.length ? `absents : ${manquants.join(', ')}` : '');

const orphelins = [...poses].filter(c => !demandees.includes(c));
p('aucun ancrage posé pour rien', orphelins.length === 0,
  orphelins.length ? `inutilisés : ${orphelins.join(', ')}` : '');

/* ------------------------------------------------------------------ */

let echecs = 0;
for (const [nom, ok, detail] of T) {
  if (!ok) echecs++;
  console.log(`${ok ? '  ok  ' : ' ÉCHEC'} ${nom}${detail && !ok ? ` — ${detail}` : ''}`);
}
console.log(`\n${T.length - echecs}/${T.length} contrôles passés`);
process.exit(echecs === 0 ? 0 : 1);
