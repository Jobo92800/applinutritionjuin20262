/*
  Qui a accès à l'application, et jusqu'à quand.

  Tout le reste du chantier « abonnement » s'appuie sur ce fichier : l'écran
  de verrouillage, le webhook du paiement, le traitement qui propose
  l'abonnement en fin de cure. C'est pourquoi il n'importe rien — ni Supabase,
  ni Stripe, ni React. Il prend des données, il répond. `npm run test:acces`
  le vérifie sans base, sans réseau et sans navigateur.

  ───────────────────────────────────────────────────────────────────────────

  LA RÈGLE, EN UNE PHRASE

    L'accès est ouvert tant que la plus lointaine des deux dates est dans le
    futur — celle de la cure, ou celle de l'abonnement.

  Deux droits, et le plus généreux gagne. C'est volontairement généreux, et
  c'est ce qui rend impossibles les deux bugs qu'on ne voit qu'en production :

    - elle s'abonne pendant sa cure, la cure se termine, et on lui coupe un
      abonnement qu'elle paie ;
    - elle s'abonne après sa cure, le centre lui ouvre une cure
      supplémentaire, et on écrase sa date d'abonnement — elle paie dans le
      vide.

  Aucune des deux sources n'écrit chez l'autre, aucune ne peut l'abîmer. Les
  deux tests qui portent le nom de ces deux bugs sont dans
  `tests/acces/run.mjs` : ils échoueront le jour où quelqu'un réunira les deux
  droits dans une seule colonne.

  ───────────────────────────────────────────────────────────────────────────

  CE QUE CE FICHIER NE FAIT PAS

  Il ne décide pas *ce qu'elle voit* quand c'est fermé — l'écran, le texte, ce
  qui reste visible. Il répond ouvert ou fermé, et depuis quelle source. La
  décision prise le 8 décembre 2026 est : application verrouillée, **données
  gardées**. Son poids depuis dix-huit mois, ses recettes, son parcours : rien
  ne se supprime jamais parce qu'elle a arrêté de payer. Une cliente qui
  revient six mois plus tard doit retrouver sa courbe.
*/

/** D'où vient le droit d'accès, quand il y en a un. */
export type SourceDacces = 'admin' | 'therapeute' | 'cure' | 'abonnement';

/*
  Les rôles qui ne se verrouillent jamais.

  `admin` : on ne s'enferme pas dehors de sa propre application.

  `therapeute` : les comptes des thérapeutes des centres. Elles utilisent
  l'application pour la connaître et pouvoir en parler aux clientes ; elles
  n'ont pas de cure, par définition, et n'en auront jamais. Sans ce statut,
  le jour où le verrou s'ouvre, ce sont exactement les personnes qui doivent
  connaître l'application qui s'en trouvent exclues.

  Un rôle, et non une date d'accès très lointaine : une date dit « jusqu'à
  telle date, parce qu'elle a payé ou qu'elle est en cure ». Une thérapeute
  n'est ni l'une ni l'autre. Et une date aberrante finirait par être
  « nettoyée » un jour, toutes d'un coup.
*/
const ROLES_SANS_VERROU = ['admin', 'therapeute'];

/**
 * Ce qu'il faut savoir d'un profil pour trancher. Les noms sont ceux des
 * colonnes de la base, pour qu'une ligne lue se passe telle quelle.
 */
export interface DroitsDacces {
  role?: string | null;
  acces_cure_jusqu_au?: string | Date | null;
  acces_abonnement_jusqu_au?: string | Date | null;
}

/**
 * Les jours de grâce accordés après la fin d'une période d'abonnement.
 *
 * Quand une carte expire ou qu'un prélèvement échoue, Stripe relance pendant
 * plusieurs jours. Pendant ces relances, la date de fin de période est déjà
 * passée alors que l'abonnement n'est pas abandonné du tout. Couper au
 * premier échec serait faux, et ce serait un appel au centre.
 *
 * Trois jours, donc, et une règle **de lecture** : la base garde la date que
 * le prestataire a annoncée, sans retouche, et la générosité se lit ici, en
 * un seul endroit, où on peut la changer et la tester.
 *
 * Ces trois jours valent aussi pour une cliente qui a résilié d'elle-même.
 * C'est assumé : distinguer les deux cas demanderait une colonne de plus pour
 * économiser trois jours à 0,16 € — le prix de la simplicité est plus bas que
 * celui de l'exactitude ici.
 */
export const GRACE_ABONNEMENT_JOURS = 3;

const JOUR_EN_MS = 24 * 60 * 60 * 1000;

/*
  Une date lue dans la base, ou rien.

  Ce qui arrive ici vient d'une colonne `timestamptz`, d'un JSON, parfois d'un
  champ vide. Tout ce qui n'est pas une date utilisable répond `null`, et
  `null` veut dire « aucun droit de cette source ». Une règle d'accès ne lève
  jamais d'exception : une erreur de lecture ne doit pas ouvrir une porte, ni
  faire tomber l'application sur un écran blanc.
*/
function enDate(valeur: string | Date | null | undefined): Date | null {
  if (!valeur) return null;
  const d = valeur instanceof Date ? valeur : new Date(valeur);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** La fin de l'accès compris dans la cure, ou `null` s'il n'y en a pas. */
export function finDeLaCure(droits: DroitsDacces | null | undefined): Date | null {
  return enDate(droits?.acces_cure_jusqu_au);
}

/**
 * La fin de la période payée, telle que le prestataire l'a annoncée — sans
 * les jours de grâce. C'est cette date qu'on affiche à la cliente (« votre
 * abonnement court jusqu'au… ») : lui promettre les jours de grâce, ce serait
 * transformer une tolérance en engagement.
 */
export function finDeLAbonnement(droits: DroitsDacces | null | undefined): Date | null {
  return enDate(droits?.acces_abonnement_jusqu_au);
}

/** La même, grâce comprise. C'est elle qui sert à décider de l'accès. */
export function finDeLAbonnementAvecGrace(droits: DroitsDacces | null | undefined): Date | null {
  const fin = finDeLAbonnement(droits);
  return fin ? new Date(fin.getTime() + GRACE_ABONNEMENT_JOURS * JOUR_EN_MS) : null;
}

/**
 * La plus lointaine des deux dates, grâce comprise, ou `null` si aucune des
 * deux sources ne donne de droit.
 *
 * Les administrateurs n'ont pas de date : leur accès ne vient pas d'ici (voir
 * `accesOuvert`). Cette fonction répond donc `null` pour eux, ce qui est
 * exact — ils n'ont aucune échéance, pas une échéance infinie.
 */
export function finDAcces(droits: DroitsDacces | null | undefined): Date | null {
  const dates = [finDeLaCure(droits), finDeLAbonnementAvecGrace(droits)].filter(
    (d): d is Date => d !== null,
  );
  if (!dates.length) return null;
  return new Date(Math.max(...dates.map((d) => d.getTime())));
}

/*
  L'accès est-il ouvert ?

  `maintenant` est un paramètre, et c'est volontaire : une règle qui lit
  l'horloge elle-même ne se teste pas. Tous les cas limites de
  `tests/acces/run.mjs` en dépendent.

  Le rôle `admin` ouvre sans condition. Ce n'est pas une faveur : sans cette
  ligne, l'équipe se verrouillerait elle-même hors de l'administration le jour
  de la bascule, puisqu'aucun compte de l'équipe n'a de cure ni d'abonnement.
  Et depuis la migration `20261208000000_verrou_du_profil`, `role` n'est plus
  une colonne qu'une cliente peut s'écrire — c'est ce qui rend cette ligne
  sûre, et elle ne l'était pas avant.
*/
export function accesOuvert(
  droits: DroitsDacces | null | undefined,
  maintenant: Date = new Date(),
): boolean {
  if (droits?.role && ROLES_SANS_VERROU.includes(droits.role)) return true;
  const fin = finDAcces(droits);
  return fin !== null && fin.getTime() > maintenant.getTime();
}

/**
 * Ce qui lui ouvre la porte, pour le dire à l'écran sans se tromper :
 * « compris dans votre cure » n'est pas « votre abonnement ».
 *
 * L'ordre compte. Si les deux droits courent en même temps — elle s'est
 * abonnée pendant sa cure — c'est **l'abonnement** qu'on nomme, parce que
 * c'est celui qu'elle paie et sur lequel elle peut agir.
 */
export function sourceDeLAcces(
  droits: DroitsDacces | null | undefined,
  maintenant: Date = new Date(),
): SourceDacces | null {
  if (droits?.role === 'admin') return 'admin';
  if (droits?.role === 'therapeute') return 'therapeute';
  const t = maintenant.getTime();
  const abonnement = finDeLAbonnementAvecGrace(droits);
  if (abonnement && abonnement.getTime() > t) return 'abonnement';
  const cure = finDeLaCure(droits);
  if (cure && cure.getTime() > t) return 'cure';
  return null;
}

/**
 * Combien de jours il reste. Négatif ou nul quand c'est fini, `null` quand
 * aucune date ne s'applique (y compris pour un administrateur, qui n'a pas
 * d'échéance).
 *
 * Arrondi au jour supérieur : il reste « 1 jour » tant qu'il reste une heure.
 * C'est ce qu'une cliente comprend, et c'est ce qu'il faut pour un rappel
 * « votre cure se termine dans 7 jours » qui ne saute pas un jour selon
 * l'heure à laquelle le traitement tourne.
 */
export function joursAvantLaFin(
  droits: DroitsDacces | null | undefined,
  maintenant: Date = new Date(),
): number | null {
  const fin = finDAcces(droits);
  if (!fin) return null;
  return Math.ceil((fin.getTime() - maintenant.getTime()) / JOUR_EN_MS);
}

/*
  La nouvelle fin d'abonnement à écrire, à partir de celle déjà en base et de
  celle que le prestataire annonce.

  C'est le garde-fou du webhook, et il tient en un mot : **on ne raccourcit
  jamais par accident**.

  Les webhooks arrivent plusieurs fois et pas toujours dans l'ordre. Un
  événement de janvier rejoué en mars annoncerait une fin de période en
  février : l'appliquer telle quelle retirerait un mois à une cliente qui a
  payé. En prenant la plus lointaine des deux, un événement en retard ne peut
  plus rien casser — et c'est aussi ce qui rend le traitement idempotent
  au-delà de la table des événements déjà vus.

  Raccourcir un accès reste possible, mais jamais par ce chemin : un
  remboursement ou une contestation de paiement s'écrit explicitement,
  en sachant ce qu'on fait.
*/
export function nouvelleFinDAbonnement(
  ancienne: string | Date | null | undefined,
  recue: string | Date | null | undefined,
): Date | null {
  const a = enDate(ancienne);
  const r = enDate(recue);
  if (!a) return r;
  if (!r) return a;
  return r.getTime() > a.getTime() ? r : a;
}

/**
 * Faut-il montrer l'écran de fin d'accès ?
 *
 * Cette fonction existe pour une seule raison : la règle qu'elle porte est
 * trop grave pour vivre dans une condition au milieu d'un composant. Elle
 * décide si une cliente est mise dehors.
 *
 * TROIS REFUS DE VERROUILLER, ET AUCUN N'EST UNE PRÉCAUTION EXCESSIVE :
 *
 *   - l'interrupteur est fermé — tant que `VERROU_ACCES` est à `false`,
 *     cette fonction ne dit jamais oui, quoi qu'elle lise ;
 *   - l'état est `null` ou `undefined` — on n'a PAS PU SAVOIR (réseau
 *     coupé, serveur muet, base thérapeute injoignable). Ne pas savoir
 *     n'est pas une raison de fermer la porte : le coût d'une erreur est
 *     asymétrique. Laisser entrer quelqu'un à tort coûte quelques jours
 *     d'application ; mettre dehors une cliente qui a payé, c'est un appel
 *     au centre et une confiance abîmée ;
 *   - `accesOuvert` dit oui — ce qui inclut toujours les comptes `admin`.
 *
 * Le jour où quelqu'un voudra « juste vérifier plus strictement », c'est
 * cette fonction qu'il faudra changer, et ses contrôles tomberont.
 */
export function verrouiller(
  interrupteurOuvert: boolean,
  etat: DroitsDacces | null | undefined,
  maintenant: Date = new Date(),
): boolean {
  if (!interrupteurOuvert) return false;
  if (!etat) return false;
  return !accesOuvert(etat, maintenant);
}

/** Combien de jours avant la fin on commence à prévenir. */
export const PREAVIS_JOURS = 30;

export interface Preavis {
  /** Jours entiers restants, toujours ≥ 0. */
  jours: number;
  /** La date à laquelle la porte se refermera. */
  fin: Date;
}

/**
 * Faut-il prévenir cette cliente que son accès approche de sa fin ?
 *
 * POURQUOI UN PRÉAVIS EXISTE
 *
 * Le verrou, sans préavis, fait passer quelqu'un de « tout va bien » à
 * « votre accès est terminé » sans transition. La clientèle est âgée et
 * vient des centres : l'apprendre par un écran fermé est la plus mauvaise
 * façon possible. Trente jours laissent le temps de s'abonner, d'en parler
 * à sa thérapeute, ou simplement de décider que non.
 *
 * ON NE PRÉVIENT QUE LES CURES, ET C'EST IMPORTANT
 *
 * Un abonnement en cours se renouvelle tout seul : sa date avance d'un mois
 * à chaque prélèvement. Afficher « votre accès se termine dans 6 jours » à
 * une abonnée serait faux ET inquiétant — elle verrait ce message chaque
 * mois, pour un renouvellement qui se fait sans elle. Une cure, elle, ne se
 * renouvelle pas : sa fin est une vraie fin.
 *
 * (Le cas d'une abonnée qui a résilié n'est pas couvert ici : on ne stocke
 * pas cet état, seulement la date payée. Elle garde son accès jusqu'au
 * bout, puis arrive sur l'écran de fin. Si on veut la prévenir un jour, il
 * faudra écouter `customer.subscription.deleted` et retenir le fait.)
 *
 * Renvoie `null` quand il n'y a rien à dire : accès déjà fermé, accès qui
 * court encore longtemps, abonnement, compte admin, ou rien de connu.
 */
export function preavis(
  droits: DroitsDacces | null | undefined,
  maintenant: Date = new Date(),
  seuilJours: number = PREAVIS_JOURS,
): Preavis | null {
  if (!droits) return null;
  if (sourceDeLAcces(droits, maintenant) !== 'cure') return null;
  const fin = finDeLaCure(droits);
  if (!fin) return null;
  const restant = fin.getTime() - maintenant.getTime();
  if (restant <= 0) return null;
  const jours = Math.ceil(restant / (24 * 60 * 60 * 1000));
  if (jours > seuilJours) return null;
  return { jours, fin };
}
