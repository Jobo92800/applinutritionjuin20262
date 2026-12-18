/*
  POSER UN PALIER AUX CLIENTES DONT LE PROFIL EST VIDE
  À lancer dans l'éditeur SQL de Supabase — projet MB Nutrition.
  Décidé par Jonathan le 18 décembre 2026.

  CE QU'ON A MESURÉ CE JOUR-LÀ, sur 207 comptes clientes :

      palier fixé par une thérapeute ....   0
      profil entièrement vide .......... 171
      profil au moins entamé ...........  36

  Et ce que l'application donne à un profil vide, vérifié en lançant le
  calcul : les replis (femme, 31-70, activité modérée, métabolisme normal)
  donnent 1 650 kcal. Or 1 650 est à égale distance de P1 (1 500) et de
  P2 (1 800), et la règle « à égalité, le plus léger » tranche pour P1.

  DONC 171 CLIENTES VOIENT AUJOURD'HUI LES QUANTITÉS DU PALIER LE PLUS
  BAS, alors que le calcul lui-même dit 1 650. Ce n'est pas un choix,
  c'est le hasard d'une égalité.

  CE QUE FAIT CE SCRIPT : poser P2 (1 800 kcal) sur ces profils-là, et
  sur eux seuls.

  CE QU'IL NE TOUCHE PAS :
    — les 36 clientes qui ont renseigné quelque chose. Leur Palier est
      calculé sur LEURS données ; une moyenne serait un recul ;
    — toute cliente dont le Palier a déjà été fixé (aucune aujourd'hui,
      mais le script doit rester sûr s'il est relancé) ;
    — les thérapeutes et les admins.

  CE QU'IL FAUT SAVOIR EN LE LANÇANT : la colonne `palier` est la case
  réservée à la décision d'une thérapeute. En l'écrivant ici, on y met
  une valeur que personne n'a choisie pour ces femmes en particulier.
  Le jour où une thérapeute ouvre une de ces fiches, elle verra « P2 »
  sans savoir d'où il vient. C'est pour ça que la date est écrite dans
  le commentaire de colonne ci-dessous.
*/

-- 1. Voir ce qui va changer, AVANT de changer quoi que ce soit.
select count(*) as fiches_qui_vont_passer_en_P2
from profiles
where role = 'user'
  and palier is null
  and gender is null
  and age is null
  and activity_level is null;
-- attendu : 171

-- 2. Poser le Palier.
update profiles
   set palier = 'P2'
 where role = 'user'
   and palier is null
   and gender is null
   and age is null
   and activity_level is null;

comment on column public.profiles.palier is
  'Le Palier fixé au centre. Il prime sur le calcul du profil. '
  'Le 18 décembre 2026, P2 a été posé sur 171 fiches dont le profil '
  'était entièrement vide : elles tombaient sinon en P1 par une '
  'égalité de calcul, pas par une décision. Ces P2-là ne viennent '
  'd''aucune thérapeute.';

-- 3. Contrôle.
select
  count(*) filter (where palier = 'P2')    as en_P2,
  count(*) filter (where palier is null)   as sans_palier,
  count(*)                                 as clientes
from profiles
where role = 'user';
-- attendu : en_P2 = 171, sans_palier = 36
