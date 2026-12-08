/*
  Deux droits d'accès séparés, au lieu d'une étiquette sans date.

  LE DÉFAUT DE `subscription_tier`

  C'est un mot : '3_month', '6_month', 'user'. Il dit quelle cure elle a
  prise ; il ne dit pas JUSQU'À QUAND. Rien, dans la base, ne s'éteint tout
  seul.

  Tant que tout est compris dans le prix d'une cure, ce n'est pas grave :
  personne ne perd rien si l'accès traîne. Avec un abonnement payant, c'est
  fatal dans les deux sens — elle arrête de payer et rien ne se referme ;
  elle paie et il faut qu'une main humaine aille écrire son niveau.

  Un accès payant se stocke donc en DATE DE FIN, et la question que le code
  pose n'est plus « quel est son niveau ? » mais « jusqu'à quand ? ».

  POURQUOI DEUX COLONNES ET NON UNE

  Deux choses vont vouloir décider de son accès, et elles ne se parlent pas :

    - la CURE, montée par le centre dans la V2, qui comprend l'abonnement
      dans son prix pendant 1, 3 ou 6 mois ;
    - l'ABONNEMENT, qu'elle prend ensuite pour continuer à 4,99 €.

  Si les deux écrivent dans la même case, elles s'écrasent, et les deux bugs
  qui en découlent ne se voient qu'en production, chez une cliente, un jour
  précis :

    - elle s'abonne au cinquième mois d'une cure de six ; à la fin de la cure
      le code « remet à zéro » et coupe un abonnement qu'elle paie ;
    - elle finit sa cure, s'abonne, puis le centre lui ouvre une cure
      supplémentaire ; le code écrase la date de l'abonnement et elle paie
      dans le vide.

  Avec deux colonnes et la règle « le plus généreux des deux », ces deux bugs
  ne sont plus écrivables. Aucune des deux sources ne connaît l'autre, aucune
  ne peut abîmer l'autre.

  La règle elle-même n'est pas ici : elle est dans `src/lib/acces.ts`, en
  fonction pure, vérifiée par `npm run test:acces` sans base ni réseau. Les
  deux bugs ci-dessus y sont deux contrôles, qui portent leur nom.

  AUCUN NOM DE PRESTATAIRE ICI

  Ces deux colonnes ne connaissent ni Stripe ni aucun autre : elles portent
  une date. Ce qui fabrique la date vient après, et peut changer sans toucher
  à la règle d'accès.

  ÉCRITURE

  Réservée à la clé de service, automatiquement : le verrou du script 10
  nomme ce que la cliente peut écrire, et ces deux colonnes n'y sont pas. Il
  n'y a rien à ajouter — c'était l'intérêt de procéder par liste blanche.

  CE QUE CE SCRIPT NE FAIT PAS

  Il ne remplit rien. Les deux colonnes naissent vides, donc aucune cliente
  ne gagne ni ne perd quoi que ce soit le jour où il passe : tant que le code
  de l'abonnement n'est pas déployé, l'accès continue de se décider comme
  avant, par `subscription_tier`. On peut donc le passer sans risque, et
  longtemps avant la bascule.

  À PASSER APRÈS le script 10.
*/
begin;

alter table profiles
  add column if not exists acces_cure_jusqu_au timestamptz,
  add column if not exists acces_abonnement_jusqu_au timestamptz;

comment on column profiles.acces_cure_jusqu_au is
  'Fin de l''accès compris dans le prix de la cure, dérivé de la cure signée en centre (V2). NULL = aucune cure en cours. Écriture : clé de service.';

comment on column profiles.acces_abonnement_jusqu_au is
  'Fin de la période payée de l''abonnement. NULL = aucun abonnement. Écriture : le webhook du prestataire de paiement, et lui seul. La date est celle que le prestataire annonce, sans retouche : le délai de grâce accordé aux relances de carte est une règle de lecture (src/lib/acces.ts), pas une rallonge écrite en base.';

/*
  Les deux dates se liront ensemble, pour toutes les clientes à la fois, par
  le traitement quotidien qui proposera l'abonnement en fin de cure. Un index
  sur « la plus lointaine des deux » demanderait une fonction immuable : deux
  index partiels suffisent, et chacun ignore les lignes sans droit.
*/
create index if not exists profiles_acces_cure_idx
  on profiles (acces_cure_jusqu_au)
  where acces_cure_jusqu_au is not null;

create index if not exists profiles_acces_abonnement_idx
  on profiles (acces_abonnement_jusqu_au)
  where acces_abonnement_jusqu_au is not null;

/*
  Contrôle : les deux colonnes existent, les deux index aussi, elles sont
  vides chez tout le monde, et elles sont bien fermées à la cliente.
*/
select
  (select count(*) from information_schema.columns
    where table_name = 'profiles'
      and column_name in ('acces_cure_jusqu_au', 'acces_abonnement_jusqu_au'))
    as "colonnes (attendu 2)",
  (select count(*) from pg_indexes
    where tablename = 'profiles'
      and indexname in ('profiles_acces_cure_idx', 'profiles_acces_abonnement_idx'))
    as "index (attendu 2)",
  (select count(*) from profiles
    where acces_cure_jusqu_au is not null
       or acces_abonnement_jusqu_au is not null)
    as "deja remplies (attendu 0)",
  has_column_privilege('authenticated', 'profiles', 'acces_abonnement_jusqu_au', 'UPDATE')
    as "abonnement modifiable par la cliente (attendu false)";

commit;
