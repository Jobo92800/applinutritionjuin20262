# Mettre en place les paiements — marche à suivre

Écrit le 16 décembre 2026. À lire avec `analyse.md`, qui porte l'architecture
et les obligations légales ; ce document-ci ne porte que **les gestes à faire,
dans l'ordre**.

---

## 0. Ce qu'il faut avoir compris avant de commencer

Ce que Jonathan a décrit le 16 décembre 2026 n'est **pas un seul système, mais
deux**, et un seul des deux passe par Stripe. Les confondre serait l'erreur la
plus coûteuse du chantier.

### A. Les clientes des centres — aucun Stripe

> « 4,99 × 3 ou × 5 sur leur facture de cure »

C'est une **ligne de plus sur le contrat de cure**. La cliente ne saisit aucune
carte dans l'application : elle paie sa cure comme aujourd'hui (chèques, Alma,
carte au comptoir), et l'application est dedans.

Conséquences :

- **rien à construire dans l'application nutrition.** L'accès est déjà dérivé
  de la cure depuis le 8 décembre 2026 : signature du contrat + durée du
  parcours accordé. Une cliente en cure n'a aucun écran de paiement ;
- **le travail est dans la V2**, pas ici. Son moteur de prix
  (`src/domain/tarification.ts`) a une liste **fermée** d'options facturables :
  guide, tenue I-Shape, boîtes de compléments, bilan anti-âge. L'application
  n'en fait pas partie. L'ajouter demande : une entrée dans la table `tarifs`,
  un champ dans le moteur, la ligne sur le contrat PDF, sa place dans
  l'échéancier, et un déploiement de la V2 ;
- **le discours de vente change.** Aujourd'hui `src/domain/inclus.ts` présente
  « L'application MAbeautyplus Nutrition » parmi ce qui est **compris** dans la
  cure, avec une maquette à l'appui. Si elle devient une ligne facturée, ce
  n'est plus « compris » : c'est vendu. Le mot à employer devant la cliente
  doit être tranché avant, pas après.

### B. Tout le monde d'autre — c'est là que Stripe sert

Abonnements 1, 3 et 6 mois, souscrits dans l'application, carte bancaire,
reconduction, résiliation. C'est ce que décrivent les étapes 1 à 9 ci-dessous.

### Ce qui est déjà en place

| | |
| --- | --- |
| Deux colonnes de dates d'accès, la plus lointaine gagne | fait le 8 déc. 2026 |
| La faille RLS du profil (une cliente pouvait se faire admin) | corrigée le 8 déc. 2026 |
| `acces_cure_jusqu_au` dérivé de la cure V2 | en production depuis le 8 déc. 2026 |
| La règle d'accès, pure et testée hors ligne | `src/lib/acces.ts`, 129 contrôles |
| Le paiement Stripe, de bout en bout, en mode test | éprouvé le 17 déc. 2026 |
| Le webhook, et son banc d'essai hors ligne | 22 contrôles, sans réseau ni vraie clé |
| L'écran de fin d'accès | fait — interrupteur `VERROU_ACCES` **fermé** |
| Le bandeau de préavis à 30 jours | fait — s'affiche avec `ABONNEMENT` |
| Le recalcul en masse des dates d'accès | fait, lancé une fois : 154 dates retrouvées |
| Le rôle `therapeute` (jamais verrouillée, aucun pouvoir) | fait le 17 déc. 2026 |
| Les mentions légales, la case de rétractation, la page CGV | faites le 17 déc. 2026 |
| L'abonnement proposé aux clientes | **non** — `ABONNEMENT` est à `false` |

**Il ne reste qu'une grande pièce : passer Stripe en mode réel (§8).**

---

## 1. Les décisions à prendre avant de toucher à Stripe

Aucune n'est technique. Toutes bloquent quelque chose en aval.

- [ ] **Le nom de la société qui encaisse.** Une seule, décidée le 8 déc. 2026.
      À confirmer avec le comptable. Nécessaire seulement pour le passage en
      réel (étape 8) — **pas** pour les tests.
- [ ] **× 3 et × 5 : pourquoi 5 et non 6 ?** Une cure de six mois facturée
      5 × 4,99 € laisse un mois offert. Si c'est voulu, parfait, il faut
      seulement que ce soit écrit quelque part. Si c'est une coquille, le
      montant change.
- [ ] **Les montants arrondis.** 4,99 × 3 = **14,97 €**, × 5 = **24,95 €**.
      Sur un contrat de cure, 15 € et 25 € se lisent mieux. À trancher.
- [ ] **Abonnement reconductible, ou forfait qui s'arrête ?** Question
      structurante, voir § 2.
- [ ] **Les prix des trois formules** 1, 3 et 6 mois.
- [ ] **TVA 20 %, prix TTC.** 4,99 € doit être un prix **TTC** (4,16 € HT).
      À confirmer avec le comptable et à régler une fois pour toutes dans
      Stripe.
- [ ] **Les CGV d'abonnement** et la case de renonciation au droit de
      rétractation de 14 jours. À faire relire.
- [ ] **Un seul compte reçoit l'argent ?** Si un jour chaque centre MB1–MB5
      doit toucher sa part automatiquement, cela ne se bricole pas : c'est
      Stripe Connect, un autre produit et une autre construction. **Le décider
      maintenant coûte un choix ; le découvrir dans six mois coûte une
      refonte.**

---

## 2. Reconductible ou forfait : la question qui change tout

« Abonnement 3 mois » peut vouloir dire deux choses opposées.

| | **Abonnement reconductible** | **Forfait qui s'arrête** |
| --- | --- | --- |
| Au bout des 3 mois | se renouvelle tout seul | s'arrête, on la relance |
| Résiliation | obligatoire, en trois clics | sans objet |
| Revenus | réguliers | il faut reconquérir |
| Risque | la cliente âgée qui ne comprend pas pourquoi on la prélève encore | on perd des clientes par simple oubli |
| Dans Stripe | `Subscription` | `Payment` + une date de fin chez nous |

La clientèle des centres est âgée (voir `deux-populations-clientes`). Un
prélèvement qui continue sans qu'elle s'en souvienne, c'est un appel au centre,
parfois une opposition bancaire — et une opposition coûte 15 € de frais Stripe
en plus du remboursement.

**Ma recommandation : commencer par le mensuel reconductible seul**, avec la
résiliation en trois clics bien visible et un e-mail avant chaque prélèvement.
Les formules 3 et 6 mois viendront quand on saura comment les clientes se
comportent. Une formule de plus se crée en deux minutes dans Stripe ; une
formule mal choisie se défait pendant des mois.

---

## 3. Créer le compte Stripe — en mode test

**Bonne nouvelle : le mode test ne demande ni société, ni SIREN, ni RIB.** Vous
n'êtes donc pas bloqué par le comptable pour commencer.

- [ ] Aller sur `dashboard.stripe.com/register`, créer le compte avec une
      adresse e-mail de l'entreprise (pas une adresse personnelle : ce compte
      survivra aux personnes).
- [ ] **Activer tout de suite la double authentification** sur ce compte. Il
      donnera accès à de l'argent.
- [ ] Vérifier en haut à droite que l'interrupteur est sur **« Mode test »**.
      Tant qu'il y est, aucun euro réel ne bouge.
- [ ] Ne rien remplir des informations d'entreprise pour l'instant.

> **Je ne manipule pas vos identifiants.** C'est une règle que je m'applique :
> un mot de passe qui passe par moi est un mot de passe qui traîne dans un
> transcript. Vous créez le compte, vous collez les clés dans Netlify, je ne
> les vois jamais.

---

## 4. Créer le produit et son prix

- [ ] **Catalogue de produits → Ajouter un produit**
- [ ] Nom : `Application MAbeautyplus Nutrition`
- [ ] Description : une phrase que la cliente lira sur sa facture.
- [ ] Prix : **4,99 €**, récurrent, **mensuel**, devise EUR.
- [ ] Indiquer que le prix **inclut la taxe** (TTC), conformément au § 1.
- [x] Relever l'**identifiant du prix** : il commence par `price_…`. C'est lui
      qu'il me faut, pas le montant — le montant vit dans Stripe et nulle part
      ailleurs dans notre code.

**Fait le 17 décembre 2026, en mode essai :**

| | |
| --- | --- |
| Produit | `Abonnement MAbeautyplus` — 4,99 € par mois |
| Identifiant du produit | `prod_Vord1a5bTVnS0v` |
| **Identifiant du tarif** | **`price_1UnDtx6mNzEEpC87atwbGfGx`** |
| Catégorie fiscale | Services fournis par voie électronique (`txcd_10000000`) |

Ces identifiants sont ceux du **mode essai**. Le passage en réel (étape 8)
demandera de recréer le produit et d'en relever de nouveaux : les catalogues
d'essai et de production sont deux mondes séparés.

> **Pourquoi le montant ne doit jamais être écrit dans notre code :** le jour
> où le prix change, il doit changer à un seul endroit. Un prix recopié est un
> prix qui finit par diverger, et une cliente prélevée d'un montant qui n'est
> pas celui affiché, c'est un litige.

---

## 5. Les clés, et où elles vont

Dans Stripe : **Développeurs → Clés API**, en mode test.

| Clé | Forme | Où elle va |
| --- | --- | --- |
| Clé secrète | `sk_test_…` | Netlify, variable `STRIPE_SECRET_KEY` |
| Clé publiable | `pk_test_…` | **nulle part** — voir ci-dessous |
| Secret du webhook | `whsec_…` | Netlify, `STRIPE_WEBHOOK_SECRET` (étape 6) |

**Nous n'aurons aucune clé Stripe dans le navigateur.** La page de paiement est
hébergée par Stripe : notre serveur ouvre une session et renvoie l'adresse, le
navigateur y va. Aucun numéro de carte, aucune clé, ne traverse notre code.

- [ ] Dans Netlify : projet `applinutritonjuin2026` → **Site configuration →
      Environment variables** → ajouter `STRIPE_SECRET_KEY` et
      `STRIPE_PRICE_MENSUEL` (l'identifiant `price_…` de l'étape 4).

> **Le piège du préfixe `VITE_`.** Toute variable dont le nom commence par
> `VITE_` est **recopiée dans le fichier JavaScript envoyé au navigateur** :
> n'importe qui peut la lire en trois clics. Une clé secrète Stripe nommée
> `VITE_STRIPE_SECRET_KEY` serait publique le jour même, et permettrait de
> créer des remboursements sur votre compte. **Aucune clé Stripe ne porte
> jamais ce préfixe.**

---

## 6. Le webhook — la seule source de vérité

C'est la pièce la plus importante du dispositif. Stripe appelle notre serveur
pour dire « cette cliente a payé ». **C'est le seul endroit qui écrit la date
d'accès à l'abonnement.**

Pourquoi : quand la cliente revient de la page de paiement, son navigateur
affiche « merci ». Ce « merci » ne prouve rien — n'importe qui peut ouvrir
cette adresse à la main. Seul l'appel signé de Stripe prouve qu'il y a eu de
l'argent.

- [ ] **Développeurs → Webhooks → Ajouter un point de terminaison**
- [ ] Adresse : `https://applinutritonjuin2026.netlify.app/api/stripe-webhook`
- [ ] Événements à cocher :
      `checkout.session.completed`,
      `customer.subscription.created`,
      `customer.subscription.updated`,
      `customer.subscription.deleted`,
      `invoice.paid`,
      `invoice.payment_failed`
- [ ] Copier le **secret de signature** (`whsec_…`) et le coller dans Netlify
      sous `STRIPE_WEBHOOK_SECRET`.

> **Attention, piège classique :** le webhook de test et celui de production
> sont **deux points de terminaison différents, avec deux secrets différents**.
> Mélanger les deux donne une erreur de signature que l'on passe une journée à
> chercher. Au passage en réel (étape 8), il faudra en recréer un.

---

## 7. Les tests, avec les cartes de test de Stripe

Aucun euro réel. Les numéros ci-dessous sont **publiés par Stripe** et ne
fonctionnent qu'en mode test. Date d'expiration : n'importe quelle date future.
Cryptogramme : n'importe quel nombre à trois chiffres.

| Ce qu'on veut éprouver | Numéro de carte |
| --- | --- |
| Un paiement qui réussit | `4242 4242 4242 4242` |
| Une carte refusée | `4000 0000 0000 0002` |
| Un solde insuffisant | `4000 0000 0000 9995` |
| Une authentification 3D Secure | `4000 0025 0000 3155` |
| Un paiement contesté par la cliente | `4000 0000 0000 0259` |

La liste des choses à éprouver, que j'écrirai dans le banc d'essai :

- [ ] un paiement réussi ouvre bien l'accès, à la bonne date ;
- [ ] le même événement reçu **deux fois** ne prolonge pas l'accès deux fois ;
- [ ] un événement **ancien rejoué** ne raccourcit jamais une date déjà plus
      lointaine ;
- [ ] un appel **sans signature valable** est rejeté, même s'il contient un
      corps parfaitement formé ;
- [ ] un échec de prélèvement **ne coupe pas** l'accès immédiatement (Stripe
      relance plusieurs jours) ;
- [ ] une résiliation laisse l'accès ouvert **jusqu'à la fin de la période
      déjà payée** ;
- [ ] une cliente **en cure** qui s'abonne quand même garde la date la plus
      lointaine des deux, et ne paie jamais deux fois pour la même période.

---

## 8. Le passage en réel

**À ne faire qu'une fois tout le reste éprouvé.** C'est là que la société, le
comptable et la banque entrent en jeu.

### Les valeurs à saisir dans Stripe

Relevées dans les registres publics le 17 décembre 2026. **À confronter au
Kbis avant de les taper** : une erreur ici se retrouve sur chaque facture.

| | |
| --- | --- |
| Société | MBDPRO, SAS au capital de 1 000 € |
| SIRET du siège | 933 748 980 00010 |
| TVA intracommunautaire | FR54933748980 |
| Siège | 577 rue des Tamaris, 30240 Le Grau-du-Roi |
| Immatriculation | RCS Nîmes |
| Contact affiché aux clientes | contact@mabeautyplus.fr — 06 73 54 96 88 |
| Directeur de la publication | Nicolas Maurey |

Les mêmes valeurs sont dans `src/lib/societe.ts` : si l'une change, elle doit
changer aux deux endroits, sinon la facture Stripe et la page des conditions
se contrediront.

### La marche à suivre

- [ ] Activer le compte Stripe : forme juridique, SIREN, adresse, pièce
      d'identité du dirigeant, **coordonnées bancaires de MBDPRO**.
- [ ] Renseigner dans Stripe les mentions légales qui apparaîtront **sur les
      factures** des clientes.
- [ ] Régler le **libellé qui apparaîtra sur le relevé bancaire** de la
      cliente : il doit dire `MABEAUTYPLUS`, pas une abréviation que personne
      ne reconnaît. Un libellé incompréhensible produit des oppositions
      bancaires, et une opposition coûte 15 € de frais en plus du
      remboursement.
- [ ] Recréer le **produit et le prix** en mode réel (le catalogue de test
      n'est pas repris).
- [ ] Recréer le **webhook** en mode réel, récupérer son nouveau secret.
- [ ] Remplacer dans Netlify les trois variables par leurs valeurs réelles
      (`sk_live_…`, le nouveau `whsec_…`, le nouveau `price_…`).
- [ ] **Faire un vrai paiement de 4,99 € avec votre propre carte**, vérifier
      qu'il arrive sur le bon compte, puis le rembourser depuis Stripe.
- [ ] Vérifier que le virement Stripe → banque arrive bien (le premier met
      quelques jours).

---

## 9. L'ouverture, un centre d'abord

- [ ] Ouvrir l'abonnement à **un seul centre**, pendant deux ou trois
      semaines.
- [ ] Regarder : combien souscrivent, combien appellent le centre, combien
      résilient, combien d'échecs de carte.
- [ ] Puis seulement, ouvrir aux autres.

L'écran de verrouillage (celui qui dit à une cliente que son accès est fini)
sera posé **derrière un interrupteur**, comme le scan photo : allumé pour un
centre, éteint pour les autres. On peut l'éteindre en trente secondes si
quelque chose se passe mal, sans redéployer.

---

## 10. Les règles que je m'impose dans le code

Elles ne sont pas négociables et seront toutes vérifiées par le banc d'essai.

1. **Aucune donnée de carte ne touche notre code.** Page de paiement hébergée
   par Stripe. Nous ne stockons pas même les quatre derniers chiffres.
2. **Le webhook est le seul à écrire `acces_abonnement_jusqu_au`.** Le
   navigateur n'écrit jamais une date d'accès.
3. **Toute requête du webhook est vérifiée par sa signature** avant d'être
   lue. Sans signature valable, on ne regarde même pas le contenu.
4. **Chaque événement n'est traité qu'une fois.** Son identifiant est
   enregistré ; reçu deux fois, il est ignoré. Stripe renvoie les événements
   en cas de doute, c'est normal et prévu.
5. **Une date d'accès ne recule jamais** à cause d'un événement rejoué : on ne
   garde que la plus lointaine.
6. **Les montants vivent dans Stripe**, jamais dans notre code.
7. **Les clés de test et les clés réelles ne se croisent jamais.**
8. **On ne supprime jamais les données** d'une cliente qui arrête de payer. On
   verrouille l'accès, on garde son histoire.
9. **On ne coupe pas au premier échec de prélèvement.** Une carte expirée
   n'est pas un abandon.
10. **Tout est journalisé** : qui, quand, quel événement, quelle date avant et
    après.

---

## 11. Plus tard

- **Les deux ou trois jours d'essai gratuit.** Stripe sait le faire
  (`trial_period_days`). Deux questions à trancher le moment venu : la carte
  est-elle demandée dès le départ (sinon l'essai se crée à l'infini avec une
  nouvelle adresse e-mail), et que voit la cliente le jour où l'essai finit.
- **Le paiement annuel**, qui divise les frais par trois (la part fixe de
  0,25 € n'est payée qu'une fois au lieu de douze).
- **Le prélèvement SEPA**, moins cher et familier à cette clientèle, mais qui
  apporte les mandats, les rejets et leurs délais.
