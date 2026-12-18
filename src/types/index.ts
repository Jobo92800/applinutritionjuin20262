import type { Palier, Paliers } from '../lib/palier';

export interface User {
  id: string;
  email: string;
  name: string;
  role: 'admin' | 'user';
  subscription_tier: '1_month' | '3_month' | '6_month' | 'admin' | 'user';
  createdAt: string;
}

export interface Recipe {
  id: string;
  title: string;
  description: string;
  image: string;
  difficulty: 'facile' | 'moyen' | 'difficile';
  prepTime: number;
  servings: number;
  categories: string[];
  /** Champ hérité : conservé pour compatibilité, `categories` fait référence désormais. */
  category?: string;
  dietaryPreferences: string[];
  ingredients: Ingredient[];
  steps: string[];
  nutrition: {
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
  };
  variants?: RecipeVariant[];
  createdBy: string;
  createdAt: string;

  /*
    Format v2 (décembre 2026). Tout ce qui suit est absent des 42 recettes de
    la v1, d'où les points d'interrogation : les deux formats cohabitent le
    temps que le catalogue soit refait.

    Les champs hérités au-dessus (`ingredients`, `nutrition`) restent remplis
    pour une recette v2 : DataContext y recopie le Palier de la cliente, pour
    que les écrans qui ne connaissent que la v1 continuent de fonctionner.
  */
  /** « REC-0001 » : la référence du template, stable d'un import à l'autre. */
  reference?: string;
  format?: FormatRecette;
  /** Une recette n'est visible par les clientes qu'une fois « publiée ». */
  status?: StatutRecette;
  access?: 'essentiel' | 'premium';
  /** Le temps total s'obtient en ajoutant `prepTime`. */
  cookTime?: number;
  /** Le repas qui fixe la cible des Paliers. */
  calibrationMeal?: string;
  /** Les 4 listes d'ingrédients et leurs 8 valeurs nutritionnelles. */
  tiers?: Paliers;
  filters?: FiltresRecette;
  /** Invisible pour la cliente : sert à remonter ses recettes en premier. */
  bioportrait?: BioPortraitRecette;
  nutritionPoint?: string;
  micronutrientHighlights?: AtoutMicronutritionnel[];
  proNote?: string;
  /** Porte la mention « Collaboration commerciale », obligatoire. */
  partnerProducts?: ProduitPartenaire[];
  controle?: ControleRecette;

  /**
   * Les étapes avec leur lien partenaire éventuel. `steps` garde le texte
   * seul, pour les écrans qui ne savent lire qu'une liste de chaînes.
   */
  stepsDetails?: EtapeRecette[];

  /** Le Palier sur lequel les champs hérités ont été remplis. */
  palierAffiche?: Palier;
}

export interface LienPartenaire {
  label: string;
  brand: string;
  link: string;
}

export interface EtapeRecette {
  text: string;
  partner: LienPartenaire | null;
}

export type FormatRecette = 'v1' | 'v2';
export type StatutRecette = 'brouillon' | 'calculée' | 'validée Flora' | 'publiée';

/*
  Le bloc de filtres d'une recette.

  Tout y est facultatif depuis qu'on renseigne les recettes v1 : on y connaît
  la saison et le mode de cuisson, pas le budget ni l'aptitude au batch
  cooking. Une clé absente veut dire « on ne sait pas », ce qui n'est pas la
  même chose que `false` ou que la chaîne vide — et les écrans doivent
  pouvoir faire la différence pour le dire à la cliente.
*/
export interface FiltresRecette {
  exclusions?: string[];
  /** Calculé sur le temps total : Express, 30 min, Plus de 30 min. */
  time?: string;
  budget?: string;
  batchCooking?: boolean;
  takeAway?: boolean;
  seasons?: string[];
  cookingModes?: string[];
  themes?: string[];
}

export interface BioPortraitRecette {
  terrains: string[];
  profils: string[];
  /** Pour Flora et les thérapeutes. Jamais affichée aux clientes. */
  internalNote: string;
}

export interface AtoutMicronutritionnel {
  nutrient: string;
  /** « source de » et « riche en » n'ont le droit d'apparaître qu'au seuil légal. */
  claim: string;
  checkedOn: string;
}

export interface ProduitPartenaire {
  brand: string;
  promo: string;
  disclosure: string;
}

export interface ControleRecette {
  ecart_cible?: Record<string, string>;
  controle_atwater?: Record<string, string>;
  valeurs_manquantes?: string[];
  conversions_cru_cuit_a_signaler?: string[];
  ecarts_entre_bases?: string[];
}

export interface RecipeVariant {
  id: string;
  name: string;
  targetCalories: number;
  ingredients: Ingredient[];
  nutrition: {
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
  };
  adjustments: string; // Description des ajustements
}

export interface Ingredient {
  id: string;
  name: string;
  quantity: number;
  unit: string;
  /*
    Format v2 seulement. L'équivalent ménager (« 1 belle tranche ») s'affiche
    à côté du grammage : personne ne pèse 150 g de potimarron au réveil. Il
    reste hors du nom, parce que la liste de courses additionne sur le nom.
  */
  household?: string;
  /*
    Format v2 seulement. « cru », « sec »… l'état dans lequel l'ingrédient
    est PESÉ. Décision de Flora du 14 décembre 2026.

    60 g de riz cru et 60 g de riz cuit ne sont pas la même chose : l'un
    donne trois fois l'autre dans l'assiette, et les calories de la recette
    sont calculées sur l'état indiqué. Sans la mention, une cliente qui
    pèse son riz déjà cuit mange un tiers de ce qui était prévu, et ne
    comprend pas pourquoi sa courbe ne bouge pas.

    Ne va PAS dans la liste de courses : on y achète du riz, pas du riz cru.
  */
  etat?: string;
  partner?: LienPartenaire | null;
  category: 'fruits-legumes' | 'boucherie-charcuterie' | 'poisson' | 'produits-laitiers' | 'epicerie-salee' | 'epicerie-sucree' | 'boisson' | 'surgeles' | 'boulangerie-patisserie' | 'bio-dietetique' | 'condiments-assaisonnements' | 'complements-alimentaires';
}

export interface Podcast {
  id: string;
  title: string;
  description: string;
  keyPoints?: string[];
  weekChallenges?: string[];
  /** Champ hérité : adresse publique de l'ancien bucket. Ne sert plus au parcours. */
  audioUrl: string;
  /** Chemin dans le bucket privé `parcours-audio`, servi par adresse signée. */
  fichier?: string | null;
  duration: number;
  category: string;
  thumbnail: string;
  access_tiers: ('1_month' | '3_month' | '6_month' | 'all')[];
  createdBy: string;
  createdAt: string;
  displayOrder?: number;
  support_pdf_url?: string;
  /** La consigne alimentaire de la semaine, affichée sous le lecteur et en tête des recettes. */
  consigne?: string;
  /** Quelles recettes la respectent : {preferences[], categories[], caloriesMax}. */
  filtres?: { preferences?: string[]; categories?: string[]; caloriesMax?: number };
  ctaButton?: {
    text: string;
    url: string;
    enabled: boolean;
  };
  ctaButton2?: {
    text: string;
    url: string;
    enabled: boolean;
  };
}

export interface MealPlan {
  id: string;
  userId: string;
  date: string;
  meals: {
    'petit-déjeuner'?: string;
    'déjeuner'?: string;
    'dîner'?: string;
    'collation'?: string;
  };
}

export interface WeightEntry {
  id: string;
  userId: string;
  /** Absent sur un relevé de mensurations du centre sans pesée ce jour-là. */
  weight?: number;
  date: string;
  /** `centre` : pesée faite en séance par la thérapeute (lue dans la V2, non modifiable ici). */
  source?: 'centre';
  measurements?: {
    waist?: number;
    chest?: number;
    hips?: number;
  };
}

export interface ShoppingItem {
  id: string;
  name: string;
  quantity: number;
  unit: string;
  category: string;
  checked: boolean;
}

export interface WeeklyGoal {
  id: string;
  title: string;
  description: string;
  type: 'daily' | 'weekly';
  icon: string;
  color: string;
}

export interface WeeklyProgress {
  id: string;
  userId: string;
  weekStart: string; // Date de début de semaine (lundi)
  goals: {
    [goalId: string]: {
      completed: boolean[];
      weeklyCompleted?: boolean;
    };
  };
  badgeEarned?: string;
}

export interface Badge {
  id: string;
  name: string;
  description: string;
  icon: string;
  color: string;
  condition: string;
}

export interface Message {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  subject: string;
  message: string;
  status: 'new' | 'in_progress' | 'resolved' | 'closed';
  priority: 'low' | 'medium' | 'high';
  adminResponse?: string;
  adminId?: string;
  respondedAt?: string;
  createdAt: string;
  updatedAt: string;
}