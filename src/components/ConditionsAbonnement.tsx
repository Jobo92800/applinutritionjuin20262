/*
  Les conditions de l'abonnement — la page que la cliente doit pouvoir lire
  AVANT de payer, et retrouver après.

  ───────────────────────────────────────────────────────────────────────────

  CE TEXTE EST UN BROUILLON STRUCTURÉ, PAS UN AVIS JURIDIQUE

  Il contient les mentions que le code de la consommation impose à un
  abonnement vendu en ligne à un particulier : qui vend, quoi, à quel prix
  TTC, pour combien de temps, comment on résilie, et ce qu'il advient du
  droit de rétractation. Chaque paragraphe est écrit pour être lu par une
  femme de soixante ans, pas par un juriste.

  Il doit être relu par le comptable de Jonathan — au minimum pour
  l'identité de la société — et, si possible, par un conseil. Ce qui est
  écrit ici engage MAbeautyplus.

  LES TROIS OBLIGATIONS QUI ONT FAÇONNÉ CETTE PAGE

  1. RÉSILIATION EN TROIS CLICS (article L215-1-1, en vigueur depuis le
     1ᵉʳ juin 2023). Un contrat conclu en ligne doit pouvoir être résilié en
     ligne, par un chemin permanent, simple et direct. Ici : « Mon compte »
     puis « Gérer ou résilier mon abonnement », qui ouvre le portail de
     paiement où la résiliation est un bouton. Pas de courrier, pas
     d'appel, pas de motif à donner.

  2. DROIT DE RÉTRACTATION DE QUATORZE JOURS (L221-18), et ce qui s'y
     substitue : l'accès à l'application étant ouvert immédiatement, la
     cliente demande expressément cette exécution immédiate et reconnaît
     qu'elle perd alors son droit de rétractation (L221-28). C'est une case
     à cocher, pas une ligne noyée dans un bloc — et sans elle, le paiement
     ne part pas.

  3. RECONDUCTION. L'abonnement est mensuel et se renouvelle tant qu'on ne
     le résilie pas. On l'écrit, en toutes lettres, avant de payer.
*/
import { SOCIETE, mentionsManquantes, PRIX_TTC, TVA } from '../lib/societe';
import { useAuth } from '../contexts/AuthContext';

const Ligne = ({ titre, valeur }: { titre: string; valeur: string }) => (
  <div className="flex flex-wrap gap-x-2 py-1">
    <span className="text-ardoise-700">{titre}</span>
    <span className="font-medium text-ardoise-900">{valeur || '—'}</span>
  </div>
);

const Section = ({ titre, children }: { titre: string; children: React.ReactNode }) => (
  <section className="mt-8">
    <h2 className="titre-2 mb-2">{titre}</h2>
    <div className="space-y-3 text-sm leading-relaxed text-ardoise-700">{children}</div>
  </section>
);

export default function ConditionsAbonnement() {
  const { user } = useAuth();
  const manquantes = mentionsManquantes();

  return (
    <div className="mx-auto max-w-texte">
      <h1 className="titre-1 mb-3">
        Les conditions de <b>l'abonnement</b>
      </h1>
      <p className="chapeau mb-6">
        Ce que vous payez, ce que vous recevez, et comment vous arrêtez quand
        vous le souhaitez.
      </p>

      {/*
        L'avertissement ne s'affiche qu'à l'administration : une cliente n'a
        pas à lire nos problèmes internes. Mais il doit être impossible à
        manquer de notre côté — ces conditions ne valent rien tant que
        l'identité du vendeur n'y figure pas.
      */}
      {manquantes.length > 0 && user?.role === 'admin' && (
        <div className="mb-6 rounded-2xl border border-mab-filet-rose bg-mab-rose-wash p-4 text-sm text-mab-rose-texte">
          <b className="font-semibold">À compléter avant toute ouverture :</b>{' '}
          {manquantes.join(', ')}. Ces valeurs se posent dans
          <code className="mx-1 rounded bg-white px-1">src/lib/societe.ts</code>
          et un contrôle du banc d'essai empêche d'ouvrir l'abonnement tant
          qu'elles manquent.
        </div>
      )}

      <Section titre="Qui vend">
        <div className="rounded-2xl border border-mab-filet bg-white p-4">
          <Ligne titre="Société" valeur={`${SOCIETE.denomination} ${SOCIETE.formeJuridique}`.trim()} />
          <Ligne titre="Capital" valeur={SOCIETE.capital} />
          <Ligne titre="SIRET" valeur={SOCIETE.siret} />
          <Ligne titre="Immatriculation" valeur={SOCIETE.rcs} />
          <Ligne titre="TVA intracommunautaire" valeur={SOCIETE.tvaIntracom} />
          <Ligne titre="Siège" valeur={SOCIETE.adresse} />
          <Ligne titre="Courriel" valeur={SOCIETE.email} />
          <Ligne titre="Téléphone" valeur={SOCIETE.telephone} />
          <Ligne titre="Directeur de la publication" valeur={SOCIETE.directeurPublication} />
        </div>
      </Section>

      <Section titre="Ce que comprend l'abonnement">
        <p>
          L'accès à l'application MAbeautyplus Nutrition : vos recettes et vos
          menus, votre suivi de poids et de mesures, votre parcours audio et
          votre liste de courses.
        </p>
        <p>
          L'abonnement ne comprend aucune séance en centre, aucun produit, et
          ne remplace pas l'accompagnement de votre thérapeute.
        </p>
      </Section>

      <Section titre="Le prix">
        <p>
          <b className="font-semibold text-ardoise-900">{PRIX_TTC} par mois, toutes taxes comprises</b>{' '}
          (TVA {TVA}). C'est le montant prélevé, sans frais de dossier ni frais
          d'activation.
        </p>
        <p>
          Le paiement est effectué par carte bancaire, par notre prestataire
          Stripe. Ni MAbeautyplus ni l'application ne voient ni n'enregistrent
          votre numéro de carte.
        </p>
      </Section>

      <Section titre="La durée, et le renouvellement">
        <p>
          L'abonnement est conclu pour un mois, et{' '}
          <b className="font-semibold text-ardoise-900">se renouvelle automatiquement chaque mois</b>{' '}
          tant que vous ne l'arrêtez pas. Il n'y a aucune durée minimale et
          aucun engagement.
        </p>
        <p>
          Si vous êtes en cure dans un centre MAbeautyplus, l'application vous
          est déjà comprise pendant toute la durée de votre parcours. Vous
          n'avez rien à payer pendant cette période, et nous vous le disons
          sur votre écran de compte.
        </p>
      </Section>

      <Section titre="Comment arrêter">
        <p>
          Depuis <b className="font-semibold text-ardoise-900">Mon compte</b>, cliquez sur{' '}
          <b className="font-semibold text-ardoise-900">Gérer ou résilier mon abonnement</b>, puis
          sur Annuler l'abonnement. C'est tout : pas de courrier, pas d'appel,
          aucun motif à donner.
        </p>
        <p>
          La résiliation prend effet à la fin du mois déjà payé. Vous gardez
          l'application jusqu'à cette date, et{' '}
          <b className="font-semibold text-ardoise-900">vos données sont conservées</b> ensuite :
          si vous revenez un jour, vous retrouvez votre courbe de poids et
          votre parcours là où vous les aviez laissés.
        </p>
      </Section>

      <Section titre="Le droit de rétractation">
        <p>
          Un achat en ligne ouvre normalement un délai de quatorze jours pour
          changer d'avis.
        </p>
        <p>
          L'application vous étant ouverte immédiatement après le paiement,
          vous demandez expressément, en cochant la case prévue avant de
          payer, que ce service commence tout de suite — et vous reconnaissez
          qu'en conséquence{' '}
          <b className="font-semibold text-ardoise-900">vous perdez ce droit de rétractation</b>.
        </p>
        <p>
          Si vous préférez le conserver, n'acceptez pas cette case et
          attendez : vous pourrez vous abonner plus tard. Et dans tous les
          cas, vous pouvez résilier à tout moment, sans frais.
        </p>
      </Section>

      <Section titre="En cas de difficulté">
        <p>
          Écrivez-nous à {SOCIETE.email || '—'}, ou parlez-en à votre
          thérapeute en centre. Si un désaccord persiste, vous pouvez saisir
          gratuitement un médiateur de la consommation.
        </p>
      </Section>

      <p className="mt-10 text-xs text-ardoise-700">
        Ces conditions s'appliquent à l'abonnement à l'application. Elles ne
        remplacent pas le contrat de cure signé en centre.
      </p>
    </div>
  );
}
