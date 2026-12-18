import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { adminParcoursApi } from '../lib/parcoursApi';
import { useAuth } from './AuthContext';
import { Recipe, Podcast, MealPlan, WeightEntry, ShoppingItem, WeeklyGoal, WeeklyProgress, Badge, Message } from '../types';
import { computeStreaks, computeEarnedBadgeIds, Streaks } from '../utils/achievements';
import { listeDeCourses } from '../lib/repasPlanifie';
import { CELEBRATION_BADGES } from '../lib/fonctionnalites';
import { isoLocal, lundiDeLaSemaine } from '../lib/dateLocale';
import {
  Palier, contenuDuPalier, nutritionHeritee, ingredientsHerites,
} from '../lib/palier';
import { palierDuProfil } from '../lib/palierDuProfil';

/*
  Une ligne de la table `recipes` traduite pour l'application.

  Deux formats cohabitent. Une recette v1 se lit comme avant. Une recette v2
  n'a pas d'ingrédients ni de nutrition à elle : elle en a quatre jeux, un par
  Palier. On recopie donc le Palier de la cliente dans les champs hérités —
  `ingredients`, `nutrition` — pour que la liste, le calendrier, le suivi et
  la liste de courses continuent de fonctionner sans être réécrits. Les huit
  valeurs complètes et les codes Ciqual restent disponibles dans `tiers`, pour
  les écrans qui savent les afficher.

  Les variantes restent vides en v2, volontairement : le Palier est fixé en
  centre, ce n'est pas un menu déroulant qu'on offre à la cliente.
*/
/*
  Les colonnes du format v2, prêtes à écrire.

  **Seuls les champs réellement fournis sortent d'ici.** Une mise à jour
  partielle — changer le statut d'une recette, par exemple — ne doit pas
  emporter avec elle des `null` sur les Paliers, les filtres et le reste :
  ce serait vider la recette en croyant la publier.

  Rendues vides pour une recette v1 : la table garde alors ses valeurs par
  défaut (`format` = 'v1', `status` = 'publiée') et rien ne change pour elle.
*/
function champsV2(recipe: Partial<Recipe>, creation = false): Record<string, any> {
  if (recipe.format !== 'v2') return {};

  const out: Record<string, any> = { format: 'v2' };
  const poser = (colonne: string, valeur: any, parDefaut?: any) => {
    if (valeur !== undefined) out[colonne] = valeur;
    else if (creation && parDefaut !== undefined) out[colonne] = parDefaut;
  };

  poser('reference', recipe.reference);
  poser('status', recipe.status, 'brouillon');
  poser('access', recipe.access, 'essentiel');
  poser('cook_time', recipe.cookTime === undefined ? undefined : Number(recipe.cookTime) || 0, 0);
  poser('calibration_meal', recipe.calibrationMeal);
  poser('tiers', recipe.tiers);
  poser('filters', recipe.filters);
  poser('bioportrait', recipe.bioportrait);
  poser('nutrition_point', recipe.nutritionPoint);
  poser('micronutrient_highlights', recipe.micronutrientHighlights);
  poser('pro_note', recipe.proNote);
  poser('partner_products', recipe.partnerProducts);
  poser('controle', recipe.controle);

  /*
    La colonne `steps` est un `text[]` depuis la v1 : elle ne porte que du
    texte, jamais d'objet. Une étape qui cite une marque le fait donc dans
    sa phrase, et la marque figure dans `partner_products` — c'est aussi ce
    que le script d'import exige.
  */
  const etapes = recipe.stepsDetails ?? recipe.steps;
  if (etapes !== undefined) {
    out.steps = etapes.map((e: any) => String(typeof e === 'string' ? e : e?.text || ''));
  }

  return out;
}

function recetteDepuisLaBase(row: any, palier: Palier): Recipe {
  const estV2 = row.format === 'v2';
  const contenu = estV2 ? contenuDuPalier(row.tiers, palier) : null;

  /* La base ne stocke que du texte (colonne `text[]`). On enveloppe quand
     même chaque étape dans la forme attendue par l'écran de la recette, qui
     prévoit un lien partenaire éventuel, et on tolère un objet au cas où une
     ligne ancienne en porterait un. */
  const etapesBrutes: any[] = Array.isArray(row.steps) ? row.steps : [];
  const stepsDetails = etapesBrutes.map((e) =>
    typeof e === 'string' ? { text: e, partner: null } : { text: String(e?.text || ''), partner: e?.partner || null },
  );

  return {
    id: row.id,
    title: row.title,
    description: row.description || '',
    image: row.image || '',
    difficulty: row.difficulty,
    prepTime: row.prep_time,
    servings: row.servings,
    categories: row.categories || (row.category ? [row.category] : []),
    dietaryPreferences: estV2 ? (row.filters?.exclusions || []) : (row.dietary_preferences || []),
    ingredients: contenu ? ingredientsHerites(contenu.ingredients) : (row.ingredients || []),
    steps: stepsDetails.map((e) => e.text),
    nutrition: contenu
      ? nutritionHeritee(contenu.nutrition)
      : (row.nutrition || { calories: 0, protein: 0, carbs: 0, fat: 0 }),
    variants: estV2 ? [] : (row.variants || []),
    createdBy: row.created_by || '',
    createdAt: row.created_at,

    reference: row.reference || undefined,
    format: row.format || 'v1',
    status: row.status || 'publiée',
    access: row.access || 'essentiel',
    cookTime: row.cook_time ?? undefined,
    calibrationMeal: row.calibration_meal || undefined,
    tiers: row.tiers || undefined,
    filters: row.filters || undefined,
    bioportrait: row.bioportrait || undefined,
    nutritionPoint: row.nutrition_point || undefined,
    micronutrientHighlights: row.micronutrient_highlights || undefined,
    proNote: row.pro_note || undefined,
    partnerProducts: row.partner_products || undefined,
    controle: row.controle || undefined,
    stepsDetails,
    palierAffiche: estV2 ? palier : undefined,
  };
}

interface DataContextType {
  recipes: Recipe[];
  podcasts: Podcast[];
  mealPlans: MealPlan[];
  weightEntries: WeightEntry[];
  shoppingList: ShoppingItem[];
  favorites: string[];
  weeklyGoals: WeeklyGoal[];
  weeklyProgress: WeeklyProgress[];
  badges: Badge[];
  messages: Message[];
  addRecipe: (recipe: Omit<Recipe, 'id' | 'createdAt' | 'createdBy'>) => Promise<void>;
  updateRecipe: (id: string, recipe: Partial<Recipe>) => Promise<void>;
  deleteRecipe: (id: string) => Promise<void>;
  addPodcast: (podcast: Omit<Podcast, 'id' | 'createdAt' | 'createdBy'>) => Promise<void>;
  updatePodcast: (id: string, podcast: Partial<Podcast>) => Promise<void>;
  deletePodcast: (id: string) => Promise<void>;
  addMealPlan: (mealPlan: Omit<MealPlan, 'id'>) => Promise<void>;
  updateMealPlan: (id: string, mealPlan: Partial<MealPlan>) => Promise<void>;
  getMealPlanByDate: (userId: string, date: string) => Promise<MealPlan | null>;
  addWeightEntry: (entry: Omit<WeightEntry, 'id'>) => Promise<void>;
  updateWeightEntry: (id: string, entry: Partial<Omit<WeightEntry, 'id' | 'userId'>>) => Promise<void>;
  deleteWeightEntry: (id: string) => Promise<void>;
  toggleFavorite: (recipeId: string) => Promise<void>;
  updateShoppingList: (items: ShoppingItem[]) => Promise<void>;
  generateShoppingList: (userId: string, weekStart?: string) => Promise<void>;
  updateWeeklyProgress: (userId: string, goalId: string, dayIndex: number, completed: boolean) => Promise<void>;
  updateWeeklyGoal: (userId: string, goalId: string, completed: boolean) => Promise<void>;
  getCurrentWeekProgress: (userId: string) => WeeklyProgress | null;
  getUserBadges: (userId: string) => Badge[];
  getStreaks: (userId: string) => Streaks;
  /** Badges tout juste débloqués, à célébrer puis à effacer. */
  newBadges: Badge[];
  clearNewBadges: () => void;
  uploadPodcastAudio: (file: File) => Promise<string>;
  refreshPodcasts: () => Promise<void>;
  uploadRecipeImage: (file: File) => Promise<string>;
  uploadPodcastImage: (file: File) => Promise<string>;
  uploadPodcastPdf: (file: File) => Promise<string>;
  updatePodcastOrder: (reorderedPodcasts: Podcast[]) => Promise<void>;
  sendMessage: (message: Omit<Message, 'id' | 'status' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  updateMessage: (id: string, updates: Partial<Message>) => Promise<void>;
  isLoading: boolean;
}

const DataContext = createContext<DataContextType | null>(null);

// Données de démonstration
const DEMO_RECIPES: Recipe[] = [
  {
    id: '1',
    title: 'Salade de quinoa aux légumes',
    description: 'Une salade nutritive et colorée parfaite pour un déjeuner équilibré',
    image: 'https://images.pexels.com/photos/1640777/pexels-photo-1640777.jpeg',
    difficulty: 'facile',
    prepTime: 20,
    servings: 4,
    category: 'Déjeuner',
    categories: ['Déjeuner'],
    dietaryPreferences: ['Végétarien', 'Sans gluten'],
    ingredients: [
      { id: '1', name: 'Quinoa', quantity: 200, unit: 'g', category: 'epicerie-salee' },
      { id: '2', name: 'Tomates cerises', quantity: 200, unit: 'g', category: 'fruits-legumes' },
      { id: '3', name: 'Concombre', quantity: 1, unit: 'pièce', category: 'fruits-legumes' }
    ],
    steps: [
      'Rincer le quinoa et le cuire dans l\'eau bouillante pendant 15 minutes',
      'Couper les tomates cerises en deux',
      'Découper le concombre en dés',
      'Mélanger tous les ingrédients et assaisonner'
    ],
    nutrition: { calories: 320, protein: 12, carbs: 45, fat: 8 },
    createdBy: 'demo-user',
    createdAt: '2024-01-01T00:00:00Z'
  },
  /* Deux recettes de plus pour juger la sélection de la semaine en démo. */
  {
    id: '2',
    title: 'Omelette au Parmesan et Epinards',
    description: '',
    image: '',
    difficulty: 'facile',
    prepTime: 10,
    servings: 1,
    category: 'Déjeuner',
    categories: ['Petit-déjeuner', 'Déjeuner', 'Dîner'],
    dietaryPreferences: ['Sans gluten', 'Sans féculent'],
    ingredients: [
      { id: '1', name: 'Oeuf', quantity: 2, unit: 'pièce', category: 'epicerie-salee' },
      { id: '2', name: 'Parmesan', quantity: 5, unit: 'g', category: 'produits-laitiers' },
      { id: '3', name: 'Epinards (feuilles)', quantity: 30, unit: 'g', category: 'surgeles' }
    ],
    steps: [
      'Battez les œufs avec le parmesan, une pincée de sel et de poivre.',
      'Faites revenir les épinards dans un filet d’huile, versez les œufs par-dessus.',
      'Laissez cuire quelques minutes, retournez, servez chaud.'
    ],
    nutrition: { calories: 380, protein: 26, carbs: 13, fat: 25 },
    createdBy: 'demo-user',
    createdAt: '2024-01-02T00:00:00Z'
  },
  {
    id: '3',
    title: 'Tartare de Thon aux Légumes Croquants',
    description: '',
    image: '',
    difficulty: 'facile',
    prepTime: 15,
    servings: 1,
    category: 'Dîner',
    categories: ['Déjeuner', 'Dîner', 'Entrée'],
    dietaryPreferences: ['Sans lactose', 'Sans féculent'],
    ingredients: [
      { id: '1', name: 'Thon (filet)', quantity: 120, unit: 'g', category: 'poisson' },
      { id: '2', name: 'Concombre', quantity: 60, unit: 'g', category: 'fruits-legumes' },
      { id: '3', name: 'Avocat', quantity: 50, unit: 'g', category: 'fruits-legumes' }
    ],
    steps: [
      'Détaillez le thon, le concombre et l’avocat en petits dés.',
      'Assaisonnez de jus de citron, d’huile d’olive, de sel et de poivre.',
      'Dressez en cercle et servez bien frais.'
    ],
    nutrition: { calories: 382, protein: 38, carbs: 14, fat: 22 },
    createdBy: 'demo-user',
    createdAt: '2024-01-03T00:00:00Z'
  }
];

const DEMO_PODCASTS: Podcast[] = [
  {
    id: '1',
    title: 'Les bases de la nutrition',
    description: 'Découvrez les fondamentaux d\'une alimentation équilibrée',
    keyPoints: [
      'Comprendre les macronutriments essentiels',
      'L\'importance de l\'hydratation quotidienne',
      'Comment équilibrer ses repas',
      'Les erreurs nutritionnelles courantes à éviter'
    ],
    audioUrl: '/audio/demo.mp3',
    duration: 1800,
    category: 'Nutrition',
    thumbnail: 'https://images.pexels.com/photos/6975474/pexels-photo-6975474.jpeg',
    access_tiers: ['all'],
    createdBy: 'demo-user',
    createdAt: '2024-01-01T00:00:00Z'
  }
];

// Badges disponibles
const AVAILABLE_BADGES: Badge[] = [
  {
    id: 'perfect_week',
    name: 'Semaine Parfaite',
    description: 'Tous les objectifs de la semaine accomplis !',
    icon: '🏆',
    color: 'bg-yellow-100 text-yellow-800',
    condition: 'all_goals_completed'
  },
  {
    id: 'hydration_master',
    name: 'Maître de l\'Hydratation',
    description: 'Objectif hydratation atteint 7 jours d\'affilée',
    icon: '💧',
    color: 'bg-blue-100 text-blue-800',
    condition: 'water_7_days'
  },
  /*
    LE BADGE « CHAMPION DES COMPLÉMENTS » A ÉTÉ RETIRÉ le 18 décembre 2026.

    MAbeautyplus ne recommande aucun complément alimentaire. L'application
    en décernait pourtant un badge, ce qui revenait à féliciter une cliente
    d'en prendre tous les jours — une recommandation déguisée en
    récompense, et la plus difficile à repérer.

    Les lignes déjà gagnées restent dans `user_badges` : elles ne
    s'afficheront plus, faute de définition ici. Les effacer n'apporterait
    rien et retirerait quelque chose à quelqu'un.
  */
  {
    id: 'chef_at_home',
    name: 'Chef à Domicile',
    description: 'Cuisine maison tous les jours de la semaine',
    icon: '👨‍🍳',
    color: 'bg-orange-100 text-orange-800',
    condition: 'cooking_7_days'
  },
  {
    id: 'podcast_listener',
    name: 'Auditeur Assidu',
    description: 'Audio de la semaine écouté',
    icon: '🎧',
    color: 'bg-purple-100 text-purple-800',
    condition: 'podcast_weekly'
  },
  {
    id: 'streak_7',
    name: 'Série de 7 jours',
    description: '7 jours parfaits d\'affilée',
    icon: '🔥',
    color: 'bg-orange-100 text-orange-800',
    condition: 'streak_7'
  },
  {
    id: 'streak_30',
    name: 'Série de 30 jours',
    description: '30 jours parfaits d\'affilée : l\'habitude est installée !',
    icon: '💎',
    color: 'bg-cyan-100 text-cyan-800',
    condition: 'streak_30'
  }
];

const DEMO_WEEKLY_GOALS: WeeklyGoal[] = [
  /*
    L'OBJECTIF QUOTIDIEN « COMPLÉMENTS ALIMENTAIRES » A ÉTÉ RETIRÉ le
    18 décembre 2026, décision de Flora.

    « Ai-je bien pris mes compléments ce matin ? » n'est pas une question
    neutre : elle suppose qu'il y en a à prendre, tous les matins. Posée
    chaque jour à une cliente, elle vaut conseil.

    Il reste donc TROIS cases quotidiennes. La « Semaine Parfaite » en
    devient plus facile à obtenir — c'est voulu, et c'est le bon sens : on
    ne va pas garder une case impossible pour que le badge reste rare.
  */
  {
    id: 'water',
    title: 'Hydratation',
    description: 'Ai-je bien bu mes 2 litres d\'eau ?',
    type: 'daily',
    icon: '💧',
    color: 'bg-cyan-100 text-cyan-800'
  },
  {
    id: 'podcast',
    title: 'Audio de la semaine',
    description: 'Ai-je bien écouté l\'audio de la semaine ?',
    type: 'weekly',
    icon: '🎧',
    color: 'bg-purple-100 text-purple-800'
  },
  {
    id: 'homecooking',
    title: 'Cuisine maison',
    description: 'Ai-je cuisiné mes repas maison ?',
    type: 'daily',
    icon: '👨‍🍳',
    color: 'bg-orange-100 text-orange-800'
  }
];

// Fonction utilitaire pour générer un UUID simple
const generateUUID = () => {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
    const r = Math.random() * 16 | 0;
    const v = c == 'x' ? r : (r & 0x3 | 0x8);
    return v.toString(16);
  });
};

export function DataProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [podcasts, setPodcasts] = useState<Podcast[]>([]);
  const [mealPlans, setMealPlans] = useState<MealPlan[]>([]);
  const [weightEntries, setWeightEntries] = useState<WeightEntry[]>([]);
  const [shoppingList, setShoppingList] = useState<ShoppingItem[]>([]);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [weeklyGoals, setWeeklyGoals] = useState<WeeklyGoal[]>(DEMO_WEEKLY_GOALS);
  const [weeklyProgress, setWeeklyProgress] = useState<WeeklyProgress[]>([]);
  const [badges] = useState<Badge[]>(AVAILABLE_BADGES);
  const [earnedBadgeIds, setEarnedBadgeIds] = useState<string[]>([]);
  const [newBadges, setNewBadges] = useState<Badge[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let mounted = true;

    const loadData = async () => {
      try {
        if (!user) {
          if (mounted) {
            setIsLoading(false);
          }
          return;
        }

        if (isSupabaseConfigured) {
          await loadAllDataFromSupabase();
        } else {
          // Mode démo
          loadDemoData();
        }
      } catch (error) {
        console.error('Erreur lors du chargement des données:', error);
      } finally {
        if (mounted) {
          setIsLoading(false);
        }
      }
    };

    loadData();

    // Ajouter un listener pour recharger les données quand l'onglet devient visible
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && user) {
        if (isSupabaseConfigured) {
          loadAllDataFromSupabase().catch(error => {
            console.error('Error reloading data on visibility change:', error);
          });
        }
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      mounted = false;
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [user]);

  const loadDemoData = () => {
    setRecipes(DEMO_RECIPES);
    setPodcasts(DEMO_PODCASTS);
    setMealPlans([]);
    setWeightEntries([
      {
        id: '1',
        userId: user?.id || 'demo-user',
        weight: 85,
        date: '2024-06-09',
        measurements: { waist: 90, chest: 95, hips: 100 }
      }
    ]);
    setShoppingList([]);
    setFavorites([]);
    setWeeklyProgress([]);
  };

  const loadAllDataFromSupabase = async () => {
    await Promise.all([
      loadRecipes(),
      loadPodcasts(),
      loadMealPlans(),
      loadWeightEntries(),
      loadShoppingList(),
      loadFavorites(),
      loadWeeklyGoals(),
      loadWeeklyProgress(),
      loadUserBadges(),
      loadMessages()
    ]);
  };

  /** Badges déjà obtenus, conservés définitivement en base. */
  const loadUserBadges = async () => {
    if (!user) return;
    try {
      const { data, error } = await supabase
        .from('user_badges')
        .select('badge_id')
        .eq('user_id', user.id);

      if (error) {
        console.error('Erreur lors du chargement des badges:', error.message);
        return;
      }
      setEarnedBadgeIds((data || []).map((row: any) => row.badge_id));
    } catch (error) {
      console.error('Erreur lors du chargement des badges:', error);
    }
  };

  const loadRecipes = async () => {
    try {
      const { data, error } = await supabase
        .from('recipes')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) {
        console.error('[DataContext] Error loading recipes:', error);
        setRecipes([]);
        return;
      }

      if (!data || data.length === 0) {
        setRecipes([]);
        return;
      }

      /*
        Le Palier de la cliente, décidé une fois pour toute la liste. Celui que
        le centre a fixé l'emporte ; sinon on le déduit de ses besoins
        journaliers, que l'application calcule déjà.
      */
      const profil = user?.profile || {};
      const palier = palierDuProfil(profil.palier, profil);

      /*
        Une recette non publiée ne doit pas atteindre l'écran d'une cliente.
        La base le refuse déjà (politique de lecture sur `status`) ; on le
        refait ici parce que l'administratrice, elle, reçoit bien tout, et
        qu'un écran client monté avec son compte ne doit pas pour autant
        afficher les brouillons.
      */
      const visibles = user?.role === 'admin'
        ? data
        : data.filter((row: any) => (row.status || 'publiée') === 'publiée');

      setRecipes(visibles.map((row: any) => recetteDepuisLaBase(row, palier)));
    } catch (error) {
      console.error('[DataContext] Exception loading recipes:', error);
      setRecipes([]);
    }
  };

  const loadPodcasts = async () => {
    try {
      const { data, error } = await supabase
        .from('podcasts')
        .select('*')
        .order('display_order', { ascending: true });

      if (error) {
        console.error('[DataContext] Error loading podcasts:', error);
        setPodcasts([]);
        return;
      }

      if (!data || data.length === 0) {
        setPodcasts([]);
        return;
      }

      const formattedPodcasts: Podcast[] = data.map((podcast: any) => ({
        id: podcast.id,
        title: podcast.title,
        description: podcast.description || '',
        keyPoints: podcast.key_points || [],
        weekChallenges: podcast.week_challenges || [],
        audioUrl: podcast.audio_url || '',
        fichier: podcast.fichier || null,
        duration: podcast.duration,
        category: podcast.category,
        thumbnail: podcast.thumbnail || '',
        access_tiers: podcast.access_tiers || ['all'],
        displayOrder: podcast.display_order || 0,
        support_pdf_url: podcast.support_pdf_url || undefined,
        consigne: podcast.consigne || '',
        filtres: podcast.filtres || {},
        ctaButton: podcast.cta_button || null,
        ctaButton2: podcast.cta_button2 || null,
        createdBy: podcast.created_by || '',
        createdAt: podcast.created_at
      }));

      setPodcasts(formattedPodcasts);
    } catch (error) {
      console.error('[DataContext] Exception loading podcasts:', error);
      setPodcasts([]);
    }
  };

  const loadMealPlans = async () => {
    if (!user) return;

    try {
      const { data, error } = await supabase
        .from('meal_plans')
        .select('*')
        .eq('user_id', user.id)
        .order('date', { ascending: false });

      if (error) {
        console.error('Erreur lors du chargement des plans de repas:', error);
        return;
      }

      const formattedMealPlans: MealPlan[] = data.map((plan: any) => ({
        id: plan.id,
        userId: plan.user_id,
        date: plan.date,
        meals: plan.meals || {}
      }));

      setMealPlans(formattedMealPlans);
    } catch (error) {
      console.error('Erreur lors du chargement des plans de repas:', error);
      setMealPlans([]);
    }
  };

  const loadWeightEntries = async () => {
    if (!user) return;

    try {
      const { data, error } = await supabase
        .from('weight_entries')
        .select('*')
        .eq('user_id', user.id)
        .order('date', { ascending: false });

      if (error) {
        console.error('Erreur lors du chargement des entrées de poids:', error);
        return;
      }

      const formattedEntries: WeightEntry[] = data.map((entry: any) => ({
        id: entry.id,
        userId: entry.user_id,
        weight: entry.weight,
        date: entry.date,
        measurements: entry.measurements || {}
      }));

      setWeightEntries(formattedEntries);
    } catch (error) {
      console.error('Erreur lors du chargement des entrées de poids:', error);
      setWeightEntries([]);
    }
  };

  const loadShoppingList = async () => {
    if (!user) return;

    try {
      const { data, error } = await supabase
        .from('shopping_items')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Erreur lors du chargement de la liste de courses:', error);
        return;
      }

      const formattedItems: ShoppingItem[] = data.map((item: any) => ({
        id: item.id,
        name: item.name,
        quantity: item.quantity,
        unit: item.unit,
        category: item.category,
        checked: item.checked
      }));

      setShoppingList(formattedItems);
    } catch (error) {
      console.error('Erreur lors du chargement de la liste de courses:', error);
      setShoppingList([]);
    }
  };

  const loadFavorites = async () => {
    if (!user) return;

    try {
      const { data, error } = await supabase
        .from('user_favorites')
        .select('recipe_id')
        .eq('user_id', user.id);

      if (error) {
        console.error('Erreur lors du chargement des favoris:', error);
        return;
      }

      setFavorites(data.map((fav: any) => fav.recipe_id));
    } catch (error) {
      console.error('Erreur lors du chargement des favoris:', error);
      setFavorites([]);
    }
  };

  const loadWeeklyGoals = async () => {
    try {
      const { data, error } = await supabase
        .from('weekly_goals')
        .select('*')
        .eq('active', true)
        .order('created_at');

      if (error) {
        console.error('Erreur lors du chargement des objectifs hebdomadaires:', error);
        return;
      }

      const formattedGoals: WeeklyGoal[] = data.map((goal: any) => ({
        id: goal.id,
        title: goal.title,
        description: goal.description,
        type: goal.type,
        icon: goal.icon,
        color: goal.color
      }));

      setWeeklyGoals(formattedGoals.length > 0 ? formattedGoals : DEMO_WEEKLY_GOALS);
    } catch (error) {
      console.error('Erreur lors du chargement des objectifs hebdomadaires:', error);
      setWeeklyGoals(DEMO_WEEKLY_GOALS);
    }
  };

  const loadWeeklyProgress = async () => {
    if (!user) return;

    try {
      const { data, error } = await supabase
        .from('weekly_progress')
        .select('*')
        .eq('user_id', user.id)
        .order('week_start', { ascending: false });

      if (error) {
        console.error('Erreur lors du chargement du progrès hebdomadaire:', error);
        return;
      }

      const formattedProgress: WeeklyProgress[] = data.map((progress: any) => ({
        id: progress.id,
        userId: progress.user_id,
        weekStart: progress.week_start,
        goals: progress.goals || {},
        badgeEarned: progress.badge_earned
      }));

      setWeeklyProgress(formattedProgress);
    } catch (error) {
      console.error('Erreur lors du chargement du progrès hebdomadaire:', error);
      setWeeklyProgress([]);
    }
  };

  const loadMessages = async () => {
    if (!user) return;

    try {
      let query = supabase
        .from('messages')
        .select('*')
        .order('created_at', { ascending: false });

      if (user.role !== 'admin') {
        query = query.eq('user_id', user.id);
      }

      const { data, error } = await query;

      if (error) {
        console.error('Erreur lors du chargement des messages:', error);
        return;
      }

      const formattedMessages: Message[] = data.map((msg: any) => ({
        id: msg.id,
        userId: msg.user_id,
        userName: msg.user_name,
        userEmail: msg.user_email,
        subject: msg.subject,
        message: msg.message,
        status: msg.status,
        priority: msg.priority,
        adminResponse: msg.admin_response,
        adminId: msg.admin_id,
        respondedAt: msg.responded_at,
        createdAt: msg.created_at,
        updatedAt: msg.updated_at
      }));

      setMessages(formattedMessages);
    } catch (error) {
      console.error('Erreur lors du chargement des messages:', error);
      setMessages([]);
    }
  };

  // Le lundi de la semaine, en date locale (voir lib/dateLocale).
  const getWeekStart = (date: Date = new Date()) => isoLocal(lundiDeLaSemaine(date));

  // Obtenir ou créer le progrès de la semaine courante
  const getCurrentWeekProgress = (userId: string): WeeklyProgress | null => {
    const weekStart = getWeekStart();
    return weeklyProgress.find(p => p.userId === userId && p.weekStart === weekStart) || null;
  };

  /*
    Dépôt d'un fichier audio dans le bucket privé du parcours. Le navigateur
    n'a aucun droit d'écriture sur ce bucket : il demande au serveur une
    adresse d'envoi signée, puis y envoie le fichier. Renvoie le chemin
    (`fichier`), pas une adresse : il n'en existe pas de permanente.
  */
  const uploadPodcastAudio = async (file: File): Promise<string> => {
    const ext = (file.name.split('.').pop() || 'mp3').toLowerCase().replace(/[^a-z0-9]/g, '') || 'mp3';
    const chemin = `episodes/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const { url, chemin: cheminRetenu } = await adminParcoursApi.urlEnvoi(chemin);
    const envoi = await fetch(url, {
      method: 'PUT',
      headers: { 'Content-Type': file.type || 'audio/mpeg' },
      body: file,
    });
    if (!envoi.ok) throw new Error(`Envoi refusé : ${envoi.status}`);
    return cheminRetenu;
  };

  const uploadPodcastPdf = async (file: File): Promise<string> => {
    if (!isSupabaseConfigured) {
      return '/pdf/demo.pdf';
    }

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      throw new Error('Utilisateur non authentifié');
    }

    const fileExt = file.name.split('.').pop();
    const fileName = `${Date.now()}.${fileExt}`;
    const filePath = `${user.id}/${fileName}`;

    const { error: uploadError } = await supabase.storage
      .from('podcast-support-pdfs')
      .upload(filePath, file, {
        cacheControl: '3600',
        upsert: false
      });

    if (uploadError) {
      throw new Error(`Erreur lors du téléchargement du PDF: ${uploadError.message}`);
    }

    const { data } = supabase.storage
      .from('podcast-support-pdfs')
      .getPublicUrl(filePath);

    return data.publicUrl;
  };

  const uploadRecipeImage = async (file: File): Promise<string> => {
    if (!isSupabaseConfigured) {
      // Mode démo - retourner une URL fictive
      return 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c';
    }

    const fileExt = file.name.split('.').pop();
    const fileName = `${Date.now()}.${fileExt}`;
    const filePath = `${fileName}`;

    const { error: uploadError } = await supabase.storage
      .from('recipe-images')
      .upload(filePath, file, {
        cacheControl: '3600',
        upsert: false
      });

    if (uploadError) {
      throw new Error(`Erreur lors du téléchargement: ${uploadError.message}`);
    }

    const { data } = supabase.storage
      .from('recipe-images')
      .getPublicUrl(filePath);

    return data.publicUrl;
  };

  const uploadPodcastImage = async (file: File): Promise<string> => {
    if (!isSupabaseConfigured) {
      return 'https://images.pexels.com/photos/6975474/pexels-photo-6975474.jpeg';
    }

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      throw new Error('Utilisateur non authentifié');
    }

    const fileExt = file.name.split('.').pop();
    const fileName = `${Date.now()}.${fileExt}`;
    const filePath = `${user.id}/${fileName}`;

    const { error: uploadError } = await supabase.storage
      .from('podcast-images')
      .upload(filePath, file, {
        cacheControl: '3600',
        upsert: false
      });

    if (uploadError) {
      throw new Error(`Erreur lors du téléchargement de l'image: ${uploadError.message}`);
    }

    const { data } = supabase.storage
      .from('podcast-images')
      .getPublicUrl(filePath);

    return data.publicUrl;
  };

  // Fonction pour mettre à jour l'ordre des podcasts
  const updatePodcastOrder = async (reorderedPodcasts: Podcast[]) => {
    if (!isSupabaseConfigured) {
      setPodcasts(reorderedPodcasts);
      return;
    }

    try {
      const updatedPodcasts = reorderedPodcasts.map((podcast, index) => ({
        ...podcast,
        displayOrder: index + 1
      }));

      setPodcasts(updatedPodcasts);

      const updates = updatedPodcasts.map((podcast, index) => ({
        id: podcast.id,
        display_order: index + 1
      }));

      for (const update of updates) {
        const { error } = await supabase
          .from('podcasts')
          .update({ display_order: update.display_order })
          .eq('id', update.id);

        if (error) {
          console.error('Erreur lors de la mise à jour de l\'ordre:', error);
          throw error;
        }
      }
    } catch (error) {
      console.error('Erreur lors de la mise à jour de l\'ordre des podcasts:', error);
      await loadPodcasts();
      throw error;
    }
  };

  // Fonctions CRUD simplifiées pour le mode démo
  const addRecipe = async (recipe: Omit<Recipe, 'id' | 'createdAt' | 'createdBy'>) => {
    if (!isSupabaseConfigured) {
      const newRecipe: Recipe = {
        ...recipe,
        id: Date.now().toString(),
        createdAt: new Date().toISOString(),
        createdBy: user?.id || 'demo-user'
      };
      setRecipes(prev => [newRecipe, ...prev]);
      return;
    }

    try {
      // Validation et nettoyage des données
      const cleanedIngredients = recipe.ingredients.map(ingredient => ({
        id: ingredient.id,
        name: String(ingredient.name || ''),
        quantity: Number(ingredient.quantity) || 0,
        unit: String(ingredient.unit || ''),
        category: String(ingredient.category || 'epicerie-salee')
      }));
      
      const cleanedSteps = recipe.steps.map(step => String(step || ''));
      
      const cleanedNutrition = {
        calories: Number(recipe.nutrition.calories) || 0,
        protein: Number(recipe.nutrition.protein) || 0,
        carbs: Number(recipe.nutrition.carbs) || 0,
        fat: Number(recipe.nutrition.fat) || 0
      };
      
      const cleanedCategories = Array.isArray(recipe.categories) 
        ? recipe.categories.map(cat => String(cat)).filter(Boolean)
        : [];
        
      const cleanedDietaryPreferences = Array.isArray(recipe.dietaryPreferences)
        ? recipe.dietaryPreferences.map(pref => String(pref)).filter(Boolean)
        : [];
      
      const insertData = {
        title: String(recipe.title || ''),
        description: String(recipe.description || ''),
        image: String(recipe.image || ''),
        difficulty: recipe.difficulty,
        prep_time: Number(recipe.prepTime) || 0,
        servings: Number(recipe.servings) || 1,
        category: cleanedCategories[0] || 'Général',
        categories: cleanedCategories,
        ingredients: cleanedIngredients,
        steps: cleanedSteps,
        nutrition: cleanedNutrition,
        dietary_preferences: cleanedDietaryPreferences,
        variants: recipe.variants || [],
        created_by: user?.id,
        ...champsV2(recipe, true),
      };

      const { error } = await supabase
        .from('recipes')
        .insert(insertData)
        .select()
        .single();

      if (error) {
        console.error('Erreur lors de l\'ajout de la recette:', error);
        throw new Error(`Erreur lors de l'ajout de la recette: ${error.message}`);
      }

      await loadRecipes();
    } catch (error) {
      console.error('Erreur dans addRecipe:', error);
      throw error;
    }
  };

  const updateRecipe = async (id: string, recipe: Partial<Recipe>) => {
    if (!isSupabaseConfigured) {
      setRecipes(prev => prev.map(r => r.id === id ? { ...r, ...recipe } : r));
      return;
    }

    try {
      /*
        Une recette v2 ne s'édite pas par les champs de la v1.

        Ses ingrédients et sa nutrition visibles dans l'application ne sont
        qu'une projection du Palier de la cliente : les réécrire dans les
        colonnes de la v1 ne toucherait pas aux Paliers, et donnerait
        l'illusion d'avoir modifié la recette. Tant que le formulaire
        d'administration ne connaît pas les 4 Paliers, on refuse franchement
        plutôt que d'enregistrer dans le vide.
      */
      const existante = recipes.find((r) => r.id === id);
      const toucheAuxChampsV1 =
        recipe.ingredients !== undefined || recipe.nutrition !== undefined || recipe.variants !== undefined;
      if (existante?.format === 'v2' && recipe.format !== 'v2' && toucheAuxChampsV1) {
        throw new Error(
          "Cette recette est au format v2 : ses ingrédients et ses valeurs se modifient par Palier, " +
          "pas par les champs de l'ancien formulaire.",
        );
      }

      const updateData: any = { ...champsV2(recipe) };
      
      if (recipe.title !== undefined) updateData.title = String(recipe.title || '');
      if (recipe.description !== undefined) updateData.description = String(recipe.description || '');
      if (recipe.image !== undefined) updateData.image = String(recipe.image || '');
      if (recipe.difficulty !== undefined) updateData.difficulty = recipe.difficulty;
      if (recipe.prepTime !== undefined) updateData.prep_time = Number(recipe.prepTime) || 0;
      if (recipe.servings !== undefined) updateData.servings = Number(recipe.servings) || 1;
      
      if (recipe.categories !== undefined) {
        const cleanedCategories = Array.isArray(recipe.categories) 
          ? recipe.categories.map(cat => String(cat)).filter(Boolean)
          : [];
        updateData.categories = cleanedCategories;
        updateData.category = cleanedCategories[0] || 'Général';
      }
      
      if (recipe.dietaryPreferences !== undefined) {
        updateData.dietary_preferences = Array.isArray(recipe.dietaryPreferences)
          ? recipe.dietaryPreferences.map(pref => String(pref)).filter(Boolean)
          : [];
      }
      
      if (recipe.ingredients !== undefined) {
        updateData.ingredients = recipe.ingredients.map(ingredient => ({
          id: ingredient.id,
          name: String(ingredient.name || ''),
          quantity: Number(ingredient.quantity) || 0,
          unit: String(ingredient.unit || ''),
          category: String(ingredient.category || 'epicerie-salee')
        }));
      }
      
      if (recipe.steps !== undefined) {
        updateData.steps = recipe.steps.map(step => String(step || ''));
      }
      
      if (recipe.nutrition !== undefined) {
        updateData.nutrition = {
          calories: Number(recipe.nutrition.calories) || 0,
          protein: Number(recipe.nutrition.protein) || 0,
          carbs: Number(recipe.nutrition.carbs) || 0,
          fat: Number(recipe.nutrition.fat) || 0
        };
      }
      
      if (recipe.variants !== undefined) {
        updateData.variants = recipe.variants || [];
      }

      const { error } = await supabase
        .from('recipes')
        .update(updateData)
        .eq('id', id);

      if (error) {
        console.error('Erreur lors de la mise à jour de la recette:', error);
        throw new Error(`Erreur lors de la mise à jour de la recette: ${error.message}`);
      }

      await loadRecipes();
    } catch (error) {
      console.error('Erreur dans updateRecipe:', error);
      throw error;
    }
  };

  const deleteRecipe = async (id: string) => {
    if (!isSupabaseConfigured) {
      setRecipes(prev => prev.filter(r => r.id !== id));
      return;
    }

    try {
      const { error } = await supabase
        .from('recipes')
        .delete()
        .eq('id', id);

      if (error) {
        console.error('Erreur lors de la suppression de la recette:', error);
        throw new Error(`Erreur lors de la suppression de la recette: ${error.message}`);
      }

      await loadRecipes();
    } catch (error) {
      console.error('Erreur dans deleteRecipe:', error);
      throw error;
    }
  };

  // Fonctions similaires pour les autres entités (simplifiées pour le mode démo)
  const addPodcast = async (podcast: Omit<Podcast, 'id' | 'createdAt' | 'createdBy'>) => {
    if (!isSupabaseConfigured) {
      const newPodcast: Podcast = {
        ...podcast,
        id: Date.now().toString(),
        createdAt: new Date().toISOString(),
        createdBy: user?.id || 'demo-user'
      };
      setPodcasts(prev => [newPodcast, ...prev]);
      return;
    }

    try {
      const maxOrder = podcasts.length > 0
        ? Math.max(...podcasts.map(p => p.displayOrder || 0))
        : 0;

      const insertData: any = {
        title: podcast.title,
        description: podcast.description,
        audio_url: podcast.audioUrl || null,
        fichier: podcast.fichier || null,
        duration: podcast.duration,
        category: podcast.category,
        thumbnail: podcast.thumbnail,
        access_tiers: podcast.access_tiers,
        display_order: maxOrder + 1,
        created_by: user?.id
      };

      // Ajouter les champs optionnels s'ils existent
      if (podcast.keyPoints && podcast.keyPoints.length > 0) {
        insertData.key_points = podcast.keyPoints;
      }

      if (podcast.weekChallenges && podcast.weekChallenges.length > 0) {
        insertData.week_challenges = podcast.weekChallenges;
      }

      if (podcast.support_pdf_url) {
        insertData.support_pdf_url = podcast.support_pdf_url;
      }

      if (podcast.consigne) insertData.consigne = podcast.consigne;
      if (podcast.filtres) insertData.filtres = podcast.filtres;

      // Ajouter les CTA buttons s'ils existent et sont valides
      if (podcast.ctaButton && podcast.ctaButton.enabled && podcast.ctaButton.text && podcast.ctaButton.url) {
        insertData.cta_button = podcast.ctaButton;
      }

      if (podcast.ctaButton2 && podcast.ctaButton2.enabled && podcast.ctaButton2.text && podcast.ctaButton2.url) {
        insertData.cta_button2 = podcast.ctaButton2;
      }

      const { error } = await supabase
        .from('podcasts')
        .insert(insertData)
        .select()
        .single();

      if (error) {
        console.error('Erreur lors de l\'ajout du podcast:', error);
        throw new Error(`Erreur lors de l'ajout du podcast: ${error.message}`);
      }

      await loadPodcasts();
    } catch (error) {
      console.error('Erreur dans addPodcast:', error);
      throw error;
    }
  };

  const updatePodcast = async (id: string, podcast: Partial<Podcast>) => {
    if (!isSupabaseConfigured) {
      setPodcasts(prev => prev.map(p => p.id === id ? { ...p, ...podcast } : p));
      return;
    }

    try {
      const updateData: any = {};
      
      if (podcast.title !== undefined) updateData.title = podcast.title;
      if (podcast.description !== undefined) updateData.description = podcast.description;
      if (podcast.keyPoints !== undefined) {
        updateData.key_points = podcast.keyPoints.length > 0 ? podcast.keyPoints : null;
      }
      if (podcast.weekChallenges !== undefined) {
        updateData.week_challenges = podcast.weekChallenges.length > 0 ? podcast.weekChallenges : null;
      }
      if (podcast.consigne !== undefined) updateData.consigne = podcast.consigne || null;
      if (podcast.filtres !== undefined) updateData.filtres = podcast.filtres || {};
      if (podcast.audioUrl !== undefined) updateData.audio_url = podcast.audioUrl || null;
      if (podcast.fichier !== undefined) updateData.fichier = podcast.fichier;
      if (podcast.duration !== undefined) updateData.duration = podcast.duration;
      if (podcast.category !== undefined) updateData.category = podcast.category;
      if (podcast.thumbnail !== undefined) updateData.thumbnail = podcast.thumbnail;
      if (podcast.access_tiers !== undefined) updateData.access_tiers = podcast.access_tiers;
      if (podcast.support_pdf_url !== undefined) updateData.support_pdf_url = podcast.support_pdf_url;

      // Gérer les CTA buttons avec validation
      if (podcast.ctaButton !== undefined) {
        if (podcast.ctaButton && podcast.ctaButton.enabled && podcast.ctaButton.text && podcast.ctaButton.url) {
          updateData.cta_button = podcast.ctaButton;
        } else {
          updateData.cta_button = null;
        }
      }

      if (podcast.ctaButton2 !== undefined) {
        if (podcast.ctaButton2 && podcast.ctaButton2.enabled && podcast.ctaButton2.text && podcast.ctaButton2.url) {
          updateData.cta_button2 = podcast.ctaButton2;
        } else {
          updateData.cta_button2 = null;
        }
      }

      const { error } = await supabase
        .from('podcasts')
        .update(updateData)
        .eq('id', id);

      if (error) {
        console.error('Erreur lors de la mise à jour du podcast:', error);
        throw new Error(`Erreur lors de la mise à jour du podcast: ${error.message}`);
      }

      await loadPodcasts();
    } catch (error) {
      console.error('Erreur dans updatePodcast:', error);
      throw error;
    }
  };

  const deletePodcast = async (id: string) => {
    if (!isSupabaseConfigured) {
      setPodcasts(prev => prev.filter(p => p.id !== id));
      return;
    }

    const { error } = await supabase
      .from('podcasts')
      .delete()
      .eq('id', id);

    if (error) {
      console.error('Erreur lors de la suppression du podcast:', error);
      throw error;
    }

    await loadPodcasts();
  };

  // Fonction pour obtenir un plan de repas par date
  const getMealPlanByDate = async (userId: string, date: string): Promise<MealPlan | null> => {
    if (!isSupabaseConfigured) {
      return mealPlans.find(plan => plan.userId === userId && plan.date === date) || null;
    }

    try {
      const { data, error } = await supabase
        .from('meal_plans')
        .select('*')
        .eq('user_id', userId)
        .eq('date', date)
        .maybeSingle();

      if (error) {
        console.error('Erreur lors de la récupération du plan de repas:', error);
        return null;
      }

      if (!data) {
        // Aucun résultat trouvé
        return null;
      }

      return {
        id: data.id,
        userId: data.user_id,
        date: data.date,
        meals: data.meals || {}
      };
    } catch (error) {
      console.error('Erreur lors de la récupération du plan de repas:', error);
      return null;
    }
  };

  // Fonctions simplifiées pour les autres opérations
  const addMealPlan = async (mealPlan: Omit<MealPlan, 'id'>) => {
    if (!isSupabaseConfigured) {
      const newMealPlan: MealPlan = {
        ...mealPlan,
        id: Date.now().toString()
      };

      setMealPlans(prev => {
        const existingIndex = prev.findIndex(plan =>
          plan.userId === mealPlan.userId && plan.date === mealPlan.date
        );

        if (existingIndex >= 0) {
          const updated = [...prev];
          updated[existingIndex] = newMealPlan;
          return updated;
        } else {
          return [newMealPlan, ...prev];
        }
      });

      return;
    }

    const { error } = await supabase
      .from('meal_plans')
      .upsert({
        user_id: mealPlan.userId,
        date: mealPlan.date,
        meals: mealPlan.meals
      }, { onConflict: 'user_id,date' });

    if (error) {
      console.error('Erreur lors de l\'ajout du plan de repas:', error);
      throw error;
    }

    await loadMealPlans();

    setMealPlans(prev => [...prev]);
  };

  const updateMealPlan = async (id: string, mealPlan: Partial<MealPlan>) => {
    if (!isSupabaseConfigured) {
      setMealPlans(prev => prev.map(mp => mp.id === id ? { ...mp, ...mealPlan } : mp));
      return;
    }

    const updateData: any = {};
    
    if (mealPlan.date !== undefined) updateData.date = mealPlan.date;
    if (mealPlan.meals !== undefined) updateData.meals = mealPlan.meals;

    const { error } = await supabase
      .from('meal_plans')
      .update(updateData)
      .eq('id', id);

    if (error) {
      console.error('Erreur lors de la mise à jour du plan de repas:', error);
      throw error;
    }

    await loadMealPlans();
  };

  const addWeightEntry = async (entry: Omit<WeightEntry, 'id'>) => {
    if (!isSupabaseConfigured) {
      const newEntry: WeightEntry = {
        ...entry,
        id: Date.now().toString()
      };
      setWeightEntries(prev => [newEntry, ...prev]);
      return;
    }

    const { error } = await supabase
      .from('weight_entries')
      .insert({
        user_id: entry.userId,
        weight: entry.weight,
        date: entry.date,
        measurements: entry.measurements
      });

    if (error) {
      console.error('Erreur lors de l\'ajout de l\'entrée de poids:', error);
      throw error;
    }

    await loadWeightEntries();
  };

  const updateWeightEntry = async (id: string, entry: Partial<Omit<WeightEntry, 'id' | 'userId'>>) => {
    if (!isSupabaseConfigured) {
      setWeightEntries(prev => prev.map(e =>
        e.id === id ? { ...e, ...entry } : e
      ));
      return;
    }

    const { error } = await supabase
      .from('weight_entries')
      .update({
        weight: entry.weight,
        date: entry.date,
        measurements: entry.measurements
      })
      .eq('id', id);

    if (error) {
      console.error('Erreur lors de la mise à jour de l\'entrée de poids:', error);
      throw error;
    }

    await loadWeightEntries();
  };

  const deleteWeightEntry = async (id: string) => {
    if (!isSupabaseConfigured) {
      setWeightEntries(prev => prev.filter(e => e.id !== id));
      return;
    }

    const { error } = await supabase
      .from('weight_entries')
      .delete()
      .eq('id', id);

    if (error) {
      console.error('Erreur lors de la suppression de l\'entrée de poids:', error);
      throw error;
    }

    await loadWeightEntries();
  };

  const toggleFavorite = async (recipeId: string) => {
    if (!user) return;

    const isFavorite = favorites.includes(recipeId);

    if (!isSupabaseConfigured) {
      if (isFavorite) {
        setFavorites(prev => prev.filter(id => id !== recipeId));
      } else {
        setFavorites(prev => [...prev, recipeId]);
      }
      return;
    }

    if (isFavorite) {
      const { error } = await supabase
        .from('user_favorites')
        .delete()
        .eq('user_id', user.id)
        .eq('recipe_id', recipeId);

      if (error) {
        console.error('Erreur lors de la suppression du favori:', error);
        return;
      }
    } else {
      const { error } = await supabase
        .from('user_favorites')
        .insert({
          user_id: user.id,
          recipe_id: recipeId
        });

      if (error) {
        console.error('Erreur lors de l\'ajout du favori:', error);
        return;
      }
    }

    await loadFavorites();
  };

  const updateShoppingList = async (items: ShoppingItem[]) => {
    if (!user) return;

    if (!isSupabaseConfigured) {
      setShoppingList(items);
      return;
    }

    try {
      // Récupérer les IDs existants AVANT toute modification.
      const { data: existing } = await supabase
        .from('shopping_items')
        .select('id')
        .eq('user_id', user.id);
      const oldIds = (existing || []).map((row: any) => row.id);

      // Insérer d'abord les nouveaux articles : si l'insertion échoue,
      // l'ancienne liste est préservée (pas de suppression prématurée).
      if (items.length > 0) {
        const { error } = await supabase
          .from('shopping_items')
          .insert(
            items.map(item => ({
              user_id: user.id,
              name: item.name,
              quantity: item.quantity,
              unit: item.unit,
              category: item.category,
              checked: item.checked
            }))
          );

        if (error) {
          console.error('Erreur lors de la mise à jour de la liste de courses:', error);
          throw error;
        }
      }

      // L'insertion a réussi : on peut supprimer les anciens articles.
      if (oldIds.length > 0) {
        const { error: deleteError } = await supabase
          .from('shopping_items')
          .delete()
          .in('id', oldIds);

        if (deleteError) {
          console.error('Erreur lors du nettoyage de l\'ancienne liste de courses:', deleteError);
          throw deleteError;
        }
      }

      await loadShoppingList();
    } catch (error) {
      console.error('Erreur lors de la mise à jour de la liste de courses:', error);
      throw error;
    }
  };

  const generateShoppingList = async (userId: string, weekStart?: string) => {
    let userMealPlans = mealPlans.filter(plan => plan.userId === userId);

    if (weekStart) {
      const weekStartDate = new Date(weekStart);
      const weekEndDate = new Date(weekStartDate);
      weekEndDate.setDate(weekEndDate.getDate() + 6);

      userMealPlans = userMealPlans.filter(plan => {
        const planDate = new Date(plan.date);
        return planDate >= weekStartDate && planDate <= weekEndDate;
      });
    }
    
    /*
      Un repas posé en **version** s'enregistre `recetteId_variant_X` : la
      recherche sur l'identifiant seul ne trouvait rien et le repas
      disparaissait de la liste sans rien dire. L'addition est désormais une
      règle pure, vérifiée par le banc d'essai.
    */
    /*
      Le nombre de personnes vient du profil, pas d'un argument de l'écran.

      La liste doit être la même qu'on la génère depuis le bouton « Générer
      depuis les repas » ou depuis le sélecteur de semaine : si chaque appel
      portait son propre nombre, deux chemins donneraient deux listes, et
      la cliente ne saurait pas laquelle croire.
    */
    const lignes = listeDeCourses(userMealPlans, recipes, user?.profile?.foyerPersonnes);

    const shoppingItems: ShoppingItem[] = lignes.map((l) => ({ id: generateUUID(), ...l, checked: false }));
    await updateShoppingList(shoppingItems);
  };

  const updateWeeklyProgress = async (userId: string, goalId: string, dayIndex: number, completed: boolean) => {
    if (!user) return;

    const weekStart = getWeekStart();
    let progress = weeklyProgress.find(p => p.userId === userId && p.weekStart === weekStart);

    if (!isSupabaseConfigured) {
      if (!progress) {
        const newGoals: any = {};
        weeklyGoals.forEach(goal => {
          if (goal.type === 'daily') {
            newGoals[goal.id] = {
              completed: [false, false, false, false, false, false, false]
            };
          } else {
            newGoals[goal.id] = {
              completed: [],
              weeklyCompleted: false
            };
          }
        });

        newGoals[goalId].completed[dayIndex] = completed;

        const newProgress: WeeklyProgress = {
          id: Date.now().toString(),
          userId,
          weekStart,
          goals: newGoals
        };

        setWeeklyProgress(prev => [newProgress, ...prev]);
      } else {
        const updatedGoals = { ...progress.goals };
        if (!updatedGoals[goalId]) {
          updatedGoals[goalId] = { completed: [false, false, false, false, false, false, false] };
        }
        updatedGoals[goalId].completed[dayIndex] = completed;

        setWeeklyProgress(prev => prev.map(p => 
          p.id === progress!.id ? { ...p, goals: updatedGoals } : p
        ));
      }
      return;
    }

    if (!progress) {
      // Créer un nouveau progrès
      const newGoals: any = {};
      weeklyGoals.forEach(goal => {
        if (goal.type === 'daily') {
          newGoals[goal.id] = {
            completed: [false, false, false, false, false, false, false]
          };
        } else {
          newGoals[goal.id] = {
            completed: [],
            weeklyCompleted: false
          };
        }
      });

      newGoals[goalId].completed[dayIndex] = completed;

      const { error } = await supabase
        .from('weekly_progress')
        .insert({
          user_id: userId,
          week_start: weekStart,
          goals: newGoals
        });

      if (error) {
        console.error('Erreur lors de la création du progrès hebdomadaire:', error);
        return;
      }
    } else {
      // Mettre à jour le progrès existant
      const updatedGoals = { ...progress.goals };
      if (!updatedGoals[goalId]) {
        updatedGoals[goalId] = { completed: [false, false, false, false, false, false, false] };
      }
      updatedGoals[goalId].completed[dayIndex] = completed;

      const { error } = await supabase
        .from('weekly_progress')
        .update({ goals: updatedGoals })
        .eq('id', progress.id);

      if (error) {
        console.error('Erreur lors de la mise à jour du progrès hebdomadaire:', error);
        return;
      }
    }

    await loadWeeklyProgress();
  };

  const updateWeeklyGoal = async (userId: string, goalId: string, completed: boolean) => {
    if (!user) return;

    const weekStart = getWeekStart();
    let progress = weeklyProgress.find(p => p.userId === userId && p.weekStart === weekStart);

    if (!isSupabaseConfigured) {
      if (!progress) {
        const newGoals: any = {};
        weeklyGoals.forEach(goal => {
          if (goal.type === 'daily') {
            newGoals[goal.id] = {
              completed: [false, false, false, false, false, false, false]
            };
          } else {
            newGoals[goal.id] = {
              completed: [],
              weeklyCompleted: false
            };
          }
        });

        newGoals[goalId].weeklyCompleted = completed;

        const newProgress: WeeklyProgress = {
          id: Date.now().toString(),
          userId,
          weekStart,
          goals: newGoals
        };

        setWeeklyProgress(prev => [newProgress, ...prev]);
      } else {
        const updatedGoals = { ...progress.goals };
        if (!updatedGoals[goalId]) {
          updatedGoals[goalId] = { completed: [], weeklyCompleted: false };
        }
        updatedGoals[goalId].weeklyCompleted = completed;

        setWeeklyProgress(prev => prev.map(p => 
          p.id === progress!.id ? { ...p, goals: updatedGoals } : p
        ));
      }
      return;
    }

    if (!progress) {
      // Créer un nouveau progrès
      const newGoals: any = {};
      weeklyGoals.forEach(goal => {
        if (goal.type === 'daily') {
          newGoals[goal.id] = {
            completed: [false, false, false, false, false, false, false]
          };
        } else {
          newGoals[goal.id] = {
            completed: [],
            weeklyCompleted: false
          };
        }
      });

      newGoals[goalId].weeklyCompleted = completed;

      const { error } = await supabase
        .from('weekly_progress')
        .insert({
          user_id: userId,
          week_start: weekStart,
          goals: newGoals
        });

      if (error) {
        console.error('Erreur lors de la création du progrès hebdomadaire:', error);
        return;
      }
    } else {
      // Mettre à jour le progrès existant
      const updatedGoals = { ...progress.goals };
      if (!updatedGoals[goalId]) {
        updatedGoals[goalId] = { completed: [], weeklyCompleted: false };
      }
      updatedGoals[goalId].weeklyCompleted = completed;

      const { error } = await supabase
        .from('weekly_progress')
        .update({ goals: updatedGoals })
        .eq('id', progress.id);

      if (error) {
        console.error('Erreur lors de la mise à jour du progrès hebdomadaire:', error);
        return;
      }
    }

    await loadWeeklyProgress();
  };

  // Obtenir les badges d'un utilisateur
  // Attribue les badges mérités dès qu'un objectif est coché.
  // Un badge obtenu reste acquis : on n'ajoute que ceux qui manquent.
  useEffect(() => {
    if (!user || weeklyGoals.length === 0) return;

    const userProgress = weeklyProgress.filter(p => p.userId === user.id);
    const streaks = computeStreaks(userProgress, weeklyGoals);
    const deserved = computeEarnedBadgeIds(userProgress, weeklyGoals, streaks);
    const missing = deserved.filter(id => !earnedBadgeIds.includes(id));

    if (missing.length === 0) return;

    const award = async () => {
      if (isSupabaseConfigured) {
        const { error } = await supabase
          .from('user_badges')
          .upsert(
            missing.map(badge_id => ({ user_id: user.id, badge_id })),
            { onConflict: 'user_id,badge_id', ignoreDuplicates: true }
          );

        if (error) {
          console.error('Erreur lors de l\'attribution des badges:', error.message);
          return;
        }
      }

      setEarnedBadgeIds(prev => Array.from(new Set([...prev, ...missing])));
      /*
        Le badge est gagné et enregistré dans tous les cas ; `newBadges` ne
        sert qu'à ouvrir la fenêtre de félicitations. Fenêtre fermée, on ne
        met rien en attente — sinon la liste gonflerait sans que personne ne
        vienne jamais la vider.
      */
      if (CELEBRATION_BADGES) setNewBadges(badges.filter(badge => missing.includes(badge.id)));
    };

    award();
  }, [weeklyProgress, weeklyGoals, user, earnedBadgeIds, badges]);

  const getUserBadges = (_userId: string): Badge[] =>
    badges.filter(badge => earnedBadgeIds.includes(badge.id));

  const getStreaks = (userId: string): Streaks =>
    computeStreaks(weeklyProgress.filter(p => p.userId === userId), weeklyGoals);

  const clearNewBadges = () => setNewBadges([]);

  const sendMessage = async (message: Omit<Message, 'id' | 'status' | 'createdAt' | 'updatedAt'>) => {
    try {
      if (!isSupabaseConfigured) {
        const newMessage: Message = {
          id: generateUUID(),
          ...message,
          status: 'new',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        };
        setMessages(prev => [newMessage, ...prev]);
        return;
      }

      const { data, error } = await supabase
        .from('messages')
        .insert({
          user_id: message.userId,
          user_name: message.userName,
          user_email: message.userEmail,
          subject: message.subject,
          message: message.message,
          priority: message.priority,
          status: 'new'
        })
        .select()
        .single();

      if (error) throw error;

      if (data) {
        const newMessage: Message = {
          id: data.id,
          userId: data.user_id,
          userName: data.user_name,
          userEmail: data.user_email,
          subject: data.subject,
          message: data.message,
          status: data.status,
          priority: data.priority,
          adminResponse: data.admin_response,
          adminId: data.admin_id,
          respondedAt: data.responded_at,
          createdAt: data.created_at,
          updatedAt: data.updated_at
        };
        setMessages(prev => [newMessage, ...prev]);
      }
    } catch (error) {
      console.error('Erreur lors de l\'envoi du message:', error);
      throw error;
    }
  };

  const updateMessage = async (id: string, updates: Partial<Message>) => {
    try {
      if (!isSupabaseConfigured) {
        setMessages(prev => prev.map(msg =>
          msg.id === id ? { ...msg, ...updates, updatedAt: new Date().toISOString() } : msg
        ));
        return;
      }

      const updateData: any = {};
      if (updates.status) updateData.status = updates.status;
      if (updates.adminResponse !== undefined) updateData.admin_response = updates.adminResponse;
      if (updates.adminId) updateData.admin_id = updates.adminId;
      if (updates.respondedAt) updateData.responded_at = updates.respondedAt;

      const { data, error } = await supabase
        .from('messages')
        .update(updateData)
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;

      if (data) {
        const updatedMessage: Message = {
          id: data.id,
          userId: data.user_id,
          userName: data.user_name,
          userEmail: data.user_email,
          subject: data.subject,
          message: data.message,
          status: data.status,
          priority: data.priority,
          adminResponse: data.admin_response,
          adminId: data.admin_id,
          respondedAt: data.responded_at,
          createdAt: data.created_at,
          updatedAt: data.updated_at
        };
        setMessages(prev => prev.map(msg => msg.id === id ? updatedMessage : msg));
      }
    } catch (error) {
      console.error('Erreur lors de la mise à jour du message:', error);
      throw error;
    }
  };

  return (
    <DataContext.Provider value={{
      recipes,
      podcasts,
      mealPlans,
      weightEntries,
      shoppingList,
      favorites,
      weeklyGoals,
      weeklyProgress,
      badges,
      messages,
      addRecipe,
      updateRecipe,
      deleteRecipe,
      addPodcast,
      updatePodcast,
      deletePodcast,
      addMealPlan,
      updateMealPlan,
      getMealPlanByDate,
      addWeightEntry,
      updateWeightEntry,
      deleteWeightEntry,
      toggleFavorite,
      updateShoppingList,
      generateShoppingList,
      updateWeeklyProgress,
      updateWeeklyGoal,
      getCurrentWeekProgress,
      getUserBadges,
      getStreaks,
      newBadges,
      clearNewBadges,
      uploadPodcastAudio,
      refreshPodcasts: loadPodcasts,
      uploadRecipeImage,
      uploadPodcastImage,
      uploadPodcastPdf,
      updatePodcastOrder,
      sendMessage,
      updateMessage,
      isLoading
    }}>
      {children}
    </DataContext.Provider>
  );
}

export function useData() {
  const context = useContext(DataContext);
  if (!context) {
    throw new Error('useData must be used within a DataProvider');
  }
  return context;
}