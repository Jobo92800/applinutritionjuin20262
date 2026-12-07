/*
  La liste de courses pour plusieurs personnes.

  Une cliente qui cuisine pour elle et son conjoint recopiait la liste à la
  main en doublant tout, ou achetait trop peu. Elle choisit maintenant le
  nombre de personnes, et la liste multiplie les quantités.

  POURQUOI UNE COLONNE ET PAS LE NAVIGATEUR
  Le nombre de personnes à table est un fait sur son foyer, pas une
  préférence d'affichage : il doit la suivre du téléphone à l'ordinateur.
  Les plis de rayons, eux, restent dans le navigateur — ils ne valent que
  pour l'appareil qu'on a en main pendant les courses.

  Ce que ce script ne fait pas : il ne touche à aucune liste déjà générée.
  Les quantités d'une liste existante restent ce qu'elles étaient ; c'est la
  prochaine génération qui tiendra compte du réglage.

  À PASSER AVANT de déployer le code qui écrit ce réglage. Sans la colonne,
  la lecture se contente d'un `undefined` (le profil se lit en `select *`),
  mais l'enregistrement échouerait.
*/
begin;

/*
  Un smallint, pas un entier : quatre personnes au maximum, et la contrainte
  le dit. Défaut 1, parce que c'est le cas de la très grande majorité des
  clientes et que personne ne doit avoir à régler quoi que ce soit pour que
  la liste reste juste.
*/
alter table profiles add column if not exists foyer_personnes smallint not null default 1;

alter table profiles drop constraint if exists profiles_foyer_personnes_valide;
alter table profiles add constraint profiles_foyer_personnes_valide
  check (foyer_personnes between 1 and 4);

comment on column profiles.foyer_personnes is
  'Nombre de personnes pour lesquelles la liste de courses est calculée (1 à 4). Les portions restent celles du Palier de la cliente.';

-- Contrôle : la colonne existe, tout le monde est à 1, et rien n''est hors bornes.
select
  (select count(*) from information_schema.columns
    where table_name = 'profiles' and column_name = 'foyer_personnes') as "colonne (attendu 1)",
  (select count(*) from profiles where foyer_personnes is null
      or foyer_personnes < 1 or foyer_personnes > 4)                   as "hors bornes (attendu 0)",
  (select count(*) from profiles where foyer_personnes <> 1)           as "déjà réglé (attendu 0)";

commit;
