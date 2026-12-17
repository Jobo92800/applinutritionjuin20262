/*
  Banc d'aperçu de ce qu'une cliente voit avant de payer : /abonnement.html

  La carte « Mon abonnement » est ici le VRAI composant — case à cocher
  comprise —, avec le serveur remplacé par une réponse écrite à la main.
  La page des conditions est le vrai composant aussi.

  C'est le seul moyen de les regarder : l'interrupteur `ABONNEMENT` est
  fermé, et de toute façon un compte admin ne voit jamais la proposition.
*/
import { createRoot } from 'react-dom/client';
import MonAbonnement from '../../src/components/MonAbonnement';
import ConditionsAbonnement from '../../src/components/ConditionsAbonnement';
import '../../src/index.css';

/* Ni cure ni abonnement : la proposition. */
window.fetch = (async (url: string) => {
  if (String(url).includes('/api/acces')) {
    return new Response(JSON.stringify({
      role: 'user', acces_cure_jusqu_au: null, acces_abonnement_jusqu_au: null,
    }), { status: 200 });
  }
  return new Response('{}', { status: 404 });
}) as typeof fetch;

createRoot(document.getElementById('racine')!).render(
  <div className="mx-auto max-w-3xl space-y-10 p-6">
    <div>
      <p className="surtitre mb-2">Sur l'écran du compte</p>
      <div className="rounded-xl border border-gray-200 bg-white p-6">
        <MonAbonnement />
      </div>
    </div>
    <div>
      <p className="surtitre mb-2">La page des conditions</p>
      <ConditionsAbonnement />
    </div>
  </div>,
);
