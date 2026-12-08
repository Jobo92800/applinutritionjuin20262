# MAbeautyplus Nutrition — mémoire du projet

Ce fichier est lu au début de chaque session. Il porte les décisions et les
conventions qui ne se déduisent pas du code. **Le tenir à jour à chaque
changement de cap.**

---

## Ce qu'on construit

**L'application des clientes MAbeautyplus**, celle qu'elles ouvrent chez elles
entre deux rendez-vous : recettes, planning des repas, liste de courses, suivi du
poids, badges, messages au centre, notifications… et le **parcours audio de
leur cure**.

Depuis le 11 septembre 2026, ce dépôt absorbe l'application « Mon Parcours »
(`Jobo92800/Applipodcast`) : le parcours audio à déblocage séquentiel y entre,
et remplace les podcasts en accès libre qui existaient ici. À terme, **une
cliente = un compte = une adresse.**

**Interlocuteur : Jonathan, non développeur.** Expliquer en français, sans
jargon, et donner les manipulations pas à pas avec les endroits exacts où
cliquer. Ne jamais supposer qu'une étape technique est évidente.

**Rien ne part sans sa demande explicite** : ni `git push`, ni déploiement
Netlify, ni exécution SQL sur Supabase. On travaille en local, on commit sur la
branche, et on dit « prêt à pousser ».

---

## Les quatre applications MAbeautyplus

| | Rôle | Dépôt | Supabase | Site |
|---|---|---|---|---|
| Ancienne app | legacy, encore en service, ne rien casser | `MABEAUTYPLUS` | Bolt + Firebase | — |
| **V2 thérapeute** | fiches clientes, BioPortrait, contrats, stock, Airtable | `Th-rapeute-Appli-2026` (`~/Desktop/mabeautyplus-v2`, son `AGENTS.md` fait foi) | `kefvxglmybbbcdcautcm` | pas encore aux thérapeutes |
| **Nutrition (ce dépôt)** | l'app des clientes | `applinutritionjuin20262` | `epokhtkwibgabwvobusl` | **applinutritonjuin2026**.netlify.app (noter la coquille : `applinutriton`, sans le second `i`. `applinutrition.netlify.app` et `nutrition3.netlify.app` existent aussi sur le Netlify de l'équipe, mais ce sont des vestiges : ils servent un vieux build **sans aucune fonction serveur**, donc tester dessus donne de faux résultats. Relevé le 8 déc. 2026) |
| Mon Parcours | parcours audio, **en service avec de vraies clientes** | `Applipodcast` (`~/Downloads/files (8)/Applipodcast`) | `oiolujqwdcbhvlyqkyyg` | applipodcast.netlify.app → parcours.mabeautyplus.fr |

Le seul lien qui existe : **la V2 crée le compte Mon Parcours** d'une cliente à
la signature du contrat (`PODCAST_API_URL` + `PODCAST_ADMIN_CODE` → action
`creer` de l'API admin), avec la cure choisie par la thérapeute. Une fois la
fusion faite, ce lien pointera ici.

---

## Décisions prises (ne pas les rouvrir sans raison)

| Sujet | Décision |
|---|---|
| Sens de la fusion | **Le parcours entre dans ce dépôt** (React), pas l'inverse. Mon Parcours disparaît en tant qu'app séparée quand la bascule est faite. La V2 reste séparée. |
| Cures | **Deux seulement : 3 mois et 6 mois.** La cure 1 mois n'a jamais servi côté V2, on l'abandonne. Les codes `3_month` / `6_month` de `subscription_tier` restent tels quels. |
| Table des étapes | **On réutilise `podcasts`**, pas de table `etapes` à côté. Elle est plus riche (description, points clés, défis, PDF, boutons) et a déjà son formulaire d'admin. `display_order` joue le rôle du numéro, `access_tiers` celui de la cure. |
| Fichiers audio | **Bucket privé**, adresses signées 2 h, jamais d'adresse permanente. Le bucket `podcast-audio` actuel est public : il sera abandonné. Pas de bouton « télécharger ». |
| Déblocage | **Le serveur décide.** Le navigateur envoie les secondes réellement écoutées (bitset), le serveur compte, seuil 90 %. Faire glisser le curseur ne coche rien. |
| Appareils | 4 par cliente ; au-delà, le plus ancien laisse sa place. Jamais de blocage. |
| Base | Tout dans le Supabase nutrition `epokhtkwibgabwvobusl`. Il n'a que **quelques testeuses** : on peut restructurer sans rattrapage de données. |
| Comptes | Supabase Auth email + mot de passe, comme aujourd'hui. Les clientes de Mon Parcours seront migrées (comptes + progression) à la bascule. |
| Branche | Tout le chantier vit sur la branche **`parcours`**. `main` reste ce qui est en ligne. |
| Vocabulaire | Devant la cliente : « parcours », « étapes », « votre accompagnement ». Le mot « podcast » reste dans le code et l'admin. |
| Deux formats de recette | **Ils cohabitent, on ne convertit pas les 42 v1.** Une v1 n'a ni référence, ni `tiers`, ni `cook_time` ; sa nutrition est celle du plat, pas celle du Palier. Le code lit `format` et ne suppose jamais la présence d'un bloc. |
| Cumul des filtres | Les moments du repas se **cumulent** (OU : cocher Déjeuner et Dîner élargit), les régimes se **croisent** (ET : sans gluten et sans lactose restreint). Chaque option affiche son nombre, calculé avec les autres filtres actifs mais jamais le sien. |
| Information absente | Une clé absente dans `filters` vaut **« on ne sait pas »**, jamais `false` ni `[]`. L'écran compte ces recettes et le dit à la cliente (« 11 recettes mises de côté ») au lieu de les faire disparaître en silence. |
| Palier de la cliente | Celui que le centre fixe (`profiles.palier`) l'emporte ; sinon on le déduit de ses besoins. La règle vit dans `src/lib/palierDuProfil.ts` et **nulle part ailleurs** : deux écrans la lisent et ne sont jamais ouverts ensemble, donc une copie qui dériverait passerait inaperçue. |
| Liste de courses d'un foyer | `profiles.foyer_personnes` (1 à 4) multiplie les quantités. Les portions restent celles du Palier de la cliente : c'est une approximation assumée pour un caddie, et l'écran le dit. Son assiette ne change pas. |

---

## Conventions de code

Héritées de ce qui existe — le dépôt a été généré avec Bolt puis repris à la main.

- **Identifiants en anglais** (`loadPodcasts`, `updatePodcastOrder`), **textes,
  commentaires et messages d'erreur en français.**
- React 18 + TypeScript strict, Vite 5, Tailwind 3 sans palette de marque
  (classes utilitaires directes), icônes `lucide-react`.
- Deux contextes et c'est tout : `AuthContext` (session, profil, rôle) et
  `DataContext` (toutes les données, 1 800 lignes — ne pas en créer un troisième
  sans raison, mais ne pas y entasser le parcours non plus : voir Architecture).
- Un composant = un fichier dans `src/components/`, nommé en PascalCase.
- Les types de données vivent dans `src/types/index.ts`, les types Supabase
  générés dans `src/lib/supabase.ts`.
- Les migrations SQL sont dans `supabase/migrations/`, nommées
  `AAAAMMJJHHMMSS_description.sql`. Les fichiers `MIGRATION_*.sql` à la racine
  sont des restes de Bolt, à ne pas prendre pour référence.
- `npm run build` fait `tsc --noEmit` puis `vite build` : **un build qui passe
  est le minimum avant tout commit.**

---

## Architecture

**Le navigateur parle directement à Supabase** avec la clé publique et les
règles RLS. C'est le modèle d'origine, il reste valable pour les recettes, les
repas, le poids, etc.

**Le parcours, lui, exige un serveur** : décider qu'une étape est débloquée,
signer l'adresse d'un fichier privé, compter les secondes écoutées — rien de
tout ça ne peut être confié au navigateur. D'où des fonctions Netlify
(`netlify/functions/`), qui seules détiennent la clé secrète. Il en existe déjà
deux pour les notifications push (`send-push`, `scheduled-push`, logique
partagée dans `netlify/lib/push-core.js`).

Le parcours s'organise ainsi :

```
netlify/lib/parcours-core.js     accès Supabase avec la clé secrète, couverture
                                 d'écoute, appareils, adresses signées
netlify/functions/parcours.js    POST /api/parcours     état du parcours de la cliente
netlify/functions/audio.js       POST /api/audio        adresse signée d'une étape débloquée
netlify/functions/progression.js POST /api/progression  secondes écoutées → validation
netlify/functions/admin-parcours.js  POST /api/admin-parcours   ce que la V2 appelle
src/components/Parcours*.tsx     les écrans cliente
```

L'identification des appels : le navigateur envoie son jeton Supabase
(`Authorization: Bearer`), le serveur le vérifie auprès de l'API Auth. Pas de
session parallèle.

**Dépendance :** les fonctions Netlify appellent l'API REST de Supabase
directement (`fetch`), pas `@supabase/supabase-js` — son client temps réel
exige des WebSockets natifs, absents de l'environnement Node de Netlify.

### La visite guidée

Treize étapes qui traversent les écrans, pour les nouvelles inscrites — une
clientèle âgée, qui n'a pas forcément d'autre application sur son téléphone.

```
src/lib/visiteGuidee.ts          le scénario (texte) + le placement de la bulle
src/components/VisiteGuidee.tsx  l'affichage : voile, halo, bulle, clavier
tests/visite/run.mjs             31 contrôles, dont le croisement des ancrages
```

Quatre choses à savoir avant d'y toucher :

1. **Les éléments sont désignés par `data-visite="…"`**, posé sur les écrans
   (`Dashboard`, `FiltresRecettes`, `MealCalendar`, `ShoppingList`,
   `Parcours`, `ProgressTracking`, `Layout`, `FloatingMessageButton`,
   `Aide`). Déplacer ou renommer un de ces attributs casse une étape **en
   silence** : rien ne compile de travers, la visite éclaire simplement le
   vide. `npm run test:visite` croise les deux listes et le dit.
2. **Les clics sur la page sont neutralisés** pendant la visite. D'où le
   texte des étapes au futur (« c'est ici que vous appuierez »), jamais à
   l'impératif — un banc le vérifie. Promettre un geste qui ne répond pas
   fait croire que l'application est cassée.
3. **Une étape `facultative` se saute si sa cible manque** (le bouton
   « Composer ma semaine » dépend d'un interrupteur, les objectifs du suivi
   d'un chargement). Une étape obligatoire sans cible se replie au centre.
4. **Rien n'est enregistré en base.** La visite part d'elle-même une seule
   fois, dans la foulée du questionnaire d'inscription (`App.tsx`), et ne se
   rouvre ensuite que depuis l'Aide. Pas de colonne, pas de script SQL.

Sur téléphone, le menu est caché : l'étape qui le présente demande à `Layout`
de l'ouvrir (`menuForce`).

### L'accès : qui entre, et jusqu'à quand

État au 8 décembre 2026 — **la règle d'accès est posée, le paiement n'existe
pas encore.** L'analyse complète est dans `docs/abonnement/analyse.md` ; ce
qui suit est ce qu'il faut savoir avant de toucher au code.

```
src/lib/acces.ts                       la règle, en fonctions pures
netlify/lib/cure-v2.js                 la fin de cure, dérivée de la V2
netlify/functions/acces.js             GET /api/acces : rafraîchit et renvoie les droits
src/lib/accesApi.ts                    l'appel depuis le navigateur (silencieux)
tests/acces/run.mjs                    55 contrôles, sans base ni réseau
docs/sql-production/10 - Verrou…       les droits par colonne sur profiles
docs/sql-production/11 - Acces…        les deux colonnes de dates
docs/abonnement/analyse.md             l'architecture et l'ordre de marche
```

Sept choses à ne pas défaire :

1. **`profiles.role` et `profiles.subscription_tier` ne sont plus
   modifiables par la cliente** (script 10). Avant, elles l'étaient : la
   politique « une cliente modifie sa ligne » ne nommait aucune colonne, et
   `admin-parcours.js` relit `role` pour autoriser l'administration. Les
   droits sont désormais **par colonne**, en liste blanche — toute colonne
   nouvelle est donc fermée par défaut, et c'est voulu.
2. **L'accès se lit en dates, pas en étiquette.** `subscription_tier` dit la
   cure en cours (parcours audio, filtrage des podcasts) et sert de repli de
   durée (point 6), mais ne porte aucune validité à lui seul.
   `acces_cure_jusqu_au` et `acces_abonnement_jusqu_au` la portent.
3. **Deux droits séparés, et le plus généreux gagne.** Ne jamais réunir les
   deux dates dans une seule colonne : la cure et l'abonnement s'écraseraient
   l'un l'autre. Deux contrôles de `tests/acces/run.mjs` portent le nom des
   deux bugs que cette séparation rend impossibles.
4. **`acces.ts` n'importe rien**, et un contrôle le vérifie. Le jour où il
   importe Supabase ou un client de paiement, le banc ne tourne plus hors
   ligne et on l'abandonne.
5. **Les administrateurs passent sans date** (`role === 'admin'`), sinon
   l'équipe se verrouille dehors le jour de la bascule. Cette ligne n'est
   sûre que parce que `role` est fermé — voir le point 1.
6. **La fin de cure part de la signature et dure le parcours accordé** :
   `programmes.date_validation` + 3 ou 6 mois, lus sur `clientes.parcours_audio`
   (`B` = 3, `C` = 6) et, à défaut, sur le `subscription_tier` du compte. Une
   seconde mesure ne peut qu'allonger — dernière séance + un mois — et la plus
   lointaine gagne. Le pire défaut possible serait de réclamer 4,99 € à une
   cliente qui vient encore au centre toutes les semaines ; tout le calcul est
   penché de ce côté-là, y compris pour une cure arrêtée en route, qui garde
   sa fin. Une durée inconnue n'est jamais devinée : on garde la date en base.
7. **Ne pas revenir à la formule de tarification de la V2.** Ce fichier a
   d'abord déduit la durée des séances vendues (le soin le plus long, 3 mois
   jusqu'à 13 séances…). C'est faux pour l'accès : une cliente signée le
   7 octobre 2026 obtenait 3 mois alors que la V2 lui avait accordé un
   parcours de 6. Cette formule compose une cure et fixe le nombre de
   chèques ; elle ne dit pas ce qui a été promis à la cliente. Corrigé le
   8 décembre 2026, voir `docs/abonnement/analyse.md` § 3.6.
8. **La table des parcours est recopiée de la V2, pas importée**
   (`MOIS_DU_PARCOURS` ici, `parcoursAudio.ts` là-bas). Deux dépôts, deux
   déploiements, deux bases : il n'y a pas d'import possible. Si un parcours
   s'ajoute là-bas, il faut l'ajouter ici — aucun banc ne peut le deviner.

`/api/acces` recalcule `acces_cure_jusqu_au` quand la cliente s'en sert, et
n'écrit que si la date a changé. `App.tsx` l'appelle une fois après la
connexion, sans rien faire du résultat et sans jamais bloquer : la relève est
là pour que la date soit juste le jour où l'écran de fin d'abonnement
arrivera. **Aucun traitement de nuit n'est
nécessaire** : fermer un accès ne demande rien (une date passée se ferme
seule), et l'ouvrir ne sert qu'à celle qui ouvre l'application. Si la V2 ne
répond pas, on renvoie les dates déjà en base sans rien toucher — le pire
moment pour perdre un accès est celui où le système qui le justifie est en
panne.

Décisions prises le 8 décembre 2026, avec Jonathan : une cliente qui ne paie
pas voit **l'application verrouillée, ses données gardées** (rien ne se
supprime jamais) ; l'abonnement se déclenchera **par la thérapeute au dernier
rendez-vous ET par la cliente dans l'application** ; **une seule société**
encaisse. Prix : **4,99 € par mois, TTC** (TVA 20 % sur un service
numérique), compris dans le prix de la cure pendant toute sa durée.

---

## Le chantier « parcours »

État au 11 septembre 2026 — **phases 0 à 2 faites, phase 3 à commencer.**

| Phase | Contenu | État |
|---|---|---|
| 0 | Branche `parcours`, ce fichier, vérifier que l'app tourne en local | fait — sauf le serveur local, bloqué par une permission macOS (voir Pièges) |
| 1 | Migration SQL : `fichier` et `actif` sur `podcasts` (`duration` sert déjà de durée réelle), tables `progression` / `appareils` / `acces_log`, bucket privé, RLS | **écrite** (`20260911000000_parcours_audio.sql`, syntaxe vérifiée), **à passer par Jonathan** dans l'éditeur SQL avant les tests de la phase 3 |
| 2 | Fonctions Netlify + API admin pour la V2 + banc d'essai porté | **fait** — `parcours-core.js`, 4 fonctions, 4 routes dans `netlify.toml`, 56 contrôles (`npm run test:parcours`). Jamais exécuté contre la vraie base : ça viendra avec la phase 3 |
| 3 | Écrans React : frise du parcours, lecteur avec comptage, reprise | à faire |
| 4 | Bascule : MP3 en 96 kbps mono dans le bucket privé, migration des clientes de Mon Parcours, repointage V2, redirection du domaine, retraite de Mon Parcours | à faire, **avec Jonathan, étape par étape** |

Ce qui existe déjà ici et sert de socle : la table `podcasts` et son admin
(`PodcastList`, `PodcastFormModal`, `PodcastModal` — 1 800 lignes), le
`subscription_tier` sur `profiles`, Supabase Auth, la PWA.

Ce qui vient de Mon Parcours : la logique serveur est portée (phase 2). Reste
à porter pour la phase 3 la logique du lecteur d'`index.html` : bitset des
secondes écoutées, envoi toutes les 30 s et à la fermeture (`sendBeacon` avec
le jeton dans le corps), intention de lecture iOS, empreinte d'appareil retenue
dans `localStorage`.

**Contrat de l'API cliente** (les trois routes, `Authorization: Bearer <jeton Supabase>`) :
`POST /api/parcours { appareil }` → `{ cliente, etapes[], total, terminees, disponible, seuil }` ;
`POST /api/audio { numero, appareil }` → `{ url, expireDans, dureeSec }` ;
`POST /api/progression { numero, appareil, couverture, position, duree, acces? }` → `{ taux, terminee }`.
Les étapes verrouillées n'ont que `numero`, `terminee`, `accessible`.

---

## Pièges rencontrés

Tous vérifiés en production sur Mon Parcours. Ne pas les redécouvrir.

- **La clé `sb_secret_…` n'est pas un JWT.** L'API Storage exige l'en-tête
  `apikey` en plus de `Authorization: Bearer`, sinon « Invalid Compact JWS ».
  L'API REST, elle, tolère l'absence. Envoyer toujours les deux.
- **`/storage/v1/object/upload/sign` refuse tout corps de requête.** Le
  remplacement se demande par l'en-tête `x-upsert: true`, corps `{}`. Un
  `{ upsert: true }` dans le corps vaut un 400.
- **iOS ignore `preload`.** Rien n'est chargé avant un geste ; le premier
  `play()` est rejeté. Mémoriser l'intention et relancer sur `canplay`. Et un
  `currentTime = …` (reprise de position) interrompt une lecture en cours : la
  relancer après.
- **Le banc d'essai simule Supabase, il ne le remplace pas.** Il a laissé
  passer les deux bugs Storage ci-dessus parce que son serveur factice ignore
  le corps des requêtes. Toute nouvelle route Storage se vérifie en vrai.
- **Quand il faut resservir une recette, prendre la MOINS servie.** Quatorze
  cases d'entrée par semaine pour quatre entrées au catalogue : reprendre « la
  plus proche de la cible » ramenait onze fois la même soupe pendant que les
  trois autres sortaient une fois. C'est ce qui faisait croire que le
  catalogue était trop mince, et qui tenait « Composer ma semaine » fermé.
- **Les quantités de la liste de courses s'arrondissent, même sans multiplier.**
  Trois cuillerées de 0,1 l additionnées donnent `0.30000000000000004`, que la
  cliente lisait tel quel. L'arrondi au centième est dans `listeDeCourses`.
- **« Toute l'année » doit répondre à n'importe quelle saison.** Sans cette
  règle, cocher « Hiver » écarte les recettes marquées « Toute l'année » —
  précisément celles qu'on peut faire en hiver. Onze des vingt-deux v2 étaient
  dans ce cas : le filtre en cachait la moitié. Voir `src/lib/filtresRecettes.ts`.
- **Un marqueur de saison se cherche par mot entier.** `courge` attrape
  `courgette` en sous-chaîne, et six recettes d'été passent en automne-hiver.
  Même piège latent avec `poire`/`poireau` et `cerise`/`tomate cerise`.
- **`pbcopy` sans `LC_CTYPE=UTF-8` corrompt les accents** dans le presse-papier
  (« R√©int√©grer »). Et `pbpaste` refait la conversion inverse, donc la
  vérification en terminal ne voit rien. Toujours `LC_CTYPE=UTF-8 pbcopy`.
- **Le lanceur de prévisualisation de l'app Codex n'a pas accès au Bureau**
  (« getcwd: Operation not permitted ») alors que le terminal l'a. Les deux
  projets sont sur le Bureau. Réglage à faire par Jonathan : Réglages Système →
  Confidentialité et sécurité → Fichiers et dossiers → Codex → Dossier Bureau.
  La config `nutrition` dans `.Codex/launch.json` (port 5174) est prête.
- Le service worker (`vite-plugin-pwa`, `generateSW`) précache : après un
  changement d'icône ou d'asset statique, vérifier que la version du cache
  bouge, sinon les appareils installés gardent l'ancien.

---

## Commandes

```bash
npm install                 # une fois
npm run dev                 # Vite sur le port 5173 (occupé par la V2 ? → --port 5174)
npm run build               # tsc --noEmit + vite build : le minimum avant un commit
npm run lint
npm run test:parcours       # 216 contrôles des fonctions du parcours, sur une base simulée
npm run test:recettes       #  47 contrôles du Palier et de la nutrition héritée
npm run test:images         #  14 contrôles du rapprochement photo ↔ référence
npm run test:filtres        #  57 contrôles du filtrage et du comptage à facettes
npm run test:visite         #  31 contrôles de la visite guidée (placement, ancrages)
npm run test:acces          #  55 contrôles de la règle d'accès et de la fin de cure
npm run test:sql            # rejoue les scripts de docs/sql-production/ sur un vrai PostgreSQL
```

Les sept bancs tournent sans réseau et sans identifiants. Les passer tous
avant un commit prend une minute ; `npm run build` ne vérifie que les types.

Variables (`.env`, jamais commité) : `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`.
Les fonctions Netlify liront en plus `SUPABASE_SERVICE_ROLE_KEY`, `ADMIN_CODE`,
`SEUIL_DEBLOCAGE` (0.9), `APPAREILS_MAX` (4) — à définir dans Netlify le jour
de la bascule, pas avant.
