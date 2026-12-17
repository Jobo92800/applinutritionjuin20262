/*
  « Je veux m'abonner. »

  POST /api/abonnement-creer  ->  { url }

  La réponse est une adresse chez Stripe. Le navigateur y va, la cliente
  saisit sa carte là-bas, sur le domaine de Stripe. Aucun numéro de carte
  n'approche jamais ce code — et c'est la raison même d'utiliser une page
  hébergée plutôt que notre propre formulaire.

  ───────────────────────────────────────────────────────────────────────────

  CETTE FONCTION N'OUVRE AUCUN ACCÈS

  Elle ouvre une intention de payer, rien de plus. Tant que Stripe n'a pas
  confirmé l'encaissement par un appel signé à `/api/stripe-webhook`, la
  cliente n'a pas une minute d'accès de plus. Une cliente qui ouvre la page
  de paiement et ferme son navigateur n'a donc rien changé.

  CE QU'ELLE REFUSE, ET POURQUOI

  Une cliente dont la CURE couvre encore l'application est refusée, avec la
  date jusqu'à laquelle c'est compris. Techniquement, la laisser s'abonner ne
  casserait rien : la règle d'accès garde la date la plus lointaine des deux.
  Mais elle paierait 4,99 € par mois pour une période qu'elle a déjà payée
  dans sa cure. On ne prend pas cet argent-là.

  Une cliente DÉJÀ abonnée est renvoyée vers le portail plutôt que vers un
  second abonnement : deux abonnements sur la même carte, c'est deux
  prélèvements et un appel au centre.
*/
import {
  json,
  configManquante,
  jetonDeRequete,
  utilisateurDuJeton,
  tropDAppels,
  ipDe,
  db,
  journaliser,
} from '../lib/parcours-core.js';
import { stripe, reglagesManquants, PRIX_MENSUEL, enModeEssai } from '../lib/stripe-core.js';

/* L'adresse publique du site, pour le retour depuis Stripe. */
const SITE = process.env.URL || process.env.DEPLOY_PRIME_URL || '';

export default async (req) => {
  if (req.method !== 'POST') return json(405, { erreur: 'Méthode non autorisée.' });
  const manque = configManquante();
  if (manque) return manque;

  /* La clé et le prix. Pas le secret du webhook : il ne sert qu'au webhook. */
  const absents = reglagesManquants('STRIPE_SECRET_KEY', 'STRIPE_PRICE_MENSUEL');
  if (absents) {
    console.error('Réglages Stripe absents :', absents.join(', '));
    /*
      On nomme ce qui manque. Ce sont des NOMS de variables, déjà lisibles
      dans le dépôt — aucune valeur n'est révélée — et sans eux une erreur de
      frappe dans le tableau de bord Netlify se cherche à l'aveugle.
    */
    return json(503, { erreur: 'Le paiement n’est pas encore ouvert.', manque: absents });
  }

  const compte = await utilisateurDuJeton(jetonDeRequete(req));
  if (!compte?.id) return json(401, { erreur: 'Session expirée. Reconnectez-vous.' });

  /* Serré : ouvrir une session de paiement n'a aucune raison d'être répété. */
  if (await tropDAppels(ipDe(req), 'abonnement-creer', 5, 300)) {
    return json(429, { erreur: 'Trop de demandes. Réessayez dans quelques minutes.' });
  }

  const profil = await db.un(
    'profiles',
    'select=id,email,stripe_client_id,acces_cure_jusqu_au,'
    + `acces_abonnement_jusqu_au&id=eq.${compte.id}`,
  );
  if (!profil) return json(404, { erreur: 'profil-absent' });

  const maintenant = Date.now();
  const enDate = (v) => {
    if (!v) return null;
    const d = new Date(v);
    return Number.isNaN(d.getTime()) ? null : d;
  };

  /*
    LA DEMANDE EXPRESSE D'EXÉCUTION IMMÉDIATE, VÉRIFIÉE ICI AUSSI.

    L'écran présente une case à cocher ; cette vérification-là ne fait pas
    double emploi avec elle. Un écran se contourne — un appel direct à cette
    route, une version plus ancienne de l'application gardée en mémoire par
    le téléphone — et ce qui est en jeu est le consentement d'une cliente à
    perdre quatorze jours de rétractation (article L221-28 du code de la
    consommation). Ce consentement se refuse côté serveur ou il ne vaut rien.

    Il est aussi JOURNALISÉ : le jour où une cliente conteste, la preuve
    n'est pas « l'écran affichait une case », c'est une ligne horodatée.
  */
  let corps = {};
  try { corps = await req.json(); } catch { corps = {}; }
  if (corps?.renonciation !== true) {
    return json(400, {
      erreur: 'renonciation-absente',
      message: 'Cochez la case d\'accès immédiat avant de payer.',
    });
  }

  const finAbonnement = enDate(profil.acces_abonnement_jusqu_au);
  if (finAbonnement && finAbonnement.getTime() > maintenant) {
    return json(409, {
      erreur: 'deja-abonnee',
      jusqu_au: finAbonnement.toISOString(),
      message: 'Vous êtes déjà abonnée. Gérez votre abonnement depuis votre compte.',
    });
  }

  const finCure = enDate(profil.acces_cure_jusqu_au);
  if (finCure && finCure.getTime() > maintenant) {
    return json(409, {
      erreur: 'comprise-dans-la-cure',
      jusqu_au: finCure.toISOString(),
      message: 'L’application est comprise dans votre cure. Rien à payer pour l’instant.',
    });
  }

  try {
    const api = stripe();

    /*
      Le client Stripe, créé une fois pour toutes. Sans ce lien, une cliente
      qui s'abonne, résilie, puis revient six mois plus tard existerait deux
      fois chez Stripe — et le portail ne lui montrerait qu'une moitié de son
      histoire.
    */
    let clientId = profil.stripe_client_id || null;
    if (!clientId) {
      const client = await api.customers.create({
        email: profil.email,
        metadata: { profil_id: profil.id },
      });
      clientId = client.id;
      await db.majSur('profiles', `id=eq.${profil.id}`, { stripe_client_id: clientId });
    }

    const session = await api.checkout.sessions.create({
      mode: 'subscription',
      customer: clientId,
      line_items: [{ price: PRIX_MENSUEL, quantity: 1 }],
      locale: 'fr',
      /*
        Deux témoins du même fait, et ce n'est pas du luxe : le webhook doit
        pouvoir dire à QUI appartient un paiement même si la base ne répond
        pas au bon moment. `client_reference_id` voyage avec la session,
        `metadata.profil_id` voyage avec l'abonnement, pour toujours.
      */
      client_reference_id: profil.id,
      subscription_data: { metadata: { profil_id: profil.id } },
      /*
        Stripe envoie le reçu et les factures. Nous n'en fabriquons aucune :
        c'est son métier, et ses factures portent les mentions légales de
        l'entreprise renseignées dans son tableau de bord.
      */
      customer_update: { address: 'auto', name: 'auto' },
      billing_address_collection: 'auto',
      /*
        La navigation de l'application se fait par `?page=…` (voir `PAGES`
        dans `src/App.tsx`), pas par des chemins. Une adresse comme
        `/compte` retomberait sur le tableau de bord, et la cliente qui
        vient de payer ne verrait aucune confirmation.
      */
      success_url: `${SITE}/?page=account&abonnement=merci`,
      cancel_url: `${SITE}/?page=account&abonnement=annule`,
    });

    await journaliser('abonnement-session', {
      userId: profil.id,
      ip: ipDe(req),
      detail: `${session.id}${enModeEssai() ? ' (essai)' : ''}`,
    });

    /*
      Une ligne distincte, et pas un mot ajouté à la précédente : c'est la
      preuve du consentement, et elle doit se retrouver en cherchant une
      seule action dans le journal, sans dépendre d'un paiement qui a pu ne
      jamais aboutir.
    */
    await journaliser('renonciation-retractation', {
      userId: profil.id,
      ip: ipDe(req),
      detail: `accès immédiat demandé, rétractation perdue (${session.id})`,
    });

    return json(200, { url: session.url });
  } catch (e) {
    console.error('Stripe, ouverture de session :', e.message);
    return json(502, { erreur: 'Le paiement est momentanément indisponible.' });
  }
};
