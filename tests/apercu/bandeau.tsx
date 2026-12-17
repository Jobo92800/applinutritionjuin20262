/*
  Banc d'aperçu du bandeau de préavis : /bandeau.html

  Celui-ci ne remplace rien du tout — le bandeau n'appelle ni le réseau ni
  le contexte d'authentification. C'est le composant exact, dans les états
  qu'une cliente rencontrera.
*/
import { createRoot } from 'react-dom/client';
import BandeauFinDAcces from '../../src/components/BandeauFinDAcces';
import '../../src/index.css';

const dans = (jours: number) =>
  new Date(Date.now() + jours * 24 * 60 * 60 * 1000).toISOString();

const CAS = [
  ['Un mois avant la fin', 28],
  ['Une semaine avant', 7],
  ['Le dernier jour', 1],
] as const;

createRoot(document.getElementById('racine')!).render(
  <div className="mx-auto max-w-2xl space-y-6 p-6">
    {CAS.map(([titre, jours]) => (
      <div key={titre}>
        <p className="surtitre mb-2">{titre}</p>
        <BandeauFinDAcces
          etat={{ acces_cure_jusqu_au: dans(jours), acces_abonnement_jusqu_au: null, role: 'user' } as never}
          onSAbonner={() => window.alert('→ écran du compte')}
        />
      </div>
    ))}
    <p className="mt-8 text-xs text-ardoise-700">
      Note : fermer un bandeau les masque tous jusqu'à demain — le refus est
      retenu pour la journée, pas par message.
    </p>
  </div>,
);
