/*
  Jusqu'à quand l'application est comprise dans le prix de la cure.

  La V2 ne stocke aucune date de fin de cure — et c'est volontaire, c'est une
  règle de ce projet-là : « aucun état dérivable n'est stocké ». Une cure a
  une date de validation (la signature du contrat) et des lignes de séances ;
  sa durée se calcule. On refait donc ici le même calcul, et on en tire la
  date que la base nutrition garde dans `profiles.acces_cure_jusqu_au`.

  ───────────────────────────────────────────────────────────────────────────

  POURQUOI DEUX FAÇONS DE COMPTER, ET LA PLUS GÉNÉREUSE DES DEUX

  Le pire défaut possible de ce calcul est d'afficher un écran de paiement à
  une cliente qui est en pleine cure. Elle a déjà payé, elle vient toutes les
  semaines, et on lui réclame 4,99 €. C'est un appel au centre, et il est
  mérité. Tout le reste — quelques jours offerts ici ou là — est sans
  commune mesure.

  D'où deux mesures, et le maximum :

    1. LE CONTRAT. Date de validation + la durée que la V2 calcule pour
       composer la cure (3 à 6 mois). C'est ce que la cliente a signé.

    2. LA RÉALITÉ. Dernière séance connue + un mois. Une cure traîne : des
       rendez-vous sautés, un déménagement, un hiver. Tant qu'elle vient au
       centre, l'application reste comprise, même si le contrat est en
       théorie fini.

  La seconde rattrape aussi, sans qu'on ait à y penser, les séances gagnées
  par parrainage : elles allongent le nombre de venues sans figurer dans le
  calcul de durée du contrat.

  ───────────────────────────────────────────────────────────────────────────

  CE QU'ON NE FAIT PAS

  Une cure arrêtée en route (`date_arret`) ne raccourcit pas l'accès. Elle a
  payé sa cure ; l'arrêt transforme le reste en avoir, il ne reprend pas ce
  qui a été donné. Lui fermer l'application le jour où elle arrête serait la
  punir d'un abandon qu'elle a peut-être subi.

  Une cure encore au statut « proposé » ne donne rien : elle n'a pas de date
  de validation, donc rien n'est signé. C'est sur l'absence de date qu'on
  filtre, et non sur le statut — un statut nouveau dans la V2 ne doit pas
  ouvrir un accès par surprise.
*/
import { V2_URL, V2_KEY, v2Active, fichesParEmail } from './v2-core.js';

/*
  Les soins qui ne demandent pas de venue à eux seuls : ils s'ajoutent à un
  rendez-vous existant. Recopié de `src/domain/soins.ts` de la V2.

  Recopié, et non importé : les deux applications ont leur dépôt, leur
  déploiement et leur base. Un import entre les deux n'existe pas. Si cette
  liste change là-bas, elle doit changer ici — le banc d'essai ne peut pas
  le deviner, seul un humain le peut.
*/
export const SOINS_SANS_VENUE_PROPRE = ['relax', 'psio', 'hydroporation'];

export const demandeUneVenue = (technologie) =>
  !SOINS_SANS_VENUE_PROPRE.includes(String(technologie));

/**
 * Combien de mois dure une cure. Recopié de `src/domain/tarification.ts` de
 * la V2, à l'identique — c'est ce calcul qui a servi à composer la cure et à
 * fixer le nombre de chèques, il ne doit pas diverger.
 *
 * La durée ne se déduit pas du total des séances : les soins se font en
 * parallèle, sur les mêmes venues. C'est le soin le plus long qui donne le
 * tempo. Un mois de plus dès trois soins principaux.
 */
export function dureeCureEnMois(seancesDuSoinLePlusLong, soinsPrincipaux) {
  if (seancesDuSoinLePlusLong <= 0) return 1;
  const mois = seancesDuSoinLePlusLong <= 13 ? 3 : seancesDuSoinLePlusLong <= 16 ? 4 : 5;
  return soinsPrincipaux >= 3 ? mois + 1 : mois;
}

/** Un mois après sa dernière venue, l'accompagnement est considéré fini. */
export const MARGE_APRES_DERNIERE_SEANCE_JOURS = 30;

const JOUR_EN_MS = 24 * 60 * 60 * 1000;

/* Une date lue dans la V2, ou rien. Jamais d'exception : voir `acces.ts`. */
function enDate(valeur) {
  if (!valeur) return null;
  const d = valeur instanceof Date ? valeur : new Date(valeur);
  return Number.isNaN(d.getTime()) ? null : d;
}

/*
  Ajouter des mois à une date, sans déborder.

  `setMonth` déborde : le 31 janvier plus un mois donne le 3 mars, parce que
  février n'a pas de 31. Une cure validée un 31 gagnerait deux jours, et une
  validée un 31 août en gagnerait trois. On replie donc sur le dernier jour
  du mois d'arrivée, ce que tout le monde entend par « dans trois mois ».

  En UTC d'un bout à l'autre : le résultat ne doit pas dépendre du fuseau de
  la machine qui calcule, et ces fonctions tournent chez Netlify.
*/
export function ajouterMois(date, mois) {
  const d = enDate(date);
  if (!d) return null;
  const jour = d.getUTCDate();
  const arrivee = new Date(d.getTime());
  arrivee.setUTCDate(1);
  arrivee.setUTCMonth(arrivee.getUTCMonth() + mois);
  const dernierJour = new Date(
    Date.UTC(arrivee.getUTCFullYear(), arrivee.getUTCMonth() + 1, 0),
  ).getUTCDate();
  arrivee.setUTCDate(Math.min(jour, dernierJour));
  return arrivee;
}

/**
 * La durée d'une cure, d'après ses lignes de séances.
 *
 * On compte sur `seances_prevues`, les séances facturées, comme le fait la
 * V2 au moment de composer la cure. Les `seances_offertes` du parrainage
 * allongent les venues sans entrer dans ce calcul-là : c'est la seconde
 * mesure, celle de la dernière séance, qui les rattrape.
 *
 * Une cure sans lignes (`origine: 'import_v1'`, reprise du CRM avec le
 * montant seul) donne un mois — la même réponse que la V2.
 */
export function dureeDUneCure(lignes) {
  const nombres = (lignes || []).map((l) => Number(l?.seances_prevues) || 0);
  const plusLong = nombres.length ? Math.max(...nombres) : 0;
  const principaux = (lignes || []).filter(
    (l) => (Number(l?.seances_prevues) || 0) > 0 && demandeUneVenue(l?.technologie),
  ).length;
  return dureeCureEnMois(plusLong, principaux);
}

/** La fin théorique d'une cure signée, ou `null` si elle ne l'est pas. */
export function finTheoriqueDUneCure(programme, lignesDeLaCure) {
  const debut = enDate(programme?.date_validation);
  if (!debut) return null;
  return ajouterMois(debut, dureeDUneCure(lignesDeLaCure));
}

/**
 * La date jusqu'à laquelle l'application est comprise dans la cure, pour une
 * cliente, à partir de ce que la V2 contient. `null` si rien ne l'ouvre.
 *
 * Toutes ses cures comptent, pas seulement la dernière : une cliente qui
 * revient a plusieurs cures, et c'est la plus lointaine qui décide.
 */
export function finDeCure({ programmes = [], lignes = [], seances = [] } = {}) {
  const dates = [];

  for (const p of programmes) {
    const fin = finTheoriqueDUneCure(
      p,
      lignes.filter((l) => l?.programme_id === p?.id),
    );
    if (fin) dates.push(fin);
  }

  const venues = seances.map((s) => enDate(s?.date_seance)).filter(Boolean);
  if (venues.length) {
    const derniere = new Date(Math.max(...venues.map((d) => d.getTime())));
    dates.push(new Date(derniere.getTime() + MARGE_APRES_DERNIERE_SEANCE_JOURS * JOUR_EN_MS));
  }

  if (!dates.length) return null;
  return new Date(Math.max(...dates.map((d) => d.getTime())));
}

/* ------------------------------------------------------------- Lecture V2 --- */
/*
  Ce qui suit touche au réseau et ne se vérifie pas hors ligne. Tout ce qui
  se calcule est au-dessus, et c'est là que vivent les contrôles.

  On relit la V2 comme `v2-core.js` le fait déjà : en lecture seule, avec la
  clé de service de ce projet, et en rapprochant sur l'email — c'est la V2
  qui crée le compte nutrition avec l'email de la fiche.
*/

async function rest(chemin) {
  const r = await fetch(`${V2_URL}/rest/v1${chemin}`, {
    headers: { apikey: V2_KEY, Authorization: `Bearer ${V2_KEY}` },
  });
  if (!r.ok) {
    const texte = await r.text();
    throw new Error(`V2 ${r.status} sur ${chemin.split('?')[0]} : ${texte.slice(0, 300)}`);
  }
  return r.json();
}

/**
 * La fin de cure d'une adresse, lue dans la V2.
 *
 * Renvoie `{ fin, cures, derniereSeance }` — `fin` à `null` quand aucune
 * fiche ne porte cet email, ou qu'aucune cure n'a été signée. Les deux
 * autres champs servent à comprendre d'où sort la date quand on la regarde.
 */
export async function finDeCureParEmail(email) {
  if (!v2Active()) return { fin: null, cures: 0, derniereSeance: null, v2: false };

  const fiches = await fichesParEmail(email);
  if (!fiches.length) return { fin: null, cures: 0, derniereSeance: null, v2: true };
  const ids = fiches.map((f) => f.id).join(',');

  const programmes = await rest(
    `/programmes?select=id,cliente_id,statut,date_validation,date_arret,origine`
    + `&cliente_id=in.(${ids})&date_validation=not.is.null`,
  );

  /*
    Les lignes ne se demandent que si une cure existe : `in.()` vide est une
    requête invalide pour PostgREST, pas une réponse vide.
  */
  const lignes = programmes.length
    ? await rest(
      `/programme_lignes?select=programme_id,technologie,seances_prevues`
      + `&programme_id=in.(${programmes.map((p) => p.id).join(',')})`,
    )
    : [];

  const seances = await rest(
    `/seances?select=date_seance&cliente_id=in.(${ids})&order=date_seance.desc&limit=1`,
  );

  return {
    fin: finDeCure({ programmes, lignes, seances }),
    cures: programmes.length,
    derniereSeance: seances[0]?.date_seance || null,
    v2: true,
  };
}
