/*
  Saison, mode de cuisson et objectif des 42 recettes v1.

  Généré par docs/recettes/completer-v1.py — ne pas modifier à la main,
  relancer le script.

  Ce que ce script sait et ce qu'il ignore est expliqué en tête du .py. En
  deux mots : la cuisson est lue dans les étapes, la saison est
  l'intersection des saisons de production des produits frais marqueurs, et
  « Muscle » suit le seuil réglementaire de « riche en protéines ». Le
  budget, le batch cooking et « à emporter » ne sont PAS renseignés : ils ne
  se déduisent pas d'une recette, et une clé absente veut dire « on ne sait
  pas », ce que l'application affiche correctement.

  Rejouable : chaque ligne fusionne dans le bloc existant au lieu de le
  remplacer, et repasser le script ne change rien de plus.

  1 recette(s) à relire par Flora : voir a-relire.md.
*/
begin;

update recipes set filters = coalesce(filters, '{}'::jsonb) || '{"seasons": ["Toute l''année"], "cookingModes": ["Sans cuisson"], "themes": ["Muscle"]}'::jsonb
  where id = '00cf3a07-0662-4b80-84b5-e4db9027dd9f';  -- Assiette Fraîcheur au Saumon Fumé et Crudités
update recipes set filters = coalesce(filters, '{}'::jsonb) || '{"seasons": ["Toute l''année"], "cookingModes": ["Casserole"], "themes": ["Muscle"]}'::jsonb
  where id = '02eb6451-12f6-4208-b46e-6931ea8e0c10';  -- Barres de Céréales Protéinées Maison
update recipes set filters = coalesce(filters, '{}'::jsonb) || '{"seasons": ["Toute l''année"], "cookingModes": ["Poêle"], "themes": ["Muscle"]}'::jsonb
  where id = 'd5e11523-a100-406e-81d0-e6f6867caa38';  -- Bibimbap au Tofu et Légumes Marinés
update recipes set filters = coalesce(filters, '{}'::jsonb) || '{"seasons": ["Toute l''année"], "cookingModes": ["Sans cuisson"], "themes": ["Muscle"]}'::jsonb
  where id = 'd433b149-5592-4148-8f5e-aa3b288b6037';  -- Bol de Yaourt au Muesli et Fruits Rouges
update recipes set filters = coalesce(filters, '{}'::jsonb) || '{"seasons": ["Toute l''année"], "cookingModes": ["Casserole"]}'::jsonb
  where id = '8ef4bd0a-fdc0-4137-9e47-a1bd0a97a926';  -- Buddha Bowl Méditerranéen
update recipes set filters = coalesce(filters, '{}'::jsonb) || '{"seasons": ["Toute l''année"], "cookingModes": ["Poêle"], "themes": ["Muscle"]}'::jsonb
  where id = '6f2301eb-38e8-4a25-9a8e-a1c84858117f';  -- Bulgogi de Bœuf aux Légumes
update recipes set filters = coalesce(filters, '{}'::jsonb) || '{"seasons": ["Toute l''année"], "cookingModes": ["Four", "Poêle", "Casserole"], "themes": ["Muscle"]}'::jsonb
  where id = '5a833bca-5bc8-4d4f-af55-ac450e8798f6';  -- Cabillaud Rôti à la Caponata Sicilienne
update recipes set filters = coalesce(filters, '{}'::jsonb) || '{"seasons": ["Toute l''année"], "cookingModes": ["Poêle", "Casserole"], "themes": ["Muscle"]}'::jsonb
  where id = '4e9035e3-0c04-4073-94e4-b2cc93dbe215';  -- Chili Con Carne Léger et Équilibré
update recipes set filters = coalesce(filters, '{}'::jsonb) || '{"seasons": ["Toute l''année"], "cookingModes": ["Poêle"], "themes": ["Muscle"]}'::jsonb
  where id = '8e5c4b43-8659-4ed4-b206-36df2f465cf8';  -- Crevettes Grillées et Crudités Croquantes
update recipes set filters = coalesce(filters, '{}'::jsonb) || '{"seasons": ["Toute l''année"], "cookingModes": ["Vapeur", "Poêle"], "themes": ["Muscle"]}'::jsonb
  where id = '395d42ed-dd19-434a-9cd7-fa00bcf74eb4';  -- Émincé de Poulet au Romarin
update recipes set filters = coalesce(filters, '{}'::jsonb) || '{"seasons": ["Toute l''année"], "cookingModes": ["Four", "Poêle", "Casserole"], "themes": ["Muscle"]}'::jsonb
  where id = '27d7b633-1343-4765-a55c-79b71a1f7253';  -- Enchiladas au Poulet
update recipes set filters = coalesce(filters, '{}'::jsonb) || '{"seasons": ["Toute l''année"], "cookingModes": ["Poêle"], "themes": ["Muscle"]}'::jsonb
  where id = 'e3c8cb6b-10a7-4661-bb0f-248d5bd21670';  -- Escalope de Veau aux Légumes Croquants et Sauce à l’Avocat
update recipes set filters = coalesce(filters, '{}'::jsonb) || '{"seasons": ["Toute l''année"], "cookingModes": ["Four"], "themes": ["Muscle"]}'::jsonb
  where id = 'db0f09ec-bdee-49f3-91f7-1b8d35c61ba5';  -- Filet de Poulet Rôti et Légumes Croquants
update recipes set filters = coalesce(filters, '{}'::jsonb) || '{"seasons": ["Automne", "Hiver"], "cookingModes": ["Poêle"], "themes": ["Muscle"]}'::jsonb
  where id = '0d75f418-830a-49b9-b39c-e972f6125f62';  -- Filet de Saumon au Citron et Crudités Variées
update recipes set filters = coalesce(filters, '{}'::jsonb) || '{"seasons": ["Toute l''année"], "cookingModes": ["Poêle"]}'::jsonb
  where id = '43ef19cc-6d4d-4514-a6ba-998bae158201';  -- Galette de Quinoa aux Légumes et Feta
update recipes set filters = coalesce(filters, '{}'::jsonb) || '{"seasons": ["Toute l''année"], "cookingModes": ["Four"]}'::jsonb
  where id = 'ce33dd55-b83b-458e-ae90-a5b68fdcf87a';  -- Granola maison
update recipes set filters = coalesce(filters, '{}'::jsonb) || '{"seasons": ["Toute l''année"], "cookingModes": ["Casserole"]}'::jsonb
  where id = 'dd59219d-25e5-4e3c-8ae5-b2281895c4fa';  -- Lait d’or
update recipes set filters = coalesce(filters, '{}'::jsonb) || '{"seasons": ["Toute l''année"], "themes": ["Muscle"]}'::jsonb
  where id = 'cdba1e32-9507-40a8-9196-92ee6b7bc656';  -- Mini Gaufres Salées à la Courgette et Parmesan
update recipes set filters = coalesce(filters, '{}'::jsonb) || '{"seasons": ["Toute l''année"], "cookingModes": ["Four", "Poêle", "Casserole"], "themes": ["Muscle"]}'::jsonb
  where id = '3e496a20-b909-49a2-b34a-c58025d46de7';  -- Moussaka Légère
update recipes set filters = coalesce(filters, '{}'::jsonb) || '{"seasons": ["Toute l''année"], "cookingModes": ["Sans cuisson"]}'::jsonb
  where id = 'b7f7c7df-d458-4fa8-b426-e92c21758c97';  -- Muesli aux Flocons d’avoine
update recipes set filters = coalesce(filters, '{}'::jsonb) || '{"seasons": ["Toute l''année"], "cookingModes": ["Poêle"], "themes": ["Muscle"]}'::jsonb
  where id = 'e2b0e13e-3591-4c25-b1d4-5298405d12c0';  -- Omelette au Parmesan et Epinards
update recipes set filters = coalesce(filters, '{}'::jsonb) || '{"seasons": ["Toute l''année"], "cookingModes": ["Poêle"], "themes": ["Muscle"]}'::jsonb
  where id = 'a19c9098-af0f-4967-b03a-14091a1d9b3e';  -- Pad Thaï Poulet et Légumes
update recipes set filters = coalesce(filters, '{}'::jsonb) || '{"seasons": ["Toute l''année"], "cookingModes": ["Poêle"]}'::jsonb
  where id = 'f8bf9b34-6306-40db-a4d9-7484027cbf7e';  -- Pancakes Fruits Rouges et Beurre d’Amande
update recipes set filters = coalesce(filters, '{}'::jsonb) || '{"seasons": ["Toute l''année"], "cookingModes": ["Poêle"], "themes": ["Muscle"]}'::jsonb
  where id = '604a6d8b-13b6-4884-a036-0a65f881a891';  -- Pitas Grecques
update recipes set filters = coalesce(filters, '{}'::jsonb) || '{"seasons": ["Toute l''année"], "cookingModes": ["Poêle", "Casserole"], "themes": ["Muscle"]}'::jsonb
  where id = 'ba73ffb8-dd53-41ba-be26-aa32a652895e';  -- Poisson Grillé Sauce Cacahuète
update recipes set filters = coalesce(filters, '{}'::jsonb) || '{"seasons": ["Toute l''année"], "cookingModes": ["Casserole"]}'::jsonb
  where id = 'e1c80671-1eb1-42ff-8ce1-e93ffc087482';  -- Porridge à l’Ananas
update recipes set filters = coalesce(filters, '{}'::jsonb) || '{"seasons": ["Toute l''année"], "cookingModes": ["Poêle"], "themes": ["Muscle"]}'::jsonb
  where id = 'e1e90257-932f-4385-9eb9-e2f72f8b314e';  -- Salade de Poulet Grillé et Crudités
update recipes set filters = coalesce(filters, '{}'::jsonb) || '{"seasons": ["Automne", "Hiver"], "cookingModes": ["Sans cuisson"]}'::jsonb
  where id = '78e0a092-ec86-4dbb-bd7f-c1c6d5fec254';  -- Salade Détox aux Légumes Croquants
update recipes set filters = coalesce(filters, '{}'::jsonb) || '{"seasons": ["Automne", "Hiver"], "cookingModes": ["Sans cuisson"]}'::jsonb
  where id = '184922f6-443a-4bb1-b6c3-e04695935d52';  -- Salade Poivron Concombre & Deux radis
update recipes set filters = coalesce(filters, '{}'::jsonb) || '{"seasons": ["Toute l''année"], "cookingModes": ["Poêle"], "themes": ["Muscle"]}'::jsonb
  where id = '5cd4d3e9-5990-45bd-9cb3-ba34fb5083a0';  -- Salade Tiède de Lentilles et Poulet
update recipes set filters = coalesce(filters, '{}'::jsonb) || '{"seasons": ["Toute l''année"], "cookingModes": ["Four", "Vapeur"], "themes": ["Muscle"]}'::jsonb
  where id = 'a5563f06-2216-4279-9649-6a2169f1a107';  -- Saumon en Croûte et Légumes Vapeur
update recipes set filters = coalesce(filters, '{}'::jsonb) || '{"seasons": ["Toute l''année"], "cookingModes": ["Sans cuisson"]}'::jsonb
  where id = '0820e04d-55f8-4b49-b218-87eedf8aa3ff';  -- Smoothie aux Fruits Rouges
update recipes set filters = coalesce(filters, '{}'::jsonb) || '{"seasons": ["Toute l''année"], "cookingModes": ["Sans cuisson"]}'::jsonb
  where id = '3f032905-db67-4817-af90-f71e7c6117c0';  -- Smoothie Bowl aux Fruits Rouges
update recipes set filters = coalesce(filters, '{}'::jsonb) || '{"seasons": ["Toute l''année"], "cookingModes": ["Sans cuisson"]}'::jsonb
  where id = '5c6227c1-d7d9-48f9-b6aa-038ecc477544';  -- Smoothie Cacao Banane au Beurre d’Amande
update recipes set filters = coalesce(filters, '{}'::jsonb) || '{"seasons": ["Toute l''année"], "cookingModes": ["Sans cuisson"]}'::jsonb
  where id = 'b84802f3-96f2-4b8d-92d5-d6926634e7e7';  -- Smoothie détox Epinards Pomme
update recipes set filters = coalesce(filters, '{}'::jsonb) || '{"seasons": ["Automne", "Hiver"], "cookingModes": ["Poêle", "Casserole"]}'::jsonb
  where id = '38c64cc5-526b-48df-9123-ffac6cee29a7';  -- Soupe Curry Coco et Haricots Blancs
update recipes set filters = coalesce(filters, '{}'::jsonb) || '{"seasons": ["Automne", "Hiver"], "cookingModes": ["Poêle", "Casserole"]}'::jsonb
  where id = 'ae4a6465-98f5-4a56-9165-c1afa4a3a233';  -- Soupe Détox aux Légumes Variés
update recipes set filters = coalesce(filters, '{}'::jsonb) || '{"seasons": ["Toute l''année"], "cookingModes": ["Casserole"], "themes": ["Muscle"]}'::jsonb
  where id = 'bc04c87e-97f4-43ba-9ef6-e7d209419ce7';  -- Soupe Thaï au Poulet
update recipes set filters = coalesce(filters, '{}'::jsonb) || '{"seasons": ["Automne", "Hiver"], "cookingModes": ["Sans cuisson"], "themes": ["Muscle"]}'::jsonb
  where id = 'be29661f-99db-4b82-9d9d-57623212aaed';  -- Tartare de Thon aux Légumes Croquants
update recipes set filters = coalesce(filters, '{}'::jsonb) || '{"seasons": ["Toute l''année"], "cookingModes": ["Four", "Poêle", "Casserole"], "themes": ["Muscle"]}'::jsonb
  where id = '6efbb2c3-c8bb-4d4f-a137-07985754062e';  -- Toast Avocat et Œuf mi-cuit
update recipes set filters = coalesce(filters, '{}'::jsonb) || '{"seasons": ["Toute l''année"], "cookingModes": ["Poêle", "Casserole"], "themes": ["Muscle"]}'::jsonb
  where id = 'd0ac2c78-4339-46c2-998d-3160f7457de8';  -- Wok de Crevettes au Lait de Coco et Légumes
update recipes set filters = coalesce(filters, '{}'::jsonb) || '{"seasons": ["Toute l''année"], "cookingModes": ["Poêle"], "themes": ["Muscle"]}'::jsonb
  where id = 'd072bb0e-3c83-4cfc-8ec6-6f4252591d6c';  -- Wrap de Dinde aux Crudités et Sauce à l’Avocat

/*
  Contrôle : les recettes v1 qui restent sans saison ou sans cuisson.

  Le script nomme celles qu'il n'a pas su renseigner au lieu de n'en
  donner que le nombre : un « 1 » tout seul ressemble à une panne, alors
  que c'est une recette dont le mode de cuisson n'existe pas dans la liste
  (un gaufrier, par exemple) et qui attend l'avis de Flora. Une clé absente
  vaut « on ne sait pas » : l'application met ces recettes de côté quand on
  filtre sur la cuisson, et le dit à la cliente.
*/
select title as "v1 encore muette",
       case when filters->'seasons'      is null then 'saison'   end as "manque 1",
       case when filters->'cookingModes' is null then 'cuisson'  end as "manque 2"
  from recipes
 where format = 'v1'
   and (filters->'seasons' is null or filters->'cookingModes' is null)
 order by title;

commit;
