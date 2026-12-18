import { useState, useEffect, useMemo } from 'react';
import { X, Clock, Users, ChefHat, Heart, Zap } from 'lucide-react';
import { Recipe } from '../types';
import { useData } from '../contexts/DataContext';
import { useAuth } from '../contexts/AuthContext';
import { getNutritionRecommendations } from '../utils/nutritionCalculator';
import { cibleDuRepas, versionLaPlusProche, choixUtile, type VersionRecette } from '../lib/cibleRepas';
import { NutritionComplete, TextesRecette, Partenaires, BadgePalier } from './RecetteV2';
import {
  PALIERS, Palier, CALORIES_DU_PALIER,
  contenuDuPalier, nutritionHeritee, ingredientsHerites, estVersionUnique,
} from '../lib/palier';

interface RecipeModalProps {
  recipe: Recipe;
  isOpen: boolean;
  onClose: () => void;
  /** Le repas visé, quand on l'ouvre depuis le calendrier : la cible en dépend. */
  repas?: string;
}

export default function RecipeModal({ recipe, isOpen, onClose, repas }: RecipeModalProps) {
  const { favorites, toggleFavorite } = useData();
  const { user } = useAuth();
  const [selectedVariant, setSelectedVariant] = useState<any>(null);
  /* La cliente a-t-elle choisi elle-même ? Alors on ne la contredit plus. */
  const [choisiParElle, setChoisiParElle] = useState(false);

  /*
    Le Palier regardé, pour une recette v2.

    Le sien est celui du suivi : c'est lui qui s'ouvre, et lui que portent le
    calendrier et la liste de courses. Les trois autres sont là pour une
    raison précise — elle cuisine souvent pour quelqu'un d'autre, dont les
    besoins ne sont pas les siens. Regarder le Palier de son mari ne change
    pas le sien : le choix ne vaut que pour cet écran, et l'écran repart
    toujours du sien à la réouverture.
  */
  const [palierChoisi, setPalierChoisi] = useState<Palier | null>(null);
  useEffect(() => { if (!isOpen) setPalierChoisi(null); }, [isOpen]);

  /*
    Quelle version correspond à ses besoins.

    L'application connaît déjà ses besoins de la journée ; il ne manquait que
    le rapprochement avec les trois versions de la recette. On ne décide rien
    d'irréversible : la version conseillée est simplement pré-sélectionnée et
    porte une pastille, les autres restent à un clic.
  */
  const conseil = useMemo(() => {
    const profil = user?.profile || {};
    const journee = getNutritionRecommendations({
      gender: profil.gender || 'femme',
      age: profil.age || '31-70',
      activityLevel: profil.activityLevel || 'moderee',
      metabolism: profil.metabolism || 'normal',
    }).dailyTargets.calories;

    const versions: VersionRecette[] = [
      { id: null, nom: 'Version originale', calories: recipe.nutrition?.calories || 0 },
      ...(recipe.variants || []).map((v) => ({
        id: v.id, nom: v.name, calories: v.nutrition?.calories || 0,
      })),
    ];
    if (!choixUtile(versions)) return null;

    const cible = cibleDuRepas(journee, recipe.categories || [], repas);
    return versionLaPlusProche(versions, cible);
  }, [user, recipe, repas]);

  /* Pré-sélection à l'ouverture, et seulement tant qu'elle n'a rien choisi. */
  useEffect(() => {
    if (!isOpen || choisiParElle || !conseil) return;
    setSelectedVariant(conseil.id ? (recipe.variants || []).find((v) => v.id === conseil.id) ?? null : null);
  }, [isOpen, conseil, choisiParElle, recipe.variants]);

  /* Chaque ouverture repart du conseil. */
  useEffect(() => { if (!isOpen) setChoisiParElle(false); }, [isOpen]);

  if (!isOpen) return null;

  /* Le Palier affiché : celui qu'elle regarde, à défaut le sien. */
  const sonPalier = recipe.palierAffiche;
  const palierVu: Palier | undefined = palierChoisi || sonPalier;
  const estV2 = recipe.format === 'v2' && !!palierVu;

  /*
    La recette n'a-t-elle qu'une version ? Question posée AVANT de dessiner :
    elle change le bloc des quantités et le badge, pas seulement un texte.
  */
  const versionUnique = estVersionUnique(recipe.tiers);

  // Utiliser le Palier regardé (v2), la variante sélectionnée (v1), ou la recette telle quelle
  const currentRecipe = estV2
    ? (() => {
        const c = contenuDuPalier(recipe.tiers, palierVu!);
        return {
          ...recipe,
          palierAffiche: palierVu!,
          ingredients: ingredientsHerites(c.ingredients),
          nutrition: nutritionHeritee(c.nutrition),
        };
      })()
    : selectedVariant
    ? { 
        ...recipe, 
        ingredients: selectedVariant.ingredients,
        nutrition: selectedVariant.nutrition,
        prepTime: selectedVariant.prepTime || recipe.prepTime,
        servings: selectedVariant.servings || recipe.servings,
        steps: selectedVariant.steps || recipe.steps
      }
    : recipe;

  const getDifficultyColor = (difficulty: string) => {
    switch (difficulty) {
      case 'facile': return 'text-green-600 bg-green-100';
      case 'moyen': return 'text-yellow-600 bg-yellow-100';
      case 'difficile': return 'text-red-600 bg-red-100';
      default: return 'text-gray-600 bg-gray-100';
    }
  };

  const getCategoryIcon = (category: string) => {
    switch (category.toLowerCase()) {
      case 'petit-déjeuner': return '🌅';
      case 'déjeuner': return '🍽️';
      case 'dîner': return '🌙';
      case 'collation': return '🍎';
      default: return '🍴';
    }
  };


  return (
      <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl max-w-4xl w-full max-h-[90vh] overflow-hidden shadow-flottante">
          {/* Header avec image */}
          <div className="relative h-64 md:h-80">
            <img
              src={recipe.image}
              alt={recipe.title}
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-mab-encre/60 via-transparent to-transparent" />
            
            {/* Boutons en overlay */}
            <div className="absolute top-4 right-4 flex space-x-2">
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  toggleFavorite(recipe.id);
                }}
                className="p-3 bg-white/90 backdrop-blur-sm rounded-full hover:bg-white transition-colors shadow-carte"
              >
                <Heart
                  className={`w-5 h-5 ${
                    favorites.includes(recipe.id)
                      ? 'text-red-500 fill-current'
                      : 'text-gray-600'
                  }`}
                />
              </button>
              <button
                onClick={onClose}
                className="p-3 bg-white/90 backdrop-blur-sm rounded-full hover:bg-white transition-colors shadow-carte"
              >
                <X className="w-5 h-5 text-gray-600" />
              </button>
            </div>

            {/* Titre et badges en overlay */}
            <div className="absolute bottom-6 left-6 right-6">
              <div className="absolute inset-0 bg-gradient-to-t from-mab-encre/80 via-mab-encre/50 to-mab-encre/30" />
              <div className="relative z-10">
                <div className="flex flex-wrap gap-2 mb-3">
                  <BadgePalier recipe={currentRecipe} />
                  <span className={`px-3 py-1 rounded-full text-sm font-medium capitalize ${getDifficultyColor(recipe.difficulty)}`}>
                    {recipe.difficulty}
                  </span>
                  <span className="px-3 py-1 bg-white/20 backdrop-blur-sm text-white rounded-full text-sm font-medium">
                    {getCategoryIcon(recipe.categories[0] || '')} {recipe.categories[0] || 'Général'}
                  </span>
                  {recipe.dietaryPreferences && recipe.dietaryPreferences.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {recipe.dietaryPreferences.slice(0, 2).map((pref, index) => (
                        <span key={index} className="px-2 py-1 bg-green-500/20 backdrop-blur-sm text-white rounded-full text-xs font-medium">
                          {pref}
                        </span>
                      ))}
                      {recipe.dietaryPreferences.length > 2 && (
                        <span className="px-2 py-1 bg-green-500/20 backdrop-blur-sm text-white rounded-full text-xs font-medium">
                          +{recipe.dietaryPreferences.length - 2}
                        </span>
                      )}
                    </div>
                  )}
                </div>
                {/*
                  Le titre seul sur la photo.

                  La description reste en base — la liste des recettes s'en
                  sert sur les cartes, et la recherche la lit — mais elle
                  n'a pas sa place ici : posée sur l'image, elle en couvrait
                  la moitié et noyait le titre. Les recettes v1 n'en
                  portaient pas, ce qui donnait un en-tête lisible ; les v2
                  en ont toutes une, ce qui a rendu le défaut visible.
                */}
                <h1 className="text-2xl md:text-3xl font-bold text-white">{recipe.title}</h1>
              </div>
            </div>
          </div>

          {/* Contenu scrollable */}
          <div className="overflow-y-auto max-h-[calc(90vh-320px)]">
            {/* Sélecteur de Palier — recettes v2 */}
            {estV2 && (
              <div className="p-6 border-b border-gray-200 bg-marine-50">
                <div className="mb-4">
                  <h2 className="text-lg font-semibold text-gray-800 flex items-center">
                    <Zap className="w-5 h-5 text-marine-700 mr-2" />
                    Les quantités
                  </h2>
                  <p className="text-sm text-gray-600">
                    {versionUnique
                      ? 'Cette recette n\'a qu\'une version : les quantités sont les mêmes pour tout le monde.'
                      : 'Votre Palier est présélectionné. Les autres sont là si vous cuisinez pour quelqu\'un dont les besoins diffèrent des vôtres.'}
                  </p>
                </div>

                {/*
                  UNE SEULE VERSION : AUCUNE CARTE, AUCUN CHOIX.

                  Dessiner les quatre cartes ici afficherait quatre fois le même
                  nombre de calories, dont une portant « Adaptée à vos besoins ».
                  La cliente lirait que l'application a ajusté les quantités pour
                  elle. C'est faux. Mieux vaut une phrase qui dit la vérité
                  qu'une interface qui fait semblant de proposer un choix.
                */}
                {versionUnique && (
                  <p className="text-sm text-gray-700">
                    Elle convient à tous les Paliers telle quelle — c'est souvent le
                    cas des desserts et des pâtisseries, qu'on ne peut pas doubler
                    sans les abîmer.
                  </p>
                )}

                {!versionUnique && (
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  {PALIERS.map((p) => {
                    const kcal = Math.round(contenuDuPalier(recipe.tiers, p).nutrition.kcal);
                    const vu = p === palierVu;
                    const sien = p === sonPalier;
                    return (
                      <button
                        key={p}
                        onClick={() => setPalierChoisi(p)}
                        className={`p-4 rounded-lg border-2 transition-all text-left ${
                          vu ? 'border-marine-500 bg-white' : 'border-gray-200 hover:border-gray-300'
                        }`}
                      >
                        {sien && (
                          <span className="mb-1.5 inline-block rounded-full bg-marine-700 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-widest text-white">
                            Adaptée à vos besoins
                          </span>
                        )}
                        <div className="text-sm font-medium text-gray-800 mb-1">
                          Palier {p.replace('P', '')}
                        </div>
                        <div className="text-lg font-bold text-marine-700">{kcal} kcal</div>
                        <div className="text-xs text-gray-600">
                          Pour {CALORIES_DU_PALIER[p].toLocaleString('fr-FR')} kcal par jour
                        </div>
                      </button>
                    );
                  })}
                </div>
                )}

                {!versionUnique && palierChoisi && palierChoisi !== sonPalier && (
                  <p className="mt-3 text-sm text-gray-600">
                    Vous regardez un autre Palier que le vôtre. Votre calendrier et
                    votre liste de courses gardent le vôtre.
                  </p>
                )}
              </div>
            )}

            {/* Sélecteur de variantes */}
            {recipe.variants && recipe.variants.length > 0 && (
              <div className="p-6 border-b border-gray-200 bg-marine-50">
                <div className="mb-4">
                  <h2 className="text-lg font-semibold text-gray-800 flex items-center">
                    <Zap className="w-5 h-5 text-orange-600 mr-2" />
                    Variantes disponibles
                  </h2>
                  <p className="text-sm text-gray-600">
                    {conseil
                      ? 'Nous avons présélectionné celle qui correspond à vos besoins. Les autres restent à portée.'
                      : 'Choisissez une version adaptée à vos besoins caloriques'}
                  </p>
                </div>
                
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {/* Créer un tableau avec la recette originale et les variantes, puis trier par calories */}
                  {[
                    {
                      id: 'original',
                      name: 'Version originale',
                      nutrition: recipe.nutrition,
                      adjustments: 'Recette de base',
                      isOriginal: true
                    },
                    ...recipe.variants.map(variant => ({
                      ...variant,
                      isOriginal: false
                    }))
                  ]
                  .sort((a, b) => a.nutrition.calories - b.nutrition.calories)
                  .map((variant) => (
                    <button
                      key={variant.id}
                      onClick={() => { setChoisiParElle(true); setSelectedVariant(variant.isOriginal ? null : variant); }}
                      className={`p-4 rounded-lg border-2 transition-all text-left ${
                        (variant.isOriginal && !selectedVariant) || selectedVariant?.id === variant.id
                          ? 'border-orange-500 bg-orange-50'
                          : 'border-gray-200 hover:border-gray-300'
                      }`}
                    >
                      {conseil && (conseil.id ?? 'original') === (variant.isOriginal ? 'original' : variant.id) && (
                        <span className="mb-1.5 inline-block rounded-full bg-marine-700 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-widest text-white">
                          Adaptée à vos besoins
                        </span>
                      )}
                      <div className="text-sm font-medium text-gray-800 mb-1">{variant.name}</div>
                      <div className="text-lg font-bold text-orange-600">{variant.nutrition.calories} kcal</div>
                      <div className="text-xs text-gray-600 line-clamp-2">
                        {variant.isOriginal ? variant.adjustments : variant.adjustments}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Stats rapides */}
            <div className="p-6 border-b border-gray-200">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="text-center p-4 bg-gray-50 rounded-xl">
                  <Clock className="w-6 h-6 text-blue-600 mx-auto mb-2" />
                  <div className="text-2xl font-bold text-gray-800">{currentRecipe.prepTime}</div>
                  <div className="text-sm text-gray-600">minutes</div>
                </div>
                <div className="text-center p-4 bg-gray-50 rounded-xl">
                  <Users className="w-6 h-6 text-green-600 mx-auto mb-2" />
                  <div className="text-2xl font-bold text-gray-800">{currentRecipe.servings}</div>
                  <div className="text-sm text-gray-600">portions</div>
                </div>
                <div className="text-center p-4 bg-gray-50 rounded-xl">
                  <ChefHat className="w-6 h-6 text-orange-600 mx-auto mb-2" />
                  <div className="text-2xl font-bold text-gray-800">{currentRecipe.nutrition.calories}</div>
                  <div className="text-sm text-gray-600">kcal</div>
                </div>
                <div className="text-center p-4 bg-gray-50 rounded-xl">
                  <div className="w-6 h-6 bg-purple-600 rounded-full mx-auto mb-2 flex items-center justify-center">
                    <span className="text-white text-xs font-bold">P</span>
                  </div>
                  <div className="text-2xl font-bold text-gray-800">{currentRecipe.nutrition.protein}g</div>
                  <div className="text-sm text-gray-600">protéines</div>
                </div>
              </div>
            </div>

            <div className="p-6 grid grid-cols-1 lg:grid-cols-2 gap-8">
              {/* Ingrédients */}
              <div>
                <h2 className="text-2xl font-bold text-gray-800 mb-6 flex items-center">
                  <span className="w-8 h-8 bg-green-100 rounded-full flex items-center justify-center mr-3">
                    <span className="text-green-600 font-bold">🥬</span>
                  </span>
                  Ingrédients
                </h2>
                <div className="space-y-3">
                  {currentRecipe.ingredients.map((ingredient: any, index: number) => (
                    <div key={index} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg hover:bg-gray-100 transition-colors">
                      <div className="flex items-center space-x-3">
                        <div className="w-2 h-2 bg-green-500 rounded-full"></div>
                        <span className="font-medium text-gray-800">
                          {ingredient.name}
                          {/* La marque partenaire, cliquable, juste après le nom. */}
                          {ingredient.partner && (
                            <> (<a
                              href={ingredient.partner.link}
                              target="_blank"
                              rel="noopener noreferrer sponsored"
                              className="text-marine-700 underline hover:text-marine-900"
                            >{ingredient.partner.label}</a>)</>
                          )}
                        </span>
                      </div>
                      <span className="text-gray-600 font-medium text-right">
                        {ingredient.quantity} {ingredient.unit}
                        {/*
                          L'état dans lequel on pèse, collé au poids et à voix
                          basse. « 60 g (cru) » : c'est la seule place où la
                          mention sert, parce que c'est là qu'on pose la balance.
                        */}
                        {ingredient.etat && (
                          <span className="text-xs font-normal text-gray-500"> ({ingredient.etat})</span>
                        )}
                        {/* Le poids pesé reste la référence ; l'équivalent ménager
                            est là pour qu'elle puisse cuisiner sans balance. */}
                        {ingredient.household && (
                          <span className="block text-xs text-gray-500 font-normal">
                            {ingredient.household}
                          </span>
                        )}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Étapes */}
              <div>
                <h2 className="text-2xl font-bold text-gray-800 mb-6 flex items-center">
                  <span className="w-8 h-8 bg-blue-100 rounded-full flex items-center justify-center mr-3">
                    <span className="text-blue-600 font-bold">📝</span>
                  </span>
                  Préparation
                </h2>
                <div className="space-y-4">
                  {currentRecipe.steps.map((step: any, index: number) => (
                    <div key={index} className="flex space-x-4">
                      <div className="flex-shrink-0 w-8 h-8 bg-marine-700 text-white rounded-full flex items-center justify-center font-bold text-sm">
                        {index + 1}
                      </div>
                      <div className="flex-1 pt-1">
                        <p className="text-gray-700 leading-relaxed">
                          {step}
                          {recipe.stepsDetails?.[index]?.partner && (
                            <> (<a
                              href={recipe.stepsDetails[index]!.partner!.link}
                              target="_blank"
                              rel="noopener noreferrer sponsored"
                              className="text-marine-700 underline hover:text-marine-900"
                            >{recipe.stepsDetails[index]!.partner!.label}</a>)</>
                          )}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/*
                Ce que le format v2 ajoute. Muet sur une recette v1 : l'écran
                reste alors exactement celui d'avant.
              */}
              <div className="lg:col-span-2">
                <NutritionComplete recipe={currentRecipe} />
                <TextesRecette recipe={currentRecipe} />
                <Partenaires recipe={currentRecipe} />
              </div>
            </div>

            {/* Valeurs nutritionnelles */}
            <div className="p-6 border-t border-gray-200">
              <h2 className="text-xl font-bold text-gray-800 mb-4 flex items-center">
                <span className="w-6 h-6 bg-purple-100 rounded-full flex items-center justify-center mr-3">
                  <span className="text-purple-600 text-sm">📊</span>
                </span>
                Valeurs nutritionnelles (par portion)
              </h2>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="text-center p-3 bg-white rounded-lg">
                  <div className="text-lg font-bold text-gray-800">{currentRecipe.nutrition.calories}</div>
                  <div className="text-sm text-gray-600">Calories</div>
                </div>
                <div className="text-center p-3 bg-white rounded-lg">
                  <div className="text-lg font-bold text-gray-800">{currentRecipe.nutrition.protein}g</div>
                  <div className="text-sm text-gray-600">Protéines</div>
                </div>
                <div className="text-center p-3 bg-white rounded-lg">
                  <div className="text-lg font-bold text-gray-800">{currentRecipe.nutrition.carbs}g</div>
                  <div className="text-sm text-gray-600">Glucides</div>
                </div>
                <div className="text-center p-3 bg-white rounded-lg">
                  <div className="text-lg font-bold text-gray-800">{currentRecipe.nutrition.fat}g</div>
                  <div className="text-sm text-gray-600">Lipides</div>
                </div>
              </div>
            </div>

          </div>
        </div>
      </div>
  );
}