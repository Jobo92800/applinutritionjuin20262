/*
  Quelle photo va à quelle recette.

  Le rapprochement se fait sur la RÉFÉRENCE lue dans le nom du fichier, et
  sur rien d'autre. Ni l'ordre des fichiers, ni une ressemblance de titre :
  un rapprochement approximatif qui se trompe met la photo d'un poisson sur
  une compote, et personne ne le voit avant une cliente.

  Règle pure, sans import ni accès réseau — comme cibleRepas et palier, pour
  que le banc d'essai l'exécute telle quelle.
*/

/** Une référence de recette telle qu'elle apparaît dans un nom de fichier. */
export const REFERENCE = /REC-\d{3,}/i;

export interface RecetteConnue {
  id: string;
  title: string;
  reference?: string;
  image?: string;
}

export interface Rapprochement {
  /** La référence lue dans le nom du fichier, en capitales. */
  reference: string | null;
  /** La recette qui la porte, s'il y en a une. */
  recette: RecetteConnue | null;
  /** Ce qui bloque, en clair. Vide quand le rapprochement a réussi. */
  probleme: string;
}

/** L'index des recettes par référence. À construire une fois, pas par fichier. */
export function indexerParReference(recettes: RecetteConnue[]): Map<string, RecetteConnue> {
  const index = new Map<string, RecetteConnue>();
  for (const r of recettes) {
    if (r.reference) index.set(r.reference.toUpperCase(), r);
  }
  return index;
}

/**
 * La recette à qui appartient ce fichier.
 *
 * La casse du nom de fichier est ignorée : un appareil photo qui écrit
 * « rec-0003.JPG » doit tomber sur la même recette que « REC-0003.jpg ».
 */
export function rapprocher(
  nomDuFichier: string,
  index: Map<string, RecetteConnue>,
): Rapprochement {
  const trouve = nomDuFichier.match(REFERENCE);
  if (!trouve) {
    return {
      reference: null,
      recette: null,
      probleme: 'Le nom du fichier ne contient pas de référence (REC-0003…)',
    };
  }
  const reference = trouve[0].toUpperCase();
  const recette = index.get(reference) || null;
  return {
    reference,
    recette,
    probleme: recette ? '' : `Aucune recette ne porte la référence ${reference}`,
  };
}
