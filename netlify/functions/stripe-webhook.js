/*
  Le webhook de Stripe — LE SEUL ENDROIT QUI OUVRE UN ACCÈS PAYANT.

  POST /api/stripe-webhook

  ───────────────────────────────────────────────────────────────────────────

  POURQUOI LUI, ET PAS LA PAGE DE REMERCIEMENT

  Quand la cliente revient de Stripe, son navigateur affiche « merci ». Ce
  « merci » ne prouve RIEN : c'est une adresse, et n'importe qui peut l'ouvrir
  à la main. Si l'accès s'ouvrait là, il suffirait de connaître l'adresse pour
  s'abonner gratuitement.

  Seul un appel de Stripe, SIGNÉ avec un secret que nous sommes les seuls à
  connaître, prouve qu'il y a eu de l'argent. D'où cette fonction, et d'où le
  fait qu'elle soit la seule à écrire `acces_abonnement_jusqu_au`.

  LES TROIS PROTECTIONS, ET AUCUNE NE REMPLACE LES AUTRES

  1. LA SIGNATURE. Sans signature valable, on ne regarde même pas le contenu
     de la requête. Le corps est lu BRUT, avant toute analyse : la signature
     porte sur les octets exacts, et un JSON relu puis réécrit ne donne plus
     la même empreinte.

  2. L'ÉVÉNEMENT N'EST TRAITÉ QU'UNE FOIS. Stripe renvoie un événement quand
     il doute de notre réception — coupure réseau, réponse lente, déploiement
     en cours. C'est normal et documenté. On inscrit l'identifiant de
     l'événement AVANT de travailler, par une écriture atomique : deux
     livraisons simultanées ne peuvent pas passer toutes les deux.

  3. LA DATE NE RECULE JAMAIS. Un événement ancien rejoué annonce une fin de
     période passée ; l'appliquer retirerait un mois à une cliente qui a
     payé. On garde la plus lointaine des deux.

  CE QU'IL NE FAIT PAS

  Il ne coupe jamais un accès. Un échec de prélèvement est journalisé, pas
  sanctionné : Stripe relance pendant plusieurs jours, et une carte expirée
  n'est pas un abandon. Une résiliation laisse l'accès ouvert jusqu'à la fin
  de la période déjà payée — c'est exactement ce que dit
  `current_period_end`, et c'est aussi ce que la loi demande.

  Il ne touche jamais `acces_cure_jusqu_au`, qui appartient à la cure. Deux
  sources, deux colonnes, qui ne se marchent pas dessus.

  ───────────────────────────────────────────────────────────────────────────

  CE QU'IL RÉPOND, ET POURQUOI C'EST IMPORTANT

  200 : « c'est traité, n'y reviens pas. »
  400 : signature invalide — ce n'est pas Stripe, ou pas le bon secret.
  500 : « je n'ai pas pu, reviens. » Stripe réessaie alors pendant trois
        jours, et l'échec est visible dans son tableau de bord. On préfère
        ça à un 200 menteur qui perdrait un paiement en silence : avant de
        rendre un 500, on EFFACE l'inscription de l'événement, sans quoi la
        nouvelle tentative serait prise pour un doublon.
*/
import { json, configManquante, db, journaliser } from '../lib/parcours-core.js';
import {
  stripe,
  reglagesManquants,
  WEBHOOK_SECRET,
  finDePeriode,
  nouvelleFinDAbonnement,
  EVENEMENTS_TRAITES,
  abonnementConcerne,
  profilConcerne,
} from '../lib/stripe-core.js';

export default async (req) => {
  if (req.method !== 'POST') return json(405, { erreur: 'Méthode non autorisée.' });
  const manque = configManquante();
  if (manque) return manque;

  /* La clé et le secret de signature. Le prix ne le concerne pas. */
  const absents = reglagesManquants('STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET');
  if (absents) {
    console.error('Réglages Stripe absents :', absents.join(', '));
    /*
      Ici on ne nomme rien : l'appelant est censé être Stripe, et un 503 fait
      réessayer. À un appelant qui n'est pas Stripe, on n'explique pas ce qui
      nous manque.
    */
    return json(503, { erreur: 'Service indisponible.' });
  }

  /* Le corps BRUT, avant toute analyse. La signature porte sur ces octets. */
  const brut = await req.text();
  const signature = req.headers.get('stripe-signature');

  let evenement;
  try {
    evenement = stripe().webhooks.constructEvent(brut, signature, WEBHOOK_SECRET);
  } catch (e) {
    /*
      On ne dit pas pourquoi : à un appelant qui n'est pas Stripe, on
      n'explique pas comment s'y prendre mieux.
    */
    console.error('Signature du webhook refusée :', e.message);
    return json(400, { erreur: 'signature-invalide' });
  }

  if (!EVENEMENTS_TRAITES.has(evenement.type)) {
    /* Acquitté sans rien faire : Stripe en envoie beaucoup, c'est normal. */
    return json(200, { ignore: evenement.type });
  }

  /*
    L'inscription atomique. Si la ligne existait déjà, `creerSiNouveau`
    renvoie `null` : un autre exemplaire de cet événement a déjà été traité,
    ou l'est en ce moment même.
  */
  let revendique = null;
  try {
    revendique = await db.creerSiNouveau(
      'stripe_evenements',
      { id: evenement.id, type: evenement.type },
      'id',
    );
  } catch (e) {
    console.error('Inscription de l’événement impossible :', e.message);
    return json(500, { erreur: 'reessayer' });
  }
  if (!revendique) return json(200, { ignore: 'deja-traite', id: evenement.id });

  try {
    const api = stripe();

    const idAbonnement = abonnementConcerne(evenement);
    if (!idAbonnement) {
      await db.majSur('stripe_evenements', `id=eq.${evenement.id}`, {
        detail: 'aucun abonnement rattaché',
      });
      return json(200, { ignore: 'sans-abonnement', id: evenement.id });
    }

    /*
      On relit l'abonnement chez Stripe plutôt que de croire le contenu de
      l'événement. Un événement est une photo à l'instant de l'envoi ; entre
      temps la cliente a pu résilier, changer de carte, être relancée. La
      vérité est chez Stripe, maintenant.
    */
    const abonnement = await api.subscriptions.retrieve(idAbonnement);

    /* À qui est-ce ? Les métadonnées d'abord, le lien Stripe en second. */
    let profil = null;
    const idProfil = profilConcerne(evenement, abonnement);
    if (idProfil) {
      profil = await db.un('profiles', `select=id,email,acces_abonnement_jusqu_au&id=eq.${idProfil}`);
    }
    if (!profil && abonnement.customer) {
      const client = typeof abonnement.customer === 'string'
        ? abonnement.customer
        : abonnement.customer.id;
      profil = await db.un(
        'profiles',
        `select=id,email,acces_abonnement_jusqu_au&stripe_client_id=eq.${client}`,
      );
    }

    if (!profil) {
      /*
        Un paiement sans propriétaire identifiable. On rend 500 pour que
        Stripe réessaie et que l'échec reste VISIBLE dans son tableau de
        bord : une cliente a payé, il faut que quelqu'un le voie.
      */
      console.error(
        `Webhook ${evenement.id} (${evenement.type}) : profil introuvable `
        + `pour l'abonnement ${idAbonnement}.`,
      );
      await db.supprimer('stripe_evenements', `id=eq.${evenement.id}`);
      return json(500, { erreur: 'profil-introuvable' });
    }

    if (evenement.type === 'invoice.payment_failed') {
      /*
        On ne coupe rien. Stripe relance pendant plusieurs jours ; couper au
        premier échec punirait une carte expirée comme un impayé.
      */
      await journaliser('abonnement-echec', {
        userId: profil.id,
        detail: `${evenement.type} — accès inchangé jusqu'au ${profil.acces_abonnement_jusqu_au || 'vide'}`,
      });
      await db.majSur('stripe_evenements', `id=eq.${evenement.id}`, {
        profil_id: profil.id,
        detail: 'échec de prélèvement, accès inchangé',
      });
      return json(200, { recu: evenement.id, action: 'aucune' });
    }

    const fin = finDePeriode(abonnement);
    if (!fin) {
      /*
        Pas de fin de période lisible : on n'invente pas de date. Mieux vaut
        ne rien écrire que d'écrire une durée devinée.
      */
      console.error(`Webhook ${evenement.id} : abonnement ${idAbonnement} sans fin de période.`);
      await db.majSur('stripe_evenements', `id=eq.${evenement.id}`, {
        profil_id: profil.id,
        detail: 'sans fin de période, rien écrit',
      });
      return json(200, { recu: evenement.id, action: 'aucune' });
    }

    const nouvelle = nouvelleFinDAbonnement(profil.acces_abonnement_jusqu_au, fin);
    const avant = profil.acces_abonnement_jusqu_au || 'vide';
    const apres = nouvelle.toISOString();
    const change = new Date(avant).getTime() !== nouvelle.getTime();

    let ecrit = false;
    if (change) {
      /*
        LA RÈGLE « ON NE RACCOURCIT JAMAIS » EST POSÉE DANS LA REQUÊTE, pas
        seulement calculée au-dessus.

        Pourquoi : Stripe livre ses événements d'une même souscription dans
        la même seconde, et plusieurs exemplaires de cette fonction tournent
        alors en parallèle. Mesuré le 17 décembre 2026 sur le premier
        paiement d'essai : trois événements, dont deux ont lu un profil
        encore vide alors que le premier venait d'y écrire la date.

        Sans conséquence ce jour-là — les trois avaient lu la même fin de
        période chez Stripe, et on écrit une date absolue, jamais un
        « +1 mois ». Mais si un vieil événement rejoué croisait un nouveau,
        les deux liraient la même valeur et le plus ancien pourrait écrire
        par-dessus le plus récent. Une cliente perdrait un mois payé.

        Le filtre ci-dessous confie l'arbitrage à PostgreSQL : la ligne n'est
        modifiée que si elle est vide ou porte une date PLUS ANCIENNE. Deux
        écritures simultanées ne peuvent plus se doubler, et la plus lointaine
        gagne toujours.
      */
      const borne = encodeURIComponent(`"${apres}"`);
      const lignes = await db.majSur(
        'profiles',
        `id=eq.${profil.id}`
        + `&or=(acces_abonnement_jusqu_au.is.null,acces_abonnement_jusqu_au.lt.${borne})`,
        { acces_abonnement_jusqu_au: apres },
      );
      ecrit = Array.isArray(lignes) && lignes.length > 0;
      if (ecrit) {
        await journaliser('acces-abonnement', {
          userId: profil.id,
          detail: `${avant} -> ${apres} (${evenement.type})`,
        });
      } else {
        /*
          LE FILET. N'avoir rien écrit a deux causes possibles, et elles ne
          se ressemblent pas :

            - un autre événement a écrit une date aussi lointaine ou plus :
              tout va bien, c'est exactement ce que le filtre doit faire ;
            - le filtre lui-même est mal formé et ne correspond jamais :
              alors PLUS AUCUN PAIEMENT n'ouvrirait d'accès, en silence.

          On relit donc, et on ne se contente pas de supposer. Si la date
          en base n'a pas rattrapé celle qu'on voulait écrire, on rend 500 :
          Stripe réessaiera, et l'échec sera VISIBLE dans son tableau de
          bord au lieu de se perdre.
        */
        const relu = await db.un(
          'profiles',
          `select=acces_abonnement_jusqu_au&id=eq.${profil.id}`,
        );
        const enBase = relu?.acces_abonnement_jusqu_au
          ? new Date(relu.acces_abonnement_jusqu_au).getTime()
          : 0;
        if (enBase < nouvelle.getTime()) {
          console.error(
            `Webhook ${evenement.id} : la date n'a pas été écrite et la base `
            + `porte ${relu?.acces_abonnement_jusqu_au || 'rien'} au lieu de ${apres}. `
            + 'Le filtre de garde est probablement en cause.',
          );
          await db.supprimer('stripe_evenements', `id=eq.${evenement.id}`);
          return json(500, { erreur: 'ecriture-impossible' });
        }
      }
    }

    /*
      Le journal distingue désormais « j'ai écrit » de « quelqu'un d'autre
      avait déjà écrit aussi loin ou plus loin ». Sans cette nuance, la
      course du 17 décembre serait restée invisible.
    */
    const detail = ecrit
      ? `${avant} -> ${apres}`
      : change
        ? `doublé par un autre événement (${apres})`
        : `inchangé (${apres})`;
    await db.majSur('stripe_evenements', `id=eq.${evenement.id}`, {
      profil_id: profil.id,
      detail,
    });

    return json(200, { recu: evenement.id, jusqu_au: apres, ecrit });
  } catch (e) {
    /*
      Quelque chose a cassé après la revendication. On l'efface, sans quoi la
      nouvelle tentative de Stripe serait prise pour un doublon et le
      paiement serait perdu en silence.
    */
    console.error('Webhook, traitement interrompu :', e.message);
    try {
      await db.supprimer('stripe_evenements', `id=eq.${evenement.id}`);
    } catch (e2) {
      console.error('Et l’inscription n’a pas pu être effacée :', e2.message);
    }
    return json(500, { erreur: 'reessayer' });
  }
};
