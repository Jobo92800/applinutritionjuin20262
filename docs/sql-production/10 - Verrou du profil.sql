/*
  Le verrou du profil : une cliente ne s'accorde plus ses propres droits.

  CE QUI ÉTAIT OUVERT

  La politique d'origine disait :

      create policy "Users can update own profile"
        on profiles for update to authenticated
        using (auth.uid() = id);

  « Tu peux modifier ta ligne. » Elle ne disait pas QUELLES COLONNES — et sur
  cette même ligne vivent `role` et `subscription_tier`. Avec la clé publique
  de l'application, qui est par nature dans le JavaScript du navigateur, une
  cliente connectée pouvait donc envoyer :

      supabase.from('profiles')
        .update({ role: 'admin', subscription_tier: '6_month' })
        .eq('id', sonId)

  Et ce n'était pas qu'un affichage : `netlify/functions/admin-parcours.js`
  autorise l'administration en relisant `profiles.role` dans la base. Le rôle
  qu'elle se serait écrit aurait été cru par le serveur.

  Il fallait une manœuvre technique pour y arriver, et aucune cliente n'est
  tombée dessus par hasard. Mais l'abonnement payant va s'appuyer sur ces
  colonnes : on ferme avant de mettre en vente.

  POURQUOI DES DROITS PAR COLONNE, ET PAS UN `with check`

  On pourrait écrire un `with check` qui compare l'ancienne et la nouvelle
  valeur de chaque colonne sensible. Ce serait plus fragile : à la colonne
  suivante, on oublie de l'ajouter, et la porte se rouvre sans bruit.

  Les droits par colonne marchent dans l'autre sens. On nomme une fois pour
  toutes CE QUE LA CLIENTE PEUT ÉCRIRE ; tout le reste lui est fermé, y
  compris les colonnes qui n'existent pas encore. Les deux dates d'accès du
  script 11 sont donc protégées sans qu'on ait à y penser.

  CE QU'ELLE GARDE LE DROIT D'ÉCRIRE

  Les treize colonnes de son profil nutritionnel, celles que les quatre
  `update` de l'application touchent réellement (`AuthContext`,
  `AccountProfile`, `JourDePesee`). Restent au serveur, c'est-à-dire à la clé
  de service : `id`, `email`, `role`, `subscription_tier`, `palier`,
  `parcours_statut`, `parcours_debloque_manuel`, `created_at`.

  Vérifié avant d'écrire ce script : aucun `insert` sur `profiles` n'est fait
  depuis le navigateur (la ligne naît du déclencheur `handle_new_user`, qui
  est `security definer` et ne dépend donc d'aucun de ces droits).

  CE QUE CE SCRIPT NE FAIT PAS

  Il ne retire aucun rôle déjà pris. Si une cliente s'était accordé
  `role = 'admin'`, le tableau de contrôle final le montre — à relire, et à
  corriger à la main en sachant qui est qui. Un script ne retire pas des
  droits d'administration tout seul.

  À PASSER AVANT le code de l'abonnement, et sans attendre : il ne dépend
  d'aucune décision commerciale et ne change rien pour les clientes.
*/
begin;

/*
  1. La politique : on ajoute le `with check` qui manquait.

  Sans lui, PostgreSQL réutilise le `using` pour la ligne écrite, ce qui
  tombait juste ici. On l'écrit quand même : une règle de sécurité ne se lit
  pas « ça marche parce que PostgreSQL comble le trou ».

  Les deux noms sont déposés avant de créer, pour que le script reste
  rejouable.
*/
drop policy if exists "Users can update own profile" on profiles;
drop policy if exists "Une cliente modifie sa propre ligne" on profiles;

create policy "Une cliente modifie sa propre ligne"
  on profiles
  for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

/*
  2. Le vrai verrou : les droits colonne par colonne.
*/
revoke update on profiles from authenticated;
revoke update on profiles from anon;
revoke insert on profiles from authenticated;
revoke insert on profiles from anon;

-- Son profil nutritionnel, et rien d'autre.
grant update (
  name,
  weight_goal,
  current_weight,
  height_cm,
  gender,
  age,
  activity_level,
  metabolism,
  dietary_preferences,
  onboarding_complete,
  foyer_personnes,
  jour_pesee,
  updated_at
) on profiles to authenticated;

/*
  L'insertion est rendue à la même liste, plus l'identité.

  Aucun code client n'insère dans `profiles` aujourd'hui. Mais si un jour un
  repli le faisait, il n'aurait toujours aucun moyen de se poser un `role` ou
  un `subscription_tier` : les valeurs par défaut de la table s'appliqueraient
  ('user' et 'user'), ce qui est précisément la bonne réponse.
*/
grant insert (
  id,
  email,
  name,
  weight_goal,
  current_weight,
  height_cm,
  gender,
  age,
  activity_level,
  metabolism,
  dietary_preferences,
  onboarding_complete,
  foyer_personnes,
  jour_pesee,
  updated_at
) on profiles to authenticated;

comment on column profiles.role is
  'Rôle du compte. Écriture réservée à la clé de service : le serveur relit cette colonne pour autoriser l''administration (admin-parcours.js).';

comment on column profiles.subscription_tier is
  'Cure en cours, qui ouvre le parcours audio et filtre les podcasts. Écriture réservée à la clé de service. Attention : c''est une étiquette, elle ne porte aucune date — la validité de l''accès se lit dans acces_cure_jusqu_au et acces_abonnement_jusqu_au.';

/*
  Contrôle : le verrou ferme ce qu'il doit fermer ET laisse ouvert ce dont
  l'application a besoin. Les deux moitiés comptent — un verrou qui ferme
  tout casse l'enregistrement du profil au premier questionnaire.

  La dernière colonne n'est pas un contrôle mais une lecture : s'il y a plus
  de comptes « admin » que de personnes dans l'équipe, il faut regarder qui.
*/
select
  has_column_privilege('authenticated', 'profiles', 'role', 'UPDATE')
    as "role modifiable (attendu false)",
  has_column_privilege('authenticated', 'profiles', 'subscription_tier', 'UPDATE')
    as "cure modifiable (attendu false)",
  has_column_privilege('authenticated', 'profiles', 'email', 'UPDATE')
    as "email modifiable (attendu false)",
  has_column_privilege('authenticated', 'profiles', 'current_weight', 'UPDATE')
    as "poids modifiable (attendu true)",
  has_column_privilege('authenticated', 'profiles', 'jour_pesee', 'UPDATE')
    as "jour de pesee modifiable (attendu true)",
  (select count(*) from profiles where role = 'admin')
    as "comptes admin (a relire)";

commit;
