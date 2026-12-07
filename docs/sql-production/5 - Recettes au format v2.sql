/*
  Les recettes passent au format v2 : 4 Paliers, nutrition complète, Ciqual.

  Ce script n'enlève rien. Il ajoute des colonnes à côté de celles qui
  existent, pour que les deux formats cohabitent : les recettes de la v1
  continuent de s'afficher exactement comme avant pendant que les premières
  recettes v2 arrivent. C'est la seule façon de basculer sans vider le
  catalogue des clientes entre-temps.

  Ce qu'il fait, dans l'ordre :
   1. les colonnes du format v2 sur `recipes` ;
   2. les garde-fous (format, statut, accès, Palier) ;
   3. le statut devient la condition pour qu'une cliente voie une recette —
      c'est ce qui permet enfin d'écrire une recette sans la publier ;
   4. le Palier sur `profiles`, que le centre fixe ; vide, l'application le
      déduit des besoins journaliers de la cliente.

  Rejouable. En transaction : une erreur n'écrit rien.
*/

begin;

-- ---------------------------------------------------------------------------
-- 1. Les colonnes du format v2
-- ---------------------------------------------------------------------------

/*
  La référence de la recette dans le template (« REC-0001 »).

  L'identifiant de la table est un uuid que la base fabrique : il ne dit rien
  et change à chaque réimport. La référence, elle, est écrite dans le document
  de Flora et ne bouge plus. C'est elle qui permet de rejouer un import sans
  créer de doublon, et de remplacer une recette corrigée par sa nouvelle
  version. Vide pour les recettes de la v1, qui n'en ont jamais eu.
*/
alter table recipes add column if not exists reference text;
create unique index if not exists recipes_reference_unique
  on recipes (reference) where reference is not null;

-- Dit comment lire la recette. Les 42 recettes en place restent en 'v1' :
-- elles gardent `nutrition`, `ingredients` et `variants`.
alter table recipes add column if not exists format text not null default 'v1';

-- Permet enfin d'écrire une recette sans la montrer. Les recettes déjà en
-- ligne sont publiées, sinon elles disparaîtraient de l'écran des clientes.
alter table recipes add column if not exists status text not null default 'publiée';
alter table recipes add column if not exists access text not null default 'essentiel';

-- Le temps total devient prep_time + cook_time (la v1 ne portait que la prépa).
alter table recipes add column if not exists cook_time integer;

-- Le repas sur lequel la recette est calibrée : fixe la cible de ses Paliers.
alter table recipes add column if not exists calibration_meal text;

-- Le cœur du format : { "P1": { ingredients, nutrition }, ... "P4": {...} }.
-- Chaque ingrédient porte son code Ciqual, son état pesé et ses grammes ;
-- chaque nutrition porte les 8 valeurs, pas 4.
alter table recipes add column if not exists tiers jsonb;

-- exclusions, temps, budget, batch, à emporter, saisons, cuissons, thèmes.
alter table recipes add column if not exists filters jsonb;

-- Terrains et profils : invisibles pour la cliente, servent au tri.
alter table recipes add column if not exists bioportrait jsonb;

alter table recipes add column if not exists nutrition_point text;
alter table recipes add column if not exists micronutrient_highlights jsonb;
alter table recipes add column if not exists pro_note text;

-- Les marques citées. Porte la mention « Collaboration commerciale », qui est
-- obligatoire dès qu'une recette cite un partenaire.
alter table recipes add column if not exists partner_products jsonb;

-- Écarts à la cible, contrôle P×4+G×4+L×9+F×2, valeurs manquantes dans Ciqual.
alter table recipes add column if not exists controle jsonb;

-- ---------------------------------------------------------------------------
-- 2. Les garde-fous
-- ---------------------------------------------------------------------------

alter table recipes drop constraint if exists recipes_format_valide;
alter table recipes add constraint recipes_format_valide
  check (format in ('v1', 'v2'));

alter table recipes drop constraint if exists recipes_statut_valide;
alter table recipes add constraint recipes_statut_valide
  check (status in ('brouillon', 'calculée', 'validée Flora', 'publiée'));

alter table recipes drop constraint if exists recipes_acces_valide;
alter table recipes add constraint recipes_acces_valide
  check (access in ('essentiel', 'premium'));

-- Une recette v2 sans ses 4 Paliers ne s'afficherait pas : on l'interdit.
alter table recipes drop constraint if exists recipes_v2_a_ses_paliers;
alter table recipes add constraint recipes_v2_a_ses_paliers
  check (
    format <> 'v2'
    or (tiers ? 'P1' and tiers ? 'P2' and tiers ? 'P3' and tiers ? 'P4')
  );

-- ---------------------------------------------------------------------------
-- 3. Une recette non publiée ne sort plus de la base
-- ---------------------------------------------------------------------------
/*
  Jusqu'ici « Anyone can read recipes » laissait passer toutes les lignes :
  une recette en cours d'écriture était visible par les clientes dès son
  enregistrement. Le filtre se fait maintenant côté base, pas seulement dans
  l'écran — une erreur d'affichage ne peut plus exposer un brouillon.

  Les administrateurs continuent de tout voir : la politique « Admins can
  manage recipes » (FOR ALL) couvre déjà leur lecture, et deux politiques se
  cumulent.
*/
drop policy if exists "Anyone can read recipes" on recipes;
drop policy if exists "Anyone can read published recipes" on recipes;

create policy "Anyone can read published recipes"
  on recipes
  for select
  to authenticated
  using (status = 'publiée');

-- ---------------------------------------------------------------------------
-- 4. Le Palier de la cliente
-- ---------------------------------------------------------------------------
/*
  Fixé en centre. Laissé vide, l'application le déduit des besoins journaliers
  déjà calculés pour elle (1 500 / 1 800 / 2 300 / 3 000 kcal, le plus proche
  l'emporte) : personne ne se retrouve sans Palier le jour de la bascule.
*/
alter table profiles add column if not exists palier text;

alter table profiles drop constraint if exists profiles_palier_valide;
alter table profiles add constraint profiles_palier_valide
  check (palier is null or palier in ('P1', 'P2', 'P3', 'P4'));

-- ---------------------------------------------------------------------------
-- Avant / après : la colonne « après » doit afficher 0 partout
-- ---------------------------------------------------------------------------

select 'recettes sans statut publié alors qu''elles sont en v1' as controle,
       count(*) as apres
  from recipes where format = 'v1' and status <> 'publiée'
union all
select 'recettes v2 sans leurs 4 Paliers',
       count(*) from recipes where format = 'v2'
         and not (tiers ? 'P1' and tiers ? 'P2' and tiers ? 'P3' and tiers ? 'P4')
union all
select 'recettes au format inconnu',
       count(*) from recipes where format not in ('v1', 'v2')
union all
select 'profils au Palier invalide',
       count(*) from profiles where palier is not null and palier not in ('P1','P2','P3','P4')
union all
select 'colonnes v2 manquantes sur recipes',
       14 - count(*) from information_schema.columns
        where table_name = 'recipes'
          and column_name in ('format','status','access','cook_time','calibration_meal',
                              'tiers','filters','bioportrait','nutrition_point',
                              'micronutrient_highlights','pro_note','partner_products','controle',
                              'reference')
union all
select 'références en double',
       coalesce(sum(n - 1), 0)::bigint
  from (select count(*) as n from recipes where reference is not null group by reference) d
 where n > 1;

commit;
