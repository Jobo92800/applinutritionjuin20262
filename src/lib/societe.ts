/*
  L'identité du vendeur, et les mentions que la loi impose d'afficher avant
  qu'une cliente paie.

  ───────────────────────────────────────────────────────────────────────────

  CE FICHIER EST VIDE EXPRÈS, ET IL BLOQUE L'OUVERTURE DE L'ABONNEMENT

  Un contrôle du banc d'essai (`tests/acces/run.mjs`) refuse que
  `ABONNEMENT` passe à `true` tant que ces champs ne sont pas remplis. Ce
  n'est pas du zèle : vendre un abonnement sans afficher qui encaisse, sous
  quel numéro, et à quelle adresse réclamer, n'est pas une négligence de
  forme — c'est ce qui rend le contrat attaquable, et ce qui laisse une
  cliente sans personne à qui écrire.

  D'OÙ VIENNENT LES VALEURS DÉJÀ POSÉES, ET CE QU'ELLES VALENT

  Jonathan a indiqué le 17 décembre 2026 que MBDPRO porte la facturation
  et la vente. Les champs ci-dessous ont été relevés dans les registres
  publics (SIRENE, greffe de Nîmes, repris par Pappers et PagesJaunes).
  Ce sont des recopies : elles valent ce que vaut une lecture de registre,
  pas un Kbis. À RELIRE SUR LE KBIS avant la première vente réelle.

  CE QUI RESTE À DÉCIDER, ET QU'AUCUN REGISTRE NE DONNERA :

    - la forme juridique : les sources publiques se contredisent, SAS chez
      l'une, SASU chez l'autre. Le Kbis tranche ;
    - l'adresse électronique et le téléphone où une cliente peut
      réclamer — un choix, pas une donnée : ce sera écrit sur une page que
      lisent des clientes, et quelqu'un devra y répondre ;
    - le nom du directeur de la publication. La présidente de MBDPRO est
      une société (MBHPRO) ; un directeur de la publication est une
      personne physique.

  LE PRIX EST TTC. La TVA s'applique à 20 % sur un service numérique vendu
  à un particulier en France. 4,99 € est ce que la cliente paie, pas ce que
  la société encaisse.
*/

export interface Societe {
  denomination: string;
  formeJuridique: string;
  capital: string;
  siret: string;
  /* La ville du greffe : mention obligatoire, distincte du SIRET. */
  rcs: string;
  tvaIntracom: string;
  adresse: string;
  email: string;
  telephone: string;
  directeurPublication: string;
}

export const SOCIETE: Societe = {
  denomination: 'MBDPRO',
  formeJuridique: '',                       /* SAS ou SASU : le Kbis tranche */
  capital: '1 000 €',
  siret: '933 748 980 00010',
  rcs: 'RCS Nîmes',
  tvaIntracom: 'FR54933748980',
  adresse: '577 rue des Tamaris, 30240 Le Grau-du-Roi',
  email: '',                                /* à choisir */
  telephone: '',                            /* à choisir */
  directeurPublication: '',                 /* une personne physique */
};

/** Les champs encore vides. Liste vide = l'identité est complète. */
export function mentionsManquantes(s: Societe = SOCIETE): Array<keyof Societe> {
  return (Object.keys(s) as Array<keyof Societe>).filter((c) => !s[c].trim());
}

/** Le prix affiché. Doit correspondre au tarif réglé dans Stripe. */
export const PRIX_TTC = '4,99 €';
/** Le taux de TVA appliqué, pour l'écrire noir sur blanc. */
export const TVA = '20 %';
