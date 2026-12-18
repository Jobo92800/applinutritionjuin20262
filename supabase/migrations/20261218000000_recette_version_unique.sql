-- ---------------------------------------------------------------------------
-- Une recette peut n'avoir qu'une version
--
-- Décision de Flora du 14 décembre 2026 (§6.5) : on ne décline en quatre
-- Paliers que si les proportions restent cohérentes. Un dessert, une
-- pâtisserie, n'en ont souvent qu'une — doubler le sucre d'un moelleux ne
-- fait pas un moelleux deux fois plus gros, ça fait un moelleux raté.
--
-- Jusqu'ici la base refusait toute recette v2 n'ayant pas ses quatre
-- Paliers. Aucune recette à version unique ne pouvait donc entrer.
--
-- QUATRE, OU UN SEUL — PAS DEUX, PAS TROIS. Ce n'est pas une tolérance, c'est
-- la règle. Deux ou trois Paliers ne sont pas un choix mais un oubli : une
-- cliente de P4 recevrait les quantités d'un autre Palier sans que rien ne le
-- lui dise, parce que le repli de l'application fonctionne — et c'est bien le
-- problème, il masque l'oubli au lieu de le signaler.
-- ---------------------------------------------------------------------------

alter table recipes drop constraint if exists recipes_v2_a_ses_paliers;
alter table recipes add constraint recipes_v2_a_ses_paliers
  check (
    format <> 'v2'
    or (
      case when tiers ? 'P1' then 1 else 0 end
      + case when tiers ? 'P2' then 1 else 0 end
      + case when tiers ? 'P3' then 1 else 0 end
      + case when tiers ? 'P4' then 1 else 0 end
    ) in (1, 4)
  );

-- ---------------------------------------------------------------------------
-- Contrôle : à coller dans l'éditeur SQL après la migration
-- ---------------------------------------------------------------------------
/*
select
  (select count(*) from recipes where format = 'v2')                as recettes_v2,
  (select count(*) from recipes
     where format = 'v2'
       and (case when tiers ? 'P1' then 1 else 0 end
          + case when tiers ? 'P2' then 1 else 0 end
          + case when tiers ? 'P3' then 1 else 0 end
          + case when tiers ? 'P4' then 1 else 0 end) = 1)          as a_version_unique,
  (select count(*) from recipes
     where format = 'v2'
       and (case when tiers ? 'P1' then 1 else 0 end
          + case when tiers ? 'P2' then 1 else 0 end
          + case when tiers ? 'P3' then 1 else 0 end
          + case when tiers ? 'P4' then 1 else 0 end) = 4)          as declinee_en_quatre;
*/
