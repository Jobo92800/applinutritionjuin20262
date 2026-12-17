/*
  Le rôle « thérapeute ».

  ───────────────────────────────────────────────────────────────────────────

  POURQUOI IL EXISTE

  Au premier balayage des accès, le 17 décembre 2026, 49 comptes sur 206
  n'avaient aucune fiche dans la V2. Jonathan les a reconnus : des comptes
  d'essai, et surtout LES COMPTES DES THÉRAPEUTES — elles utilisent
  l'application pour la connaître et pouvoir en parler aux clientes.

  Elles n'ont pas de cure, par définition, et n'en auront jamais. Le jour où
  le verrou s'ouvrira, elles seraient toutes mises dehors : exactement les
  personnes qui doivent connaître l'application.

  POURQUOI UN RÔLE, ET PAS LE RÔLE `admin`

  Leur donner `admin` réglerait le problème d'accès en leur ouvrant au
  passage toute l'administration : recettes, podcasts, messages des
  clientes, et le recalcul des accès lui-même. C'est beaucoup de pouvoir
  pour une question d'accès.

  `therapeute` ne donne RIEN de plus qu'une cliente, sauf de n'être jamais
  verrouillée. Tous les écrans d'administration continuent de demander
  `role = 'admin'` et restent fermés.

  POURQUOI PAS UNE DATE D'ACCÈS TRÈS LOINTAINE

  Parce que ce serait un mensonge qui se découvrirait un jour : une date
  d'accès dit « jusqu'à telle date, parce qu'elle a payé ou qu'elle est en
  cure ». Une thérapeute n'est ni l'une ni l'autre — c'est un statut de
  personne, pas un droit qui court. Et le jour où quelqu'un ferait le ménage
  des dates aberrantes, il les fermerait toutes d'un coup.

  SANS DANGER POUR LE VERROU DU PROFIL (script du 8 décembre 2026) : la
  colonne `role` reste interdite à la clé publique. Une cliente ne peut pas
  plus se déclarer thérapeute qu'elle ne pouvait se déclarer admin. Le
  tableau de contrôle en fin de script le revérifie.
*/

/* ----------------------------------------------------------------------- */
/* 1. La contrainte n'autorisait que 'user' et 'admin'                      */
/* ----------------------------------------------------------------------- */

do $$
declare
  nom text;
begin
  /*
    On retrouve la contrainte par ce qu'elle FAIT, pas par son nom : celui-ci
    est engendré par PostgreSQL et peut différer d'une base à l'autre.
  */
  select conname into nom
  from pg_constraint
  where conrelid = 'public.profiles'::regclass
    and contype = 'c'
    and pg_get_constraintdef(oid) ilike '%role%'
  limit 1;

  if nom is not null then
    execute format('alter table public.profiles drop constraint %I', nom);
  end if;
end $$;

alter table public.profiles
  add constraint profiles_role_check
  check (role in ('user', 'admin', 'therapeute'));

comment on column public.profiles.role is
  'user : une cliente. admin : l''administration. therapeute : une thérapeute '
  'des centres — jamais verrouillée, aucun pouvoir d''administration. '
  'Colonne interdite à la clé publique (voir 20261208000000_verrou_du_profil).';

/* ----------------------------------------------------------------------- */
/* 2. Tableau de contrôle                                                   */
/* ----------------------------------------------------------------------- */

select
  (select count(*) = 1
     from pg_constraint
    where conrelid = 'public.profiles'::regclass
      and conname = 'profiles_role_check'
      and pg_get_constraintdef(oid) ilike '%therapeute%')
    as "le role therapeute est autorise (attendu true)",

  /* La protection du 8 décembre doit tenir : une cliente ne se promeut pas. */
  has_column_privilege('authenticated', 'profiles', 'role', 'UPDATE')
    as "role modifiable par une cliente (attendu false)",

  (select count(*) from profiles where role = 'admin') as "comptes admin",
  (select count(*) from profiles where role = 'therapeute') as "comptes therapeute";
