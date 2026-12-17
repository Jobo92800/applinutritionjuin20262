/*
  « Mon abonnement » — la carte qui dit où en est l'accès, et ce qu'il y a à
  faire, sur l'écran du compte.

  ───────────────────────────────────────────────────────────────────────────

  TROIS SITUATIONS, ET UNE SEULE ACTION À CHAQUE FOIS

  1. SA CURE COUVRE ENCORE L'APPLICATION. On le lui dit, avec la date, et on
     ne propose RIEN. Lui montrer un bouton « m'abonner » reviendrait à lui
     vendre une période qu'elle a déjà payée dans sa cure. Le serveur refuse
     d'ailleurs cette souscription — mais une porte fermée ne doit pas même
     s'afficher.

  2. ELLE EST ABONNÉE. On affiche la date de la prochaine échéance et un
     accès direct au portail Stripe : factures, changement de carte, et
     résiliation. Celle-ci n'est pas une politesse, c'est une obligation
     depuis le 1ᵉʳ juin 2023 — gratuite, permanente, directe, facile d'accès.

  3. ELLE N'A NI L'UN NI L'AUTRE. Là seulement, la proposition à 4,99 €.

  LE « MERCI » NE PROUVE RIEN, ET ON NE FAIT PAS SEMBLANT

  Au retour de Stripe, l'accès n'est pas encore ouvert : il le sera quand le
  webhook aura reçu l'événement signé, ce qui prend quelques secondes. On
  affiche donc « en cours d'activation » et on relit l'état trois fois, à
  deux secondes d'intervalle. Mentir d'un « c'est bon ! » pour masquer
  l'attente produirait l'inverse : une cliente qui recharge et ne voit rien.

  LE PRIX AFFICHÉ EST UNE PROMESSE

  4,99 € est écrit ici pour être lu ; le montant réellement prélevé vient du
  catalogue Stripe. Les deux doivent dire la même chose — si le tarif change
  dans Stripe, cette ligne est à corriger le même jour.
*/
import React from 'react';
import { CreditCard, Check, Loader2, ExternalLink } from 'lucide-react';
import { releverLAcces, type EtatDacces } from '../lib/accesApi';
import { ouvrirLePaiement, ouvrirLePortail } from '../lib/abonnementApi';

/* Le prix vient du même endroit que les mentions légales : une seule vérité. */
import { PRIX_TTC as PRIX_AFFICHE, TVA } from '../lib/societe';

const enDate = (v: string | Date | null | undefined): Date | null => {
  if (!v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
};

const enFrancais = (d: Date) =>
  d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });

export default function MonAbonnement() {
  const [etat, setEtat] = React.useState<EtatDacces | null>(null);
  const [chargement, setChargement] = React.useState(true);
  const [enRoute, setEnRoute] = React.useState(false);
  const [message, setMessage] = React.useState<string | null>(null);
  /*
    LA CASE N'EST PAS UNE FORMALITÉ, C'EST CE QUI REND LE PAIEMENT LÉGAL.

    L'application s'ouvre immédiatement après le paiement. Pour qu'un service
    numérique commence avant les quatorze jours de rétractation, la cliente
    doit le DEMANDER expressément et RECONNAÎTRE qu'elle perd ce droit
    (article L221-28 du code de la consommation). Une phrase noyée dans un
    paragraphe ne vaut pas demande expresse : il faut un geste, et c'est
    celui-ci.

    Elle n'est jamais cochée d'avance — une case pré-cochée ne serait pas un
    consentement, et le serveur refuse de toute façon un paiement sans elle.
  */
  const [renonce, setRenonce] = React.useState(false);

  /* Le retour de Stripe, lu une fois au montage. */
  const retour = React.useMemo(
    () => new URLSearchParams(window.location.search).get('abonnement'),
    [],
  );

  const relire = React.useCallback(async () => {
    const lu = await releverLAcces();
    setEtat(lu);
    setChargement(false);
    return lu;
  }, []);

  React.useEffect(() => {
    void relire();
  }, [relire]);

  /*
    Au retour d'un paiement, on laisse au webhook le temps d'arriver. Trois
    tentatives suffisent largement ; au-delà, c'est qu'il y a un vrai
    problème, et une quatrième relecture ne le résoudrait pas.
  */
  React.useEffect(() => {
    if (retour !== 'merci') return;
    let vivant = true;
    let essais = 0;
    const timer = setInterval(() => {
      essais += 1;
      if (!vivant || essais > 3) { clearInterval(timer); return; }
      void relire();
    }, 2000);
    return () => { vivant = false; clearInterval(timer); };
  }, [retour, relire]);

  const partir = async (ouvrir: typeof ouvrirLePaiement) => {
    setEnRoute(true);
    setMessage(null);
    const depart = await ouvrir();
    if (depart && 'url' in depart) {
      window.location.href = depart.url;
      return;
    }
    setEnRoute(false);
    if (depart && 'refus' in depart) {
      setMessage(depart.refus.message || 'Cette demande n’a pas pu aboutir.');
      void relire();
      return;
    }
    setMessage('Le paiement est momentanément indisponible. Réessayez dans un moment.');
  };

  const finCure = enDate(etat?.acces_cure_jusqu_au);
  const finAbonnement = enDate(etat?.acces_abonnement_jusqu_au);
  const maintenant = Date.now();
  const cureEnCours = !!finCure && finCure.getTime() > maintenant;
  const abonnee = !!finAbonnement && finAbonnement.getTime() > maintenant;

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-6">
      <h3 className="text-lg font-semibold text-gray-800 mb-6 flex items-center">
        <CreditCard className="w-5 h-5 mr-2 text-mab-aqua-texte" />
        Mon abonnement
      </h3>

      {retour === 'merci' && !abonnee && (
        <div className="mb-4 rounded-xl border border-mab-filet-aqua bg-mab-wash-2 px-4 py-3 text-sm text-mab-aqua-texte flex items-start">
          <Loader2 className="w-4 h-4 mr-2 mt-0.5 animate-spin shrink-0" />
          <span>
            Merci. Votre paiement est enregistré, l’accès s’ouvre dans quelques
            secondes — cette page se met à jour toute seule.
          </span>
        </div>
      )}

      {retour === 'annule' && !abonnee && (
        <div className="mb-4 rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-600">
          Paiement abandonné. Rien n’a été prélevé.
        </div>
      )}

      {message && (
        <div className="mb-4 rounded-xl border border-mab-filet bg-mab-wash px-4 py-3 text-sm text-mab-texte">
          {message}
        </div>
      )}

      {chargement ? (
        <p className="text-sm text-gray-500 flex items-center">
          <Loader2 className="w-4 h-4 mr-2 animate-spin" />
          Lecture de votre accès…
        </p>
      ) : cureEnCours ? (
        /* 1. Comprise dans la cure : on informe, on ne vend rien. */
        <div>
          <div className="flex items-start">
            <span className="mt-0.5 mr-3 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-mab-wash-2 text-mab-aqua-texte">
              <Check className="w-4 h-4" />
            </span>
            <div>
              <p className="font-medium text-gray-800">
                Comprise dans votre cure
              </p>
              <p className="text-sm text-gray-600 mt-1">
                L’application vous est ouverte jusqu’au{' '}
                <strong className="text-mab-aqua-texte">{enFrancais(finCure!)}</strong>.
                Il n’y a rien à payer d’ici là.
              </p>
              {abonnee && (
                <p className="text-sm text-gray-600 mt-2">
                  Vous avez également un abonnement en cours. C’est la date la
                  plus lointaine des deux qui s’applique, vous ne perdez rien.
                </p>
              )}
            </div>
          </div>
          {abonnee && (
            <button
              type="button"
              disabled={enRoute}
              onClick={() => void partir(ouvrirLePortail)}
              className="mt-4 inline-flex items-center rounded-full border border-mab-filet-aqua px-5 py-2 text-sm font-medium text-mab-aqua-texte transition-colors hover:bg-mab-wash-2 disabled:opacity-60"
            >
              Gérer mon abonnement
              <ExternalLink className="w-4 h-4 ml-2" />
            </button>
          )}
        </div>
      ) : abonnee ? (
        /* 2. Abonnée : la date, et la porte de sortie. */
        <div>
          <div className="flex items-start">
            <span className="mt-0.5 mr-3 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-mab-wash-2 text-mab-aqua-texte">
              <Check className="w-4 h-4" />
            </span>
            <div>
              <p className="font-medium text-gray-800">Abonnement actif</p>
              <p className="text-sm text-gray-600 mt-1">
                Prochaine échéance le{' '}
                <strong className="text-mab-aqua-texte">{enFrancais(finAbonnement!)}</strong>,
                {' '}{PRIX_AFFICHE} par mois.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={enRoute}
            onClick={() => void partir(ouvrirLePortail)}
            className="mt-4 inline-flex items-center rounded-full border border-mab-filet-aqua px-5 py-2 text-sm font-medium text-mab-aqua-texte transition-colors hover:bg-mab-wash-2 disabled:opacity-60"
          >
            {enRoute ? 'Ouverture…' : 'Gérer ou résilier mon abonnement'}
            <ExternalLink className="w-4 h-4 ml-2" />
          </button>
          <p className="text-xs text-gray-500 mt-2">
            Factures, changement de carte et résiliation, en quelques clics.
          </p>
        </div>
      ) : (
        /* 3. Ni cure ni abonnement : la proposition. */
        <div>
          <p className="text-gray-800">
            <strong className="text-2xl font-semibold">{PRIX_AFFICHE}</strong>
            <span className="text-gray-600"> par mois</span>
          </p>
          <ul className="mt-3 space-y-1.5 text-sm text-gray-600">
            {[
              'Vos recettes et vos menus',
              'Votre suivi de poids et vos mesures',
              'Votre parcours audio',
              'Résiliable à tout moment, en ligne',
            ].map((ligne) => (
              <li key={ligne} className="flex items-start">
                <Check className="w-4 h-4 mr-2 mt-0.5 shrink-0 text-mab-aqua" />
                {ligne}
              </li>
            ))}
          </ul>
          {/* Ce que la loi veut qu'elle sache AVANT de payer, pas après. */}
          <p className="mt-4 text-xs leading-relaxed text-gray-600">
            Abonnement mensuel, TVA {TVA} comprise, qui se renouvelle chaque
            mois tant que vous ne l'arrêtez pas. Sans engagement, résiliable en
            quelques clics depuis cette page.{' '}
            <button
              type="button"
              onClick={() => { window.location.search = '?page=cgv'; }}
              className="font-medium text-mab-aqua-texte underline underline-offset-2"
            >
              Lire les conditions
            </button>
          </p>

          <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-2xl border border-mab-filet bg-mab-wash p-3">
            <input
              type="checkbox"
              checked={renonce}
              onChange={(e) => setRenonce(e.target.checked)}
              className="mt-0.5 h-5 w-5 shrink-0 accent-mab-rose"
            />
            <span className="text-xs leading-relaxed text-ardoise-700">
              Je demande que mon accès à l'application s'ouvre{' '}
              <b className="font-semibold text-ardoise-900">immédiatement</b>, et je
              reconnais qu'en conséquence je perds mon droit de rétractation de
              quatorze jours. Je peux résilier à tout moment, sans frais.
            </span>
          </label>

          <button
            type="button"
            disabled={enRoute || !renonce}
            onClick={() => void partir(ouvrirLePaiement)}
            className="mt-5 inline-flex items-center rounded-full bg-mab-rose px-6 py-2.5 font-medium text-white transition-colors hover:bg-mab-rose-texte disabled:opacity-60"
          >
            {enRoute ? 'Ouverture du paiement…' : 'M’abonner'}
          </button>
          <p className="text-xs text-gray-500 mt-3">
            Paiement sécurisé par Stripe. Nous ne voyons ni n’enregistrons
            votre numéro de carte.
          </p>
        </div>
      )}
    </div>
  );
}
