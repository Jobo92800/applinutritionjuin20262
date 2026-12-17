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

  CE QU'IL FAUT DEMANDER AU COMPTABLE, ET RIEN D'AUTRE :

    - la dénomination exacte de la société qui encaisse (décision du
      8 décembre 2026 : UNE seule société, pas une par centre) ;
    - sa forme juridique et son capital ;
    - son SIREN ou SIRET, et son numéro de TVA intracommunautaire ;
    - l'adresse de son siège ;
    - l'adresse électronique et le téléphone où une cliente peut écrire ;
    - le nom du directeur de la publication.

  LE PRIX EST TTC. La TVA s'applique à 20 % sur un service numérique vendu
  à un particulier en France. 4,99 € est ce que la cliente paie, pas ce que
  la société encaisse.
*/

export interface Societe {
  denomination: string;
  formeJuridique: string;
  capital: string;
  siret: string;
  tvaIntracom: string;
  adresse: string;
  email: string;
  telephone: string;
  directeurPublication: string;
}

export const SOCIETE: Societe = {
  denomination: '',
  formeJuridique: '',
  capital: '',
  siret: '',
  tvaIntracom: '',
  adresse: '',
  email: '',
  telephone: '',
  directeurPublication: '',
};

/** Les champs encore vides. Liste vide = l'identité est complète. */
export function mentionsManquantes(s: Societe = SOCIETE): Array<keyof Societe> {
  return (Object.keys(s) as Array<keyof Societe>).filter((c) => !s[c].trim());
}

/** Le prix affiché. Doit correspondre au tarif réglé dans Stripe. */
export const PRIX_TTC = '4,99 €';
/** Le taux de TVA appliqué, pour l'écrire noir sur blanc. */
export const TVA = '20 %';
