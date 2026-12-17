/*
  Le recalcul en masse des dates d'accès.

  POST /api/acces-recalcul   { simulation, depuis, taille }
    ->  { total, traites, suivant, compte: {...}, exemples: [...] }

  ───────────────────────────────────────────────────────────────────────────

  POURQUOI CETTE FONCTION EXISTE, ALORS QUE `acces.js` DIT LE CONTRAIRE

  `acces.js` explique qu'aucun balayage n'est nécessaire : la date d'une
  cliente se recalcule quand elle ouvre l'application, et une date passée se
  ferme toute seule. C'est vrai, et ça le reste — pour le fonctionnement
  courant.

  Ce qui l'a rendue nécessaire est ailleurs. Le 17 décembre 2026, sur 206
  comptes, 204 n'avaient AUCUNE date : le mécanisme ayant été déployé le
  8 décembre, seules les personnes passées depuis avaient été calculées.
  Impossible, dans cet état, de répondre à la seule question qui décide du
  calendrier : combien de clientes ont une cure retrouvable dans la V2 ?

  Cette fonction ne sert donc pas à faire tourner le système. Elle sert à le
  REGARDER, une fois, avant d'ouvrir le verrou — et à rattraper d'un coup le
  retard accumulé.

  ───────────────────────────────────────────────────────────────────────────

  TROIS PRÉCAUTIONS, ET AUCUNE N'EST DÉCORATIVE

  1. ELLE NE RACCOURCIT JAMAIS. Si le recalcul donne une date PLUS PROCHE
     que celle déjà en base, on ne l'écrit pas : on la compte et on la
     montre. Une V2 qui répond mal, une fiche renommée, un parcours effacé
     par erreur — n'importe lequel de ces accidents raccourcirait l'accès de
     clientes qui n'ont rien demandé. Prolonger est sans risque ; raccourcir
     ne l'est pas, et ça se décide en regardant, pas en masse.

  2. ELLE COMMENCE EN SIMULATION. Par défaut, rien n'est écrit : on obtient
     le décompte complet et on décide ensuite. `simulation: false` est un
     geste explicite.

  3. ELLE AVANCE PAR PAQUETS. Chaque cliente demande quatre lectures dans la
     V2 ; deux cents clientes d'un coup dépasseraient le temps accordé à une
     fonction. L'administration rappelle donc cette route tant que `suivant`
     n'est pas `null`. Un paquet interrompu ne casse rien : ce qui est écrit
     est écrit, et on reprend où on en était.

  CE QU'ELLE N'ÉCRIT JAMAIS : `acces_abonnement_jusqu_au`. Cette colonne
  appartient au webhook du paiement et à lui seul.
*/
import {
  json, configManquante, utilisateurDuJeton, jetonDeRequete, ipDe,
  tropDAppels, journaliser, db,
} from '../lib/parcours-core.js';
import { finDeCureParEmail, comparerAcces } from '../lib/cure-v2.js';

/* Taille d'un paquet. Au-delà, le temps accordé à la fonction ne suffit plus. */
const TAILLE_MAX = 25;
/* Lectures de la V2 menées de front. Assez pour tenir le temps, assez peu
   pour ne pas assommer une base qui fait tourner les centres. */
const DE_FRONT = 4;

async function parPaquets(elements, taille, travail) {
  const resultats = [];
  for (let i = 0; i < elements.length; i += taille) {
    const lot = elements.slice(i, i + taille);
    resultats.push(...await Promise.all(lot.map(travail)));
  }
  return resultats;
}

export default async (req) => {
  if (req.method !== 'POST') return json(405, { erreur: 'Méthode non autorisée.' });
  const manque = configManquante();
  if (manque) {
    console.error('Réglages absents :', manque);
    return json(503, { erreur: 'Service indisponible.' });
  }

  const jeton = jetonDeRequete(req);
  const utilisateur = jeton ? await utilisateurDuJeton(jeton) : null;
  if (!utilisateur) return json(401, { erreur: 'Session expirée. Reconnectez-vous.' });

  /*
    Le rôle se relit en base, jamais dans le jeton : une cliente ne doit pas
    pouvoir déclencher un balayage de toutes les autres.
  */
  const moi = await db.un('profiles', `select=id,role&id=eq.${utilisateur.id}`);
  if (moi?.role !== 'admin') return json(403, { erreur: 'Réservé à l\'administration.' });

  /* Large : l'administration enchaîne légitimement une dizaine de paquets. */
  if (await tropDAppels(ipDe(req), 'acces-recalcul', 60, 60)) {
    return json(429, { erreur: 'Trop de demandes. Patientez une minute.' });
  }

  let corps = {};
  try { corps = await req.json(); } catch { corps = {}; }
  const simulation = corps.simulation !== false;
  const depuis = Number.isInteger(corps.depuis) && corps.depuis >= 0 ? corps.depuis : 0;
  const taille = Math.min(TAILLE_MAX,
    Number.isInteger(corps.taille) && corps.taille > 0 ? corps.taille : TAILLE_MAX);

  try {
    /*
      L'ordre est fixé sur l'identifiant, et c'est ce qui rend la pagination
      fiable : trier sur une date d'accès qu'on est en train de modifier
      ferait sauter ou revoir des lignes d'un paquet à l'autre.
    */
    const lignes = await db.lire('profiles',
      'select=id,email,name,created_at,role,subscription_tier,acces_cure_jusqu_au'
      + `&role=eq.user&order=id.asc&offset=${depuis}&limit=${taille}`);

    const compte = {
      prolongees: 0,    /* une date plus lointaine : écrite (hors simulation) */
      inchangees: 0,    /* la date en base est déjà la bonne                  */
      raccourcies: 0,   /* le calcul donne moins : JAMAIS écrit               */
      sansCure: 0,      /* une fiche existe, aucune cure signée               */
      sansFiche: 0,     /* aucune fiche à cet email dans la V2                */
      v2Muette: 0,      /* la V2 n'a pas répondu pour cette cliente           */
    };
    const exemples = [];
    /*
      LES ADRESSES SANS FICHE, NOMMÉES. Au premier balayage, le 17 décembre
      2026, elles étaient 49 sur 206 — et le décompte seul ne dit pas si ce
      sont des comptes d'essai, des inscriptions spontanées, ou des clientes
      de centre inscrites avec une autre adresse que celle de leur fiche. La
      proportion change tout : verrouiller la troisième catégorie serait une
      erreur. On les liste donc, avec leur nom et leur date d'inscription,
      pour qu'un humain tranche en les regardant.
    */
    const orphelines = [];
    const sansContrat = [];

    await parPaquets(lignes, DE_FRONT, async (profil) => {
      let v2;
      try {
        v2 = await finDeCureParEmail(profil.email, { cure: profil.subscription_tier });
      } catch {
        compte.v2Muette += 1;
        return;
      }
      if (!v2.v2) { compte.v2Muette += 1; return; }

      if (!v2.fin) {
        const carte = {
          id: profil.id,
          email: profil.email,
          nom: profil.name || null,
          inscriteLe: profil.created_at || null,
        };
        if (v2.cures > 0) {
          compte.sansCure += 1;
          if (sansContrat.length < 60) sansContrat.push(carte);
        } else {
          compte.sansFiche += 1;
          if (orphelines.length < 60) orphelines.push(carte);
        }
        return;
      }

      const calculee = v2.fin.toISOString();

      /* La décision vit dans `cure-v2.js`, pure et éprouvée hors ligne. */
      const verdict = comparerAcces(profil.acces_cure_jusqu_au, v2.fin);

      if (verdict === 'inchangee') { compte.inchangees += 1; return; }

      if (verdict === 'raccourcie') {
        /* On regarde, on ne touche pas. Voir la précaution 1 en tête. */
        compte.raccourcies += 1;
        if (exemples.length < 10) {
          exemples.push({
            email: profil.email,
            enBase: profil.acces_cure_jusqu_au,
            calculee,
            cures: v2.cures,
            mois: v2.mois,
          });
        }
        return;
      }

      compte.prolongees += 1;
      if (!simulation) {
        await db.majSur('profiles', `id=eq.${profil.id}`,
          { acces_cure_jusqu_au: calculee });
      }
    });

    const total = lignes.length;
    const suivant = total === taille ? depuis + taille : null;

    /*
      Une ligne de journal par paquet, pas une par cliente : deux cents
      lignes pour un balayage noieraient le journal qu'on relit quand
      quelque chose cloche.
    */
    await journaliser('acces-recalcul', {
      userId: utilisateur.id,
      detail: `${simulation ? 'simulation' : 'écriture'} ${depuis}-${depuis + total} : `
        + Object.entries(compte).map(([k, v]) => `${k}=${v}`).join(' '),
    });

    return json(200, {
      simulation, depuis, traites: total, suivant, compte,
      exemples, orphelines, sansContrat,
    });
  } catch (e) {
    console.error('Recalcul en masse :', e?.message || e, 'ip', ipDe(req));
    return json(500, { erreur: 'reessayer' });
  }
};
