/*
  Contrôle : est-ce que l'application relève bien la fin de cure ?

  À passer dans l'éditeur SQL de Supabase (base de l'application nutrition,
  `epokhtkwibgabwvobusl`), APRÈS s'être connecté une fois à
  https://applinutritonjuin2026.netlify.app

  Ne modifie rien. Trois lectures, c'est tout.
*/

-- 1. Les relèves. Une ligne par fois où une date de fin de cure a changé.
--    « vide -> 2027-03-14… » veut dire : la date vient d'être posée.
select created_at, user_id, detail
from parcours_acces_log
where action = 'acces-cure'
order by created_at desc
limit 20;

-- 2. Les profils qui ont désormais une date de fin de cure.
select email,
       acces_cure_jusqu_au,
       acces_abonnement_jusqu_au,
       subscription_tier as etiquette_posee_a_la_main
from profiles
where acces_cure_jusqu_au is not null
order by acces_cure_jusqu_au desc
limit 20;

-- 3. Combien de profils en tout, et combien ont une date.
select count(*) as profils,
       count(acces_cure_jusqu_au) as avec_une_fin_de_cure,
       count(acces_abonnement_jusqu_au) as avec_un_abonnement
from profiles;
