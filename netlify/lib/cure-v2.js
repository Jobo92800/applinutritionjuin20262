/*
  Jusqu'à quand l'application est comprise dans le prix de la cure.

  LA RÈGLE, EN UNE PHRASE

    Du jour où la cliente signe son contrat, pour la durée du parcours que la
    V2 lui accorde ce jour-là — trois mois ou six.

  C'est tout. La V2 ne stocke aucune date de fin : elle stocke la signature
  (`programmes.date_validation`) et le parcours (`clientes.parcours_audio`,
  `B` = 3 mois, `C` = 6 mois). On fait l'addition ici, et on en tire la date
  que la base nutrition garde dans `profiles.acces_cure_jusqu_au`.

  ───────────────────────────────────────────────────────────────────────────

  POURQUOI LE PARCOURS, ET NON LA DURÉE DE LA CURE

  Ce fichier calculait d'abord la durée à partir des séances vendues, en
  recopiant la formule de tarification de la V2 (`3 mois jusqu'à 13 séances,
  4 jusqu'à 16…`). Une cliente réelle a montré que c'était faux : cure signée
  le 7 octobre 2026, formule → 3 mois, donc fin le 7 janvier ; mais la V2 lui
  avait accordé un **parcours de six mois**, qui court jusqu'en avril. On lui
  aurait réclamé 4,99 € trois mois avant la fin de son accompagnement.

  La formule de tarification sert à composer une cure et à fixer le nombre de
  chèques. Elle ne dit pas ce qu'on a promis à la cliente. Ce qu'on lui a
  promis, c'est le parcours — et c'est écrit sur sa fiche.

  Décision de Jonathan, 8 décembre 2026 : « le temps accordé dans la V2, à
  l'endroit où elle crée les accès ; pour le moment il n'y a que 3 et 6 mois,
  on verra après pour le 1 mois ; et l'abonnement commence au moment où le
  contrat est signé. »

  ───────────────────────────────────────────────────────────────────────────

  LE FILET : LA DERNIÈRE SÉANCE

  On garde une seconde mesure, qui ne peut qu'allonger : dernière venue
  connue + un mois. Une cure traîne — rendez-vous sautés, déménagement, un
  hiver. Tant qu'elle vient au centre, l'application reste comprise, même si
  les trois mois sont écoulés.

  Ce filet ne contredit pas la règle, il la protège du seul défaut qui coûte
  un appel au centre : afficher un écran de paiement à une cliente qui était
  au centre la semaine dernière. Quelques jours offerts ici ou là sont sans
  commune mesure. Il rattrape aussi, sans qu'on y pense, les séances gagnées
  par parrainage.

  ───────────────────────────────────────────────────────────────────────────

  CE QU'ON NE FAIT PAS

  Une cure arrêtée en route (`date_arret`) ne raccourcit pas l'accès. Elle a
  payé sa cure ; l'arrêt transforme le reste en avoir, il ne reprend pas ce
  qui a été donné.

  Une cure encore au statut « proposé » ne donne rien : elle n'a pas de date
  de validation, donc rien n'est signé. C'est sur l'absence de date qu'on
  filtre, et non sur le statut — un statut nouveau dans la V2 ne doit pas
  ouvrir un accès par surprise.

  Une durée inconnue n'est pas devinée. Pas de parcours lisible, pas de
  cure : `acces.js` garde alors la date déjà en base sans y toucher.
*/
import { V2_URL, V2_KEY, v2Active, fichesParEmail } from './v2-core.js';

/**
 * Les parcours de la V2, en mois.
 *
 * `B` et `C` sont les codes historiques de « Mon Parcours » ; la V2 affiche
 * « 3 mois » et « 6 mois » mais garde les codes, parce qu'ils rangent les
 * contenus audio de l'autre application. Le `A` n'a jamais servi et quelques
 * vieilles fiches le portent encore : il ne donne rien.
 *
 * Recopié, et non importé : les deux applications ont leur dépôt, leur
 * déploiement et leur base. Si cette table change là-bas, elle doit changer
 * ici — le banc d'essai ne peut pas le deviner, seul un humain le peut.
 */
export const MOIS_DU_PARCOURS = { B: 3, C: 6 };

/**
 * Les cures du compte nutrition, en mois. C'est la même information, écrite
 * par la V2 au moment où elle crée le compte (`CODES_PARCOURS` de
 * `parcours-core.js` fait la traduction `B` → `3_month`).
 *
 * Elle sert de repli quand la fiche V2 ne dit rien : un compte créé avant que
 * la colonne existe, ou une cliente rattachée à la main depuis la console.
 *
 * `1_month` est là pour le jour où la cure d'un mois reviendra. Elle est
 * abandonnée depuis le 11 septembre 2026 ; le laisser ne coûte rien et évite
 * d'y repenser.
 */
export const MOIS_DE_LA_CURE = { '1_month': 1, '3_month': 3, '6_month': 6 };

/**
 * Combien de mois d'application ont été accordés. `null` quand on ne sait
 * pas — et dans ce cas on ne devine pas.
 *
 * La fiche V2 décide ; le compte nutrition n'est qu'un repli.
 */
export function moisAccordes({ parcoursAudio = null, cure = null } = {}) {
  return MOIS_DU_PARCOURS[parcoursAudio] ?? MOIS_DE_LA_CURE[cure] ?? null;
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
 * La fin d'une cure signée : sa signature plus les mois accordés.
 * `null` si elle n'est pas signée, ou si la durée est inconnue.
 */
export function finDUneCure(programme, mois) {
  const debut = enDate(programme?.date_validation);
  if (!debut || !mois) return null;
  return ajouterMois(debut, mois);
}

/**
 * La date jusqu'à laquelle l'application est comprise dans la cure, pour une
 * cliente, à partir de ce que la V2 contient. `null` si rien ne l'ouvre.
 *
 * Toutes ses cures comptent, pas seulement la dernière : une cliente qui
 * revient a plusieurs cures, et c'est la plus lointaine qui décide.
 *
 * `moisParFiche` donne la durée fiche par fiche (une cliente peut avoir deux
 * fiches dans la V2) ; `moisParDefaut` est le repli du compte nutrition.
 */
export function finDeCure({
  programmes = [], seances = [], moisParFiche = {}, moisParDefaut = null,
} = {}) {
  const dates = [];

  for (const p of programmes) {
    const mois = moisParFiche[p?.cliente_id] ?? moisParDefaut;
    const fin = finDUneCure(p, mois);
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
 * `cure` est le `subscription_tier` du compte nutrition, qui sert de repli
 * quand la fiche V2 ne porte pas de parcours.
 *
 * Renvoie `{ fin, cures, derniereSeance, mois, v2 }` — `fin` à `null` quand
 * aucune fiche ne porte cet email, ou qu'aucune cure n'a été signée. Les
 * autres champs servent à comprendre d'où sort la date quand on la regarde.
 */
export async function finDeCureParEmail(email, { cure = null } = {}) {
  const moisParDefaut = MOIS_DE_LA_CURE[cure] ?? null;
  const vide = { fin: null, cures: 0, derniereSeance: null, mois: moisParDefaut };

  if (!v2Active()) return { ...vide, v2: false };

  const fiches = await fichesParEmail(email);
  if (!fiches.length) return { ...vide, v2: true };
  const ids = fiches.map((f) => f.id).join(',');

  /*
    Le parcours se demande à part, et non en ajoutant une colonne au select
    de `fichesParEmail` : cette lecture-là sert aussi au BioPortrait et à
    l'InBody. Une colonne qui manquerait dans une V2 plus ancienne ferait
    tomber un select partagé, donc des écrans qui n'ont rien à voir avec
    l'accès. Ici, l'échec reste dans le `try` de `acces.js` : on garde la
    date déjà en base, et le reste de l'application ne bouge pas.
  */
  const parcours = await rest(
    `/clientes?select=id,parcours_audio&id=in.(${ids})`,
  ).catch(() => []);

  const moisParFiche = {};
  for (const f of parcours) {
    const m = moisAccordes({ parcoursAudio: f?.parcours_audio, cure });
    if (m) moisParFiche[f.id] = m;
  }

  const programmes = await rest(
    `/programmes?select=id,cliente_id,statut,date_validation,date_arret,origine`
    + `&cliente_id=in.(${ids})&date_validation=not.is.null`,
  );

  const seances = await rest(
    `/seances?select=date_seance&cliente_id=in.(${ids})&order=date_seance.desc&limit=1`,
  );

  /* La durée retenue, pour le diagnostic : celle des fiches, sinon le repli. */
  const retenues = Object.values(moisParFiche);
  const mois = retenues.length ? Math.max(...retenues) : moisParDefaut;

  return {
    fin: finDeCure({ programmes, seances, moisParFiche, moisParDefaut }),
    cures: programmes.length,
    derniereSeance: seances[0]?.date_seance || null,
    mois,
    v2: true,
  };
}

/**
 * Ce qu'on fait d'une date recalculée, face à celle déjà en base.
 *
 * Trois réponses, et une seule écrit :
 *   `prolongee`   — la date calculée est plus lointaine : on l'inscrit ;
 *   `inchangee`   — c'est déjà la bonne : rien à faire ;
 *   `raccourcie`  — le calcul donne MOINS : on ne touche à rien.
 *
 * POURQUOI ON N'ÉCRIT JAMAIS UNE DATE PLUS COURTE
 *
 * Une V2 qui répond mal, une fiche renommée, un parcours effacé par erreur :
 * n'importe lequel de ces accidents raccourcirait l'accès de clientes qui
 * n'ont rien demandé, et en masse. Prolonger à tort coûte quelques jours
 * d'application ; fermer à tort coûte un appel au centre et une cliente qui
 * ne comprend pas. Les cas « raccourcie » se regardent un par un, à la main.
 *
 * (Ce n'est pas un oubli de fermeture : une date passée se ferme toute
 * seule, puisque la règle d'accès compare à l'heure courante.)
 */
export function comparerAcces(enBase, calculee) {
  if (!calculee) return 'inchangee';
  const neuve = calculee instanceof Date ? calculee.getTime() : new Date(calculee).getTime();
  if (!Number.isFinite(neuve)) return 'inchangee';
  const ancienne = enBase ? new Date(enBase).getTime() : 0;
  if (!Number.isFinite(ancienne) || ancienne === 0) return 'prolongee';
  if (ancienne === neuve) return 'inchangee';
  return ancienne > neuve ? 'raccourcie' : 'prolongee';
}
