/*
  Le Palier d'une cliente, et la recette vue depuis ce Palier.

  Une recette v2 n'a pas « une » liste d'ingrédients : elle en a quatre, une
  par Palier, chacune avec ses grammages et sa nutrition. L'application doit
  donc savoir, avant d'afficher quoi que ce soit, à quel Palier la cliente
  appartient — puis ne lui montrer que celui-là.

  Ce n'est pas un choix qu'on lui propose. En v1, les trois versions d'une
  recette étaient un menu déroulant : elle pouvait prendre « Calories :
  élevées » un jour et « faibles » le lendemain. Le Palier, lui, est fixé en
  centre pour toute la durée du suivi. Montrer les autres reviendrait à
  rouvrir la porte que le nouveau format ferme.

  Volontairement sans aucun import : règle de calcul pure, comme cibleRepas.
*/

export type Palier = 'P1' | 'P2' | 'P3' | 'P4';

export const PALIERS: Palier[] = ['P1', 'P2', 'P3', 'P4'];

/**
 * Les besoins journaliers de chaque Palier, validés par Flora le
 * 4 décembre 2026. Ce sont les mêmes chiffres que l'onglet « Cibles » du
 * classeur des recettes : si l'un bouge, l'autre doit bouger aussi.
 */
export const CALORIES_DU_PALIER: Record<Palier, number> = {
  P1: 1500,
  P2: 1800,
  P3: 2300,
  P4: 3000,
};

/*
  Le Palier retenu quand on ne sait rien d'elle. 1 800 kcal est déjà la
  valeur de repli du calendrier des repas : on garde la même, sinon deux
  écrans donneraient deux réponses différentes à la même cliente.
*/
export const PALIER_PAR_DEFAUT: Palier = 'P2';

/**
 * Le Palier dont les besoins journaliers sont les plus proches.
 *
 * À égalité, on garde le plus léger : dans une rééducation alimentaire,
 * proposer un peu moins vaut mieux qu'inviter au dépassement. C'est la même
 * règle que `versionLaPlusProche` appliquait aux variantes de la v1.
 */
export function palierLePlusProche(caloriesJournee: number): Palier {
  if (!(caloriesJournee > 0)) return PALIER_PAR_DEFAUT;

  return PALIERS.reduce((meilleur, p) => {
    const ecart = Math.abs(CALORIES_DU_PALIER[p] - caloriesJournee);
    const ecartMeilleur = Math.abs(CALORIES_DU_PALIER[meilleur] - caloriesJournee);
    if (ecart < ecartMeilleur) return p;
    if (ecart === ecartMeilleur && CALORIES_DU_PALIER[p] < CALORIES_DU_PALIER[meilleur]) return p;
    return meilleur;
  });
}

/**
 * Le Palier de la cliente.
 *
 * Celui que le centre a fixé l'emporte toujours. Tant qu'il est vide — et il
 * l'est pour toutes les clientes le jour de la bascule — on le déduit des
 * besoins journaliers que l'application calcule déjà pour elle. Personne ne
 * se retrouve donc sans Palier, et aucune recette ne disparaît de son écran
 * en attendant que le centre fasse le tour des dossiers.
 */
export function palierDeLaCliente(
  palierFixeEnCentre: string | null | undefined,
  caloriesJournee: number,
): Palier {
  if (palierFixeEnCentre && (PALIERS as string[]).includes(palierFixeEnCentre)) {
    return palierFixeEnCentre as Palier;
  }
  return palierLePlusProche(caloriesJournee);
}

/* -------------------------------------------------------------------------- */
/* La recette vue depuis un Palier                                            */
/* -------------------------------------------------------------------------- */

/** Les 8 valeurs du format v2, pour une portion. */
export interface NutritionPalier {
  kcal: number;
  protein: number;
  carbs: number;
  sugars: number;
  fat: number;
  saturates: number;
  fibre: number;
  salt: number;
}

export interface LienPartenaire {
  label: string;
  brand: string;
  link: string;
}

/** Un ingrédient du format v2 : pesé, tracé jusqu'à sa ligne Ciqual. */
export interface IngredientPalier {
  id: string;
  name: string;
  ciqualCode: string;
  ciqualName: string;
  state: string;
  grams: number;
  household: string;
  aisle: string;
  source: string;
  partner: LienPartenaire | null;
}

export interface ContenuPalier {
  ingredients: IngredientPalier[];
  nutrition: NutritionPalier;
}

export type Paliers = Partial<Record<Palier, ContenuPalier>>;

const NUTRITION_VIDE: NutritionPalier = {
  kcal: 0, protein: 0, carbs: 0, sugars: 0,
  fat: 0, saturates: 0, fibre: 0, salt: 0,
};

/**
 * Les Paliers qu'une recette porte vraiment, dans l'ordre.
 *
 * Décision de Flora du 14 décembre 2026 : on ne décline en quatre versions
 * que si les proportions restent cohérentes. Un dessert, une pâtisserie,
 * n'en ont souvent qu'une — doubler le sucre d'un moelleux ne fait pas un
 * moelleux deux fois plus gros, ça fait un moelleux raté.
 */
export function paliersPresents(paliers: Paliers | null | undefined): Palier[] {
  return PALIERS.filter((p) => Boolean(paliers?.[p]));
}

/**
 * La recette n'a-t-elle qu'une version ?
 *
 * C'est ce que les écrans doivent savoir AVANT de dessiner quoi que ce soit.
 * Sans cette question, une recette à version unique s'affiche avec quatre
 * cartes identiques, le même nombre de calories répété quatre fois, et la
 * pastille « Adaptée à vos besoins » sur l'une d'elles. La cliente lit alors
 * que l'application a ajusté les quantités pour elle. C'est faux, et c'est
 * pire que de ne rien dire.
 */
export function estVersionUnique(paliers: Paliers | null | undefined): boolean {
  return paliersPresents(paliers).length === 1;
}

/**
 * Le contenu d'un Palier, avec repli.
 *
 * LE REPLI N'EST PLUS UN FILET DE SÉCURITÉ, c'est un chemin prévu. Une
 * recette à version unique ne porte qu'un Palier : quelle que soit la
 * cliente, c'est cette version-là qu'elle doit voir, et non un écran vide.
 *
 * Il sert toujours de filet par ailleurs : une donnée abîmée vaut mieux
 * affichée que perdue.
 */
export function contenuDuPalier(paliers: Paliers | null | undefined, palier: Palier): ContenuPalier {
  const voulu = paliers?.[palier];
  if (voulu) return voulu;

  const repli = PALIERS.map((p) => paliers?.[p]).find(Boolean);
  return repli || { ingredients: [], nutrition: NUTRITION_VIDE };
}

/**
 * Les 4 valeurs que les anciens écrans savent lire.
 *
 * Toute l'application lit `nutrition.calories`, `.protein`, `.carbs`, `.fat`.
 * Plutôt que de réécrire chaque écran d'un coup, on traduit le Palier dans
 * cette forme-là : la liste, le calendrier et le suivi continuent de
 * fonctionner sans être touchés, et les écrans qui en ont besoin vont
 * chercher les 8 valeurs complètes là où elles sont.
 */
export function nutritionHeritee(n: NutritionPalier | null | undefined) {
  return {
    calories: Math.round(n?.kcal || 0),
    protein: n?.protein || 0,
    carbs: n?.carbs || 0,
    fat: n?.fat || 0,
  };
}

/**
 * Les ingrédients que les anciens écrans savent lire.
 *
 * La liste de courses additionne les quantités sur le **nom** : il doit donc
 * rester propre, sans l'équivalent ménager collé dedans — « Potimarron », pas
 * « Potimarron (1 belle tranche) ». L'équivalent s'affiche à côté, dans
 * l'écran de la recette.
 *
 * Le rayon du format v2 est déjà l'un des rayons de la v1 : les 11 valeurs
 * sont les mêmes, aucune traduction n'est nécessaire.
 */
export function ingredientsHerites(ingredients: IngredientPalier[] | null | undefined) {
  return (ingredients || []).map((i) => ({
    id: i.id,
    name: i.name,
    quantity: i.grams,
    unit: 'g',
    category: i.aisle,
    household: i.household || undefined,
    /* L'état dans lequel l'ingrédient est pesé — voir `Ingredient.etat`. */
    etat: i.state || undefined,
    partner: i.partner || null,
  }));
}
