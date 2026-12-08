/*
  Contrôles de la règle d'accès : node tests/acces/run.mjs

  Ce qui se joue ici n'est pas un écran de travers, c'est de l'argent et de la
  confiance. Les deux fautes possibles sont symétriques et toutes les deux
  graves :

    - FERMER À UNE CLIENTE QUI A PAYÉ. Elle a prélevé 4,99 €, elle ouvre
      l'application, et on lui demande de s'abonner. C'est un appel au centre,
      et c'est mérité.

    - OUVRIR À QUI N'A RIEN PAYÉ. Moins visible, plus durable : personne ne
      signale qu'on lui offre quelque chose.

  Ces contrôles tournent sans base, sans réseau et sans navigateur, parce que
  `src/lib/acces.ts` n'importe rien — et le dernier contrôle du fichier vérifie
  que cela reste vrai.

  Deux tests portent le nom des deux bugs que l'architecture à deux colonnes
  rend impossibles. Ils ne servent pas à prouver qu'ils sont corrigés
  aujourd'hui : ils serviront le jour où quelqu'un voudra « simplifier » en
  réunissant les deux droits dans une seule colonne.
*/
import { readFileSync } from 'node:fs';
import {
  accesOuvert, sourceDeLAcces, finDAcces, finDeLaCure, finDeLAbonnement,
  finDeLAbonnementAvecGrace, joursAvantLaFin, nouvelleFinDAbonnement,
  GRACE_ABONNEMENT_JOURS,
} from '../../src/lib/acces.ts';

const T = [];
const p = (nom, resultat, detail = '') => T.push([nom, resultat, detail]);

/* Un instant de référence fixe : une règle qui dépend de l'heure qu'il est
   ne se teste pas deux fois de la même façon. */
const MAINTENANT = new Date('2026-12-08T10:00:00.000Z');
const JOUR = 24 * 60 * 60 * 1000;
const dans = (jours) => new Date(MAINTENANT.getTime() + jours * JOUR).toISOString();
const ilYA = (jours) => dans(-jours);

/* ------------------------------------------------------------------ */
/* 1. Les cas simples                                                  */
/* ------------------------------------------------------------------ */

p('aucun droit : fermé',
  accesOuvert({ role: 'user' }, MAINTENANT) === false);

p('aucun droit : aucune source',
  sourceDeLAcces({ role: 'user' }, MAINTENANT) === null);

p('cure en cours : ouvert, et c\'est la cure qui ouvre',
  accesOuvert({ acces_cure_jusqu_au: dans(30) }, MAINTENANT) === true
  && sourceDeLAcces({ acces_cure_jusqu_au: dans(30) }, MAINTENANT) === 'cure');

p('abonnement en cours : ouvert, et c\'est l\'abonnement qui ouvre',
  accesOuvert({ acces_abonnement_jusqu_au: dans(12) }, MAINTENANT) === true
  && sourceDeLAcces({ acces_abonnement_jusqu_au: dans(12) }, MAINTENANT) === 'abonnement');

p('cure terminée, rien d\'autre : fermé',
  accesOuvert({ acces_cure_jusqu_au: ilYA(1) }, MAINTENANT) === false);

/* ------------------------------------------------------------------ */
/* 2. Les deux droits ensemble : le plus généreux gagne                */
/* ------------------------------------------------------------------ */

{
  const cureLoin = { acces_cure_jusqu_au: dans(60), acces_abonnement_jusqu_au: dans(10) };
  const abonnementLoin = { acces_cure_jusqu_au: dans(10), acces_abonnement_jusqu_au: dans(60) };
  p('la plus lointaine des deux dates décide (cure devant)',
    finDAcces(cureLoin).getTime() === new Date(dans(60)).getTime());
  p('la plus lointaine des deux dates décide (abonnement devant)',
    Math.abs(finDAcces(abonnementLoin).getTime() - new Date(dans(60)).getTime())
      === GRACE_ABONNEMENT_JOURS * JOUR);
  p('quand les deux courent, on nomme l\'abonnement — celui qu\'elle paie',
    sourceDeLAcces(cureLoin, MAINTENANT) === 'abonnement');
}

/*
  BUG N°1 — « elle s'abonne au cinquième mois d'une cure de six, et le jour où
  la cure se termine on lui coupe un abonnement qu'elle paie ».
*/
{
  /* Sa cure finit dans trente jours ; elle s'est abonnée, et son premier mois
     payé court jusqu'au soixantième. */
  const elle = { acces_cure_jusqu_au: dans(30), acces_abonnement_jusqu_au: dans(60) };
  const apresLaCure = new Date(MAINTENANT.getTime() + 31 * JOUR);
  p('BUG 1 : la fin de la cure ne coupe pas un abonnement en cours',
    accesOuvert(elle, apresLaCure) === true
    && sourceDeLAcces(elle, apresLaCure) === 'abonnement');
}

/*
  BUG N°2 — « elle finit sa cure, s'abonne, le centre lui ouvre une cure
  supplémentaire, et on écrase la date de l'abonnement : elle paie dans le
  vide ». Ici, écrire la cure ne peut pas toucher l'abonnement : ce sont deux
  champs. Le contrôle fixe cette séparation.
*/
{
  const avant = { acces_abonnement_jusqu_au: dans(20) };
  const apres = { ...avant, acces_cure_jusqu_au: dans(90) };
  p('BUG 2 : ouvrir une cure ne touche pas la date de l\'abonnement',
    finDeLAbonnement(apres).getTime() === finDeLAbonnement(avant).getTime());
  /* Et on ne lui dit pas « compris dans votre cure » pendant qu'on la
     prélève : la source nommée reste son abonnement. */
  p('BUG 2 : son abonnement reste nommé comme tel pendant la cure',
    sourceDeLAcces(apres, MAINTENANT) === 'abonnement');
}

/* ------------------------------------------------------------------ */
/* 3. Les administrateurs ne se verrouillent pas dehors                */
/* ------------------------------------------------------------------ */

p('un administrateur sans aucune date garde l\'accès',
  accesOuvert({ role: 'admin' }, MAINTENANT) === true
  && sourceDeLAcces({ role: 'admin' }, MAINTENANT) === 'admin');

p('un administrateur dont tout a expiré garde l\'accès',
  accesOuvert({ role: 'admin', acces_cure_jusqu_au: ilYA(400) }, MAINTENANT) === true);

p('un administrateur n\'a pas d\'échéance (ce n\'est pas une échéance infinie)',
  finDAcces({ role: 'admin' }) === null
  && joursAvantLaFin({ role: 'admin' }, MAINTENANT) === null);

/* ------------------------------------------------------------------ */
/* 4. Les jours de grâce                                               */
/* ------------------------------------------------------------------ */

p('abonnement échu hier : encore ouvert, les relances de carte ont le temps',
  accesOuvert({ acces_abonnement_jusqu_au: ilYA(1) }, MAINTENANT) === true);

p(`abonnement échu depuis plus de ${GRACE_ABONNEMENT_JOURS} jours : fermé`,
  accesOuvert({ acces_abonnement_jusqu_au: ilYA(GRACE_ABONNEMENT_JOURS + 1) }, MAINTENANT) === false);

p('la grâce ne s\'applique pas à la cure : échue hier, c\'est fermé',
  accesOuvert({ acces_cure_jusqu_au: ilYA(1) }, MAINTENANT) === false);

p('ce qu\'on affiche n\'inclut pas la grâce (une tolérance n\'est pas une promesse)',
  finDeLAbonnementAvecGrace({ acces_abonnement_jusqu_au: dans(10) }).getTime()
    - finDeLAbonnement({ acces_abonnement_jusqu_au: dans(10) }).getTime()
    === GRACE_ABONNEMENT_JOURS * JOUR);

p('la grâce reste dans des bornes raisonnables',
  GRACE_ABONNEMENT_JOURS > 0 && GRACE_ABONNEMENT_JOURS <= 14,
  `valeur : ${GRACE_ABONNEMENT_JOURS}`);

/* ------------------------------------------------------------------ */
/* 5. La frontière exacte, et les fuseaux horaires                     */
/* ------------------------------------------------------------------ */

{
  const fin = '2026-12-31T23:00:00.000Z';
  const droits = { acces_cure_jusqu_au: fin };
  p('une milliseconde avant la fin : ouvert',
    accesOuvert(droits, new Date(new Date(fin).getTime() - 1)) === true);
  p('à l\'instant exact de la fin : fermé',
    accesOuvert(droits, new Date(fin)) === false);
}

{
  /* Minuit heure de Paris le 1er janvier, écrit des deux façons. */
  const parisien = { acces_cure_jusqu_au: '2027-01-01T00:00:00+01:00' };
  const universel = { acces_cure_jusqu_au: '2026-12-31T23:00:00.000Z' };
  p('la même date dans deux fuseaux donne le même verdict',
    finDeLaCure(parisien).getTime() === finDeLaCure(universel).getTime());
}

/* ------------------------------------------------------------------ */
/* 6. Les données abîmées n'ouvrent jamais, et ne cassent jamais       */
/* ------------------------------------------------------------------ */

const ABIMES = [
  ['profil absent', null],
  ['profil vide', {}],
  ['colonnes absentes', { role: 'user' }],
  ['date nulle', { acces_abonnement_jusqu_au: null }],
  ['chaîne vide', { acces_abonnement_jusqu_au: '' }],
  ['texte', { acces_abonnement_jusqu_au: 'bientôt' }],
  ['nombre', { acces_cure_jusqu_au: 0 }],
  ['date invalide', { acces_cure_jusqu_au: new Date('pas une date') }],
  ['les deux abîmées', { acces_cure_jusqu_au: 'x', acces_abonnement_jusqu_au: {} }],
];

let abimesOk = true;
let abimesDetail = '';
for (const [nom, droits] of ABIMES) {
  try {
    if (accesOuvert(droits, MAINTENANT) !== false) {
      abimesOk = false;
      abimesDetail = `${nom} ouvre l'accès`;
    }
    sourceDeLAcces(droits, MAINTENANT);
    finDAcces(droits);
    joursAvantLaFin(droits, MAINTENANT);
  } catch (e) {
    abimesOk = false;
    abimesDetail = `${nom} lève une exception : ${e.message}`;
  }
}
p('aucune donnée abîmée n\'ouvre l\'accès ni ne lève d\'exception', abimesOk, abimesDetail);

/* ------------------------------------------------------------------ */
/* 7. Les jours restants                                               */
/* ------------------------------------------------------------------ */

p('sept jours avant la fin de cure : 7',
  joursAvantLaFin({ acces_cure_jusqu_au: dans(7) }, MAINTENANT) === 7);

p('il reste six heures : 1 jour, pas 0',
  joursAvantLaFin({ acces_cure_jusqu_au: dans(0.25) }, MAINTENANT) === 1);

p('c\'est passé : zéro ou négatif',
  joursAvantLaFin({ acces_cure_jusqu_au: ilYA(5) }, MAINTENANT) <= 0);

p('aucune date : null, et non zéro',
  joursAvantLaFin({ role: 'user' }, MAINTENANT) === null);

/* ------------------------------------------------------------------ */
/* 8. Le garde-fou du webhook : ne jamais raccourcir par accident      */
/* ------------------------------------------------------------------ */

p('premier paiement : la date reçue s\'installe',
  nouvelleFinDAbonnement(null, dans(30)).getTime() === new Date(dans(30)).getTime());

p('un vieil événement rejoué ne raccourcit pas l\'accès',
  nouvelleFinDAbonnement(dans(30), dans(1)).getTime() === new Date(dans(30)).getTime());

p('un nouveau mois payé repousse la date',
  nouvelleFinDAbonnement(dans(2), dans(32)).getTime() === new Date(dans(32)).getTime());

p('le même événement deux fois ne change rien',
  nouvelleFinDAbonnement(dans(30), dans(30)).getTime() === new Date(dans(30)).getTime());

p('un événement sans date utilisable garde l\'ancienne',
  nouvelleFinDAbonnement(dans(30), 'n\'importe quoi').getTime() === new Date(dans(30)).getTime());

p('rien d\'un côté ni de l\'autre : null',
  nouvelleFinDAbonnement(null, null) === null);

/* ------------------------------------------------------------------ */
/* 9. Cohérence : un balayage de toutes les combinaisons               */
/* ------------------------------------------------------------------ */
/*
  Les quatre fonctions publiques doivent raconter la même histoire. Un écran
  qui demande « est-ce ouvert ? » et un autre qui demande « par quoi ? » ne
  doivent jamais se contredire — c'est le genre d'incohérence qui produit un
  bandeau « votre abonnement a expiré » au-dessus d'une application qui
  fonctionne.
*/
{
  const VALEURS = [null, ilYA(10), ilYA(1), dans(0.5), dans(10), dans(400)];
  let incoherences = 0;
  let exemple = '';
  for (const cure of VALEURS) {
    for (const abo of VALEURS) {
      for (const role of ['user', 'admin']) {
        const d = { role, acces_cure_jusqu_au: cure, acces_abonnement_jusqu_au: abo };
        const ouvert = accesOuvert(d, MAINTENANT);
        const source = sourceDeLAcces(d, MAINTENANT);
        const fin = finDAcces(d);
        const jours = joursAvantLaFin(d, MAINTENANT);

        const attendu = role === 'admin'
          || (fin !== null && fin.getTime() > MAINTENANT.getTime());
        const coherent = ouvert === attendu
          && (ouvert ? source !== null : source === null)
          && (fin === null ? jours === null : jours === Math.ceil((fin.getTime() - MAINTENANT.getTime()) / JOUR));

        if (!coherent) {
          incoherences++;
          exemple ||= `role=${role} cure=${cure} abo=${abo} → ouvert=${ouvert} source=${source}`;
        }
      }
    }
  }
  p(`les quatre fonctions s'accordent sur ${VALEURS.length ** 2 * 2} combinaisons`,
    incoherences === 0, exemple);
}

/* ------------------------------------------------------------------ */
/* 10. La règle doit rester testable                                   */
/* ------------------------------------------------------------------ */
/*
  Le jour où `acces.ts` importera Supabase, React ou le client Stripe, ces
  contrôles ne tourneront plus hors ligne — et on les désactivera « en
  attendant », c'est-à-dire pour toujours. Autant l'empêcher maintenant.
*/
{
  const source = readFileSync(new URL('../../src/lib/acces.ts', import.meta.url), 'utf8');
  const imports = source
    .split('\n')
    .filter((l) => /^\s*(import\s|export\s+.*\sfrom\s|const\s+.*=\s*require\()/.test(l));
  p('la règle d\'accès n\'importe rien', imports.length === 0,
    imports.length ? `trouvé : ${imports[0].trim()}` : '');
}

/* ------------------------------------------------------------------ */

let echecs = 0;
for (const [nom, ok, detail] of T) {
  if (!ok) echecs++;
  console.log(`${ok ? '  ok  ' : ' ÉCHEC'} ${nom}${detail && !ok ? ` — ${detail}` : ''}`);
}
console.log(`\n${T.length - echecs}/${T.length} contrôles passés`);
process.exit(echecs === 0 ? 0 : 1);
