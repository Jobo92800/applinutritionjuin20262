/*
  Remplace la carte « Mon abonnement », qui interroge le serveur. On montre
  sa forme au repos : le titre, le prix, les quatre points et le bouton rose.
  Le vrai composant est éprouvé ailleurs ; ici on regarde la MISE EN PAGE de
  l'écran qui l'accueille.
*/
import React from 'react';
import { CreditCard } from 'lucide-react';

export default function MonAbonnementApercu() {
  return (
    <div className="rounded-2xl border border-mab-filet bg-white p-5">
      <div className="mb-3 flex items-center gap-2">
        <CreditCard className="h-5 w-5 text-mab-aqua-texte" aria-hidden="true" />
        <h2 className="text-lg font-semibold text-ardoise-900">Mon abonnement</h2>
      </div>
      <p className="mb-4 text-sm leading-relaxed text-ardoise-700">
        Gardez l'application pour <b className="font-semibold">4,99 €</b> par mois,
        sans engagement. Résiliable à tout moment.
      </p>
      <ul className="mb-5 space-y-2 text-sm text-ardoise-700">
        <li>Vos recettes et votre semaine</li>
        <li>Votre courbe de poids</li>
        <li>Votre parcours audio</li>
        <li>Votre liste de courses</li>
      </ul>
      <button type="button" className="bouton-action w-full">M'abonner</button>
    </div>
  );
}
