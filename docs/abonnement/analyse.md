# L'abonnement à 4,99 € — analyse avant construction

*Rédigé le 8 décembre 2026, avant d'écrire une ligne de code. Ce document est
l'état de la réflexion : ce qui existe déjà, ce qui manque, ce qui est
dangereux, et dans quel ordre il faut s'y prendre.*

---

## 1. Ce que le code sait déjà faire

Trois choses sont déjà en place, et elles changent beaucoup la difficulté du
chantier.

**Il y a un endroit où du code serveur tourne.** `netlify/functions/` contient
déjà sept fonctions, et `netlify.toml` les expose sous `/api/…`. C'est la
condition sine qua non d'un paiement : la clé secrète Stripe et la décision
« elle a payé » doivent vivre là, hors de portée du navigateur. Sans cela il
aurait fallu tout monter. Avec cela, le paiement est une fonction de plus.

**Il y a déjà un outillage serveur réutilisable**, dans
`netlify/lib/parcours-core.js` :

| Outil | Ce qu'il fait | Ce qu'il apporte au paiement |
| --- | --- | --- |
| `utilisateurDuJeton()` | vérifie le jeton Supabase de la cliente | on sait *qui* paie, sans la croire sur parole |
| `db` | lit et écrit avec la clé de service | la base se modifie côté serveur uniquement |
| `tropDAppels()` | limite le débit par IP | une fonction de paiement ne se martèle pas |
| `journaliser()` | écrit dans `parcours_acces_log` | il y aura une trace de chaque ouverture d'accès |

**Il y a déjà une notion de niveau d'accès.** `profiles.subscription_tier`
vaut `'1_month'`, `'3_month'`, `'6_month'`, `'admin'` ou `'user'`, et c'est
elle qui ouvre le parcours audio (`parcours-core.js`) et filtre les podcasts
(`podcasts.access_tiers`). Le tuyau existe donc : l'abonnement n'a pas à
inventer un système d'accès, il a à en corriger deux défauts.

**Et il n'y a pas d'inscription libre.** `LoginForm.tsx` le dit en commentaire :
le compte est ouvert par le centre. La population est donc fermée — seules des
clientes MAbeautyplus existent dans l'application. C'est une chance : il n'y a
pas de parcours « je crée un compte et je paie » à construire, donc pas de
fraude à l'inscription, pas de comptes fantômes, pas de cartes volées testées
sur le formulaire. Le paiement ne rencontre que des femmes que le centre
connaît déjà.

---

## 2. Les trois défauts à corriger avant d'encaisser le premier euro

### 2.1 La cliente peut s'accorder elle-même ce qu'elle veut — à corriger d'abord

Dans `supabase/migrations/20250609150843_throbbing_bush.sql` :

```sql
CREATE POLICY "Users can update own profile"
  ON profiles
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = id);
```

Cette règle dit : « tu peux modifier ta ligne ». Elle ne dit pas *quelles
colonnes*. Or sur cette même ligne se trouvent `role` et `subscription_tier`.
Aucune migration ultérieure ne la restreint, et aucune ne retire à
`authenticated` le droit d'écrire sur ces colonnes.

Conséquence, telle que le code est écrit : une cliente connectée peut envoyer
depuis son navigateur, avec la clé publique de l'application qui est dans le
bundle JavaScript :

```js
supabase.from('profiles').update({ role: 'admin', subscription_tier: '6_month' }).eq('id', monId)
```

Et ce n'est pas qu'un affichage : `admin-parcours.js` ligne 99 autorise
l'administration en relisant `profiles.role` dans la base. Le `role` qu'elle
se serait écrit serait donc cru par le serveur.

Il faut une manœuvre technique pour y arriver — aucune cliente ne le fera par
hasard. Mais **greffer un abonnement payant sur cette colonne, c'est mettre en
vente quelque chose que l'acheteuse peut se servir gratuitement**. Et le jour
où ce sera payant, quelqu'un cherchera.

La correction est courte, et elle se fait **par liste blanche** : on retire à
la cliente le droit d'écrire sur la table, puis on lui rend nommément les
treize colonnes de son profil nutritionnel (poids, taille, objectif,
préférences, jour de pesée…). Tout le reste lui est fermé, **y compris les
colonnes qui n'existent pas encore** — les deux dates d'accès de l'étape
suivante sont donc protégées sans qu'on ait à y penser.

C'est plus robuste que la liste noire (`REVOKE UPDATE (role, …)`) et que le
`WITH CHECK` qui compare l'ancienne et la nouvelle valeur : ces deux-là
s'oublient à la colonne suivante, et la porte se rouvre sans bruit.

*Écrit : `docs/sql-production/10 - Verrou du profil.sql`. Il reste à le passer
dans l'éditeur SQL de Supabase.*

**Cette correction est à faire de toute façon, abonnement ou pas.** Elle ne
dépend d'aucune des décisions qui restent à prendre.

### 2.2 Une étiquette ne s'éteint jamais

`subscription_tier` est un mot, pas une date. Rien dans la base ne dit quand
l'accès s'arrête. Aujourd'hui ce n'est pas grave : une cure se termine, la
cliente reste dans l'application, et personne n'y perd. Avec un abonnement
payant, c'est fatal dans les deux sens :

- elle arrête de payer, et rien ne reprend l'accès ;
- elle paie, et il faut qu'une main humaine aille écrire son niveau.

**Un accès payant se stocke en date, jamais en étiquette.** La question que le
code doit savoir poser n'est pas « quel est son niveau ? » mais « jusqu'à quand
son accès est-il valable ? », et la réponse se compare à l'heure courante.

### 2.3 Deux autorités sur une seule colonne

C'est le piège le plus coûteux, parce qu'il ne se voit qu'en production, chez
une cliente, un jour précis.

Deux choses vont vouloir décider de son accès :

- **la cure**, montée par le centre dans la V2, qui comprend l'abonnement dans
  son prix pendant 1, 3 ou 6 mois ;
- **l'abonnement Stripe**, qu'elle prend ensuite pour continuer.

Si les deux écrivent dans la même case, elles s'écrasent. Les deux bugs sont
faciles à écrire et pénibles à vivre :

> Elle s'abonne au cinquième mois d'une cure de six. Le jour où la cure finit,
> le code « remet à zéro » son accès — et coupe un abonnement qu'elle paie.

> Elle finit sa cure, s'abonne, le prélèvement passe. Le centre lui ouvre une
> cure supplémentaire. Le code écrase la date Stripe — elle paie dans le vide.

La forme qui supprime cette classe entière de bugs : **deux droits
indépendants, et l'accès est le plus généreux des deux.**

```
acces_cure_jusqu_au          <- écrit par le centre / dérivé de la cure
acces_abonnement_jusqu_au    <- écrit par le webhook Stripe, et par lui seul
```

```
accès ouvert  =  max(acces_cure_jusqu_au, acces_abonnement_jusqu_au) > maintenant
```

Aucune des deux sources ne connaît l'autre, aucune ne peut abîmer l'autre, et
la règle d'accès est une ligne de code pur qu'on peut tester sans base, sans
réseau et sans Stripe — comme les 31 vérifications de la visite guidée.

---

## 3. L'architecture proposée

### 3.1 Stripe, et le plus haut niveau d'hébergement possible

Stripe est le bon choix, et pas seulement par habitude : c'est le seul
prestataire dont l'offre d'abonnement (Stripe Billing) couvre déjà ce qui fait
mal — l'authentification forte européenne, les relances de carte expirée, les
factures, le portail de résiliation. Écrire tout cela nous-mêmes serait
plusieurs semaines, et chaque semaine serait un bug de facturation chez une
cliente.

Deux façons de l'intégrer, et le choix n'est pas neutre pour cette clientèle :

| | **Stripe Checkout (page hébergée)** | **Payment Element (formulaire chez nous)** |
| --- | --- | --- |
| Où la carte est saisie | sur une page Stripe | sur une page MAbeautyplus |
| Notre exposition PCI | la plus faible possible (SAQ-A) | plus lourde |
| Apple Pay / Google Pay | inclus, sans code | à brancher |
| Grands caractères, langue, accessibilité | tenu à jour par Stripe | à notre charge |
| 3-D Secure, échecs, reprises | gérés | à gérer |
| Maîtrise du design | faible | totale |

**Checkout, sans hésiter.** Une page de paiement bien faite pour une femme de
soixante-dix ans sur un téléphone, c'est un métier ; Stripe le fait et le
maintient. Et surtout : **aucun numéro de carte ne traverse jamais notre
code**. C'est la seule architecture où une faille chez nous ne peut pas faire
fuiter une carte bancaire — il n'y en a pas à faire fuiter.

Le prix à payer est esthétique : la cliente voit une page Stripe aux couleurs
MAbeautyplus (logo et couleur primaire se règlent) mais pas exactement notre
charte. C'est un bon échange.

### 3.2 Le piège numéro un : la clé secrète

L'application est bâtie avec Vite. **Toute variable qui commence par `VITE_`
est recopiée dans le JavaScript envoyé au navigateur.** Le `.env` actuel le
montre bien : `VITE_SUPABASE_ANON_KEY` est publique par construction, et le
commentaire des clés VAPID dit déjà la bonne règle — la privée va dans les
variables Netlify, pas dans le bundle.

Donc, écrit noir sur blanc pour qu'on ne s'y trompe jamais :

- `STRIPE_SECRET_KEY` → variable Netlify, **sans** préfixe `VITE_` ;
- `STRIPE_WEBHOOK_SECRET` → variable Netlify ;
- la clé *publishable* n'est même pas nécessaire avec Checkout côté serveur.

Une clé secrète nommée `VITE_STRIPE_SECRET_KEY` serait lisible par n'importe
qui ouvre le site, et permettrait de rembourser, de lire les clientes, de
créer des paiements. C'est l'erreur la plus courante sur ce type de projet.

### 3.3 Qui décide que l'accès s'ouvre

**Une seule source de vérité : le webhook.** Jamais le navigateur.

Le réflexe naturel est le mauvais : la cliente revient sur
`/merci?succes=true`, et on ouvre l'accès. Cette adresse, n'importe qui peut
la taper. Même un retour signé par Stripe ne suffit pas : elle peut fermer son
téléphone avant le retour, et son paiement sera pourtant passé.

Le seul fait qui compte est celui que Stripe nous envoie de serveur à serveur,
signé :

```
Stripe  ──POST signé──>  /api/stripe-webhook  ──>  acces_abonnement_jusqu_au
```

Ce que la fonction doit faire, dans cet ordre, sans exception :

1. **Vérifier la signature** (`stripe.webhooks.constructEvent`) avec le corps
   **brut** de la requête. Un webhook non vérifié, c'est une adresse publique
   qui offre des abonnements à qui la devine.
2. **Refuser les doublons.** Stripe réémet ses événements, et pas toujours
   dans l'ordre. Une table `stripe_evenements` avec l'identifiant de
   l'événement en clé primaire : s'il y est déjà, on répond 200 et on s'arrête.
   Sans cela, un même mois se compte deux fois.
3. **Ne jamais additionner.** On n'écrit pas « +1 mois » : on écrit la date de
   fin que Stripe donne (`current_period_end`). Un calcul relatif rejoué deux
   fois offre un mois ; une date absolue rejouée deux fois ne change rien.
4. **Écrire, puis journaliser** (`journaliser()` existe déjà).
5. **Répondre 200 vite.** Stripe réessaie si on traîne ou si on échoue — ce
   qui est souhaitable, à condition que le point 2 tienne.

Les événements qui comptent vraiment sont peu nombreux :
`checkout.session.completed` (elle vient de s'abonner),
`invoice.paid` (le mois est payé → on repousse la date),
`customer.subscription.deleted` (elle a résilié → on laisse la date courir
jusqu'à son terme, on ne coupe pas le mois qu'elle a payé), et
`invoice.payment_failed` (à surveiller, mais Stripe relance tout seul plusieurs
jours : couper au premier échec serait injuste et faux).

### 3.4 Le raccord cure → abonnement

C'est la partie qui demande le plus de soin, parce que c'est là que l'argent et
la relation se touchent.

L'intention est claire : **pendant la cure, l'abonnement est déjà payé** (il
est dans le prix de la cure) ; à la fin, la cliente peut continuer à 4,99 €.
Donc : aucun abonnement Stripe ne doit exister pendant la cure, et le premier
prélèvement doit tomber le lendemain de sa fin.

Stripe sait faire exactement cela, et c'est son outil le plus utile ici :
on crée l'abonnement avec un `trial_end` fixé **à la date de fin de cure**.
La carte est enregistrée et authentifiée tout de suite (3-D Secure pendant que
la cliente est là, attentive), et le premier euro ne part que le jour prévu.
Aucun cron à écrire, aucun double prélèvement possible, et si elle se désiste
pendant cette période elle n'a rien payé.

Le piège, à dire tout de suite : **la date de fin de cure peut bouger.** La V2
sait arrêter une cure en cours de route (`ModaleArretCure.tsx`) et en ouvrir
une supplémentaire (`ModaleNouvelleCure.tsx`). Si le `trial_end` a été posé une
fois pour toutes, il sera faux dans ces deux cas. Deux réponses possibles,
à trancher au moment de construire :

- la simple : on ne propose l'abonnement qu'**à la dernière séance**, quand la
  date ne bougera plus. Peu de code, aucun décalage, mais une fenêtre courte.
- la complète : un traitement quotidien compare la fin de cure et le
  `trial_end`, et ajuste. Plus juste, plus de code, et un traitement de plus à
  surveiller.

Mon avis : commencer par la simple. Le cas « sa cure s'arrête plus tôt que
prévu » se compte sur les doigts, et un décalage de quelques jours offerts est
moins grave qu'un prélèvement injustifié.

### 3.5 Le schéma complet, en une image

```
                      ┌──────────────────────────────┐
                      │  V2 — app des centres        │
   la thérapeute      │  cure signée, dates connues  │
   monte la cure  ──> └───────────────┬──────────────┘
                                      │  (lecture seule, par email,
                                      │   comme /api/profil le fait déjà)
                                      v
  ┌───────────────────────────────────────────────────────────────┐
  │  profiles (base nutrition)                                    │
  │    acces_cure_jusqu_au        <- la cure                      │
  │    acces_abonnement_jusqu_au  <- Stripe, et lui seul          │
  │    stripe_customer_id                                         │
  │  (ces colonnes : écriture réservée à la clé de service)       │
  └───────────▲───────────────────────────────────┬───────────────┘
              │                                   │
     POST signé de Stripe                  lecture par l'app
              │                                   │
  ┌───────────┴────────────┐              ┌───────v──────────────┐
  │ /api/stripe-webhook    │              │  accesOuvert(profil) │
  │  signature + doublons  │              │  fonction pure,      │
  └───────────▲────────────┘              │  testable hors ligne │
              │                           └──────────────────────┘
       ┌──────┴──────┐
       │   Stripe    │ <── page Checkout hébergée <── /api/abonnement-creer
       └─────────────┘                                (jeton vérifié,
                                                       débit limité)
```

Trois fonctions serveur suffisent :

| Route | Rôle |
| --- | --- |
| `POST /api/abonnement-creer` | vérifie le jeton de la cliente, retrouve ou crée son client Stripe, ouvre une session Checkout, renvoie l'adresse |
| `POST /api/stripe-webhook` | la seule à écrire les dates d'accès |
| `POST /api/abonnement-portail` | ouvre le portail Stripe : changer de carte, voir ses factures, résilier |

---

### 3.6 Comment la fin de cure se calcule (écrit le 8 décembre 2026)

**La règle, en une phrase** : du jour où la cliente signe son contrat, pour la
durée du parcours que la V2 lui accorde ce jour-là — trois mois ou six.

La V2 **ne stocke aucune date de fin de cure**, et c'est délibéré chez elle :
« aucun état dérivable n'est stocké ». Elle stocke la signature
(`programmes.date_validation`) et le parcours (`clientes.parcours_audio`,
`B` = 3 mois, `C` = 6 mois). On fait l'addition ici
(`netlify/lib/cure-v2.js`).

#### Pourquoi le parcours, et non la durée de la cure (corrigé le 8 déc. 2026)

Ce fichier a d'abord recopié la **formule de tarification** de la V2 : le soin
le plus long donne le tempo, 3 mois jusqu'à 13 séances, 4 jusqu'à 16, 5
au-delà, un mois de plus dès trois soins principaux. Une vraie cliente a
montré que c'était faux. Cure signée le 7 octobre 2026, la formule donnait
3 mois — fin le 7 janvier ; mais la V2 lui avait accordé un **parcours de six
mois**, qui court jusqu'en avril. On lui aurait réclamé 4,99 € trois mois
avant la fin de son accompagnement.

La formule de tarification sert à **composer une cure et à fixer le nombre de
chèques**. Elle ne dit pas ce qu'on a promis à la cliente. Ce qu'on lui a
promis, c'est le parcours, et c'est écrit sur sa fiche.

Décision de Jonathan, 8 décembre 2026 : « le temps accordé dans la V2, à
l'endroit où elle crée les accès ; pour le moment il n'y a que 3 et 6 mois, on
verra après pour le 1 mois ; et l'abonnement commence au moment où le contrat
est signé. »

Conséquence : le `subscription_tier` du compte nutrition (`3_month`,
`6_month`), que la V2 écrit au même moment, n'est plus une étiquette sans
valeur — c'est la même information, et il sert de **repli** quand la fiche V2
ne porte pas de parcours (compte créé avant la colonne, rattachement à la
main). La fiche décide, le compte dépanne.

#### Le filet : la dernière séance

On garde une seconde mesure, qui ne peut qu'allonger, et on retient la plus
lointaine des deux :

| | Ce qu'elle dit | Pourquoi |
| --- | --- | --- |
| Le parcours | signature + 3 ou 6 mois | c'est ce qui lui a été accordé |
| Le filet | dernière séance connue + un mois | une cure traîne : rendez-vous sautés, déménagement, hiver |

Le filet ne contredit pas la règle, il la protège du seul défaut qui coûte un
appel au centre : afficher un écran de paiement à une cliente qui était au
centre la semaine dernière. Quelques jours offerts ici ou là n'ont aucune
commune mesure avec cet appel-là. Il rattrape aussi, sans qu'on y pense, les
séances gagnées par parrainage.

**Une durée inconnue n'est pas devinée.** Pas de parcours lisible ni de cure
sur le compte, pas de date calculée : on garde celle déjà en base.

Trois choix du même esprit :

- une cure **arrêtée en route** garde sa fin. Elle l'a payée ;
  l'arrêt transforme le reste en avoir, il ne reprend pas ce qui a été donné ;
- on filtre sur l'**absence de date de validation**, pas sur le statut : un
  statut nouveau dans la V2 ne doit pas ouvrir un accès par surprise ;
- si la **V2 ne répond pas**, on renvoie la date déjà en base sans y toucher.
  Le pire moment pour fermer un accès est celui où le système qui le justifie
  est en panne.

Et il n'y a **aucun traitement de nuit** : fermer un accès ne demande rien
(une date passée se ferme toute seule, la règle compare à l'heure courante),
et l'ouvrir ne sert qu'à celle qui ouvre l'application. Le recalcul se fait
donc quand la cliente s'en sert, par `GET /api/acces`, et n'écrit que si la
date a changé.

---

## 4. Ce que ça coûte, et ce que la loi demande

### 4.1 Les frais, à 4,99 €

Stripe prélève, pour une carte européenne grand public, **environ 1,5 % +
0,25 €** par paiement réussi. Sur 4,99 € cela fait ≈ 0,32 €, soit **≈ 6,5 %**
— la part fixe de 0,25 € pèse lourd sur un petit montant. Stripe Billing peut
ajouter un pourcentage sur le volume facturé, à vérifier sur la page de prix
de Billing au moment de créer le compte.

Deux conséquences à garder en tête :

- un abonnement **annuel** (par exemple 49,90 € l'année) ne paie la part fixe
  qu'une fois : les frais tombent de ≈ 6,5 % à ≈ 2 %. À proposer à côté du
  mensuel plus tard, pas au départ.
- le **prélèvement SEPA** coûte moins cher par opération et parle à cette
  clientèle, mais il apporte le mandat, les rejets et leurs délais. À envisager
  dans un second temps, pas pour le premier jet.

### 4.2 La TVA

Un abonnement à une application est un service, vendu à des particuliers
français : **TVA 20 %**. Et un prix affiché à un consommateur s'affiche TTC.
Donc 4,99 € doit être un prix **TTC** — soit 4,16 € HT, 0,83 € de TVA. Si le
4,99 € avait été pensé hors taxe, le prix affiché deviendrait 5,99 € : ce n'est
pas le même argument commercial. À confirmer avec le comptable, et à régler
une fois pour toutes dans Stripe, qui le portera sur chaque facture.

### 4.3 La résiliation en trois clics

Depuis le 1ᵉʳ juin 2023, un professionnel qui permet de souscrire en ligne doit
offrir une fonction de résiliation **gratuite, permanente, directe et facile
d'accès**. La règle vaut même pour un contrat signé sur place, dès lors que
l'enseigne propose la souscription en ligne.

Concrètement : un bouton « Gérer mon abonnement » dans l'application, qui mène
au portail Stripe où la résiliation se fait seule, sans appeler le centre et
sans écrire de courrier. Ce n'est pas une politesse, c'est une obligation — et
c'est aussi la meilleure façon de ne pas transformer chaque résiliation en
appel téléphonique au centre.

À prévoir en plus, du côté juridique : des CGV d'abonnement, le traitement du
droit de rétractation de 14 jours (renonçable pour un service numérique
démarré immédiatement, avec la case de consentement correspondante), et la
mention de la reconduction.

### 4.4 Ce qu'on ne fait jamais

- **On ne supprime jamais ses données** parce qu'elle a arrêté de payer. Son
  poids depuis dix-huit mois, ses recettes, son parcours : cela reste. On
  verrouille l'accès au contenu, on garde l'histoire. Une cliente qui revient
  six mois plus tard doit retrouver sa courbe. Supprimer serait un cauchemar de
  support, et un problème au regard du RGPD.
- **On ne stocke aucune donnée de carte**, pas même les quatre derniers
  chiffres : Stripe les affiche dans son portail, cela suffit.
- **On ne coupe pas au premier échec de prélèvement.** Stripe relance pendant
  plusieurs jours. Une carte expirée n'est pas un abandon.

---

## 5. L'ordre de marche

Chaque étape se vérifie avant de passer à la suivante. Aucune n'ouvre d'accès
payant avant la dernière.

| | Étape | Pourquoi là |
| --- | --- | --- |
| 1 | **Fermer la faille RLS** sur `role` et `subscription_tier` | à faire de toute façon, et tout le reste s'appuie dessus |
| 2 | **Les deux colonnes de dates** + la fonction pure `accesOuvert()` + ses tests | la règle d'accès avant tout paiement |
| 3 | **Dériver `acces_cure_jusqu_au`** de la cure V2 | l'existant doit continuer à marcher, abonnement ou pas |
| 4 | **Compte Stripe en mode test**, produit à 4,99 €, clés dans Netlify | rien n'est encore relié à l'application |
| 5 | **Le webhook**, signature et doublons, testé avec la CLI Stripe | la seule porte d'écriture |
| 6 | **Checkout + portail**, écrans compris | la cliente peut s'abonner et résilier |
| 7 | **Le verrou**, derrière un interrupteur comme `fonctionnalites.ts` | on peut tout éteindre en une ligne si ça tourne mal |
| 8 | **Bascule en production**, un centre d'abord | on voit en vrai avant d'ouvrir à toutes |

Ce qu'on saura vérifier sans Stripe et sans base, en Node, comme pour la visite
guidée et les recettes : la règle d'accès (les deux dates, les égalités, les
fuseaux horaires), la décision de verrouiller, et le traitement d'un événement
rejoué deux fois.

---

## 6. Les décisions prises le 8 décembre 2026

1. **Une cliente qui ne paie pas : application verrouillée, données gardées.**
   Un écran « Reprenez votre abonnement » à l'ouverture, et tout revient dès
   qu'elle paie. Rien ne se supprime jamais. C'est aussi le choix le plus
   simple à construire : une seule porte, pas deux applications à entretenir.
2. **L'abonnement se déclenche des deux côtés** : la thérapeute le propose au
   dernier rendez-vous et envoie le lien, et la cliente peut aussi s'abonner
   seule depuis l'application. Deux chemins, donc deux à tester — mais le
   chemin de la thérapeute reste celui qui compte pour cette clientèle, et
   c'est lui qui pose la date de fin de cure sans décalage possible.
3. **Une seule société encaisse.** Un compte Stripe, une comptabilité, un jeu
   de CGV. L'abonnement à l'application n'est pas une prestation de centre.
4. **4,99 € TTC** (§ 4.2), soit 4,16 € HT et 0,83 € de TVA.

Ce qui reste à régler, et qui n'empêche rien de commencer : le nom exact de la
société qui encaisse (à confirmer avec le comptable avant de créer le compte
Stripe), les CGV d'abonnement, et la rédaction de l'écran de verrouillage.

---

## 7. État au 8 décembre 2026

| | Étape | État |
| --- | --- | --- |
| 1 | Fermer la faille sur `role` et `subscription_tier` | **faite** — script 10 passé en base le 8 déc. 2026 |
| 2 | Les deux colonnes de dates, la règle pure et ses contrôles | **faite** — script 11 passé le 8 déc. 2026 (`src/lib/acces.ts`, `tests/acces/run.mjs`) |
| 3 | Dériver `acces_cure_jusqu_au` de la cure V2 | **faite** — `netlify/lib/cure-v2.js` et `GET /api/acces`, vérifiés en ligne le 8 déc. 2026 ; règle de durée corrigée le même jour (signature + parcours, voir 3.6) |
| 4 | Compte Stripe en mode test | à faire — attend le nom de la société |
| 5 | Le webhook | à faire |
| 6 | Checkout, portail, et les deux chemins de souscription | à faire |
| 7 | L'écran de verrouillage, derrière un interrupteur | à faire |
| 8 | Bascule en production, un centre d'abord | à faire |

Les étapes 1 et 2 n'ont rien changé pour les clientes : le verrou ne touche
qu'à des colonnes que l'application n'écrit pas, et les deux colonnes de dates
sont nées vides. Rien n'est encore relié à un paiement, et rien n'a eu besoin
d'être déployé — le code en ligne ne connaît pas ces colonnes.

Vérifié en base le 8 décembre 2026, après passage des deux scripts : `role`,
`subscription_tier`, `email` et la date d'abonnement fermés à la cliente ;
poids et jour de pesée toujours modifiables ; deux colonnes, deux index, zéro
ligne déjà remplie. Et vérifié dans l'application : une cliente enregistre
toujours son profil, et une tentative de changer son rôle est refusée.

Vérifié : `npm run test:acces` (35 contrôles), `npm run test:sql` (les scripts
10 et 11 rejoués deux fois sur un vrai PostgreSQL, verrou compris), `tsc`.
Les trois contrôles du verrou ont été éprouvés en cassant volontairement le
script — ils échouent quand le `revoke` disparaît.
