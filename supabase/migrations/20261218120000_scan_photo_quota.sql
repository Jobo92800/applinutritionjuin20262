-- ---------------------------------------------------------------------------
-- Le scan photo : trois par jour, et plus aucune photo conservée
--
-- L'usage réel, dit par Jonathan le 18 décembre 2026 : une cliente est au
-- magasin ou au marché, elle photographie un produit pour se faire une idée
-- de ses calories. Ce n'est pas un journal de repas — c'est une question
-- posée devant un rayon, et la photo n'a aucune raison de lui survivre.
-- ---------------------------------------------------------------------------

-- ---------------------------------------------------------------------------
-- 1. Les photos déjà enregistrées
-- ---------------------------------------------------------------------------
/*
  `food_analyses.image_url` ne contenait pas une adresse mais LA PHOTO
  ELLE-MÊME, encodée en base64 dans une colonne texte. Une photo de 3 Mo
  pèse 4 Mo de texte, et ce sont des photos de clientes d'un parcours de
  santé : la place n'est pas le vrai sujet.

  On vide, on ne supprime pas la colonne : effacer les valeurs suffit à
  atteindre le but, et laisse la décision sur la colonne elle-même ouverte.
  Les analyses gardées (noms, calories, macros) ne sont pas touchées.
*/
/*
  LA TABLE PEUT NE PAS EXISTER, et c'est le cas en production.

  Découvert le 18 décembre 2026 en lançant cette migration : `food_analyses`
  n'a jamais été créée dans ce projet Supabase. Sa migration
  (20260613091808) est dans le dépôt mais n'a jamais été passée. Le bouton
  « Sauvegarder dans l'historique » n'a donc jamais fonctionné — personne ne
  l'a vu, parce que l'écran est caché depuis octobre.

  Une bonne nouvelle au passage : AUCUNE PHOTO N'A JAMAIS ÉTÉ STOCKÉE. Le
  nettoyage ci-dessous n'a rien à nettoyer ici. Il reste utile pour tout
  autre environnement où la table existe, d'où le garde.
*/
do $$
begin
  if to_regclass('public.food_analyses') is not null then
    update food_analyses set image_url = '' where image_url <> '';

    comment on column food_analyses.image_url is
      'Vidée le 18 décembre 2026 : les photos ne sont plus conservées. '
      'L''application n''écrit plus rien ici.';

    raise notice 'food_analyses : photos effacées.';
  else
    raise notice 'food_analyses absente : rien à nettoyer, aucune photo n''a jamais été stockée.';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 2. Le compteur d'appels
-- ---------------------------------------------------------------------------
/*
  TROIS SCANS PAR JOUR (décision de Flora, §3.6). Le compteur porte sur les
  APPELS, pas sur les analyses enregistrées : c'est l'appel qui coûte, qu'il
  soit gardé ou jeté.

  AUCUNE POLITIQUE DE LECTURE NI D'ÉCRITURE pour les clientes. Cette table
  n'est touchée que par la fonction, avec la clé de service. Une cliente qui
  pourrait écrire ici pourrait se redonner des scans ; une cliente qui
  pourrait effacer aussi. Ce qu'il lui reste, la fonction le lui répond.

  Le jour est le jour de Paris, pas le jour UTC : à 23 h en France, une
  cliente n'est pas déjà demain.
*/
create table if not exists scans_photo (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  jour date not null default (now() at time zone 'Europe/Paris')::date,

  /* Ce que l'appel a réellement consommé, pour que le coût soit un chiffre
     mesuré et non une discussion. Null si OpenAI ne l'a pas renvoyé. */
  modele text,
  jetons_envoyes integer,
  jetons_recus integer,

  created_at timestamptz not null default now()
);

create index if not exists idx_scans_photo_cliente_jour
  on scans_photo (user_id, jour);

alter table scans_photo enable row level security;

/* Pas de politique = personne ne passe, sauf la clé de service. C'est voulu. */

-- ---------------------------------------------------------------------------
-- Contrôle : à coller dans l'éditeur SQL après la migration
-- ---------------------------------------------------------------------------
/*
select
  to_regclass('public.food_analyses') is not null  as table_historique_existe,
  (select count(*) from scans_photo)               as scans_comptes,
  (select count(*) from pg_policies
     where tablename = 'scans_photo')              as politiques_sur_le_compteur;
-- attendu : politiques_sur_le_compteur = 0
*/
