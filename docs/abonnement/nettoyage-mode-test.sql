/*
  Effacer ce que le MODE TEST de Stripe a laissé dans la base.
  À passer UNE SEULE FOIS, juste avant le premier vrai paiement.

  ───────────────────────────────────────────────────────────────────────────

  POURQUOI C'EST NÉCESSAIRE, ET PAS SEULEMENT PROPRE

  1. LES IDENTIFIANTS CLIENT NE TRAVERSENT PAS. Un `cus_…` créé en mode test
     n'existe pas en mode réel : ce sont deux mondes séparés chez Stripe.
     `abonnement-creer` réutilise `stripe_client_id` quand il en trouve un —
     avec une clé réelle, Stripe répondrait « No such customer » et la
     cliente verrait un paiement impossible, sans comprendre pourquoi.

     Les effacer ne perd rien : la fonction en recrée un au premier paiement,
     et le rattache au profil.

  2. LA DATE D'ACCÈS DU COMPTE DE TEST EST UN MENSONGE UTILE DEVENU GÊNANT.
     Les paiements d'essai du 17 décembre ont ouvert un accès jusqu'en
     janvier 2027. Tant qu'il court, `abonnement-creer` répond
     « déjà abonnée » (409) et refuse d'ouvrir une page de paiement : on ne
     peut donc pas faire le vrai test de 4,99 €.

  CE QUE CE SCRIPT NE TOUCHE PAS : `acces_cure_jusqu_au`. Les dates de cure
  viennent de la V2, pas de Stripe, et 154 d'entre elles viennent d'être
  recalculées. Y toucher ici fermerait la porte à de vraies clientes.
*/

/* ------------------------------------------------------------------ */
/* 1. Avant : ce que le script va changer                             */
/* ------------------------------------------------------------------ */

select
  count(*) filter (where stripe_client_id is not null)
    as "clients stripe de test a effacer",
  count(*) filter (where acces_abonnement_jusqu_au is not null)
    as "dates d abonnement de test a effacer",
  count(*) filter (where acces_cure_jusqu_au is not null)
    as "dates de cure (NE BOUGENT PAS)"
from public.profiles;

/* ------------------------------------------------------------------ */
/* 2. Le nettoyage                                                    */
/* ------------------------------------------------------------------ */

update public.profiles
   set stripe_client_id = null
 where stripe_client_id is not null;

/*
  Aucun abonnement réel n'existe encore : toutes ces dates viennent des
  essais. Le jour où de vraies abonnées existeront, ce script ne devra
  PLUS JAMAIS être passé — il leur retirerait leur accès.
*/
update public.profiles
   set acces_abonnement_jusqu_au = null
 where acces_abonnement_jusqu_au is not null;

/*
  Le journal des événements Stripe de test. Les identifiants `evt_…` du
  mode réel sont différents, donc les garder ne gênerait pas — mais une
  table d'événements qui mélange deux mondes se relit mal le jour où on
  cherche pourquoi un paiement n'est pas passé.
*/
delete from public.stripe_evenements;

/* ------------------------------------------------------------------ */
/* 3. Après : le contrôle                                             */
/* ------------------------------------------------------------------ */

select
  count(*) filter (where stripe_client_id is not null)
    as "clients stripe restants (attendu 0)",
  count(*) filter (where acces_abonnement_jusqu_au is not null)
    as "dates d abonnement restantes (attendu 0)",
  count(*) filter (where acces_cure_jusqu_au is not null)
    as "dates de cure (doit etre inchange)"
from public.profiles;
