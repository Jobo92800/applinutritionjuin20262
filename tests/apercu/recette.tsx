/*
  Banc d'aperçu de la recette : /recette.html

  CE QU'IL SERT À VOIR. Depuis le 18 décembre 2026, une recette peut n'avoir
  qu'une version (décision de Flora, §6.5 : on ne décline en quatre Paliers
  que si les proportions restent cohérentes). Deux écrans en dépendent, et
  tous deux affirmaient jusqu'ici quelque chose de faux dans ce cas-là :

  — la cliente voyait QUATRE CARTES IDENTIQUES, le même nombre de calories
    répété quatre fois, dont une portant « Adaptée à vos besoins » ;
  — le badge annonçait « Palier 2 » avec, en infobulle, « les quantités sont
    ajustées à vos besoins ». Elles ne l'étaient pas.

  Les deux recettes ci-dessous sont là pour être comparées côte à côte : la
  même recette, déclinée puis non déclinée. Si un jour quelqu'un remet quatre
  cartes sur la version unique, ça se verra ici en un coup d'œil.

  Les contextes sont remplacés par des bouchons (voir vite.config.mjs) : rien
  ne touche la base, aucune cliente n'existe.
*/
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import RecipeModal from '../../src/components/RecipeModal';
import RecetteV2Modal from '../../src/components/RecetteV2Modal';
import type { Recipe } from '../../src/types';
import '../../src/index.css';

const nutrition = (kcal: number, p: number, g: number, l: number) => ({
  kcal, protein: p, carbs: g, sugars: g * 0.55,
  fat: l, saturates: l * 0.35, fibre: 4.2, salt: 0.3,
});

const ingredients = (facteur: number) => [
  { id: '1', name: 'Pomme', ciqualCode: '13004', ciqualName: 'Pomme, pulpe et peau, crue',
    state: 'cru', grams: Math.round(150 * facteur), household: '1 pomme moyenne',
    aisle: 'fruits-legumes', source: 'Ciqual', partner: null },
  { id: '2', name: 'Flocons d\'avoine', ciqualCode: '9220', ciqualName: 'Avoine, flocons',
    state: 'sec', grams: Math.round(40 * facteur), household: '4 cuillères à soupe',
    aisle: 'epicerie-sucree', source: 'Ciqual', partner: null },
  { id: '3', name: 'Cannelle', ciqualCode: '11012', ciqualName: 'Cannelle, moulue',
    state: 'sec', grams: 1, household: '1 pincée',
    aisle: 'condiments-assaisonnements', source: 'Ciqual', partner: null },
];

const socle = {
  description: 'Un dessert tiède, sans sucre ajouté, prêt pendant que la table se débarrasse.',
  image: 'https://images.unsplash.com/photo-1568702846914-96b305d2aaeb?w=800',
  difficulty: 'facile' as const,
  prepTime: 5, cookTime: 10, servings: 1,
  categories: ['Entrée ou dessert'], dietaryPreferences: [],
  steps: ['Couper la pomme en quartiers.', 'Poêler 8 minutes à feu doux.', 'Saupoudrer de cannelle.'],
  createdBy: 'apercu', createdAt: '2026-12-18T09:00:00.000Z',
  format: 'v2' as const, status: 'publiée' as const, access: 'essentiel' as const,
  reference: 'REC-0042',
};

/* Déclinée en quatre : le cas habituel. */
const DECLINEE: Recipe = {
  ...socle,
  id: 'declinee',
  title: 'Velouté de potimarron',
  description: 'Le cas habituel : les proportions se déclinent sans abîmer la recette.',
  ingredients: ingredients(1).map((i) => ({ id: i.id, name: i.name, quantity: i.grams, unit: 'g', category: i.aisle, household: i.household, etat: i.state, partner: null })),
  nutrition: { calories: 320, protein: 9, carbs: 42, fat: 11 },
  palierAffiche: 'P2',
  tiers: {
    P1: { ingredients: ingredients(0.8), nutrition: nutrition(255, 7.2, 33.6, 8.8) },
    P2: { ingredients: ingredients(1), nutrition: nutrition(320, 9, 42, 11) },
    P3: { ingredients: ingredients(1.25), nutrition: nutrition(400, 11.3, 52.5, 13.8) },
    P4: { ingredients: ingredients(1.6), nutrition: nutrition(512, 14.4, 67.2, 17.6) },
  },
} as Recipe;

/* Version unique : le dessert qu'on ne peut pas doubler. */
const UNIQUE: Recipe = {
  ...socle,
  id: 'unique',
  title: 'Moelleux pomme-cannelle',
  description: 'Doubler le sucre d\'un moelleux ne fait pas un moelleux deux fois plus gros : ça fait un moelleux raté.',
  ingredients: ingredients(1).map((i) => ({ id: i.id, name: i.name, quantity: i.grams, unit: 'g', category: i.aisle, household: i.household, etat: i.state, partner: null })),
  nutrition: { calories: 320, protein: 9, carbs: 42, fat: 11 },
  palierAffiche: 'P2',
  tiers: { P2: { ingredients: ingredients(1), nutrition: nutrition(320, 9, 42, 11) } },
} as Recipe;

function Banc() {
  const [ouverte, setOuverte] = useState<Recipe | null>(null);
  const [relue, setRelue] = useState<Recipe | null>(null);

  const Carte = ({ recette, titre, quoi }: { recette: Recipe; titre: string; quoi: string }) => (
    <div className="rounded-2xl border border-gray-200 bg-white p-6">
      <p className="text-xs font-semibold uppercase tracking-widest text-gray-500">{titre}</p>
      <h2 className="mt-1 text-xl font-light text-gray-900">{recette.title}</h2>
      <p className="mt-2 text-sm leading-6 text-gray-600">{quoi}</p>
      <div className="mt-4 flex flex-wrap gap-2">
        <button
          onClick={() => setOuverte(recette)}
          className="rounded-full bg-mab-rose px-5 py-2 text-sm font-medium text-white"
        >
          Ce que voit la cliente
        </button>
        <button
          onClick={() => setRelue(recette)}
          className="rounded-full border border-gray-300 px-5 py-2 text-sm font-medium text-gray-700"
        >
          Ce que voit Flora
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-gray-50 p-8">
      <div className="mx-auto max-w-3xl">
        <p className="text-xs font-semibold uppercase tracking-widest text-mab-aqua-texte">Banc d'aperçu</p>
        <h1 className="mt-1 text-3xl font-light text-gray-900">
          La recette à <b className="font-semibold">version unique</b>
        </h1>
        <p className="mt-3 text-[15px] leading-7 text-gray-700">
          Comparez les deux : la version unique ne doit proposer <b>aucun choix</b>,
          et son badge ne doit <b>pas</b> annoncer un numéro de Palier.
        </p>

        <div className="mt-8 space-y-4">
          <Carte
            recette={DECLINEE}
            titre="Le cas habituel"
            quoi="Quatre Paliers. La cliente voit quatre cartes, le sien présélectionné et marqué « Adaptée à vos besoins »."
          />
          <Carte
            recette={UNIQUE}
            titre="Le cas nouveau"
            quoi="Un seul Palier. Aucune carte, une phrase qui le dit, et le badge « Version unique » à la place du numéro."
          />
        </div>
      </div>

      {ouverte && (
        <RecipeModal recipe={ouverte} isOpen onClose={() => setOuverte(null)} />
      )}
      {relue && (
        <RecetteV2Modal recipe={relue} isOpen onClose={() => setRelue(null)} />
      )}
    </div>
  );
}

createRoot(document.getElementById('racine')!).render(<Banc />);
