import React from 'react';
import { Book, Headphones, Calendar, ShoppingCart, TrendingUp, Plus, Weight, Target } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useData } from '../contexts/DataContext';
import RecipeModal from './RecipeModal';
import { Recipe } from '../types';
import { aujourdhuiIso, lundiDeLaSemaine } from '../lib/dateLocale';
import { imc, imcAffiche, categorieImc, SANS_TAILLE } from '../lib/imc';
import BandeauFinDAcces from './BandeauFinDAcces';
import { ABONNEMENT } from '../lib/fonctionnalites';
import type { EtatDacces } from '../lib/accesApi';

interface DashboardProps {
  onPageChange: (page: string) => void;
  /* L'accès relevé par `App`. `undefined` tant qu'on ne sait pas : le
     bandeau ne s'affiche alors pas, ce qui est le bon défaut. */
  acces?: EtatDacces | null;
}

export default function Dashboard({ onPageChange, acces }: DashboardProps) {
  const { user } = useAuth();
  const { recipes, mealPlans, weightEntries, addWeightEntry } = useData();
  const [selectedRecipe, setSelectedRecipe] = React.useState<Recipe | null>(null);
  const [showWeightModal, setShowWeightModal] = React.useState(false);
  const [newWeight, setNewWeight] = React.useState('');
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const currentWeekMealPlans = mealPlans.filter(plan => {
    const planDate = new Date(plan.date);
    // Semaine du lundi au dimanche, règle partagée (voir lib/dateLocale).
    const weekStart = lundiDeLaSemaine();
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekStart.getDate() + 6);
    weekEnd.setHours(23, 59, 59, 999);
    return planDate >= weekStart && planDate <= weekEnd && plan.userId === user?.id;
  });

  const userEntries = weightEntries
    .filter(entry => entry.userId === user?.id)
    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

  const recentWeightEntry = userEntries[userEntries.length - 1];
  const previousWeightEntry = userEntries[userEntries.length - 2];
  const weightChange = recentWeightEntry?.weight != null && previousWeightEntry?.weight != null ? recentWeightEntry.weight - previousWeightEntry.weight : 0;

  const weightGoal = user?.profile?.weightGoal || 70;
  const heightCm = user?.profile?.heightCm;
  const currentWeight = recentWeightEntry?.weight || user?.profile?.currentWeight || weightGoal;

  const hasProfileData = user?.profile?.weightGoal || user?.profile?.heightCm;


  const handleAddWeight = async () => {
    if (!user || !newWeight || isSubmitting) return;

    const weight = parseFloat(newWeight);
    if (isNaN(weight) || weight <= 0 || weight > 500) {
      alert('Veuillez entrer un poids valide');
      return;
    }

    setIsSubmitting(true);
    try {
      await addWeightEntry({
        userId: user.id,
        weight: weight,
        date: aujourdhuiIso(),
        measurements: {}
      });
      setNewWeight('');
      setShowWeightModal(false);
    } catch (error) {
      console.error('Erreur lors de l\'ajout du poids:', error);
      alert('Une erreur s\'est produite lors de l\'ajout du poids');
    } finally {
      setIsSubmitting(false);
    }
  };

  const quickActions = [
    {
      title: 'Parcourir les recettes',
      description: `${recipes.length} recettes disponibles`,
      icon: Book,
      color: 'bg-marine-500',
      action: () => onPageChange('recipes')
    },
    {
      title: 'Mon parcours audio',
      description: 'Une étape à la fois, à votre rythme',
      icon: Headphones,
      color: 'bg-marine-500',
      action: () => onPageChange('podcasts')
    },
    {
      title: 'Planifier mes repas',
      description: `${currentWeekMealPlans.length} repas planifiés cette semaine`,
      icon: Calendar,
      color: 'bg-marine-500',
      action: () => onPageChange('calendar')
    },
    {
      title: 'Liste de courses',
      description: 'Gérer ma liste',
      icon: ShoppingCart,
      color: 'bg-marine-500',
      action: () => onPageChange('shopping')
    }
  ];

  return (
    <div className="space-y-8">
      {/*
        Le préavis, tout en haut parce que c'est une information datée — mais
        discret, et refermable. Tant que `ABONNEMENT` est fermé, seuls les
        comptes `admin` le voient : annoncer une fin d'accès sans pouvoir
        proposer la suite ne ferait qu'inquiéter.
      */}
      {(ABONNEMENT || user?.role === 'admin') && (
        <BandeauFinDAcces etat={acces} onSAbonner={() => onPageChange('account')} />
      )}

      {/*
        Le seul moment « profond » de l'application : la charte interdit le
        dégradé en fond de bloc, mais réserve `degrade-profond` à ce qu'on veut
        marquer. Titre fin, deux mots porteurs en gras.
      */}
      <div data-visite="accueil-entete" className="bg-degrade-profond rounded-2xl p-8 text-white shadow-carte">
        <div>
          <h1 className="titre-1 !text-white mb-2">
            Bonjour, <b>{user?.name}</b>
          </h1>
          <p className="chapeau !text-mab-profond-texte">
            Prêt à maintenir vos bonnes habitudes alimentaires ?
          </p>
          {user?.subscription_tier && user.subscription_tier !== 'user' && (
            <div className="mt-3">
              <span className="inline-flex items-center px-3 py-1 rounded-full text-sm font-medium bg-white/20 backdrop-blur-sm">
                ⭐ Abonnement {
                  user.subscription_tier === 'admin' ? 'Admin' :
                  user.subscription_tier === '1_month' ? '1 mois' :
                  user.subscription_tier === '3_month' ? '3 mois' :
                  user.subscription_tier === '6_month' ? '6 mois' : user.subscription_tier
                }
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Progress Tracking Cards */}
      {hasProfileData && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-semibold text-gray-800">Suivi des progrès</h2>
            <button
              onClick={() => onPageChange('progress')}
              className="text-green-600 hover:text-green-700 font-medium text-sm"
            >
              {recentWeightEntry ? 'Voir détails' : 'Nouvelle entrée'}
            </button>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div data-visite="accueil-poids" className="bg-white rounded-xl p-6 border border-gray-200 relative">
              <div className="flex items-center justify-between mb-2">
                <div>
                  <p className="text-sm font-medium text-gray-600">Poids actuel</p>
                  <p className="text-2xl font-bold text-gray-800">{currentWeight} kg</p>
                </div>
                <div className="w-12 h-12 bg-green-100 rounded-lg flex items-center justify-center">
                  <Weight className="w-6 h-6 text-green-600" />
                </div>
              </div>
              {weightChange !== 0 && recentWeightEntry && (
                <div className={`flex items-center space-x-1 mb-2 ${weightChange > 0 ? 'text-red-600' : 'text-green-600'}`}>
                  <TrendingUp className={`w-4 h-4 ${weightChange < 0 ? 'rotate-180 scale-x-[-1]' : ''}`} />
                  <span className="text-sm font-medium">
                    {weightChange > 0 ? '+' : ''}{weightChange.toFixed(1)} kg
                  </span>
                </div>
              )}
              {!recentWeightEntry && (
                <p className="text-sm text-gray-400 mb-2">Poids initial</p>
              )}
              <button
                onClick={() => setShowWeightModal(true)}
                className="w-full flex items-center justify-center space-x-1 text-green-600 hover:text-green-700 hover:bg-green-50 px-3 py-1.5 rounded-lg transition-colors text-sm font-medium border border-green-200"
              >
                <Plus className="w-4 h-4" />
                <span>Ajouter</span>
              </button>
            </div>

            <div className="bg-white rounded-xl p-6 border border-gray-200">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-gray-600">IMC</p>
                  <p className="text-2xl font-bold text-gray-800">
                    {imcAffiche(imc(currentWeight, heightCm))}
                  </p>
                </div>
                <div className="w-12 h-12 bg-blue-100 rounded-lg flex items-center justify-center">
                  <Target className="w-6 h-6 text-blue-600" />
                </div>
              </div>
              {/* Sans sa taille, aucune catégorie : une mesure fausse est pire qu'absente. */}
              {!heightCm ? (
                <p className="text-sm text-gray-500 mt-2">{SANS_TAILLE}</p>
              ) : (() => {
                const cat = categorieImc(imc(currentWeight, heightCm));
                return cat ? <p className={`text-sm font-medium mt-2 ${cat.couleur}`}>{cat.texte}</p> : null;
              })()}
            </div>

            <div className="bg-white rounded-xl p-6 border border-gray-200">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-gray-600">Objectif</p>
                  <p className="text-2xl font-bold text-gray-800">{weightGoal} kg</p>
                </div>
                <div className="w-12 h-12 bg-purple-100 rounded-lg flex items-center justify-center">
                  <Target className="w-6 h-6 text-purple-600" />
                </div>
              </div>
              <p className="text-sm text-gray-500 mt-2">À atteindre</p>
            </div>

            <div className="bg-white rounded-xl p-6 border border-gray-200">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-gray-600">Dernière entrée</p>
                  <p className="text-2xl font-bold text-gray-800">
                    {recentWeightEntry
                      ? new Date(recentWeightEntry.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })
                      : 'Aucune'
                    }
                  </p>
                </div>
                <div className="w-12 h-12 bg-marine-100 rounded-lg flex items-center justify-center">
                  <Calendar className="w-6 h-6 text-marine-700" />
                </div>
              </div>
              <p className="text-sm text-gray-500 mt-2">
                {recentWeightEntry
                  ? `Il y a ${Math.floor((Date.now() - new Date(recentWeightEntry.date).getTime()) / (1000 * 60 * 60 * 24))} jours`
                  : 'Commencez votre suivi'
                }
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Quick Actions */}
      <div data-visite="accueil-actions" className="grid grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6">
        {quickActions.map((action, index) => {
          const Icon = action.icon;
          return (
            <button
              key={index}
              onClick={action.action}
              className="bg-white rounded-xl p-4 md:p-6 border border-gray-200 hover:shadow-carte transition-all duration-200 text-left group"
            >
              <div className={`w-10 h-10 md:w-12 md:h-12 ${action.color} rounded-lg flex items-center justify-center mb-3 md:mb-4`}>
                <Icon className="w-5 h-5 md:w-6 md:h-6 text-white" />
              </div>
              <h3 className="font-semibold text-gray-800 mb-1 md:mb-2 text-sm md:text-base">{action.title}</h3>
              <p className="text-xs md:text-sm text-gray-600">{action.description}</p>
            </button>
          );
        })}
      </div>

      {/* Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Recent Recipes */}
        <div className="bg-white rounded-xl p-6 border border-gray-200">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-xl font-semibold text-gray-800">Recettes populaires</h2>
            <button
              onClick={() => onPageChange('recipes')}
              className="text-green-600 hover:text-green-700 font-medium text-sm"
            >
              Voir tout
            </button>
          </div>
          <div className="space-y-4">
            {recipes.slice(0, 3).map((recipe) => (
              <div
                key={recipe.id}
                className="flex items-center space-x-4 cursor-pointer hover:bg-gray-50 p-2 rounded-lg transition-colors"
                onClick={() => setSelectedRecipe(recipe)}
              >
                <img
                  src={recipe.image}
                  alt={recipe.title}
                  className="w-16 h-16 rounded-lg object-cover"
                />
                <div className="flex-1">
                  <h3 className="font-medium text-gray-800">{recipe.title}</h3>
                  <p className="text-sm text-gray-600">{recipe.prepTime} min • {recipe.servings} portions</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Progress Summary */}
        <div className="bg-white rounded-xl p-6 border border-gray-200">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-xl font-semibold text-gray-800">Résumé des progrès</h2>
            <button
              onClick={() => onPageChange('progress')}
              className="text-green-600 hover:text-green-700 font-medium text-sm"
            >
              Voir détails
            </button>
          </div>
          <div className="space-y-4">
            <div className="flex justify-between items-center">
              <span className="text-gray-600">Entrées cette semaine</span>
              <span className="font-semibold">{weightEntries.filter(entry => {
                const entryDate = new Date(entry.date);
                const weekAgo = new Date();
                weekAgo.setDate(weekAgo.getDate() - 7);
                return entryDate >= weekAgo && entry.userId === user?.id;
              }).length}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-gray-600">Repas planifiés</span>
              <span className="font-semibold">{currentWeekMealPlans.length}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-gray-600">Recettes favorites</span>
              <span className="font-semibold">-</span>
            </div>
          </div>
        </div>
      </div>

      {/* Admin Quick Access */}
      {user?.role === 'admin' && (
        <div className="bg-marine-50 border border-marine-200 rounded-2xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xl font-semibold text-marine-900">Administration</h2>
            <button
              onClick={() => onPageChange('admin')}
              className="bg-marine-700 text-white px-4 py-2 rounded-full hover:bg-marine-800 transition-colors flex items-center space-x-2"
            >
              <Plus className="w-4 h-4" />
              <span>Gérer le contenu</span>
            </button>
          </div>
          <p className="text-marine-800">
            Vous avez accès aux fonctionnalités d'administration pour gérer les recettes et podcasts.
          </p>
        </div>
      )}

      {/* Recipe Modal */}
      {selectedRecipe && (
        <RecipeModal
          recipe={selectedRecipe}
          isOpen={!!selectedRecipe}
          onClose={() => setSelectedRecipe(null)}
        />
      )}

      {/* Quick Weight Entry Modal */}
      {showWeightModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-flottante max-w-md w-full p-6">
            <h3 className="text-xl font-bold text-gray-800 mb-4">Ajouter une pesée</h3>

            <div className="mb-6">
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Poids actuel (kg)
              </label>
              <input
                type="number"
                step="0.1"
                value={newWeight}
                onChange={(e) => setNewWeight(e.target.value)}
                placeholder="Ex: 75.5"
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent text-lg"
                autoFocus
              />
              <p className="text-xs text-gray-500 mt-1">Date: {new Date().toLocaleDateString('fr-FR')}</p>
            </div>

            <div className="flex space-x-3">
              <button
                onClick={() => {
                  setShowWeightModal(false);
                  setNewWeight('');
                }}
                className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors"
                disabled={isSubmitting}
              >
                Annuler
              </button>
              <button
                onClick={handleAddWeight}
                disabled={!newWeight || isSubmitting}
                className="flex-1 px-4 py-2 bg-marine-700 text-white rounded-lg hover:bg-marine-800 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isSubmitting ? 'Enregistrement...' : 'Enregistrer'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
