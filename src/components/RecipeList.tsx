import { useState, useEffect, useMemo } from 'react';
import { Heart, Clock, Users, ChefHat, UtensilsCrossed, X } from 'lucide-react';
import { useData } from '../contexts/DataContext';
import { Recipe } from '../types';
import { SemaineParcours, semaineEnCours, respecteLaConsigne, filtreUtile } from '../lib/semaineParcours';
import { Criteres, CRITERES_VIDES, appliquer, nombreActifs } from '../lib/filtresRecettes';
import FiltresRecettes from './FiltresRecettes';
import RecipeModal from './RecipeModal';

interface RecipeListProps {
  onRecipeSelect?: (recipe: Recipe) => void;
}

/*
  Le même pictogramme que sur les pilules de filtre.

  C'est tout l'intérêt : la cliente coche 🥣 en haut et retrouve 🥣 sur les
  cartes. Deux signes différents pour la même chose obligeraient à relire.
*/
const PICTO: Record<string, string> = {
  'Petit-déjeuner': '🥣', 'Déjeuner': '🥗', 'Dîner': '🍽️', 'Collation': '🍎',
  'Entrée': '🥄', 'Plat principal': '🍲', 'Dessert': '🍮', 'Boisson': '🥤',
};

export default function RecipeList({ onRecipeSelect }: RecipeListProps) {
  const { recipes, favorites, toggleFavorite } = useData();
  const [criteres, setCriteres] = useState<Criteres>(CRITERES_VIDES);
  const [selectedRecipe, setSelectedRecipe] = useState<Recipe | null>(null);

  /*
    La semaine du parcours : quand l'étape du moment porte une consigne, la
    page s'ouvre sur les recettes qui la respectent. La cliente peut lever le
    filtre d'un geste — on l'accompagne, on ne l'enferme pas.
  */
  const [semaine, setSemaine] = useState<SemaineParcours | null>(null);
  const [consigneLevee, setConsigneLevee] = useState(false);
  useEffect(() => { semaineEnCours().then(setSemaine).catch(() => setSemaine(null)); }, []);
  const consigneActive = !!semaine && filtreUtile(semaine.filtres) && !consigneLevee;

  /*
    La consigne de la semaine s'applique AVANT les filtres de la cliente, et
    les compteurs des pilules sont calculés sur ce qui reste. Autrement une
    pilule annoncerait « 12 » et n'en donnerait que 3 : le compte porterait
    sur un catalogue que l'écran ne montre pas.
  */
  const catalogue = useMemo(
    () => (consigneActive ? recipes.filter(r => respecteLaConsigne(r, semaine!.filtres)) : recipes),
    [recipes, consigneActive, semaine],
  );

  const resultats = useMemo(
    () => appliquer(catalogue, criteres, favorites),
    [catalogue, criteres, favorites],
  );

  const handleRecipeClick = (recipe: Recipe) => {
    setSelectedRecipe(recipe);
    onRecipeSelect?.(recipe);
  };

  const filtre = nombreActifs(criteres) > 0 || criteres.recherche.trim() !== '';

  return (
    <div className="space-y-6">
      <div>
        <h1 className="titre-1">Recettes</h1>
        <p className="mt-2 text-ardoise-600">
          {/*
            « 20 sur 64 » se comprend ; « 20 recettes » laisse croire que le
            catalogue en compte vingt. Dès qu'un tri est en cours, on dit sur
            combien il porte.
          */}
          {resultats.length === 0
            ? 'Aucune recette'
            : <><span className="font-semibold text-ardoise-800">{resultats.length}</span> recette{resultats.length > 1 ? 's' : ''}</>}
          {(filtre || consigneActive) && ` sur ${recipes.length}`}
          {consigneActive && ' pour votre semaine'}
        </p>
      </div>

      {/* La consigne de la semaine, quand l'étape du parcours en porte une. */}
      {semaine && filtreUtile(semaine.filtres) && (
        <div className={`flex items-start gap-3 rounded-2xl border p-4 ${
          consigneActive ? 'border-marine-200 bg-marine-50' : 'border-mab-filet bg-white'}`}>
          <UtensilsCrossed className={`mt-0.5 h-5 w-5 flex-shrink-0 ${consigneActive ? 'text-marine-700' : 'text-ardoise-400'}`} />
          <div className="min-w-0 flex-1">
            <p className="surtitre">Étape {semaine.numero} · {semaine.titre}</p>
            <p className="mt-1 text-[15px] leading-7 text-ardoise-700">{semaine.consigne}</p>
            {!consigneActive && (
              <button type="button" onClick={() => setConsigneLevee(false)}
                className="mt-2 text-sm font-semibold text-mab-aqua-texte hover:underline">
                Revoir seulement les recettes de la semaine
              </button>
            )}
          </div>
          {consigneActive && (
            <button type="button" onClick={() => setConsigneLevee(true)}
              title="Voir toutes les recettes"
              className="flex-shrink-0 rounded-full p-2 text-ardoise-500 transition-colors hover:bg-white">
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      )}

      <FiltresRecettes
        recettes={catalogue}
        favoris={favorites}
        criteres={criteres}
        onChange={setCriteres}
        nombreResultats={resultats.length}
      />

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
        {resultats.map((recipe) => (
          <div
            key={recipe.id}
            className="cursor-pointer overflow-hidden rounded-2xl border border-mab-filet bg-white
                       transition-colors duration-200 hover:border-marine-250 hover:shadow-carte"
            onClick={() => handleRecipeClick(recipe)}
          >
            <div className="relative">
              <img src={recipe.image} alt={recipe.title} className="h-48 w-full object-cover" />
              <button
                onClick={(e) => { e.stopPropagation(); toggleFavorite(recipe.id); }}
                aria-label={favorites.includes(recipe.id) ? 'Retirer des favoris' : 'Ajouter aux favoris'}
                className="absolute right-4 top-4 rounded-full bg-white/90 p-2 shadow-carte
                           backdrop-blur-sm transition-colors hover:bg-white"
              >
                <Heart className={`h-5 w-5 ${
                  favorites.includes(recipe.id) ? 'fill-current text-rose-500' : 'text-ardoise-600'}`} />
              </button>
              {/*
                Les étiquettes de la carte sont toutes en aqua.

                Elles étaient colorées une par une — « Dîner » en magenta,
                « difficile » en rouge. Le magenta est la couleur de
                l'action : posé sur cinquante cartes, il ne désigne plus
                rien. Ici l'aqua structure, comme partout ailleurs.
              */}
              <div className="absolute bottom-4 left-4 flex flex-wrap gap-1">
                {(recipe.categories || []).slice(0, 2).map((category, index) => (
                  <span key={index}
                    className="rounded-full bg-white/95 px-2.5 py-1 text-xs font-medium
                               text-mab-aqua-texte backdrop-blur-sm">
                    {PICTO[category] && <span aria-hidden="true">{PICTO[category]} </span>}
                    {category}
                  </span>
                ))}
                {recipe.dietaryPreferences && recipe.dietaryPreferences.length > 0 && (
                  <span className="rounded-full bg-white/95 px-2.5 py-1 text-xs font-medium
                                   text-mab-aqua-texte backdrop-blur-sm">
                    🌱 {recipe.dietaryPreferences.length}
                  </span>
                )}
              </div>
            </div>

            <div className="p-6">
              <h3 className="mb-2 line-clamp-1 text-xl font-semibold text-ardoise-800">{recipe.title}</h3>
              <p className="mb-4 line-clamp-2 text-sm text-ardoise-600">{recipe.description ?? ''}</p>

              <div className="flex items-center justify-between text-sm text-ardoise-500">
                <div className="flex items-center space-x-1">
                  <Clock className="h-4 w-4" />
                  <span>{(recipe.prepTime || 0) + (recipe.cookTime || 0)} min</span>
                </div>
                <div className="flex items-center space-x-1">
                  <Users className="h-4 w-4" />
                  <span>{recipe.servings} portion{recipe.servings > 1 ? 's' : ''}</span>
                </div>
                <div className="flex items-center space-x-1">
                  <ChefHat className="h-4 w-4" />
                  <span>{recipe.nutrition.calories} kcal</span>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {resultats.length === 0 && (
        <div className="py-12 text-center">
          <ChefHat className="mx-auto mb-4 h-16 w-16 text-ardoise-300" />
          <h3 className="mb-2 text-xl font-medium text-ardoise-600">Aucune recette trouvée</h3>
          {consigneActive ? (
            <>
              <p className="text-ardoise-500">
                Aucune recette ne correspond à la fois à vos critères et à la consigne de la semaine.
              </p>
              <button type="button" onClick={() => setConsigneLevee(true)} className="bouton-second mt-4">
                Voir toutes les recettes
              </button>
            </>
          ) : (
            <>
              <p className="text-ardoise-500">Aucune recette ne porte tous les critères posés.</p>
              {filtre && (
                <button type="button" onClick={() => setCriteres(CRITERES_VIDES)} className="bouton-second mt-4">
                  Effacer les filtres
                </button>
              )}
            </>
          )}
        </div>
      )}

      {selectedRecipe && (
        <RecipeModal
          recipe={selectedRecipe}
          isOpen={!!selectedRecipe}
          onClose={() => setSelectedRecipe(null)}
        />
      )}
    </div>
  );
}
