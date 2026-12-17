/*
  Le webhook de paiement, éprouvé pour de vrai : node tests/abonnement/webhook.mjs

  On fait tourner LA VRAIE FONCTION, celle qui est déployée, avec de vraies
  signatures Stripe — contre une fausse base et un faux Stripe en mémoire.
  Aucun réseau, aucune clé réelle, aucune donnée de cliente, et surtout : plus
  besoin de payer en ligne puis d'aller relire des tables à la main pour
  savoir si ça marche.

  POURQUOI CE BANC EXISTE

  Les 17 et 18 décembre 2026, trois défauts du webhook ont été trouvés l'un
  après l'autre, et chacun a demandé un paiement d'essai, un déploiement et
  une relecture manuelle de la base. Deux d'entre eux venaient de
  comportements de PostgREST qu'aucun contrôle hors ligne ne couvrait.
  Chacun a désormais son contrôle ici.

  CE QUI EST ÉPROUVÉ

    - une requête sans signature valable est refusée AVANT toute lecture ;
    - un paiement ouvre l'accès à la bonne date ;
    - le même événement reçu deux fois n'ouvre rien de plus ;
    - un événement ancien rejoué ne raccourcit jamais un accès payé ;
    - un échec de prélèvement ne coupe rien ;
    - la date de cure n'est jamais touchée ;
    - si l'écriture échoue, on rend 500 et on oublie l'événement, pour que
      Stripe réessaie au lieu de perdre un paiement en silence ;
    - un événement sans propriétaire identifiable ne s'invente pas de cliente.
*/
process.env.SUPABASE_URL = 'https://faux.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'sb_secret_faux';
process.env.STRIPE_SECRET_KEY = 'sk_test_faux';
process.env.STRIPE_WEBHOOK_SECRET = 'whsec_fauxsecretdessaiepourlebanc';
process.env.STRIPE_PRICE_MENSUEL = 'price_faux';

import Stripe from 'stripe';
import { fauxMonde } from './faux-monde.mjs';

/*
  Chargé APRÈS les réglages ci-dessus, et c'est obligatoire : les imports
  statiques d'un module ESM sont évalués avant la première ligne de son
  corps. `stripe-core.js` lit ses variables d'environnement au chargement ;
  un `import` statique ici le verrait donc sans aucune clé.
*/
const { oublierLeClient } = await import('../../netlify/lib/stripe-core.js');

const T = [];
const p = (nom, ok, detail = '') => T.push([nom, ok, detail]);

const SECRET = process.env.STRIPE_WEBHOOK_SECRET;
const stripeOutils = new Stripe('sk_test_faux');

const PROFIL = '11111111-1111-4111-8111-111111111111';
const CLIENT = 'cus_faux';
const ABO = 'sub_faux';

const enSecondes = (iso) => Math.floor(new Date(iso).getTime() / 1000);

const abonnement = (finIso, extra = {}) => ({
  id: ABO,
  object: 'subscription',
  customer: CLIENT,
  status: 'active',
  current_period_end: enSecondes(finIso),
  metadata: { profil_id: PROFIL },
  items: { object: 'list', data: [{ id: 'si_faux', current_period_end: enSecondes(finIso) }] },
  ...extra,
});

const evenement = (type, objet, id = `evt_${Math.random().toString(36).slice(2)}`) => ({
  id, object: 'event', type, api_version: '2026-11-18.endive',
  created: Math.floor(Date.now() / 1000), data: { object: objet },
});

/* Une requête comme Stripe l'envoie : corps brut, et sa signature. */
function requete(evt, { secret = SECRET } = {}) {
  const corps = JSON.stringify(evt);
  const signature = stripeOutils.webhooks.generateTestHeaderString({ payload: corps, secret });
  return new Request('https://exemple.test/api/stripe-webhook', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'stripe-signature': signature },
    body: corps,
  });
}

/*
  Chaque scénario repart d'un monde neuf ET d'un module neuf : les modules
  gardent un client Stripe en mémoire, qui tient le `fetch` du monde
  précédent.
*/
async function scenario({ profil = {}, abonnements = {} } = {}) {
  const monde = fauxMonde({
    profils: [{
      id: PROFIL,
      email: 'essai@exemple.test',
      role: 'user',
      acces_cure_jusqu_au: null,
      acces_abonnement_jusqu_au: null,
      stripe_client_id: CLIENT,
      ...profil,
    }],
    abonnements,
  });
  globalThis.fetch = monde.faux;
  /*
    Le client Stripe est gardé en mémoire par `stripe-core.js`, et il retient
    le `fetch` qu'il avait à sa naissance. Sans cet oubli, le deuxième
    scénario interrogerait le faux Stripe du premier — ce qui est arrivé, et
    ce qui a fait croire à deux bogues inexistants.

    Recharger le module du webhook ne suffit pas : ses dépendances, elles,
    restent en cache. C'est la bonne nouvelle, d'ailleurs — c'est ce qui
    permet d'atteindre ce client-là pour l'oublier.
  */
  oublierLeClient();
  const module = await import(
    `../../netlify/functions/stripe-webhook.js?${Math.random()}`);
  return { monde, traiter: module.default };
}

const leProfil = (monde) => monde.base.profiles[0];
const laDate = (monde) => leProfil(monde).acces_abonnement_jusqu_au;

/* ------------------------------------------------------------------ */
/* 1. Sans signature valable, on ne lit même pas le contenu            */
/* ------------------------------------------------------------------ */
{
  const { monde, traiter } = await scenario({ abonnements: { [ABO]: abonnement('2027-01-17T09:00:00Z') } });
  const evt = evenement('invoice.paid', { subscription: ABO });
  const r = await traiter(requete(evt, { secret: 'whsec_lemauvaissecret' }));
  const corps = await r.json();
  p('une signature invalide est refusée', r.status === 400 && corps.erreur === 'signature-invalide',
    `${r.status} ${JSON.stringify(corps)}`);
  p('et rien n\'est lu ni écrit avant la vérification',
    monde.appels.length === 0 && laDate(monde) === null,
    `${monde.appels.length} appel(s)`);
}

/* ------------------------------------------------------------------ */
/* 2. Un paiement ouvre l'accès à la bonne date                        */
/* ------------------------------------------------------------------ */
{
  const { monde, traiter } = await scenario({ abonnements: { [ABO]: abonnement('2027-01-17T09:25:59Z') } });
  const r = await traiter(requete(evenement('invoice.paid', { subscription: ABO })));
  const corps = await r.json();
  p('un paiement ouvre l\'accès', r.status === 200, `${r.status} ${JSON.stringify(corps)}`);
  p('à la date de fin de période annoncée par Stripe',
    laDate(monde) === '2027-01-17T09:25:59.000Z', String(laDate(monde)));
  p('l\'événement est inscrit comme traité',
    monde.base.stripe_evenements.length === 1, String(monde.base.stripe_evenements.length));
  p('le journal garde la trace du changement',
    monde.base.parcours_acces_log.some((l) => l.action === 'acces-abonnement'
      && String(l.detail).includes('2027-01-17')));
  /*
    LE CONTRÔLE NÉ DU BOGUE DU 17 DÉCEMBRE. Le PATCH filtré renvoie une
    liste vide alors même qu'il a écrit. Un webhook qui en déduit « je n'ai
    rien fait » se trompe, et son filet devient aveugle.
  */
  p('le détail ne prétend pas qu\'un autre événement a doublé celui-ci',
    !String(monde.base.stripe_evenements[0].detail).includes('doublé'),
    String(monde.base.stripe_evenements[0].detail));
}

/* ------------------------------------------------------------------ */
/* 3. Le même événement deux fois n'ouvre rien de plus                 */
/* ------------------------------------------------------------------ */
{
  const { monde, traiter } = await scenario({ abonnements: { [ABO]: abonnement('2027-01-17T09:00:00Z') } });
  const evt = evenement('invoice.paid', { subscription: ABO });
  await traiter(requete(evt));
  const premiere = laDate(monde);
  const r2 = await traiter(requete(evt));
  const corps2 = await r2.json();
  p('un événement déjà traité est reconnu',
    r2.status === 200 && corps2.ignore === 'deja-traite', JSON.stringify(corps2));
  p('et n\'ajoute pas un mois de plus', laDate(monde) === premiere);
  p('il ne s\'inscrit pas deux fois',
    monde.base.stripe_evenements.length === 1, String(monde.base.stripe_evenements.length));
}

/* ------------------------------------------------------------------ */
/* 4. Un événement ancien rejoué ne retire pas un mois payé            */
/* ------------------------------------------------------------------ */
{
  const { monde, traiter } = await scenario({
    profil: { acces_abonnement_jusqu_au: '2027-03-17T09:00:00.000Z' },
    abonnements: { [ABO]: abonnement('2027-01-17T09:00:00Z') },
  });
  const r = await traiter(requete(evenement('invoice.paid', { subscription: ABO })));
  p('un événement en retard est acquitté sans drame', r.status === 200, String(r.status));
  p('et la date payée n\'a pas reculé',
    laDate(monde) === '2027-03-17T09:00:00.000Z', String(laDate(monde)));
}

/* ------------------------------------------------------------------ */
/* 5. Un échec de prélèvement ne coupe rien                            */
/* ------------------------------------------------------------------ */
{
  const { monde, traiter } = await scenario({
    profil: { acces_abonnement_jusqu_au: '2027-01-17T09:00:00.000Z' },
    abonnements: { [ABO]: abonnement('2027-01-17T09:00:00Z') },
  });
  const r = await traiter(requete(evenement('invoice.payment_failed', { subscription: ABO })));
  p('un échec de prélèvement est acquitté', r.status === 200, String(r.status));
  p('et ne ferme pas l\'accès — Stripe relance plusieurs jours',
    laDate(monde) === '2027-01-17T09:00:00.000Z', String(laDate(monde)));
}

/* ------------------------------------------------------------------ */
/* 6. La cure ne lui appartient pas                                    */
/* ------------------------------------------------------------------ */
{
  const { monde, traiter } = await scenario({
    profil: { acces_cure_jusqu_au: '2027-03-14T00:00:00.000Z' },
    abonnements: { [ABO]: abonnement('2027-01-17T09:00:00Z') },
  });
  await traiter(requete(evenement('checkout.session.completed',
    { subscription: ABO, client_reference_id: PROFIL })));
  p('le webhook ne touche jamais la date de cure',
    leProfil(monde).acces_cure_jusqu_au === '2027-03-14T00:00:00.000Z',
    String(leProfil(monde).acces_cure_jusqu_au));
  p('et ouvre bien l\'abonnement à côté',
    laDate(monde) === '2027-01-17T09:00:00.000Z', String(laDate(monde)));
}

/* ------------------------------------------------------------------ */
/* 7. Si l'écriture n'aboutit pas, Stripe doit réessayer               */
/* ------------------------------------------------------------------ */
{
  const { monde, traiter } = await scenario({ abonnements: { [ABO]: abonnement('2027-01-17T09:00:00Z') } });
  /* On simule une base qui accepte le PATCH sans rien changer. */
  const vrai = monde.faux;
  globalThis.fetch = async (url, options = {}) => {
    const u = new URL(String(url));
    if ((options.method || 'GET').toUpperCase() === 'PATCH' && u.pathname.endsWith('/profiles')) {
      return new Response('[]', { status: 200 });
    }
    return vrai(url, options);
  };
  const evt = evenement('invoice.paid', { subscription: ABO });
  const r = await traiter(requete(evt));
  const corps = await r.json();
  p('une écriture qui n\'aboutit pas rend 500',
    r.status === 500 && corps.erreur === 'ecriture-impossible',
    `${r.status} ${JSON.stringify(corps)}`);
  /*
    Et l'inscription de l'événement doit être effacée, sinon la nouvelle
    tentative de Stripe serait prise pour un doublon et le paiement perdu.
  */
  p('et oublie l\'événement, pour que la relance de Stripe soit traitée',
    monde.base.stripe_evenements.length === 0,
    String(monde.base.stripe_evenements.length));
}

/* ------------------------------------------------------------------ */
/* 8. Un paiement sans propriétaire ne s'invente pas de cliente        */
/* ------------------------------------------------------------------ */
{
  const orphelin = abonnement('2027-01-17T09:00:00Z');
  orphelin.metadata = {};
  orphelin.customer = 'cus_inconnu';
  const { monde, traiter } = await scenario({ abonnements: { [ABO]: orphelin } });
  const r = await traiter(requete(evenement('invoice.paid', { subscription: ABO })));
  const corps = await r.json();
  p('un paiement sans propriétaire identifiable rend 500',
    r.status === 500 && corps.erreur === 'profil-introuvable',
    `${r.status} ${JSON.stringify(corps)}`);
  p('et n\'ouvre l\'accès de personne', laDate(monde) === null, String(laDate(monde)));
}

/* ------------------------------------------------------------------ */
/* 9. Un événement qui ne nous regarde pas                             */
/* ------------------------------------------------------------------ */
{
  const { monde, traiter } = await scenario({ abonnements: { [ABO]: abonnement('2027-01-17T09:00:00Z') } });
  const r = await traiter(requete(evenement('customer.created', { id: 'cus_faux' })));
  const corps = await r.json();
  p('un événement non écouté est acquitté sans rien faire',
    r.status === 200 && corps.ignore === 'customer.created', JSON.stringify(corps));
  p('et ne provoque aucune écriture',
    monde.base.stripe_evenements.length === 0 && laDate(monde) === null);
}

/* ------------------------------------------------------------------ */

let echecs = 0;
for (const [nom, ok, detail] of T) {
  if (!ok) echecs++;
  console.log(`${ok ? '  ok  ' : ' ÉCHEC'} ${nom}${detail && !ok ? ` — ${detail}` : ''}`);
}
console.log(`\n${T.length - echecs}/${T.length} contrôles passés`);
process.exit(echecs === 0 ? 0 : 1);
