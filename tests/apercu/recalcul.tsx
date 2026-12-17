/*
  Banc d'aperçu du recalcul en masse : /recalcul.html

  Le serveur est remplacé par des réponses écrites à la main — c'est tout
  l'intérêt : on voit le tableau de résultats, y compris la liste des
  « calculs plus courts », sans avoir à faire tourner un vrai balayage sur
  deux cents clientes.

  Les chiffres imitent le cas réel du 17 décembre 2026 : presque tout le
  monde sans date, quelques fiches introuvables, et deux cas à regarder.
*/
import { createRoot } from 'react-dom/client';
import RecalculDesAcces from '../../src/components/RecalculDesAcces';
import '../../src/index.css';

const PAGES = [
  {
    traites: 25, suivant: 25,
    compte: { prolongees: 18, inchangees: 1, raccourcies: 1, sansCure: 3, sansFiche: 2, v2Muette: 0 },
    exemples: [{ email: 'marie.l@exemple.fr', enBase: '2027-04-02T00:00:00.000Z', calculee: '2027-01-07T00:00:00.000Z', cures: 2, mois: 3 }],
    orphelines: [
      { id: 'p1', email: 'test1@mabeautyplus.fr', nom: 'jojo test', inscriteLe: '2026-06-14T00:00:00Z' },
      { id: 'p2', email: 'claudine.perez@orange.fr', nom: 'Claudine Perez', inscriteLe: '2026-09-02T00:00:00Z' },
    ],
    sansContrat: [],
  },
  {
    traites: 25, suivant: 50,
    compte: { prolongees: 14, inchangees: 0, raccourcies: 1, sansCure: 6, sansFiche: 4, v2Muette: 0 },
    exemples: [{ email: 'sylvie.b@exemple.fr', enBase: '2027-02-15T00:00:00.000Z', calculee: '2026-12-01T00:00:00.000Z', cures: 1, mois: 6 }],
    orphelines: [
      { id: 'p3', email: 'essai.appli+2@gmail.com', nom: null, inscriteLe: '2026-07-21T00:00:00Z' },
      { id: 'p4', email: 'm.durand@wanadoo.fr', nom: 'Martine Durand', inscriteLe: '2026-10-30T00:00:00Z' },
    ],
    sansContrat: [
      { id: 'p6', email: 'nadine.k@free.fr', nom: 'Nadine K.', inscriteLe: '2026-11-18T00:00:00Z' },
    ],
  },
  {
    traites: 12, suivant: null,
    compte: { prolongees: 5, inchangees: 0, raccourcies: 0, sansCure: 4, sansFiche: 2, v2Muette: 1 },
    exemples: [],
    orphelines: [
      { id: 'p5', email: 'demo@mabeautyplus.fr', nom: 'Demo centre', inscriteLe: '2026-05-05T00:00:00Z' },
    ],
    sansContrat: [],
  },
];

let tour = 0;
window.fetch = (async (url: string, options?: unknown) => {
  if (String(url).includes('/api/admin-parcours')) {
    await new Promise((r) => setTimeout(r, 300));
    const corps = JSON.parse(String((options as RequestInit)?.body || '{}'));
    if (corps.action === 'chercher') {
      return new Response(JSON.stringify({ comptes: [
        { id: 's1', email: 'flora@mabeautyplus.fr', nom: 'Flora F.', inscriteLe: '2026-03-02', role: 'user' },
        { id: 's2', email: 'nicolas@mabeautyplus.fr', nom: 'Nicolas M.', inscriteLe: '2026-02-11', role: 'therapeute' },
        { id: 's3', email: 'sandra.p@gmail.com', nom: 'Sandra test', inscriteLe: '2026-09-19', role: 'user' },
      ] }), { status: 200 });
    }
    return new Response(JSON.stringify({ ok: true, role: 'therapeute' }), { status: 200 });
  }
  if (String(url).includes('/api/acces-recalcul')) {
    await new Promise((r) => setTimeout(r, 450));   /* le temps d'une vraie lecture */
    const page = PAGES[Math.min(tour, PAGES.length - 1)];
    tour += 1;
    if (page.suivant === null) tour = 0;
    return new Response(JSON.stringify(page), { status: 200 });
  }
  return new Response('{}', { status: 404 });
}) as typeof fetch;

createRoot(document.getElementById('racine')!).render(
  <div className="mx-auto max-w-3xl p-6">
    <RecalculDesAcces />
  </div>,
);
