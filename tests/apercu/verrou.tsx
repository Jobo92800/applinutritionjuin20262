/*
  Banc d'aperçu de l'écran de fin d'accès :  npm run apercu:verrou

  POURQUOI CE BANC EXISTE

  Cet écran ne peut se voir ni par vous ni par moi dans l'application
  réelle : les comptes `admin` ne sont jamais verrouillés (c'est voulu), et
  une cliente dont l'accès est expiré, on ne va pas lui emprunter son compte
  pour regarder une maquette.

  Sans ce banc, l'écran partirait en production sans que personne l'ait vu —
  ce qui est déjà arrivé une fois sur la carte « Mon abonnement ».

  CE QUI EST REMPLACÉ, ET POURQUOI C'EST HONNÊTE

  Deux choses seulement : la déconnexion (qui appellerait Supabase) et la
  carte d'abonnement (qui appellerait le serveur pour savoir où en est le
  compte). Tout le reste — le texte, la mise en page, les couleurs, les
  espacements — est le vrai composant, importé tel quel. Ce qu'on voit ici
  est ce qui s'affichera.
*/
import React from 'react';
import { createRoot } from 'react-dom/client';
import AccesTermine from '../../src/components/AccesTermine';
import '../../src/index.css';

const CAS = [
  {
    titre: 'Cure terminée il y a deux semaines',
    etat: { acces_cure_jusqu_au: '2026-12-03T00:00:00.000Z', acces_abonnement_jusqu_au: null, role: 'user' },
  },
  {
    titre: 'Abonnement arrêté',
    etat: { acces_cure_jusqu_au: '2026-06-01T00:00:00.000Z', acces_abonnement_jusqu_au: '2026-11-30T00:00:00.000Z', role: 'user' },
  },
  {
    titre: 'Aucune date connue',
    etat: { acces_cure_jusqu_au: null, acces_abonnement_jusqu_au: null, role: 'user' },
  },
];

function Banc() {
  const [i, setI] = React.useState(0);
  return (
    <div>
      <div style={{
        position: 'sticky', top: 0, zIndex: 10, display: 'flex', gap: 8,
        padding: '10px 14px', background: '#152b2c', flexWrap: 'wrap',
      }}>
        {CAS.map((c, n) => (
          <button key={c.titre} onClick={() => setI(n)} style={{
            padding: '6px 12px', borderRadius: 999, border: 0, cursor: 'pointer',
            fontSize: 13, fontFamily: 'Poppins, sans-serif',
            background: n === i ? '#3bbfbf' : 'rgba(255,255,255,.14)',
            color: n === i ? '#0f4344' : '#cfeded',
          }}>{c.titre}</button>
        ))}
      </div>
      <AccesTermine etat={CAS[i].etat as never} />
    </div>
  );
}

createRoot(document.getElementById('racine')!).render(<Banc />);
