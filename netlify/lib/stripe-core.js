/*
  L'abonnement : ce qui parle à Stripe, et les règles qui s'en déduisent.

  ───────────────────────────────────────────────────────────────────────────

  CE QUI NE TRAVERSE JAMAIS CE CODE

  Aucun numéro de carte, aucun cryptogramme, aucun IBAN, pas même les quatre
  derniers chiffres. La page de paiement est **hébergée par Stripe** : notre
  serveur ouvre une session et renvoie son adresse, le navigateur y va. La
  cliente saisit sa carte chez Stripe, sur le domaine de Stripe.

  Conséquence pratique : il n'y a, dans toute l'application, aucune clé
  Stripe côté navigateur. Pas même la clé publiable — nous n'en avons pas
  l'usage, puisque nous ne dessinons aucun formulaire de carte.

  ───────────────────────────────────────────────────────────────────────────

  LES MONTANTS NE SONT PAS ICI

  Le prix vit dans Stripe, désigné par un identifiant (`price_…`) rangé dans
  `STRIPE_PRICE_MENSUEL`. Un prix recopié dans le code est un prix qui finit
  par diverger de celui qui est prélevé — et une cliente débitée d'un montant
  qui n'est pas celui affiché, c'est un litige, pas un bogue.

  ───────────────────────────────────────────────────────────────────────────

  LES VARIABLES D'ENVIRONNEMENT

    STRIPE_SECRET_KEY      sk_test_… en essai, sk_live_… en réel
    STRIPE_WEBHOOK_SECRET  whsec_… — DIFFÉRENT en essai et en réel
    STRIPE_PRICE_MENSUEL   price_… — l'abonnement à 4,99 €/mois

  Aucune ne porte le préfixe `VITE_`, et c'est vital : Vite recopie toute
  variable ainsi nommée dans le JavaScript servi au navigateur. Une clé
  secrète Stripe publiée permettrait d'émettre des remboursements sur le
  compte de l'entreprise.
*/
import Stripe from 'stripe';

export const STRIPE_KEY = process.env.STRIPE_SECRET_KEY || '';
export const WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET || '';
export const PRIX_MENSUEL = process.env.STRIPE_PRICE_MENSUEL || '';

export const stripeActif = () => !!STRIPE_KEY;

/*
  Le client Stripe, construit une seule fois.

  `maxNetworkRetries` : Stripe réessaie lui-même les appels qui échouent sur
  un aléa réseau, en respectant l'idempotence de son côté. Deux tentatives
  valent mieux qu'une cliente qui voit « erreur » parce qu'un paquet s'est
  perdu.
*/
let client = null;
export function stripe() {
  if (!client) {
    client = new Stripe(STRIPE_KEY, {
      maxNetworkRetries: 2,
      /*
        Le client fondé sur `fetch` plutôt que sur le module http de Node.
        Même comportement en production, et une conséquence précieuse : tout
        ce qui sort de cette fonction passe par `fetch`, donc le banc
        d'essai `tests/abonnement/webhook.mjs` peut faire tourner le vrai
        webhook sans réseau, en interceptant un seul point.

        Sans cela, éprouver le webhook demandait un vrai compte Stripe, une
        vraie base, et quelqu'un pour aller relire les tables à la main.
      */
      httpClient: Stripe.createFetchHttpClient(),
    });
  }
  return client;
}

/** Pour le banc d'essai : repart d'un client neuf après un changement de clé. */
export function oublierLeClient() {
  client = null;
}

/*
  Les réglages dont CETTE fonction-là a besoin sont-ils là ? Renvoie la liste
  de ceux qui manquent, ou `null` si tout est en place.

  CHACUNE NE RÉCLAME QUE CE QU'ELLE UTILISE, et ce n'est pas du zèle : le
  secret du webhook ne sert qu'au webhook. L'exiger pour ouvrir une page de
  paiement fermerait la souscription le jour où quelqu'un renomme cette
  variable — et le ferait sans rapport avec la cause.

  C'est aussi ce qui permet de mettre en place les réglages dans l'ordre :
  on ne peut pas créer le webhook chez Stripe tant que son adresse n'est pas
  en ligne, donc son secret arrive forcément après les deux autres.
*/
const PRESENTS = () => ({
  STRIPE_SECRET_KEY: STRIPE_KEY,
  STRIPE_WEBHOOK_SECRET: WEBHOOK_SECRET,
  STRIPE_PRICE_MENSUEL: PRIX_MENSUEL,
});

export function reglagesManquants(...noms) {
  const presents = PRESENTS();
  const manque = noms.filter((n) => !presents[n]);
  return manque.length ? manque : null;
}

/*
  Une clé d'essai et une clé réelle ne se distinguent que par leur préfixe.
  Les mélanger — par exemple une clé réelle avec un webhook d'essai — donne
  des erreurs de signature qu'on cherche une journée. On sait dire dans quel
  monde on tourne, et on l'affiche dans les réponses de diagnostic.
*/
export const enModeEssai = () => STRIPE_KEY.startsWith('sk_test_');

/* --------------------------------------------------------- Règles pures --- */
/*
  Ce qui suit ne touche ni au réseau ni à la base : c'est éprouvé hors ligne
  par `tests/acces/run.mjs`, au même titre que la règle d'accès.
*/

/**
 * La date de fin de la période payée, lue sur un abonnement Stripe.
 *
 * Stripe a déplacé `current_period_end` de l'abonnement vers ses lignes au
 * fil des versions de son API. On lit les deux endroits : la version de l'API
 * peut changer sous nos pieds le jour d'une mise à jour de la bibliothèque,
 * et ce n'est pas un jour où l'on veut perdre les dates d'accès de tout le
 * monde.
 *
 * Renvoie une `Date`, ou `null` si l'abonnement n'en porte pas — auquel cas
 * l'appelant ne doit **rien écrire**, surtout pas une date par défaut.
 */
export function finDePeriode(abonnement) {
  const secondes =
    abonnement?.current_period_end
    ?? abonnement?.items?.data?.[0]?.current_period_end
    ?? null;
  if (typeof secondes !== 'number' || !Number.isFinite(secondes) || secondes <= 0) {
    return null;
  }
  return new Date(secondes * 1000);
}

/**
 * La nouvelle date d'accès à écrire : la plus lointaine des deux.
 *
 * MÊME RÈGLE QUE `nouvelleFinDAbonnement` DE `src/lib/acces.ts`, recopiée
 * ici parce que le serveur et le navigateur ne partagent pas de code — et
 * un contrôle de `tests/acces/run.mjs` vérifie que les deux répondent
 * toujours pareil, sur une batterie de cas. Si l'une change sans l'autre, le
 * banc d'essai tombe.
 *
 * Pourquoi cette règle : les webhooks arrivent plusieurs fois et pas toujours
 * dans l'ordre. Un événement de janvier rejoué en mars annonce une fin de
 * période en février ; l'appliquer tel quel retirerait un mois à une cliente
 * qui a payé. On ne raccourcit donc jamais par ce chemin. Un remboursement
 * ou une contestation se traite à la main, en sachant ce qu'on fait.
 */
export function nouvelleFinDAbonnement(ancienne, recue) {
  const a = ancienne ? new Date(ancienne) : null;
  const r = recue ? new Date(recue) : null;
  const aOk = a && !Number.isNaN(a.getTime());
  const rOk = r && !Number.isNaN(r.getTime());
  if (!aOk) return rOk ? r : null;
  if (!rOk) return a;
  return r.getTime() > a.getTime() ? r : a;
}

/**
 * Les événements que le webhook traite. Tous les autres sont acquittés sans
 * rien faire : Stripe en envoie beaucoup, et un événement inconnu ne doit
 * jamais faire échouer la réception (sinon Stripe réessaie en boucle).
 */
export const EVENEMENTS_TRAITES = new Set([
  'checkout.session.completed',
  'customer.subscription.created',
  'customer.subscription.updated',
  'customer.subscription.deleted',
  'invoice.paid',
  'invoice.payment_failed',
]);

/**
 * L'identifiant de l'abonnement concerné par un événement, quel qu'il soit.
 *
 * Trois formes selon le type : la session de paiement porte l'abonnement
 * qu'elle vient de créer, la facture porte le sien, et un événement
 * d'abonnement **est** l'abonnement.
 */
export function abonnementConcerne(evenement) {
  const o = evenement?.data?.object || {};
  switch (evenement?.type) {
    case 'checkout.session.completed':
      return typeof o.subscription === 'string' ? o.subscription : o.subscription?.id || null;
    case 'invoice.paid':
    case 'invoice.payment_failed':
      return (
        (typeof o.subscription === 'string' ? o.subscription : o.subscription?.id)
        || o.parent?.subscription_details?.subscription
        || o.lines?.data?.[0]?.parent?.subscription_item_details?.subscription
        || null
      );
    default:
      return typeof o.id === 'string' && o.id.startsWith('sub_') ? o.id : null;
  }
}

/**
 * À qui appartient cet abonnement, de notre côté.
 *
 * On a posé `profil_id` dans les métadonnées à la souscription : c'est le
 * lien le plus sûr, il voyage avec l'abonnement et survit à tout. Le
 * `client_reference_id` de la session de paiement dit la même chose et sert
 * de second témoin. À défaut, l'appelant retrouvera le profil par son
 * identifiant de client Stripe.
 */
export function profilConcerne(evenement, abonnement) {
  const o = evenement?.data?.object || {};
  return (
    abonnement?.metadata?.profil_id
    || o.metadata?.profil_id
    || o.client_reference_id
    || null
  );
}
