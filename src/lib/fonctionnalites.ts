/*
  Ce qui est ouvert aux clientes, et ce qui attend son heure.

  Une fonctionnalité qu'on décide de ne pas montrer ne se supprime pas : on
  la met en sommeil. Le code reste là, entretenu, compilé et vérifié ; seul
  l'accès disparaît. Le jour où elle revient, c'est un `true` à écrire ici,
  et rien d'autre.

  Chaque interrupteur doit couvrir **tous** les chemins d'accès — le menu,
  l'adresse `?page=…`, la page d'aide. Une porte dérobée oubliée, et la
  cliente tombe sur un écran dont on lui a dit qu'il n'existait pas.
*/

/**
 * L'analyse calorique d'une photo d'assiette.
 *
 * Mise en sommeil le 23 octobre 2026, à la demande de Jonathan : la
 * fonctionnalité existe et fonctionne, mais elle n'est pas prête à être
 * mise entre les mains des clientes. Pour la rouvrir : passer à `true`,
 * et remettre sa section dans `docs/guide-cliente/guide.html`.
 */
export const ANALYSE_PHOTO = false;

/**
 * La fenêtre de félicitations quand un badge se débloque.
 *
 * Fermée le 23 octobre 2026, à la demande de Jonathan : elle s'ouvrait
 * par-dessus l'écran en cours et il fallait la congédier pour continuer.
 *
 * **Les badges, eux, continuent de se gagner** : ils sont enregistrés
 * comme avant et s'affichent dans « Mes badges », sur la page Suivi. Seule
 * l'interruption disparaît — on félicite là où elle regarde, pas en lui
 * coupant la route.
 */
export const CELEBRATION_BADGES = false;

/**
 * Le bouton « Composer ma semaine », sur le calendrier des repas.
 *
 * Fermé le 23 octobre 2026 : avec quarante-trois recettes, et très peu
 * d'entrées et de desserts, la composition « laissait des cases vides et
 * répétait les mêmes plats ».
 *
 * ROUVERT le 7 décembre 2026, après mesure sur le catalogue réel. Les deux
 * griefs n'étaient pas de même nature :
 *
 *  - Les cases vides : plus aucune. Les quarante-neuf cases d'une semaine
 *    se remplissent, et c'était déjà vrai avec les quarante-deux recettes
 *    d'octobre — le filet qui refusait de poser un dessert en plat
 *    principal s'en charge.
 *  - Les répétitions : réelles, et le catalogue n'en était pas la cause
 *    principale. Une soupe revenait ONZE fois dans la semaine d'une
 *    cliente pendant que trois autres entrées sortaient une seule fois,
 *    parce qu'une fois les recettes neuves épuisées, le choix reprenait
 *    toujours la plus proche de la cible. En reprenant la MOINS servie, le
 *    pire cas tombe à quatre — le minimum arithmétique quand quatre
 *    entrées doivent couvrir quatorze cases.
 *
 * Mesuré au 7 décembre, catalogue publié (43 recettes) : 49/49 cases, 33
 * recettes distinctes, 4 répétitions au pire. Avec les 21 recettes qui
 * attendent la validation de Flora : 2 au pire.
 */
export const COMPOSER_LA_SEMAINE = true;

/**
 * L'abonnement à 4,99 €/mois, et le bouton qui y mène.
 *
 * Fermé au 17 décembre 2026, le temps des essais. Tant qu'il est à `false`,
 * la carte « Mon abonnement » n'apparaît que pour les comptes `admin` :
 * l'équipe peut dérouler tout le parcours de paiement en production, avec
 * les cartes d'essai de Stripe, sans qu'aucune cliente ne voie un bouton
 * qu'on n'est pas prêt à assumer.
 *
 * À passer à `true` le jour de l'ouverture — un centre d'abord. C'est aussi
 * l'interrupteur qu'on coupe en trente secondes si quelque chose se passe
 * mal, sans redéployer dans l'urgence.
 *
 * ATTENTION, à vérifier avant de le passer à `true` : que les variables
 * Stripe de Netlify portent bien des clés RÉELLES (`sk_live_…`) et non les
 * clés d'essai. Une cliente devant une page de paiement en mode essai ne
 * peut rien payer avec sa vraie carte, et n'y comprendrait rien.
 */
export const ABONNEMENT = false;
