/*
  La visite guidée : ce qu'on montre, dans quel ordre, et où se pose la bulle.

  POURQUOI CE FICHIER EXISTE À PART
  Deux choses très différentes vivent ici, et les deux ont besoin d'être
  lisibles sans ouvrir de navigateur :

  1. `ETAPES` — le scénario. Le texte qu'une cliente de soixante-dix ans va
     lire, dans l'ordre où elle le lira. C'est de l'éditorial, pas du code :
     il doit pouvoir être relu et corrigé par quelqu'un qui ne programme pas.
  2. `placerBulle` — l'arithmétique du placement. Une bulle qui sort de
     l'écran est une visite perdue, et c'est précisément le genre de défaut
     qui ne se voit que sur un téléphone qu'on n'a pas sous la main. Donc :
     fonction pure, et un banc d'essai qui la mesure (tests/visite).

  Le composant `VisiteGuidee.tsx` ne fait que de l'affichage et de la mesure
  du vrai écran. Toute la décision est ici.
*/

/** Une étape de la visite. */
export interface EtapeVisite {
  /** Identifiant stable, pour les tests et les repères. */
  id: string;
  /**
   * La page à ouvrir avant de montrer l'étape, ou `null` pour rester où on
   * est. Ce sont les mêmes noms que `PAGES` dans App.tsx.
   */
  page: string | null;
  /**
   * La valeur de l'attribut `data-visite` de l'élément à éclairer, ou `null`
   * pour une bulle au centre de l'écran, sans rien désigner.
   */
  cible: string | null;
  /**
   * Faut-il ouvrir le menu latéral ? Sur ordinateur il est toujours là ;
   * sur téléphone il est caché derrière le bouton à trois traits, et une
   * étape qui désigne le menu sans l'ouvrir désigne du vide.
   */
  menu?: boolean;
  /**
   * Étape à sauter si sa cible est absente, au lieu de replier la bulle au
   * centre. Pour tout ce qui dépend d'une fonctionnalité ou d'une donnée :
   * expliquer un bouton qui n'est pas là désoriente plus que se taire.
   */
  facultative?: boolean;
  titre: string;
  texte: string;
}

/*
  Le scénario.

  Règles d'écriture, tenues d'un bout à l'autre :
  — une seule idée par étape ;
  — deux phrases, trois au maximum ;
  — on décrit ce que la cliente voit (« ce bouton »), jamais le nom technique ;
  — on ne lui demande rien pendant la visite : les clics sont neutralisés, et
    le texte est donc au futur (« c'est ici que vous appuierez »), pas à
    l'impératif. Promettre un geste qui ne répond pas est le plus sûr moyen
    de lui faire croire que l'application est cassée.
*/
export const ETAPES: EtapeVisite[] = [
  {
    id: 'bienvenue',
    page: 'dashboard',
    cible: null,
    titre: 'Bienvenue dans votre application',
    texte: "Je vous montre en deux minutes où se trouve chaque chose. Vous avancez à votre rythme, et vous pouvez arrêter quand vous voulez.",
  },
  {
    id: 'accueil',
    page: 'dashboard',
    cible: 'accueil-entete',
    titre: 'Votre accueil',
    texte: "C'est l'écran qui s'ouvre chaque fois que vous arrivez. Il vous donne l'essentiel d'un coup d'œil.",
  },
  {
    id: 'poids',
    page: 'dashboard',
    cible: 'accueil-poids',
    facultative: true,
    titre: 'Votre poids',
    texte: "Votre dernière pesée s'affiche ici. Le bouton « Ajouter » sert à en noter une nouvelle, en deux secondes.",
  },
  {
    id: 'raccourcis',
    page: 'dashboard',
    cible: 'accueil-actions',
    titre: 'Vos quatre raccourcis',
    texte: "Les quatre endroits où vous irez le plus souvent : vos recettes, votre parcours, votre calendrier de repas et votre liste de courses.",
  },
  {
    id: 'recettes',
    page: 'recipes',
    cible: 'recettes-recherche',
    titre: 'Les recettes',
    texte: "La barre du haut retrouve un plat ou un ingrédient par son nom. Juste en dessous, les étiquettes trient par saison, par mode de cuisson ou par envie.",
  },
  {
    id: 'parcours',
    page: 'podcasts',
    cible: 'parcours-commencer',
    facultative: true,
    titre: 'Mon parcours',
    texte: "Une étape à écouter par semaine, dans l'ordre. Ce grand bouton lance celle du moment, et l'application retient où vous vous arrêtez.",
  },
  {
    id: 'calendrier',
    page: 'calendar',
    cible: 'calendrier-composer',
    facultative: true,
    titre: 'Votre semaine de repas',
    texte: "Ce bouton remplit la semaine entière à votre place. Rien de ce que vous aviez déjà choisi ne bouge.",
  },
  {
    id: 'courses',
    page: 'shopping',
    cible: 'courses-generer',
    titre: 'La liste de courses',
    texte: "« Générer depuis les repas » écrit la liste à partir de votre semaine. Vous n'avez plus rien à recopier.",
  },
  {
    id: 'personnes',
    page: 'shopping',
    cible: 'courses-personnes',
    titre: 'Pour combien de personnes',
    texte: "Si vous cuisinez pour toute la maison, ce réglage multiplie les quantités de la liste. Votre assiette, elle, ne change pas.",
  },
  {
    id: 'suivi',
    page: 'progress',
    cible: 'suivi-objectifs',
    facultative: true,
    titre: 'Vos objectifs du jour',
    texte: "Quatre cases à cocher chaque jour. C'est la régularité qui compte, pas la perfection.",
  },
  {
    id: 'menu',
    page: 'dashboard',
    cible: 'menu-navigation',
    menu: true,
    titre: 'Tous vos écrans',
    texte: "Ce menu vous emmène partout. Sur téléphone, il s'ouvre avec le bouton à trois traits, en haut à gauche.",
  },
  {
    id: 'message',
    page: 'dashboard',
    cible: 'bouton-message',
    titre: 'Une question ?',
    texte: "Cette bulle est présente sur tous les écrans. Vous écrivez à votre centre, et la réponse vous arrive ici.",
  },
  {
    id: 'aide',
    page: 'aide',
    cible: 'aide-entete',
    titre: "C'est tout",
    texte: "Tout est réexpliqué en détail sur cette page Aide, et le bouton « Revoir la visite guidée » la relance autant de fois que vous le souhaitez. Retour à l'accueil.",
  },
];

/* ------------------------------------------------------------------ */
/* Le placement de la bulle                                            */
/* ------------------------------------------------------------------ */

/** Un rectangle à l'écran, en pixels, repéré depuis le coin haut-gauche. */
export interface Rectangle {
  haut: number;
  gauche: number;
  largeur: number;
  hauteur: number;
}

export interface Taille {
  largeur: number;
  hauteur: number;
}

/** Où poser la bulle, et où pointe sa flèche. */
export interface PositionBulle {
  haut: number;
  gauche: number;
  /**
   * De quel côté de la cible la bulle est posée. `bas` : la bulle est sous
   * la cible, sa flèche est donc sur son bord supérieur. `centre` : aucune
   * cible, pas de flèche.
   */
  cote: 'haut' | 'bas' | 'centre';
  /**
   * La position de la flèche, en pixels depuis le bord gauche de la bulle.
   * `-1` quand il n'y a pas de flèche.
   */
  fleche: number;
}

/** L'air qu'on laisse entre la cible et la bulle. */
export const MARGE = 18;
/** L'air qu'on laisse entre la bulle et le bord de l'écran. */
export const BORD = 12;
/** De combien la flèche reste écartée des coins arrondis de la bulle. */
export const RAYON = 28;

const borne = (valeur: number, mini: number, maxi: number): number => {
  // Quand la bulle est plus grande que la place, `maxi` passe sous `mini` :
  // mieux vaut alors coller au bord haut-gauche que renvoyer un nombre fou.
  if (maxi < mini) return mini;
  return Math.min(maxi, Math.max(mini, valeur));
};

/**
 * Où poser la bulle pour qu'elle désigne `cible` sans sortir de l'écran.
 *
 * Préférence : sous la cible — c'est là que le regard descend après avoir vu
 * ce qui est éclairé. Si ça ne tient pas, au-dessus. Si rien ne tient (une
 * cible qui occupe tout l'écran), du côté le plus large, bordé de force.
 */
export function placerBulle(
  cible: Rectangle | null,
  fenetre: Taille,
  bulle: Taille,
): PositionBulle {
  if (!cible) {
    return {
      haut: borne((fenetre.hauteur - bulle.hauteur) / 2, BORD, fenetre.hauteur - bulle.hauteur - BORD),
      gauche: borne((fenetre.largeur - bulle.largeur) / 2, BORD, fenetre.largeur - bulle.largeur - BORD),
      cote: 'centre',
      fleche: -1,
    };
  }

  const dessous = cible.haut + cible.hauteur + MARGE;
  const dessus = cible.haut - MARGE - bulle.hauteur;

  const tientDessous = dessous + bulle.hauteur <= fenetre.hauteur - BORD;
  const tientDessus = dessus >= BORD;

  let cote: 'haut' | 'bas';
  if (tientDessous) cote = 'bas';
  else if (tientDessus) cote = 'haut';
  else {
    // Ni l'un ni l'autre : on prend le côté où il reste le plus d'air.
    const airDessous = fenetre.hauteur - (cible.haut + cible.hauteur);
    const airDessus = cible.haut;
    cote = airDessous >= airDessus ? 'bas' : 'haut';
  }

  const haut = borne(
    cote === 'bas' ? dessous : dessus,
    BORD,
    fenetre.hauteur - bulle.hauteur - BORD,
  );

  const centreCible = cible.gauche + cible.largeur / 2;
  const gauche = borne(
    centreCible - bulle.largeur / 2,
    BORD,
    fenetre.largeur - bulle.largeur - BORD,
  );

  const fleche = borne(centreCible - gauche, RAYON, bulle.largeur - RAYON);

  return { haut, gauche, cote, fleche };
}

/* ------------------------------------------------------------------ */
/* L'avance dans le scénario                                           */
/* ------------------------------------------------------------------ */

/**
 * L'index de l'étape voisine dans ce sens, ou `null` s'il n'y en a plus.
 *
 * Avancer au-delà de la dernière étape termine la visite ; reculer avant la
 * première ne fait rien.
 */
export function prochainIndex(depuis: number, sens: 1 | -1): number | null {
  const i = depuis + sens;
  if (i < 0 || i >= ETAPES.length) return null;
  return i;
}

/**
 * Faut-il passer cette étape, maintenant qu'on sait si sa cible est là ?
 *
 * La question ne peut pas se poser avant d'avoir ouvert la page de l'étape :
 * le bouton « Composer ma semaine » n'existe que sur le calendrier, et le
 * demander depuis l'accueil répondrait « absent » à tort. C'est donc le
 * composant qui mesure d'abord, puis appelle ceci.
 *
 * Une étape obligatoire se montre même sans sa cible — sa bulle se replie
 * alors au centre de l'écran. Une étape facultative, elle, se saute : mieux
 * vaut se taire que désigner du vide.
 */
export function sauterCetteEtape(etape: EtapeVisite, cibleTrouvee: boolean): boolean {
  return Boolean(etape.facultative && etape.cible && !cibleTrouvee);
}
