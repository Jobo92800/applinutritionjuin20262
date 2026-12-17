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
  GRACE_ABONNEMENT_JOURS, verrouiller, preavis, PREAVIS_JOURS,
} from '../../src/lib/acces.ts';
import {
  moisAccordes, ajouterMois, finDUneCure, finDeCure, MARGE_APRES_DERNIERE_SEANCE_JOURS,
  comparerAcces,
} from '../../netlify/lib/cure-v2.js';
import {
  finDePeriode,
  nouvelleFinDAbonnement as nouvelleFinCoteServeur,
  EVENEMENTS_TRAITES, abonnementConcerne, profilConcerne,
} from '../../netlify/lib/stripe-core.js';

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
/* 10. La fin de cure, dérivée de la V2                                */
/* ------------------------------------------------------------------ */
/*
  Le pire défaut possible : fermer l'application à une cliente en pleine
  cure. Elle a payé, elle vient toutes les semaines, et on lui réclame
  4,99 €. Tous les contrôles qui suivent sont penchés de ce côté-là.
*/

/* La durée accordée : c'est le parcours de la V2 qui la donne. */
p('le parcours B dure trois mois, le parcours C six',
  moisAccordes({ parcoursAudio: 'B' }) === 3
  && moisAccordes({ parcoursAudio: 'C' }) === 6);

p('la cure du compte nutrition sert de repli',
  moisAccordes({ cure: '3_month' }) === 3
  && moisAccordes({ cure: '6_month' }) === 6
  && moisAccordes({ cure: '1_month' }) === 1);

p('la fiche V2 l\'emporte sur le compte nutrition',
  moisAccordes({ parcoursAudio: 'C', cure: '3_month' }) === 6,
  'le parcours est la source, la cure du compte n\'est qu\'une copie');

p('une durée inconnue n\'est jamais devinée',
  moisAccordes({}) === null
  && moisAccordes({ parcoursAudio: 'A' }) === null
  && moisAccordes({ parcoursAudio: 'Z', cure: 'admin' }) === null,
  'le parcours A n\'a jamais servi ; admin et user ne sont pas des cures');

/* Les débordements de calendrier, qui offrent des jours sans le dire. */
p('le 31 janvier plus un mois tombe le 28 février, pas le 3 mars',
  ajouterMois(new Date('2026-01-31T00:00:00Z'), 1).toISOString().slice(0, 10) === '2026-02-28');

p('et le 29 février en année bissextile',
  ajouterMois(new Date('2028-01-31T00:00:00Z'), 1).toISOString().slice(0, 10) === '2028-02-29');

p('trois mois après le 30 novembre : le 28 février de l\'année suivante',
  ajouterMois(new Date('2026-11-30T00:00:00Z'), 3).toISOString().slice(0, 10) === '2027-02-28');

p('un jour ordinaire ne bouge pas de quantième',
  ajouterMois(new Date('2026-03-15T09:00:00Z'), 5).toISOString().slice(0, 10) === '2026-08-15');

/* La dérivation complète. */
const FICHE = 'f1';
const CURE = { id: 'c1', cliente_id: FICHE, date_validation: '2026-09-01T00:00:00Z' };
const TROIS_MOIS = { [FICHE]: 3 };
const SIX_MOIS = { [FICHE]: 6 };

p('une cure signée ouvre jusqu\'à la fin du parcours accordé',
  finDeCure({ programmes: [CURE], moisParFiche: TROIS_MOIS })
    .toISOString().slice(0, 10) === '2026-12-01'
  && finDeCure({ programmes: [CURE], moisParFiche: SIX_MOIS })
    .toISOString().slice(0, 10) === '2027-03-01');

p('l\'accès part de la signature, pas de la première séance',
  finDUneCure({ date_validation: '2026-10-07T00:00:00Z' }, 6)
    .toISOString().slice(0, 10) === '2027-04-07',
  'le cas de Mme P., 7 octobre 2026, parcours 6 mois');

p('une cure non signée n\'ouvre rien',
  finDeCure({ programmes: [{ id: 'c0', cliente_id: FICHE, date_validation: null }], moisParFiche: TROIS_MOIS }) === null
  && finDUneCure({ date_validation: null }, 6) === null);

p('une durée inconnue n\'ouvre rien non plus',
  finDeCure({ programmes: [CURE] }) === null
  && finDUneCure({ date_validation: '2026-09-01' }, null) === null,
  'on ne devine pas : acces.js garde alors la date déjà en base');

p('le repli s\'applique quand la fiche ne dit rien',
  finDeCure({ programmes: [CURE], moisParDefaut: 6 })
    .toISOString().slice(0, 10) === '2027-03-01');

p('une cure arrêtée en route garde sa fin : elle l\'a payée',
  finDeCure({
    programmes: [{ ...CURE, date_arret: '2026-10-01', statut: 'abandonne' }],
    moisParFiche: TROIS_MOIS,
  }).toISOString().slice(0, 10) === '2026-12-01');

{
  /* Sa cure traîne : les trois mois sont écoulés, mais elle est venue la
     semaine dernière. L'application doit rester ouverte. */
  const seances = [{ date_seance: '2027-01-20' }];
  const fin = finDeCure({ programmes: [CURE], moisParFiche: TROIS_MOIS, seances });
  p('tant qu\'elle vient au centre, l\'accès suit la dernière séance',
    fin.toISOString().slice(0, 10) === '2027-02-19',
    `filet de ${MARGE_APRES_DERNIERE_SEANCE_JOURS} jours`);
  p('et une cliente en cure qui traîne n\'est jamais fermée',
    accesOuvert({ acces_cure_jusqu_au: fin.toISOString() }, new Date('2027-01-25T12:00:00Z')) === true);
}

p('une séance ancienne ne raccourcit pas une cure récente',
  finDeCure({ programmes: [CURE], moisParFiche: TROIS_MOIS, seances: [{ date_seance: '2026-09-03' }] })
    .toISOString().slice(0, 10) === '2026-12-01');

p('avec plusieurs cures, c\'est la plus lointaine qui décide',
  finDeCure({
    programmes: [CURE, { id: 'c2', cliente_id: FICHE, date_validation: '2027-03-01T00:00:00Z' }],
    moisParFiche: TROIS_MOIS,
  }).toISOString().slice(0, 10) === '2027-06-01');

p('deux fiches, deux parcours : chacune compte avec le sien',
  finDeCure({
    programmes: [CURE, { id: 'c2', cliente_id: 'f2', date_validation: '2026-09-01T00:00:00Z' }],
    moisParFiche: { f1: 3, f2: 6 },
  }).toISOString().slice(0, 10) === '2027-03-01');

p('une cliente sans rien dans la V2 : aucune date',
  finDeCure({}) === null && finDeCure({ programmes: [], seances: [] }) === null);

{
  /* Ce qui arrive de la V2 peut être incomplet : une date vide, un programme
     nul, une fiche sans parcours. Rien ne doit lever d'exception. */
  const ABIMEES = [
    { programmes: [{ id: 'x', cliente_id: FICHE, date_validation: 'pas une date' }], moisParFiche: TROIS_MOIS },
    { programmes: [{ id: 'x', cliente_id: 'inconnue', date_validation: '2026-09-01' }], moisParFiche: TROIS_MOIS },
    { programmes: [null], seances: [null], moisParFiche: TROIS_MOIS },
    { seances: [{ date_seance: '' }] },
    { programmes: [CURE], moisParFiche: { f1: null }, moisParDefaut: null },
  ];
  let ok = true;
  let detail = '';
  for (const cas of ABIMEES) {
    try {
      finDeCure(cas);
    } catch (e) {
      ok = false;
      detail = e.message;
    }
  }
  p('une réponse V2 incomplète ne lève jamais d\'exception', ok, detail);
}

/* ------------------------------------------------------------------ */
/* 12. L'abonnement : ce que le webhook déduit d'un événement Stripe    */
/* ------------------------------------------------------------------ */
/*
  Ici on éprouve de l'argent. Les deux fautes à rendre impossibles :

    - COMPTER DEUX FOIS. Stripe renvoie ses événements quand il doute de
      notre réception ; un webhook qui ajoute un mois à chaque réception
      offrirait des mois au hasard des aléas du réseau.

    - RACCOURCIR UN ACCÈS PAYÉ. Un événement ancien rejoué annonce une fin
      de période passée. L'appliquer retirerait un mois à une cliente qui a
      payé — et c'est elle qui appellerait le centre.
*/
{
  const secondes = (iso) => Math.floor(new Date(iso).getTime() / 1000);

  /* -- la fin de période, lue sur l'abonnement -- */

  p('la fin de période se lit sur l\'abonnement',
    finDePeriode({ current_period_end: secondes('2027-01-08T10:00:00.000Z') })
      ?.toISOString() === '2027-01-08T10:00:00.000Z');

  /*
    Stripe a déplacé cette donnée vers les lignes de l'abonnement au fil des
    versions de son API. Le jour d'une mise à jour de la bibliothèque n'est
    pas un jour où l'on veut perdre les dates d'accès de tout le monde.
  */
  p('la fin de période se lit aussi sur la ligne d\'abonnement',
    finDePeriode({ items: { data: [{ current_period_end: secondes('2027-02-08T10:00:00.000Z') }] } })
      ?.toISOString() === '2027-02-08T10:00:00.000Z');

  p('un abonnement sans fin de période ne donne aucune date',
    finDePeriode({}) === null && finDePeriode(null) === null);

  /*
    Zéro, une chaîne, un négatif : des données abîmées, pas une date de 1970.
    Écrire 1970 fermerait l'accès d'une cliente qui vient de payer.
  */
  p('une fin de période abîmée ne donne aucune date',
    finDePeriode({ current_period_end: 0 }) === null
    && finDePeriode({ current_period_end: -5 }) === null
    && finDePeriode({ current_period_end: '1767000000' }) === null);

  /* -- on ne raccourcit jamais -- */

  p('un événement en retard ne retire pas un mois payé',
    nouvelleFinCoteServeur('2027-03-08T10:00:00.000Z', new Date('2027-01-08T10:00:00.000Z'))
      ?.toISOString() === '2027-03-08T10:00:00.000Z');

  p('un paiement qui prolonge, prolonge',
    nouvelleFinCoteServeur('2027-01-08T10:00:00.000Z', new Date('2027-02-08T10:00:00.000Z'))
      ?.toISOString() === '2027-02-08T10:00:00.000Z');

  p('une première souscription part de rien',
    nouvelleFinCoteServeur(null, new Date('2027-01-08T10:00:00.000Z'))
      ?.toISOString() === '2027-01-08T10:00:00.000Z');

  /*
    LE CONTRÔLE QUI COMPTE VRAIMENT : le serveur et le navigateur portent la
    même règle, recopiée faute de code partagé. Si l'une change sans l'autre,
    c'est ici que ça se voit — et non chez une cliente.
  */
  {
    const cas = [
      [null, null],
      [null, '2027-01-08T10:00:00.000Z'],
      ['2027-01-08T10:00:00.000Z', null],
      ['2027-01-08T10:00:00.000Z', '2027-03-08T10:00:00.000Z'],
      ['2027-03-08T10:00:00.000Z', '2027-01-08T10:00:00.000Z'],
      ['2027-01-08T10:00:00.000Z', '2027-01-08T10:00:00.000Z'],
    ];
    const divergence = cas.find(([a, b]) => {
      const x = nouvelleFinDAbonnement(a, b);
      const y = nouvelleFinCoteServeur(a, b);
      return (x === null) !== (y === null)
        || (x && y && x.getTime() !== y.getTime());
    });
    p('serveur et navigateur donnent la même date', !divergence,
      divergence ? `diverge sur ${JSON.stringify(divergence)}` : '');
  }

  /* -- à qui appartient l'événement, et quel abonnement -- */

  p('la session de paiement désigne son abonnement',
    abonnementConcerne({
      type: 'checkout.session.completed',
      data: { object: { subscription: 'sub_1', client_reference_id: 'profil-1' } },
    }) === 'sub_1');

  p('un événement d\'abonnement est l\'abonnement',
    abonnementConcerne({
      type: 'customer.subscription.updated',
      data: { object: { id: 'sub_2' } },
    }) === 'sub_2');

  p('une facture désigne son abonnement',
    abonnementConcerne({ type: 'invoice.paid', data: { object: { subscription: 'sub_3' } } }) === 'sub_3'
    && abonnementConcerne({
      type: 'invoice.paid',
      data: { object: { parent: { subscription_details: { subscription: 'sub_4' } } } },
    }) === 'sub_4');

  p('les métadonnées de l\'abonnement priment pour retrouver la cliente',
    profilConcerne(
      { type: 'checkout.session.completed', data: { object: { client_reference_id: 'autre' } } },
      { metadata: { profil_id: 'profil-1' } },
    ) === 'profil-1');

  p('à défaut, la session de paiement dit qui c\'est',
    profilConcerne(
      { type: 'checkout.session.completed', data: { object: { client_reference_id: 'profil-2' } } },
      {},
    ) === 'profil-2');

  /* -- l'échec de prélèvement est écouté, mais ne coupe rien -- */

  p('l\'échec de prélèvement est bien écouté',
    EVENEMENTS_TRAITES.has('invoice.payment_failed'));

  p('un événement inconnu n\'est pas traité',
    !EVENEMENTS_TRAITES.has('customer.created')
    && !EVENEMENTS_TRAITES.has('charge.refunded'));

  /*
    Le webhook n'écrit QUE `acces_abonnement_jusqu_au`. Le jour où quelqu'un
    y ajoutera `acces_cure_jusqu_au`, les deux sources se marcheront dessus
    et une panne de la V2 pourra fermer l'accès d'une cliente qui paie.
  */
  {
    const source = readFileSync(
      new URL('../../netlify/functions/stripe-webhook.js', import.meta.url), 'utf8');
    p('le webhook ne touche pas à la date de cure',
      !source.includes('acces_cure_jusqu_au:'));
    p('le webhook vérifie la signature avant de lire le contenu',
      source.indexOf('constructEvent') < source.indexOf('EVENEMENTS_TRAITES.has'));
    p('le webhook lit le corps brut, jamais du JSON relu',
      source.includes('await req.text()') && !source.includes('await req.json()'));

    /*
      LE CONTRÔLE NÉ D'UNE COURSE RÉELLE. Le 17 décembre 2026, le premier
      paiement d'essai a produit trois événements dans la même seconde, dont
      deux ont lu un profil encore vide alors que le premier venait d'y
      écrire la date. Sans conséquence ce jour-là, parce qu'on écrit une date
      absolue et non un « +1 mois ». Mais un vieil événement rejoué croisant
      un nouveau pourrait écrire par-dessus lui.

      La garde doit donc rester DANS la requête, où PostgreSQL arbitre, et
      pas seulement dans le calcul au-dessus. Si quelqu'un la retire en
      « simplifiant », ce contrôle tombe.
    */
    p('l\'écriture de la date porte sa garde dans la requête',
      source.includes('acces_abonnement_jusqu_au.is.null')
      && source.includes('acces_abonnement_jusqu_au.lt.'));

    /*
      ET LE SUCCÈS SE CONSTATE EN RELISANT, jamais d'après la réponse de
      l'écriture. PostgREST applique le filtre AUSSI aux lignes qu'il
      renvoie : une ligne qu'on vient de porter à la bonne date ne satisfait
      plus « vide ou plus ancienne », donc la réponse est toujours vide. La
      première version du 17 décembre 2026 en déduisait « je n'ai rien
      écrit » après chaque écriture réussie, ce qui rendait son filet aveugle.
    */
    p('le succès de l\'écriture se constate en relisant la base',
      source.includes('select=acces_abonnement_jusqu_au')
      && !/lignes\s*&&\s*lignes\.length/.test(source));
  }

  /*
    Et aucune clé Stripe ne doit porter le préfixe `VITE_` : Vite recopie ces
    variables-là dans le JavaScript servi au navigateur.
  */
  {
    const source = readFileSync(
      new URL('../../netlify/lib/stripe-core.js', import.meta.url), 'utf8');
    const fautes = (source.match(/process\.env\.VITE_[A-Z_]*/g) || []);
    p('aucune clé Stripe n\'est exposée au navigateur', fautes.length === 0,
      fautes.join(', '));
  }
}

/* ------------------------------------------------------------------ */
/* 11. La règle doit rester testable                                   */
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
/* 13. Le verrou : qui se retrouve dehors, et qui ne le sera jamais    */
/* ------------------------------------------------------------------ */
{
  const expiree = { acces_cure_jusqu_au: ilYA(10), acces_abonnement_jusqu_au: null, role: 'user' };
  const ouverte = { acces_cure_jusqu_au: null, acces_abonnement_jusqu_au: dans(20), role: 'user' };
  const patronne = { acces_cure_jusqu_au: null, acces_abonnement_jusqu_au: null, role: 'admin' };

  /* L'interrupteur commande, et rien d'autre ne peut le contourner. */
  p('interrupteur fermé : personne n\'est verrouillé',
    verrouiller(false, expiree, MAINTENANT) === false);
  p('interrupteur ouvert : un accès expiré est verrouillé',
    verrouiller(true, expiree, MAINTENANT) === true);
  p('un accès en cours n\'est pas verrouillé',
    verrouiller(true, ouverte, MAINTENANT) === false);

  /*
    LA RÈGLE QUI COMPTE LE PLUS. `null` veut dire « on n'a pas pu savoir » —
    serveur muet, réseau coupé, base thérapeute injoignable. Si un jour
    quelqu'un traite ce cas comme « pas d'accès », une panne de serveur
    mettra dehors toutes les clientes en même temps.
  */
  p('on n\'a pas pu savoir (null) : la porte reste ouverte',
    verrouiller(true, null, MAINTENANT) === false);
  p('on n\'a pas encore demandé (undefined) : la porte reste ouverte',
    verrouiller(true, undefined, MAINTENANT) === false);

  /* On ne s'enferme pas dehors de sa propre application. */
  p('un compte admin n\'est jamais verrouillé',
    verrouiller(true, patronne, MAINTENANT) === false);

  /* Le verrou ne regarde que les dates, jamais un libellé ou une étiquette. */
  p('le verrou suit la plus lointaine des deux dates',
    verrouiller(true,
      { acces_cure_jusqu_au: ilYA(30), acces_abonnement_jusqu_au: dans(5), role: 'user' },
      MAINTENANT) === false);

  /*
    L'interrupteur est livré FERMÉ. Ce contrôle tombe le jour où quelqu'un
    l'ouvre — c'est exactement son rôle : qu'une mise en production qui met
    des clientes dehors ne puisse pas passer inaperçue.
  */
  const reglages = readFileSync(
    new URL('../../src/lib/fonctionnalites.ts', import.meta.url), 'utf8');
  p('le verrou est livré fermé (ce contrôle doit tomber le jour où on l\'ouvre)',
    /export const VERROU_ACCES = false;/.test(reglages));

  /* Et une seule porte : le test est dans App.tsx, pas éparpillé. */
  const app = readFileSync(new URL('../../src/App.tsx', import.meta.url), 'utf8');
  p('une seule porte, posée dans App.tsx avant toute page',
    app.includes('verrouiller(VERROU_ACCES, acces)')
    && app.indexOf('verrouiller(VERROU_ACCES') < app.indexOf('const renderPage'));
}

/* ------------------------------------------------------------------ */
/* 14. Le préavis : prévenir, sans inquiéter celles qui n'ont rien     */
/*     à craindre                                                      */
/* ------------------------------------------------------------------ */
{
  const cureDans = (j) => ({ acces_cure_jusqu_au: dans(j), acces_abonnement_jusqu_au: null, role: 'user' });

  p('une cure qui se termine dans 10 jours : on prévient',
    preavis(cureDans(10), MAINTENANT)?.jours === 10);
  p('et on donne la date, pas seulement un compte à rebours',
    preavis(cureDans(10), MAINTENANT)?.fin instanceof Date);
  p('une cure qui court encore 3 mois : on ne dit rien',
    preavis(cureDans(90), MAINTENANT) === null);
  p('le seuil est bien celui annoncé',
    preavis(cureDans(PREAVIS_JOURS - 1), MAINTENANT) !== null
    && preavis(cureDans(PREAVIS_JOURS + 1), MAINTENANT) === null);
  p('une cure déjà terminée ne déclenche pas de préavis — c\'est le verrou qui prend le relais',
    preavis({ acces_cure_jusqu_au: ilYA(2), acces_abonnement_jusqu_au: null, role: 'user' },
      MAINTENANT) === null);

  /*
    LE PIÈGE À NE JAMAIS REFAIRE. Un abonnement se renouvelle tout seul : sa
    date avance d'un mois à chaque prélèvement. Prévenir une abonnée de sa
    « fin d'accès » lui annoncerait chaque mois une catastrophe qui n'arrive
    pas. C'est faux, et c'est inquiétant pour rien.
  */
  p('une abonnée n\'est JAMAIS prévenue d\'une fin — son abonnement se renouvelle',
    preavis({ acces_cure_jusqu_au: null, acces_abonnement_jusqu_au: dans(3), role: 'user' },
      MAINTENANT) === null);
  p('ni une abonnée dont la cure court encore en parallèle',
    preavis({ acces_cure_jusqu_au: dans(5), acces_abonnement_jusqu_au: dans(40), role: 'user' },
      MAINTENANT) === null);

  p('un compte admin n\'est pas prévenu d\'une fin qui n\'existe pas',
    preavis({ acces_cure_jusqu_au: null, acces_abonnement_jusqu_au: null, role: 'admin' },
      MAINTENANT) === null);
  p('rien de connu : rien à dire',
    preavis(null, MAINTENANT) === null && preavis(undefined, MAINTENANT) === null);

  /* Le bandeau ne doit pas pousser : pas de bouton rose, pas d'urgence. */
  const bandeau = readFileSync(
    new URL('../../src/components/BandeauFinDAcces.tsx', import.meta.url), 'utf8');
  p('le bandeau n\'emprunte pas le rose, réservé à l\'action de l\'écran',
    !bandeau.includes('bouton-action') && !bandeau.includes('bg-mab-rose'));
  p('et il peut se fermer',
    bandeau.includes('aria-label="Masquer ce message'));
}

/* ------------------------------------------------------------------ */
/* 15. Le recalcul en masse : ce qu'il écrit, et ce qu'il refuse       */
/* ------------------------------------------------------------------ */
{
  p('une cliente sans date reçoit la date calculée',
    comparerAcces(null, new Date(dans(60))) === 'prolongee');
  p('une date plus lointaine prolonge',
    comparerAcces(dans(10), new Date(dans(60))) === 'prolongee');
  p('la même date ne change rien',
    comparerAcces(dans(60), new Date(dans(60))) === 'inchangee');

  /*
    LE REFUS QUI PROTÈGE DEUX CENTS PROFILS À LA FOIS. Une V2 qui répond
    mal, une fiche renommée, un parcours effacé : chacun de ces accidents
    raccourcirait l'accès de clientes qui n'ont rien demandé, et toutes en
    même temps. On compte, on montre, on n'écrit pas.
  */
  p('une date PLUS COURTE n\'est jamais appliquée',
    comparerAcces(dans(60), new Date(dans(10))) === 'raccourcie');
  p('même sur une cure déjà terminée',
    comparerAcces(dans(5), new Date(ilYA(30))) === 'raccourcie');

  p('une date illisible ne décide de rien',
    comparerAcces(dans(60), new Date('n\'importe quoi')) === 'inchangee'
    && comparerAcces(dans(60), null) === 'inchangee');

  /* Et la fonction elle-même : ses trois précautions, lues dans sa source. */
  const source = readFileSync(
    new URL('../../netlify/functions/acces-recalcul.js', import.meta.url), 'utf8');
  p('le recalcul est réservé à l\'administration, rôle relu en base',
    source.includes("moi?.role !== 'admin'")
    && source.includes("db.un('profiles'"));
  p('la simulation est le défaut — écrire est un geste explicite',
    source.includes('corps.simulation !== false'));
  p('il n\'écrit jamais la colonne de l\'abonnement',
    !source.includes('acces_abonnement_jusqu_au:'));
  p('il avance par paquets, pour ne pas dépasser le temps accordé',
    source.includes('suivant') && source.includes('offset='));

  /*
    L'ÉTIQUETTE « ESSAI ? » RESTE UN INDICE D'ÉCRAN, JAMAIS UNE DÉCISION.
    Si le serveur se mettait un jour à reconnaître les comptes d'essai à
    leur adresse, il finirait par en exclure — et une vraie cliente nommée
    Testud, ou inscrite avec une adresse en `+`, serait traitée à part sans
    que personne ne l'ait voulu. Le tri se fait à l'œil, dans la liste.
  */
  const sansCommentaires = source.replace(/\/\*[\s\S]*?\*\//g, '');
  p('le serveur ne juge jamais un compte d\'après son adresse',
    !/email\s*\.\s*(includes|match|search|toLowerCase)/.test(sansCommentaires)
    && !/\.test\(\s*\w*\.?email/.test(sansCommentaires));

  const ecran = readFileSync(
    new URL('../../src/components/RecalculDesAcces.tsx', import.meta.url), 'utf8');
  p('et l\'écran montre TOUTES les adresses, sans en masquer aucune',
    ecran.includes('cartes.map') && !ecran.includes('cartes.filter(peutEtreUnTest).map'));
}

/* ------------------------------------------------------------------ */
/* 16. Le rôle « thérapeute » : jamais verrouillée, jamais admin       */
/* ------------------------------------------------------------------ */
{
  const therapeute = {
    acces_cure_jusqu_au: null, acces_abonnement_jusqu_au: null, role: 'therapeute',
  };

  p('une thérapeute a toujours l\'accès, sans aucune date',
    accesOuvert(therapeute, MAINTENANT) === true);
  p('et n\'est jamais verrouillée, interrupteur ouvert ou non',
    verrouiller(true, therapeute, MAINTENANT) === false);
  p('on sait dire d\'où vient son accès',
    sourceDeLAcces(therapeute, MAINTENANT) === 'therapeute');
  p('elle n\'est pas prévenue d\'une fin qui n\'existe pas',
    preavis(therapeute, MAINTENANT) === null);

  /* Une cure périmée sur un compte thérapeute ne referme rien non plus. */
  p('même avec une vieille cure derrière elle',
    accesOuvert({ ...therapeute, acces_cure_jusqu_au: ilYA(200) }, MAINTENANT) === true);

  /*
    ET SURTOUT : CE RÔLE NE DONNE AUCUN POUVOIR. Tous les écrans
    d'administration demandent `admin`. Le jour où quelqu'un écrirait
    `role !== 'user'` quelque part pour « simplifier », une thérapeute
    entrerait dans l'administration.
  */
  const serveur = readFileSync(
    new URL('../../netlify/functions/admin-parcours.js', import.meta.url), 'utf8');
  p('l\'administration continue d\'exiger le rôle admin, et lui seul',
    serveur.includes("profil?.role === 'admin'"));
  p('le changement de rôle n\'accepte que user et therapeute',
    serveur.includes("const ROLES = ['user', 'therapeute'];"));
  p('et refuse de toucher à un compte admin',
    serveur.includes("if (profil.role === 'admin') return json(409"));

  /*
    LA RECHERCHE NE JUGE PAS, ELLE RAPPORTE. Le terme vient de
    l'administratrice ; si le code portait sa propre liste de mots, il
    finirait par ranger une vraie cliente du mauvais côté.
  */
  p('la recherche ne cherche que le terme qu\'on lui tape',
    serveur.includes('corps.terme')
    && !/terme\s*=\s*['"](test|mabeautyplus|essai)/.test(serveur));
  p('et nettoie ce qui casserait le filtre',
    serveur.includes("replace(/[%_*,()]/g, '')"));
  p('un terme trop court est refusé',
    serveur.includes("terme.length < 2") && serveur.includes("'terme-trop-court'"));
  p('la recherche ne montre jamais un compte d\'administration',
    serveur.includes('role=in.(user,therapeute)'));

  /* Les deux raccourcis sont dans l'écran, pas dans le serveur. */
  const ecranR = readFileSync(
    new URL('../../src/components/RecalculDesAcces.tsx', import.meta.url), 'utf8');
  p('les raccourcis de frappe vivent dans l\'écran',
    ecranR.includes("['mabeautyplus', 'test']"));

  /*
    Un effet de bord voulu : le recalcul en masse ne lit que `role=eq.user`.
    Une fois marquée, une thérapeute disparaît donc des balayages suivants —
    elle n'a rien à y faire, et la liste des « sans fiche » se vide au fur et
    à mesure du tri.
  */
  const recalcul = readFileSync(
    new URL('../../netlify/functions/acces-recalcul.js', import.meta.url), 'utf8');
  p('le recalcul ne balaie que les clientes',
    recalcul.includes('role=eq.user'));
}

/* ------------------------------------------------------------------ */
/* 17. On ne vend pas sans les mentions, ni sans consentement          */
/* ------------------------------------------------------------------ */
{
  const { mentionsManquantes, PRIX_TTC } = await import('../../src/lib/societe.ts');
  const { ABONNEMENT } = await import('../../src/lib/fonctionnalites.ts');

  /*
    LE CONTRÔLE QUI TIENT TOUT LE RESTE. Tant que l'identité du vendeur
    n'est pas renseignée, l'abonnement ne doit pas s'ouvrir : vendre sans
    dire qui encaisse, sous quel numéro et à quelle adresse réclamer rend le
    contrat attaquable et laisse une cliente sans personne à qui écrire.

    Ce contrôle tombera le jour où quelqu'un ouvrira `ABONNEMENT` en ayant
    oublié `src/lib/societe.ts`. C'est exactement son travail.
  */
  /*
    D'abord : le garde-fou sait-il encore détecter un manque ? Maintenant
    que l'identité réelle est complète, le contrôle ci-dessous passerait
    aussi si `mentionsManquantes` ne regardait plus rien.
  */
  p('le garde-fou repère encore une identité incomplète',
    mentionsManquantes({
      denomination: 'X', formeJuridique: 'SAS', capital: '1 €', siret: '1',
      rcs: 'RCS X', tvaIntracom: 'FR1', adresse: 'ici',
      email: '', telephone: '   ', directeurPublication: '',
    }).length === 3);

  const manque = mentionsManquantes();
  p('l\'abonnement reste fermé tant que les mentions légales manquent',
    !ABONNEMENT || manque.length === 0,
    manque.length ? `manquent : ${manque.join(', ')}` : '');

  /* Le prix écrit à la cliente vient d'un seul endroit. */
  const carte = readFileSync(
    new URL('../../src/components/MonAbonnement.tsx', import.meta.url), 'utf8');
  p('le prix affiché n\'est pas recopié dans l\'écran',
    carte.includes("from '../lib/societe'") && !/const PRIX_AFFICHE = '/.test(carte));
  p('et il vaut bien ce qu\'annonce la page des conditions', PRIX_TTC === '4,99 €');

  /*
    LA CASE N'EST JAMAIS COCHÉE D'AVANCE. Une case pré-cochée n'est pas un
    consentement — ni en droit, ni en fait : personne ne décoche.
  */
  p('la case d\'accès immédiat part décochée',
    carte.includes('React.useState(false)') && carte.includes('checked={renonce}'));
  p('et le bouton de paiement reste fermé sans elle',
    carte.includes('disabled={enRoute || !renonce}'));

  /*
    ET LE SERVEUR REFUSE SANS ELLE. Un écran se contourne : un appel direct
    à la route, une version plus ancienne gardée en mémoire par le
    téléphone. Le consentement se vérifie côté serveur ou il ne vaut rien.
  */
  const creer = readFileSync(
    new URL('../../netlify/functions/abonnement-creer.js', import.meta.url), 'utf8');
  p('le serveur refuse un paiement sans demande expresse',
    creer.includes("corps?.renonciation !== true")
    && creer.includes("'renonciation-absente'"));
  p('et garde une trace horodatée du consentement',
    creer.includes("journaliser('renonciation-retractation'"));

  /* Les conditions sont lisibles AVANT de payer, et retrouvables après. */
  const app = readFileSync(new URL('../../src/App.tsx', import.meta.url), 'utf8');
  p('la page des conditions est atteignable en permanence',
    app.includes("'cgv'") && app.includes('<ConditionsAbonnement />'));
  p('et la proposition y renvoie avant le paiement',
    carte.includes("?page=cgv"));

  /* La résiliation en trois clics (L215-1-1) reste en toutes lettres. */
  p('la résiliation reste directe et nommée',
    carte.includes('Gérer ou résilier mon abonnement'));
}

/* ------------------------------------------------------------------ */

let echecs = 0;
for (const [nom, ok, detail] of T) {
  if (!ok) echecs++;
  console.log(`${ok ? '  ok  ' : ' ÉCHEC'} ${nom}${detail && !ok ? ` — ${detail}` : ''}`);
}
console.log(`\n${T.length - echecs}/${T.length} contrôles passés`);
process.exit(echecs === 0 ? 0 : 1);
