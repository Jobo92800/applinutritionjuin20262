/*
  Script 12 — ce que l'abonnement Stripe a besoin de garder en base.

  À PASSER AVANT de déployer le code de l'abonnement. Il ne change rien pour
  les clientes et ne dépend d'aucune décision commerciale : il ajoute deux
  choses qui ne servent qu'au serveur.

  ───────────────────────────────────────────────────────────────────────────

  1. `profiles.stripe_client_id` — QUI EST QUI, CHEZ STRIPE

  Stripe range ses clients sous un identifiant à lui (`cus_…`). Sans ce lien,
  une cliente qui s'abonne deux fois existerait deux fois chez Stripe, avec
  deux cartes et deux abonnements — et le portail de résiliation n'en
  montrerait qu'un. On garde donc le lien, une fois, à la première souscription.

  C'est un identifiant opaque, pas une donnée bancaire : aucun numéro de
  carte, aucun IBAN, pas même les quatre derniers chiffres n'entrent ici.
  Stripe les affiche dans son propre portail, c'est son travail.

  La colonne est fermée à la cliente sans rien faire : depuis le script 10,
  les droits d'écriture de `profiles` sont une LISTE BLANCHE de colonnes, donc
  toute colonne nouvelle est interdite par défaut. C'était précisément le but
  de cette forme-là.

  2. `stripe_evenements` — POUR NE JAMAIS COMPTER DEUX FOIS

  Stripe renvoie un événement quand il n'est pas certain que nous l'avons
  reçu : coupure réseau, réponse lente, déploiement en cours. **C'est normal,
  c'est documenté, et ça arrive en vrai.** Un webhook qui ajoute un mois
  d'accès à chaque réception offrirait donc des mois au hasard des aléas du
  réseau.

  On enregistre l'identifiant de chaque événement traité. Reçu deux fois, le
  second est ignoré sans rien écrire. La table est volontairement minuscule :
  un identifiant, une date, le type — de quoi comprendre en cas de litige,
  rien de plus.

  POURQUOI PAS SEULEMENT « LA DATE LA PLUS LOINTAINE GAGNE »

  La règle d'accès prend déjà la date la plus lointaine, ce qui protège d'un
  événement ANCIEN rejoué. Mais pas d'un événement RÉCENT reçu deux fois :
  deux fois « +1 mois » donneraient deux mois. Les deux protections sont
  nécessaires, et aucune ne remplace l'autre.

  ───────────────────────────────────────────────────────────────────────────

  CE QUE CE SCRIPT NE FAIT PAS

  Il ne touche à aucune donnée existante, ne supprime rien, et peut être
  repassé sans dommage (`if not exists` partout). Il n'ouvre aucun droit
  nouveau à personne.
*/

-- 1. Le lien vers le client Stripe -------------------------------------------

alter table profiles
  add column if not exists stripe_client_id text;

comment on column profiles.stripe_client_id is
  'Identifiant du client chez Stripe (cus_…). Écrit par le serveur seul. '
  'Aucune donnée bancaire : Stripe garde la carte, nous gardons le lien.';

/*
  Unique, mais seulement là où il y a une valeur : la quasi-totalité des
  profils n'ont pas d'abonnement et restent à NULL. Un index unique ordinaire
  accepterait plusieurs NULL, ce qui est le comportement voulu, mais l'index
  partiel évite en plus d'indexer des dizaines de milliers de lignes vides.
*/
create unique index if not exists profiles_stripe_client_id_idx
  on profiles (stripe_client_id)
  where stripe_client_id is not null;

-- 2. Les événements déjà traités ---------------------------------------------

create table if not exists stripe_evenements (
  /* L'identifiant que Stripe donne à l'événement (evt_…). C'est la clé : s'il
     est déjà là, on a déjà fait le travail. */
  id            text primary key,
  type          text not null,
  recu_le       timestamptz not null default now(),
  /* De quoi relire une histoire en cas de litige, sans stocker l'événement
     entier : à qui il s'appliquait, et ce qu'il a changé. */
  profil_id     uuid references profiles (id) on delete set null,
  detail        text
);

comment on table stripe_evenements is
  'Les événements Stripe déjà traités. Sert à ne jamais compter deux fois : '
  'Stripe renvoie un événement quand il doute de notre réception.';

create index if not exists stripe_evenements_recu_le_idx
  on stripe_evenements (recu_le desc);

/*
  Verrouillée : personne ne la lit depuis le navigateur. Seule la clé de
  service y touche, et elle passe outre les politiques. Aucune politique
  n'est donc créée — et c'est volontaire : une table sans politique avec RLS
  active est fermée à tout le monde sauf au serveur.
*/
alter table stripe_evenements enable row level security;

-- 3. Contrôle ----------------------------------------------------------------

/*
  À lire après le passage. Les trois lignes doivent répondre « oui ».
*/
select
  (select count(*) from information_schema.columns
     where table_name = 'profiles' and column_name = 'stripe_client_id') = 1
    as colonne_stripe_client_id_ajoutee,
  (select count(*) from information_schema.tables
     where table_name = 'stripe_evenements') = 1
    as table_evenements_creee,
  (select relrowsecurity from pg_class where relname = 'stripe_evenements')
    as evenements_verrouilles;
