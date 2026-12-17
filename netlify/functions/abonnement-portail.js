/*
  « Je veux gérer ou arrêter mon abonnement. »

  POST /api/abonnement-portail  ->  { url }

  Mène au portail de Stripe, où la cliente voit ses factures, change sa carte
  et résilie elle-même.

  ───────────────────────────────────────────────────────────────────────────

  CE N'EST PAS UNE POLITESSE, C'EST UNE OBLIGATION

  Depuis le 1ᵉʳ juin 2023, un professionnel qui permet de souscrire en ligne
  doit offrir une résiliation **gratuite, permanente, directe et facile
  d'accès** — la « résiliation en trois clics ». La règle vaut même pour un
  contrat signé au centre, dès lors que l'enseigne propose la souscription en
  ligne.

  C'est aussi la meilleure façon de ne pas transformer chaque résiliation en
  appel téléphonique au centre, et d'éviter les oppositions bancaires : une
  cliente qui ne trouve pas comment arrêter fait opposition, ce qui coûte
  15 € de frais en plus du remboursement.

  CE QUI SE PASSE QUAND ELLE RÉSILIE

  Rien, ici. Stripe nous préviendra par un événement, et le webhook gardera
  son accès ouvert jusqu'à la fin de la période déjà payée. Elle ne perd pas
  le mois qu'elle a réglé.

  RÉGLAGE À FAIRE UNE FOIS DANS STRIPE

  Le portail doit être activé et configuré dans le tableau de bord (Réglages
  → Portail client) : autoriser la résiliation, le changement de carte et
  l'accès aux factures. Sans ce réglage, Stripe refuse d'ouvrir le portail et
  cette fonction renvoie une erreur.
*/
import {
  json,
  configManquante,
  jetonDeRequete,
  utilisateurDuJeton,
  tropDAppels,
  ipDe,
  db,
} from '../lib/parcours-core.js';
import { stripe, reglagesManquants } from '../lib/stripe-core.js';

const SITE = process.env.URL || process.env.DEPLOY_PRIME_URL || '';

export default async (req) => {
  if (req.method !== 'POST') return json(405, { erreur: 'Méthode non autorisée.' });
  const manque = configManquante();
  if (manque) return manque;

  /* La clé seule : le portail ne vend rien, il gère ce qui existe déjà. */
  const absents = reglagesManquants('STRIPE_SECRET_KEY');
  if (absents) return json(503, { erreur: 'Le paiement n’est pas encore ouvert.', manque: absents });

  const compte = await utilisateurDuJeton(jetonDeRequete(req));
  if (!compte?.id) return json(401, { erreur: 'Session expirée. Reconnectez-vous.' });

  if (await tropDAppels(ipDe(req), 'abonnement-portail', 10, 300)) {
    return json(429, { erreur: 'Trop de demandes. Réessayez dans quelques minutes.' });
  }

  const profil = await db.un('profiles', `select=id,stripe_client_id&id=eq.${compte.id}`);
  if (!profil) return json(404, { erreur: 'profil-absent' });
  if (!profil.stripe_client_id) return json(409, { erreur: 'jamais-abonnee' });

  try {
    const session = await stripe().billingPortal.sessions.create({
      customer: profil.stripe_client_id,
      locale: 'fr',
      return_url: `${SITE}/?page=account`,
    });
    return json(200, { url: session.url });
  } catch (e) {
    console.error('Stripe, ouverture du portail :', e.message);
    return json(502, { erreur: 'Le portail est momentanément indisponible.' });
  }
};
