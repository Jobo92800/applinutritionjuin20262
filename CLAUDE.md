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
| **V2 thérapeute** | fiches clientes, BioPortrait, contrats, stock, Airtable | `Th-rapeute-Appli-2026` (`~/Desktop/mabeautyplus-v2`, son `CLAUDE.md` fait foi) | `kefvxglmybbbcdcautcm` | pas encore aux thérapeutes |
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
| Déblocage | **Le serveur décide.** Le navigateur envoie les secondes traversées (bitset), le serveur compte, seuil 90 %. **Avancer compte comme écouté** (décision du 15/09/2026 : souplesse plutôt que contrôle), reculer ne décoche rien. La validation à 90 % ne coupe jamais l'épisode : la célébration attend la fin. |
| Appareils | 4 par cliente ; au-delà, le plus ancien laisse sa place. Jamais de blocage. |
| Base | Tout dans le Supabase nutrition `epokhtkwibgabwvobusl`. Il n'a que **quelques testeuses** : on peut restructurer sans rattrapage de données. |
| Comptes | Supabase Auth email + mot de passe. Créés par le centre (V2 ou onglet Clientes). **L'inscription libre reste possible mais invisible** (décision du 16/09/2026) : `register()` reste dans `AuthContext`, « Allow new users to sign up » reste activé dans Supabase — un futur système d'abonnement remettra le bouton derrière un paiement. Ne pas « corriger ». L'ancien écran d'inscription est dans l'historique (commit `dd64d7b`). |
| Branche | Tout le chantier vit sur la branche **`parcours`**. `main` reste ce qui est en ligne. |
| Vocabulaire | Devant la cliente : « parcours », « étapes », « votre accompagnement ». Le mot « podcast » reste dans le code et l'admin. |

---

## Charte graphique

**La DA MAbeautyplus de septembre 2026**, appliquée au hexadécimal près le
18 septembre (document de référence : `DA-MAbeautyplus-charte-a-coller.md`,
skill `mabeautyplus-da`). Six principes, dont quatre se voient partout ici :

| Règle | Ce que ça donne dans l'app |
|---|---|
| **L'aqua structure, le rose décide** | Une seule zone rose par écran, et c'est l'action : « Commencer » sur le parcours, « Ajouter » sur les courses. Tout le reste est teal. |
| **Le titre est fin, l'idée est grasse** | Les titres de page sont en Poppins **300** avec deux ou trois mots en **600** : classe `.titre-1` et `<b>` (« Votre **parcours** MAbeautyplus »). Jamais un grand titre entier en gras. |
| **Des filets, pas des ombres** | Une carte dans le flux a un filet 1px, pas d'ombre. Les quatre ombres du système (`shadow-carte`, `flottante`, `cta`, `profonde`) sont les seules, toutes décalées vers le haut. |
| **Trois dégradés, pas un de plus** | `bg-degrade-marque` (barres de progression), `bg-degrade-profond` (le hero de l'accueil, les en-têtes de célébration), `bg-halo-haut` (le fond). Aucun dégradé en fond de bloc ni sur un bouton. |

**Les jetons.** `tailwind.config.js` porte la palette. Les valeurs commentées
sont les jetons de la charte, repris tels quels ; les crans intermédiaires
qu'une échelle Tailwind réclame et que la charte ne nomme pas sont
**interpolés en Lab entre deux jetons voisins** — aucune teinte n'est inventée
à côté de la palette. Les jetons sont aussi disponibles sous leur vrai nom
(`bg-mab-rail`, `text-mab-aqua-texte`, `border-mab-filet-aqua`,
`bg-mab-terrain-2-fond`…) : **c'est ce qu'il faut écrire pour du neuf.**

**Le piège du contraste.** `aqua` (#3BBFBF) est à 2,2:1 et `aqua-profond`
(#2AA5A5) à 3,0:1 : ni l'un ni l'autre n'écrit en petit corps, et le blanc ne
se pose pas dessus. Ce qui porte du texte descend sur **`aqua-texte`**
(#1F7F7F, 4,8:1) — `marine-700`, et `text-mab-aqua-texte` pour les capitales.
Les aplats sans texte (pastilles, coches, jauges) gardent l'aqua.

**Comment ça tient sans avoir réécrit trente écrans :** l'application avait
été écrite avec les palettes par défaut de Tailwind. `tailwind.config.js`
**redéfinit ces noms** — `green`, `blue`, `indigo`, `cyan`, `emerald`,
`yellow` deviennent l'aqua ; `purple`, `pink`, `orange`, `violet` le rose ;
`gray` l'ardoise. Un `bg-green-600` écrit en 2025 est donc teal aujourd'hui.
`red` reste aux erreurs, sur l'encre `erreur` (#C0392B) avec des teintes
pâles douces. Pour un nouvel écran, préférer les vrais noms — `mab-*`,
`marine`, `rose`, `ardoise`.

**Les classes d'écriture** (`src/index.css`) : `.titre-1`, `.titre-2`,
`.chapeau`, `.surtitre` (CAPITALES en aqua-texte), `.bouton-action` (pilule
rose, 56px sur téléphone / 52px au-dessus), `.bouton-second`.

**Aucun mouvement au survol** : couleur, filet et opacité seulement, 150–200 ms.
Pas de déplacement, pas d'agrandissement ; `prefers-reduced-motion` respecté.

**Le logo** est celui de l'application (`public/logo.svg`), déjà le bon : la
DA ne le touche pas.

**Vérifier :** `python3 <skill mabeautyplus-da>/scripts/audit_da.py src`.
Cible atteinte le 18/09 : **100 % de jetons exacts dans `src/`**, zéro couleur
hors palette, zéro dégradé interdit, zéro ombre hors système.

---

## Conventions de code

Héritées de ce qui existe — le dépôt a été généré avec Bolt puis repris à la main.

- **Identifiants en anglais** (`loadPodcasts`, `updatePodcastOrder`), **textes,
  commentaires et messages d'erreur en français.**
- React 18 + TypeScript strict, Vite 5, Tailwind 3 avec la palette de marque
  (voir Charte graphique), icônes `lucide-react`.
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

---

## Le chantier « parcours »

État au 16 septembre 2026 — **phases 0 à 3 faites. Reste la phase 4, la bascule, avec Jonathan.**

| Phase | Contenu | État |
|---|---|---|
| 0 | Branche `parcours`, ce fichier, vérifier que l'app tourne en local | fait — sauf le serveur local, bloqué par une permission macOS (voir Pièges) |
| 1 | Migration SQL : `fichier` et `actif` sur `podcasts` (`duration` sert déjà de durée réelle), tables `progression` / `appareils` / `acces_log`, bucket privé, RLS | **écrite** (`20260911000000_parcours_audio.sql`, syntaxe vérifiée), **à passer par Jonathan** dans l'éditeur SQL avant les tests de la phase 3 |
| 2 | Fonctions Netlify + API admin pour la V2 + banc d'essai porté | **fait** — `parcours-core.js`, 4 fonctions, 4 routes dans `netlify.toml`, 56 contrôles (`npm run test:parcours`). Jamais exécuté contre la vraie base : ça viendra avec la phase 3 |
| 3a | Comptes : inscription libre fermée (`LoginForm`), onglet **Clientes** de l'admin (`ClientesPanel`, via `src/lib/parcoursApi.ts`), l'API admin accepte le jeton d'un profil `role = 'admin'` en plus du code | **fait** — l'inscription libre est volontairement laissée possible côté Supabase (voir Décisions) |
| 3b | Écrans cliente : frise du parcours, lecteur avec comptage, reprise | **fait** — `Parcours.tsx`, `ParcoursLecteur.tsx`, `lib/parcoursEcoute.ts` ; `PodcastList` / `PodcastModal` supprimés ; l'entrée de menu s'appelle « Mon parcours ». Vérifié de bout en bout sur le banc UI (lecture, sauts, validation sans coupure, célébration à la fin, enchaînement) |
| 3c | Dépôt des MP3 dans le bucket privé depuis `PodcastFormModal` | **fait** — adresse d'envoi signée par le serveur, durée lue dans le fichier, plus de champ URL ; « Écouter » (adresse signée 1 h) remplace « Télécharger » dans la liste d'admin ; la cure 1 mois n'est plus proposée. `audio_url` devient facultatif dans la migration |
| 4 | Bascule, **avec Jonathan, étape par étape** | **4a fait** : migration SQL passée sur `epokht…` le 16/09 (32 podcasts, bucket privé créé). **4b prêt** : action `migrer-audio` + bandeau « Rapatrier dans le bucket privé » dans l'admin (copie serveur depuis l'ancien bucket public, un clic, ré-exécutable). Faits le 16/09 : déploiement de branche (`parcours--applinutritonjuin2026.netlify.app`), `ADMIN_CODE` posé, rapatriement des 32 audios, V2 repointée sur la branche avec le relais de transition, charte graphique. **Prêt** : import des clientes de Mon Parcours (voir ci-dessous). **16/09 soir : fusionné dans `main`, en production** (`3d2fa0c`), 39 clientes importées. Restent pour le jour J : V2 `PODCAST_API_URL` → production, relancer l'import, rediriger `parcours.mabeautyplus.fr`, retirer relais + `EXPORT_CODE` + fonction SQL, rendre privé ou vider l'ancien bucket `podcast-audio` |

**Procédure d'import des clientes de Mon Parcours** (une fois, avec Jonathan) :
1. Mon Parcours : passer `supabase/migrations/20260916_export_hachages.sql` dans son
   Supabase (`oioluj…`), poser `EXPORT_CODE` (phrase longue) dans Netlify
   *applipodcast*, déployer le commit qui porte l'action `exporter`.
2. Nutrition : poser `MON_PARCOURS_EXPORT_CODE` (la même phrase) dans Netlify,
   reconstruire la branche.
3. Administration → Clientes → **« Importer depuis Mon Parcours »**. Ré-exécutable.
   Les comptes gardent leur mot de passe (hachage transféré), la progression est
   recopiée par cure et numéro d'étape. Les cures A et les comptes jamais activés
   sont ignorés et listés.
4. Refermer : retirer `EXPORT_CODE` des deux côtés, `drop function export_hachages()`.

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
- **Chrome émet `timeupdate` avant `seeked`.** Un marqueur qui se cale sur la
  position à chaque `timeupdate` ne voit donc jamais le saut au moment de
  `seeked`. Détecter un saut par la distance parcourue (`s > dernière + 1`),
  pas par l'événement. Corrigé dans le lecteur React ; à corriger aussi dans
  Mon Parcours.
- **Un effet React dont le nettoyage coupe le son doit avoir `[]` en
  dépendances**, et lire ses callbacks via des refs. Sinon chaque changement
  d'état recrée les callbacks et rejoue le nettoyage — le lecteur se mettait en
  pause tout seul à la validation.
- **Le banc d'essai simule Supabase, il ne le remplace pas.** Il a laissé
  passer les deux bugs Storage ci-dessus parce que son serveur factice ignore
  le corps des requêtes. Toute nouvelle route Storage se vérifie en vrai.
- **`pbcopy` sans `LC_CTYPE=UTF-8` corrompt les accents** dans le presse-papier
  (« R√©int√©grer »). Et `pbpaste` refait la conversion inverse, donc la
  vérification en terminal ne voit rien. Toujours `LC_CTYPE=UTF-8 pbcopy`.
- **Le lanceur de prévisualisation de l'app Claude n'a pas accès au Bureau**
  (« getcwd: Operation not permitted »), même une fois « Claude » autorisé
  dans Fichiers et dossiers : ce sont les processus auxiliaires `claude`
  (huit entrées) qui lancent les serveurs, chacun avec sa propre permission.
  Contournement en place : **un worktree git hors du Bureau**,
  `~/.claude-worktrees/nutrition-parcours`, sur la branche `parcours` (le
  dossier du Bureau reste sur `main`). C'est là qu'on développe et qu'on
  commite ; les commits vont dans le même dépôt.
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
npm run test:parcours       # contrôles des fonctions du parcours sur une base simulée
npm run dev:banc            # le banc en serveur (port 8124) pour faire tourner l'app en local
```

**Voir l'application tourner sans identifiants ni vraie base :** retirer `.env`
(l'app passe en mode démo, compte admin fictif), lancer `npm run dev:banc`
dans un terminal et `npm run dev` dans un autre. Vite envoie `/api` au banc,
qui traite tout appel sans jeton comme la cliente démo (admin, cure 3 mois) et
peuple l'onglet Clientes de deux fiches. Le worktree est dans cet état
(`.env` renommé `.env.hors-service`).

```bash
```

Variables (`.env`, jamais commité) : `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`.
Les fonctions Netlify lisent en plus `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`
(déjà là pour les push), `ADMIN_CODE` (posé le 16/09), `SEUIL_DEBLOCAGE` (0.9),
`APPAREILS_MAX` (4).

**E-mails (16/09/2026)** : Supabase Auth envoie par le **SMTP Brevo**
(`smtp-relay.brevo.com`, login = l'e-mail du compte Brevo, clé SMTP « Mot de
passe oublié »), expéditeur `contact@mabeautyplus.fr` — le seul expéditeur
Brevo dont le domaine est authentifié (DKIM + DMARC) ; ne jamais utiliser
l'expéditeur Gmail, il part en indésirables. Le blocage d'IP de Brevo doit
rester **désactivé pour les clés SMTP** (Supabase envoie depuis des adresses
changeantes). Modèles « Reset password » et « Invite user » en français,
Site URL et Redirect URLs sur l'adresse de production, plafond d'envoi à 30/h.
Testé : « Mot de passe oublié » arrive et fonctionne.

**Notifications du parcours (17/09/2026)** : à la validation d'une étape,
`progression.js` envoie « Étape validée 🎉 » avec le titre de la suivante
(`notifierCliente` dans `parcours-core.js`, transport `web-push` de
`push-core.js`) ; `scheduled-push` appelle `rappelsParcours()`
(`netlify/lib/parcours-rappels.js`) tous les jours à 18 h Paris : rappel aux
clientes abonnées, silencieuses depuis 7 jours, **qui ont déjà ouvert leur
parcours ici** (les importées qui écoutent encore sur Mon Parcours ne sont pas
rappelées), au plus une fois par semaine (journal `rappel-parcours`). Le
service worker n'affiche pas un push `tag: parcours` si l'app est visible.
`/?page=podcasts` ouvre directement le parcours. L'invitation à activer se
cache si la permission est refusée ou si la cliente l'a fermée
(`localStorage mbp_rappels_refuses`). Le banc remplace le transport
(`definirTransportPush`) pour vérifier ce qui partirait.

**Fiches récap PDF (17/09/2026)** : une par cure et par étape — les deux
variantes ne diffèrent que par l'en-tête (« Cure 3 mois · Semaine 1 sur 12 »),
mais la cliente doit voir la sienne. Colonne `podcasts.fiches` (jsonb, cure →
chemin dans le bucket privé, dossier `fiches/`), signée par `/api/audio` avec
l'audio et affichée dans le lecteur (« Fiche récap de l'étape »). Dépôt
groupé dans l'admin (`FichesPdfImport`) : les fichiers sont reconnus à leur
nom `MAB_Cure{3|6}mois_S{nn}_….pdf`, S00 = étape 1. Migration
`20260917000000_fiches_pdf.sql` (colonne + `application/pdf` autorisé dans le
bucket). Les 38 fiches sont dans
`~/Desktop/Nouveau Site MAbeautyplus/fiches PDF podcast /` ; la S24 « Bilan
final » n'a pas d'épisode : **l'audio n'est pas encore enregistré** (Jonathan
le refera). Le jour venu : Nouveau podcast en cure 6 mois (il se place en
dernier, étape 25), déposer le MP3, puis redéposer la fiche S24.

**L'épisode hors connexion (05/10/2026)** : elles écoutent en voiture, dans
le métro. L'audio vit dans un bucket privé derrière une adresse signée 2 h —
mettre l'adresse en cache ne servirait à rien, c'est le **fichier** qu'on
garde. `src/lib/audioHorsLigne.ts` : IndexedDB (`mbp-parcours` / `episodes`,
clé = numéro d'étape), `garder()` lit le flux pour afficher la progression
quand le serveur annonce la taille, et demande `navigator.storage.persist()`
— un refus n'est pas un échec. **Toutes les lectures sont silencieuses** :
sans IndexedDB (navigation privée, quota), elles rendent `null`/`[]` et
l'application se comporte comme avant. Bouton sous le lecteur (« Garder pour
écouter sans réseau » → « Disponible hors connexion · 7,2 Mo » + corbeille),
et la frise marque les étapes gardées. **Le lecteur préfère la copie locale**
et n'échoue plus si le serveur ne répond pas quand elle existe ; la durée
vient alors du fichier lui-même (`loadedmetadata` le gérait déjà). Oublier un
épisode repasse sur l'adresse signée **sans perdre la position**.

**Le jour de pesée (05/10/2026)** : « choisissez un jour fixe hebdomadaire
pour vous peser, le matin à jeun » — la première consigne de l'introduction,
le rituel central de la méthode, et le seul que l'application ne soutenait
pas. Colonne `profiles.jour_pesee` (smallint ISO, 1 = lundi … 7 = dimanche,
NULL = aucun rappel ; migration `20261005120000_jour_de_pesee.sql`). Choix
dans `JourDePesee.tsx`, **sur la page Suivi**, à côté de la courbe — pas
enfoui dans Compte : c'est là qu'elle se pèse. Re-cliquer sur son jour
l'enlève. `netlify/lib/rappels-pesee.js` → `rappelsPesee(jourIso, date)`,
appelé par `scheduled-push` à **8 h de Paris** (`parisNow` compte dimanche =
0, la colonne suit l'ISO : la conversion est dans la fonction). Ne rappelle
jamais : sans jour choisi, sans abonnement push, **si elle s'est déjà pesée
ce matin**, si elle est suspendue, ou si elle l'a été dans les 6 derniers
jours (journal `rappel-pesee`). `tag: 'pesee'` — le service worker masque la
notification quand l'application est déjà visible, comme pour le parcours.

**Composer sa semaine, et la bonne version (05/10/2026)** : deux ajouts qui
partagent le même calcul, `src/lib/cibleRepas.ts` — la journée se répartit
entre les repas (`PART_DU_REPAS` : 30 / 40 / 30 %, collation 12 % en plus),
d'où la cible calorique d'un plat.
**La bonne version** (`RecipeModal`) : la fiche présélectionne la version la
plus proche de cette cible, avec la pastille « Adaptée à vos besoins ». Les
autres restent à un clic, et **dès qu'elle en choisit une, on ne la contredit
plus** tant que la fenêtre est ouverte. On ne conseille rien quand les
versions se valent à moins de 12 % (`choixUtile`) : désigner une version
identique aux autres n'apprend rien. Le repas visé peut être passé en prop
(`repas`) ; sinon il se déduit des catégories de la recette.
**Composer ma semaine** (`src/lib/composerSemaine.ts`, bouton dans
`MealCalendar`) : un plat dans chaque case **encore libre** des trois repas
principaux (`CASE_PRINCIPALE` — le plat, pas l'entrée ni le dessert). Trois
cercles du plus exigeant au plus large : catégorie + ses préférences + la
consigne du parcours, puis sans la consigne, puis sans la catégorie. **Ses
préférences alimentaires ne s'assouplissent jamais** ; la consigne, si. On
évite de resservir tant qu'il reste des recettes fraîches. **Rien de ce
qu'elle a posé n'est touché** — relancer le bouton répond « votre semaine est
déjà complète ». Les deux règles sont des modules sans dépendance, vérifiés
par le banc (`npm run test:parcours`).

**Le retour vers la thérapeute (05/10/2026)** : la V2 lit ici ce que fait la
cliente entre deux rendez-vous. Action **`activite`** sur
`/api/admin-parcours` (`netlify/lib/activite-cliente.js`), authentifiée par
l'`x-mbp-code` habituel, interrogée **par email** — la seule clé que les deux
applications partagent. Elle rend : dernière ouverture et `jamaisVenue`,
avancement du parcours avec les jours depuis la dernière écoute, les pesées
**saisies par la cliente** (la V2 a déjà celles du centre) avec l'écart depuis
la première, les cases cochées de la semaine et les jours parfaits sur sept,
les repas planifiés. Volontairement **pas** ses messages ni ses photos de
repas. Un email sans compte répond `null`, jamais une erreur.
Côté V2 : `CarteActiviteCliente` en tête de l'onglet Parcours audio, et
**deux secrets séparés** sur la fonction Edge `acces-parcours-audio` —
`NUTRITION_API_URL` et `NUTRITION_ADMIN_CODE` (= l'`ADMIN_CODE` de Netlify
ici). Séparés de `PODCAST_API_URL`, qui pilote la **création** de compte et
reste sur Mon Parcours depuis le 28/09 : lire et créer sont deux sujets.
Secrets absents → la carte ne s'affiche pas, rien ne casse.

**Les recettes de la semaine (05/10/2026)** : l'épisode de la semaine dicte
ce qu'on cuisine. Deux colonnes sur `podcasts` — `consigne` (la phrase que
l'épisode prononce) et `filtres` jsonb (`{preferences[], categories[],
caloriesMax}`, toutes les clés facultatives) — migration
`20261005000000_recettes_de_la_semaine.sql`. `/api/parcours` les livre **sur
les étapes ouvertes seulement**, comme le reste du contenu. Côté cliente :
`RecettesDeLaSemaine.tsx` sous l'étape du moment (3 recettes + passage vers
la liste), et un bandeau dans `RecipeList` avec le filtre appliqué, **levable
d'un geste** (la croix) et remettable — on accompagne, on n'enferme pas.
La règle vit **seule et sans import** dans `src/lib/consigneRecettes.ts`
(`respecteLaConsigne` : toutes les préférences exigées, au moins une
catégorie, le plafond) — c'est ce qui permet au banc de l'exécuter telle
quelle. `src/lib/semaineParcours.ts` la réexporte et tient le cache 5 min
partagé par les deux écrans (`oublierLaSemaine()` à la validation d'une
étape). Saisie dans `PodcastFormModal` (bloc « Les recettes de cette
semaine »), **avec l'aperçu en direct** : « 20 recettes sur 43 respectent
cette consigne », ou l'avertissement quand le filtre ne trie rien (il gardait
41 recettes sur 43 pour les semaines 2 à 4) ou n'en laisse aucune. Côté
cliente, le compte est honnête — « 20 recettes **sur 43** pour votre
semaine » — et une liste vide propose de lever le filtre. **Tout est facultatif** : sans consigne, l'application est
exactement celle d'avant. Les consignes des semaines 1 à 5 sont proposées
dans `~/Desktop/Nouveau Site MAbeautyplus/Consignes de la semaine -
proposition.sql`. Limite connue : le filtre ne sait pas dire « féculents au
déjeuner mais pas au dîner » — la phrase porte la nuance, le filtre ouvre la
catégorie. Une règle par repas demanderait un autre modèle.

**Mon profil — le BioPortrait (18/09/2026)** : un onglet « Mon profil »
(`MonProfil.tsx`, page `profil`) montre à la cliente son BioPortrait tel qu'il
a été établi au centre : profil × terrain dominants avec les mots du barème
(`AX[].name/sig/feel/imp`, balises retirées), la phrase de synthèse, les dix
jauges (seuil de présence 60, même règle que la V2), les mesures InBody
(`bilans.inbody.mesures`), le complément orienté par le terrain
(`TERRAIN_COMPL`), le texte libre, le PDF du BioPortrait, et les mensurations
d'une date à l'autre. **Rien n'est copié : `/api/profil` (`netlify/functions/
profil.js`, `netlify/lib/v2-core.js`) lit la base de la V2** en lecture seule
avec sa clé de service — secrets Netlify `V2_SUPABASE_URL` et
`V2_SUPABASE_SERVICE_ROLE_KEY`. Rapprochement sur **l'email** du compte
(`clientes.email`, sans tenir compte de la casse, toutes les fiches qui le
portent). Seuls les bilans `termine` de famille `perte_de_poids` avec un
profil sont montrés, chacun lu dans **sa** version de barème
(`bareme_empreinte`) ; l'anti-âge et le bilan santé restent au centre. Le PDF
vient de `bilans.bioportrait_pdf` (base64, gardé en base par la V2 après
l'envoi à Airtable) — servi à part (`?document=<id>`), jamais chargé dans la
liste (`bioportrait_pdf=not.is.null` pour savoir s'il existe). Sans fiche V2 :
« Votre BioPortrait apparaîtra ici après votre bilan au centre ». Sans les
secrets : 503 `profil-indisponible`, message doux. Chaque consultation est
journalisée (`profil`). Le banc simule la V2 (`tablesV2`, `journal.v2`).
Safari n'ouvre un onglet que dans le geste : la fenêtre est ouverte avant
l'appel, puis reçoit le PDF ; en PWA installée, téléchargement.
**Les pesées de séance** (`seances.poids`, 18/09) arrivent dans la même
réponse (`poids[]`) et se lisent dans l'onglet Suivi avec les pesées de la
cliente : `WeightEntry.source = 'centre'`, badge « Pesée au centre », ni
modification ni suppression — c'est la thérapeute qui les tient. Rien n'est
écrit dans `weight_entries`. **Sur la courbe, un point plein vient du centre,
un point creux de la cliente** — même couleur, même courbe, ce sont les mêmes
mesures : on distingue seulement qui les a prises. La légende ne montre cette
paire que si au moins une pesée du centre existe, et l'infobulle ajoute
« · au centre ». **Les mensurations du centre** (taille, poitrine,
hanches — les seules que la courbe trace) rejoignent l'entrée de la pesée du
même jour, ou font leur propre entrée sans poids (`WeightEntry.weight` est
devenu facultatif : « Poids actuel », IMC et l'historique ne comptent que les
entrées pesées). `profilApi.etat()` garde sa réponse 3 min, liée au jeton de
session.

**Aide et guide (18/09/2026)** : page « Aide » (`Aide.tsx`, page `aide`, menu)
= le guide dans l'application, une carte par écran, le réglage des
notifications (`PushNotificationSettings`) dans la carte qui l'explique, un
bouton vers chaque page. Le PDF (`public/guide-application.pdf`, 10 pages)
est produit depuis `docs/guide-cliente/guide.html` (procédure dans son
README) ; les deux disent la même chose, les changer ensemble. Le banc
accepte `BANC_CLIENTE=1` et le front `?demo=cliente` pour des captures en
vue cliente.

**Relais de transition** — `MON_PARCOURS_API_URL` (`https://applipodcast.netlify.app/api/admin`)
et `MON_PARCOURS_ADMIN_CODE` (le code de Mon Parcours) : tant qu'ils sont
posés, chaque compte créé ici (par la V2 ou l'onglet Clientes) est aussi créé
sur Mon Parcours avec le même mot de passe, et un renvoi d'invitation part des
deux côtés. Mon Parcours est appelé **en premier** : s'il refuse, la
thérapeute voit l'erreur (`relais-refuse`) et rien n'est créé ici. **À retirer
le jour de la bascule** : le relais disparaît de lui-même.
