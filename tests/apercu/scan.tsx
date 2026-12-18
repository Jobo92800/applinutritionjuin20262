/*
  Banc d'aperçu du scan photo : /scan.html

  L'écran est caché en production (`ANALYSE_PHOTO` dans fonctionnalites.ts),
  donc c'est le SEUL endroit où on peut le regarder. Le serveur est remplacé
  par une réponse écrite à la main : aucune photo ne part, aucun appel n'est
  facturé, et on voit l'écran tel que la cliente le verra.

  Ce qu'il faut vérifier à l'œil :
  — l'avertissement de Flora est lisible, pas noyé ;
  — « ✓ lues sur l'étiquette » ou « ≈ estimées à l'œil » se distinguent ;
  — il ne reste AUCUN bouton de sauvegarde ni onglet d'historique ;
  — le compteur de scans restants se voit.
*/
import { createRoot } from 'react-dom/client';
import FoodAnalysis from '../../src/components/FoodAnalysis';
import '../../src/index.css';

/* La fonction Supabase, remplacée. Deux réponses au choix selon l'horloge :
   une étiquette lue, puis une estimation à l'œil, pour voir les deux. */
let tour = 0;
const vraiFetch = window.fetch.bind(window);
window.fetch = (async (entree: any, init?: any) => {
  const url = typeof entree === 'string' ? entree : entree?.url || '';
  if (url.includes('/functions/v1/analyze-food')) {
    await new Promise((r) => setTimeout(r, 900));
    tour += 1;
    const lue = tour % 2 === 1;
    return new Response(JSON.stringify(lue ? {
      mealName: 'Yaourt nature brassé',
      foods: [{ name: 'Yaourt nature brassé', portionGrams: 125, calories: 94, protein: 4.8, carbs: 6.1, fat: 5.4 }],
      totalCalories: 94, totalProtein: 4.8, totalCarbs: 6.1, totalFat: 5.4,
      etiquetteLue: true,
      notes: 'Valeurs reprises du tableau nutritionnel au dos du pot.',
      restants: 2,
    } : {
      mealName: 'Assiette de légumes rôtis',
      foods: [
        { name: 'Courgette rôtie', portionGrams: 120, calories: 38, protein: 1.8, carbs: 4.2, fat: 1.5 },
        { name: 'Poivron rouge', portionGrams: 90, calories: 29, protein: 0.9, carbs: 5.4, fat: 0.3 },
        { name: 'Huile d\'olive', portionGrams: 10, calories: 90, protein: 0, carbs: 0, fat: 10 },
      ],
      totalCalories: 157, totalProtein: 2.7, totalCarbs: 9.6, totalFat: 11.8,
      etiquetteLue: false,
      notes: 'Aucune étiquette visible. La quantité d\'huile est la plus incertaine.',
      restants: 1,
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }
  return vraiFetch(entree, init);
}) as typeof window.fetch;

createRoot(document.getElementById('racine')!).render(
  <div className="min-h-screen bg-gray-50 p-8">
    <div className="mx-auto max-w-3xl">
      <p className="mb-6 text-xs font-semibold uppercase tracking-widest text-mab-aqua-texte">
        Banc d'aperçu — rien ne part, rien n'est facturé
      </p>
      <FoodAnalysis />
    </div>
  </div>
);
