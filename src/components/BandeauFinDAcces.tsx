/*
  Le bandeau de préavis — « votre accès se termine le … ».

  ───────────────────────────────────────────────────────────────────────────

  IL PRÉVIENT, IL NE HARCÈLE PAS

  Trois décisions de ton, et chacune peut se défaire d'une ligne de code mal
  intentionnée :

  1. PAS DE BOUTON ROSE. La charte réserve le rose à l'action principale de
     l'écran, et sur le tableau de bord cette action, c'est d'ajouter un
     repas ou de peser. Le préavis est une information, pas une vente : son
     lien est en aqua, discret, et c'est voulu.

  2. PAS DE COMPTE À REBOURS EN GROS. On écrit la date, et le nombre de
     jours en petit. « Plus que 3 jours ! » appartient au commerce en ligne,
     pas à une application de suivi alimentaire que des femmes ouvrent le
     matin en se pesant.

  3. ON PEUT LE FERMER. Il revient le lendemain — l'information est utile,
     mais pas au point de s'imposer à chaque page vue. Le refus d'un jour
     est respecté ce jour-là.

  POURQUOI SEULEMENT LES CURES : voir `preavis()` dans `acces.ts`. Une
  abonnée se renouvelle toute seule ; lui annoncer une fin serait faux.
*/
import React from 'react';
import { CalendarClock, X } from 'lucide-react';
import { preavis } from '../lib/acces';
import type { EtatDacces } from '../lib/accesApi';

/* La clé qui retient le refus du jour. */
const CLE_REFUS = 'mab.preavis.ferme-le';

const enFrancais = (d: Date) =>
  d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });

const aujourdhui = () => new Date().toISOString().slice(0, 10);

export default function BandeauFinDAcces({
  etat,
  onSAbonner,
}: {
  etat: EtatDacces | null | undefined;
  onSAbonner: () => void;
}) {
  const [ferme, setFerme] = React.useState(() => {
    try {
      return localStorage.getItem(CLE_REFUS) === aujourdhui();
    } catch {
      /* Navigation privée, stockage refusé : on affiche, c'est le moindre mal. */
      return false;
    }
  });

  const avis = preavis(etat);
  if (!avis || ferme) return null;

  const fermer = () => {
    try { localStorage.setItem(CLE_REFUS, aujourdhui()); } catch { /* sans effet */ }
    setFerme(true);
  };

  return (
    <div className="relative flex gap-3 rounded-2xl border border-mab-filet-aqua bg-mab-wash p-4 pr-10">
      <CalendarClock className="mt-0.5 h-5 w-5 shrink-0 text-mab-aqua-texte" aria-hidden="true" />

      <div className="min-w-0">
        <p className="text-sm leading-relaxed text-ardoise-900">
          Votre accès à l'application est ouvert jusqu'au{' '}
          <b className="font-semibold">{enFrancais(avis.fin)}</b>, compris dans votre cure.
        </p>
        <p className="mt-1 text-xs text-ardoise-700">
          {avis.jours === 1 ? 'Dernier jour.' : `Encore ${avis.jours} jours.`}{' '}
          Pour continuer ensuite, vous pouvez vous abonner pour 4,99 € par mois.
        </p>
        <button
          type="button"
          onClick={onSAbonner}
          className="mt-2 text-sm font-semibold text-mab-aqua-texte underline-offset-4 hover:underline"
        >
          Voir l'abonnement
        </button>
      </div>

      <button
        type="button"
        onClick={fermer}
        aria-label="Masquer ce message pour aujourd'hui"
        className="absolute right-2 top-2 rounded-full p-1.5 text-mab-gris hover:bg-mab-wash-2 hover:text-ardoise-700"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}
