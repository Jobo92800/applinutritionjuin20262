/*
  « Jusqu'à quand ai-je accès ? »

  GET /api/acces  ->  { role, acces_cure_jusqu_au, acces_abonnement_jusqu_au,
                        cure: { origine, cures, derniereSeance, mois } }

  La réponse a exactement la forme que `src/lib/acces.ts` attend : le serveur
  donne les FAITS (deux dates et un rôle), la règle les interprète. C'est
  volontaire — la règle est une fonction pure, testée hors ligne, et elle ne
  doit exister qu'à un seul endroit.

  ───────────────────────────────────────────────────────────────────────────

  CE QUE CETTE FONCTION ÉCRIT

  Une seule chose : `profiles.acces_cure_jusqu_au`, recalculé depuis la V2.
  Jamais `acces_abonnement_jusqu_au`, qui appartient au webhook du paiement
  et à lui seul. Deux sources, deux colonnes, qui ne se marchent pas dessus.

  POURQUOI ICI, ET PAS DANS UN TRAITEMENT DE NUIT

  On a failli écrire un balayage quotidien de toutes les clientes. Il n'est
  pas nécessaire, et c'est une pièce de moins à surveiller :

    - pour FERMER un accès, rien n'est à faire : une date passée se ferme
      toute seule, puisque la règle compare à l'heure courante ;
    - pour l'OUVRIR ou le PROLONGER, il suffit de recalculer au moment où la
      cliente s'en sert. Une cliente qui n'ouvre pas l'application n'a besoin
      d'aucune date à jour.

  Le jour où un traitement proposera l'abonnement une semaine avant la fin
  de cure, celui-là lira la V2 pour tout le monde — c'est son travail, pas
  celui-ci.

  SI LA V2 NE RÉPOND PAS

  On renvoie les dates déjà en base, sans toucher à rien, et on le dit dans
  `cure.origine`. Une panne de la V2 ne doit jamais fermer l'application à
  une cliente en cure : le pire moment pour perdre un accès est celui où le
  système qui le justifie est en panne.
*/
import {
  json, configManquante, utilisateurDuJeton, jetonDeRequete, ipDe,
  tropDAppels, journaliser, db,
} from '../lib/parcours-core.js';
import { finDeCureParEmail } from '../lib/cure-v2.js';

export default async (req) => {
  if (req.method !== 'GET') return json(405, { erreur: 'Méthode non autorisée.' });
  const manque = configManquante();
  if (manque) return manque;

  const compte = await utilisateurDuJeton(jetonDeRequete(req));
  if (!compte?.id) return json(401, { erreur: 'Session expirée. Reconnectez-vous.' });

  /*
    Large : l'application peut demander son accès à chaque ouverture, et une
    cliente qui rafraîchit sa page trois fois ne doit pas être éconduite. Le
    plafond n'est là que contre l'acharnement.
  */
  if (await tropDAppels(ipDe(req), 'acces', 60, 60)) {
    return json(429, { erreur: 'Trop de demandes. Réessayez dans une minute.' });
  }

  const profil = await db.un(
    'profiles',
    'select=id,email,role,subscription_tier,acces_cure_jusqu_au,'
    + `acces_abonnement_jusqu_au&id=eq.${compte.id}`,
  );
  if (!profil) return json(404, { erreur: 'profil-absent' });

  let origine = 'base';
  let cures = 0;
  let derniereSeance = null;
  let mois = null;
  let finCure = profil.acces_cure_jusqu_au;

  try {
    /*
      La cure du compte (`3_month`, `6_month`) est le repli de durée : la
      fiche V2 décide, mais un compte créé avant que la colonne existe n'a
      que celle-là. Voir `cure-v2.js`.
    */
    const v2 = await finDeCureParEmail(profil.email, { cure: profil.subscription_tier });
    cures = v2.cures;
    derniereSeance = v2.derniereSeance;
    mois = v2.mois;

    if (!v2.v2) {
      origine = 'v2-eteinte';
    } else if (v2.fin) {
      const calculee = v2.fin.toISOString();
      origine = 'v2';
      /*
        On n'écrit que si la date a changé. Une cliente qui ouvre
        l'application tous les matins ne doit pas produire une écriture par
        matin — et `maj_le` ne doit pas bouger pour rien.
      */
      if (calculee !== profil.acces_cure_jusqu_au) {
        await db.majSur('profiles', `id=eq.${profil.id}`, { acces_cure_jusqu_au: calculee });
        await journaliser('acces-cure', {
          userId: profil.id,
          ip: ipDe(req),
          detail: `${profil.acces_cure_jusqu_au || 'vide'} -> ${calculee}`,
        });
      }
      finCure = calculee;
    } else {
      /*
        Aucune cure signée dans la V2. On ne remet pas la date à zéro : une
        fiche renommée, un email corrigé en centre, et une cliente en cure
        perdrait son accès sur un rapprochement raté. Fermer un accès se
        fait en connaissance de cause, jamais par absence de résultat.
      */
      origine = 'sans-cure';
    }
  } catch (e) {
    console.error('acces, lecture V2 :', e.message);
    origine = 'v2-indisponible';
  }

  return json(200, {
    role: profil.role,
    acces_cure_jusqu_au: finCure,
    acces_abonnement_jusqu_au: profil.acces_abonnement_jusqu_au,
    cure: { origine, cures, derniereSeance, mois },
  });
};
