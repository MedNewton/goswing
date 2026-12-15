# GoSwing — Spécifications des routes REST API, Phase 5 (refonte du site admin et du site public)

**Date :** 2026-12-07, mise à jour le 2026-12-08
**Statut :** Prêt pour OPTIDEEP. Le site web est construit sur cette spécification (§ V).
**Applications :** `goswing-admin` (le nouveau site web : site public, pages partenaires, inscription et intégration des partenaires, espace de travail partenaire). L'application mobile n'est touchée que là où c'est indiqué.
**Complète :** `2026-05-21-rest-api-phase-2-routes.md` (routes 1–59), `rest-api-phase-3-admin-routes.md` (routes 60–127), `2026-11-27-rest-api-phase-4-redesign-routes.md` (routes 128–214) et l'avenant à la Phase 4 du 2026-12-05.
**Version anglaise :** `2026-12-07-rest-api-phase-5-admin-website.md` (fait foi en cas d'écart)

Le site web des partenaires est refondu de bout en bout. Le nouveau site comporte quatre parties :

1. **Site public.** Accueil, exploration des événements, exploration des lieux, pages événement / lieu / organisateur, télécharger l'application, à propos, aide, mentions légales, cookies. Il est anonyme et rendu côté serveur pour les moteurs de recherche.
2. **Pages partenaires.** Pour les lieux, pour les organisateurs, créer un événement, parler aux ventes.
3. **Inscription partenaire et intégration en 5 étapes.** Un partenaire est un lieu ou un organisateur.
4. **Espace de travail partenaire.** Environ 38 écrans : tableau de bord, événements, lieux, réservations, contrôle d'entrée et porte, invités, avis, musique, finances, versements, commission, statistiques, équipe, vérification, compte, aide. Un nouveau partenaire voit d'abord un mode réduit « pas encore vérifié ».

Ce document spécifie **chaque évolution backend dont le nouveau site a besoin**. Chaque partie de la maquette a été rapprochée de l'API en production, vérifiée le 2026-12-07. Ce qui existe est listé sous **Utilise (en ligne)**. Ce qui change est marqué **EXT route NN**. Ce qui manque reçoit un nouveau numéro de route.

**Hors périmètre de la Phase 5 :**
- Communauté (groupes, modération, publications) ;
- Messagerie / boîte de réception (y compris le chat GoSwing ↔ partenaire pendant la revue) ;
- Line-up (artistes d'un événement) : les routes 141 et 172–175 de la Phase 4 restent telles quelles ;
- Marketing (la maquette l'affiche comme « Coming soon ») ;
- les fonctions sociales utilisateur (routes 186–211 de la Phase 4).

La permission d'équipe « Social » est stockée (§ F) mais rien dans la Phase 5 ne l'utilise encore.

**Pas encore de paiements.** Stripe n'est pas mis en place. Dans l'application, pendant la phase de test, les billets s'« achètent » en un clic et aucun argent ne circule. La Phase 5 fonctionne donc en **mode test** (§ A.9) :
- **Pas construit maintenant :** le § P (finances, versements, commission : routes 349–376, EXT 95–101 et EXT 150), le lien de paiement de la route 311 et le blocage `422 payouts_not_set_up`. Le § P reste dans ce document pour ne pas perdre le travail de conception ; il sera construit au lancement des paiements.
- **Construit maintenant, en mode test :** tout le reste. Les remboursements et annulations ne changent que des statuts (§ A.9).

**Références :** un « § X.n » seul désigne une section de ce document. Les sections des documents précédents s'écrivent « Phase 2 § X.n », « Phase 3 § X.n » ou « Phase 4 § X.n ». « Route NN » ou un numéro seul renvoie au numéro du catalogue de routes.

Les routes sont numérotées à partir de **215**, pour que le catalogue reste continu :

| Routes | Phase |
|---|---|
| 1–7 | Phase 1 |
| 8–59 | Phase 2 |
| 60–127 | Phase 3 |
| 128–214 | Phase 4 |
| 215 et plus | Phase 5 |

Chaque domaine a son propre bloc de numéros, donc les trous entre domaines sont voulus :

| Routes | Domaine |
|---|---|
| 215–219 | § A |
| 220–264 | § C–F et § S |
| 265–309 | § G–I |
| 310–379 | § J–P |

> **À lire en premier (2026-12-08).**
> 1. **Merci de générer la clé API du site web** (`X-Api-Key`) et de nous l'envoyer en privé : § V.1.
> 2. Le nouveau site est déjà construit sur cette spécification. Aucune nouvelle route n'est encore en ligne, donc chaque route livrée active un écran immédiatement : § V.2 et l'ordre du § T.
> 3. Deux règles dont le site dépend : les erreurs sont toujours en JSON (§ V.3), et les nouveaux chemins littéraux ne doivent pas être captés par d'anciennes routes `:id` (§ V.4).

---

## Sommaire

- A. Conventions (différences uniquement)
- B. Décisions attendues de GoSwing (à lire en premier)
- C. Site public : lectures anonymes, slugs, formulaires publics
- D. Identité du partenaire, intégration et appartenances
- E. Vérification et contrat partenaire
- F. Équipe et permissions
- G. Événements
- H. Demandes d'accueil et lieux partenaires
- I. Lieux et page organisateur
- J. Réservations
- K. Contrôle d'entrée et porte
- L. CRM Clients
- M. Avis
- N. Musique
- O. Tableau de bord, statistiques, notifications et recherche
- P. Finances, versements et commission
- Q. Bugs trouvés sur l'API en production
- R. Valeurs métier encore manquantes (placeholders)
- S. Compte, réglages et aide
- T. Ordre de mise en œuvre
- U. Index des routes
- V. État du site web et passation (2026-12-08)

---

## A. Conventions (différences uniquement)

### A.1 Tout ce qui vient des Phases 2–4 s'applique toujours

Les conventions suivantes sont inchangées :

- JSON en camelCase ;
- horodatages ISO-8601 UTC avec millisecondes ;
- montants en centimes entiers plus `currency` (`EUR` ou `MAD`) ;
- `null` explicite, et `[]` pour une liste vide ;
- l'enveloppe d'erreur `{ "error": { "code", "message", "details" } }` ;
- `Idempotency-Key` sur chaque POST ;
- pagination par curseur : `cursor` et `limit` dans la requête, `nextCursor` dans la réponse (Phase 4 § A.4) ;
- paramètres géographiques et fenêtres de temps (Phase 4 § A.2–A.3).

Deux questions ouvertes des Phases 3 / 4 sont tranchées ici :

- **Chiffre d'affaires :** une seule définition partout. Le chiffre d'affaires est ce que les invités ont payé pour les billets, net des remboursements, avant la commission de GoSwing. C'est le même nombre sur le tableau de bord (114), dans les statistiques (§ O) et dans les finances (§ P).
- **Tags :** les types de tags sont `category | party_type | music_style | extra_service | audience`. Le type `audience` est nouveau (§ I).

### A.2 Partenaire actif : `X-Organizer-Id`

Un utilisateur peut désormais appartenir à **plusieurs partenaires**, par exemple un propriétaire de lieu qui gère aussi une marque d'organisateur (§ D).

- Chaque route `/v1/admin/*` accepte l'en-tête `X-Organizer-Id: <organizerId>` pour choisir le partenaire pour lequel l'appel agit.
- L'en-tête n'est obligatoire que lorsque l'utilisateur a plus d'une appartenance active. Sans lui, ces appels renvoient `400 organizer_required`.
- Un partenaire dont l'utilisateur n'est pas membre renvoie `403 not_a_member`.
- La route 60 (`/v1/admin/me/context`) accepte le même en-tête et renvoie le contexte de ce partenaire.
- Un utilisateur avec une seule appartenance se comporte exactement comme aujourd'hui, avec ou sans l'en-tête.

### A.3 Rôles et permissions

Une appartenance comporte :

| Champ | Valeurs | Signification |
|---|---|---|
| `role` | `owner \| admin \| member` | `owner` : un par partenaire. Gère l'équipe, les versements et la vérification, et peut transférer la propriété. `admin` : usage complet de l'espace web, sauf les actions réservées au propriétaire. `member` : travaille dans l'application mobile (et dans les écrans web que ses permissions ouvrent, § F). |
| `permissions[]` | sous-ensemble de `entry \| music \| social` | Pour `member`. `entry` : contrôle d'entrée, porte, liste d'invités. `music` : réglages musique, listes de vote, suggestions. `social` : stocké dès maintenant, utilisé plus tard (communauté). |
| `eventAccess` | `"all"` ou `[eventId, …]` | Pour `member` : les événements auxquels les permissions s'appliquent. |

Les **propriétaires et les admins** ont implicitement toutes les permissions sur tous les événements.

**Erreurs :**

| Statut et code | Quand |
|---|---|
| `403 forbidden_permission` | L'appelant n'a pas un rôle ou une permission. `details.required` indique ce qui était nécessaire, p. ex. `"admin"` ou `"entry"`. |
| `403 event_not_in_scope` | Un membre agit sur un événement hors de son `eventAccess`. |

Chaque route a une ligne **Accès :**. Les anciens rôles `admin | dj | entrance_manager | finance_manager` sont migrés comme décrit au § F.

### A.4 Barrière de vérification

Certaines actions sont refusées tant que le partenaire n'est pas vérifié (§ E). Elles renvoient `403 partner_not_verified`, avec `details.verificationStatus` (`needed | review | rejected`).

Les routes indiquent **Bloqué : oui** quand la barrière s'applique. La barrière est appliquée côté serveur, pas seulement masquée dans l'interface. Les partenaires non vérifiés peuvent toujours :

- compléter leur profil ;
- préparer des brouillons d'événements et de lieux ;
- inviter leur équipe ;
- suivre la vérification et la configuration des versements.

### A.5 Exports (routes 215–216)

Un seul mécanisme sert tous les boutons « Exporter ».

#### Route 215 — POST `/v1/admin/exports`

**Accès :** dépend du `kind` (voir la section qui le définit). **Bloqué :** non.

```json
// request
{ "kind": "bookings", "format": "csv", "filters": { "eventId": "…", "from": "…", "to": "…" }, "columns": ["bookingRef", "guestName", "tickets", "amountCents"] }
// 202
{ "exportId": "exp_…", "status": "pending" }
```

- `format` vaut `csv | xlsx | pdf | json` ; chaque `kind` liste les formats qu'il accepte. `json` sert à l'export de données RGPD d'un invité (`guest_data`).
- `columns` (optionnel) : les colonnes choisies par l'utilisateur, dans l'ordre. Chaque kind liste ses colonnes autorisées ; quand `columns` est omis, les colonnes par défaut du kind sont utilisées. Une colonne inconnue renvoie `422 validation_failed`.
- Le serveur construit le fichier en arrière-plan et le stocke de façon privée.
- Il notifie `export.ready` (§ O) : une notification dans l'application, plus un e-mail avec un lien qui exige une connexion.
- Erreur `422 unknown_export_kind` pour un kind qui n'existe pas.

#### Route 216 — GET `/v1/admin/exports/:exportId`

```json
{ "exportId": "exp_…", "kind": "bookings", "status": "pending|ready|failed", "downloadUrl": "https://…", "expiresAt": "…", "rowCount": 412 }
```

- `downloadUrl` est une URL signée valable 15 minutes, présente uniquement quand l'export est `ready`.
- Les fichiers sont supprimés au bout de 7 jours.
- Les exports de données personnelles (réservations, invités, listes de porte) sont inscrits dans le journal d'activité du partenaire (§ F).

Les kinds sont définis là où ils sont utilisés :

| Kind | Accès | Section |
|---|---|---|
| `bookings` | propriétaire, admin | § J.9 |
| `door_guests` | propriétaire, admin, membre avec entry | § K.11 |
| `guests`, `guest_data` | propriétaire, admin | § L.7 |
| `reviews` | propriétaire, admin | § M.7 |
| `analytics_report` | propriétaire, admin | § O.3 |
| `transactions`, `statement`, `tax_report` | propriétaire, admin | § P.14 |
| `activity` | propriétaire, admin | § F.5 |

### A.6 Notifications produites par le serveur

Certaines actions notifient des personnes : une notification dans l'application (la cloche de l'espace de travail), un e-mail, et une notification push pour les membres qui utilisent l'application mobile.

- Les routes qui le font indiquent **Notifie : `<eventName>`**.
- Le catalogue des noms d'événements, de leurs destinataires et des canaux se trouve au § O.
- Les modèles d'e-mail existent en français et en anglais, et suivent les préférences de notification du destinataire (§ S).

### A.7 Lectures publiques anonymes

Le site public est rendu par notre serveur Next.js.

- Il appelle les routes de lecture listées au § C **sans JWT utilisateur**, avec l'en-tête serveur à serveur `X-Api-Key`, comme la Phase 3 § A.1 le permet déjà pour `/v1/public/*`.
- Dans ces appels, les champs propres à l'utilisateur (`isFollowing`, `isSaved`, `isGoing`, …) valent `false`.
- Un appel sans JWT ni clé valide renvoie `401`.

### A.8 Nouveaux codes d'erreur (résumé)

| Code | Statut | Signification |
|---|---|---|
| `organizer_required` | 400 | L'utilisateur a plusieurs appartenances et n'a pas envoyé `X-Organizer-Id` |
| `not_a_member` | 403 | `X-Organizer-Id` désigne un partenaire dont l'utilisateur ne fait pas partie |
| `forbidden_permission` | 403 | Rôle ou permission manquant (`details.required`) |
| `event_not_in_scope` | 403 | Un membre agit hors de `eventAccess` |
| `partner_not_verified` | 403 | Barrière de vérification (§ E) |
| `payouts_not_set_up` | 422 | Les billets payants exigent d'abord la configuration des versements (§ P). Jamais renvoyé en mode test (§ A.9) |
| `payments_disabled` | 422 | Action qui exige de vrais paiements alors que les paiements sont désactivés (§ A.9) |
| `unknown_export_kind` | 422 | § A.5 |

Chaque domaine peut ajouter ses propres codes. Ils sont listés avec les routes qui les utilisent.

---

### A.9 Mode test : pas encore de paiements

Tant que les paiements ne sont pas en production, la plateforme fonctionne en mode test. Un seul interrupteur, `payments.enabled`, est stocké dans la configuration de la plateforme (route 229) ; il vaut `false` pour l'instant. Tant qu'il vaut `false` :

| Domaine | Comportement en mode test |
|---|---|
| Réservation client (route 145 et L.1 de la Phase 4, `paymentMode: payNow`) | Comme aujourd'hui : un clic, aucun prestataire. Les billets payants sont enregistrés comme payés, avec `paymentStatus: paid`, `paymentMethod: "test"` et le prix du billet comme montant. Aucuns frais de service client ne sont ajoutés (`serviceFee` = 0). |
| Chiffres de revenus (tableau de bord 343, statistiques 345, aperçu de l'événement 77, listes de réservations 90/91) | Comptent ces réservations de test au prix du billet, pour que les écrans affichent des chiffres réalistes. La forme des réponses ne change pas. |
| Remboursements (route 313, et refus 312, bannissement 328, annulation d'événement 270, qui l'appellent) | Fonctionnent comme spécifié, mais avec `method: "none"` : les billets sont annulés, les places reviennent au stock, la réservation passe à `refunded` ou `cancelled`, et le RefundRecord est `succeeded` immédiatement. Aucun appel au prestataire, aucune ligne de grand livre, aucune commission. La notification au client dit que la réservation est annulée ; elle ne parle pas d'argent. |
| Réservation manuelle (route 311) | `paymentMode` ∈ `free`, `payAtVenue` seulement. `paymentLink` renvoie `422 payments_disabled`. |
| Publication d'événements payants (§ G.8, contrôle 3) | Sautée : `422 payouts_not_set_up` n'est jamais renvoyé. |
| Paiement sur place et porte (routes 184, 319, 320) | Fonctionnent comme spécifié : l'espèce et le terminal de carte du lieu sont saisis par l'équipe, sans prestataire. GoSwing Tap to Pay (Stripe Terminal) n'est pas disponible. |
| Finances, versements, commission (§ P), demandes de remboursement et litiges | Pas construits. L'espace de travail masque ces écrans ou affiche « Bientôt disponible ». Les compteurs « à traiter » des demandes de remboursement, litiges et commission sont omis (§ O.2). Le `nextPayout` du tableau de bord vaut `null`. |
| Vérification (§ E) | Construite. Seuls les champs fiscaux DAC7 (`tin`, `dateOfBirth`) sont facultatifs jusqu'au lancement des paiements : ils ne servent qu'à déclarer les revenus des partenaires. |
| Exports | `transactions`, `statement` et `tax_report` ne sont pas disponibles (`422 unknown_export_kind`). |

Au lancement des paiements, GoSwing active `payments.enabled`. Les réservations de test restent dans l'historique avec `paymentMethod: "test"`, et les chiffres financiers (§ P) ne comptent que les vrais paiements.

## B. Décisions attendues de GoSwing (à lire en premier)

La maquette laisse certains choix ouverts, ou se contredit. Cette spécification est écrite avec l'option **recommandée** de chacun, pour que le backend puisse démarrer dès maintenant. Une réponse différente ne change que les routes citées dans la ligne concernée.

### B.1 Décisions qui structurent la construction

Les paiements n'étant pas en production (§ A.9), **B1–B3, B9–B11, B15 et B16 peuvent attendre** leur lancement. Les autres sont nécessaires maintenant.

Elles reviennent au responsable produit. Merci d'y répondre avant qu'OPTIDEEP démarre les sections concernées.

| # | Question | Options | Recommandé (ce que suppose cette spec) | Touche |
|---|---|---|---|---|
| B1 | **Modèle de frais.** Le détail d'une réservation affiche des frais de service pour l'invité, le partenaire ne payant que les frais de carte. La page Commission affiche une commission partenaire `[YOUR FEE %]` (votre % de frais) sur les ventes en ligne. | frais de service invité seuls / commission partenaire seule / les deux | Un **plan de frais par partenaire**, défini par l'équipe GoSwing, qui peut contenir les deux. GoSwing choisit les valeurs de lancement (§ R). | § P.0, 229, 77, 343 |
| B2 | **Prestataire de paiement et modèle d'encaissement (EUR)** | Stripe Connect Express ou Custom ; charges de destination, ou charges et transferts séparés | **Stripe Connect Express** avec **charges et transferts séparés**. Le versement est libéré après l'événement plus `[HOLD PERIOD]` (délai de rétention). Avec Express, les comptes bancaires sont gérés dans les pages hébergées de Stripe. | § P, 148–150 |
| B3 | **Maroc (MAD) :** prestataire de versement et d'encaissement, et entité juridique | Stripe n'est pas disponible pour les versements en MAD | Question ouverte. **Lancer d'abord en EUR** ; les partenaires MAD ne peuvent vendre que du paiement sur place et des billets gratuits tant qu'un prestataire n'est pas choisi. | § P.20 |
| B4 | **Les organisateurs passent-ils par la vérification** (KYB, contrat) et par le mode « pas encore vérifié » ? La maquette envoie les nouveaux organisateurs directement dans l'espace complet, tout en disant « We verify every organizer » (nous vérifions chaque organisateur). | oui / non | **Oui, le même parcours que les lieux.** KYB et DAC7 s'appliquent aux deux. | § D.9, § E |
| B5 | **Partenaires existants à la livraison de la Phase 5** | les considérer comme vérifiés d'office / tous démarrent à `needed` | **Reprise d'office** des partenaires ayant au moins un événement publié (`legacyVerified: true`). L'équipe pourra demander des documents plus tard. | § E.1 |
| B6 | **Suivre, enregistrer, voter et réserver sur le site public** | les boutons ouvrent l'application (lien profond, QR) / ajouter une connexion visiteur au site | **Ouvrir l'application.** Il n'y a pas de compte visiteur sur le web en v1. | § C.10 |
| B7 | **L'ancien rôle `finance_manager`** | devient `admin` / devient un membre sans permission / une 4e permission `finance` | **Devient `admin`.** Les propriétaires sont prévenus par e-mail. | § F.6 |
| B8 | **Membres (équipe Entry / Music) sur l'espace web** | aucun, application seulement / un espace web réduit | **Aucun en v1.** Un membre qui se connecte sur le web voit « Use the GooSwing app » (Utilisez l'application GooSwing). | § A.3, § F.1 |
| B9 | **Commission sur les billets payés sur place :** ce qui prouve que l'invité est venu | scan à la porte et code du lieu seulement / aussi un signal de « présence » par localisation depuis l'application invité (exige un consentement) | **Scan à la porte et code du lieu seulement en v1.** Le signal de présence (route 376) viendra plus tard, avec consentement. | § P.15, 376 |
| B10 | **Remboursements :** qui paie quoi | — | L'invité récupère le prix du billet. Les frais de service invité ne sont **pas** remboursés, sauf quand la réservation est refusée, que l'invité est banni ou que l'événement est annulé. Le partenaire supporte les frais de carte sur les remboursements, ainsi que les montants et frais des litiges. Tout cela est écrit dans le contrat partenaire. | § J.6, § P |
| B11 | **Qui vend le billet (merchant of record, commerçant déclaré)** et la TVA sur les billets | le partenaire / GoSwing en tant qu'agent | **Le partenaire** est le vendeur. GoSwing facture ses propres frais avec 20 % de TVA. À confirmer avec le comptable. | § P.13–P.14 |
| B12 | **Mises à jour du contrat partenaire** | après l'échéance, arrêter les ventes et la publication / bannière seulement | **Arrêter les ventes de billets et la publication** après `acceptBy`, comme le dit la maquette (« accept it to keep selling tickets » : acceptez-le pour continuer à vendre des billets). | § E |
| B13 | **Signature électronique du contrat** | clic-pour-signer interne avec piste d'audit / Yousign ou DocuSign | **Interne** pour la v1 (version, heure, IP, identité, PDF haché). | 239–240 |
| B14 | **Formulaires publics** (leads commerciaux, support, signalements DSA, « envoyez-moi le lien par SMS ») | stockés dans Odoo / envoyés par e-mail à des boîtes aux lettres par notre site | **Odoo** : leads CRM, Helpdesk (ou un petit modèle `mail.thread`), et un registre DSA. **Un seul prestataire SMS** pour le lien de l'application et les invitations par téléphone ; France et Maroc au lancement. | 224–227, 255 |
| B15 | **Options de calendrier de versement.** Les Finances proposent quotidien / hebdomadaire / mensuel / manuel ; la configuration des versements propose aussi « Every 2 weeks » (toutes les 2 semaines), que Stripe ne gère pas. | — | **Quotidien / hebdomadaire / mensuel / manuel partout** ; supprimer « Every 2 weeks ». « Pay out now » (verser maintenant) est Instantané quand le calendrier est automatique, Standard seulement sur un calendrier manuel. | § P.4 |
| B16 | **Ce qui bloque la publication d'événements payants** | compte de versement seulement / compte + mode d'encaissement de la commission | Compte de versement pour les tarifs payants. **Plus** un mode d'encaissement actif (SEPA / carte) quand le paiement sur place est activé. | § G.8, § P.6 |
| B17 | **Reconnexion renforcée pour les actions sensibles** | exiger un second facteur récent / optionnel | **L'exiger** pour le transfert de propriété, « verser maintenant » et les changements de compte de versement (`403 step_up_required`). | 250, § P |

### B.2 Décisions mineures (la spec applique la recommandation sauf avis contraire de GoSwing)

**Site public, intégration, équipe (§ C–F, § S)**

| # | Question | Recommandé |
|---|---|---|
| B20 | Lectures anonymes : ouvrir les routes de l'application avec `X-Api-Key`, ou étendre `/v1/public/*` | Ouvrir les routes de l'application avec `X-Api-Key`, pour que l'application et le web partagent une seule forme. `/v1/public/*` est gelé, puis retiré avec l'ancien site (§ C.1). |
| B21 | « Featured this week » (à la une cette semaine) sur la page d'accueil | Route 117 (événements avec une image de couverture) au lancement ; un drapeau `isFeatured` géré par l'équipe plus tard. |
| B22 | Case à cocher de l'étape 5 de l'intégration contre la signature du contrat | Garder les deux : la case est un enregistrement de consentement ; la signature juridique (avec le nom de la société) se fait dans Vérification. |
| B23 | Un partenaire peut-il modifier sa page et ses lieux avant la vérification ? | Oui : les données sont enregistrées mais rien n'est public. L'interface peut quand même afficher le cadenas. |
| B24 | Où sont stockés les brouillons d'intégration (« Save & exit », enregistrer et quitter) | Dans Odoo (route 230), pas dans les métadonnées Clerk. |
| B25 | Inviter quelqu'un qui a déjà un compte GoSwing | La personne doit accepter explicitement (un toucher dans l'application). Personne n'est ajouté sans consentement. |
| B26 | Qui peut accepter une invitation | Seulement la personne dont l'e-mail ou le téléphone vérifié correspond à l'invitation. |
| B27 | Liste `organizerType` (l'intégration et la modification de page diffèrent) | Une seule liste pour les deux : `collective, promoter, artist, label, festival, association, student_union, brand, other`. |
| B28 | Combien de partenaires un utilisateur peut posséder | Un plafond de `[MAX PARTNERS PER USER]` (nombre maximum de partenaires par utilisateur, 5 proposé) que l'équipe peut relever. |
| B29 | Preuve du consentement aux cookies | Conservée dans le navigateur au lancement. La route 228 enregistrera le consentement plus tard si le juridique le demande. |
| B30 | Pièce d'enregistrement (SIRET / Kbis) pour les particuliers | Optionnelle quand `legalStatus = individual` ; les données DAC7 restent obligatoires. |
| B31 | `priceLevel` du lieu : la maquette montre €–€€€€, l'API a 1..3 | Étendre à 1..4. |

**Événements, lieux, accueil (§ G–I)**

| # | Question | Recommandé |
|---|---|---|
| B40 | « Main room » (salle principale) affichée comme lieu des événements propres d'un lieu | La supprimer et afficher le nom du lieu. Il n'y a pas de modèle de salles. |
| B41 | Prix barré dans la vue événement | Barrer le prix sur place ; `salePriceCents` n'est plus envoyé par le nouveau formulaire. |
| B42 | Règle de répétition mensuelle (la vue événement et l'aperçu du formulaire divergent) | Le même jour de la semaine du mois (« 2e vendredi »). |
| B43 | Jusqu'où une série est générée à l'avance | 26 dates ou 6 mois, complétées chaque jour. |
| B44 | Modifier un événement récurrent | La route 79 modifie une date. La route 272 modifie toutes les dates futures et écrase les modifications antérieures faites sur une seule date. |
| B45 | Visibilité « Members only » (réservé aux membres, exige la Communauté) | Masquer l'option en v1. Le serveur la stocke et la traite comme « non répertorié » (lien seulement). |
| B46 | Heure limite de nuit pour compter les jours d'un événement | Une fin avant 08:00 heure locale n'ajoute pas de jour. |
| B47 | Annuler un événement pendant qu'il est en cours | Refusé (`409 event_started`) ; la maquette n'a pas de parcours pour cela. |
| B48 | Partage des revenus entre lieu et organisateur | Un simple indicateur d'information. GoSwing verse le net complet à l'hôte, et le texte côté lieu change. |
| B49 | Un partenaire lieu peut-il demander à un autre lieu d'accueillir ? | Non en v1 (`403 forbidden_partner_type`). |
| B50 | Demandes d'accueil pour un événement récurrent | Une demande par date, plus un raccourci « appliquer à la série » sur la route 277. |
| B51 | Publier avant la réponse du lieu | Autorisé. L'événement devient public quand le lieu approuve. |
| B52 | Déplacer un événement approuvé | Un changement de plus de 2 h le renvoie au lieu pour approbation. |
| B53 | Catégorie « Jazz bar » | Un nouveau `venueType: jazz_bar`, regroupé sous Bars dans l'application. |
| B54 | Taille des vidéos de galerie (maquette 50 Mo, API 100 Mo) | Garder 100 Mo et corriger le texte. |
| B55 | Synchronisation Google Business | Odoo appelle Google avec une tâche quotidienne. Les photos Google ne sont pas importées (conditions d'utilisation). Google et Tripadvisor donnent des totaux et au plus 5 avis ; une synchronisation complète exige que le propriétaire connecte Google plus tard. |
| B56 | « Team at this venue » (équipe de ce lieu) | Pas d'équipe par lieu. Les équipes restent à l'échelle du partenaire, avec un accès par événement. |
| B57 | Tags du lieu contre `venueType` et `amenities` | Tags `category` pour les types secondaires seulement ; équipements dérivés des tags `extra_service`. |
| B58 | Renommer un lieu ou un organisateur vérifié | Il reste public pendant le nouveau contrôle. |
| B59 | Réactiver un lieu ou un partenaire | Les routes existent (283, 294). Ajouter un bouton dans Réglages, ou le garder réservé au support. |
| B60 | Contrôles oubliés par la maquette | Ajouter au formulaire d'événement : bascules liste d'attente, partage et nombre max de billets par commande, et un sélecteur de lieu pour les partenaires ayant plusieurs lieux. Ajouter un champ SoundCloud à la modification de la page organisateur. Garder un seul champ « dernière entrée ». |
| B61 | Types de billets par type de partenaire | Aucune restriction côté serveur : n'importe quel type pour n'importe quel partenaire. |

**Réservations, porte, invités, avis, musique, finances (§ J–P)**

| # | Question | Recommandé |
|---|---|---|
| B70 | Les membres Entry peuvent-ils lire les réservations ? | Oui, en lecture seule, pour l'usage à la porte. Les listes, le résumé et les exports restent propriétaire / admin. |
| B71 | Tags d'invités | Les deux : `regular`, `new`, `notBack`, `banned` calculés (lecture seule), et `vip`, `groupLeader` manuels. |
| B72 | Visibilité de l'e-mail de l'invité | Affiché seulement si l'invité l'a donné lors d'une réservation chez ce partenaire. |
| B73 | Portée du bannissement | Les événements propres du partenaire et tous les événements des lieux qu'il possède. |
| B74 | L'invité banni est-il prévenu ? | Oui : catégorie du motif, date de fin et comment contester, jamais la note interne de l'équipe. |
| B75 | « Block this guest » (bloquer cet invité) contre bannir | La même chose : le menu ouvre le parcours de bannissement. |
| B76 | Fenêtre d'avis (« 7 days after check-in » contre « after the event ») | 7 jours après la fin de l'événement. |
| B77 | Thèmes d'avis (« What guests mention », ce que mentionnent les invités) | Plus tard (P3) ; peut être supprimé. |
| B78 | Modifier une liste de vote pendant qu'elle est en direct | Autorisé, et les listes en pause peuvent reprendre (§ N.2). |
| B79 | Recherche de morceaux | Notre serveur Next.js appelle directement le catalogue musical ; pas de route Odoo. |
| B80 | Prélèvement de commission échoué | Réessayer une fois, puis bloquer la publication de nouveaux événements payants jusqu'au paiement. |
| B81 | Paiements par carte à la porte | Les deux : GoSwing Tap to Pay (via la plateforme, tarif en ligne) et le terminal propre du lieu (enregistré comme `card_terminal`, tarif du lieu). |
| B82 | « Open in Stripe » (ouvrir dans Stripe) pour les litiges | Impossible avec des charges de plateforme. Supprimer le lien ; les preuves sont envoyées depuis notre interface (route 366). |
| B83 | Notification dans l'application pour chaque réservation | Seulement pour les réservations de groupe de `[GROUP NOTIF THRESHOLD]` (seuil de notification de groupe, 4 proposé) personnes ou plus, et pour les approbations en attente. Un e-mail pour chaque réservation si la préférence est activée. |

---

## C. Site public (lectures anonymes, slugs, formulaires publics)

Le site public (accueil, exploration des événements / lieux, pages événement, lieu et organisateur, télécharger l'application, à propos, aide, mentions légales, bandeau cookies, pages marketing partenaires, parler aux ventes) n'a **aucune connexion visiteur**. Chaque page est rendue côté serveur par notre serveur Next.js, qui appelle Odoo **de serveur à serveur** avec `X-Api-Key` (§ A.7). La réservation, le suivi, l'enregistrement et le vote sont renvoyés vers l'application (§ C.10).

Nouvelles routes de cette section : 220–229.

### C.1 Accès anonyme aux routes GET de l'application (l'option retenue)

**Décision prise pour la spec :** le site lit les **routes de l'application des phases 2/4** (les mêmes que l'application mobile) avec `X-Api-Key` et **sans JWT**. Nous n'étendons **pas** la famille `/v1/public/*`.

Pourquoi cette option et pas « étendre `/v1/public/*` » :

| Raison | Détail |
| --- | --- |
| Une seule forme par ressource | L'application et le site montrent le même événement, le même lieu et le même organisateur. Les formes de la Phase 4 (Phase 4 § C.2/C.3 événement et billets, Phase 4 § D.1 `Venue`, Phase 2 § I.1 organisateur + statistiques, Phase 4 § I.4 avis) portent déjà tout ce dont les pages web ont besoin (`openNow`, `rating`, `amenities`, `openingHours`, `doorPriceCents`, `seatsAvailable`, `benefits`, `area`, `followerCount`, `stats` de l'organisateur). Étendre `/v1/public/*` obligerait à écrire ces formes et les filtres du § C.1 une seconde fois et à garder deux copies synchronisées. |
| Peu de code nouveau | Les 21 routes existent et sont en production. Le changement est une branche dans la couche d'authentification (« clé d'API valide, pas d'utilisateur ») plus des valeurs par défaut « pas d'utilisateur » dans quelques sérialiseurs. |
| Déjà le schéma en place | Les routes 136, 141, 157, 158, 160, 162, 208, 209, 212 sont déjà anonymes aujourd'hui. |
| Contrôle | La clé est un secret serveur (jamais dans un navigateur). Odoo peut la limiter en débit, la journaliser et la révoquer. Les données riches ne sont pas ouvertes aux robots d'aspiration des navigateurs. |
| Voie de sortie | `/v1/public/*` (116–127) est gelé tel quel pour le site admin actuel et pourra être retiré à la livraison du nouveau site. |

#### Règles (valables pour chaque route du tableau ci-dessous)

| Règle | Détail |
| --- | --- |
| Branche d'authentification | Requête avec une `X-Api-Key` valide et **sans** `Authorization` → mode anonyme. Requête avec un JWT valide → mode utilisateur normal (le JWT l'emporte, la clé est ignorée). Ni l'un ni l'autre → `401 unauthenticated` (inchangé). Clé inconnue ou révoquée → `401 invalid_api_key`. |
| IP du visiteur | Le serveur Next.js envoie l'IP du visiteur dans `X-Client-Ip`. Odoo ne fait confiance à cet en-tête **que** si la clé d'API est valide, et l'utilise pour les limites de débit par visiteur (§ C.5–C.9) et les valeurs géographiques par défaut sans distance. |
| Champs utilisateur | En mode anonyme, chaque champ propre à l'utilisateur prend sa valeur « personne » : `isFollowing`, `isSaved`, `favorite`, `notifyNewEvents`, `isGoing` = `false` ; `myAccess`, `voting` (partie propre à l'utilisateur) = `null` ; avatars d'amis / de participants (`attendees[]`) = `[]`. Les compteurs (`attendeeCount`, `followerCount`) restent. |
| Visibilité | Identique à un invité connecté : contenu publié uniquement. Le contenu des partenaires dont `verificationStatus ≠ verified` n'est jamais renvoyé (les routes de détail répondent `404 not_found`, les listes l'ignorent) — voir § E.8. Les événements annulés restent lisibles avec `status: "cancelled"` (la page affiche un bandeau). |
| Cache | Les réponses anonymes portent `Cache-Control: public, max-age=60, s-maxage=60` et `Vary: Authorization`. Les listes et pages de détail peuvent aussi être mises en cache 60 s par Odoo. |
| Limite de débit | Par clé : [RATE LIMIT, p. ex. 50 req/s en rafale de 200] (limite de débit). Au-delà → `429 rate_limited`. |
| Slugs | Chaque route de détail ci-dessous qui prend `:id` accepte aussi un slug (§ C.2). |

#### Routes ouvertes aux appels anonymes

| Route | Chemin | Utilisée par | Changement nécessaire |
| --- | --- | --- | --- |
| 1 | GET `/v1/events` | rangées de l'accueil, exploration des événements (grille + carte) | mode anonyme ; EXT § C.4 |
| 2 | GET `/v1/events/:idOrSlug` | page événement | mode anonyme ; EXT § C.3 |
| 3 | GET `/v1/events/:idOrSlug/ticket-types` | panneau des billets de la page événement | mode anonyme (pas de champs utilisateur) |
| 5 | GET `/v1/events/:idOrSlug/similar` | « More nights like this » (d'autres soirées comme celle-ci) | mode anonyme |
| 6 | GET `/v1/events/upcoming-by-venue-or-organizer` | pages lieu / organisateur | mode anonyme |
| 28 | GET `/v1/organizers/:idOrSlug` | page organisateur | mode anonyme ; EXT § C.6 |
| 29 | GET `/v1/organizers/:idOrSlug/summary` | carte organisateur sur la page événement | mode anonyme ; EXT § C.6 |
| 31 | GET `/v1/organizers/:idOrSlug/reviews` | (avis de l'organisateur, disponible) | mode anonyme |
| 32 | GET `/v1/organizers/:idOrSlug/events` | organisateur : à venir / passés | mode anonyme ; EXT § C.6 |
| 33 | GET `/v1/organizers/:idOrSlug/similar` | (disponible) | **bug en production : route manquante** (404 HTML) ; à implémenter comme Phase 2 I.6, anonyme |
| 126 | GET `/v1/public/cities` | sélecteur de ville, à propos | aucun (déjà public) |
| 127 | GET `/v1/public/tags?type=` | pastilles d'ambiance / de catégorie | aucun (déjà public) |
| 128 | GET `/v1/venues` | rangée de lieux de l'accueil, exploration des lieux | mode anonyme ; EXT § C.5 |
| 129 | GET `/v1/venues/:idOrSlug` | page lieu | mode anonyme |
| 130 | GET `/v1/venues/:idOrSlug/events` | onglet Événements de la page lieu | mode anonyme |
| 131 | GET `/v1/venues/:idOrSlug/similar` | (disponible) | mode anonyme |
| 132 | GET `/v1/venues/:idOrSlug/media` | onglet Photos de la page lieu | mode anonyme |
| 136 | GET `/v1/discover/places` | « Best places this week » (meilleurs lieux de la semaine) | aucun (déjà anonyme) |
| 157 | GET `/v1/venues/:idOrSlug/reviews` | onglet Avis de la page lieu | aucun (déjà anonyme) ; EXT § C.5 |
| 158 | GET `/v1/events/:idOrSlug/reviews` | (avis de l'événement, disponible) | aucun (déjà anonyme) |
| 162 | GET `/v1/events/:idOrSlug/vote-list` | bloc de vote de morceaux sur la page événement | aucun (déjà anonyme ; `404` quand aucune liste n'est ouverte) |

Tant que le § C.1 n'est pas en ligne, le nouveau site se rabat sur les routes `/v1/public/*` 116–118 et 120–125 (§ V.1). Les garder inchangées jusqu'à ce que nous confirmions la bascule, puis jusqu'au retrait du site admin actuel.

### C.2 Slugs des événements, lieux et organisateurs

URL publiques : `/events/[slug]` (partage `/e/[slug]`), `/venues/[slug]`, `/organizers/[slug]`.

**Formes EXT :** ajouter `slug` (string) à la forme `Venue` de la Phase 4 § D.1 et à la forme organisateur (Phase 2 I.1 / I.2, routes 28, 29). Les événements ont déjà un slug (`slug` / `externalId`, Phase 2 § A.2). Ajouter aussi `organizerSlug` et `venueInfo.slug` à la forme événement de la Phase 4 § C.2, pour que la page événement puisse créer des liens sans appel supplémentaire (§ C.3).

| Règle | Détail |
| --- | --- |
| Format | `^[a-z0-9]+(-[a-z0-9]+)*$`, 80 caractères max. Accents translittérés (`é` → `e`), autres caractères supprimés. S'il ne reste rien (p. ex. un nom en écriture arabe uniquement), utiliser `p-<8 premiers caractères de l'uuid>`. |
| Source | Événement : titre (+ `-dd-mm` de `startsAt` quand le slug du titre est pris). Lieu : `name-city` (`studio-neuf-paris`). Organisateur : nom (`nuit-blanche-collective`). |
| Unicité | Unique par type (un événement et un lieu peuvent partager un slug). Collision → suffixe `-2`, `-3`… |
| Réservés | `new`, `edit`, `app`, `e`, `search`, `map`, `api`, `admin`, `login`, `signup` ne sont jamais générés. |
| Renommages | Un nouveau slug est généré quand le champ source change (titre, nom, ville). L'ancien slug est conservé à jamais dans un **historique de slugs** et continue de se résoudre. |
| Recherche | Chaque route qui prend un `:id` d'événement, de lieu ou d'organisateur (2, 3, 5, 28–33, 129–132, 157, 158, 162, 223, et les liens « voir comme un invité » côté admin) accepte l'uuid, le slug courant ou n'importe quel slug historique, et renvoie le `slug` courant. Le serveur Next.js le compare à celui demandé et répond `308` vers l'URL courante. |
| Supprimé | Un slug dont l'entité a été supprimée se résout en `410 gone` sur la route 220 pour que le site puisse répondre `410` (SEO). |

#### C.2.1 Route 220 — GET `/v1/public/slugs/:type/:slug`

Résolveur léger utilisé par le middleware Next.js (redirections, liens de partage `/e/[slug]`) sans charger toute la charge utile de la page.

**Accès :** `X-Api-Key` (anonyme) ou n'importe quel JWT. Non bloqué.

`:type` ∈ `event | venue | organizer`.

**Réponse 200**

```json
{ "type": "venue", "id": "uuid", "slug": "studio-neuf-paris", "isCurrent": false }
```

`isCurrent: false` = le slug demandé est un slug historique ; rediriger vers `slug`.

**Règles :** contenu masqué (brouillon, partenaire non vérifié) → `404`. Un organisateur avec `partnerType = venue` est toujours résolu comme `organizer` (la redirection vers son lieu est décidée avec `primaryVenue`, § C.6).

**Erreurs :** `400 validation_failed` (type invalide), `404 not_found`, `410 gone`.

### C.3 Page événement (routes 2 / 3 / 5 / 162)

Affiche l'événement, les billets (la réservation se termine dans l'application), les cartes organisateur et lieu, le bloc de vote de morceaux, les événements similaires.
**Utilise (en ligne) :** 2, 3, 5, 29, 129, 162 (toutes anonymes selon § C.1).

**Forme événement EXT § C.2** (routes 1, 2, 5, 6) :

| Champ | Type | Notes |
| --- | --- | --- |
| `organizerSlug` | string | pour le lien « by Nuit Blanche Collective » (par Nuit Blanche Collective) |
| `venueInfo.slug` | string \| null | `null` quand le lieu n'est pas sur GooSwing (`registered: false`, pas de lien) |
| `venueInfo.area` | string \| null | « Paris 11e » à côté du nom du lieu (même valeur que `area` du § D.1) |
| `venueInfo.postalCode` | string \| null | bloc d'adresse |
| `voteListOpen` | bool | `true` quand une liste de vote de cet événement est ouverte en ce moment. Permet à la page d'afficher « LIVE VOTE OPEN » (vote en direct ouvert) sans appeler 162 pour chaque carte. Peut être mis en cache. |

Champs dont la page a aussi besoin mais qui relèvent du formulaire d'événement (spécifiés au § G, pas ici) : `dressCode`, `idRequired` (repli sur les valeurs du lieu), `kind` du billet, `options[]`, `allowsGroupBooking`, `maxPerOrder`, frais de service au paiement.

« Friends going » (amis qui y vont) est masqué sur le web (exige un JWT d'invité et le social utilisateur, routes 186–207, exclus). Bloc line-up : exclu.

### C.4 Accueil et exploration des événements

**Sections de l'accueil** (pas de nouvelle route ; le serveur Next.js les appelle en parallèle, cache de 60 s) :

| Section | Route |
| --- | --- |
| Sélecteur de ville | 126 |
| « Happening in {city} » (à l'affiche à {city}) + pastilles de moment (Tonight, This weekend, This week, Free entry) | 1 `city`, `from`/`to` (calculés dans le fuseau horaire de la ville de notre côté), `isFree`, `limit=8` |
| Vitrine du vote en direct | marketing statique (recommandé), ou 162 d'un événement choisi |
| Rangée de lieux | 136 `city&period=week` ou 128 `city&sort=rating&limit=4` |
| Parcourir par ambiance | 127 `type=party_type` et `type=music_style` |
| Bloc artistes, bloc communautés | exclus (illustration statique) |
| Badges des boutiques d'applications, QR | configuration du site (env), pas Odoo |

**Exploration des événements** utilise la route 1 avec les filtres de la Phase 4 § C.1 (`q`, `city`, `from`/`to`, `isFree`, `partyTypes[]`, `musicGenres[]`, `lat`/`lng`, `sort`, `limit`, `cursor`). « Featured this week » utilise 117 (événements avec une image de couverture) au lancement.

**EXT route 1 :**

| Paramètre / champ | Type | Notes |
| --- | --- | --- |
| `sort=price` | valeur d'enum | `fromPriceCents` croissant ; événements gratuits d'abord ; égalités départagées par `startsAt` |
| `totalCount` (réponse) | int | nombre total d'éléments correspondants pour « All events in Paris (42) ». Exact jusqu'à 1000, puis `1000` + `totalCountCapped: true` |

Les pastilles de catégorie doivent venir de 127 ; elles ne renvoient des résultats qu'une fois le bug en production F3 corrigé (`partyTypes` vide sur chaque événement).

### C.5 Exploration des lieux et page lieu

**Utilise (en ligne) :** 128, 129, 130, 132, 136, 157 (anonymes selon § C.1).

**EXT route 128 :**

| Paramètre | Notes |
| --- | --- |
| `sort=events_this_week` | `eventsThisWeek` décroissant, puis `rating.average` |

**EXT `Venue` § D.1** (champs nécessaires à l'exploration et à l'accueil seulement ; la forme du lieu et les champs de porte / règlement `minAge`, `idRequired`, `dressCode`, `houseRules[]`, `nearestTransit`, fourchette `priceLevel` relèvent du § I) :

| Champ | Type | Notes |
| --- | --- | --- |
| `eventsThisWeek` | int | événements publiés avec `startsAt` dans [maintenant, maintenant + 7 jours) |
| `nextOpensAt` | ISO \| null | prochaine ouverture d'après `openingHours` dans le fuseau horaire du lieu (« Opens at 18:00 », ouvre à 18:00) ; `null` quand ouvert maintenant ou inconnu |
| `nextEvent` | `{ id, slug, title, startsAt }` \| null | prochain événement publié au lieu (« Next: tonight · Deep House Session », prochain : ce soir) |

**Élément EXT route 157 :**

| Champ | Type | Notes |
| --- | --- | --- |
| `event` | `{ id, slug, title }` \| null | l'événement auquel l'auteur de l'avis a assisté (« Deep House Session · 2 weeks ago », il y a 2 semaines) |

Les pastilles de type de l'exploration « Jazz bar », « Brunch », « Live music » ne sont pas des types de lieux ; le frontend les fait correspondre à des filtres `musicGenres[]` / `partyTypes[]` sur 128. Aucun changement backend.

### C.6 Page organisateur et liste publique des organisateurs

**Utilise (en ligne) :** 28, 32 (`when=upcoming|past`), 29 (anonymes selon § C.1).

**EXT routes 28 / 29 (forme organisateur) :**

| Champ | Type | Notes |
| --- | --- | --- |
| `slug` | string | § C.2 |
| `primaryVenue` | `{ id, slug, name }` \| null | uniquement pour `partnerType = venue` : son premier lieu. Le site redirige `/organizers/[slug]` vers `/venues/[primaryVenue.slug]`. `null` pour les partenaires organisateurs. |

**EXT route 32 (éléments `when=past`) :**

| Champ | Type | Notes |
| --- | --- | --- |
| `rating` | `{ average, count }` \| null | avis d'événement de cet événement passé (« ★ 4.8 ») ; `null` quand aucun avis |

#### C.6.1 Route 221 — GET `/v1/public/organizers`

Liste publique des pages organisateurs (sitemap, future exploration). Les partenaires lieux ne sont pas listés (on les atteint par leurs lieux).

**Accès :** `X-Api-Key` ou n'importe quel JWT. Non bloqué (seuls les partenaires vérifiés sont renvoyés).

**Requête :** `city` (exact, insensible à la casse), `q` (nom), `limit` (20 par défaut, 100 max), `cursor`.

**Réponse 200**

```json
{
  "items": [
    {
      "id": "uuid",
      "slug": "nuit-blanche-collective",
      "name": "Nuit Blanche Collective",
      "logoUrl": "https://… | null",
      "city": "Paris",
      "isVerified": true,
      "followerCount": 2400,
      "upcomingEventCount": 5,
      "updatedAt": "2026-12-01T10:00:00.000Z"
    }
  ],
  "nextCursor": null,
  "hasMore": false
}
```

Tri : `followerCount` décroissant, puis `name`. **Erreurs :** `400 validation_failed`.

#### C.6.2 Route 222 — GET `/v1/public/sitemap`

Flux pour `sitemap.xml`. Renvoie chaque page publique d'un type avec sa dernière modification.

**Accès :** `X-Api-Key`. Non bloqué.

**Requête :** `type` ∈ `event | venue | organizer` (obligatoire), `limit` (1000 par défaut, 5000 max), `cursor`.

**Réponse 200**

```json
{ "items": [ { "id": "uuid", "slug": "deep-house-session", "updatedAt": "2026-12-01T10:00:00.000Z" } ], "nextCursor": "string | null", "hasMore": true }
```

**Règles :** événements : publiés, à venir et passés des 12 derniers mois, annulés exclus. Lieux et organisateurs : partenaires vérifiés uniquement. `updatedAt` = dernière modification du contenu de la page (nom, description, médias, liste d'événements).
**Erreurs :** `400 validation_failed`.

#### C.6.3 Route 223 — GET `/v1/organizers/:idOrSlug/venues`

Bloc « Where they play » (où ils jouent) : lieux distincts des événements publiés de l'organisateur.

**Accès :** `X-Api-Key` ou n'importe quel JWT. Non bloqué.

**Requête :** `months` (12 par défaut, 36 max).

**Réponse 200**

```json
{
  "items": [
    { "id": "uuid | null", "slug": "studio-neuf-paris | null", "name": "Studio Neuf", "area": "Paris 11e", "city": "Paris", "registered": true, "eventCount": 14, "lastEventAt": "2026-11-14T22:00:00.000Z" }
  ]
}
```

**Règles :** événements avec `startsAt` dans les `months` derniers mois ou à venir. Les lieux hors plateforme (Phase 4 § R.3, `venueId: null`) sont inclus avec `id: null`, `slug: null`, `registered: false`, regroupés par `googlePlaceId` ou par nom + ville. Tri par `eventCount` décroissant. 24 éléments max.
**Erreurs :** `404 not_found`.

### C.7 Télécharger l'application et « Text me the link »

La page Télécharger l'application (`/app`) et le relais de réservation de la page événement (« Finish your booking in the app » → « Text me the link instead », terminez votre réservation dans l'application → envoyez-moi plutôt le lien par SMS) envoient au visiteur un SMS avec un lien qui ouvre l'application (lien universel / repli vers la boutique, construit de notre côté).

#### Route 224 — POST `/v1/public/app-links/sms`

**Accès :** `X-Api-Key` + `X-Client-Ip`. Non bloqué. `Idempotency-Key` obligatoire. Le captcha est vérifié par notre serveur Next.js avant l'appel (Turnstile / hCaptcha).

**Requête**

```json
{
  "phone": "+33612345678",
  "locale": "fr",
  "eventSlug": "deep-house-session",
  "ticketTypeId": "uuid",
  "quantity": 2,
  "optionId": "uuid"
}
```

`phone` (E.164) et `locale` (`fr|en`) obligatoires ; le reste est optionnel (`ticketTypeId`, `quantity` et `optionId` uniquement avec `eventSlug`).

**Réponse 202**

```json
{ "status": "queued" }
```

**Règles**
- Le serveur **construit lui-même le lien** à partir de sa configuration (`[WEB BASE URL]/app` (URL de base du site) ou `[WEB BASE URL]/e/{slug}?t={ticketTypeId}&q={quantity}&o={optionId}`). Le client n'envoie jamais d'URL (pas de relais de spam).
- Texte du SMS issu d'un modèle fixe par langue (« GooSwing: get the app and finish your booking: {link} »).
- Le numéro de téléphone n'est **pas stocké** (la page promet « only used to send the link, then it is deleted », utilisé uniquement pour envoyer le lien, puis supprimé). Seul un hachage salé est conservé 24 h pour les limites de débit.
- Limites de débit : 3 par numéro par 24 h, 10 par IP par heure → `429 rate_limited`.
- Pays autorisés : [SMS COUNTRIES, p. ex. FR, MA, BE, ES] (pays SMS) ; les autres → `422 unsupported_country`.
- `eventSlug` inconnu → le lien générique de l'application est envoyé (pas d'erreur, pas de fuite d'information).

**Erreurs :** `400 validation_failed`, `422 unsupported_country`, `429 rate_limited`, `503 upstream_unavailable` (prestataire SMS indisponible).

### C.8 Formulaires publics : leads commerciaux, demandes de support, signalements de contenu

Règles communes aux routes 225–228 : `X-Api-Key` + `X-Client-Ip`, `Idempotency-Key` obligatoire, captcha vérifié par notre serveur avant l'appel, limite de débit de 5 par IP par heure par route (`429 rate_limited`), champs texte rognés, HTML supprimé, champs de type `message` de 5000 caractères max. Non bloqué.

#### Route 225 — POST `/v1/public/sales-leads`

Formulaire « Talk to sales » (parler aux ventes) (`/sales`).

**Requête**

```json
{
  "partnerType": "venue",
  "firstName": "Mehdi",
  "lastName": "L.",
  "email": "mehdi@studioneuf.fr",
  "phone": "+33612345678",
  "organizationName": "Studio Neuf",
  "city": "Paris",
  "eventsPerMonth": "5-10",
  "message": "We run 3 nights a week…",
  "locale": "fr",
  "source": "talk-to-sales"
}
```

| Champ | Règle |
| --- | --- |
| `partnerType` | obligatoire, `venue | organizer | other` |
| `firstName`, `lastName` | obligatoires, 1..80 |
| `email` | obligatoire, e-mail valide |
| `phone` | optionnel, E.164 ou texte libre ≤ 30 |
| `organizationName` | obligatoire, 1..120 |
| `city` | obligatoire, 1..80 (texte libre) |
| `eventsPerMonth` | obligatoire, `1-4 | 5-10 | 11-30 | 30+` |
| `message` | optionnel, ≤ 5000 |
| `locale` | `fr | en` |
| `source` | `talk-to-sales | partner-page | create-event` (par défaut `talk-to-sales`) |

**Réponse 201**

```json
{ "leadId": "uuid" }
```

**Règles :** crée un `crm.lead` (type lead, tags `partnerType`, `eventsPerMonth`, `source`). Même e-mail dans les 24 h → le lead existant est mis à jour (message ajouté) et son id renvoyé. E-mail de confirmation à l'expéditeur (« someone from our team will email you within [RESPONSE TIME] », quelqu'un de notre équipe vous écrira sous [RESPONSE TIME], délai de réponse).
**Notifie :** `sales.lead_created` (équipe commerciale).
**Erreurs :** `400 validation_failed`, `429 rate_limited`.

#### Route 226 — POST `/v1/public/support-requests`

Formulaire de contact « Still stuck? » (toujours bloqué ?) de la page d'aide (`/help#contact`).

**Requête**

```json
{
  "email": "sara@example.com",
  "topic": "payments_refunds",
  "bookingRef": "GS-9A36",
  "message": "I was charged twice…",
  "audience": "guests",
  "locale": "en"
}
```

| Champ | Règle |
| --- | --- |
| `email` | obligatoire |
| `topic` | obligatoire, `tickets_bookings | payments_refunds | refund | my_account | personal_data | safety | report_content | contest_door_ban | partner_question | other` |
| `bookingRef` | optionnel, `^GS-[A-Z0-9]{4,12}$` |
| `message` | obligatoire, 1..5000 |
| `audience` | `guests | partners` |
| `locale` | `fr | en` |

**Réponse 201**

```json
{ "reference": "SUP-482913" }
```

**Règles**
- Crée un ticket de support (Odoo Helpdesk s'il est installé, sinon un `mail.thread` sur un modèle de support) avec le sujet, l'audience et la langue.
- `bookingRef` est vérifié silencieusement : quand il existe **et** appartient à `email`, la réservation est liée au ticket ; sinon il est stocké comme texte. La réponse ne dit jamais lequel des deux.
- Sujet `personal_data` → aussi signalé pour la file du DPO. `safety` → priorité haute.
- E-mail d'accusé de réception avec la référence. Conservation : 3 ans après la clôture, puis suppression (notice de confidentialité sur la page).

**Notifie :** `support.request_created` (équipe de support).
**Erreurs :** `400 validation_failed`, `429 rate_limited`.

La fenêtre « Contact support » de l'espace de travail utilise la route 255 (§ S.7), même modèle de ticket.

#### Route 227 — POST `/v1/public/content-reports`

Formulaire de notification de l'art. 16 du DSA sur la page juridique « Report content » (signaler un contenu).

**Requête**

```json
{
  "contentRef": "https://gooswing.com/events/deep-house-session",
  "category": "fraud_scam",
  "explanation": "This event does not exist…",
  "reporterName": null,
  "reporterEmail": "x@example.com",
  "goodFaith": true,
  "locale": "fr"
}
```

| Champ | Règle |
| --- | --- |
| `contentRef` | obligatoire : une URL de notre domaine ou une référence `GS-…` (≤ 500) |
| `category` | obligatoire, `illegal_content | hate_discrimination | harassment | fraud_scam | intellectual_property | minors_at_risk | personal_data | other` |
| `explanation` | obligatoire, 1..5000 |
| `reporterName` | optionnel |
| `reporterEmail` | optionnel ; **obligatoire** quand `category = intellectual_property` |
| `goodFaith` | obligatoire, doit valoir `true` |

**Réponse 201**

```json
{ "reference": "DSA-123456" }
```

**Règles :** le serveur tente de résoudre `contentRef` vers une cible (événement, lieu, organisateur, avis, référence de réservation) et stocke `targetType` + `targetId` quand il la trouve ; il ne dit jamais à l'auteur du signalement s'il en a trouvé une. La référence est générée côté serveur (aujourd'hui le navigateur l'invente). E-mail d'accusé de réception quand `reporterEmail` est fourni. Le traitement (exposé des motifs, recours de 6 mois) est fait par l'équipe GooSwing dans le back-office Odoo ; aucune route côté partenaire (la modération de la Communauté est exclue).
**Notifie :** `dsa.report_created` (équipe confiance et sécurité).
**Erreurs :** `400 validation_failed`, `429 rate_limited`.

#### Route 228 — POST `/v1/public/consents` (optionnel, P3)

Journal de preuve du consentement pour le bandeau cookies. Le bandeau fonctionne sans lui (choix conservé dans le navigateur, expirant au bout de 6 mois de notre côté).

**Requête**

```json
{ "consentId": "uuid", "action": "custom", "choices": { "measurement": true, "marketing": false }, "policyVersion": "1.0", "locale": "fr" }
```

`consentId` est généré par le navigateur et conservé avec le choix. `action` ∈ `accept_all | refuse_all | custom`.

**Réponse 204.** **Règles :** stocke `consentId`, les choix, la version, l'horodatage et un hachage salé de l'IP pendant 13 mois (recommandation de la CNIL). Aucun lien avec un utilisateur.
**Erreurs :** `400 validation_failed`, `429 rate_limited`.

### C.9 Configuration de la plateforme

#### Route 229 — GET `/v1/public/platform-config`

Valeurs métier affichées sur plusieurs pages (frais de service de la page événement, aide, pages partenaires, « review takes… » (la revue prend…) de l'intégration, vérification) et versions juridiques en vigueur enregistrées à l'acceptation (§ D.6, § E.5). Une seule source pour que le web, l'application et les factures affichent les mêmes chiffres.

**Accès :** `X-Api-Key` ou n'importe quel JWT. Non bloqué. `Cache-Control: public, max-age=300`.

**Réponse 200**

```json
{
  "serviceFee": {
    "EUR": { "percent": 0.0, "fixedCents": 0 },
    "MAD": { "percent": 0.0, "fixedCents": 0 }
  },
  "partnerCommission": { "onlinePercent": 0.0, "venuePaymentPercent": 0.0 },
  "payouts": { "holdDays": 7, "minimumCents": 0, "defaultSchedule": "weekly", "instantFeeBps": 100 },
  "commission": { "disputeWindowDays": 30 },
  "refunds": { "standardText": "…", "standardWindowHours": 48 },
  "privacy": { "guestDataRetentionMonths": 24, "kybDocumentRetentionMonths": 60 },
  "support": { "guestResponseBusinessDays": 2, "partnerResponseHours": 24 },
  "verification": { "reviewBusinessDays": 2 },
  "payments": { "enabled": false },
  "legal": {
    "partnerAgreement": { "version": "1.0", "effectiveAt": "2026-12-01T00:00:00.000Z" },
    "privacy": { "version": "1.0", "effectiveAt": "2026-12-01T00:00:00.000Z" },
    "terms": { "version": "1.0", "effectiveAt": "2026-12-01T00:00:00.000Z" },
    "termsOfSale": { "version": "1.0", "effectiveAt": "2026-12-01T00:00:00.000Z" }
  },
  "updatedAt": "2026-12-01T00:00:00.000Z"
}
```

**Règles**
- Les valeurs sont modifiées par l'équipe GooSwing dans le back-office Odoo. Tous les nombres ci-dessus sont des placeholders que GooSwing doit fournir (§ R). `serviceFee` et `partnerCommission` sont les **valeurs par défaut** du plan de frais par partenaire (§ P.0) ; un partenaire qui a son propre plan voit ses propres valeurs dans les routes d'espace de travail du § P.
- `serviceFee` **doit** être la valeur utilisée au paiement (routes 145 / 148). La page événement l'affiche avant le relais vers l'application.
- `legal.*.version` doit être égal à la version imprimée dans les textes juridiques statiques du dépôt du site (processus de publication : publier le texte, puis incrémenter la version ici).
- Les URL des boutiques, les liens sociaux et les e-mails de contact sont de la **configuration du site** (env), pas Odoo.

**Erreurs :** aucune hormis `401 invalid_api_key`.

### C.10 Suivre, enregistrer et voter sur le web (décision : le web ouvre l'application)

Décision recommandée appliquée dans cette spec : **pas de connexion visiteur sur le site**. Enregistrer l'événement (♡), suivre un organisateur / un lieu, « See friends going » (voir les amis qui y vont), « Suggest a song » (suggérer un morceau) et « Vote » ouvrent la fenêtre « Open GooSwing in the app » (ouvrir GooSwing dans l'application) avec un lien profond (lien universel + QR + repli vers la boutique). La réservation fait de même (« Finish your booking in the app »).

- **Travail backend : aucun.** Les réponses anonymes renvoient toujours `isFollowing / isSaved = false` (§ C.1), donc les boutons s'affichent dans leur état « désactivé ».
- Les liens profonds (`/e/{slug}?action=save`, `/organizers/{slug}?action=follow`, `/e/{slug}?t=&q=&o=` pour la réservation) sont construits de notre côté ; AASA / assetlinks sont de notre côté.
- Les bascules locales du prototype sont retirées du frontend.
- L'alternative (connexion visiteur sur le web) est décrite au § B.

---

## D. Identité du partenaire, intégration et appartenances

Nouvelles routes de cette section : 230–233.

### D.1 Modèle

| Entité | Ce que c'est |
| --- | --- |
| **Utilisateur** | Un utilisateur Clerk (`jwt.sub`). Le même compte dans l'application et l'espace de travail. Odoo garde un profil par utilisateur (routes 62/63, Phase 2 C.1). |
| **Partenaire** | L'enregistrement `organizer` (Phase 3). A un `partnerType` ∈ `venue | organizer` (Phase 4 § R.1), défini une fois à la création (route 65), jamais modifié par le partenaire (`422 partner_type_immutable` sur la route 67). Un partenaire lieu possède 1..n lieux ; un partenaire organisateur n'en possède aucun. |
| **Appartenance** | Lien utilisateur ↔ partenaire : `role` ∈ `owner | admin | member`, `permissions[]`, `eventAccess` (§ A.3, § F.1). **Un utilisateur peut avoir plusieurs appartenances** (p. ex. propriétaire d'un partenaire lieu et admin d'un partenaire organisateur). Exactement un `owner` par partenaire. |

Remplace la règle de la Phase 3 « un organisateur par utilisateur » (Phase 3 § A.2). Le **partenaire actif** d'une requête est choisi avec `X-Organizer-Id` (§ A.2).

Routes **exemptées** de `X-Organizer-Id` / `organizer_required` (elles fonctionnent sans partenaire ou entre partenaires) : 60, 61, 62, 63, 64, 65, 115 (types `avatar`, `organizerImage` seulement, § D.8), 230, 232, 233, 246, 247, 248, 249, et toutes les routes `/v1/me/*`.

### Forme — Membership

```json
{
  "organizerId": "uuid",
  "name": "Studio Neuf",
  "slug": "studio-neuf-paris",
  "initials": "SN",
  "logoUrl": "https://… | null",
  "partnerType": "venue",
  "venueCount": 2,
  "currency": "EUR",
  "verificationStatus": "verified",
  "role": "owner",
  "permissions": ["entry", "music", "social"],
  "eventAccess": "all",
  "joinedAt": "2026-03-01T09:00:00.000Z",
  "lastActiveAt": "2026-12-06T18:00:00.000Z"
}
```

`verificationStatus` selon le § E.1. `eventAccess` vaut `"all"` ou un tableau d'ids d'événements (§ A.3).

### D.2 Flux Clerk ↔ Odoo

| Étape | Clerk (notre frontend) | Odoo |
| --- | --- | --- |
| CTA de la page partenaire, `/signup` (Google, Apple, e-mail + mot de passe + consentement) | flux personnalisé `signUp`, code par e-mail, `legalAccepted` | rien |
| `/login` (Google, Apple, e-mail + mot de passe, mot de passe oublié par code e-mail) | `signIn` | rien |
| Première requête connectée | JWT de session | **61** provisionnement (profil seulement, § D.4), puis **60** → `needsOnboarding: true`, pas de partenaire actif |
| L'utilisateur a une invitation d'équipe en attente | — | 60 `pendingInvitationCount > 0` → le web affiche l'invitation (247/248) avant de proposer l'intégration |
| Étapes 1–4 de l'intégration | — | **64** préremplissage + brouillon, **115** envois de fichiers (autorisés avant l'existence d'un partenaire, § D.8), **230** « Save & exit » |
| Étape 5 « Create my workspace » (créer mon espace de travail) | — | **65** crée le partenaire, l'appartenance propriétaire, le lieu (partenaires lieux) et enregistre les consentements |
| L'espace de travail s'ouvre | — | **60** avec le nouveau partenaire actif ; `verificationStatus: needed` → mode « nouveau partenaire, non vérifié » (§ D.9) |
| « Add a venue or organizer profile » (ajouter un profil de lieu ou d'organisateur) (sélecteur, Réglages › Profils partenaires) | — | intégration à nouveau → **65** crée un **second** partenaire ; sélecteur via **232** + `X-Organizer-Id` |
| Un utilisateur de l'application (même e-mail) clique sur « Create a partner account » (créer un compte partenaire) | Clerk dit « e-mail déjà pris » → le frontend bascule sur la connexion, le texte précise que le compte de l'application est réutilisé | puis comme ci-dessus |

Le webhook Clerk reste « vérifier et acquitter » ; Odoo n'en dépend pas. Les changements d'e-mail et de téléphone relèvent de Clerk (Phase 4 K.1).

### D.3 EXT route 60 — GET `/v1/admin/me/context`

Appelée à chaque chargement de page de l'espace de travail. Doit rester rapide (`Cache-Control: private, max-age=30`). Exemptée de `organizer_required` : sans `X-Organizer-Id`, elle utilise le **dernier partenaire actif** (mémorisé par le serveur à chaque appel de 60 avec un en-tête valide) ou, à défaut, la première appartenance par `joinedAt`.

**Réponse 200**

```json
{
  "userId": "user_2abc123XYZ",
  "user": { "displayName": "Mehdi L.", "email": "mehdi@example.com", "avatarUrl": null, "language": "fr" },
  "needsOnboarding": false,
  "onboarding": { "hasDraft": false, "step": null, "updatedAt": null },
  "membershipCount": 2,
  "pendingInvitationCount": 0,
  "activePartner": {
    "id": "uuid",
    "name": "Maison Lune",
    "slug": "maison-lune-paris",
    "logoUrl": null,
    "partnerType": "venue",
    "currency": "EUR",
    "timezone": "Europe/Paris",
    "verificationStatus": "needed",
    "submittedAt": null,
    "isVerified": false,
    "payoutStatus": "not_set_up",
    "agreement": { "currentVersion": "1.0", "signedVersion": null, "mustAccept": false, "acceptBy": null }
  },
  "membership": { "role": "owner", "permissions": ["entry", "music", "social"], "eventAccess": "all" },
  "capabilities": {
    "webWorkspace": true,
    "createEvents": false,
    "publishEvents": false,
    "sellPaidTickets": false,
    "pageLive": false
  },
  "role": "admin",
  "organizer": { "id": "uuid", "name": "Maison Lune", "email": "hello@maisonlune.fr", "phone": null }
}
```

| Champ | Notes |
| --- | --- |
| `needsOnboarding` | `true` quand l'utilisateur n'a **aucune appartenance active**. Remplace l'heuristique « `city` de l'organisateur est null ». |
| `onboarding` | issu du brouillon (§ D.7) : `step` 1..5 pour que la connexion reprenne à la bonne étape. |
| `activePartner`, `membership` | `null` quand `membershipCount = 0`. |
| `activePartner.verificationStatus` | § E.1 (`needed | review | verified | rejected`). |
| `activePartner.payoutStatus` | `not_set_up | pending | active | restricted` (défini au § P). |
| `activePartner.agreement` | `mustAccept: true` quand une version plus récente du contrat partenaire existe et que le partenaire a signé une version plus ancienne ; `acceptBy` = échéance après laquelle les ventes s'arrêtent (§ E.6). Alimente le bandeau supérieur. |
| `capabilities` | calculé côté serveur ; le web s'en sert pour les verrous, l'API applique les mêmes règles. `webWorkspace: false` pour `member` (application seulement, § F.1). `createEvents`, `publishEvents`, `pageLive` = vérifié. `sellPaidTickets` = vérifié **et** `payoutStatus = active`. |
| `role`, `organizer` | champs **hérités** conservés tels quels pour le site admin actuel jusqu'à son retrait (`role` converti selon § F.6). |

**Erreurs :** `401`, `403 not_a_member` (l'en-tête désigne un partenaire auquel l'utilisateur n'appartient pas).

### D.4 EXT route 61 — POST `/v1/admin/me/provision`

**Changement (arrêter l'organisateur factice) :** la route 61 ne fait plus que créer ou mettre à jour le profil de l'utilisateur (étape 1 de la Phase 3 B.2). Elle **ne crée plus ni organisateur ni appartenance**. Tout utilisateur de l'application qui ouvre `/login` reste un simple utilisateur jusqu'à la route 65.

**Réponse 200**

```json
{ "needsOnboarding": true }
```

**Migration (script ponctuel) :** les organisateurs factices créés par l'ancienne route 61 et jamais complétés (nom du type « <name> Organizer <6 chars> », `city` null, sans lieu, sans événement, sans autre membre) sont archivés avec leur appartenance. Les partenaires dont l'intégration a été terminée continuent de fonctionner ; leur appartenance propriétaire devient `role: owner` (§ F.6).

### D.5 EXT route 64 — GET `/v1/admin/me/onboarding`

**Accès :** tout utilisateur connecté (aujourd'hui `admin` seulement → changement). Non bloqué. Exemptée de `X-Organizer-Id`.

Préremplissage pour un **nouveau** partenaire : valeurs du profil (ou valeurs Clerk quand elles sont vides) + le brouillon enregistré.

**Réponse 200 (champs ajoutés)**

| Champ | Type | Notes |
| --- | --- | --- |
| `personal.occupation` | string \| null | « Your role » (votre rôle) |
| `personal.language` | `fr \| en` | issu de `/v1/me/settings` (R14) |
| `draft` | `{ draftId, partnerType, step, data, updatedAt, expiresAt }` \| null | § D.7 |
| `organizer`, `venue` | objet \| null | désormais toujours `null`, sauf pour un utilisateur **hérité** dont l'organisateur factice n'a pas été archivé (city null) : l'organisateur factice est alors renvoyé pour que 65 le complète |

### D.6 EXT route 65 — POST `/v1/admin/me/onboarding`

**Accès :** tout utilisateur connecté (aujourd'hui `admin` seulement → changement). Non bloqué. Exemptée de `X-Organizer-Id`. `Idempotency-Key` **obligatoire** (un rejeu renvoie la première réponse).

Crée un **nouveau partenaire** à chaque appel (plus de mise à jour « de l'organisateur de l'appelant »). Transactionnel.

**Requête**

```json
{
  "partnerType": "venue",
  "draftId": "uuid | null",
  "personal": {
    "displayName": "Mehdi L.",
    "occupation": "Owner",
    "phone": "+33612345678",
    "avatarUrl": "https://… | null",
    "language": "fr"
  },
  "organizer": {
    "name": "Maison Lune",
    "tagline": null,
    "about": "Rooftop bar in Paris 2e…",
    "logoUrl": "https://…",
    "coverImageUrl": "https://…",
    "email": "hello@maisonlune.fr",
    "phone": null,
    "websiteUrl": null,
    "instagramHandle": "maisonlune",
    "tiktokHandle": null,
    "facebookHandle": null,
    "city": "Paris",
    "countryCode": "FR",
    "musicStyleTagIds": ["uuid", "uuid"],
    "organizerType": null,
    "eventsPerMonth": null,
    "preferredVenueIds": [],
    "customPolicies": []
  },
  "venue": {
    "name": "Maison Lune",
    "venueType": "rooftop",
    "capacity": 300,
    "priceLevel": 3,
    "description": null,
    "addressLine1": "[VENUE ADDRESS]",
    "postalCode": "75002",
    "city": "Paris",
    "region": "Île-de-France",
    "countryCode": "FR",
    "lat": 48.8686,
    "lng": 2.3412,
    "googlePlaceId": "ChIJ…",
    "openingHours": [ { "day": 3, "opens": "18:00", "closes": "02:00" } ],
    "minAge": 18,
    "idRequired": true,
    "dressCode": "smart_casual",
    "amenities": ["cloakroom", "card_payment", "terrace"],
    "houseRules": ["No pricing by gender"],
    "musicStyleTagIds": ["uuid"]
  },
  "galleryImageUrls": ["https://…", "https://…"],
  "consents": { "partnerAgreementVersion": "1.0", "privacyVersion": "1.0", "accepted": true }
}
```

**Champs modifiés / ajoutés**

| Champ | Type | Notes |
| --- | --- | --- |
| `partnerType` | `venue \| organizer` | **obligatoire**. Stocké sur le partenaire ; immuable ensuite. |
| `draftId` | uuid \| null | le brouillon est supprimé en cas de succès |
| `personal.occupation` | string ≤ 100 \| null | écrit dans le profil admin (62/63) |
| `personal.language` | `fr \| en` | écrit dans `/v1/me/settings.language` |
| `organizer.email` | e-mail | **obligatoire** (e-mail public) |
| `organizer.musicStyleTagIds` | uuid[] ≤ 5 | tags `music_style` issus de 73 / 127 ; remplace les tags de l'organisateur de ce type (sémantique de la route 72) |
| `organizer.organizerType` | enum \| null | partenaires organisateurs seulement ; même champ et même enum qu'au § I (66/67). Valeurs de l'intégration : Collective → `collective`, Promoter → `promoter`, Artist / DJ → `artist`, Student union → `student_union`, Other → `other` |
| `organizer.eventsPerMonth` | int 0..999 \| null | partenaires organisateurs ; information commerciale seulement |
| `organizer.preferredVenueIds` | uuid[] ≤ 20 | « Venues you already work with » (lieux avec lesquels vous travaillez déjà) ; stocké sur l'organisateur, **aucune** demande n'est envoyée à ces lieux |
| `venue` | objet \| null | **obligatoire** pour `partnerType = venue` (`422 venue_required`) ; **doit être null/absent** pour `organizer` (`422 venue_not_allowed`) |
| `venue.name` | string | vaut `organizer.name` par défaut quand absent |
| `venue.addressLine1`, `postalCode`, `region` | string \| null | **bug en production : ignorés aujourd'hui** par la route 65 → doivent être enregistrés (le contournement par PATCH 84 disparaît) |
| `venue.googlePlaceId`, `priceLevel`, `openingHours`, `amenities`, `minAge`, `idRequired`, `dressCode`, `houseRules`, `musicStyleTagIds` | selon la forme du lieu du § I | écrits à la création. `musicStyleTagIds` vaut par défaut ceux de l'organisateur. |
| `venue.freeAccess`, `venue.freeForLadies` | — | plus envoyés (« No pricing by gender », pas de tarif selon le genre) ; stockés à `false` |
| `galleryImageUrls` | string[] ≤ 12 | **maximum de 12 appliqué** (`400 validation_failed`) |
| `consents` | objet | **obligatoire**, `accepted: true`. Les versions doivent être égales aux versions courantes (route 229 / 238), sinon `409 agreement_version_outdated` avec `details.current`. |

**Actions du serveur (une seule transaction)**
1. Mettre à jour le profil de l'utilisateur (`displayName`, `initials`, `occupation`, `phone`, `avatarUrl`) et `settings.language`.
2. Créer le partenaire (enregistrement organizer) avec `partnerType`, `verificationStatus: needed`, `isVerified: false`, un slug (§ C.2). Nom en double (insensible à la casse) → `409 conflict` « A partner with this name already exists » (un partenaire de ce nom existe déjà). La page n'est **pas publique** tant qu'il n'est pas vérifié (§ E.8).
3. Créer l'appartenance `owner` : `permissions: ["entry","music","social"]`, `eventAccess: "all"`.
4. Partenaires lieux : créer le lieu (`organizerId` = nouveau partenaire), même règle de visibilité.
5. Tags, galerie (`sortOrder` = index), `preferredVenueIds`.
6. Réclamer les fichiers envoyés référencés dans le corps (§ D.8). Une URL qui n'a pas été envoyée par cet utilisateur → `422 unknown_upload`.
7. Enregistrer les consentements : `{ userId, organizerId, partnerAgreementVersion, privacyVersion, acceptedAt, ip, userAgent }` (en ajout seul). C'est le consentement d'inscription ; la **signature** du contrat au nom de l'entité juridique se fait au § E.5.
8. Définir le nouveau partenaire comme dernier partenaire actif de l'utilisateur ; supprimer le brouillon.

**Réponse 201**

```json
{ "organizerId": "uuid", "venueId": "uuid | null", "partnerType": "venue", "verificationStatus": "needed", "slug": "maison-lune-paris" }
```

**Notifie :** `partner.created` (e-mail de bienvenue au propriétaire avec les prochaines étapes ; alerte interne à l'équipe de vérification).
**Erreurs :** `400 validation_failed`, `409 conflict` (nom), `409 agreement_version_outdated`, `422 venue_required`, `422 venue_not_allowed`, `422 unknown_upload`, `429 rate_limited` (plus de [MAX PARTNERS PER USER, p. ex. 5] partenaires possédés).

### D.7 Brouillon d'intégration (« Save & exit »)

#### Route 230 — PUT `/v1/admin/me/onboarding/draft`

**Accès :** tout utilisateur connecté. Non bloqué. Exemptée de `X-Organizer-Id`.

**Requête**

```json
{ "draftId": "uuid | null", "partnerType": "venue", "step": 3, "data": { "…": "the wizard form state, opaque to the server" } }
```

**Réponse 200**

```json
{ "draftId": "uuid", "partnerType": "venue", "step": 3, "updatedAt": "2026-12-07T10:00:00.000Z", "expiresAt": "2027-01-06T10:00:00.000Z" }
```

**Règles :** un brouillon par utilisateur (un PUT le remplace). `data` est stocké tel quel (JSON, 64 Ko max → `413 validation_failed`), sans validation ; les URL d'images qu'il contient sont des envois du § D.8. `step` 1..5. Expire 30 jours après la dernière mise à jour (tâche de nettoyage). Renvoyé par la route 64 (`draft`) et résumé dans la route 60 (`onboarding`). Supprimé par un 65 réussi.
**Erreurs :** `400 validation_failed`, `413 validation_failed`.

### D.8 EXT route 115 — envois de fichiers avant l'existence d'un partenaire

| Changement | Détail |
| --- | --- |
| Nouveau `kind: avatar` | photo de profil carrée, image ≤ 5 Mo. L'URL va dans `personal.avatarUrl` (65) ou `avatarUrl` (63). Même champ stocké que l'avatar de l'application (route 169). |
| Pas de partenaire requis | les types `avatar` et `organizerImage` sont acceptés d'un utilisateur **sans appartenance** (étapes 2–3 de l'intégration) et sans `X-Organizer-Id`. Le fichier appartient à l'utilisateur et est « non réclamé ». |
| Réclamation | la route 65 (ou 63, 67, 69 plus tard) réclame le fichier quand son URL est enregistrée. Les fichiers non réclamés sont supprimés au bout de 30 jours. Max 40 fichiers non réclamés par utilisateur (`429 rate_limited`). |
| Autres types | `eventHero`, `eventGallery`, `organizerVideo` exigent toujours un partenaire actif (owner/admin). |

Les documents de vérification n'utilisent jamais la route 115 (URL publiques) ; ils utilisent le § E.3.

### D.9 Mode « nouveau partenaire, non vérifié »

L'espace de travail affiche les écrans en attente (`newHome`, `newEvents`, `newCreateBlocked`, `newLocked`, `newTeam`, `newVenue`) tant que `activePartner.verificationStatus ≠ verified`. La correspondance écran → écran en attente se fait côté client ; l'API applique les mêmes verrous (§ E.8). Statut `needed` = « Documents needed » (documents requis), `review` = « In review » (en cours de revue), `rejected` = « Action needed » (action requise).

| Écran en attente | Données | Route |
| --- | --- | --- |
| newHome | bandeau, pastille de statut, suivi, 4 tâches de configuration, aperçu de la page du lieu | 60 + **231** |
| newEvents | listes vides (À venir 0, Brouillons 0, Passés 0) | 75 renvoie `[]` (la création d'événement est refusée) |
| newCreateBlocked | statut + suivi | 60 |
| newLocked | aucune | 60 |
| newTeam | ligne du propriétaire + invitations ; formulaire d'invitation (Admin / Porte / Musique / Social) | 109, 242, 243 (§ F.3) |
| newVenue | aperçu en lecture seule « Not live yet » (pas encore en ligne) | 231 `preview` ou 66 + 83 |

#### Route 231 — GET `/v1/admin/setup`

Liste de configuration du partenaire actif (newHome). Valable aussi pour les partenaires vérifiés (toutes les tâches faites).

**Accès :** propriétaire, admin. Non bloqué.

**Réponse 200**

```json
{
  "verification": {
    "status": "needed",
    "submittedAt": null,
    "reviewedAt": null,
    "requiredDocumentCount": 3,
    "providedDocumentCount": 1,
    "legalInfoDone": false,
    "agreementSigned": false
  },
  "payout": { "status": "not_set_up" },
  "team": { "memberCount": 1, "pendingInvitationCount": 2 },
  "page": { "status": "done", "missing": [] },
  "tasks": [
    { "key": "verification", "status": "todo", "required": true },
    { "key": "payout", "status": "todo", "required": false },
    { "key": "team", "status": "in_progress", "required": false },
    { "key": "page", "status": "done", "required": false }
  ],
  "preview": {
    "name": "Maison Lune",
    "partnerType": "venue",
    "venueType": "rooftop",
    "priceLevel": 3,
    "area": "Paris 2e",
    "city": "Paris",
    "musicStyles": ["House", "Disco"],
    "logoUrl": null,
    "coverImageUrl": "https://…",
    "isLive": false
  }
}
```

| Champ | Règle |
| --- | --- |
| `tasks[].status` | `todo | in_progress | in_review | done`. verification : `todo` (needed/rejected), `in_review` (review), `done` (verified). payout : `done` quand `payoutStatus = active`, `in_progress` quand `pending`. team : `done` quand ≥ 1 autre membre, `in_progress` quand seulement des invitations, sinon `todo`. page : `done` quand le nom, le logo ou la couverture, et la description sont renseignés. |
| `page.missing[]` | sous-ensemble de `logo`, `cover`, `about`, `address`, `openingHours` |
| `preview` | partenaires lieux : premier lieu ; partenaires organisateurs : champs de l'organisateur, `venueType`/`priceLevel`/`area` à null |

**Erreurs :** `401`, `403 not_a_member`, `403 forbidden_permission` (membre).

### D.10 Appartenances et sélecteur de partenaire

Le sélecteur de compte (barre latérale, menu du compte) et Réglages › Profils partenaires listent chaque partenaire auquel l'utilisateur appartient. Changer de partenaire = le web envoie un autre `X-Organizer-Id` ; la route 60 renvoie en écho le partenaire actif et le mémorise.

#### Route 232 — GET `/v1/admin/memberships`

**Accès :** tout utilisateur connecté. Non bloqué. Exemptée de `X-Organizer-Id`.

**Réponse 200**

```json
{ "items": [ { "…": "Membership shape (§ D.1)" } ], "lastActivePartnerId": "uuid | null" }
```

Trié par `lastActiveAt` décroissant. Inclut les partenaires quel que soit leur statut de vérification. Les partenaires archivés ne sont pas listés.

**Erreurs :** `401`.

#### Route 233 — DELETE `/v1/admin/memberships/:organizerId`

« Quitter » un partenaire (Réglages › Profils partenaires). Texte de confirmation : « You lose access to its events, bookings and finances. » (Vous perdez l'accès à ses événements, réservations et finances.)

**Accès :** le membre lui-même (admin ou membre). Non bloqué. Exemptée de `X-Organizer-Id`.

**Réponse 204.**

**Règles :** le propriétaire ne peut pas partir → `409 owner_cannot_leave` (transférer d'abord la propriété, route 250). Supprime l'appartenance, son accès aux événements et ses préférences de notification ; les invitations ouvertes envoyées par la personne qui part restent valides. Écrit l'activité `member.left` (§ F.5).
**Notifie :** `team.member_left` (propriétaire et admins).
**Erreurs :** `401`, `404 not_found` (pas membre), `409 owner_cannot_leave`.

« + Add a venue / organizer profile » relance l'intégration (routes 64 → 65). « + Add a venue » **à l'intérieur** d'un partenaire lieu (un second lieu) est la route 82 (§ I), pas un nouveau partenaire.

## E. Vérification et contrat partenaire

« Nous vérifions chaque lieu et chaque organisateur avant qu'il puisse créer des événements sur GooSwing. Seuls les propriétaires et les administrateurs voient cette page. » (« We verify every venue and organizer before it can create events on GooSwing. Only Owners and Admins see this page. ») L'écran Vérification recueille les documents KYB (privés), les informations légales + les données DAC7, et un contrat partenaire signé en un clic ; le partenaire soumet ensuite son dossier pour examen. Le personnel GooSwing décide dans le back-office Odoo. Tant qu'il n'est pas vérifié, le partenaire est en mode « nouveau partenaire » (§ D.9) et les routes bloquées répondent `403 partner_not_verified` (§ A.4, § E.8).

Nouvelles routes de cette section : 234–241. Aujourd'hui, seul un indicateur en lecture seule `isVerified` existe (route 66).

### E.1 Machine à états

| Statut | Libellé dans la maquette | Signification |
| --- | --- | --- |
| `needed` | Documents needed (Documents requis) | statut initial après la route 65 |
| `review` | In review (En cours d'examen) | soumis (route 241), en attente de GooSwing |
| `verified` | Verified ✓ (Vérifié ✓) | approuvé ; page en ligne, événements autorisés |
| `rejected` | Action needed (Action requise) | au moins un élément refusé ; le partenaire corrige et soumet à nouveau |

| Transition | Par | Déclencheur | Effets de bord |
| --- | --- | --- | --- |
| `needed → review` | propriétaire / admin | route 241 quand le dossier est complet | `submittedAt` ; saisies verrouillées |
| `rejected → review` | propriétaire / admin | route 241 après corrections | idem |
| `review → verified` | personnel GooSwing | approbation dans le back-office | `verifiedAt`, `isVerified = true`, la page et les lieux deviennent publics, capacités débloquées |
| `review → rejected` | personnel GooSwing | rejet dans le back-office (motif par document et/ou message global) | saisies déverrouillées pour les éléments rejetés |
| `verified → verified` + `recheck` | système / personnel | déclencheurs de re-vérification § E.7 | le partenaire continue de travailler ; sous-état recheck |
| `verified → rejected` | personnel GooSwing uniquement | nouvelle vérification échouée ou en retard, fraude | page masquée, routes bloquées à nouveau refusées |

`isVerified` (champ existant sur les formes d'organisateur) = `verificationStatus == "verified"`.

**Migration :** les partenaires existants ayant au moins un événement publié passent à `verified` avec `legacyVerified: true` (maintenus acquis ; le personnel pourra demander des documents plus tard via une nouvelle vérification). Les autres démarrent à `needed`. Décision B5 (§ B).

### Forme — Verification

```json
{
  "status": "rejected",
  "partnerType": "venue",
  "submittedAt": "2026-12-03T19:42:00.000Z",
  "reviewedAt": "2026-12-04T10:00:00.000Z",
  "verifiedAt": null,
  "legacyVerified": false,
  "message": "One document needs to be replaced.",
  "recheck": null,
  "canSubmit": false,
  "missing": ["registration"],
  "locked": false,
  "documents": [ "VerificationDocument" ],
  "legalInfo": "LegalInfo | null",
  "agreement": {
    "currentVersion": "1.0",
    "effectiveAt": "2026-12-01T00:00:00.000Z",
    "signedVersion": "1.0",
    "mustAccept": false,
    "acceptBy": null,
    "signature": "AgreementSignature | null"
  }
}
```

| Champ | Notes |
| --- | --- |
| `message` | message global du personnel GooSwing sur la dernière décision, ou `null` |
| `recheck` | `null` ou `{ reason: "legal_info_changed | name_changed | venue_address_changed | staff_request", status: "needed | review", dueAt }` (§ E.7) |
| `missing[]` | ce qui bloque la soumission : types de documents, `legal_info`, `agreement`. Vide quand `canSubmit` |
| `locked` | `true` pendant `review`, ou `verified` sans nouvelle vérification ouverte : les téléversements et les modifications des informations légales répondent `409 verification_locked` |

### Forme — VerificationDocument

Une ligne par document attendu (y compris les manquants, pour que la page affiche toutes les lignes).

```json
{
  "id": "uuid | null",
  "type": "venue_address",
  "requirement": "required",
  "venueId": "uuid | null",
  "venueName": "Maison Lune | null",
  "state": "rejected",
  "file": { "fileName": "lease_2025.pdf", "mimeType": "application/pdf", "sizeBytes": 812345, "uploadedAt": "2026-12-03T19:30:00.000Z" },
  "links": [],
  "rejectionReason": "The extract is older than 3 months."
}
```

| Type de partenaire | `type` | `requirement` | Par lieu | Notes |
| --- | --- | --- | --- | --- |
| venue | `registration` | required | non | Kbis de moins de 3 mois ou extrait RNE |
| venue | `legal_rep_id` | required | non | Pièce d'identité du représentant légal |
| venue | `venue_address` | required | **oui** (`venueId`) | bail, licence ou facture |
| venue | `alcohol_licence` | if_applicable | **oui** | exigé pour soumettre uniquement quand le lieu sert de l'alcool (le partenaire coche « nous servons de l'alcool » = le téléverser ; le personnel peut le demander) |
| organizer | `registration` | required (optional quand `legalInfo.legalStatus = individual`) | non | société, association ou SIRET |
| organizer | `legal_rep_id` | required | non | |
| organizer | `past_events` | optional | non | fichier **ou** jusqu'à 10 `links[]` (URL d'affiches, de pages) |

`state` ∈ `missing | uploaded | approved | rejected`. Un lieu ajouté plus tard (route 82) ajoute ses propres lignes `venue_address` / `alcohol_licence` et ouvre une nouvelle vérification (§ E.7).

### Forme — LegalInfo

```json
{
  "legalStatus": "professional",
  "legalName": "Studio Neuf SAS",
  "registrationNumber": "85032834500012",
  "legalAddress": { "line1": "[ADDRESS]", "postalCode": "75011", "city": "Paris", "countryCode": "FR" },
  "vatNumber": "FR12850328345 | null",
  "tin": "850328345",
  "dateOfBirth": null,
  "certifiedAt": "2026-12-03T19:35:00.000Z",
  "certifiedBy": { "userId": "user_…", "displayName": "Mehdi L." }
}
```

### Forme — AgreementSignature

```json
{
  "version": "1.0",
  "lang": "fr",
  "signerUserId": "user_…",
  "signerName": "Mehdi L.",
  "signerTitle": "Owner",
  "onBehalfOf": "Studio Neuf SAS",
  "signedAt": "2026-12-03T19:42:00.000Z",
  "documentSha256": "9f2c…",
  "signedPdfAvailable": true
}
```

L'adresse IP et le user agent sont enregistrés avec la signature (piste d'audit) mais ne sont pas renvoyés.

### E.2 Route 234 — GET `/v1/admin/verification`

Page Vérification, carte Réglages › Mon profil, Réglages › Documents légaux, bannière du contrat.

**Accès :** propriétaire, admin. Non bloqué.

**Réponse 200 :** forme `Verification`.

**Erreurs :** `401`, `403 not_a_member`, `403 forbidden_permission` (`details.required: "admin"`).

### E.3 Route 235 — POST `/v1/admin/verification/documents`

Téléverser ou remplacer un document. **Stockage privé**, jamais le CDN public de la route 115.

**Accès :** propriétaire, admin. Non bloqué.

**Requête (multipart/form-data)**

| Partie | Obligatoire | Notes |
| --- | --- | --- |
| `type` | oui | voir le tableau VerificationDocument pour le type de partenaire |
| `venueId` | pour `venue_address`, `alcohol_licence` | doit être un lieu du partenaire actif |
| `file` | oui, sauf `links` | PDF, JPG ou PNG, **10 Mo max** |
| `links` | uniquement pour `past_events` | tableau JSON de 1 à 10 URL https (envoyé comme partie JSON) |

**Réponse 201 :** le `VerificationDocument` mis à jour (`state: "uploaded"`).

**Règles**
- Type vérifié par les octets magiques (pas par l'extension ni par le type MIME du client) ; analyse antivirus avant l'acceptation du fichier (`422 file_rejected` en cas d'échec).
- Stocké chiffré dans un bucket privé sous un nom aléatoire. Seul le personnel de vérification GooSwing peut ouvrir les fichiers, via des URL signées à durée limitée dans le back-office. Le partenaire ne voit que le nom du fichier (« seule l'équipe de vérification de GooSwing les voit » — "only GooSwing's verification team sees them").
- Un nouveau téléversement du même `type` (+ `venueId`) **remplace** le fichier précédent (conservé 30 jours pour la piste d'audit, puis supprimé) et remet `state` à `uploaded`, en effaçant `rejectionReason`.
- Autorisé quand `status` ∈ `needed | rejected`, ou quand une nouvelle vérification est ouverte. Sinon `409 verification_locked`.
- Conservation : les documents sont conservés tant que le partenaire est actif et [RETENTION PERIOD AFTER CLOSURE] (durée de conservation après clôture) après la clôture, puis supprimés.

**Erreurs :** `400 validation_failed` (type non autorisé pour ce type de partenaire, liens sur un type autre que `past_events`), `404 not_found` (lieu), `409 verification_locked`, `413 validation_failed` (taille), `415 validation_failed` (type de fichier), `422 file_rejected`.

### E.4 Route 236 — DELETE `/v1/admin/verification/documents/:id`

Supprimer un document téléversé avant la soumission. **Accès :** propriétaire, admin. Non bloqué.

**Réponse 204.** Même règle de verrouillage que la 235 (`409 verification_locked`). La ligne repasse à `state: missing`.
**Erreurs :** `401`, `403`, `404`, `409 verification_locked`.

### E.5 Informations légales, contrat et signature

#### Route 237 — PUT `/v1/admin/verification/legal-info`

**Accès :** propriétaire, admin. Non bloqué.

**Requête**

```json
{
  "legalStatus": "professional",
  "legalName": "Studio Neuf SAS",
  "registrationNumber": "85032834500012",
  "legalAddress": { "line1": "[ADDRESS]", "postalCode": "75011", "city": "Paris", "countryCode": "FR" },
  "vatNumber": "FR12850328345",
  "tin": null,
  "dateOfBirth": null,
  "certified": true
}
```

| Champ | Règle |
| --- | --- |
| `legalStatus` | obligatoire, `professional | individual` |
| `legalName` | obligatoire, 2..200 (raison sociale, ou nom complet pour un particulier) |
| `registrationNumber` | obligatoire pour `professional`. FR : SIRET, 14 chiffres + contrôle de Luhn. MA : ICE, 15 chiffres. Autres pays : 5..30 caractères |
| `legalAddress` | obligatoire, `line1`, `postalCode`, `city`, `countryCode` (ISO 3166-1) |
| `vatNumber` | optionnel ; contrôle du format UE (`FR` + 11 caractères pour la France) |
| `tin` | numéro d'identification fiscale DAC7. Facultatif en mode test (§ A.9) ; une fois les paiements en production, obligatoire pour `individual` (FR : 13 chiffres). Pour `professional` en FR, vaut par défaut le SIREN (9 premiers chiffres du SIRET) quand il est vide. MA et autres : [TIN FORMAT TO CONFIRM WITH ACCOUNTANT] (format du TIN à confirmer avec le comptable) |
| `dateOfBirth` | facultatif en mode test (§ A.9) ; une fois les paiements en production, obligatoire pour `individual`. Date ISO, âge ≥ 18 ; doit être `null` pour `professional` |
| `certified` | obligatoire, doit valoir `true` (« Je certifie que les informations et les documents sont exacts et que je peux représenter… » — "I certify the information and documents are accurate and that I can represent…") |

**Réponse 200 :** forme `LegalInfo` (le serveur renseigne `certifiedAt`, `certifiedBy`).

**Règles :** autorisé quand ce n'est pas verrouillé (même règle que la 235). Sur un partenaire `verified`, un changement de `legalName`, `registrationNumber` ou `legalAddress` est autorisé et ouvre une nouvelle vérification (§ E.7). DAC7 : les données alimentent le rapport DAC7 annuel des revenus des partenaires (tâche de fond, côté Odoo, voir § O / tâches). Stockées chiffrées au repos (TIN, date de naissance).
**Erreurs :** `400 validation_failed` (`details.fields`), `409 verification_locked`.

#### Route 238 — GET `/v1/public/legal/partner-agreement`

Version courante du contrat partenaire et son PDF. Le texte intégral est statique sur le site web (textes légaux, le FR prévaut) ; cette route donne la **version qui est signée** et le PDF qui est haché.

**Accès :** `X-Api-Key` ou n'importe quel JWT. Non bloqué.

**Query :** `lang` ∈ `fr | en` (`fr` par défaut).

**Réponse 200**

```json
{
  "version": "1.0",
  "effectiveAt": "2026-12-01T00:00:00.000Z",
  "lang": "fr",
  "prevailingLang": "fr",
  "sectionCount": 12,
  "readingMinutes": 8,
  "pdfUrl": "https://…/partner-agreement-1.0-fr.pdf",
  "changesSummary": null
}
```

`changesSummary` (string | null) s'affiche dans le parcours de la bannière de mise à jour quand une nouvelle version remplace une version signée.

**Erreurs :** `400 validation_failed`.

#### Route 239 — POST `/v1/admin/verification/agreement/sign`

Signature en un clic, interne, avec piste d'audit.

**Accès :** propriétaire, admin. Non bloqué.

**Requête**

```json
{ "version": "1.0", "lang": "fr", "signerName": "Mehdi L.", "signerTitle": "Owner", "accepted": true }
```

**Réponse 201 :** forme `AgreementSignature`.

**Règles**
- `version` doit être la version courante (`409 agreement_version_outdated`, `details.current`). `accepted` doit valoir `true`.
- `legalInfo.legalName` doit exister (`422 legal_info_required`) ; c'est la partie `onBehalfOf`.
- `signerName` 2..100, `signerTitle` 1..100. Le signataire est l'utilisateur du JWT (identité vérifiée par Clerk) ; le serveur renseigne `signedAt`, l'IP, le user agent.
- Le serveur génère le PDF signé : le PDF du contrat de cette version + langue, plus une page de signature (parties, signataire, fonction, date/heure UTC et Europe/Paris, IP, id utilisateur, SHA-256 du document). Stocké en privé ; une copie est envoyée par email au signataire.
- Signer à nouveau la même version est idempotent (renvoie la signature existante, 200). Signer une version plus récente (bannière de mise à jour) ajoute une nouvelle signature ; les anciennes sont conservées.
- Autorisé dans tout statut de vérification (une mise à jour du contrat peut être signée pendant `verified`).

**Notifie :** `agreement.signed` (email avec le PDF signé au signataire ; copie au propriétaire quand le signataire est un admin).
**Erreurs :** `400 validation_failed`, `409 agreement_version_outdated`, `422 legal_info_required`.

#### Route 240 — GET `/v1/admin/verification/agreement/signed-pdf`

**Accès :** propriétaire, admin. Non bloqué.

**Query :** `version` (par défaut : la dernière signée).

**Réponse 200**

```json
{ "url": "https://…signed…", "expiresAt": "2026-12-07T10:15:00.000Z", "fileName": "gooswing-partner-agreement-1.0-studio-neuf.pdf" }
```

URL signée valable 15 minutes.
**Erreurs :** `404 not_found` (rien de signé pour cette version).

### E.6 Route 241 — POST `/v1/admin/verification/submit`

**Accès :** propriétaire, admin. Non bloqué. Pas de corps.

**Réponse 200 :** forme `Verification` avec `status: "review"`.

**Règles**
- Exige : chaque document `required` en `uploaded` ou `approved` (aucun `rejected`, aucun `missing`) ; `alcohol_licence`, quand présent, non `rejected` ; `legalInfo` certifié ; version courante du contrat signée. Sinon `422 verification_incomplete` avec `details.missing` (mêmes valeurs que `missing[]`).
- Autorisé depuis `needed` ou `rejected`, ou pour soumettre une nouvelle vérification ouverte (`recheck.status → review`). Depuis `review` ou `verified` simple → `409 verification_locked`.
- Renseigne `submittedAt`, verrouille les saisies, place le dossier dans la file du back-office (objectif [REVIEW TIME, "usually within 2 business days"] — délai d'examen, « généralement sous 2 jours ouvrés »).

**Notifie :** `verification.submitted` (email au propriétaire « nous avons reçu vos documents » ; alerte dans la file du personnel).
**Erreurs :** `409 verification_locked`, `422 verification_incomplete`.

**Mises à jour du contrat (bannière) :** quand GooSwing publie une nouvelle version du contrat, le personnel fixe une date `acceptBy`. Les partenaires qui ont signé une version plus ancienne reçoivent `agreement.mustAccept: true` (routes 60, 234) et l'événement `agreement.new_version`. Ils signent à nouveau avec la route 239. Après `acceptBy`, s'ils n'ont pas signé : leurs événements cessent de vendre (`isOnSale: false`, le paiement 145/148 refuse avec `403 agreement_not_accepted`) et la publication (79) répond `403 agreement_not_accepted`, jusqu'à signature.

### E.7 Décision du back-office et re-vérification

**Back-office (interface backend Odoo, pas de route REST) :** le personnel GooSwing voit la file (les plus anciens d'abord), ouvre chaque document via une URL signée, et pour chaque document définit `approved` ou `rejected` + un motif (montré au partenaire comme `rejectionReason`) ; puis décide :
- **Approuver** → `verified`, `verifiedAt`, `reviewedAt` ; la page, les lieux et les événements deviennent publics ; capacités débloquées (`payoutStatus` régit toujours les billets payants). **Notifie :** `verification.approved` (email + push « vous pouvez créer des événements maintenant »).
- **Rejeter** → `rejected`, `reviewedAt`, `message` global optionnel. **Notifie :** `verification.rejected` (email + push avec les motifs).
Chaque action du personnel est journalisée (utilisateur du personnel, heure, avant/après). Les partenaires ne voient jamais les noms du personnel.

**Re-vérification (`recheck`)** — le partenaire reste vérifié et continue de travailler ; seuls les éléments modifiés sont examinés :

| Déclencheur | `recheck.reason` | Ce que le partenaire doit faire |
| --- | --- | --- |
| la route 237 modifie `legalName`, `registrationNumber` ou `legalAddress` | `legal_info_changed` | téléverser un nouveau `registration` |
| la route 67 renomme le partenaire (nom de l'organisateur) | `name_changed` | rien, sauf demande du personnel (le personnel examine le nom) |
| la route 84 modifie l'adresse d'un lieu, ou la route 82 ajoute un lieu | `venue_address_changed` | téléverser `venue_address` pour ce lieu |
| demande du personnel (Kbis expiré, réclamation) | `staff_request` | ce que dit `message` |

`recheck.dueAt` = déclencheur + [RECHECK DELAY, e.g. 30 days] (délai de re-vérification, p. ex. 30 jours). Soumettre avec la route 241. En cas de retard, le personnel peut passer le partenaire à `rejected` (verrouille de nouveau). **Notifie :** `verification.recheck_requested`.

### E.8 Blocage (`403 partner_not_verified`)

L'API fait foi ; les verrous du web (§ D.9) ne font que la refléter. `details` de l'erreur : `{ "verificationStatus": "needed" }`.

| Domaine | Routes | Tant que non vérifié |
| --- | --- | --- |
| Contexte, profil, adhésions, réglages, onboarding, téléversements | 60–65, 115, 230, 232, 233, 253–254, `/v1/me/*` | autorisé |
| Vérification | 234–241 | autorisé |
| Configuration, équipe, invitations | 231, 109, 112, 113, 242–245, 250 | autorisé (les personnes invitées obtiennent l'accès à chaque outil une fois vérifié) |
| Configuration des versements / moyens de paiement | § P | autorisé (configuration uniquement ; pas de versements sans ventes) |
| Aide, support | 255 | autorisé |
| Page organisateur et modifications des lieux | 66–74, 81–85 (lectures et écritures) | lectures autorisées ; écritures autorisées (voir Décisions : la maquette verrouille la modification de `newVenue`) |
| Création / publication d'événement | 78 (création), 79 (statut → `published` ou `scheduled`) | **refusé** |
| Événements, réservations, participants, contrôle d'entrée, porte, invités, avis, musique, analytique, rapports financiers, commission, exports | 75–77, 80, 86–108, 114, 176–185, 215–216 et les routes équivalentes nouvelles des autres sections | les listes renvoient vide ; les écritures sont **refusées** |
| Visibilité publique | 1–6, 28–33, 116–132, 136, 220–223 | le partenaire, ses lieux et ses événements ne sont **pas renvoyés** (les listes les sautent, les détails répondent `404`) |
| Ventes de billets payants | 145, 148, L.1 sur les événements du partenaire | refusé tant que non vérifié (`403 partner_not_verified`) ; une fois les paiements en production, aussi refusé tant que `payoutStatus ≠ active` (`422 payouts_not_set_up`, § P) |

---

## F. Équipe et permissions

« Donnez à chaque personne exactement ce dont elle a besoin dans l'application GooSwing. Les changements s'appliquent immédiatement. » (« Give each person exactly what they need in the GooSwing app. Changes apply right away. ») Écran Équipe (tableau des membres, cartes de permissions avec compteurs, invitations en attente, artistes avec accès, journal d'activité), fenêtre d'invitation, et l'écran `newTeam` du partenaire en attente.

Nouvelles routes de cette section : 242–252. Les routes 110 (recherche d'utilisateur) et 111 (ajout d'un utilisateur existant par id) sont **retirées** pour le nouveau site (confidentialité, phase 3 § T6) ; les conserver pour le site admin actuel jusqu'à sa suppression.

### F.1 Modèle de rôles

| Rôle | Qui | Espace de travail web | Outils de l'application |
| --- | --- | --- | --- |
| `owner` | créateur du partenaire, exactement un | tout, y compris les actions réservées au propriétaire | tous (permissions toujours `["entry","music","social"]`) |
| `admin` | personnel de confiance | tout sauf les actions réservées au propriétaire | les outils de ses `permissions[]` (ce que montre l'application) ; l'API ne restreint pas les admins par permission |
| `member` | personnel de porte, DJ, community manager | **aucun** (`capabilities.webWorkspace = false` ; les routes web répondent `403 forbidden_permission` `details.required: "admin"`) | les outils de `permissions[]`, limités à `eventAccess` |

| Permission | Outils de l'application | Routes API qu'elle ouvre à un `member` |
| --- | --- | --- |
| `entry` | scanner les billets, liste d'invités, statistiques de porte, encaisser à la porte | 182–185 (porte), lectures de participants / liste d'invités utilisées par le mode porte, pour les événements de `eventAccess` |
| `music` | demandes de morceaux, listes de vote, vote en direct | 108, 176–181, et PATCH `musicSettings` sur 79 (phase 4 L.6), pour les événements de `eventAccess` |
| `social` | publier au nom de la page, boîte de réception, commentaires, avis, groupe communautaire | réponses aux avis 104–107 (Communauté, boîte de réception, publications : exclus) |

`eventAccess` : `"all"` ou une liste d'ids d'événements. N'a de sens que pour `member` (le propriétaire et les admins sont toujours `"all"` ; un PATCH qui rend quelqu'un admin le réinitialise). Les listes renvoyées à un membre (événements, participants) sont filtrées sur ces événements ; un appel sur un autre événement → `403 forbidden_permission` `details.required: "eventAccess"`. Les événements créés plus tard ne sont inclus qu'avec `"all"`.

**Actions réservées au propriétaire :** transférer la propriété (250), désactiver la page organisateur ou un lieu (§ I), supprimer le partenaire. Le propriétaire ne peut être ni retiré, ni rétrogradé, ni partir.

**Qui gère l'équipe :** le propriétaire et les admins (aujourd'hui le propriétaire seul dans le document, `admin` en production). Un admin peut inviter, modifier, promouvoir admin et retirer des membres et d'autres admins, jamais le propriétaire, jamais lui-même (utiliser 233 pour partir).

**Matrice d'accès aux routes (pour les lignes Accès de toutes les sections) :**

| Groupe de routes | propriétaire | admin | membre |
| --- | --- | --- | --- |
| 60–63, 232–233, 247–249, 253–255, `/v1/me/*` | ✓ | ✓ | ✓ (253–254 : propriétaire, admin uniquement) |
| 64, 65, 230 (créer un nouveau partenaire) | tout utilisateur connecté | | |
| 66–89, 114, 115, 172–175, 231 (page, lieux, événements, vue d'ensemble, téléversements, configuration) | ✓ | ✓ | — |
| 90–94 et les écrans web de réservations / invités / contrôle d'entrée | ✓ | ✓ | — |
| 182–185 porte | ✓ | ✓ | `entry`, événements de `eventAccess` |
| 108, 176–181 musique | ✓ | ✓ | `music`, événements de `eventAccess` |
| 102–107 avis | ✓ | ✓ | 104–107 avec `social` |
| 95–101 et toutes les routes finance / versements / commission | ✓ | ✓ | — |
| 234–241 vérification, contrat | ✓ | ✓ | — |
| 109, 112, 113, 242–245, 251, 252 équipe, invitations, artistes, activité | ✓ | ✓ | — |
| 250 transfert de propriété | ✓ | — | — |

### Forme — TeamMember (élément de EXT route 109)

```json
{
  "memberId": "uuid",
  "userId": "user_2abc…",
  "displayName": "Sofia M.",
  "initials": "SM",
  "email": "sofia@example.com",
  "phone": null,
  "avatarUrl": null,
  "role": "member",
  "permissions": ["entry", "music"],
  "eventAccess": ["uuid", "uuid"],
  "isYou": false,
  "status": "active",
  "lastActiveAt": "2026-12-06T23:10:00.000Z",
  "joinedAt": "2026-03-01T09:00:00.000Z",
  "invitedBy": { "userId": "user_…", "displayName": "Mehdi L." }
}
```

`lastActiveAt` = dernier appel authentifié rattaché à ce partenaire (web ou application), mis à jour au plus toutes les 5 minutes. `status` vaut `active` (réservé à un futur `suspended`).

### F.2 Membres

#### EXT route 109 — GET `/v1/admin/team`

**Accès :** propriétaire, admin (aujourd'hui `admin` en production / propriétaire dans le document). Non bloqué.

**Réponse 200**

```json
{
  "items": [ "TeamMember" ],
  "counts": { "entry": 4, "music": 2, "social": 2, "admin": 2 },
  "pendingInvitationCount": 2
}
```

Tri : propriétaire d'abord, puis admins, puis membres par `joinedAt`. `counts.admin` = propriétaire + admins (la carte « Admin » ; aujourd'hui codée en dur à « 2 » dans la maquette).

#### EXT route 112 — PATCH `/v1/admin/team/:memberId`

Bascules en ligne Entry / Music / Social, « Edit permissions » (Modifier les permissions), « Make admin » (Passer admin), accès aux événements.

**Accès :** propriétaire, admin. Non bloqué.

**Requête** (n'importe quel sous-ensemble)

```json
{ "role": "member", "permissions": ["entry", "music"], "eventAccess": ["uuid"] }
```

| Champ | Règle |
| --- | --- |
| `role` | `admin | member` (`owner` uniquement via la route 250) |
| `permissions` | sous-ensemble de `entry | music | social`, sans doublon ; peut être vide |
| `eventAccess` | `"all"` ou 1..200 ids d'événements du partenaire actif ; forcé à `"all"` quand `role = admin` |

**Réponse 200 :** `TeamMember`.

**Règles :** cible = propriétaire → `409 owner_protected`. Cible = appelant → `409 cannot_edit_self`. Les changements s'appliquent immédiatement (au prochain appel API de ce membre). Écrit l'activité `member.permissionsChanged` / `member.roleChanged`. Le corps hérité `{ role: "dj" | "entrance_manager" | "finance_manager" }` reste accepté depuis le site admin actuel et est converti selon le § F.6.
**Notifie :** `team.member_updated` (au membre : « You now have the Music permission at Studio Neuf » — « Vous avez maintenant la permission Musique chez Studio Neuf »).
**Erreurs :** `400 validation_failed`, `404 not_found`, `409 owner_protected`, `409 cannot_edit_self`, `422 unknown_event` (`details.eventIds`).

#### EXT route 113 — DELETE `/v1/admin/team/:memberId`

**Accès :** propriétaire, admin. Non bloqué.

**Réponse 204.** « Ils perdent l'accès immédiatement » (« They lose access right away ») : l'adhésion est supprimée, les sessions du membre continuent de fonctionner mais tout appel rattaché au partenaire répond `403 not_a_member`. Propriétaire → `409 owner_protected` ; soi-même → `409 cannot_edit_self` (utiliser 233). Activité `member.removed`.
**Notifie :** `team.member_removed` (à la personne retirée).
**Erreurs :** `404`, `409 owner_protected`, `409 cannot_edit_self`.

### F.3 Invitations

Invitation par **email ou téléphone**. Un seul modèle d'invitation pour la page Équipe principale (multi-permissions + bascule Admin + périmètre d'événements) et le formulaire `newTeam` en attente (choix unique : Admin → `role: admin` ; Door (Porte) → `member` + `["entry"]` ; Music (Musique) → `member` + `["music"]` ; Social → `member` + `["social"]`). Remplace le contournement par invitation Clerk (`publicMetadata.teamInvite`, `/invite-pending`).

### Forme — Invitation

```json
{
  "id": "uuid",
  "channel": "email",
  "email": "lea@example.com",
  "phone": null,
  "role": "member",
  "permissions": ["entry"],
  "eventAccess": "all",
  "status": "pending",
  "sentAt": "2026-12-05T10:00:00.000Z",
  "lastSentAt": "2026-12-05T10:00:00.000Z",
  "sendCount": 1,
  "expiresAt": "2026-12-19T10:00:00.000Z",
  "invitedBy": { "userId": "user_…", "displayName": "Mehdi L." }
}
```

`status` ∈ `pending | accepted | declined | revoked | expired`.

#### Route 242 — POST `/v1/admin/team/invitations`

**Accès :** propriétaire, admin. **Non bloqué** (autorisé avant la vérification).

**Requête**

```json
{ "email": "lea@example.com", "phone": null, "role": "member", "permissions": ["entry"], "eventAccess": "all", "locale": "fr" }
```

| Champ | Règle |
| --- | --- |
| `email` / `phone` | exactement un des deux ; email valide, téléphone E.164 |
| `role` | `admin | member` |
| `permissions` | sous-ensemble de `entry | music | social` ; au moins une pour `member` |
| `eventAccess` | `"all"` ou ids d'événements du partenaire (`member` uniquement) |
| `locale` | langue du message, par défaut la langue de l'invitant |

**Réponse 201 :** `Invitation`.

**Règles**
- Déjà membre (l'email ou le téléphone correspond à l'email / au téléphone Clerk vérifié d'un membre) → `409 already_member`. Une invitation en attente vers la même adresse → `409 invitation_exists` (`details.invitationId` ; l'interface propose Renvoyer).
- Jeton : 32 octets aléatoires, stocké haché. Expire après 14 jours.
- Envoi : email (mail Odoo, modèle FR/EN : nom du partenaire, invitant, permissions, lien `[WEB BASE URL]/invite/{token}`) ou SMS (même lien). Si l'adresse appartient à un utilisateur GooSwing existant, il reçoit aussi un push + une invitation dans l'application (l'application la liste avec 247 et l'accepte avec 248).
- La réponse ne dit jamais si l'adresse possède un compte GooSwing.
- 50 invitations en attente maximum par partenaire (`429 rate_limited`).
- Activité `invitation.sent`.

**Notifie :** `team.invitation_sent` (à l'invité).
**Erreurs :** `400 validation_failed`, `409 already_member`, `409 invitation_exists`, `422 unknown_event`, `429 rate_limited`.

#### Route 243 — GET `/v1/admin/team/invitations`

**Accès :** propriétaire, admin. Non bloqué.
**Query :** `status` (`pending` par défaut ; `all` pour tous les statuts).
**Réponse 200 :** `{ "items": [ "Invitation" ] }`, les plus récentes d'abord.

#### Route 244 — POST `/v1/admin/team/invitations/:id/resend`

**Accès :** propriétaire, admin. Non bloqué. Pas de corps.
**Réponse 200 :** `Invitation` (`sendCount + 1`, `lastSentAt`, `expiresAt` remis à maintenant + 14 jours, même jeton).
**Règles :** uniquement `pending` ou `expired` (expired repasse à `pending`). 3 envois maximum par 24 h et 6 au total → `429 rate_limited`.
**Notifie :** `team.invitation_sent`.
**Erreurs :** `404`, `409 invitation_not_pending` (acceptée / refusée / révoquée), `429 rate_limited`.

#### Route 245 — DELETE `/v1/admin/team/invitations/:id`

Annuler une invitation en attente. **Accès :** propriétaire, admin. Non bloqué.
**Réponse 204.** Statut → `revoked` ; le jeton cesse de fonctionner (`410 invitation_revoked` sur 246/248). Activité `invitation.revoked`. Aucun message à l'invité.
**Erreurs :** `404`, `409 invitation_not_pending`.

#### Route 246 — GET `/v1/team-invitations/:token`

Page d'arrivée de l'invitation `/invite/[token]` (affichée avant l'inscription / la connexion).

**Accès :** `X-Api-Key` (anonyme) ou n'importe quel JWT. Non bloqué.

**Réponse 200**

```json
{
  "partner": { "id": "uuid", "name": "Studio Neuf", "logoUrl": null, "partnerType": "venue" },
  "invitedBy": { "displayName": "Mehdi L." },
  "role": "member",
  "permissions": ["entry"],
  "channel": "email",
  "maskedRecipient": "l**@example.com",
  "status": "pending",
  "expiresAt": "2026-12-19T10:00:00.000Z"
}
```

**Erreurs :** `404 not_found` (jeton inconnu), `410 invitation_expired`, `410 invitation_revoked`, `409 invitation_not_pending` (déjà acceptée ou refusée).

#### Route 247 — GET `/v1/me/team-invitations`

Invitations en attente adressées à l'utilisateur connecté (rapprochées de ses emails et téléphone Clerk vérifiés). Utilisée par l'application (« apparaît dans leur application » — "appears in their app") et par le web avant l'onboarding (route 60 `pendingInvitationCount`).

**Accès :** tout utilisateur connecté. Non bloqué.
**Réponse 200 :** `{ "items": [ { "id": "uuid", "token": "…", "partner": { … }, "invitedBy": { … }, "role": "member", "permissions": ["entry"], "expiresAt": "…" } ] }`

#### Route 248 — POST `/v1/me/team-invitations/:token/accept`

**Accès :** tout utilisateur connecté. Non bloqué. Pas de corps.

**Réponse 201 :** la nouvelle `Membership` (§ D.1).

**Règles**
- L'invitation doit être `pending` et non expirée (`410 invitation_expired` / `410 invitation_revoked`).
- **Correspondance du destinataire :** l'un des emails Clerk vérifiés de l'appelant est égal à l'email de l'invitation (insensible à la casse), ou le téléphone vérifié de l'appelant est égal au téléphone de l'invitation. Sinon `403 invitation_recipient_mismatch` (voir Décisions).
- Crée l'adhésion avec le `role`, les `permissions`, l'`eventAccess` de l'invitation. Déjà membre → `200` avec l'adhésion existante (idempotent), invitation marquée `accepted`.
- S'assure que le profil de l'utilisateur existe (comme la route 61). Le nouveau partenaire devient le dernier partenaire actif de l'utilisateur.
- Activité `invitation.accepted`.

**Notifie :** `team.invitation_accepted` (invitant + propriétaire + admins, selon leurs préférences « Team activity » — Activité de l'équipe).
**Erreurs :** `403 invitation_recipient_mismatch`, `404`, `409 invitation_not_pending`, `410 invitation_expired`, `410 invitation_revoked`.

#### Route 249 — POST `/v1/me/team-invitations/:token/decline`

**Accès :** tout utilisateur connecté (même correspondance du destinataire que 248). Non bloqué. **Réponse 204.** Statut → `declined`. Activité `invitation.declined`.
**Erreurs :** identiques à 248.

### F.4 Transfert de propriété

#### Route 250 — POST `/v1/admin/team/transfer-ownership`

Accessible depuis les Réglages (nécessaire avant que le propriétaire puisse supprimer son compte).

**Accès :** propriétaire uniquement. Non bloqué.

**Requête**

```json
{ "memberId": "uuid", "confirmName": "Studio Neuf" }
```

**Réponse 200**

```json
{ "newOwner": "TeamMember", "previousOwner": "TeamMember" }
```

**Règles**
- La cible doit être un membre existant du partenaire (tout rôle). `confirmName` doit être égal au nom du partenaire (insensible à la casse).
- Facteur de connexion récent exigé : l'âge de vérification du facteur de la session Clerk (`fva`) ≤ 10 minutes, sinon `403 step_up_required` (le web demande à Clerk de revérifier, puis réessaie).
- Cible → `role: owner`, toutes les permissions, `eventAccess: "all"`. Ancien propriétaire → `role: admin` (conserve ses permissions).
- Le contrat signé et la vérification restent valables (ils engagent l'entité légale, pas la personne).
- Activité `ownership.transferred`.

**Notifie :** `team.ownership_transferred` (les deux personnes + les admins).
**Erreurs :** `400 validation_failed` (`confirmName`), `403 step_up_required`, `404 not_found`, `409 conflict` (la cible est déjà le propriétaire).

### F.5 Artistes avec accès, journal d'activité

#### Route 251 — GET `/v1/admin/team/artists`

« Artists with access » (Artistes avec accès) : artistes de line-up qui gèrent la musique de certains événements (« défini depuis le line-up de chaque événement » — "set from each event's line-up"). En lecture seule ici ; l'accès se définit sur le line-up de l'événement (le line-up est exclu de ce document).

**Accès :** propriétaire, admin. Non bloqué.

**Réponse 200**

```json
{
  "items": [
    {
      "artistId": "uuid",
      "name": "Lina K.",
      "initials": "LK",
      "avatarUrl": null,
      "userId": "user_… | null",
      "musicAccess": true,
      "events": [ { "id": "uuid", "title": "Deep House Session", "startsAt": "2026-12-12T22:00:00.000Z" } ]
    }
  ]
}
```

**Règles :** un artiste apparaît quand il figure au line-up (175) d'un événement à venir du partenaire dont la gestion de la musique est activée. L'utilisateur lié (artiste revendiqué par un utilisateur GooSwing) obtient la permission `music` sur ces événements uniquement, sans adhésion (non listé dans 109, non compté dans `counts`). Tant que la revendication artiste ↔ utilisateur n'existe pas (question ouverte de la phase 4, suivi A8), `userId` vaut `null` et `musicAccess` vaut `false`.

#### Route 252 — GET `/v1/admin/activity`

Journal d'activité du partenaire (page Équipe ; « Export » utilise le § A.5).

**Accès :** propriétaire, admin. Non bloqué.

**Query :** `from`, `to` (ISO), `category` (`door | team | reviews | music | events | finance | verification | settings`), `actorUserId`, `eventId`, `limit` (20 par défaut, 100 max), `cursor`.

**Réponse 200**

```json
{
  "items": [
    {
      "id": "uuid",
      "occurredAt": "2026-12-06T03:12:00.000Z",
      "category": "door",
      "action": "door.checkins",
      "actor": { "userId": "user_…", "displayName": "Karim B.", "initials": "KB" },
      "count": 146,
      "target": { "type": "event", "id": "uuid", "label": "Deep House Session" },
      "subject": null,
      "details": {}
    },
    {
      "id": "uuid",
      "occurredAt": "2026-12-05T18:40:00.000Z",
      "category": "team",
      "action": "member.permissionsChanged",
      "actor": { "userId": "user_…", "displayName": "Mehdi L.", "initials": "ML" },
      "count": 1,
      "target": null,
      "subject": { "type": "member", "id": "uuid", "label": "Sofia M." },
      "details": { "added": ["music"], "removed": [] }
    }
  ],
  "nextCursor": "string | null",
  "hasMore": true
}
```

Le web construit la phrase (« Karim B. checked in 146 guests · Deep House Session ») à partir de `action`, `count`, `target`, `subject`.

**Écritures (côté serveur, en ajout seul) :**

| `action` | catégorie | Écrit par | Agrégation |
| --- | --- | --- | --- |
| `door.checkins` | door | 182 contrôle d'entrée | **une ligne par membre du personnel, par événement et par nuit**, `count` incrémenté |
| `door.payment` | door | 184 paiement à la porte | par membre du personnel, par événement et par nuit |
| `invitation.sent`, `invitation.revoked`, `invitation.accepted`, `invitation.declined` | team | 242, 245, 248, 249 | aucune |
| `member.permissionsChanged`, `member.roleChanged`, `member.removed`, `member.left`, `ownership.transferred` | team | 112, 113, 233, 250 | aucune |
| `review.replied` | reviews | 104, 107 | par acteur et par jour, `count` |
| `voteList.published`, `voteList.closed` | music | 176–179 | aucune |
| `event.created`, `event.published`, `event.cancelled`, `event.salesPaused` | events | 78, 79 et les routes d'action sur l'événement | aucune |
| `payout.requested`, `payoutAccount.changed`, `refund.issued` | finance | routes de versement / remboursement | aucune |
| `verification.submitted`, `agreement.signed` | verification | 241, 239 | aucune |
| `page.updated` | settings | 67, 84 | par acteur et par jour |

Conservation [ACTIVITY RETENTION, e.g. 24 months] (durée de conservation de l'activité, p. ex. 24 mois). Les lignes d'un utilisateur supprimé gardent `displayName: "Deleted user"`, `userId: null`.

**Export :** type `activity` (§ A.5). Filtres = la query ci-dessus. Colonnes : date/heure (fuseau du partenaire), catégorie, acteur, action (lisible, EN/FR), count, cible, sujet.

**Erreurs :** `400 validation_failed`.

### F.6 Migration des rôles existants

| Aujourd'hui (`organizer_members.role` / propriétaire) | Nouveau rôle | Nouvelles permissions | Notes |
| --- | --- | --- | --- |
| `organizers.owner_user_id` | `owner` | entry, music, social | une ligne d'adhésion est créée pour le propriétaire si elle manque |
| `admin` (ligne de membre) | `admin` | entry, music, social | |
| `dj` | `member` | music | `eventAccess: "all"` |
| `entrance_manager` | `member` | entry | `eventAccess: "all"` |
| `finance_manager` | `admin` (recommandé, voir Décisions) | aucune | la finance relève du propriétaire / de l'admin dans la maquette ; les propriétaires sont prévenus dans l'email de migration |
| pas de ligne, pas de propriété (ancien repli `dj`) | pas d'adhésion | — | la route 60 renvoie `membership: null` ; le rôle de repli disparaît |

- **Champs hérités tant que le site admin actuel tourne :** le `role` de la route 60 et le `role` des éléments de la route 109 gardent les anciennes valeurs, recalculées : propriétaire/admin → `admin` ; membre avec `entry` seul → `entrance_manager` ; membre avec `music` (avec ou sans autres) → `dj` ; membre avec `social` seul → `dj`. Les nouveaux champs sont `membership.role`, `permissions`, `eventAccess`. Supprimer les champs hérités quand l'ancien site aura disparu.
- **Invitations Clerk en attente** (`publicMetadata.teamInvite`) : importées une fois comme lignes `Invitation` (email issu de l'invitation Clerk, rôle converti avec ce tableau) ; de notre côté, les invitations Clerk sont ensuite révoquées.
- La matrice de la phase 3 § S est remplacée par la matrice du § F.1.

---

## G. Événements

Écrans : `events` (liste + calendrier), `event` (vue d'ensemble d'un événement), `edit` / `editEvent` (formulaire de création / modification), et les actions sur l'événement accessibles depuis eux (View as guest (Voir en tant qu'invité), Duplicate (Dupliquer), Share (Partager), Pause sales (Suspendre les ventes), Cancel (Annuler), événements récurrents). Les partenaires lieu et organisateur les utilisent tous les deux. Les comptes en attente (non vérifiés) voient `newEvents` / `newCreateBlocked` à la place (§ A.4).

Exclus ici (simplement listés) : la section 5 du formulaire Line-up et la carte line-up de la vue événement (les routes 141, 172–175 restent telles quelles) ; Communauté (« Post to your group », le groupe derrière « Members only ») ; boîte de réception (« Message venue »).

**Accès, pour tout le § G sauf mention contraire d'une route :** propriétaire, admin. Un membre ne lit que les événements de son `eventAccess`, avec tous les champs d'argent à `null`. Un membre avec `music` peut envoyer `musicSettings` (et rien d'autre) sur la route 79. Cela remplace la règle de la phase 4 § L.6 « dj peut faire un PATCH de musicSettings ».

### G.1 Modèle de statut d'événement

Deux champs. `status` est stocké et pilote le cycle de vie. `displayStatus` est calculé par le serveur pour la pastille de statut, afin que le web, l'application et le tableau de bord affichent le même mot.

**`status`** (stocké) ∈ `draft | scheduled | published | live | completed | cancelled`. `scheduled` est nouveau.

| De | Vers | Comment |
|---|---|---|
| `draft` | `scheduled` | 78/79 avec `publishAt` (§ G.8) |
| `draft`, `scheduled` | `published` | 78/79 avec `publish: true`, ou la tâche de publication quand `publishAt` est atteint (§ G.20) |
| `scheduled` | `draft` | 79 avec `publish: false, publishAt: null` |
| `published` | `draft` | 79 avec `publish: false`, uniquement si l'événement n'a aucune réservation active (toute réservation autre que `cancelled`/`expired`). Sinon `409 has_bookings` |
| `published` | `live` → `completed` | tâche de statut existante (phase 4 § M) |
| tout sauf `completed` | `cancelled` | route 270 (ou 79 `status: "cancelled"`, qui exécute la même logique, § G.15) |
| `cancelled`, `completed` | n'importe quoi | refusé : `409 event_cancelled` / `409 event_completed` |

**`displayStatus`** (calculé, en lecture seule). La première règle qui correspond l'emporte :

| # | Valeur | Règle | Pastille de la maquette |
|---|---|---|---|
| 1 | `cancelled` | `status = cancelled` | Cancelled |
| 2 | `ended` | `status = completed` ou `endsAt <= now` | Ended |
| 3 | `live` | `status = live` | Live |
| 4 | `draft` | `status = draft` | Draft |
| 5 | `scheduled` | `status = scheduled` | Scheduled |
| 6 | `venue_to_choose` | événement d'organisateur sans lieu : demande d'accueil `declined`, `withdrawn` ou `expired` et aucun lieu hors plateforme défini | Venue to choose |
| 7 | `pending_venue` | `venueApprovalStatus = pending` | Pending venue |
| 8 | `paused` | `salesPaused = true` | Paused |
| 9 | `sold_out` | chaque tarif a `seatsAvailable = 0` | Sold out |
| 10 | `not_on_sale` | aucun tarif n'est en vente maintenant (pas encore de tarifs, avant toutes les fenêtres de vente, ou ventes bloquées parce que le lieu ou le partenaire a été désactivé) | Not on sale / Tickets not set |
| 11 | `on_sale` | sinon | On sale |

**`venueApprovalStatus`** ∈ `not_needed | pending | approved | declined | withdrawn | expired`. Vaut `not_needed` quand l'hôte possède le lieu ou que le lieu est hors plateforme (Phase 4 § R.3). Sinon il reflète la demande d'accueil de l'événement (§ H).

**Règle de visibilité publique.** Un événement apparaît dans les lectures publiques (routes 1–7, 116–125, 128–130 et les routes publiques du § C) uniquement si toutes ces conditions sont réunies :
- `status` ∈ `published | live | completed`, plus `cancelled` par id direct (inchangé, phase 4 § C.2) ;
- `venueApprovalStatus` ∈ `not_needed | approved` ;
- le partenaire hôte et le lieu sont actifs (§ I.4, § I.9).

En plus, `visibility = public` est nécessaire pour apparaître dans les listes (Explorer, Carte, pages organisateur et lieu). Pour `visibility = members`, voir § G.8.

### G.2 Forme — AdminEventListItem (élément de EXT route 75)

Les champs existants de la route 75 restent. Ajoutés :

```json
{
  "id": "uuid",
  "title": "Deep House Session",
  "status": "published",
  "displayStatus": "on_sale",
  "startsAt": "2026-12-12T22:00:00.000Z",
  "endsAt": "2026-12-13T05:00:00.000Z",
  "publishAt": null,
  "updatedAt": "2026-12-05T10:12:44.000Z",
  "salesPaused": false,
  "isSoldOut": false,
  "ticketsSold": 412,
  "capacity": 450,
  "guestList": { "sold": 54, "capacity": 60 },
  "revenueCents": 842000,
  "currency": "EUR",
  "pendingApprovalCount": 0,
  "venueApprovalStatus": "not_needed",
  "venue": { "id": "uuid", "name": "Studio Neuf", "city": "Paris", "registered": true, "googlePlaceId": null },
  "hostPartnerType": "venue",
  "isGuestEvent": false,
  "canEdit": true,
  "organizerId": "uuid",
  "organizerName": "Studio Neuf",
  "series": { "seriesId": "uuid", "freq": "weekly", "nextOccurrenceStartsAt": "2026-12-19T22:00:00.000Z" },
  "visibility": "public",
  "slug": "deep-house-session",
  "lineupPreview": [ { "artistId": "uuid", "name": "Lina K.", "avatarUrl": null, "isHeadliner": true } ]
}
```

| Champ | Type | Notes |
|---|---|---|
| `displayStatus`, `venueApprovalStatus` | enum | § G.1 |
| `publishAt` | ISO \| null | renseigné quand `status = scheduled` |
| `updatedAt` | ISO | dernière écriture sur l'événement ou ses tarifs. Utilisé par le tri « Recently edited » (Modifiés récemment) |
| `salesPaused` | bool | § G.13 |
| `isSoldOut` | bool | chaque tarif est épuisé |
| `ticketsSold` | int | Σ `soldCount` sur les tarifs de tout type sauf `guest`. Unités vendues : une table ou un pack de groupe compte 1 |
| `capacity` | int | Σ `capacity` sur les tarifs sauf `guest`. Un tarif `waves` compte la somme de ses vagues. `0` quand il n'y a aucun tarif (« Tickets not set ») |
| `guestList` | object \| null | `{sold, capacity}` sur les tarifs `guest`. `null` quand il n'y a aucun tarif `guest` |
| `revenueCents` | int \| null | ventes de billets en ligne, moins les remboursements, plus les paiements à la porte (route 184), brut avant commission. `null` pour les membres (§ A.3) et sur les événements invités |
| `pendingApprovalCount` | int | réservations en `pending` (approbation manuelle, § G.18). Alimente la pastille « Pending approval (n) » et § O attention |
| `venue.registered`, `venue.googlePlaceId` | bool, string \| null | Phase 4 § R.3. Les lieux hors plateforme affichent « Le Patio · Google place » |
| `hostPartnerType` | `venue \| organizer` | Phase 4 § R.3 |
| `isGuestEvent` | bool | vrai quand l'appelant est le partenaire lieu et qu'un autre partenaire accueille l'événement (§ G.3) |
| `canEdit` | bool | faux sur les événements invités, et pour les membres sans accès en écriture |
| `series` | object \| null | § G.16. `null` pour les événements ponctuels. Le badge « ↻ Weekly » |
| `visibility` | `public \| members` | § G.8 |
| `slug` | string | = `externalId` existant. Lien public `/e/<slug>` (§ G.19) |
| `lineupPreview` | array | forme de la phase 4 § C.2 (lecture seule ici). Permet à la liste de chercher par artiste |

Aussi sur chaque élément, pour les écrans tableau de bord, réservations et musique (§ J–§ O) : `musicMode` (issu de `musicSettings`), `payAtVenueEnabled` (booléen) et `waitlistCount` (entier).

### G.3 EXT route 75 — GET `/v1/admin/events`

**Accès :** propriétaire, admin. Les membres ne reçoivent que les événements de leur `eventAccess`. **Bloqué :** non (un partenaire en attente n'a pas d'événements).

Nouveaux paramètres de query optionnels. Sans eux, la réponse est le tableau complet, comme aujourd'hui.

| Param | Notes |
|---|---|
| `tab` | `upcoming` (`endsAt > now` et statut ∈ `scheduled, published, live, cancelled`), `drafts` (`status = draft`), `past` (`endsAt <= now`, statut ≠ `draft`), `all` |
| `from`, `to` | fenêtre de chevauchement (phase 4 § A.3). Utilisé par le sélecteur de période et le mois du calendrier |
| `q` | correspondance insensible aux accents sur le titre, le nom du lieu et les noms des artistes du line-up |
| `sort` | `date_asc` (par défaut pour upcoming), `date_desc` (par défaut pour past), `best_selling` (`ticketsSold` décroissant), `recently_edited` (`updatedAt` décroissant) |

**Réponse 200 :**

```json
{ "items": [ AdminEventListItem ], "counts": { "upcoming": 5, "drafts": 1, "past": 38, "all": 44 } }
```

`counts` ignore `tab`, `q` et `from/to` : ce sont les compteurs des onglets.

**Événements invités.** Pour un partenaire lieu, la liste inclut aussi les événements accueillis par d'autres partenaires dans ses lieux une fois la demande d'accueil `approved` (§ H). Ces éléments ont `isGuestEvent: true`, `canEdit: false`, `organizerName` = l'hôte, et `revenueCents: null`. La maquette affiche « Hosted by Nuit Blanche Collective » (Accueilli par Nuit Blanche Collective) et « Organizer event » (Événement d'organisateur) à la place du chiffre d'affaires.

### G.4 EXT route 76 — GET `/v1/admin/events/:id`

**Accès :** propriétaire, admin ; membres pour les événements de leur `eventAccess` (champs d'argent à `null`). Le partenaire lieu d'un événement invité approuvé peut le lire avec `canEdit: false`. **Bloqué :** non.

`event` gagne tous les champs du § G.2 plus les champs ci-dessous. Chacun est aussi modifiable en écriture sur 78/79 (§ G.8) sauf mention « lecture seule ».

| Champ | Type | Notes |
|---|---|---|
| `shortDescription` | string \| null | ≤ 140 caractères |
| `dressCode` | string \| null | ≤ 80 caractères |
| `visibility` | `public \| members` | |
| `notifyFollowers` | bool | |
| `followersNotifiedAt` | ISO \| null | lecture seule. Renseigné une fois le push aux abonnés parti |
| `refundPolicy` | RefundPolicy \| null | § G.5b. `null` = hériter |
| `effectiveRefundPolicy` | RefundPolicy | lecture seule. La politique affichée au paiement après héritage (§ G.5b) |
| `waitlistEnabled` | bool | déjà lu sur 75. Désormais modifiable |
| `sharingEnabled` | bool | existe |
| `maxTicketsPerOrder` | int | existe (phase 4 § L.1) |
| `staff` | `[{memberId, displayName, avatarUrl, role: "entry" \| "music", fromPartner: "uuid"}]` | § G.17. `fromPartner` est le partenaire lieu quand la personne vient de l'équipe du lieu d'accueil |
| `doorNotes` | string \| null | ≤ 1000 caractères. Affiché dans l'application de porte (§ G.9) |
| `musicSettings` | object | phase 4 § J.1 plus `votingOpens`, `votingOpensAt`, `managedBy` (§ G.8) |
| `recurrence` | Recurrence \| null | § G.16 |
| `eventDays` | `["2026-12-12", "2026-12-13"]` | lecture seule. Dates locales où se déroule l'événement (§ G.5). Utilisé par les pass jour et multi-jours |
| `ticketTypes` | `[AdminTicketTier]` | § G.5, remplace l'élément de tarif de la phase 3 |
| `hostingRequest` | object \| null | lecture seule : `{id, status, venueId, answeredAt, useVenueDoorTeam, showOnVenuePage}` (§ H). Donne « approved 2 Nov » sur la carte du lieu |
| `venue` | object | ajoute `registered`, `capacity`, `venueType`, `addressLine1`, `postalCode`, `location {lat, lng}`, `googlePlaceId` |
| `organizer` | object | ajoute `partnerType`, `city`, `otherCities[]`, `email` (« Public contact » — contact public) |
| `publicUrl` | string | lecture seule. `https://<site>/e/<slug>` |

### G.5 Forme — AdminTicketTier

Une seule forme pour le tarif dans 76 (lecture) et dans `ticketTiers[]` de 78/79 (écriture). Les champs existants de la phase 3 / phase 4 § L.1 gardent leur sens. Correspondance avec le constructeur de billets de la maquette :

- **GooSwing price** → `priceCents` : le prix facturé dans l'application. Pour `waves`, c'est le prix de la vague 1.
- **Door price** → `doorPriceCents` : ce que coûte la même entrée à la porte.
- `salePriceCents` (phase 4) n'est pas dans le nouveau formulaire. Le formulaire envoie `null`, et une valeur déjà stockée n'est conservée que si le client la renvoie. Le prix barré sur la vue événement utilise `doorPriceCents` (voir § B).

```json
{
  "id": "uuid",
  "kind": "drink",
  "name": "Entry + 2 drinks",
  "description": "Valid on the terrace only",
  "priceCents": 2500,
  "salePriceCents": null,
  "doorPriceCents": 3000,
  "currency": "EUR",
  "capacity": 60,
  "soldCount": 31,
  "seatsAvailable": 29,
  "isFree": false,
  "freeForLadies": false,
  "benefits": [],
  "sortOrder": 2,
  "salesStartAt": null,
  "salesEndAt": null,
  "salesEndAfterQty": null,
  "opensNextOnEnd": false,
  "opensAfterTierId": null,
  "validUntil": null,
  "drinks": { "type": "glass", "count": 2, "kinds": ["softs", "beers"], "description": null },
  "admitsCount": 1,
  "qrMode": "per_guest",
  "waves": [],
  "validDays": [],
  "zones": [],
  "studentPrice": { "mode": "fixed", "value": 1800 },
  "fastTrack": false,
  "groupPack": null,
  "duo": { "mode": "pct", "value": 10 },
  "revenueCents": 77500,
  "isOnSale": true,
  "seriesTierKey": "t-2"
}
```

| Champ | Type | Règles |
|---|---|---|
| `kind` | enum | `guest \| timed \| ga \| drink \| table \| early \| waves \| day \| multi \| vippass \| custom`. Obligatoire à l'écriture. Les tarifs stockés avant ce changement sont relus comme `ga` (ou `guest` quand gratuits) |
| `name` | string | obligatoire, ≤ 60 |
| `description` | string \| null | la « Note » (≤ 300). Pour `custom`, c'est « What's included » (Ce qui est inclus) (obligatoire). Pour `table`, c'est le « Table package » (Formule table) (obligatoire) |
| `priceCents` | int | `guest` : forcé à 0 et `isFree = true`. Tous les autres types : > 0 (« Enter the GooSwing price ») |
| `doorPriceCents` | int \| null | obligatoire pour `guest`, `timed`, `ga`, `drink`, `table` (« Enter the door price ») ; optionnel pour les autres. Quand il est défini et que `priceCents > 0` : `priceCents < doorPriceCents` (« The GooSwing price must be lower than the door price ») |
| `capacity` | int | > 0 (« Enter a quantity »). Pour `waves`, calculé comme Σ des capacités des vagues et ignoré à l'écriture |
| `soldCount` | int | lecture seule. Unités vendues (confirmées, contrôlées à l'entrée, ou réservées en paiement sur place) |
| `seatsAvailable` | int | lecture seule. `capacity − soldCount − blocages actifs` (phase 4 § C.3) |
| `isFree` | bool | lecture seule désormais. Dérivé (`priceCents = 0`) |
| `sortOrder` | int | ordre du tableau à l'écriture |
| `salesStartAt`, `salesEndAt` | ISO \| null | existants. `early` utilise `salesEndAt` (« Early bird ends ») |
| `salesEndAfterQty` | int \| null | `early` uniquement : les ventes s'arrêtent après N vendus. Avec `salesEndAt` aussi, le premier atteint l'emporte. `early` exige au moins l'un des deux |
| `opensNextOnEnd` | bool | `early` uniquement, `true` par défaut : le tarif suivant dans `sortOrder` reste hors vente jusqu'à la fin de ce tarif (date, quantité ou épuisé). Le serveur le stocke comme `opensAfterTierId` sur ce tarif suivant |
| `opensAfterTierId` | uuid \| null | lecture seule. Un tarif qui a cette valeur n'est en vente qu'une fois le tarif référencé terminé |
| `validUntil` | `"HH:MM"` \| null | heure locale dans le fuseau du lieu, la nuit de l'événement (une valeur antérieure à l'heure locale de `startsAt` signifie après minuit). `timed` : obligatoire, la porte refuse le billet après cette heure. `guest` : optionnel, passé ce moment l'invité paie `doorPriceCents` à la porte |
| `drinks` | object \| null | `drink` uniquement, obligatoire. `type` ∈ `glass \| bucket \| bottle`. `glass` : `count` 1..10 et `kinds[]` ⊂ `softs, beers, cocktails, wine` (≥ 1). `bucket` / `bottle` : `description` obligatoire ≤ 120 (« 1 bucket of 5 beers ») |
| `admitsCount` | int | invités admis par une unité. 1 par défaut. `table` : 2..20 (obligatoire). `drink` avec `bucket`/`bottle` : 2..15. Autres types : 1 (`duo` gère les couples) |
| `qrMode` | `group \| per_guest` | uniquement quand `admitsCount > 1`. `group` : un seul billet dont le QR se scanne `admitsCount` fois. `per_guest` : l'unité émet `admitsCount` billets, un QR chacun. `per_guest` par défaut |
| `waves` | `[{id, name, priceCents, capacity, soldCount, status}]` | `waves` uniquement, ≥ 2 lignes. Chaque `priceCents` doit être supérieur au précédent (« Each wave must cost more than the one before »). `status` (lecture seule) ∈ `sold_out \| on_sale \| upcoming`. La vague suivante passe en vente quand la précédente est épuisée. Une vague avec des ventes ne peut pas être supprimée ni voir sa capacité fixée en dessous de `soldCount` |
| `validDays` | `["YYYY-MM-DD"]` | `day` : exactement 1. `multi` : ≥ 2 (« Pick at least 2 days for a multi-day pass »). Chacun doit figurer dans les `eventDays` de l'événement |
| `zones` | array | `vippass` uniquement. ⊂ `vip_area, backstage, fast_lane, front_stage, private_bar`. Les « Other perks » (autres avantages) vont dans `benefits[]` |
| `studentPrice` | `{mode: "fixed" \| "pct", value}` \| null | pas sur `guest`. `fixed` : `value` en centimes, < `priceCents`. `pct` : 1..90 |
| `fastTrack` | bool | types payants uniquement |
| `groupPack` | `{size, mode, value}` \| null | types `ga`, `timed`, `custom`, et `drink` avec `glass`. `size` 2..12. Le prix du pack (valeur fixe, ou `size × priceCents × (1 − pct)`) doit être inférieur à `size × priceCents` |
| `duo` | `{mode, value}` \| null | types `timed`, `ga`, `custom`, `drink` (pas bucket/bottle), et `guest` (duo gratuit : `mode: "fixed", value: 0`). Le prix doit être inférieur à `2 × priceCents`. Un QR admet 2 invités arrivant ensemble |
| `benefits` | string[] | existant. Texte libre, aussi utilisé pour les « other perks » de `vippass` |
| `revenueCents` | int \| null | lecture seule. Ventes en ligne moins remboursements, plus paiements à la porte, pour ce tarif. `null` pour les membres et sur les événements invités |
| `isOnSale` | bool | lecture seule. Comme la phase 4 § C.3, et aussi faux quand `salesPaused`, quand il attend `opensAfterTierId`, ou quand `venueApprovalStatus = pending` |
| `seriesTierKey` | string | lecture seule. Même valeur sur les tarifs correspondants de chaque occurrence d'une série (§ G.16) |

**Verrous de modification** (le mode édition affiche « 38 / 150 sold ») :
- `soldCount > 0` : `kind` ne peut pas changer (`422 tier_kind_locked`).
- `soldCount > 0` : le tarif ne peut pas être supprimé (`422 tier_in_use`, en cours de vente).
- `capacity` (et la capacité de chaque vague) ne peut pas descendre sous `soldCount` (`422 capacity_below_sold`).
- Les changements de prix ne s'appliquent qu'aux nouvelles ventes. Les billets vendus conservent leur instantané de prix.

**Les erreurs de validation de tarif** utilisent un seul code, `422 invalid_tier`, avec `details: { tierIndex, waveIndex?, field, reason }`. `reason` vaut l'un de `required`, `must_be_positive`, `price_not_below_door`, `waves_not_increasing`, `student_price_too_high`, `group_price_too_high`, `duo_price_too_high`, `days_count`, `day_not_in_event`, `not_allowed_for_kind`. Le client renvoie l'utilisateur vers le billet (« Fix 1 ticket price · Go to the ticket »).

**`eventDays`** (lecture seule sur 76) : chaque date locale, dans le fuseau du lieu, de `startsAt` à `endsAt`. La date de fin n'est pas comptée quand l'heure locale de `endsAt` est avant 08:00 (une soirée de nuit compte pour un jour). Un événement d'une nuit a donc un seul jour, et les pass jour / multi-jours exigent un événement qui s'étend sur plusieurs jours.

### G.5b Forme — RefundPolicy

Utilisée par l'événement (78/79), le lieu (§ I.3) et la valeur par défaut de l'organisateur (§ I.9). Le moteur de remboursement du § P l'évalue.

```json
{ "kind": "until_48h", "details": "Full refund up to 48 h before doors. After that, tickets can be transferred." }
```

- `kind` ∈ `goswing_standard | none | until_48h | custom`. `goswing_standard` est l'option `[YOUR REFUND POLICY]` (votre politique de remboursement) de la maquette ; sa formulation est un espace réservé (§ R).
- `details` : string ≤ 1000, nullable. Obligatoire quand `kind = custom`. Affiché au paiement et sur le billet.
- `windowHours` : entier ≥ 0, nullable. Combien d'heures avant l'ouverture des portes un invité peut encore obtenir un remboursement. Dérivé pour les types fixes (`until_48h` → 48, `none` → 0, `goswing_standard` → la valeur de la plateforme, [STANDARD REFUND WINDOW] (fenêtre de remboursement standard)) et défini par le partenaire pour `custom` (`null` = pas de fenêtre automatique). Le § J (« Refundable until ») et le § P.9 (`policyCheck`) utilisent le `windowHours` de la politique effective.
- **Héritage** pour `effectiveRefundPolicy` :
  1. le `refundPolicy` propre à l'événement ;
  2. sinon celui du lieu, quand l'hôte possède le lieu ;
  3. sinon le `defaultRefundPolicy` de l'organisateur ;
  4. sinon `{kind: "goswing_standard"}`.

### G.6 EXT route 77 — GET `/v1/admin/events/:id/overview`

KPI de la vue événement et carte Billets. **Accès :** comme 76. Les champs d'argent sont `null` pour les membres et sur les événements invités.

Champs ajoutés :

```json
{
  "capacity": 180,
  "ticketsSold": 121,
  "guestList": { "sold": 18, "capacity": 30 },
  "paidTierCount": 3,
  "songSuggestionsCount": 46,
  "votesCount": 312,
  "revenueSplit": {
    "onlineCents": 192000,
    "doorCents": 31500,
    "refundsCents": 0,
    "grossCents": 223500,
    "commissionCents": 17880,
    "commissionRate": 0.08,
    "netCents": 205620,
    "currency": "EUR"
  },
  "ticketSalesBreakdown": [
    { "ticketTypeId": "uuid", "ticketTypeName": "Entry + 2 drinks", "kind": "drink", "ticketsSold": 31, "capacity": 60, "revenueCents": 77500, "doorRevenueCents": 0 }
  ]
}
```

- `ticketsSold`, `capacity`, `guestList` : mêmes définitions que le § G.2. Ils remplacent `totalTicketsSold` pour la nouvelle interface (garder l'ancien champ). Le « TICKETS SOLD » du bandeau et les lignes par tarif doivent utiliser la même source, afin que les totaux concordent toujours (les chiffres d'exemple de la maquette divergent aujourd'hui).
- `revenueSplit` :
  - `grossCents = onlineCents + doorCents − refundsCents` ;
  - `commissionCents` / `commissionRate` viennent des règles de commission du § P (la maquette affiche `[YOUR FEE %]`, `[COMMISSION]`) ;
  - `netCents = grossCents − commissionCents` ;
  - le « REVENUE » du bandeau est `grossCents`.
- `ticketSalesBreakdown` est désormais indexé par `ticketTypeId` (l'instantané du nom reste pour les anciennes versions) et gagne `kind`, `capacity`, `revenueCents`, `doorRevenueCents`.
- `votesCount` = total des votes sur les listes de vote de l'événement (`voteCount` de la route 176 additionné).
- Le bloc « Performance » (vues de page, conversion, taux de remboursement, réservations de groupe, canal principal) n'est pas ici : → § O (analyse détaillée de l'événement). D'ici là le bloc affiche « — ».

### G.7 Chiffres du tableau de bord → § O.1 (route 343)

Le nouveau tableau de bord lit une nouvelle route, 343 (§ O.1), pas la route 114. La route 114 reste inchangée pour le site admin actuel jusqu'à son retrait. Les règles liées aux événements (carte de ce soir, taux de présence, sources des notes, événements à venir) sont spécifiées au § O.1.

### G.8 EXT routes 78 / 79 — créer / modifier un événement

**Accès :**
- 78 : propriétaire, admin.
- 79 : propriétaire, admin. Un membre avec `music` (événement dans `eventAccess`) peut envoyer `musicSettings` uniquement, tout le reste donne `403 forbidden_permission`.
- Le partenaire lieu d'un événement invité ne peut pas l'écrire (`403 not_event_host`).

**Bloqué :**
- 78 est bloquée (`403 partner_not_verified`), brouillons inclus : les partenaires en attente voient `newCreateBlocked`.
- 79 n'est bloquée que pour une transition vers `scheduled` / `published`.

Nouveaux champs du corps (en plus de la phase 3, du § L.1 et de la Phase 4 § R.3). Chacun est renvoyé par 76.

| Champ | Type | Règles |
|---|---|---|
| `shortDescription` | string \| null | ≤ 140 caractères, sinon `422 validation_failed` (`details.field`) |
| `dressCode` | string \| null | ≤ 80 |
| `publishAt` | ISO \| null | § G.8a |
| `visibility` | `public \| members` | `public` par défaut. `members` = « Map and Discover for your group members only » (Carte et Découvrir pour les membres de votre groupe uniquement). Tant que Communauté n'est pas livrée, les événements `members` sont exclus de toutes les listes publiques et restent accessibles par lien direct uniquement (voir § B) |
| `notifyFollowers` | bool | `false` par défaut. § G.8a |
| `refundPolicy` | RefundPolicy \| null | § G.5b. `null` = hériter |
| `waitlistEnabled` | bool | désormais modifiable (pas de contrôle de formulaire dans la maquette pour l'instant, voir § B) |
| `staff` | `[{memberId, role: "entry" \| "music"}]` | liste faisant foi (remplace tout). Chaque personne doit être un candidat de la route 274, sinon `422 staff_not_eligible` avec `details.memberId` |
| `doorNotes` | string \| null | ≤ 1000 |
| `musicSettings.votingOpens` | `live \| at_time \| on_publish` | `on_publish` par défaut (comportement actuel : une liste de vote s'ouvre quand quelqu'un l'ouvre avec la route 178). `live` : la tâche ouvre la première liste de vote `draft` à `startsAt`. `at_time` : elle s'ouvre à `votingOpensAt` |
| `musicSettings.votingOpensAt` | ISO \| null | obligatoire quand `votingOpens = at_time`. Doit être ≤ `endsAt` |
| `musicSettings.managedBy` | `artist \| team \| both` | `both` par défaut. Stocké et renvoyé. `team` : seuls les propriétaires, admins et membres avec `music` modifient les listes de vote. L'accès côté artiste vient avec le line-up (exclu) |
| `ticketTiers[]` | AdminTicketTier | § G.5. Liste faisant foi comme aujourd'hui. Les tarifs avec `id` sont mis à jour, ceux sans `id` sont créés, les tarifs absents sont supprimés (`422 tier_in_use` s'ils ont des ventes) |
| `recurrence` | Recurrence \| null | 78 uniquement. § G.16. Sur 79 elle est refusée (`422 use_series_route`) : utiliser la route 272 |
| `hostingRequestId` | uuid \| null | 78 uniquement. Lie l'événement à une demande déjà approuvée sans événement (§ H.4) |

#### G.8a Publication

Le contrôle « Status » du formulaire correspond à `publish` + `publishAt` :

| Formulaire | Corps | `status` obtenu |
|---|---|---|
| Draft (Brouillon) | `publish: false, publishAt: null` | `draft` |
| Schedule (Programmer) (date choisie) | `publish: false, publishAt: ISO` | `scheduled`. `publishAt` doit être > maintenant + 5 min et < `startsAt`, sinon `422 validation_failed` |
| Publish now (Publier maintenant) | `publish: true` | `published` |

**Vérifications avant `scheduled` ou `published`**, dans cet ordre. Elles sont aussi rejouées dans la tâche de publication :
1. Partenaire vérifié, sinon `403 partner_not_verified`.
2. Prêt à publier, sinon `422 not_ready_to_publish` avec `details.missing[]` ⊂ `title, startsAt, endsAt, place, heroImageUrl, ticketTiers`. Cela signifie un titre, un `startsAt` futur, un `endsAt`, un lieu (`venueId` ou les champs hors plateforme), une couverture, et au moins un tarif, tous valides.
3. Versements (**seulement si `payments.enabled` vaut true** ; sauté en mode test, § A.9). Tout tarif avec `priceCents > 0` exige que le compte de versement du partenaire soit actif (§ P), sinon **`422 payouts_not_set_up`** avec `details: { paidTierIds: [...], payoutStatus: "not_set_up" | "pending" | "restricted" }`. Les brouillons avec tarifs payants peuvent toujours être enregistrés. Les événements gratuits et sur liste d'invités ne sont jamais bloqués.

**Effets quand l'événement devient public.** C'est-à-dire le premier moment où il est `published`, où son lieu est `not_needed` ou `approved`, et où `visibility = public` :
- Si `notifyFollowers` est vrai et que `followersNotifiedAt` est nul, le serveur envoie un push aux abonnés de l'organisateur et aux abonnés aux alertes de nouveaux événements du lieu (routes 213–214). Puis il renseigne `followersNotifiedAt`. **Notifie :** `event.published_to_followers`. Le push n'est jamais envoyé deux fois : dépublier puis republier ne le renvoie pas.
- L'alerte existante de nouvel événement du lieu (phase 4 § D.7) continue de partir comme aujourd'hui. Le serveur ne doit pas l'envoyer deux fois à quelqu'un qui est à la fois abonné et abonné aux alertes.

**Lieu en attente.** Un événement d'organisateur dans le lieu d'un autre partenaire peut être publié tant que sa demande d'accueil est `pending`. Il reste hors des lectures publiques et hors vente (`displayStatus: pending_venue`) jusqu'à l'approbation du lieu (§ H.5). Le push aux abonnés part alors.

#### G.8b Autres règles sur 78 / 79

- **Lieu et accueil** (Phase 4 § R.3 inchangé, plus) :
  - Quand 78/79 définit `venueId` sur un lieu enregistré que l'hôte ne possède pas, le serveur crée une demande d'accueil (`pending`, § H.4) pour cet événement, sauf s'il en existe déjà une en attente ou approuvée pour le même événement et le même lieu.
  - Changer `venueId` en s'éloignant d'un lieu approuvé retire cette demande (`withdrawn`).
  - Le changer sur un événement avec des réservations actives → `409 has_bookings`. Le partenaire annule et recrée à la place.
  - Le `venueId` d'un partenaire lieu doit être un lieu **actif** lui appartenant, sinon `422 venue_inactive`.
  - La maquette n'a pas de sélecteur de lieu pour un partenaire lieu avec deux lieux. L'API accepte déjà n'importe quel `venueId` propre (voir § B).
- **Changement de date sur un événement publié avec des réservations** (`startsAt` ou `endsAt` bouge de plus d'1 h) : les détenteurs de billets sont prévenus, et le § P ouvre des demandes de remboursement avec `source: event_change`. **Notifie :** `event.date_changed`.
- **Changement de `approvalMode`** `manual → auto` : les réservations `pending` existantes restent `pending`, et le partenaire doit toujours les approuver ou les refuser (§ J).
- **`status: "cancelled"` sur 79** (en production aujourd'hui) exécute la route 270 avec `reason: "other"` et un message par défaut. Conservé pour le site admin actuel ; le nouveau site utilise 270.
- **Occurrence d'une série** : 79 modifie cette date uniquement (§ G.16).
- **Erreurs** (nouvelles) :
  - `422 invalid_tier`, `422 tier_kind_locked`, `422 capacity_below_sold` (§ G.5) ;
  - `422 not_ready_to_publish`, `422 payouts_not_set_up` ;
  - `422 staff_not_eligible`, `422 venue_inactive`, `422 use_series_route` ;
  - `409 has_bookings`, `409 event_cancelled`, `409 event_completed` ;
  - `403 not_event_host` ;
  - le bug B1 (dates ISO refusées) doit d'abord être corrigé (voir § Q).

### G.9 En aval : ce que l'application, le paiement et la porte doivent lire

Le constructeur de billets ne fonctionne que si les invités et la porte voient les mêmes options. Chaque ligne nomme la route à modifier.

| Route | Changement |
|---|---|
| Forme publique du tarif : phase 4 § C.3, route 3, route 118 `ticketTypes[]` | Ajouter `kind`, `validUntil`, `drinks`, `admitsCount`, `qrMode`, `waves[]` (`name`, `priceCents`, `status` uniquement), `validDays`, `zones`, `studentPrice`, `fastTrack`, `groupPack`, `duo`. `isOnSale` suit le § G.5. Pour `waves`, `priceCents` = le prix de la vague en vente |
| Forme de l'événement : phase 4 § C.2, route 118 `event` | Ajouter `shortDescription`, `dressCode`, `effectiveRefundPolicy`, `eventDays`, `salesPaused` |
| 145 / 146 POST/PATCH `/v1/reservation-holds`, L.1 POST `/v1/reservations` | Les lignes peuvent porter `option` ∈ `single \| duo \| student \| groupPack` (`single` par défaut). Forme du corps : `quantities: { "<tierId>": 2 }` reste valide ; nouvelle forme `lines: [{ticketTypeId, option, quantity}]`. Le prix utilise le prix de l'option. Une ligne `duo` émet 1 billet admettant 2. Une ligne `groupPack` émet `size` billets (ou un QR de groupe quand le `qrMode` du tarif = `group`). Erreurs : `422 option_not_available`, et **`422 sales_paused`** quand les ventes de l'événement sont suspendues (§ G.13) |
| 182 POST `/v1/admin/checkins` | `ticket` gagne `kind`, `option`, `admitsCount`, `admitsUsed`, `fastTrack`, `isStudent`, `validUntil`. Nouveaux résultats et erreurs : (1) un billet `timed` après `validUntil` → `422 entry_time_passed` (`details.validUntil`) ; (2) un billet `guest` après `validUntil` → `result: "payment_due"` avec `dueCents = doorPriceCents` ; (3) un pass `day`/`multi` scanné un jour absent de `validDays` → `422 wrong_day` ; (4) un billet `qrMode: group` accepte `admitsCount` scans, puis `409 already_checked_in` |
| 185 GET `/v1/admin/events/:id/guests` et le contexte de porte | Renvoyer `doorNotes` et le `staff` de l'événement (l'application de porte les affiche) |

### G.10 Route 265 — POST `/v1/admin/events/:id/preview-link`

« View as guest » pour n'importe quel événement, brouillons et programmés inclus. Un événement publié peut utiliser directement son URL publique ; cette route sert pour les autres.

**Accès :** propriétaire, admin, membres dont l'événement est dans `eventAccess`. **Bloqué :** non.

**Requête :** pas de corps.

**Réponse 201 :**

```json
{ "token": "pvw_8f3K…", "url": "https://<site>/e/deep-house-session?preview=pvw_8f3K…", "expiresAt": "2026-12-07T15:10:00.000Z" }
```

**Règles :**
- Le jeton est valable 60 min, en lecture seule, et limité à cet événement.
- **EXT route 118** `GET /v1/public/events/:id` : nouveau paramètre `previewToken`. Avec un jeton valide, elle renvoie l'événement quel que soit son `status`, sa `visibility` ou l'approbation du lieu, avec `isPreview: true`. Sans jeton, inchangé.
- Le jeton ne doit pas ouvrir les réservations : 145 refuse tout événement qui n'est pas public.
- Erreurs : `404 not_found` ; sur 118, `404 not_found` pour un jeton invalide ou expiré (ne jamais révéler l'événement).

### G.11 Route 266 — POST `/v1/admin/events/:id/preview-push`

« Preview in the app » (Prévisualiser dans l'application) : envoie un push à l'application GooSwing de l'appelant avec un lien profond vers la prévisualisation.

**Accès :** comme 265. **Bloqué :** non.

**Requête :** pas de corps. **Réponse 202 :** `{ "sentToDevices": 2 }`.

**Règles :** le lien profond porte un jeton 265, que l'application transmet à la route 2 / 118. Limite de débit : 5 par événement et par heure (`429 rate_limited`).

**Erreurs :** `409 no_device` (l'appelant n'a aucun jeton push enregistré), `404`.

### G.12 Route 267 — POST `/v1/admin/events/:id/duplicate`

« Duplicate & edit » (Dupliquer et modifier) depuis la fenêtre de duplication (page événements, en-tête du formulaire, menu Plus).

**Accès :** propriétaire, admin. **Bloqué :** oui (`403 partner_not_verified`, comme 78).

**Requête :**

```json
{ "startsAt": "2027-01-09T19:00:00.000Z", "copy": ["tickets", "lineup", "music", "media", "team"] }
```

**Réponse 201 :** `{ "eventId": "uuid", "status": "draft" }`

**Règles :**
- La source peut être n'importe quel événement de l'appelant, événements passés inclus (la fenêtre liste les événements passés), mais pas un événement invité (`403 not_event_host`).
- Le nouvel événement :
  - est `draft`, sans `publishAt`, avec `notifyFollowers: false` et `followersNotifiedAt: null` ;
  - a un nouveau `slug`, pas de série (`recurrence: null`), et garde le même lieu ;
  - garde `title` (sans suffixe), `shortDescription`, `description`, les tags, `dressCode`, `policies`, `minAge`, `visibility`, `approvalMode`, `payAtVenueEnabled`, `maxTicketsPerOrder`, `refundPolicy`, `waitlistEnabled`, `sharingEnabled` et `doorNotes`.
- Les heures sont décalées de `Δ = nouveau startsAt − startsAt de la source`. Cela couvre `endsAt`, `doorsOpenAt` et `lastEntryAt`, et avec `tickets` aussi les `salesStartAt` / `salesEndAt` des tarifs (un `salesEndAt` décalé qui est déjà passé devient `null`).
- Ce qu'ajoute `copy[]` :
  - `tickets` : chaque tarif avec toutes ses options, `soldCount` à 0 et de nouveaux ids ;
  - `lineup` : les lignes de line-up avec horaires de passage décalés (sujet exclu, copie simple) ;
  - `music` : `musicSettings`, avec `suggestionsCloseAt` et `votingOpensAt` décalés. Les listes de vote ne sont pas copiées ;
  - `media` : `heroImageUrl` et éléments de galerie (mêmes URL) ;
  - `team` : `staff[]`, en ne gardant que les personnes encore éligibles (route 274).
- Quand le lieu est celui d'un autre partenaire, une nouvelle demande d'accueil `pending` est créée (§ H.4). L'approbation se fait par événement.
- Erreurs : `422 validation_failed` (`startsAt` dans le passé), `404`.

### G.13 Route 268 — POST `/v1/admin/events/:id/sales`

Suspendre ou reprendre les ventes (Plus › Pause sales / Resume sales).

**Accès :** propriétaire, admin. **Bloqué :** non.

**Requête :** `{ "paused": true }`

**Réponse 200 :** `{ "id": "uuid", "salesPaused": true, "displayStatus": "paused" }`

**Règles :**
- Autorisé quand `status` ∈ `scheduled, published, live`, sinon `409 invalid_state`.
- Pendant la pause :
  - chaque tarif indique `isOnSale: false` sur les routes publiques ;
  - 145/146 et L.1 refusent avec `422 sales_paused` ;
  - les blocages déjà ouverts peuvent encore aboutir dans leurs 10 min ;
  - les billets vendus restent valables, et le contrôle d'entrée à la porte (182) et le paiement à la porte (184) continuent de fonctionner.
- Idempotent : même état → 200 sans changement.
- La pause ne notifie pas les invités.

### G.14 Route 269 — GET `/v1/admin/events/:id/cancel-preview`

Chiffres pour la fenêtre rouge d'annulation (« 121 guests will be refunded · €2 420 refunded… »).

**Accès :** propriétaire, admin. **Bloqué :** non.

**Réponse 200 :**

```json
{
  "reservationsCount": 121,
  "ticketsCount": 148,
  "refund": { "reservationsCount": 96, "amountCents": 242000, "feesNotRefundedCents": 0, "currency": "EUR" },
  "releasedUnpaidTickets": 18,
  "freeTickets": 30,
  "doorPaidCents": 0,
  "hostingVenueName": null
}
```

- `refund` : réservations avec des billets payés en ligne. `amountCents` = Σ des prix facturés des billets payés et pas encore remboursés. `feesNotRefundedCents` = les frais de service sur ces billets, qui ne sont pas restitués (voir § B).
- `releasedUnpaidTickets` : billets non payés en paiement sur place.
- `freeTickets` : billets gratuits et de liste d'invités.
- `doorPaidCents` : argent déjà encaissé à la porte (normalement 0 avant l'événement). Le § P décide comment il est restitué.
- `hostingVenueName` : renseigné quand l'événement a lieu chez un partenaire lieu, qui sera prévenu.

**Erreurs :** `409 event_cancelled`, `409 event_completed`.

### G.15 Route 270 — POST `/v1/admin/events/:id/cancel`

« Cancel event & refund » (Annuler l'événement et rembourser).

**Accès :** propriétaire, admin. **Bloqué :** non. **Idempotency-Key** obligatoire.

**Requête :**

```json
{ "reason": "artist_cancelled", "message": "We're sorry, … You'll get a full refund within 5–10 days." }
```

- `reason` ∈ `artist_cancelled | venue_issue | low_sales | weather | other` (obligatoire).
- `message` : obligatoire, 1..2000 caractères.

**Réponse 200 :**

```json
{ "id": "uuid", "status": "cancelled", "refundsCreated": 96, "refundAmountCents": 242000, "currency": "EUR", "releasedTickets": 18, "cancelledReservations": 121 }
```

**Comportement du serveur (une transaction, puis travail asynchrone) :**
1. Définir `status = cancelled`, plus `cancelledAt`, `cancelReason` et `cancelMessage`. Les ventes s'arrêtent immédiatement, les blocages sont abandonnés, et un `publishAt` en attente est effacé.
2. Chaque réservation qui n'est pas déjà `cancelled`, `expired` ou `refunded` :
   - les billets payés en ligne reçoivent un remboursement intégral via le **§ P** (moteur de remboursement, `reason: event_cancelled`, contrôle de politique `required`, prix du billet rendu sur le moyen de paiement d'origine, frais selon la décision 7) ;
   - la réservation passe à `refunded` une fois le § P confirmé. Les statuts de réservation et leur affichage sont au **§ J** ;
   - les billets non payés en paiement sur place → `released` ;
   - les billets gratuits → réservation `cancelled` ;
   - les réservations `pending` (approbation manuelle) → `cancelled`.
3. Demande d'accueil : `pending` → `withdrawn`. `approved` → reste, et le partenaire lieu est prévenu.
4. Les listes de vote ouvertes sont fermées, et les suggestions sont closes.
5. Une occurrence de série : seule cette date est annulée (§ G.16).
6. Les invités reçoivent un push et un email avec `message` (**Notifie :** `event.cancelled` aux détenteurs de billets ; `event.cancelled_at_venue` au partenaire lieu d'accueil).

**Notes :**
- Mode test (§ A.9) : les remboursements ne sont que des changements de statut (`method: "none"`, `succeeded` immédiatement). `refundsCreated` et `refundAmountCents` les comptent quand même, pour que le partenaire voie ce qui a été annulé.
- Erreurs :
  - `409 event_cancelled` (déjà fait ; avec la même `Idempotency-Key` → 200 avec le premier résultat) ;
  - `409 event_completed` ;
  - `409 event_started` (`status = live` : la maquette n'a pas de parcours d'annulation en cours d'événement) ;
  - `403 not_event_host`.

### G.16 Événements récurrents (séries d'événements)

Formulaire § 4 « Repeat » (Répéter) et « Ends » (Fin). Le badge « ↻ Weekly » dans la liste, et « REPEATS Monthly · next 8 Jan » sur la vue événement.

#### Forme — Recurrence

```json
{ "freq": "weekly", "until": "2027-03-31", "seriesId": "uuid", "index": 3, "nextOccurrenceStartsAt": "2026-12-19T22:00:00.000Z" }
```

- `freq` ∈ `weekly | biweekly | monthly`.
  - `monthly` = le même jour de la semaine dans la même semaine du mois. Ven. 11 déc. (2e vendredi) → ven. 8 janv. Quand cette semaine n'existe pas (5e jour de la semaine), on utilise le dernier jour de ce type du mois (voir § B).
- `until` : `YYYY-MM-DD` \| `null` (« Keep repeating » — Répéter indéfiniment). Inclusif, date locale du lieu. Doit être postérieur à la première date et ≤ 2 ans à venir.
- Lecture seule : `seriesId`, `index` (base 1), `nextOccurrenceStartsAt` (la prochaine occurrence non annulée après celle-ci, `null` s'il n'y en a pas).

#### Règles

- **Création (78 avec `recurrence`).** Le corps décrit la première date. Le serveur crée cet événement plus les occurrences suivantes comme événements séparés partageant `seriesId`. Chacun a ses propres tarifs (mêmes définitions, `soldCount` à 0), sa propre liste d'invités et ses propres réservations (« Each date gets its own tickets and guest list » — Chaque date a ses propres billets et sa propre liste d'invités).
  - Chaque champ est copié, avec les heures décalées de l'écart entre les dates (`doorsOpenAt`, `lastEntryAt`, fenêtres de vente des tarifs, `suggestionsCloseAt`, `votingOpensAt`).
  - `publishAt` : chaque occurrence a le sien, décalé de la même façon.
  - Les tarifs correspondants partagent un `seriesTierKey`.
  - Les occurrences sont créées jusqu'à `until`, mais jamais plus de 26 occurrences ni plus de 6 mois à l'avance. Pour `until: null`, la tâche quotidienne de série (§ G.20) complète jusqu'à cet horizon à partir de la dernière occurrence (décision 4).
  - Les vérifications de publication du § G.8a s'appliquent à chaque occurrence. La réponse reste `{eventId}` (le premier) plus `seriesId` et `occurrencesCreated`.
  - Une demande d'accueil (§ H.4) est créée par occurrence. Le lieu répond pour chaque date ; sa liste les regroupe par `seriesId`.
- **Modifier une date** (79 sur une occurrence) : ne change que cet événement. Il reste dans la série.
- **Modifier la série** (route 272) : change toutes les occurrences futures, en écrasant les modifications antérieures d'une seule date sur les mêmes champs.
- **Annuler ou supprimer une date** : route 270 / route 80 sur cet événement. La série continue.
- **Arrêter la série** (route 273) : plus de nouvelles occurrences. Les occurrences futures sans réservation sont supprimées ; celles avec réservations sont conservées pour que le partenaire les annule une par une.
- **Dupliquer** (267) ne copie jamais la série.
- La liste des événements affiche chaque occurrence comme une ligne distincte.

### G.16a Route 271 — GET `/v1/admin/event-series/:seriesId`

**Accès :** propriétaire, admin (membres : uniquement les occurrences de leur `eventAccess`). **Bloqué :** non.

**Réponse 200 :**

```json
{
  "seriesId": "uuid",
  "freq": "monthly",
  "until": null,
  "isStopped": false,
  "generatedUntil": "2027-06-11",
  "occurrences": [ { "eventId": "uuid", "index": 1, "startsAt": "2026-12-11T19:00:00.000Z", "status": "published", "displayStatus": "on_sale", "ticketsSold": 121 } ]
}
```

**Erreurs :** `404 not_found`.

### G.16b Route 272 — PATCH `/v1/admin/event-series/:seriesId`

Appliquer des modifications à toutes les dates futures. **Accès :** propriétaire, admin. **Bloqué :** comme 79.

**Requête :**

```json
{
  "fromEventId": "uuid",
  "recurrence": { "freq": "monthly", "until": "2027-06-30" },
  "fields": { "title": "Soirée Jazz", "startTime": "20:00", "durationMinutes": 360, "ticketTiers": [ AdminTicketTier ], "musicSettings": { } }
}
```

**Règles :**
- **Cibles :** `fromEventId` (par défaut : la prochaine occurrence) et chaque occurrence ultérieure dont le `status` ∈ `draft, scheduled, published`.
- **`fields`** accepte tout champ de 79 sauf `startsAt`, `endsAt`, `publishAt` et `venueId` :
  - les heures de la journée changent via `startTime` (`HH:MM`, heure locale du lieu) et `durationMinutes`, et `doorsOpenAt` / `lastEntryAt` suivent le début ;
  - les `ticketTiers` sont appariés par `seriesTierKey` pour chaque occurrence ;
  - un tarif avec des ventes à une date ne peut pas y être supprimé. Cette date est sautée et signalée, et les autres sont mises à jour.
- **`recurrence` :**
  - un nouveau `until` supprime les occurrences postérieures qui n'ont pas de réservations (celles qui en ont sont signalées) ;
  - un `until` plus tardif permet à la tâche de créer davantage d'occurrences ;
  - changer `freq` est refusé (`422 freq_locked`) : arrêter la série et en créer une nouvelle.
- Chaque occurrence est validée comme dans 79. La réponse liste le résultat par date.

**Réponse 200 :**

```json
{ "updated": ["uuid", "uuid"], "skipped": [ { "eventId": "uuid", "reason": "tier_in_use" } ], "deleted": [] }
```

**Erreurs :** `404`, `422 freq_locked`, `422 invalid_tier` (avec `details.eventId`).

### G.16c Route 273 — POST `/v1/admin/event-series/:seriesId/stop`

« Stop repeating » (Arrêter la répétition). **Accès :** propriétaire, admin. **Bloqué :** non.

**Requête :** pas de corps. **Réponse 200 :** `{ "seriesId": "uuid", "deletedEventIds": ["uuid"], "keptEventIds": ["uuid"] }`

**Règles :**
- Définit `isStopped` et `until = aujourd'hui`.
- Supprime les occurrences futures qui n'ont aucune réservation (tout statut).
- Conserve les occurrences avec réservations, qui restent des événements normaux de la série.
- Idempotent.

### G.17 Route 274 — GET `/v1/admin/staff-candidates`

Personnes qui peuvent être choisies comme équipe d'entrée (Entry crew) ou équipe musique (Music crew) dans le formulaire § 8.

**Accès :** propriétaire, admin. **Bloqué :** non.

**Query :** `eventId` (optionnel ; pour un nouvel événement, l'omettre), `venueId` (optionnel, le lieu choisi dans le formulaire).

**Réponse 200 :**

```json
{ "items": [
  { "memberId": "uuid", "displayName": "Karim B.", "avatarUrl": null, "permissions": ["entry"], "isAdmin": false, "partnerId": "uuid", "partnerName": "Studio Neuf", "fromHostingVenue": false }
] }
```

**Règles :**
- Les candidats sont les membres actifs du partenaire appelant, propriétaires et admins inclus (adhésions au § D). Un membre doit avoir `entry` ou `music`, et un `eventAccess` égal à `all` ou contenant `eventId`.
- Quand la demande d'accueil de l'événement est `approved` avec `useVenueDoorTeam: true` (§ H.5), les membres du partenaire lieu avec `entry` / `music` et `eventAccess = all` sont ajoutés, avec `fromHostingVenue: true`.
- Sur 78/79, le rôle `entry` exige la permission `entry` et le rôle `music` exige `music` (les propriétaires et admins peuvent prendre l'un ou l'autre).
- Affecter du personnel ne change les permissions ni l'`eventAccess` de personne. Cela décide qui est affiché comme « on tonight » (de service ce soir) et dans la liste d'équipe de l'application de porte.
- Les artistes du line-up (« Lina K. (artist) ») sont exclus avec le line-up.

### G.18 Approbations de réservation (WS_APPR)

Par événement : `approvalMode` `auto | manual` (en production, 78/79/75/76).
- L'approbation utilise la route 92 (en production).
- Le refus (`POST /v1/admin/orders/:id/decline`, nouveau statut `declined`, invité notifié et remboursé) relève du **§ J**.
- Ce qu'ajoute cette section :
  - `pendingApprovalCount` sur 75 (§ G.2) ;
  - la règle de passage `manual → auto` (§ G.8b) ;
  - le badge `manual` sur la carte Réglages de l'événement (lu depuis 76).

### G.19 Lien de partage et QR

- **Slug :** `slug` = `externalId` (en production, dérivé côté serveur, unique), renvoyé sur 75 et 76 avec `publicUrl`.
- **Côté client :** le QR code, les intents de partage, « Download QR » (Télécharger le QR) et le PDF d'affiche A3. Pas de route.
- **Résolution publique :** la route 118 doit accepter le slug comme l'uuid (`/v1/public/events/:idOrSlug`) → **§ C**.
- **`sharingEnabled`** (en production) n'a pas d'effet serveur à part être renvoyé. Le formulaire n'a pas encore de contrôle pour lui (voir § B).

### G.20 Tâches de fond (événements)

| Tâche | Planification | Effet |
|---|---|---|
| Publication programmée | chaque minute | événements `scheduled` avec `publishAt <= now` : exécuter les vérifications du § G.8a. Si elles passent → `published` (+ push aux abonnés). Si elles échouent → restent `scheduled`, et le partenaire est prévenu (**Notifie :** `event.schedule_failed`, avec le code d'erreur) |
| Complément de séries | quotidienne | Séries avec `until: null` (ou `until` au-delà de l'horizon) et non arrêtées : créer les occurrences jusqu'à l'horizon du § G.16. Les nouvelles occurrences dans le lieu d'un autre partenaire reçoivent une demande d'accueil en attente |
| Ouverture du vote | chaque minute | `votingOpens = live` à `startsAt`, `at_time` à `votingOpensAt` : ouvrir la première liste de vote `draft` de l'événement, s'il y en a une et qu'aucune n'est ouverte (même effet que la route 178 `status: open`) |
| Statut de l'événement | existante | phase 4 § M. `displayStatus` est calculé à la lecture |

### G.21 Éléments transverses de l'espace de travail — où ils atterrissent

| Élément de l'espace de travail | Où |
|---|---|
| Panneau de notifications | → § O. Événements produits ici : `event.published_to_followers`, `event.date_changed`, `event.cancelled`, `event.cancelled_at_venue`, `event.schedule_failed`, et les événements `hosting_request.*` du § H |
| Recherche globale | → § O (utilise 75 `q` pour les événements) |
| « Needs your attention » (À traiter) | → § O. Les compteurs de demandes d'accueil viennent de la route 275 (§ H.3 `counts`) |
| Sélecteur de compte | → § D / § A.2 |
| View as guest / Preview in the app | § G.10, § G.11. Les pages lieu et organisateur sont déjà publiques (→ § C) |
| Approbations de réservation | § G.18 + § J |
| Événements récurrents | § G.16 |
| Dupliquer | § G.12 |
| Suspendre les ventes | § G.13 |
| Annuler et rembourser | § G.14, § G.15 + § P + § J |
| Lien de partage et QR | § G.19 |
## H. Demandes d'accueil et lieux partenaires

Comment l'événement d'un organisateur obtient un lieu GooSwing. La Phase 4 § R.3 permet à un organisateur de définir n'importe quel `venueId` enregistré sans étape d'approbation. La maquette en ajoute une : le partenaire lieu approuve chaque événement avant sa mise en vente.

Écrans :
- côté lieu : `venues` (« Hosting requests · 2 to review », modales Approve / Decline) ;
- côté organisateur : `partners` (demander à un lieu d'accueillir, demandes envoyées, lieux partenaires, autres lieux), `orgPage` « Where we play » ;
- le formulaire d'événement § 1 (« Studio Neuf will be asked to approve »), et les statuts `Pending venue` / `Venue to choose` (§ G.1).

« Message venue » ouvre la messagerie (Inbox, exclue).

### H.1 Modèle et cycle de vie

Une **demande d'accueil** relie un partenaire organisateur (l'hôte), un lieu appartenant à un autre partenaire (le partenaire lieu), et soit un événement, soit seulement une date (« A new event »).

| Statut | Signification | Effet sur l'événement (`venueApprovalStatus`) |
|---|---|---|
| `pending` | en attente du lieu | `pending` : événement non public, non en vente (§ G.1) |
| `approved` | le lieu a dit oui | `approved` : événement public une fois publié |
| `declined` | le lieu a dit non | `declined` : `venueId` de l'événement vidé → `displayStatus: venue_to_choose`, événement masqué |
| `withdrawn` | l'organisateur l'a retirée, ou a changé de lieu (§ G.8b), ou a annulé l'événement (§ G.15) | `withdrawn` : comme declined |
| `expired` | toujours `pending` quand l'heure de début demandée est passée | `expired` : comme declined |

Transitions :
- `pending` → `approved`, `declined`, `withdrawn` ou `expired` ;
- `approved` → `withdrawn` (uniquement lorsque l'organisateur change de lieu ou annule l'événement) ;
- tout autre changement → `409 request_not_pending`.

**Règles :**
- **Une seule demande ouverte par couple.** Une demande `pending` ou `approved` par (événement, lieu). Une seconde → `409 duplicate_request` (`details.requestId`).
- **Demandes sans événement.**
  - Elles portent `startsAt`, `endsAt` et `expectedGuests`.
  - Une fois approuvée, l'organisateur crée l'événement avec 78 et `hostingRequestId` (§ G.8). Cet événement reçoit tout de suite `venueApprovalStatus: approved` si son `venueId` correspond. Si son début est à plus de 2 h de celui demandé, une nouvelle demande `pending` est créée à la place.
  - Une demande approuvée sans événement expire 24 h après son `endsAt`.
- **Quand un événement est déplacé.** Un changement de date de plus de 2 h sur un événement `approved` le remet à `pending`, et le lieu est de nouveau sollicité. **Notifie :** `hosting_request.received`.
- **Ce que voit le lieu.** La page, la note et les événements passés de l'organisateur (l'élément de la demande porte un résumé). L'argent ne fait pas partie de la demande. `shareRevenue` est un simple indicateur d'information : GooSwing verse la totalité du net à l'hôte de l'événement. Le partage avec le lieu est convenu en dehors de GooSwing (voir § B).
- **Quels lieux acceptent des demandes.** Les demandes peuvent viser n'importe quel lieu enregistré et actif dont l'appelant n'est pas propriétaire. Lieu à soi → `422 venue_not_hostable` (`details.reason: "own_venue"`). Inactif → `422 venue_inactive`. Seuls les partenaires organisateurs envoient des demandes : un partenaire lieu qui organise chez un autre lieu n'est pas prévu dans la maquette, il reçoit donc `403 forbidden_partner_type` en attendant une décision (voir § B).

### H.2 Forme — HostingRequest

```json
{
  "id": "uuid",
  "status": "pending",
  "direction": "incoming",
  "event": { "id": "uuid", "title": "Afro Night on the Roof", "heroImageUrl": "string | null", "status": "draft" },
  "seriesId": null,
  "startsAt": "2026-12-20T21:00:00.000Z",
  "endsAt": "2026-12-21T04:00:00.000Z",
  "expectedGuests": 250,
  "message": "Hi! We'd love to bring Afro Night to your rooftop…",
  "organizer": { "id": "uuid", "name": "Kasa Nights", "logoUrl": null, "rating": { "average": 4.8, "count": 540 }, "pastEventsCount": 31 },
  "venue": { "id": "uuid", "name": "Studio Neuf", "logoUrl": null, "city": "Paris", "area": "Paris 11e" },
  "createdAt": "2026-12-02T10:00:00.000Z",
  "answeredAt": null,
  "useVenueDoorTeam": null,
  "showOnVenuePage": null,
  "shareRevenue": null,
  "answerMessage": null,
  "declineReason": null
}
```

- `event` vaut `null` pour une demande sans événement (« A new event »).
- `startsAt` / `endsAt` :
  - avec un événement : copiés depuis lui et tenus synchronisés tant que `pending` ;
  - sans événement : tels qu'envoyés.
- `direction` est relative à l'appelant : `incoming` (je possède le lieu) ou `outgoing` (j'accueille).
- Les champs de réponse sont renseignés à l'approbation ou au refus :
  - `answerMessage` : le message du lieu ;
  - `declineReason` ∈ `date_not_available | not_a_fit | capacity_too_large | other`.

### H.3 Route 275 — GET `/v1/admin/hosting-requests`

Côté lieu (« Hosting requests ») et côté organisateur (« Requests sent »).

**Accès :** propriétaire, admin. **Bloqué :** non.

**Requête :**
- `direction` ∈ `incoming | outgoing` (obligatoire) ;
- `status` (liste séparée par des virgules, tous par défaut) ;
- `venueId` (incoming, optionnel) ;
- `eventId` (optionnel) ;
- `limit`, `cursor` (§ A.1).

**Réponse 200 :**

```json
{ "items": [ HostingRequest ], "nextCursor": null, "counts": { "pending": 2, "approved": 14, "declined": 2, "withdrawn": 1, "expired": 0 } }
```

- Tri : `pending` d'abord (les plus anciennes en premier, pour que la plus ancienne attende le moins), puis le reste par `createdAt` décroissant.
- `counts` ignorent `status`. Ils alimentent « 2 to review » sur `venues` et les compteurs d'attention du § O :
  - incoming pending = « Hosting requests » ;
  - outgoing pending = « Venue approval pending », avec `oldestPendingVenueName` ajouté à `counts` pour la direction outgoing.

### H.4 Route 276 — POST `/v1/admin/hosting-requests`

« Send request » depuis le panneau « + Ask a venue to host ». Le même enregistrement est créé automatiquement par 78/79 quand un événement est placé dans le lieu d'un autre partenaire (§ G.8b), avec `message: null` et `expectedGuests: null`.

**Accès :** propriétaire, admin. **Bloqué :** oui (`403 partner_not_verified`). **Idempotency-Key** obligatoire.

**Requête :**

```json
{ "venueId": "uuid", "eventId": "uuid | null", "startsAt": "2026-12-31T21:00:00.000Z", "endsAt": "2027-01-01T05:00:00.000Z", "expectedGuests": 300, "message": "string" }
```

| Champ | Règles |
|---|---|
| `venueId` | enregistré, actif, dont l'appelant n'est pas propriétaire (§ H.1) |
| `eventId` | optionnel. Un événement de l'appelant avec `status` ∈ `draft, scheduled, published` qui n'est pas dans un autre lieu approuvé. Son `venueId` est fixé à `venueId` et il reçoit `venueApprovalStatus: pending`. Un événement ayant des réservations actives → `409 has_bookings` |
| `startsAt`, `endsAt` | obligatoires quand `eventId` est null ; ignorés sinon (repris de l'événement). Dans le futur, `endsAt > startsAt` |
| `expectedGuests` | entier 1..100 000, optionnel |
| `message` | ≤ 2000, optionnel |

**Réponse 201 :** HostingRequest.

**Notifie :** `hosting_request.received` (propriétaires et admins du partenaire lieu).

**Erreurs :** `422 venue_not_hostable`, `422 venue_inactive`, `409 duplicate_request`, `409 has_bookings`, `404`.

### H.5 Route 277 — POST `/v1/admin/hosting-requests/:id/approve`

Modale Approve du partenaire lieu.

**Accès :** propriétaire, admin du partenaire du lieu. **Bloqué :** oui (un lieu encore en vérification ne peut pas accueillir).

**Requête :**

```json
{ "useVenueDoorTeam": true, "showOnVenuePage": true, "shareRevenue": false, "message": "Welcome! Load-in from 20:00.", "applyToSeries": false }
```

- Les valeurs par défaut suivent la maquette : `useVenueDoorTeam: true`, `showOnVenuePage: true`, `shareRevenue: false`.
- `message` est optionnel, ≤ 2000.
- `applyToSeries` : quand l'événement de la demande fait partie d'une série (§ G.16), approuve aussi toutes les autres demandes `pending` du même `seriesId` dans ce lieu, avec les mêmes options. Absent de la maquette (voir § B).

**Réponse 200 :** HostingRequest (`status: approved`, `answeredAt`).

**Comportement serveur :**
- L'événement (s'il y en a un) → `venueApprovalStatus: approved`. S'il est déjà `published`, il devient public et en vente, et la notification push aux abonnés du § G.8a part si elle a été demandée.
- `showOnVenuePage: false` : l'événement est exclu des listes publiques d'événements du lieu (routes 123, 130 et la page lieu du § C). Il reste visible dans Explorer et sur la page de l'organisateur.
- `useVenueDoorTeam: true` : accès inter-partenaires, § H.10.
- L'événement apparaît dans les routes 75 / 87 du partenaire lieu comme événement invité (§ G.3).

**Notifie :** `hosting_request.approved` (hôte).

**Erreurs :** `409 request_not_pending`, `403 not_a_member` (pas le partenaire du lieu), `409 slot_passed` (heure de début déjà passée).

### H.6 Route 278 — POST `/v1/admin/hosting-requests/:id/decline`

**Accès :** propriétaire, admin du partenaire du lieu. **Bloqué :** non.

**Requête :** `{ "reason": "date_not_available", "message": "Sorry, we have a private event that night." }`
- `reason` est obligatoire (enum du § H.2) ;
- `message` est obligatoire, 1..2000 (la maquette le marque comme obligatoire).

**Réponse 200 :** HostingRequest (`status: declined`).

**Comportement serveur :** l'événement (s'il y en a un) reçoit `venueId: null`, `venueApprovalStatus: declined` et `displayStatus: venue_to_choose`. Il garde son statut, mais n'est plus en vente et disparaît des lectures publiques jusqu'à ce qu'un nouveau lieu soit défini.

**Notifie :** `hosting_request.declined` (hôte, avec le motif et le message).

**Erreurs :** `409 request_not_pending`.

### H.7 Route 279 — POST `/v1/admin/hosting-requests/:id/withdraw`

Côté organisateur, demandes en attente uniquement (« The venue is told you withdrew it »).

**Accès :** propriétaire, admin de l'hôte. **Bloqué :** non.

**Requête :** pas de corps. **Réponse 200 :** HostingRequest (`status: withdrawn`).

**Comportement serveur :** l'événement (s'il y en a un) se comporte comme pour un refus (`venue_to_choose`).

**Notifie :** `hosting_request.withdrawn` (lieu).

**Erreurs :** `409 request_not_pending`.

### H.8 Route 280 — GET `/v1/admin/partner-venues`

Les cartes « Your partner venues » de l'organisateur avec leurs indicateurs. Alimente aussi `orgPage` « Where we play » et le `partnerVenueCount` du § I.9.

**Accès :** propriétaire, admin. **Bloqué :** non.

**Réponse 200 :**

```json
{
  "kpis": { "partnerVenues": 6, "pending": 1, "eventsAtPartners": 31, "approvalRate": 0.86 },
  "items": [ {
    "venue": { "id": "uuid", "name": "Studio Neuf", "venueType": "club", "area": "Paris 11e", "city": "Paris", "capacity": 450, "coverImageUrl": "string | null", "logoUrl": null },
    "eventsCount": 14, "guestsCount": 6120, "nextEventAt": "2026-12-12T22:00:00.000Z", "hasPendingRequest": false
  } ]
}
```

- Un **lieu partenaire** est un lieu ayant au moins une demande `approved` de l'appelant (« Approved at least once »).
- `kpis` :
  - `pending` = les demandes `pending` sortantes de l'appelant ;
  - `eventsAtPartners` = les événements non annulés de l'appelant dans des lieux partenaires avec demandes approuvées, depuis toujours ;
  - `approvalRate` = approuvées ÷ (approuvées + refusées), `null` quand ce total vaut 0.
- Par lieu :
  - `eventsCount` : les événements de l'appelant à cet endroit ;
  - `guestsCount` : billets contrôlés à l'entrée à ces événements ;
  - `nextEventAt` : le prochain, ou `null` (« No date yet »).
- Tri : `nextEventAt` croissant, null en dernier, puis nom.
- Les lieux avec seulement une demande en attente ne sont pas listés ici (ils sont dans 275). `hasPendingRequest` signale un lieu partenaire qui a une autre demande en attente.

### H.9 Route 281 — GET `/v1/admin/places-used`

« Other places you've used » : lieux hors plateforme issus des événements de l'appelant (`venueId: null`, Phase 4 § R.3).

**Accès :** propriétaire, admin. **Bloqué :** non.

**Réponse 200 :**

```json
{ "items": [ { "venueName": "Les Berges Est", "addressLine1": "Quai de la Rapée", "city": "Paris", "area": "Paris 12e", "googlePlaceId": "ChIJ…", "location": { "lat": 48.84, "lng": 2.37 }, "eventsCount": 2, "lastUsedAt": "2026-09-12T20:00:00.000Z" } ] }
```

Les lieux sont regroupés par `googlePlaceId`, sinon par `venueName + city` normalisés, les plus récents d'abord. Les événements annulés ne sont pas comptés. Le formulaire peut réutiliser un élément pour préremplir « Another place ».

### H.10 Accès inter-partenaires après approbation

Aujourd'hui les routes de porte et de musique sont limitées au partenaire propre de l'événement. Avec `useVenueDoorTeam: true` sur une demande approuvée, l'équipe du partenaire lieu peut travailler sur l'événement.

- Les membres du partenaire lieu ayant `entry` et `eventAccess = all` (ainsi que ses propriétaires et admins) peuvent appeler 182–185 et les autres routes de porte du § K pour cet événement, en envoyant leur propre `X-Organizer-Id` (§ A.2).
- Avec `music` à la place, ils peuvent appeler 176–181 (listes de vote, code du lieu) et lire 108 pour cet événement.
- Ils ne voient jamais l'argent : pas de revenus via les routes 77/90/95 pour l'événement invité. La route 76 est en lecture seule pour eux (`canEdit: false`).
- Ils sont proposés comme candidats au personnel (route 274, `fromHostingVenue: true`).
- L'accès prend fin quand la demande quitte `approved` ou 24 h après la fin de l'événement.

Avec `useVenueDoorTeam: false`, seule l'équipe de l'hôte travaille sur l'événement. Le partenaire lieu le voit toujours dans ses listes (§ G.3) avec les nombres d'entrées contrôlées.

### H.11 EXT route 128 / Phase 4 § D.1 — recherche de lieu dans le panneau de demande

Le panneau cherche les lieux GooSwing avec la route 128 (`GET /v1/venues?q=`, JWT, en ligne). Les résultats affichent « Rooftop bar · Paris 8e · 300 guests ».
- Ajouter `capacity` (int \| null) à la forme `Venue` de la Phase 4 § D.1.
- Ajouter le paramètre `hostable=true`, qui exclut les lieux de l'appelant et les lieux inactifs.

### H.12 Tâche de fond

| Tâche | Fréquence | Effet |
|---|---|---|
| Expiration des demandes d'accueil | toutes les 15 min | Les demandes `pending` dont `startsAt <= now` → `expired` (+ événement `venue_to_choose`). Les demandes approuvées sans événement, 24 h après `endsAt` → `expired`. **Notifie :** `hosting_request.expired` (les deux côtés) |

## I. Lieux et page organisateur

Écrans :
- partenaire lieu : `venues` (liste + ajout), `venue` (vue espace de travail d'une page lieu), `venueEdit` ;
- partenaire organisateur : `orgPage` (vue espace de travail de la page publique de l'organisateur), `orgPageEdit`.

Les pages publiques elles-mêmes (lieu web, organisateur web) sont au **§ C**. Cette section liste les champs qu'elles doivent aussi renvoyer (§ I.11).

**Accès, tout le § I sauf indication contraire d'une route :** propriétaire, admin. Désactivation / réactivation : **propriétaire uniquement** (`403 forbidden_permission`, `details.required: "owner"`).

**Bloqué :** non. Un partenaire en attente remplit la page de son lieu avant la vérification (`newVenue`).

### I.1 Forme — AdminVenue (EXT routes 81 / 83)

Les champs de la Phase 3 et ceux de la Phase 4 § L.2 restent. Élément complet :

```json
{
  "id": "uuid",
  "organizerId": "uuid",
  "name": "Studio Neuf",
  "venueType": "club",
  "priceLevel": 2,
  "capacity": 450,
  "minAge": 18,
  "entryPolicy": "paid_on_event_nights",
  "freeAccess": false,
  "freeForLadies": false,
  "description": "string | null",
  "logoUrl": "string | null",
  "coverImageUrl": "string | null",
  "addressLine1": "12 rue Oberkampf",
  "area": "Paris 11e",
  "postalCode": "75011",
  "city": "Paris",
  "region": "Île-de-France",
  "countryCode": "FR",
  "lat": 48.8645,
  "lng": 2.37,
  "timezone": "Europe/Paris",
  "entranceNote": "Entrance at the back of the courtyard",
  "phone": "+33 1 23 45 67 89",
  "email": "hello@studioneuf.fr",
  "websiteUrl": "https://studioneuf.fr",
  "instagramHandle": "studioneuf",
  "tiktokHandle": null,
  "facebookHandle": null,
  "snapchatHandle": null,
  "youtubeHandle": null,
  "twitterHandle": null,
  "amenities": ["cloakroom", "smoking_area"],
  "tags": [ { "id": "uuid", "label": "Deep house", "slug": "deep-house", "type": "music_style" } ],
  "openingHours": [ { "day": 0, "opens": "23:00", "closes": "05:00" } ],
  "openingHoursNote": null,
  "openingExceptions": [ { "date": "2026-12-24", "closedAllDay": true, "opens": null, "closes": null, "reason": "Private event" } ],
  "openNow": true,
  "closesAt": "2026-11-29T04:00:00.000Z",
  "opensAt": null,
  "refundPolicy": { "kind": "until_48h", "details": null },
  "customPolicies": [ { "title": "Dress code", "description": "Smart casual" } ],
  "googlePlaceId": "ChIJ…",
  "google": { "connected": true, "syncedAt": "2026-11-28T19:40:00.000Z", "lastSyncStatus": "ok" },
  "externalRatings": [ { "source": "google", "average": 4.5, "count": 1180, "syncedAt": "2026-11-28T19:40:00.000Z" } ],
  "rating": { "average": 4.7, "count": 312 },
  "followerCount": 12400,
  "upcomingEventsCount": 9,
  "verificationStatus": "verified",
  "verifiedAt": "2026-11-04T10:00:00.000Z",
  "isActive": true,
  "deactivatedAt": null,
  "createdAt": "2026-10-01T09:00:00.000Z"
}
```

Nouveaux champs :

| Champ | Type | Notes |
|---|---|---|
| `minAge` | `18 \| 21 \| null` | `null` = tous âges |
| `entryPolicy` | `paid_on_event_nights \| depends_on_event \| free` | Sélecteur « Entry ». `freeAccess` devient en lecture seule et dérivé (`= entryPolicy == free`) |
| `coverImageUrl` | string \| null | désormais stocké sur le lieu et modifiable. En lecture, repli sur la couverture du propriétaire (Phase 4 § R.2) |
| `area` | string \| null | Phase 4 § L.2, désormais affiché (« Paris 11e ») |
| `entranceNote` | string \| null | ≤ 200. « Entrance notes » |
| `email` | string \| null | e-mail public |
| `tiktokHandle`, `facebookHandle`, `snapchatHandle`, `youtubeHandle`, `twitterHandle` | string \| null | identifiants sans `@` ni URL, mêmes règles que ceux de l'organisateur (route 67) |
| `tags` | `[Tag]` | les tags propres du lieu (§ I.10). `partyTypes` / `musicStyles` de la forme publique de la Phase 4 § D.1 en sont dérivés |
| `openingExceptions` | tableau | § I.3 |
| `openNow`, `closesAt`, `opensAt` | bool, ISO \| null | calculés comme à la Phase 4 § D.1, avec les règles du § I.3. `opensAt` = la prochaine ouverture quand c'est fermé (« Opens at 18:00 »), `null` si inconnue |
| `refundPolicy` | RefundPolicy \| null | § G.5b. Valeur par défaut pour les événements propres du lieu. `null` = utiliser le `defaultRefundPolicy` du partenaire |
| `customPolicies` | `[{title, description}]` | règlement intérieur (même forme que celui de l'organisateur) |
| `google`, `externalRatings` | objet, tableau | § I.6 |
| `rating` | `{average, count}` \| null | avis GooSwing sur le **lieu** (statistiques de la route 89) |
| `followerCount` | int | les abonnés du **lieu** (routes 133–135), pas ceux de l'organisateur |
| `upcomingEventsCount` | int | événements propres plus événements invités approuvés, `status` ∈ `scheduled, published, live` |
| `verificationStatus`, `verifiedAt` | enum, ISO \| null | vérification par lieu, en lecture seule. Valeurs et processus de revue au § E. Un nouveau lieu démarre à `pending` |
| `isActive`, `deactivatedAt` | bool, ISO \| null | § I.4 |

`venueType` gagne `jazz_bar` (catégorie de la maquette « Jazz bar »). L'application le regroupe sous Bars sur la carte (voir § B).

### I.2 EXT routes 81 / 83 — lecture

- **81** GET `/v1/admin/venues` : les éléments sont des AdminVenue. Elle garde `view=select` (`id, name, city`, plus `isActive`). Nouveau paramètre `includeInactive` (`true` par défaut dans la liste de l'espace de travail, qui affiche un badge « Inactive »). Pour un partenaire organisateur la liste est `[]`.
- **83** GET `/v1/admin/venues/:id` : un AdminVenue.
- **Accès :**
  - propriétaire, admin ;
  - les membres n'ont que `view=select` (pour les sélecteurs) ;
  - la liste des rôles en ligne (`admin` uniquement) doit suivre le § A.3.

### I.3 EXT routes 82 / 84 — créer / modifier un lieu

Nouveaux champs modifiables (82 et 84). Tout ce qui est au § I.1 est modifiable, sauf les champs en lecture seule :
- `openNow`, `closesAt`, `opensAt` ;
- `google`, `externalRatings`, `rating` ;
- `followerCount`, `upcomingEventsCount` ;
- `verificationStatus`, `verifiedAt` ;
- `isActive`, `deactivatedAt` ;
- `freeAccess`, `createdAt`.

| Champ | Règles |
|---|---|
| `tagIds` | uuid[], faisant foi (remplace tout). Tags de type `category`, `party_type`, `music_style`, `extra_service` (§ I.10). Id inconnu → `422 validation_failed` |
| `priceLevel` | entier 1..4 (c'était 1..3 ; la maquette montre € à €€€€, décision B31). Les valeurs existantes sont conservées. L'application et le site public affichent 1..4 |
| `openingHours` | règles de la Phase 4 § D.1 (jour 0..6, `HH:MM`, `closes < opens` = après minuit, plusieurs plages par jour autorisées). Un jour fermé = aucune entrée |
| `openingExceptions` | liste faisant foi, ≤ 60 éléments. Chacun : `date` (locale `YYYY-MM-DD`, aujourd'hui ou plus tard ; les dates passées sont retirées des lectures 7 jours après la date), `closedAllDay` (bool), `opens` / `closes` (`HH:MM`, obligatoires quand `closedAllDay` est false), `reason` (≤ 80, affiché aux clients). Une par date (`422 validation_failed`, `details.reason: "duplicate_date"`) |
| `refundPolicy` | RefundPolicy \| null (§ G.5b) |
| `customPolicies` | ≤ 20 lignes ; `title` ≤ 60 obligatoire, `description` ≤ 500 |
| `minAge`, `entryPolicy`, `entranceNote`, `email`, identifiants sociaux, `coverImageUrl`, `logoUrl`, `area` | comme au § I.1 |
| `venueType` | enum du § D.1 + `jazz_bar` |

**Règles :**
- **82 création :**
  - uniquement les partenaires lieu (Phase 4 § R.2, en ligne) ;
  - la modale « + Add a venue » envoie `name`, `venueType`, `capacity`, et l'adresse choisie avec notre proxy Google (`addressLine1`, `city`, `postalCode`, `countryCode`, `lat`, `lng`, `googlePlaceId`) ;
  - `lat`/`lng` peuvent être `null` : le lieu reste alors hors de la carte jusqu'à ce qu'ils soient renseignés ;
  - le nouveau lieu démarre à `verificationStatus: pending`.
- **Re-vérification :** sur 84, un changement de `name`, `addressLine1`, `postalCode` ou `city` sur un lieu `verified` fixe `verificationStatus: in_review` (la « quick re-check » ; le processus est au § E). Le lieu reste public et en vente pendant la re-vérification. La réponse porte le nouveau statut.
- **`openNow` avec exceptions et événements :**
  1. un événement en cours au lieu (`hasEventNow`) → ouvert, `closesAt` = `endsAt` de cet événement (« Event nights override these hours ») ;
  2. sinon, l'entrée `openingExceptions` du jour, s'il y en a une ;
  3. sinon `openingHours`.
- **Synchro Google :** une synchronisation n'écrase jamais `openingHours` une fois que le partenaire les a modifiés à la main (§ I.6).
- **Lieu inactif :** 84 est autorisée, pour que le partenaire puisse corriger la page avant de le réactiver.

### I.4 Routes 282 / 283 — désactiver / réactiver un lieu

#### Route 282 — POST `/v1/admin/venues/:id/deactivate`

« Type 'Studio Neuf' to confirm ». « Hides the page and stops new bookings. Existing tickets stay valid. »

**Accès :** **propriétaire** du partenaire du lieu. **Bloqué :** non.

**Requête :** `{ "confirmName": "Studio Neuf" }`. Doit être égal au nom du lieu, sans espaces en bordure et insensible à la casse, sinon `422 confirm_name_mismatch`.

**Réponse 200 :** AdminVenue (`isActive: false`, `deactivatedAt`).

**Comportement serveur :**
- Le lieu disparaît de toutes les lectures publiques : listes, carte, recherche. La page publique du lieu répond `404 not_found`.
- Les événements à venir au lieu, propres et invités, cessent d'être vendus (`displayStatus: not_on_sale` ; 145 → `422 sales_paused`, `details.reason: "venue_inactive"`). Ils ne sont pas annulés, et les billets existants, la porte et le contrôle d'entrée continuent de fonctionner.
- Les nouveaux événements et demandes d'accueil pour le lieu sont refusés (`422 venue_inactive`). Les demandes d'accueil entrantes en attente → `declined` avec `reason: other`.
- **Notifie :** `venue.deactivated` (hôtes des événements invités approuvés au lieu).

**Erreurs :** `409 invalid_state` (déjà inactif).

#### Route 283 — POST `/v1/admin/venues/:id/reactivate`

**Accès :** propriétaire. **Bloqué :** non.

**Requête :** pas de corps. **Réponse 200 :** AdminVenue (`isActive: true`).

Annule les effets ci-dessus, sauf les demandes refusées, qui restent refusées. La maquette n'a pas encore de bouton de réactivation (voir § B).

La route 85 DELETE reste inchangée (refusée avec `409` quand des événements utilisent le lieu).

### I.5 Galerie du lieu (par lieu), ordre de la galerie, types d'envoi

La Phase 4 § L.3 utilisait la galerie de l'organisateur comme « photos du lieu ». Un partenaire lieu avec plusieurs lieux a besoin d'une galerie par lieu.

#### Route 284 — GET `/v1/admin/venues/:id/gallery`

**Accès :** propriétaire, admin.

**Réponse 200 :**

```json
{ "items": [ { "id": "uuid", "url": "string", "mediaType": "image", "thumbnailUrl": null, "durationSec": null, "caption": null, "sortOrder": 0 } ] }
```

#### Route 285 — POST `/v1/admin/venues/:id/gallery`

**Accès :** propriétaire, admin.

**Requête :** `{ "url": "string", "mediaType": "image | video", "caption": "string | null" }`. L'`url` vient de la route 115.

**Réponse 201 :** l'élément, ajouté en dernier.

**Limites :** ≤ 30 éléments par lieu (`422 gallery_full`).

#### Route 286 — DELETE `/v1/admin/venues/:id/gallery/:itemId`

**Accès :** propriétaire, admin. **204.**

#### Route 287 — PUT `/v1/admin/venues/:id/gallery/order`

Glisser-déposer pour réordonner.

**Requête :** `{ "itemIds": ["uuid", "uuid"] }`. Doit lister chaque élément de la galerie exactement une fois, sinon `422 validation_failed`.

**Réponse 200 :** la liste réordonnée.

#### Route 288 — PUT `/v1/admin/organizer/gallery/order`

Idem pour la galerie de l'organisateur (routes 68–70), utilisée par `orgPageEdit`. **Accès :** propriétaire, admin. Même corps et mêmes règles.

**Règles :**
- **Médias publics du lieu (route 132 et page lieu du § C) :**
  - source = la galerie du lieu, puis les éléments de galerie des événements passés au lieu ;
  - quand la galerie du lieu est vide, repli sur la galerie organisateur du propriétaire ;
  - migration : pour les partenaires lieu ayant exactement un lieu, copier une fois la galerie de l'organisateur dans la galerie de ce lieu.
- **Temps forts du profil :** la galerie du lieu alimente aussi les temps forts du profil de l'application (« These also feed your profile highlights in the app »). Même source que la route 132.

**EXT route 115** POST `/v1/admin/uploads`, nouvelles valeurs de `kind` :
- `venueLogo` et `venueCover` : images uniquement, ≤ 5 Mo ;
- `venueGallery` : images ≤ 5 Mo, vidéos mp4/mov/webm. La limite vidéo doit correspondre à celle existante de `organizerVideo` (la maquette dit 50 Mo, la Phase 4 § L.3 dit 100 Mo, voir § B) ;
- les vidéos renvoient `thumbnailUrl` et `durationSec`.

### I.6 Google Business Profile et notes externes

`venueEdit` › Contact : « connected · Hours, photos and Google rating sync every day. Last sync 2 h ago », Sync now (« 2 new reviews »), Disconnect.

Les appels à Google sont faits **côté serveur par Odoo** (ou par notre proxy Google pour le compte d'Odoo, voir § B), car la synchronisation est une tâche quotidienne.

#### Route 289 — PUT `/v1/admin/venues/:id/google`

Connecter.

**Accès :** propriétaire, admin. **Bloqué :** non.

**Requête :** `{ "googlePlaceId": "ChIJ…" }`

**Réponse 200 :** `{ "googlePlaceId": "ChIJ…", "connected": true, "syncedAt": "ISO", "externalRatings": [ … ], "newReviews": 0 }`

**Règles :**
- Le serveur vérifie que le lieu existe (`422 google_place_not_found`) et lance aussitôt une première synchronisation.
- Un même lieu Google ne peut pas être connecté à deux lieux GooSwing (`409 google_place_in_use`).
- Remplacer une connexion existante est autorisé.

#### Route 290 — POST `/v1/admin/venues/:id/google/sync`

« Sync now ».

**Accès :** propriétaire, admin.

**Réponse 200 :** `{ "syncedAt": "ISO", "newReviews": 2, "externalRatings": [ … ], "hoursUpdated": false }`

**Erreurs :**
- `409 google_not_connected` ;
- `429 rate_limited` (une fois par 10 min et par lieu) ;
- `502 google_sync_failed` (`google.lastSyncStatus = "failed"`, les valeurs précédentes sont conservées).

#### Route 291 — DELETE `/v1/admin/venues/:id/google`

Déconnecter. **Accès :** propriétaire, admin. **204.**

Remet `google.connected` à zéro et retire l'entrée `google` de `externalRatings`. `googlePlaceId` lui-même est conservé : il sert toujours à dédoublonner le lieu sur la carte (§ D.1).

**Ce que stocke une synchronisation :**
- `externalRatings[source=google]` `{average, count, syncedAt}` ;
- `newReviews` = l'augmentation de `count` depuis la dernière synchronisation ;
- horaires d'ouverture : copiés dans `openingHours` seulement tant que les horaires du lieu n'ont jamais été modifiés à la main (le serveur suit `openingHoursSource: google | manual` ; toute écriture de `openingHours` via 84 le passe à `manual`). `hoursUpdated` indique s'ils ont changé ;
- photos : non importées (conditions de Google ; voir § B).

**Tripadvisor :** il n'y a pas de parcours de connexion dans la maquette. `externalRatings` accepte `source: tripadvisor`, renseigné uniquement par l'équipe GooSwing (back-office), et affiché en lecture seule.

**Forme — ExternalRating :** `{ "source": "google | tripadvisor", "average": 4.5, "count": 1180, "syncedAt": "ISO" }`.

**Tâche :** synchronisation Google, quotidienne, pour chaque lieu connecté et actif.

### I.7 EXT route 86 — GET `/v1/admin/venues/:id/stats`

Statistiques de l'en-tête du lieu : EVENTS, GUESTS, RATING, FOLLOWERS, PAGE VISITS, et la ligne d'équipe.

| Champ | Type | Notes |
|---|---|---|
| `eventCount` | int | existant. Tous les événements du lieu (propres + invités approuvés), hors brouillons et annulés |
| `upcomingEventsCount` | int | nouveau (« 9 upcoming ») |
| `totalAttendees` | int | existant. Billets contrôlés à l'entrée, depuis toujours |
| `rating` | `{average, count}` \| null | nouveau. Avis GooSwing sur le lieu (route 89). Remplace `reviewScore` / `reviewCount` (avis d'événements), qui restent pour les anciennes versions |
| `ratingSources` | `[{source, average, count}]` | nouveau. `goswing` + `externalRatings` (« GooSwing 4.7 · 312, Google 4.5 · 1 180, Tripadvisor 4.0 · 96 ») |
| `ratingAll` | `{average, count}` | nouveau. Le titre « 4.7 · 1 588 reviews » : toutes sources, pondérées par le nombre |
| `followerCount` | int | existant. Désormais les abonnés du **lieu** (routes 133–135) |
| `followerGrowthPct30d` | number \| null | nouveau. (abonnés maintenant − abonnés il y a 30 jours) ÷ abonnés il y a 30 jours × 100, 1 décimale. `null` sans historique |
| `pageViews30d` | int \| null | nouveau. Vues de la page du lieu (app + web) sur les 30 derniers jours. Le comptage vient du § O ; `null` tant qu'il n'existe pas |
| `teamMemberCount` | int | nouveau. Membres actifs dont `eventAccess` vaut `all`, plus les propriétaires (« 6 members ») |
| `staffOnTonightCount` | int | nouveau. Personnes distinctes dans `staff[]` (§ G.17) des événements de ce lieu qui ont lieu ce soir (« 2 door staff on tonight ») |

Aucun périmètre d'équipe par lieu n'est ajouté : le modèle d'équipe reste à l'échelle du partenaire avec un accès par événement (§ A.3 ; voir § B).

### I.8 EXT route 87 — GET `/v1/admin/venues/:id/events`

Page du lieu « LIVE NOW / COMING UP / PAST ». Pour chaque élément, ajouter :
- `displayStatus` ;
- `ticketsSold`, `capacity` ;
- `checkedInCount` ;
- `reviewScore` ;
- `organizerId`, `organizerName` ;
- `isGuestEvent`, `canEdit` ;
- `revenueCents` (`null` pour les événements invités).

Les événements invités avec une demande approuvée sont inclus (Phase 4 § R.3). Les brouillons ne sont inclus que pour les événements propres.

### I.9 Page organisateur : EXT routes 66 / 67, et routes 292–294

**EXT route 66 / 67 — GET / PATCH `/v1/admin/organizer`.**

**Accès :** propriétaire, admin. La lecture du nom et du logo pour les membres passe par les adhésions du § D, pas par 66.

Nouveaux champs (lecture sur 66, modifiables sur 67 sauf mention) :

| Champ | Type | Règles |
|---|---|---|
| `partnerType` | `venue \| organizer` | lecture seule (Phase 4 § R.1) |
| `organizerType` | `collective \| promoter \| artist \| label \| festival \| association \| student_union \| brand \| other \| null` | Sélecteur « Type » (Collective / Promoter / Artist label / Festival / Association / Brand). L'inscription propose aussi Artist / DJ, Student union et Other (§ D.6), donc l'enum est l'union des deux listes |
| `otherCities` | string[] | ≤ 10, chacune ≤ 60, sans doublon de `city`. « Guests in these cities see your events first » : le classement de Découvrir utilise `city` + `otherCities` (→ § C) |
| `audienceMinAge` | `18 \| 21 \| null` | « Usual audience age » |
| `soundcloudHandle` | string \| null | affiché sur `orgPage`. Le formulaire de modification a besoin d'un champ pour lui (voir § B) |
| `residentArtistIds` | uuid[] | ≤ 20, ids d'artistes de la route 172 (écriture). Lu sous la forme `residentArtists: [{id, name, avatarUrl}]`. Proche du line-up, donc P3 |
| `defaultRefundPolicy` | RefundPolicy \| null | § G.5b. « Default rules » : la valeur par défaut des événements du partenaire. Les anciens champs texte `refundPolicy` / `cancellationPolicy` restent lisibles. En écriture, un client qui n'envoie que les anciens textes continue de fonctionner, et le serveur recopie `defaultRefundPolicy.details` dans `refundPolicy` |
| `customPolicies` | existant | règlement intérieur, inchangé |
| `verifiedAt` | ISO \| null | lecture seule |
| `verificationStatus` | enum | lecture seule (§ E) |
| `isActive`, `deactivatedAt` | bool, ISO \| null | lecture seule (route 293) |

**Re-vérification :** renommer un organisateur `verified` fixe `verificationStatus: in_review`, comme pour les lieux (§ I.3).

#### Route 292 — GET `/v1/admin/organizer/stats`

En-tête et statistiques de `orgPage`.

**Accès :** propriétaire, admin. **Bloqué :** non.

**Réponse 200 :**

```json
{
  "eventCount": 43, "upcomingEventsCount": 5, "totalAttendees": 9860,
  "rating": { "average": 4.8, "count": 540 },
  "followerCount": 8920, "followerGrowthPct30d": 3.1, "pageViews30d": 6140,
  "partnerVenueCount": 6, "teamMemberCount": 5, "eventsSinceYear": 2021
}
```

- `rating` : avis sur l'organisateur (Phase 4 § I.3, `/v1/organizers/:id/reviews`).
- `partnerVenueCount` = `kpis.partnerVenues` de la route 280.
- `eventsSinceYear` = `establishedYear`, sinon l'année du premier événement.
- `pageViews30d` : issu du § O, `null` tant qu'il n'existe pas.

La réponse aux avis sur l'organisateur ne fait pas partie de cette section (→ section avis ; l'inventaire § 7 la liste comme MISSING).

#### Route 293 — POST `/v1/admin/organizer/deactivate`

« Type 'Nuit Blanche Collective' to confirm ». « Hides the page and stops new bookings. Existing tickets stay valid. »

**Accès :** **propriétaire**. **Bloqué :** non.

**Requête :** `{ "confirmName": "Nuit Blanche Collective" }` (sinon `422 confirm_name_mismatch`).

**Réponse 200 :** `{ "isActive": false, "deactivatedAt": "ISO" }`.

**Comportement serveur :**
- La page de l'organisateur disparaît des lectures publiques (`404`).
- Tous les événements à venir du partenaire cessent d'être vendus (comme au § I.4) et quittent les listes publiques, mais restent lisibles par id pour les détenteurs de billets.
- Pour un partenaire lieu, tous ses lieux sont aussi désactivés (effets du § I.4).
- Les demandes d'accueil sortantes en attente → `withdrawn`.
- L'espace de travail reste utilisable : porte, réservations, finances.
- **Notifie :** `partner.deactivated` (lieux hôtes des demandes approuvées).

#### Route 294 — POST `/v1/admin/organizer/reactivate`

**Accès :** propriétaire.

Annule les effets. Les lieux désactivés par 293 sont réactivés ; les lieux désactivés un par un avant restent inactifs. Les demandes retirées restent retirées.

### I.10 Tags (tags de lieu, tags d'organisateur, type `audience`)

- **Nouveau type de tag `audience`** (groupe « Audience » de l'organisateur : Students, Afterwork crowd, LGBTQ+ friendly, International).
  - EXT route 73 `GET /v1/admin/tags?type=audience`.
  - EXT route 74 : des tags personnalisés peuvent être créés pour `audience` (≤ 24 caractères, comme les autres).
  - EXT route 127 `/v1/public/tags` : accepte `audience`.
  - La route 72 (tags d'organisateur) l'accepte.
  - Alimenter les 4 valeurs de la maquette.
- **Les tags de lieu** s'écrivent avec `tagIds` sur 82/84 (§ I.3) et se lisent en `tags[]` sur 81/83. Types autorisés : `category`, `party_type`, `music_style`, `extra_service`. Les pastilles « Venue types » de la maquette (Nightclub, Bar, Live music, Rooftop, Lounge, Concert hall) correspondent à des tags `category` ; `venueType` reste la catégorie principale unique (voir § B).
- **`amenities[]` (§ D.1, liste fermée) et tags « Extra services » :** le serveur dérive `amenities[]` des tags `extra_service` du lieu avec une correspondance fixe :
  - `cloakroom` → `cloakroom` ;
  - `smoking-area` → `smoking_area` ;
  - `step-free-access` → `accessible` ;
  - `food` → `food` ;
  - `vip-tables` → `vip_area`.
  Écrire `amenities` directement reste possible pour les anciens clients (voir § B).
- **Tags personnalisés :** « Add your own » utilise la route 74 (en ligne), 24 caractères max.
- **Tags d'événement :** le bug en ligne « partyTypes vide sur chaque événement » (todo F3) doit être corrigé, voir § Q.

### I.11 Ce que les pages publiques doivent aussi renvoyer (→ § C)

Pour que « View as guest » corresponde à l'espace de travail :
- **Lieu public** (§ C, et Phase 4 § D.1 pour l'application) :
  - `minAge`, `entryPolicy`, `entranceNote`, `email`, tous les identifiants sociaux ;
  - `openingExceptions` (30 prochains jours), `opensAt` ;
  - `customPolicies`, `refundPolicy` (effective), `tags[]` ;
  - `externalRatings`, `capacity` ;
  - la galerie du lieu (§ I.5) ;
  - les règles `openNow` du § I.3 ;
  - lieux inactifs → `404`.
- **Organisateur public :** `organizerType`, `otherCities`, `audienceMinAge`, `soundcloudHandle`, `residentArtists`, `defaultRefundPolicy`, et les tags `audience`. Inactif → `404`.

### I.12 Tâches de fond (lieux)

| Tâche | Fréquence | Effet |
|---|---|---|
| Synchronisation Google | quotidienne | § I.6 |
| Nettoyage des exceptions d'ouverture | quotidienne | supprimer les exceptions de plus de 7 jours |
| Instantanés d'abonnés | quotidienne | stocker par jour le nombre d'abonnés des lieux et des organisateurs (pour `followerGrowthPct30d`) |

---

## J. Réservations

Écrans : liste des réservations (`orders`, S_WsBookings), détail d'une réservation (`order`, S_WsOrder). Les deux types de compte.
Non couvert ici : « Message in the app » (Inbox, exclue) ; annulation d'un événement et remboursement de tous les clients (§ G.15, qui réutilise le moteur de remboursement des § J.6 / § P.9).

**Accès pour toute la section** (sauf indication contraire d'une route) : propriétaire, admin. Les routes de lecture 90, 91 aussi : membre avec contrôle d'entrée (événements dans eventAccess), car l'application de porte ouvre une réservation à partir d'un scan.
**Bloqué (§ A.4) :** toute route de J renvoie 403 `partner_not_verified` pour un partenaire non vérifié (la barre latérale affiche ces écrans verrouillés).
**Journal d'activité :** refus, remboursement, réservation manuelle, renvoi et contrôle d'entrée écrivent une entrée dans le journal d'activité de l'équipe (§ F).

### J.0 Modèle de statut des réservations

Le `status` de réservation de la Phase 4 est `awaitingPayment | pending | confirmed | checkedIn | expired | cancelled | refunded`. La Phase 5 ajoute `declined` (le partenaire a refusé une réservation en attente, § J.5). La maquette montre plus d'états que cela, donc le serveur renvoie un **`displayStatus`** dérivé sur chaque réservation (liste et détail) et la liste filtre dessus. Le client ne le dérive jamais.

| `displayStatus` | Règle (la première qui correspond l'emporte) | Libellé de la maquette |
|---|---|---|
| `declined` | `status = declined` | Declined |
| `cancelled` | `status ∈ cancelled, expired` | Cancelled |
| `refunded` | chaque billet payant a `paymentStatus = refunded` | Refunded |
| `refundRequested` | une demande de remboursement ouverte existe (§ P.9) | Refund asked |
| `pendingApproval` | `status = pending` | Pending approval |
| `awaitingPayment` | `status = awaitingPayment` | (non affiché dans la liste par défaut) |
| `checkedIn` | chaque billet valide est contrôlé | Checked in |
| `partlyCheckedIn` | au moins un billet valide, mais pas tous, est contrôlé | Checked in 2/6 |
| `partlyRefunded` | une partie de l'argent est remboursée (`refundedCents > 0`), réservation toujours valide | Confirmed + pastille « partly refunded » |
| `payAtVenue` | `paymentMode = payAtVenue` et au moins un billet `unpaid` | Pay at venue |
| `confirmed` | sinon | Confirmed |

« Billet valide » = billet ni `refunded`, ni `released`, ni annulé.

Les onglets de la liste (filtre `tab` sur la route 90) correspondent à `displayStatus` :

| `tab` | displayStatus inclus |
|---|---|
| `all` (par défaut) | tous sauf `awaitingPayment` |
| `confirmed` | `confirmed`, `partlyRefunded` |
| `checkedIn` | `checkedIn`, `partlyCheckedIn` |
| `payAtVenue` | `payAtVenue` |
| `refunds` | `refundRequested`, `refunded`, `partlyRefunded` |
| `cancelled` | `cancelled`, `declined` |
| `pendingApproval` | `pendingApproval` (le bouton « Pending approval (n) ») |

### Forme — AdminTicket

Utilisée par les routes 91, 315, 185 (EXT § K.2), 321.

```json
{
  "id": "uuid",
  "ticketCode": "GS-9A31-002",
  "ticketTypeId": "uuid",
  "ticketTypeName": "Early bird",
  "option": "single",
  "groupSize": 1,
  "holderName": "Léa M.",
  "holderEmail": "lea@example.com",
  "nameSet": true,
  "chargedPriceCents": 1500,
  "currency": "EUR",
  "paymentStatus": "paid",
  "paidVia": "online",
  "doorMethod": null,
  "dueCents": 0,
  "refundedCents": 0,
  "checkedInAt": "2026-11-28T22:41:00.000Z",
  "checkinId": "uuid",
  "checkedInBy": { "userId": "uuid", "name": "Inès L." },
  "checkinMethod": "qr",
  "cancelledAt": null
}
```

| Champ | Type | Notes |
|---|---|---|
| `option` | enum | `single | duo | student | groupPack | comp`. Les options de tarif (Duo, Student, Group pack) sont définies dans la section du formulaire d'événement ; `comp` = billet gratuit ajouté par le personnel (§ J.4). |
| `groupSize` | int | Invités admis par ce seul billet (billets partagés « 1 per group · up to N guests ») ; 1 sinon. |
| `holderName` | string \| null | `null` = « Name not set » (l'invité n'a pas encore nommé le billet de l'ami). `nameSet` est la même information sous forme de booléen. |
| `holderEmail` | string \| null | Seulement quand le détenteur l'a partagé (même règle de confidentialité qu'au § L.0). |
| `paidVia` | enum \| null | `online | door | null` (null quand non payé ou gratuit). |
| `doorMethod` | enum \| null | `cash | card_terminal` quand `paidVia = door`. |
| `checkinMethod` | enum \| null | `qr | name | manual` (§ K.3). |
| `checkedInBy` | objet \| null | Membre du personnel qui a scanné (utilisateur JWT de la route 182). |

### J.1 EXT route 90 — GET `/v1/admin/orders` (liste)

La liste a besoin de recherche, de filtres multiples, de pagination serveur et de plus de champs par ligne.

**Nouveaux paramètres de requête**

| Param | Type | Notes |
|---|---|---|
| `q` | string | Recherche insensible aux accents sur le nom de l'acheteur, son e-mail, `bookingRef`, le nom du détenteur du billet. |
| `tab` | enum | Voir § J.0. Remplace le `status` brut unique (garder `status` pour le site admin actuel). |
| `ticketTypeIds` | csv d'uuid | N'importe lequel de ces tarifs. Pseudo-valeur `payAtVenue` = réservations avec `paymentMode = payAtVenue`. |
| `sort` | enum | `newest` (par défaut) `| oldest | amount_desc`. |
| `limit`, `cursor` | § A.1 | Quand `limit` est absent, la route continue de renvoyer le tableau complet (le site admin actuel en dépend). Avec `limit`, pagination par curseur. |

`eventId`, `from`, `to`, `paymentStatus` existants restent.

**La réponse** ajoute `nextCursor`, `hasMore` et `total` (nombre correspondant aux filtres, pour « Showing 1–8 of N »).

**Nouveaux champs par élément**

| Champ | Type | Notes |
|---|---|---|
| `bookingRef` | string | « GS-9A36 ». Même valeur que dans les routes côté consommateur (Phase 4 § H.1). |
| `displayStatus` | enum | § J.0 |
| `ticketsTotal` | int | Billets valides de la réservation |
| `ticketsCheckedIn` | int | Pour « Checked in 2/6 » |
| `guestCount` | int | Σ `groupSize` des billets (« Yanis B. + 5 friends ») |
| `isGroup` | bool | `guestCount > 1` et réservé par un seul acheteur |
| `createdBy` | enum | `guest | staff` |
| `isComp` | bool | Chaque billet a `option = comp` (« Team · comp ») |
| `paymentMethod` | enum \| null | `card | apple_pay | google_pay | door_cash | door_card | payment_link | none` |
| `cardLastFour` | string \| null | « 4242 » quand `paymentMethod = card` |
| `paymentLinkSent` | bool | Réservation manuelle en attente d'un paiement en ligne (« Payment link sent ») |
| `refundedCents` | int | Σ remboursements |
| `items[].option` | enum | comme `option` d'AdminTicket (une ligne par tarif + option) |

**Erreurs :** 400 `invalid_parameter` (`tab` inconnu, curseur invalide).

### J.2 Route 310 — GET `/v1/admin/orders/summary`

Indicateurs et compteurs d'onglets de l'en-tête des réservations.

**Accès :** propriétaire, admin. **Bloqué :** oui.
**Requête :** `eventId`, `from`, `to` (par défaut : 30 derniers jours sur `orderedAt`), `ticketTypeIds`. Même sens que la route 90.

**Réponse 200**

```json
{
  "period": { "from": "2026-10-29T00:00:00.000Z", "to": "2026-11-28T00:00:00.000Z" },
  "bookings": 1304,
  "ticketsIssued": 2184,
  "ticketsCheckedIn": 1912,
  "showUpRate": 0.91,
  "payAtVenueUnpaidTickets": 142,
  "groupBookings": 186,
  "avgGroupSize": 4.2,
  "tabCounts": { "all": 1304, "confirmed": 880, "checkedIn": 302, "payAtVenue": 142, "refunds": 17, "cancelled": 9, "pendingApproval": 3 }
}
```

**Règles**
- `ticketsIssued` compte les billets valides (§ J.0) des réservations non annulées. `showUpRate = ticketsCheckedIn / ticketsIssued` sur les billets des événements **terminés** (`null` quand il n'y en a aucun), pour que les événements à venir ne le tirent pas vers le bas.
- `groupBookings` = réservations avec `guestCount > 1`. `avgGroupSize` calculé sur celles-ci (1 décimale, `null` quand 0).
- `tabCounts` ignorent le filtre `tab` (ils étiquettent les onglets).

### J.3 EXT route 91 — GET `/v1/admin/orders/:id` (détail)

Ajouter au détail des Phases 3 / 4 :

```json
{
  "bookingRef": "GS-9A31",
  "displayStatus": "partlyCheckedIn",
  "event": { "id": "uuid", "title": "Deep House Session", "startsAt": "ISO", "doorsOpenAt": "ISO | null", "venueName": "Studio Neuf", "isPartnerVenue": true },
  "buyer": {
    "guestId": "uuid",
    "name": "Yanis B.",
    "email": "yanis@example.com",
    "phoneMasked": "+33 6 •• •• •• 12",
    "visitCount": 4,
    "followsPartner": true
  },
  "tickets": [ "AdminTicket" ],
  "ticketsTotal": 6,
  "ticketsCheckedIn": 2,
  "channel": "app_ios",
  "source": "group",
  "payment": {
    "method": "apple_pay",
    "cardLastFour": null,
    "status": "paid",
    "providerChargeRef": "ch_••••8Q2",
    "refundableUntil": "2026-11-27T23:00:00.000Z"
  },
  "money": {
    "subtotalCents": 9000,
    "serviceFeeCents": 450,
    "processingFeeCents": 405,
    "commissionCents": 0,
    "refundedCents": 0,
    "guestPaidCents": 9450,
    "partnerNetCents": 8595,
    "currency": "EUR"
  },
  "refunds": [ "RefundRecord" ],
  "refundRequest": "RefundRequest | null",
  "timeline": [
    { "type": "checked_in", "at": "ISO", "actorName": "Inès L.", "channel": "door", "detail": "2 guests" },
    { "type": "tickets_shared", "at": "ISO", "actorName": "Yanis B.", "channel": "app", "detail": "5 friends" },
    { "type": "payment_succeeded", "at": "ISO", "actorName": null, "channel": "app", "detail": "Apple Pay" },
    { "type": "created", "at": "ISO", "actorName": "Yanis B.", "channel": "app_ios", "detail": null }
  ]
}
```

| Champ | Notes |
|---|---|
| `event.isPartnerVenue` | vrai quand l'événement est accueilli par un organisateur dans un lieu qu'il ne possède pas (« Studio Neuf (partner venue) »). |
| `buyer.guestId` | Lien vers le profil du CRM Clients (§ L). `null` pour un appelant sans accès aux Clients (membre avec contrôle d'entrée). |
| `buyer.phoneMasked` | Masquage côté serveur, seuls les 2 derniers chiffres sont visibles. Le numéro complet n'est jamais renvoyé par les routes admin. |
| `buyer.visitCount`, `followsPartner` | « 4th night with you · follows Studio Neuf ». Mêmes nombres que le profil du client (§ L.3). |
| `channel` | `app_ios | app_android | web | staff` (capturé à la réservation, § O.4). |
| `source` | Source de la réservation (§ O.4) ou `null` pour les anciennes réservations. |
| `payment.providerChargeRef` | Identifiant de débit du prestataire, masqué sauf les 3 derniers caractères. |
| `payment.refundableUntil` | `doorsOpenAt` (sinon `startsAt`) moins le `effectiveRefundPolicy.windowHours` de l'événement (§ G.5b). `null` quand la fenêtre vaut `null`. Égal à l'heure de réservation ou antérieur quand la politique est « no refunds » (`windowHours = 0` donne toujours l'ouverture des portes ; l'interface affiche « No refunds » pour `kind = none`). |
| `money.processingFeeCents` | Frais de traitement de carte du prestataire pour cette réservation (le partenaire les paie dans la maquette). |
| `money.commissionCents` | Commission GooSwing prélevée sur le partenaire pour cette réservation (décision sur le modèle de frais, § P.0). |
| `money.partnerNetCents` | `subtotalCents − processingFeeCents − commissionCents − refundedCents` (les frais de service du client vont à GooSwing). |
| `timeline[].type` | `created | payment_succeeded | payment_failed | approved | declined | tickets_shared | holder_named | checked_in | checkin_undone | door_payment | refund_requested | refunded | refund_request_declined | tickets_resent | cancelled | released`. Écrit par le serveur à chaque changement d'état ; le plus récent en premier. |

### J.4 Route 311 — POST `/v1/admin/orders` (réservation manuelle)

« + Add a booking » : le personnel ajoute un client (liste d'invités, invitation, réservation par téléphone, réservation payée plus tard par lien).

**Accès :** propriétaire, admin. **Bloqué :** oui. `Idempotency-Key` obligatoire.

**Requête**

```json
{
  "eventId": "uuid",
  "ticketTypeId": "uuid",
  "option": "duo",
  "quantity": 1,
  "guest": { "name": "Inès L.", "email": "ines@example.com", "phone": null },
  "paymentMode": "paymentLink",
  "sendTicketEmail": true
}
```

| Champ | Règles |
|---|---|
| `option` | `single | duo | student | groupPack | comp`. Doit être proposée par le tarif (§ G.8), sinon 422 `option_not_available`. `comp` force un billet gratuit. |
| `quantity` | 1..6 (maquette). Pour un tarif partagé (« 1 per group · up to N guests »), `quantity` compte des billets, chacun admettant `groupSize` personnes. Aussi ≤ au `maxTicketsPerOrder` de l'événement. |
| `guest.name` | obligatoire, 1..80 caractères. `email` ou `phone` obligatoire quand `paymentMode = paymentLink` ou `sendTicketEmail = true`. |
| `paymentMode` | `paymentLink | payAtVenue | free`. `payAtVenue` uniquement quand l'événement a `payAtVenueEnabled` (422 `pay_at_venue_disabled`). `free` transforme chaque billet en `option = comp`, prix 0. |
| `sendTicketEmail` | Envoie les billets (ou le lien de paiement) à `guest.email`. |

**Comportement**
- Prend des places comme une réservation normale ; ignore la fenêtre de vente du tarif (le personnel peut ajouter après la fin des ventes) mais pas la capacité : 422 `sold_out`. Un tarif désactivé (complet, « opens after Phase 2 ») → 422 `ticket_type_unavailable` avec `details.reason`.
- Ignore le mode d'approbation de l'événement : les réservations du personnel sont `confirmed` tout de suite (`free`, `payAtVenue`) ou `awaitingPayment` (`paymentLink`).
- `paymentLink` : le serveur crée un lien de paiement chez le prestataire pour la réservation (Stripe Payment Link / Checkout Session, `expiresAt` = début de l'événement). Payée via le webhook (route 150) → billets `paid`, réservation `confirmed`. Exige que le compte de versement du partenaire soit actif (422 `payouts_not_set_up`, § P.6) et que le prestataire soit en service (422 `provider_unavailable`).
- Réservation `createdBy = staff`, `channel = staff`, `source = staff`. Profil client (§ L) retrouvé ou créé par e-mail/téléphone.
- Refuse un client banni : 403 `guest_banned` (§ L.6).

**Mode test (§ A.9) :** `paymentLink` renvoie `422 payments_disabled` ; `paymentLinkUrl` vaut toujours `null`.

**Réponse 201 :** le détail du § J.3, plus `paymentLinkUrl` (string | null).

**Notifie :** `booking.created` (fil du partenaire, pas pour les invitations) ; e-mail au client `guest.tickets_issued` ou `guest.payment_link` quand `sendTicketEmail`.
**Erreurs :** 404 événement/tarif, 422 `sold_out`, 422 `ticket_type_unavailable`, 422 `option_not_available`, 422 `pay_at_venue_disabled`, 422 `max_per_order`, 422 `payouts_not_set_up`, 422 `provider_unavailable`, 403 `guest_banned`, 409 `event_ended`.

### J.5 Route 312 — POST `/v1/admin/orders/:id/decline`

Refuser une réservation en attente d'approbation manuelle. (Approuver reste la route 92 `{status: "confirmed"}`.)

**Accès :** propriétaire, admin. **Bloqué :** oui.

**Requête** `{ "reason": "event_full", "message": "string | null" }`
`reason` ∈ `event_full | guest_list_closed | group_too_large | other` ; `message` ≤ 500 caractères, envoyé au client.

**Comportement :** uniquement quand `status = pending` (sinon 409 `invalid_state` avec `details.status`). Fixe `status = declined`, libère les places, rembourse intégralement chaque billet payé via le moteur de remboursement (§ J.6, motif `declined`, frais de service du client **inclus** puisque le client n'a rien reçu), libère les billets impayés.
**Réponse 200 :** détail du § J.3.
**Notifie :** client `guest.booking_declined` (push + e-mail avec le libellé du motif et le message).
**EXT route 92 :** l'approbation (`pending → confirmed`) notifie désormais le client `guest.booking_approved`. 92 continue de refuser `declined` (utiliser 312).

### Forme — RefundRecord

```json
{
  "id": "uuid",
  "kind": "partial",
  "amountCents": 1000,
  "currency": "EUR",
  "ticketIds": [],
  "reason": "guest_request",
  "method": "original_payment",
  "status": "succeeded",
  "createdAt": "ISO",
  "createdBy": { "userId": "uuid", "name": "Mehdi L." },
  "refundRequestId": "uuid | null"
}
```

`kind` ∈ `full | tickets | partial` ; `reason` ∈ `guest_request | event_changed | duplicate | declined | event_cancelled | ban | dispute | other` ; `method` ∈ `original_payment | cash | none` (`none` = billets impayés simplement annulés) ; `status` ∈ `pending | succeeded | failed`.

### J.6 Route 313 — POST `/v1/admin/orders/:id/refunds`

Modale de remboursement du détail d'une réservation (total ou partiel), aussi utilisée par les demandes de remboursement des Finances (§ P.9) et en interne par le refus / le bannissement / l'annulation d'événement. C'est **le moteur de remboursement** : une seule implémentation pour tous les remboursements.

**Accès :** propriétaire, admin. **Bloqué :** oui. `Idempotency-Key` obligatoire.

**Requête**

```json
{ "kind": "tickets", "ticketIds": ["uuid"], "amountCents": null, "reason": "guest_request", "note": "string | null", "notifyGuest": true }
```

| `kind` | Effet |
|---|---|
| `full` | Chaque billet valide est remboursé et invalidé. Montant = Σ des prix facturés encore remboursables. |
| `tickets` | Les billets listés sont remboursés et invalidés. Montant = Σ de leurs prix facturés ; un `amountCents` optionnel inférieur rembourse moins (billets tout de même invalidés). |
| `partial` | Geste commercial de `amountCents` (obligatoire, > 0). **Les billets restent valides.** |

**Règles**
- Plafond du montant : Σ payé − Σ déjà remboursé (422 `amount_too_high` avec `details.maxCents`). Les frais de service du client ne sont **pas** remboursés (maquette : « fees are not returned ») sauf pour `reason ∈ declined, event_cancelled` (décision au § B).
- Acheminement de l'argent par billet payé : payé en ligne ou par carte à la porte → remboursement chez le prestataire sur le moyen de paiement d'origine ; payé en espèces à la porte → enregistré comme `method: cash` (le lieu rend l'argent ; apparaît dans le rapprochement de la porte, § P.11) ; impayé / gratuit → `method: none`, billet invalidé.
- Billets invalidés : `paymentStatus = refunded` (ou `released` si impayé), place remise en stock ; la route 182 répond alors 410 avec `details.reason: "refunded"`.
- Le `status` de la réservation passe à `refunded` quand il ne reste aucun billet valide. Grand livre : une ligne `refund` (forme LedgerLine, § P) par remboursement ; la commission sur les ventes en ligne remboursées est annulée ; les frais de traitement du prestataire ne sont pas rendus par le prestataire et restent comme ligne de frais (décision au § B).
- Avec des débits et transferts séparés (§ P.0), un remboursement après le transfert au partenaire annule d'autant ce transfert ; si le solde du partenaire est insuffisant, le montant devient « dû » et est compensé (§ P.15).
- Une demande de remboursement ouverte sur la réservation est clôturée comme `approved` par cet appel.
- **Mode test (§ A.9) :** chaque remboursement utilise `method: "none"`, est `succeeded` immédiatement et n'écrit aucune ligne de grand livre ; les billets sont annulés comme ci-dessus.
- Les remboursements chez le prestataire sont asynchrones : `status: pending` jusqu'au webhook `charge.refunded` / `refund.updated` (route 150) → `succeeded | failed`. Échec → notification `refund.failed` au partenaire.

**Réponse 201 :** `RefundRecord` + le `displayStatus` mis à jour.
**Notifie :** client `guest.refunded` quand `notifyGuest` (montant, billets, note) ; partenaire `refund.failed` en cas d'échec.
**Erreurs :** 404, 409 `invalid_state` (réservation annulée/refusée sans rien à rembourser), 422 `amount_too_high`, 422 `ticket_not_in_booking`, 422 `ticket_already_refunded`, 422 `provider_unavailable` (paiement en ligne et prestataire hors service).

### J.7 Route 314 — POST `/v1/admin/orders/:id/resend-tickets`

**Accès :** propriétaire, admin. **Bloqué :** oui.
**Requête** `{ "ticketIds": ["uuid"] }` (optionnelle ; par défaut tous les billets valides). Renvoie l'e-mail du billet (QR) à l'e-mail du détenteur de chaque billet, ou à celui de l'acheteur quand le détenteur n'en a pas. Les billets à payer sur place impayés sont inclus (ils portent un QR, Phase 4 § H.1).
**Limite de débit :** 3 appels par réservation et par heure → 429 `rate_limited`.
**Réponse 202** `{ "sentTo": ["yanis@example.com"] }` (masqué si l'e-mail n'est pas partagé avec le partenaire).
**Notifie :** client `guest.tickets_issued`. Entrée de chronologie `tickets_resent`.
**Erreurs :** 404, 409 `invalid_state` (aucun billet valide), 422 `no_email` (personne à qui envoyer).

### J.8 Route 315 — POST `/v1/admin/checkins/batch`

« Check in all (N) » sur le détail d'une réservation et la modale de contrôle de groupe à la porte.

**Accès :** propriétaire, admin, membre avec contrôle d'entrée (événements dans eventAccess). **Bloqué :** oui.

**Requête**

```json
{ "eventId": "uuid", "ticketIds": ["uuid", "uuid"], "conditionChecked": true, "method": "name" }
```

**Comportement :** exécute la logique de la route 182 pour chaque billet (mêmes vérifications, mêmes lignes de journal de scan, § K.3), dans une transaction par billet (un échec ne bloque pas les autres). `conditionChecked` doit valoir `true` quand le tarif d'un billet a une condition d'entrée (entrée horaire, carte étudiante, duo) → sinon 422 `condition_not_confirmed`. `method` vaut `name` par défaut.

**Réponse 200**

```json
{
  "results": [
    { "ticketId": "uuid", "result": "checked_in", "checkinId": "uuid", "checkedInAt": "ISO", "error": null },
    { "ticketId": "uuid", "result": "error", "checkinId": null, "checkedInAt": null, "error": { "code": "already_checked_in", "checkedInAt": "ISO" } }
  ],
  "reservation": { "id": "uuid", "ticketsTotal": 6, "ticketsCheckedIn": 4 }
}
```

`result` par billet ∈ `checked_in | payment_due | banned | error` (mêmes sens que la route 182, § K.3). 20 billets max (422 `too_many`). Tous les billets doivent appartenir à `eventId` (sinon cet élément → `error.code = wrong_event`).

### J.9 Export — kind `bookings` (§ A.5)

`POST /v1/admin/exports { "kind": "bookings", "format": "csv | xlsx", "filters": { "eventId", "from", "to", "tab", "ticketTypeIds", "q" }, "columns": [...] }`
Colonnes (toutes par défaut) : `bookingRef, guestName, guestEmail, eventTitle, eventStartsAt, tickets` (« 2 × Entry + 2 drinks · Duo »), `amountCents` (formaté comme un montant dans le fichier), `currency, paymentMethod, displayStatus, orderedAt, checkedInAt` (premier contrôle d'entrée de la réservation). Les périodes prédéfinies de la modale (Last 30 days, This month, Last month, All time) sont envoyées en `from`/`to`. Accès comme la route 90 (propriétaire, admin). Les e-mails de clients non partagés avec le partenaire restent vides.

---

## K. Contrôle d'entrée et porte

Écran : Check-in & door (`checkin`, S_WsAttendees). Le scan lui-même se fait dans l'application mobile de porte avec les mêmes routes.
**Accès pour toute la section** (sauf indication contraire d'une route) : propriétaire, admin, membre avec contrôle d'entrée (événements dans eventAccess).
**Bloqué :** oui pour chaque route (403 `partner_not_verified`).
**En direct :** la liste d'invités, le résumé de la porte, le journal de scan et les statistiques de la porte sont interrogés toutes les 5–10 s tant que l'écran est ouvert. Les routes 185, 316, 317, 318 et 321 doivent renvoyer un `ETag` et répondre `304` à `If-None-Match` (modèle de la Phase 4 § A.5).

Utilise (en ligne, inchangé) : 183 DELETE `/v1/admin/checkins/:checkinId` (annulation ; doit aussi écrire une ligne de journal de scan `undone`), 180 GET `/v1/admin/events/:id/venue-code`, 181 POST `/v1/admin/events/:id/venue-code/rotate` (QR à l'écran / affiche ; accès : propriétaire, admin, membre avec music ; le PDF de l'affiche est généré par le site web). La rotation du code du lieu reste la tâche de la Phase 4.

### K.1 EXT route 94 — GET `/v1/admin/attendees/checkin-summary` (carte « Check-ins by event »)

La route 94 compte des **réservations** ; la maquette compte des **billets**. Ajouter par élément :

| Champ | Type | Notes |
|---|---|---|
| `startsAt`, `doorsOpenAt` | ISO | |
| `heroImageUrl` | string \| null | |
| `ticketsSold` | int | Billets valides (§ J.0) |
| `ticketsCheckedIn` | int | |
| `capacity` | int \| null | Σ des capacités des tarifs, `null` si un tarif est illimité |

Nouvelle requête `from`, `to` (événements chevauchant la fenêtre, Phase 4 § A.3) et `liveAt`, pour que la carte liste ce soir + les prochains événements.

### K.2 EXT route 185 — GET `/v1/admin/events/:id/guests` (liste d'invités de la porte)

**Nouveaux paramètres de requête :** `ticketTypeIds` (csv), `status` ajoute `guest_list` (tarifs marqués liste d'invités / liste gratuite) et `cancelled` (billets remboursés, libérés, annulés ; masqués des autres statuts). `q` correspond aussi à l'**e-mail** du détenteur et de l'acheteur.

**Valeurs de `status` (définitives, 1.35.0) :** `checkedIn | notCheckedIn | paid | unpaid | free | released | refunded | guest_list | cancelled`. Alias acceptés : `checked_in`, `not_checked_in`, `guestList`. Toute autre valeur renvoie `400 invalid_parameter` avec `details.field = "status"`.

**Les éléments** deviennent des `AdminTicket` (§ J) plus :

| Champ | Type | Notes |
|---|---|---|
| `reservationId`, `bookingRef` | | déjà présents (suivi A3) |
| `buyerName` | string | |
| `reservationTickets` | int | « Group · 3 tickets » |
| `reservationCheckedIn` | int | « 2 of 3 in » |
| `flags` | string[] | `fast_track | check_student_id | duo_together | valid_before` |
| `validBefore` | ISO \| null | Condition d'entrée horaire du tarif (« VALID BEFORE 00:30 ») |
| `isGuestList` | bool | Le tarif est une liste d'invités |
| `isBanned` | bool | Détenteur ou acheteur banni par ce partenaire (§ L.6). Visible aussi des membres avec contrôle d'entrée (sécurité de la porte). |
| `guestId` | uuid \| null | Lien « Open guest profile » ; `null` pour les membres sans accès aux Clients. |
| `currency` | string | Manquant aujourd'hui (suivi A9). |

**La réponse** ajoute `counts { all, checkedIn, notCheckedIn, unpaid, guestList, cancelled }` calculés sans le filtre `status` (compteurs des pastilles), et `total`.
Les drapeaux de tarif (`fast_track`, options étudiant/duo, `validBefore`) sont des champs de tarif de la section du formulaire d'événement ; cette route ne fait que les lire.

### K.3 EXT route 182 — POST `/v1/admin/checkins` (scan)

| Changement | Détail |
|---|---|
| Nouvelle variante d'entrée | `{ "eventId", "ticketId" }` — contrôle par nom depuis la liste d'invités (aucun code saisi). |
| Nouvelle entrée `method` | `qr | name | manual` (optionnelle ; par défaut `qr` pour `qrValue`, `manual` pour `ticketCode`, `name` pour `ticketId`). Stockée sur le contrôle d'entrée. |
| Personnel | Le contrôle d'entrée stocke l'utilisateur JWT comme `checkedInBy`. |
| Nouveau `result: "banned"` | Quand le détenteur du billet (utilisateur de l'application ou e-mail du détenteur) ou l'acheteur est banni par le partenaire de l'événement (§ L.6) et que le bannissement est actif. **200**, billet **non** contrôlé. Le corps ajoute `ban { until, reasonLabel }`. `reasonLabel` est la catégorie du motif (« Aggressive behaviour »), jamais la note interne. L'application de porte affiche « DO NOT LET IN · name · Banned until … ». |
| Ordre des vérifications | code inconnu → mauvais événement → invalidé (`410`, `details.reason: released | refunded | cancelled`) → banni → déjà contrôlé → paiement dû → contrôlé. |
| Journal de scan | **Chaque** tentative, erreurs comprises, écrit une ligne dans un journal de scan (`ticket_scan_attempts`) : `at, eventId, result, ticketId|null, rawCode (tronqué à 64 caractères), staffUserId, method, otherEventId|null`. L'annulation (183) écrit `undone`. |

`result` ∈ `checked_in | payment_due | banned` (200) ; erreurs inchangées.

### K.4 EXT route 184 — POST `/v1/admin/tickets/:ticketId/collect-payment`

- Stocker `collectedByUserId` (utilisateur JWT) et `collectedAt` ; l'onglet des paiements à la porte et le rapprochement des Finances regroupent par ces champs.
- Refuser un mode de paiement à la porte désactivé dans les réglages Finances (§ P.8) : 422 `door_method_disabled` avec `details.method`.
- `card_terminal` avec GooSwing Tap to Pay a besoin du prestataire : le billet n'est marqué payé que depuis le webhook du prestataire (route 150) quand l'application a pris le paiement par carte via Stripe Terminal ; un terminal de carte externe du lieu est enregistré comme `card_terminal` avec `details.external: true` (décision au § B).
- Écrit une ligne de journal de scan `paid_at_door` quand `checkInAfterPayment = true`.

### K.5 Route 316 — GET `/v1/admin/events/:id/door-summary`

Ligne d'indicateurs de l'écran de contrôle d'entrée.

**Réponse 200**

```json
{
  "eventId": "uuid",
  "doorsOpenAt": "ISO | null",
  "releaseAt": "ISO",
  "isOpen": true,
  "ticketsSold": 268,
  "capacity": 440,
  "checkedIn": 146,
  "unpaidTickets": 18,
  "dueCents": 32400,
  "cancelledTickets": 4,
  "refundedCents": 7200,
  "waitlistCount": 12,
  "guestListCount": 22,
  "currency": "EUR"
}
```

**Règles :** les nombres sont des billets (§ J.0). `releaseAt` = heure de libération des billets à payer sur place (Phase 4 § G.6). `isOpen` = maintenant ≥ `doorsOpenAt` (sinon l'interface affiche « Doors not open yet »). `waitlistCount` = personnes sur la liste d'attente de l'événement (`null` quand l'événement n'a pas de liste d'attente ; la liste d'attente elle-même relève du § G). `ETag` obligatoire.

### K.6 Route 317 — GET `/v1/admin/events/:id/scan-log`

Onglet « Check-in log ». Liste par curseur, du plus récent au plus ancien. `ETag` obligatoire.

```json
{
  "items": [
    {
      "id": "uuid",
      "at": "2026-11-28T23:41:00.000Z",
      "result": "wrong_event",
      "ticketId": "uuid | null",
      "ticketCode": "GS-9A31-002 | null",
      "holderName": "Sofia M. | null",
      "ticketTypeName": "Entrée standard | null",
      "otherEventTitle": "Soirée Jazz Live | null",
      "staff": { "userId": "uuid", "name": "Tom L." },
      "method": "qr"
    }
  ],
  "nextCursor": null,
  "hasMore": false
}
```

`result` ∈ `valid | paid_at_door | already_checked_in | wrong_event | invalid | released | refunded | banned | undone`. `invalid` = code inconnu (aucun champ de billet). Requête : `result` (csv), `staffUserId`.

### K.7 Route 318 — GET `/v1/admin/events/:id/door-stats`

Onglet « Door stats » (badge LIVE) et approfondissement Analytics « arrivals by hour ».

**Requête :** `bucketMin` ∈ 15, 30 (par défaut), 60.

```json
{
  "arrivals": [ { "from": "2026-11-28T22:00:00.000Z", "count": 8 } ],
  "peak": { "from": "2026-11-28T23:30:00.000Z", "count": 31 },
  "byTicketType": [ { "ticketTypeId": "uuid", "name": "Entry before 00:30", "checkedIn": 38, "sold": 60, "capacity": 60, "soldOut": true } ],
  "showUpRate": 0.54
}
```

Les tranches vont de `doorsOpenAt` (ou `startsAt`) à `endsAt`, en UTC (le client les étiquette en heure locale). Les nombres sont les premiers contrôles d'entrée par billet (contrôles annulés retirés). `showUpRate = checkedIn / ticketsSold`. `ETag` obligatoire.

### K.8 Route 319 — GET `/v1/admin/events/:id/door-payments`

Onglet « Door payments ».

```json
{
  "byStaff": [ { "staff": { "userId": "uuid", "name": "Karim B." }, "cardCents": 7200, "cashCents": 3600, "totalCents": 10800, "cashCount": { "countedCents": 3600, "gapCents": 0, "countedBy": "Mehdi L.", "countedAt": "ISO" } } ],
  "totals": { "cardCents": 19800, "cashCents": 14400, "totalCents": 34200 },
  "unpaidTickets": 6,
  "dueCents": 10800,
  "releaseAt": "ISO",
  "currency": "EUR"
}
```

Construit à partir des enregistrements de la route 184 (`collectedByUserId`) et des comptages d'espèces (§ K.9). Les remboursements en espèces à la porte (§ J.6, `method: cash`) sont déduits du `cashCents` du membre du personnel qui les a enregistrés. `cashCount` vaut `null` tant que ce n'est pas compté. L'indicateur « To pay at the door » (316) et « Still to collect » ici utilisent les mêmes nombres (corrige l'incohérence de la maquette).

### K.9 Route 320 — PUT `/v1/admin/events/:id/door-cash-counts`

« Mark cash as counted » (écran de contrôle d'entrée) et le rapprochement de la porte des Finances (§ P.11) écrivent ici.

**Accès :** propriétaire, admin. **Bloqué :** oui.

**Requête**

```json
{ "counts": [ { "staffUserId": "uuid", "countedCents": 3600 } ], "note": "string | null" }
```

**Comportement :** un enregistrement par (événement, membre du personnel) portant les espèces enregistrées par la route 184. `recordedCents` est calculé par le serveur (jamais envoyé). `gapCents = countedCents − recordedCents`. Statut `matched` quand l'écart vaut 0, sinon `gap`. Renvoyer remplace le comptage (ligne d'audit conservée). Autorisé une fois l'événement commencé ; un membre du personnel sans espèces enregistrées → 422 `nothing_to_count`.
**Réponse 200 :** `{ "items": [ { "staffUserId", "staffName", "recordedCents", "countedCents", "gapCents", "status": "matched | gap", "countedBy", "countedAt", "note" } ], "currency": "EUR" }`
**Notifie :** `door.cash_gap` quand un écart ≠ 0 (propriétaires/admins).

### K.10 Route 321 — GET `/v1/admin/door/guests`

Option du sélecteur d'événement « All events tonight » : une seule liste d'invités pour les événements en cours.

**Requête :** `liveAt` (obligatoire, Phase 4 § A.3), `q`, `status`, `limit`, `cursor`. Événements où `doorsOpenAt (ou startsAt) − 2 h ≤ liveAt < endsAt`, limités à l'eventAccess de l'appelant.
**Réponse :** éléments de la route 185 + `eventId`, `eventTitle` ; `counts` comme au § K.2 ; `events [{id, title}]` utilisés. `ETag` obligatoire.

### K.11 Export — kind `door_guests` (§ A.5)

Export CSV de l'écran de contrôle d'entrée et de l'événement « ⋯ → Download guest list » (PDF).
`{ "kind": "door_guests", "format": "csv | xlsx | pdf", "filters": { "eventId" (required), "status", "ticketTypeIds" }, "columns": [...] }`
Colonnes : `holderName, holderEmail, buyerName, bookingRef, ticketCode, ticketTypeName, paymentStatus, dueCents, checkedInAt, checkedInBy`. Le PDF est une liste de porte imprimable triée par nom du détenteur avec une case à cocher vide par ligne. Accès : propriétaire, admin, membre avec contrôle d'entrée (eventAccess). Les e-mails non partagés restent vides.

---

## L. CRM Clients

Écran : Guests (`guests`, S_WsGuests). « Everyone who booked, checked in, follows {partner} or joined your group. One profile per person, across all your events. » Aucun backend n'existe aujourd'hui.
**Accès pour toute la section :** propriétaire, admin (maquette : « Only Owners and Admins see this page »). Exception : le drapeau `isBanned` et le résultat de bannissement à la porte (§ K) sont visibles des membres avec contrôle d'entrée.
**Bloqué :** oui (403 `partner_not_verified`).
**Journal d'activité :** les changements de tags, les notes, le bannissement, la levée, l'export et l'effacement écrivent une entrée dans le journal d'activité de l'équipe.

### L.0 Identité des clients et règles de confidentialité

- **Clé de profil :** un profil client par (partenaire, personne). Une personne est l'utilisateur GooSwing (`userId`) quand il est connu, sinon un e-mail normalisé, sinon un téléphone normalisé (réservations du personnel, § J.4). Quand un utilisateur réserve plus tard avec un e-mail déjà connu, les deux profils sont fusionnés.
- **Qui apparaît :** les acheteurs et les détenteurs nommés de billets des événements du partenaire (tout statut sauf `awaitingPayment`/`expired`), les abonnés du partenaire (abonnements à l'organisateur et abonnements à ses lieux), et les membres du groupe (Communauté, exclue : seul le drapeau `groupMember` est calculé si la donnée existe).
- **Contact visible :** `email` est l'e-mail donné par la personne lors d'une réservation chez ce partenaire (facturation ou détenteur). Il vaut `null` pour les personnes connues seulement comme abonnés ou membres du groupe, et pour les clients effacés. Le téléphone n'est jamais listé (masqué sur la réservation uniquement, § J.3). Nom affiché = nom de la réservation, sinon le nom d'affichage de l'application réduit à « Prénom N. ».
- **Agrégats** (`visitsCount`, `lastVisitAt`, `totalSpentCents`) calculés à partir des seules réservations du partenaire. Une « visite » = un événement pour lequel le client avait au moins un billet contrôlé à l'entrée (ou, pour les événements passés sans contrôle à la porte, une réservation confirmée — même repli qu'en Phase 4 N.7).
- **Conservation :** une tâche quotidienne efface (règles du § L.8) chaque profil dont la dernière visite (ou dernière réservation, ou fin d'abonnement) est plus ancienne que `[RETENTION PERIOD]` (durée de conservation). Les données comptables restent (anonymisées).
- **Règle des notes** (texte d'aide) : factuelles, sans donnée sensible. Le serveur ne peut pas juger le contenu ; il impose la longueur et conserve une piste d'audit auteur + horodatage.

### L.1 Tags : calculés et manuels (décision)

La spécification demande **les deux**. Décision prise ici :

| Tag | Nature | Règle |
|---|---|---|
| `regular` | calculé | ≥ 3 visites sur les 6 derniers mois |
| `new` | calculé | première visite dans les 30 derniers jours |
| `notBack` | calculé | dernière visite il y a plus de 6 mois |
| `banned` | calculé | bannissement actif (§ L.6) |
| `vip` | manuel | défini par le personnel |
| `groupLeader` | manuel | défini par le personnel (pastille « Group leader » de la maquette) |

Les tags calculés sont recalculés chaque nuit et à chaque contrôle d'entrée/réservation du client ; le personnel **ne peut pas** les basculer (l'interface les montre comme des pastilles en lecture seule). Les tags manuels forment une liste fermée (pas de tags libres dans la maquette). Chaque tag dans les réponses : `{ "key": "vip", "kind": "manual" }`.

### Forme — GuestListItem

```json
{
  "guestId": "uuid",
  "displayName": "Moon R.",
  "initials": "MR",
  "email": "moon@example.com",
  "relation": { "follows": true, "groupMember": true, "bookingsCount": 31 },
  "tags": [ { "key": "regular", "kind": "computed" }, { "key": "vip", "kind": "manual" } ],
  "visitsCount": 24,
  "lastVisitAt": "ISO | null",
  "totalSpentCents": 124000,
  "currency": "EUR",
  "isBanned": false
}
```

`relation.bookingsCount` alimente la ligne affichée quand l'e-mail est masqué (« Booked twice »). `totalSpentCents` = Σ payé − remboursements sur les réservations du partenaire dont le client est l'acheteur.

### L.2 Route 322 — GET `/v1/admin/guests`

**Requête :** `q` (nom ou e-mail, insensible aux accents), `segment` ∈ `all | regular | vip | new | notBack | banned` (par défaut `all`), `eventId` (« Event attended »), `sort` ∈ `lastVisit` (par défaut) `| visits | spent | name`, `limit`, `cursor`.
**Réponse 200 :** `{ "items": [GuestListItem], "total": 11480, "nextCursor", "hasMore" }`.
**Erreurs :** 400 `invalid_parameter`.

### L.3 Route 323 — GET `/v1/admin/guests/summary`

Indicateurs et compteurs de segments.

```json
{ "total": 11480, "regulars": 1120, "vip": 38, "new30d": 920, "notBack": 2900, "banned": 4 }
```

`total` = profils ayant au moins une réservation ou un contrôle d'entrée (« Booked or checked in ») ; les abonnés sans réservation sont listés sous `all` mais pas comptés dans l'indicateur (ils n'ont aucune visite). Mis en cache, peut avoir jusqu'à 1 h de retard.

### L.4 Route 324 — GET `/v1/admin/guests/:guestId`

Panneau latéral du profil.

```json
{
  "...": "GuestListItem fields",
  "avgRatingGiven": 4.9,
  "visits": [ { "reservationId": "uuid", "bookingRef": "GS-9A36", "eventId": "uuid", "eventTitle": "Deep House Session", "startsAt": "ISO", "ticketSummary": "General × 2", "amountCents": 4800, "currency": "EUR" } ],
  "review": { "id": "uuid", "targetType": "event", "rating": 5, "comment": "Best sound in the 11e…", "eventTitle": "Deep House Session", "createdAt": "ISO" },
  "notes": [ { "id": "uuid", "text": "Likes the table near the booth.", "author": { "userId": "uuid", "name": "Inès R." }, "createdAt": "ISO" } ],
  "ban": { "reason": "aggressive", "until": "2027-02-08T00:00:00.000Z", "note": "string | null", "bannedBy": { "userId": "uuid", "name": "Mehdi L." }, "createdAt": "ISO" }
}
```

`visits` du plus récent au plus ancien, 50 max (le panneau n'en montre que quelques-unes). `review` = le dernier avis du client sur ce partenaire (événement, lieu ou organisateur), `null` s'il n'y en a pas. `ban` vaut `null` quand aucun n'est actif. `avgRatingGiven` sur les avis du client concernant ce partenaire.
**Erreurs :** 404 (client inconnu ou effacé).

### L.5 Routes 325–327 — tags et notes

- **325** PUT `/v1/admin/guests/:guestId/tags` — corps `{ "manualTags": ["vip", "groupLeader"] }` remplace les tags manuels. Clé inconnue ou calculée → 422 `invalid_tag`. **200** `{ "tags": [...] }`.
- **326** POST `/v1/admin/guests/:guestId/notes` — corps `{ "text": "…" }` (1..500 caractères, sans espaces en bordure). Auteur = utilisateur JWT. **201** note. 100 notes max par client (422 `too_many`).
- **327** DELETE `/v1/admin/guests/:guestId/notes/:noteId` — propriétaire, admin (n'importe quelle note ; nécessaire pour corriger des erreurs factuelles). **204**.

### L.6 Routes 328–329 — bannissement à la porte

- **328** PUT `/v1/admin/guests/:guestId/ban`

```json
{ "reason": "aggressive", "durationMonths": 3, "note": "Pushed door staff on 28 Nov, 01:10." }
```

| Champ | Règles |
|---|---|
| `reason` | `aggressive | harassment | fake_id | ticket_fraud | other` (obligatoire) |
| `durationMonths` | 1, 3, 6 ou 12 (12 mois maximum, règle de la maquette). Plus de 12 → 422 `ban_too_long` ; toute autre valeur → 400 `invalid_parameter`. |
| `note` | obligatoire, 1..500 caractères, « facts only ». Réservée à l'équipe. |

**Comportement**
- `until = now + durationMonths`. Renvoyer remplace le bannissement actif (nouveau `until` compté à partir de maintenant, toujours ≤ 12 mois).
- Portée : les événements du partenaire qui bannit, et les événements tenus dans des lieux dont le partenaire est propriétaire (décision au § B).
- Effets : (1) les nouvelles réservations de cette personne pour ces événements → 403 `guest_banned` sur la route 145 (blocage), Phase 2 L.1 / Phase 4 G.4 (réservation) et la route 311 ; (2) les réservations futures de la personne pour ces événements sont remboursées intégralement via le moteur de remboursement (§ J.6, `reason: ban`, frais de service inclus) et annulées ; (3) la route 182 répond `result: banned` pour les billets qu'elle détient ou a achetés ; (4) tag `banned`.
- Expiration automatique à `until` (tâche). La personne peut contester auprès du support GooSwing (texte d'aide) ; l'équipe GooSwing peut lever un bannissement dans le back-office.

**Réponse 200 :** `{ "ban": {...}, "refundedBookings": 1, "refundedCents": 4800 }`
**Notifie :** client `guest.banned` (décision au § B : recommandé oui, avec la catégorie du motif, la date de fin et la façon de contester, jamais la note), partenaire `guest.banned` aux propriétaires/admins (activité de l'équipe).

- **329** DELETE `/v1/admin/guests/:guestId/ban` — lever. **200** avec le profil. Les réservations remboursées ne sont pas rétablies. **Notifie :** client `guest.ban_lifted`.

**« Block this guest »** (menu de la vue événement : « They can't message you, join your group or book your events ») est traité comme le même bannissement sans alerte à la porte : non spécifié séparément ; le menu de la vue événement doit ouvrir le parcours de bannissement (décision au § B).

### L.7 Export — kinds `guests` et `guest_data` (§ A.5)

- `kind: "guests"`, `format: csv | xlsx`, `filters { q, segment, eventId, sort }`. Colonnes : `displayName, email, tags, visitsCount, lastVisitAt, totalSpentCents, currency, follows, isBanned`. (La modale de la maquette réutilise la liste de colonnes des réservations ; les colonnes de clients ci-dessus sont les bonnes.)
- `kind: "guest_data"` (accès/portabilité RGPD pour un client, « Export this guest's data »), `filters { guestId }`, `format: csv` (zip de fichiers CSV : profil, visites/réservations, billets, avis, notes, tags, historique de bannissement) ou `pdf`. Propriétaire, admin uniquement.

### L.8 Route 330 — POST `/v1/admin/guests/:guestId/erase`

« Delete on request » (effacement RGPD pour ce partenaire).

**Requête** `{ "confirm": true }` (sinon 422 `confirmation_required`).
**Comportement (irréversible) :**
- Supprime le profil CRM, les notes et les tags manuels.
- Anonymise les données personnelles visibles du partenaire sur les réservations de cette personne chez ce partenaire : nom de facturation → « Erased guest », e-mail/téléphone de facturation → null, noms/e-mails de détenteur de billet de cette personne → null. Les montants, dates, types de billets et enregistrements de paiement restent (comptabilité).
- Conserve un **bannissement actif** sous forme d'enregistrement minimal (hash du userId/e-mail + `until`) jusqu'à son expiration, pour que l'alerte à la porte fonctionne encore (sécurité, intérêt légitime). Tout le reste du bannissement est supprimé.
- Le compte GooSwing de la personne et ses réservations dans l'application ne sont **pas** touchés.
- La même fonction s'exécute pour la tâche de conservation (§ L.0).
**Réponse 200** `{ "erased": true, "bookingsAnonymised": 31 }`.
**Erreurs :** 404.

---

## M. Avis

Écran : Reviews (`reviews`, S_WsReviews). Lieu : avis GooSwing (événement, lieu, organisateur) + Google et Tripadvisor synchronisés. Organisateur : GooSwing uniquement.
**Accès pour toute la section :** propriétaire, admin, membre avec social.
**Bloqué :** oui.
Utilise (en ligne) : 104 PUT / 105 DELETE `/v1/admin/reviews/:id/reply` (avis d'événement), 107 PUT `/v1/admin/venue-reviews/:id/reply`. Les routes 103/106 (j'aime) restent inutilisées par la nouvelle maquette. Les partenaires ne peuvent ni modifier, ni masquer, ni supprimer un avis (texte d'aide) : aucune route de ce type.

### M.0 Règles des avis (EXT routes 154–156 de la Phase 4, création d'avis d'événement de la Phase 2)

- Seuls les clients ayant un billet contrôlé à l'entrée peuvent noter sur GooSwing (Phase 4 § I.1), **dans les 7 jours suivant la fin de l'événement du contrôle d'entrée**. Ajouter la fenêtre de 7 jours à la route 154 (l'éligibilité retire l'élément après la fenêtre) et aux routes de création (avis d'événement, 155, 156) : 403 `review_not_eligible` avec `details.reason: "window_closed"`. (La page de la maquette dit « 7 days after they check in », l'aide dit « after the event » : décision au § B, recommandation = 7 jours après la fin de l'événement.)
- Les réponses sont publiques, signées du nom du partenaire, une réponse par avis (PUT remplace). 1..2000 caractères.

### Forme — AdminReview

```json
{
  "id": "uuid",
  "targetType": "event",
  "source": "gooswing",
  "eventId": "uuid | null",
  "eventTitle": "Deep House Session | null",
  "venueId": "uuid | null",
  "author": { "displayName": "Moon R.", "initials": "MR", "avatarUrl": null, "guestId": "uuid | null" },
  "rating": 5,
  "comment": "…",
  "createdAt": "ISO",
  "reply": { "text": "Thanks Moon!", "repliedAt": "ISO", "repliedBy": "Inès R." },
  "canReply": true,
  "externalUrl": null,
  "report": { "status": "open", "reason": "fake", "createdAt": "ISO", "decidedAt": null, "decision": null, "decisionReason": null }
}
```

| Champ | Notes |
|---|---|
| `targetType` | `event | venue | organizer` |
| `source` | `gooswing | google | tripadvisor` |
| `canReply` | `false` pour les avis externes (répondre sur le site externe via `externalUrl`) |
| `author.guestId` | Lien CRM ; `null` pour les avis externes et pour les appelants sans accès aux Clients |
| `reply` | `null` quand il n'y a pas de réponse. Remplace `adminReply`/`adminReplyAt` de la Phase 3 (les garder sur 102 pour le site actuel). |
| `report` | `null` quand le partenaire ne l'a jamais signalé. `decision` ∈ `removed | kept`. |

### M.1 EXT route 102 — GET `/v1/admin/reviews` (liste unifiée)

La route 102 devient la liste unique pour toutes les cibles et sources.

**Nouveaux paramètres de requête**

| Param | Notes |
|---|---|
| `targetType` | `event | venue | organizer | all`. **La valeur par défaut reste `event`** pour que le site admin actuel continue de fonctionner ; le nouveau site envoie `all`. |
| `venueId` | Avis de ce lieu (cible lieu) et des événements à ce lieu. |
| `source` | `gooswing | google | tripadvisor` (partenaires lieu uniquement) |
| `replied` | `true | false` (onglets « Replied » / « To answer » ; les avis externes ne comptent jamais comme « to answer ») |
| `sort` | `recent` (par défaut) `| lowest | highest` |
| `limit`, `cursor` | Comme au § J.1 : tableau complet sans `limit` (site actuel), curseur avec. |

`eventId`, `minRating` existants restent. Les éléments gagnent les champs d'`AdminReview`. La réponse conserve `stats` (Phase 3) pour le filtre courant.

### M.2 Route 331 — GET `/v1/admin/reviews/summary`

Vue d'ensemble des notes, indicateurs, compteurs d'onglets, par source, par événement.

**Requête :** `targetType` (par défaut `all`), `venueId`, `eventId`, `source`.

```json
{
  "average": 4.7,
  "count": 1588,
  "sourcesCount": 3,
  "averageDelta30d": 0.1,
  "distribution": { "5": 1010, "4": 380, "3": 120, "2": 48, "1": 30 },
  "bySource": [ { "source": "gooswing", "average": 4.7, "count": 312 }, { "source": "google", "average": 4.5, "count": 1180, "syncedAt": "ISO" }, { "source": "tripadvisor", "average": 4.0, "count": 96, "syncedAt": "ISO" } ],
  "toAnswer": 6,
  "oldestToAnswerAt": "ISO | null",
  "replied": 28,
  "replyRate": 0.82,
  "fiveStarShare": 0.64,
  "lowStarShare": 0.05,
  "byEvent": [ { "eventId": "uuid", "title": "Deep House Session", "count": 120, "average": 4.9 } ]
}
```

**Règles :** `average`/`count` sur toutes les sources, en comptant chaque avis une fois (les comptes externes viennent des totaux du prestataire, § M.5). `toAnswer`, `replied`, `replyRate` sur les avis GooSwing uniquement. `averageDelta30d` = moyenne actuelle − moyenne des avis créés avant maintenant − 30 j (`null` quand l'un des deux a < 5 avis). `byEvent` trié par nombre décroissant, 20 max. Les partenaires organisateurs reçoivent `bySource` avec GooSwing seul. Aussi utilisé par la carte de note du tableau de bord et la carte de notes d'Analytics (§ O).

### M.3 Routes 332–333 — réponses aux avis sur l'organisateur

Les avis sur l'organisateur (route 156 de la Phase 4) n'ont pas de réponse admin aujourd'hui.
- **332** PUT `/v1/admin/organizer-reviews/:id/reply` — corps `{ "reply": "…" }` (1..2000) → **200** `{ "id", "reply": {...} }`. Crée ou modifie.
- **333** DELETE `/v1/admin/organizer-reviews/:id/reply` — **200** avec `reply: null`.

Accès : propriétaire, admin, membre avec social. 404 quand l'avis ne concerne pas le partenaire de l'appelant. **EXT route 107 :** la variante DELETE sur `/v1/admin/venue-reviews/:id/reply` doit exister (demandée en Phase 3 § K.6, non confirmée en ligne). **EXT 104/105/107 :** un membre avec social peut les appeler (aujourd'hui admin uniquement).
**Notifie :** l'auteur de l'avis `guest.review_replied` (push) à la première réponse.

### M.4 Route 334 — POST `/v1/admin/reviews/:id/report`

« Report this review » (signalement DSA à la modération GooSwing).

**Requête** `{ "targetType": "event", "reason": "fake_or_spam", "details": "string | null" }`
`reason` ∈ `fake_or_spam | offensive | off_topic | conflict_of_interest | other` ; `details` ≤ 1000 caractères (obligatoire quand `other`). Uniquement les avis GooSwing (`422 external_review` pour Google/Tripadvisor : signaler sur leur site).

**Comportement :** crée un dossier de modération dans le back-office GooSwing (Odoo) avec l'avis, l'utilisateur qui signale, le partenaire, le motif, les détails, l'horodatage. Un seul signalement ouvert par (avis, partenaire) : un second appel → 409 `already_reported`. L'avis reste visible pendant l'examen. Un modérateur GooSwing décide `removed | kept` avec un motif écrit (exposé des motifs, DSA art. 17) ; la suppression masque l'avis sur toutes les routes et recalcule les notes. L'auteur de l'avis est informé quand son avis est supprimé (avec le motif et la façon de contester) ; le partenaire est informé de la décision.
**Réponse 201** `{ "report": { "status": "open", ... } }`. Objectif : décision sous 48 h (texte de la maquette, non imposé).
**Notifie :** la file de modération GooSwing (e-mail à l'équipe) ; partenaire `review.report_decided` à la décision ; auteur de l'avis `guest.review_removed` en cas de suppression.

### M.5 Avis externes (Google, Tripadvisor) — synchronisation

Présents dans la maquette pour les partenaires lieu (« synced from your venue », « Reply on Google ↗ »). Tâche côté serveur, pas de nouvelle route :
- Entrée : `googlePlaceId` du lieu (Phase 4 § D.1, en ligne) et un identifiant de lieu Tripadvisor (nouveau champ de lieu `tripadvisorLocationId`, section lieu).
- Une tâche quotidienne par lieu stocke `{source, average, count, syncedAt}` et les avis que renvoie le prestataire (`source`, `rating`, `comment`, `authorName`, `createdAt`, `externalUrl`), `canReply: false`.
- **Limite à connaître :** l'API Google Places renvoie la note, le nombre total et **5** avis au plus ; l'API Content de Tripadvisor renvoie aussi 5 au plus. Une liste complète d'avis Google exige l'API Google Business Profile avec le consentement OAuth du propriétaire (décision au § B). Donc en v1 la liste montre les ≤ 5 derniers par source externe tandis que `bySource` montre les totaux complets.
- Déconnexion = effacer l'identifiant sur le lieu (§ I) ; la tâche supprime alors les avis stockés de cette source.

### M.6 Route 335 — GET `/v1/admin/reviews/themes`

« What guests mention ». **Requête :** `targetType`, `venueId`, `eventId`, `from`, `to` (par défaut 90 derniers jours).
**Réponse 200** `{ "items": [ { "key": "sound", "label": "Sound", "count": 214, "sentiment": "positive" } ], "computedAt": "ISO" }` (8 max, par nombre). `sentiment` ∈ `positive | negative | mixed`.
Calculé par un traitement nocturne sur le texte des avis GooSwing (listes de mots-clés ou classifieur LLM : au choix de l'implémenteur). Les thèmes sont des agrégats uniquement, sans citation. Renvoie `[]` en dessous de 20 avis. P3 (peut être retiré de la v1).

### M.7 Export — kind `reviews` (§ A.5)

`{ "kind": "reviews", "format": "csv | xlsx", "filters": { "targetType", "venueId", "eventId", "source", "from", "to" } }`. Colonnes : `createdAt, source, targetType, eventTitle, authorName, rating, comment, reply, repliedAt`. Accès : propriétaire, admin, membre avec social.

---

## N. Musique

Écran : Music (`music`, S_WsMusic). S'appuie sur les routes 108, 160, 176–181 de la Phase 4 et sur `musicSettings` de l'événement (78/79).
**Accès pour toute la section :** propriétaire, admin, membre avec music (événements dans eventAccess). Les playlists sont à l'échelle du partenaire : tout membre avec music peut les utiliser.
**Bloqué :** oui.
Hors de cette spécification (gestionnaires sans bouton dans la maquette, ou hors périmètre) : liste de blocage de morceaux/mots, import d'une playlist depuis Spotify/Apple Music/Deezer, export vers Spotify, « requests by artist » (Line-up, exclu).
**Recherche de morceaux :** le site web appelle la recherche publique de Deezer via son propre serveur Next.js (Deezer n'a pas de CORS) ; pas de route Odoo. Les morceaux sont envoyés à Odoo sous la forme du payload Deezer déjà utilisé par la route 177 (`provider: "deezer"`, `providerTrackId`, `title`, `artistName`, `albumTitle`, `artworkUrl`, `previewUrl`, `durationSec`, `deezerLink`).

### N.1 EXT route 108 — GET `/v1/admin/song-suggestions`

| Changement | Détail |
|---|---|
| `groupBy=track` | Une ligne par morceau et par événement : `trackKey` (provider + providerTrackId), champs du morceau, `suggestionCount` (clients distincts, Phase 4 § L.7), `firstSuggestedAt`, `latestSuggestedAt`, `inVoteList` (bool, dans une liste non clôturée de cet événement), `savedInPlaylistIds[]`, `suggestionIds[]` (à passer à `fromSuggestionIds` de 177/178). |
| `sort` | `most` (par défaut) `| newest` (par `latestSuggestedAt`) |
| `eventId` | obligatoire avec `groupBy=track` |

Sans `groupBy`, la liste par suggestion des Phases 3/4 est inchangée.

### N.2 EXT routes 176–179 — listes de vote (sémantique de modification/réouverture)

La maquette a trois états : **Not started** (`draft`), **Live** (`open`), **Paused** (`closed`, peut reprendre). Changements :

| Route | Changement |
|---|---|
| 176 GET | `ETag` / `304` (interrogée toutes les 5 s pendant que le vote est en direct). Chaque morceau ajoute `playedAt` (ISO \| null). Chaque liste ajoute `totalVotes`, `wasOpened` (bool). |
| 177 POST | Accepte `fromPlaylistId` (copier tous les morceaux d'une playlist, § N.3) à côté de `trackIds`, `fromSuggestionIds`, `tracks`. |
| 178 PATCH | (a) **Des morceaux peuvent être ajoutés et retirés pendant que la liste est `open`** (« Update live list ») : corps `addTracks[]`, `addSuggestionIds[]`, `addPlaylistId`, `removeTrackIds[]`. Retirer un morceau supprime ses votes et rend leurs votes aux votants. (b) **`closed → open` est autorisé** (Resume). Toujours au plus une liste `open` par événement (409 `conflict`). (c) `open → draft` est refusé (422 `invalid_transition`). 50 morceaux max par liste (422 `too_many`). |
| 179 DELETE | Autorisé pour les listes `draft` **et** `closed` (maquette « Delete list · votes are lost ») ; `open` → 409 `invalid_state` (arrêter d'abord le vote). Les votes sont supprimés. |

Règles : les votes déjà exprimés restent attachés quand une liste est mise en pause puis reprise ; `votesPerUser` ne peut plus changer une fois la liste ouverte (422 `invalid_transition`).

### N.3 Routes 336–341 — playlists

Listes de morceaux à l'échelle du partenaire (l'onglet « Playlists »), utilisées pour alimenter les listes de vote.

### Forme — Playlist

```json
{
  "id": "uuid",
  "name": "Saturday warm-up",
  "trackCount": 3,
  "includesSuggestions": true,
  "createdBy": { "userId": "uuid", "name": "Sofia M." },
  "createdAt": "ISO",
  "updatedAt": "ISO",
  "tracks": [
    { "id": "uuid", "provider": "deezer", "providerTrackId": "3135556", "title": "Innerbloom", "artistName": "Rüfüs Du Sol", "artworkUrl": "…", "previewUrl": "… | null", "durationSec": 578, "source": "suggestion", "fromSuggestionId": "uuid | null", "fromEventId": "uuid | null", "addedAt": "ISO" }
  ]
}
```

`source` ∈ `suggestion | manual` (« From suggestions » / « Added by you »).

- **336** GET `/v1/admin/playlists` — `{ "items": [Playlist] }` avec les morceaux (50 playlists × 200 morceaux max ; sans pagination).
- **337** POST `/v1/admin/playlists` — `{ "name": "…" (1..60), "tracks"?: [payload Deezer], "fromSuggestionIds"?: [] }` → **201** Playlist. Nom en double chez le partenaire → 409 `conflict`.
- **338** PATCH `/v1/admin/playlists/:id` — `{ "name" }` → **200**.
- **339** DELETE `/v1/admin/playlists/:id` — **204**. Les listes de vote déjà construites à partir d'elle ne sont pas touchées.
- **340** POST `/v1/admin/playlists/:id/tracks` — `{ "track": {payload Deezer} }` ou `{ "fromSuggestionId": "uuid" }` → **201** morceau. Idempotent sur (playlist, provider, providerTrackId) : renvoie le morceau existant avec 200. 200 morceaux max (422 `too_many`).
- **341** DELETE `/v1/admin/playlists/:id/tracks/:trackId` — **204**.

### N.4 Route 342 — PATCH `/v1/admin/vote-lists/:id/tracks/:trackId`

« Mark played » (le DJ a joué le morceau). Nécessaire à Analytics (« Played / Not played », « 9 songs played from requests »).
**Requête** `{ "played": true }` → fixe `playedAt = now` (ou `null` avec `false`). Autorisé dans tout statut de liste. **200** avec le morceau (forme d'élément de 176).
**Erreurs :** 404.

### N.5 Réglages musicaux de l'événement (lus ici, écrits dans le formulaire d'événement)

L'écran Music lit `musicSettings` depuis la route 76 (suivi A5) et affiche la pastille de mode depuis la route 75 : **EXT route 75**, les éléments ajoutent `musicMode`. Les nouveaux champs du formulaire d'événement `votingOpensMode` (`on_live | at_time | on_publish`) + `votingOpensAt`, et `managedBy` (`artist | team | both`) relèvent de la section du formulaire d'événement ; quand `votingOpensMode = at_time`, la tâche qui ouvre les listes (ou la lecture 162) doit respecter `votingOpensAt`.

---

## O. Tableau de bord, statistiques, notifications et recherche

Écrans : Accueil (`dash`, S_WsHome), Statistiques (`stats`, S_WsAnalytics), le panneau de notifications (cloche, `WS_NOTIFS`), la recherche de la barre supérieure (`WS_FIND`). Éléments globaux couverts ici : G1 notifications, G2 recherche, G3 « Needs your attention » (À traiter), et les indicateurs clés (KPI) du tableau de bord. (G4 sélecteur → section adhésions ; G5–G11 → section événements.)
Marketing (`marketing`) est « Coming soon » (bientôt disponible) dans la maquette et n'est pas spécifié.

### O.0 Définitions communes des métriques

Une seule définition partout (tableau de bord, statistiques, finance, détail d'une réservation). Aujourd'hui, la vue d'ensemble (114) et la finance (95) calculent le chiffre d'affaires différemment (question ouverte de la Phase 3).

| Métrique | Définition |
|---|---|
| `ticketsSold` | Billets valides (§ J.0) des réservations non annulées/refusées/expirées, payées, gratuites ou à payer sur place non encore réglées. Les billets de liste d'invités et les billets offerts sont inclus. |
| `checkedIn` | Billets ayant un contrôle d'entrée (l'annulation le retire). |
| `showUpRate` | `checkedIn / ticketsSold` sur les événements **terminés** dans la période ; `null` s'il n'y en a aucun. |
| `grossCents` | Prix des billets effectivement payé (en ligne + sur place), avant remboursements. Exclut les frais de service payés par le client. |
| `refundsCents` | Σ des remboursements (§ J.6). |
| `feesCents` | Frais côté partenaire : commission GooSwing + traitement des cartes (§ P.0). |
| `netCents` | `grossCents − refundsCents − feesCents`. |
| `revenue` (tableau de bord, statistiques) | = `grossCents − refundsCents` (« Revenue »). La finance affiche le brut et le net séparément. |
| `songRequests` | Suggestions de morceaux créées (une par client et par morceau). Les votes sont comptés à part. |
| Période | `from` inclus, `to` exclu ; la période précédente a la même durée et précède immédiatement `from`. Les événements sont rattachés par `startsAt`, les ventes par l'heure du paiement. |

### O.1 Route 343 — GET `/v1/admin/dashboard`

KPI de l'accueil, carte « ce soir », chiffre d'affaires et note. (La route 114 reste inchangée pour l'actuel site d'administration.)

**Accès :** propriétaire, admin. **Bloqué :** non (les partenaires non vérifiés voient `newHome`, qui ne l'appelle pas ; la route répond avec des zéros).
**Paramètres de requête :** `liveAt` (obligatoire, l'heure actuelle du client, Phase 4 § A.3), `days` (30 par défaut).

```json
{
  "period": { "from": "ISO", "to": "ISO" },
  "kpis": {
    "ticketsSold": { "value": 2184, "previous": 1950 },
    "checkedIn": { "value": 1912, "showUpRate": 0.91 },
    "upcomingEvents": { "value": 9, "nextStartsAt": "ISO | null" },
    "rating": { "average": 4.7, "count": 1588, "sourcesCount": 3 }
  },
  "tonight": [
    {
      "eventId": "uuid", "title": "Deep House Session", "venueName": "Studio Neuf", "isPartnerVenue": false,
      "doorsOpenAt": "ISO", "endsAt": "ISO",
      "ticketsSold": 412, "checkedIn": 187,
      "onlineRevenueCents": 842000, "doorRevenueCents": 68000,
      "guestList": { "used": 54, "capacity": 60 },
      "liveVotes": 312, "currency": "EUR"
    }
  ],
  "revenue": { "valueCents": 3892000, "previousCents": 3298000, "daily": [ { "date": "2026-10-30", "cents": 120000 } ], "currency": "EUR" },
  "nextPayout": { "date": "2026-11-30", "amountCents": 1248060, "currency": "EUR" },
  "ratingBySource": [ { "source": "gooswing", "average": 4.7, "count": 312 }, { "source": "google", "average": 4.5, "count": 1180 } ]
}
```

**Règles :** `tonight` = événements avec `startsAt − 6 h ≤ liveAt < endsAt` (plusieurs possibles ; l'interface affiche le premier). `liveVotes` = `totalVotes` de la liste de vote ouverte de l'événement, sinon 0. `guestList` vaut `null` quand l'événement n'a pas de billet de liste d'invités. `daily` contient un point par jour (`days` points, zéros inclus), dans le fuseau horaire du partenaire. `nextPayout` vient du § P.4 (`null` s'il n'y en a pas). `rating*` = synthèse de la route 331. `ETag` obligatoire (la carte « ce soir » est interrogée toutes les 15 à 30 s).
Les événements à venir et les dernières réservations utilisent la route 75 (EXT ci-dessous) et la route 90 (`limit=4`).

Les événements à venir reviennent aussi en ligne dans `"upcomingEvents": [AdminEventListItem]` (les 3 prochains, forme du § G.2), de sorte que l'écran Accueil n'ait besoin que d'un appel.

**Règles complémentaires :**
- `showUpRate` = billets contrôlés ÷ billets vendus, sur les événements terminés dans la période.
- `ratingBySource` :
  - `gooswing` = les avis sur les lieux du partenaire (partenaire lieu) ou sur l'organisateur (partenaire organisateur), comme aux § I.7 / § I.9 ;
  - `google` / `tripadvisor` = `externalRatings` des lieux du partenaire, pondérées par `count` (§ I.6) ;
  - `kpis.rating.average` = pondérée par `count` sur l'ensemble des sources.
- Plusieurs événements ce soir : ils sont triés par billets vendus, du plus élevé au plus faible.
- Membres : champs monétaires à `null` ; seuls les événements de leur `eventAccess` sont comptés.
- Les champs de liste dont cet écran a besoin sur la route 75 sont au § G.2.

### O.2 Route 344 — GET `/v1/admin/attention`

« Needs your attention » (G3) et pastilles de la barre latérale.

**Accès :** tout membre ; chaque compteur n'est renvoyé que lorsque l'appelant peut agir dessus (les autres sont omis). **Bloqué :** non.

```json
{
  "hostingRequestsIncoming": { "count": 2 },
  "venueApprovalsPending": { "count": 2, "oldestVenueName": "Rooftop 52" },
  "refundRequests": { "count": 3 },
  "disputesOpen": { "count": 1, "evidenceDueBy": "ISO" },
  "reviewsToAnswer": { "count": 6, "oldestAt": "ISO" },
  "doorCashToConfirm": { "count": 1, "latest": { "eventId": "uuid", "date": "2026-11-27", "staffName": "Inès L." } },
  "payoutAccount": { "status": "restricted", "requirementsDue": 2 },
  "agreementToSign": { "version": "1.1", "acceptBy": "ISO" }
}
```

| Compteur | Qui le voit | Source |
|---|---|---|
| `hostingRequestsIncoming` (partenaires lieu), `venueApprovalsPending` (organisateurs) | propriétaire, admin | demandes d'accueil (§ G–I) |
| `refundRequests`, `disputesOpen`, `doorCashToConfirm`, `payoutAccount` | propriétaire, admin | § P.9, § P.10, § P.11 (lignes `to_confirm`), § P.5 (omis quand `active` sans rien à fournir) |
| `reviewsToAnswer` | propriétaire, admin, membre avec le droit social | § M.2 |
| `agreementToSign` | propriétaire, admin | section vérification (omis quand il n'y a rien à signer) |

« Reports to review » (Communauté) est exclu. `ETag` obligatoire (interrogé avec les notifications, § O.6).

### O.3 Route 345 — GET `/v1/admin/analytics`

Page Statistiques : KPI de la période avec écarts, graphique hebdomadaire, sources de réservation, tableau des événements, musique, page, avis, audience.

**Accès :** propriétaire, admin. **Bloqué :** oui.
**Paramètres de requête :** `from`, `to` (obligatoires ; les préréglages 7 j / 30 j / cette année / personnalisé sont calculés par le client), `eventId` (optionnel : restreindre à un événement).

```json
{
  "period": { "from": "ISO", "to": "ISO" },
  "previousPeriod": { "from": "ISO", "to": "ISO" },
  "kpis": {
    "revenueCents": { "value": 2730000, "previous": 2313000 },
    "ticketsSold": { "value": 1700, "previous": 1518 },
    "showUpRate": { "value": 0.82, "previous": 0.78 },
    "avgRating": { "value": 4.7, "previous": 4.6 },
    "newFollowers": { "value": 1240, "previous": 946 },
    "songRequests": { "value": 3480, "previous": 3702 }
  },
  "weekly": [ { "weekStart": "2026-11-02", "revenueCents": 210000, "tickets": 140 } ],
  "sources": [ { "bucket": "map", "bookings": 404, "share": 0.31 } ],
  "events": [ { "eventId": "uuid", "title": "Deep House Session", "startsAt": "ISO", "sold": 440, "capacity": 440, "checkedIn": 396, "showUpRate": 0.9, "revenueCents": 748000, "songRequests": 612, "avgRating": 4.8 } ],
  "music": { "participationRate": 0.41, "topSongs": [ { "title": "Innerbloom", "artistName": "Rüfüs Du Sol", "votes": 412, "requests": 38, "played": true } ] },
  "page": { "followers": 8420, "followersDelta": 1240, "profileVisits": 21300, "profileVisitsPrevious": 17460, "followersWeekly": [ { "weekStart": "2026-11-02", "newFollowers": 140 } ] },
  "ratings": { "average": 4.7, "count": 312, "distribution": { "5": 218, "4": 62, "3": 18, "2": 8, "1": 6 }, "bySource": [], "toAnswer": 6 },
  "audience": { "returningShare": 0.38, "groupShare": 0.27, "byWeekday": [ { "weekday": 5, "share": 0.38 } ] },
  "currency": "EUR"
}
```

**Règles**
- Définitions du § O.0. Les valeurs `previous` utilisent `previousPeriod`. `avgRating` = avis GooSwing créés dans la période.
- `sources` : réservations de la période regroupées par catégorie (§ O.4) ; `share` calculé sur les réservations dont la source est connue ; les sources inconnues ne sont pas affichées.
- `events` : événements commençant dans la période, 50 max, par `startsAt` décroissant.
- `music.participationRate` = détenteurs de billet distincts (avec un compte dans l'application) ayant suggéré ou voté ÷ détenteurs de billet distincts avec un compte dans l'application, sur les événements de la période. `topSongs` 10 max par votes ; `played` vient du § N.4.
- `page` : abonnés du partenaire et de ses lieux. `profileVisits` = consultations distinctes (visiteur, jour) de la page organisateur et des pages de lieu du partenaire (lectures de l'application 129 / Phase 2 I.1 avec un JWT, et site public, voir § O.5). `null` tant que le comptage des visites n'existe pas.
- `audience.returningShare` = acheteurs de la période ayant une visite antérieure ÷ acheteurs. `groupShare` = réservations avec `guestCount > 1` ÷ réservations. `byWeekday` (0 = dimanche) part des billets contrôlés par jour de la semaine de l'événement.
- **Confidentialité :** agrégats uniquement. Tout groupe de moins de 10 personnes est renvoyé à `null` (même principe que Phase 4 § N.17).
- Calculé à partir d'agrégats nocturnes plus les données en direct du jour ; retard possible jusqu'à 1 h. `ETag` recommandé.

**EXT route 77 — détail d'un événement** (`GET /v1/admin/events/:id/overview`), ajouter : `capacity`, `showUpRate`, `doorRevenueCents`, `refundsCount`, `refundsCents`, `ticketTypes[{ticketTypeId, name, sold, capacity, soldOut, isGuestList, isPayAtVenue}]`, `arrivalsByHour` (comme la route 318 avec `bucketMin=60`), `music { requests, votes, playedFromRequests, topSongs[{title, artistName, votes, played}] }`, `avgRating`.

**Export — type `analytics_report` (§ A.5) :** `filters { from, to, eventId }`, `format: csv | xlsx` ; une feuille par bloc (KPI, hebdomadaire, sources, événements, musique, audience).

### O.4 Attribution de la source de réservation (EXT route 145, Phase 2 L.1 / Phase 4 G.4)

Les applications et le site envoient l'origine de la réservation ; Odoo la stocke sur la réservation.

| Champ (corps de requête de 145 et L.1) | Type | Notes |
|---|---|---|
| `source` | enum \| null | `map | discover | search | partner_page | follow_notification | shared_link | chat | group | tracking_link | other`. Renseigné par le client à partir de l'écran qui a ouvert l'événement. Stocké sur le blocage, copié sur la réservation. Valeur inconnue → stockée comme `other`. |
| `sourceRef` | string \| null | ≤ 64 caractères : le jeton du lien de partage ou l'identifiant du lien de suivi (`?src=` de l'URL publique). |
| `channel` | enum | `app_ios | app_android | web`. Les réservations du personnel (311) sont `staff`. Absent → déduit du `User-Agent` du client, sinon `null`. |

Catégories utilisées par Statistiques (« Where bookings come from », d'où viennent les réservations) :

| Catégorie (libellé de la maquette) | Sources |
|---|---|
| `map` (Map) | `map` |
| `discover` (Discover) | `discover`, `search` |
| `page_followers` (Your page & followers) | `partner_page`, `follow_notification` |
| `shared_links` (Shared links & chats) | `shared_link`, `chat`, `tracking_link` |
| `groups` (Groups) | `group` |
| `other` (non affichée) | `other`, `staff`, null |

### O.5 Visites de profil (comptage, pas de nouvelle route)

Compter une visite par (visiteur, page du partenaire, jour) : lectures de l'application de la route 129 (lieu) et de Phase 2 I.1 (organisateur) avec un JWT (visiteur = identifiant utilisateur), et consultations de pages du site public. Pour le site, le serveur Next.js transmet un identifiant de visiteur haché et tournant dans l'en-tête `X-Visitor-Id` sur les routes 122 et la route publique de l'organisateur (§ C) ; Odoo compte une visite par identifiant et par jour. Aucune IP ni cookie brut n'est stocké. P3 ; tant que cela n'existe pas, `profileVisits` vaut `null`.

### Forme — Notification

```json
{
  "id": "uuid",
  "category": "bookings",
  "type": "booking.group_created",
  "title": "Group booking · 6 tickets",
  "body": "Yanis B. booked a table for Deep House Session",
  "createdAt": "ISO",
  "readAt": "ISO | null",
  "target": { "screen": "order", "entityId": "uuid", "eventId": "uuid | null" }
}
```

`category` ∈ `bookings | reviews | finance | team | verification | general` (onglets All / Bookings / Reviews / Finance / Team ; l'onglet Community est exclu). `title` et `body` sont rédigés par le serveur dans la langue de l'utilisateur (`language` de `/v1/me/settings`). `target.screen` ∈ `order | orders | reviews | finance | refund_requests | payouts | payout_setup | team | verification | event | checkin | music | dash`.

### O.6 Route 346 — GET `/v1/admin/notifications`

**Accès :** tout membre ; les éléments ne sont produits que pour les destinataires autorisés à voir la cible (catalogue § O.9). **Bloqué :** non (les partenaires en attente reçoivent des éléments de vérification/bienvenue).
**Paramètres de requête :** `category`, `unread=true`, `limit` (20 par défaut), `cursor`.
**Réponse 200 :** `{ "items": [Notification], "unreadCount": 4, "nextCursor", "hasMore" }`. `unreadCount` porte sur toutes les catégories. `ETag` obligatoire : la cloche interroge `?limit=1` toutes les 60 s et reçoit `304` quand rien n'a changé.
Les notifications sont par (utilisateur, partenaire) : un utilisateur présent chez deux partenaires voit le fil de chacun sous son `X-Organizer-Id`. Conservées 90 jours.

### O.7 Route 347 — POST `/v1/admin/notifications/read`

**Requête** `{ "ids": ["uuid"] }` ou `{ "all": true, "category": "bookings | null" }`. **200** `{ "unreadCount": 3 }`. Les identifiants inconnus sont ignorés. L'ouverture d'un élément appelle cette route avec son identifiant.

### O.8 Route 348 — GET `/v1/admin/search`

Recherche de la barre supérieure (G2) : événements, clients, réservations, morceaux.

**Accès :** tout membre ; les groupes sont filtrés selon l'accès : `events` (événements dans eventAccess), `guests` (propriétaire, admin), `bookings` (propriétaire, admin, membre avec entrée), `songs` (propriétaire, admin, membre avec musique). **Bloqué :** non.
**Paramètres de requête :** `q` (≥ 2 caractères, sinon 400 `invalid_parameter`), `limit` par groupe (4 par défaut, 10 max).

```json
{
  "events": [ { "id": "uuid", "title": "Deep House Session", "startsAt": "ISO", "status": "published" } ],
  "guests": [ { "guestId": "uuid", "name": "Moon R.", "email": "moon@example.com", "subtitle": null } ],
  "bookings": [ { "id": "uuid", "bookingRef": "GS-9A36", "guestName": "Moon R.", "eventTitle": "Deep House Session" } ],
  "songs": [ { "trackKey": "deezer:3135556", "title": "Innerbloom", "artistName": "Rüfüs Du Sol", "eventId": "uuid", "eventTitle": "Deep House Session" } ]
}
```

La correspondance ignore les accents et la casse (`unaccent` + `ilike`, préfixe sur les mots). Les réservations correspondent aussi à un `bookingRef` exact. Les clients dont l'e-mail est masqué affichent `subtitle` (« Group booking », « Booked twice »). Morceaux = suggestions et morceaux des listes de vote des événements du partenaire. Doit répondre en < 300 ms (index sur les colonnes recherchées). Les groupes que l'appelant ne peut pas voir sont omis.

### O.9 Catalogue des événements de notification (§ A.6)

Chaque `Notifie :` de cette partie correspond à une ligne ci-dessous. Les événements partenaire créent des éléments dans l'application (route 346) et des e-mails/push selon les préférences de notification du partenaire (§ S.4 ; clés de préférence `booking, dailySummary, hostingRequest, reportsReviews, refundsDisputes, payouts, teamActivity`). Les événements client utilisent le worker de notifications consommateur existant (Phase 2 § S.4) et les préférences consommateur. Modèles d'e-mail FR/EN.

**Événements partenaire** (destinataires : propriétaires et admins sauf mention contraire)

| Événement | Déclencheur | Dans l'application (catégorie) | Préf. e-mail / push | Cible |
|---|---|---|---|---|
| `booking.created` | nouvelle réservation (L.1, 311) | uniquement les réservations de groupe (≥ `[GROUP NOTIF THRESHOLD]` (seuil de notification de groupe), proposé : 4 billets) (bookings) | `booking` (un e-mail par réservation) | order |
| `booking.pending_approval` | réservation `pending` (validation manuelle) | oui (bookings) | `booking` | orders?tab=pendingApproval |
| `refund.requested` | route 364 | oui (bookings) | `refundsDisputes` | refund_requests |
| `refund.failed` | remboursement refusé par le prestataire (§ J.6) | oui (finance) | `refundsDisputes` | order |
| `dispute.created` / `dispute.closed` | webhook `charge.dispute.*` | oui (finance) | `refundsDisputes` | finance |
| `review.created` | nouvel avis GooSwing | oui (reviews) ; titre « to answer » (à répondre) pour ≤ 3★. Destinataires + membres avec le droit social | `reportsReviews` | reviews |
| `review.report_decided` | décision de modération (§ M.4) | oui (reviews) | `reportsReviews` | reviews |
| `payout.scheduled` / `payout.paid` / `payout.failed` | webhooks `payout.*` | oui (finance) | `payouts` | payouts |
| `payout_account.requirements_due` | webhook `account.updated` avec des éléments requis | oui (finance) | `payouts` (toujours un e-mail, ne peut pas être désactivé) | payout_setup |
| `statement.available` | tâche mensuelle (§ P.18) | oui (finance) | `payouts` | finance |
| `commission.debit_upcoming` | 3 jours avant le prélèvement SEPA/carte | oui (finance) | `payouts` | finance |
| `commission.dispute_decided` | back-office (§ P.16) | oui (finance) | `payouts` | finance |
| `door.cash_gap` | route 320 avec un écart | oui (finance) | — | finance |
| `guest.banned` | route 328 | non | `teamActivity` | guests |
| `sales.daily_summary` | tâche à 9 h, fuseau horaire du partenaire | non | `dailySummary` (e-mail uniquement) | — |
| `team.invitation_accepted`, `team.member_left`, `team.ownership_transferred` | routes 248, 233, 250 (§ F) | oui (team) | `teamActivity` | team |
| `team.member_updated` | route 112 | oui ; le membre (push dans l'application) | — | team |
| `hosting_request.received` | route 276 (§ H) | oui (bookings) ; partenaire lieu | `hostingRequest` | venues (demandes d'accueil) |
| `hosting_request.approved` / `.declined` / `.withdrawn` / `.expired` | routes 277–279, tâche d'expiration (§ H) | oui (bookings) ; l'autre partie de la demande | `hostingRequest` | event / partners |
| `event.schedule_failed` | la tâche de publication n'a pas pu publier à `publishAt` (§ G.20) | oui (events) | toujours un e-mail | event |
| `event.cancelled_at_venue` | route 270 sur un événement accueilli dans le lieu du partenaire | oui (events) ; partenaire lieu | `hostingRequest` | event |
| `venue.deactivated` / `partner.deactivated` | routes 282, 293 (§ I) | oui (events) ; partenaires ayant des événements dans ce lieu | toujours un e-mail | venues / partners |
| `export.ready` | export terminé (§ A.5) | oui ; le demandeur uniquement | toujours un e-mail | download |
| `partner.created` | route 65 (§ D) | non ; propriétaire (e-mail de bienvenue) + équipe de vérification GooSwing | toujours un e-mail | — |
| `verification.submitted` | route 241 (§ E) | non ; propriétaire + équipe de vérification GooSwing | toujours un e-mail | — |
| `verification.approved` / `.rejected` / `.recheck_requested` | back-office (§ E.7) | oui (verification) | toujours e-mail + push | verification |
| `agreement.signed` | route 239 | non ; le signataire reçoit le PDF signé, le propriétaire une copie | toujours un e-mail | — |
| `agreement.new_version` | le personnel publie une version (§ E) | oui (verification) | toujours un e-mail | verification |

**Événements du personnel GooSwing** (boîtes e-mail internes, aucun élément dans l'application) : `sales.lead_created` (225, plus un accusé de réception à l'expéditeur), `support.request_created` (226, 255, plus un accusé de réception), `dsa.report_created` (227, plus un accusé de réception lorsqu'un e-mail a été fourni), `review.reported` (334).

**Autres personnes** (e-mail uniquement) : `team.invitation_sent` (242, 244 : e-mail ou SMS à l'invité, plus push / dans l'application s'il a déjà un compte), `team.member_removed` (113 : la personne retirée).

**Événements client** (push consommateur + e-mail)

| Événement | Déclencheur |
|---|---|
| `guest.tickets_issued` | réservation manuelle avec e-mail, renvoi (311, 314) |
| `guest.payment_link` | `paymentLink` d'une réservation manuelle (311) |
| `guest.booking_approved` / `guest.booking_declined` | 92 / 312 |
| `guest.refunded` | remboursement réussi (§ J.6) |
| `guest.refund_request_declined` | 363 |
| `guest.banned` / `guest.ban_lifted` | 328 / 329 |
| `guest.review_replied` / `guest.review_removed` | 332, 104, 107 / § M.4 |
| `event.published_to_followers` | événement publié avec `notifyFollowers` (§ G.8) : abonnés de l'organisateur / du lieu |
| `event.date_changed` | 79 modifie `startsAt` d'un événement ayant des réservations : détenteurs de billet |
| `event.cancelled` | route 270 : détenteurs de billet, avec le message du partenaire |

---

## P. Finance, versements et commission

> **Pas construit maintenant.** Les paiements ne sont pas en production (§ A.9). Cette section décrit la conception prévue pour le lancement des paiements ; OPTIDEEP ne doit pas le construire dans cette phase.

Écrans : Finance (`finance`, S_WsPayments), Moyens de paiement et de versement (`payMethods`, S_WsPayMethods), Configuration des versements (`payoutSetup`, S_WsPayoutSetup), Commission et relevés (`commission`, S_WsCommission). Le rapprochement de la caisse à la porte partage des données avec le § K.
**Accès pour toute la section :** propriétaire, admin (« Only Admins and Owners see this page », seuls les admins et propriétaires voient cette page). Les membres ne voient jamais la finance.
**Bloqué (§ A.4) :** oui (403 `partner_not_verified`) pour toutes les routes sauf les routes de configuration des versements 354–358, que les partenaires en attente utilisent (« Before paid tickets », avant les billets payants).
Rien ici ne fait confiance aux montants envoyés par le client : soldes, frais et commissions sont calculés côté serveur à partir des enregistrements Odoo et des données du prestataire. Les flux d'argent des partenaires n'ont **aucun** backend aujourd'hui (les routes 148–152 sont côté client et non actives ; 95–101 sont de simples lectures).

### P.0 Modèle monétaire (décisions à confirmer au § B)

| Sujet | Hypothèse de la spécification (recommandation) |
|---|---|
| Prestataire (EUR) | **Stripe Connect, comptes Express.** Stripe héberge l'inscription (KYC), le formulaire de compte bancaire et le tableau de bord Express ; GooSwing ne voit jamais les coordonnées bancaires complètes. Avec Express, l'ajout / la définition par défaut / la suppression d'un compte bancaire se fait dans l'interface hébergée de Stripe, pas par notre API (concerne les routes 100/101, § P.7). |
| Modèle d'encaissement | **Paiements et transferts séparés.** Les paiements des clients (route 148) sont encaissés sur le compte plateforme de GooSwing avec `transfer_group = event`. Après l'événement + `[HOLD PERIOD]` (délai de rétention), une tâche transfère au compte connecté du partenaire : ventes en ligne − remboursements − commission en ligne GooSwing − frais de traitement des cartes − commission due sur les paiements au lieu (compensation, § P.15). C'est ce que dit la maquette (« Online sales are paid after the event, minus commissions you owe ») et cela rend possibles les remboursements et litiges après l'événement. |
| Versements | Stripe verse le solde du compte connecté sur le compte bancaire du partenaire selon le calendrier de versement du compte (quotidien / hebdomadaire / mensuel / manuel). Versements instantanés via Stripe lorsqu'ils sont éligibles. |
| Modèle de frais | La maquette montre **deux modèles différents** : détail d'une réservation = le client paie des frais de service, le partenaire ne paie que le traitement des cartes (« Service fee (paid by guest) €4.50 … You receive €85.95 ») ; page Commission = le partenaire paie `[YOUR FEE %]` (votre taux de frais) sur les ventes en ligne. La spécification prend en charge un **plan de frais** par partenaire (défini par le personnel GooSwing dans le back-office) : `guestServiceFeeBps` + `guestServiceFeeFixedCents`, `onlineCommissionBps`, `venueCommissionBps`, `cardFeesPaidBy: partner | gooswing`. Chacun peut valoir 0. |
| Paiements au lieu | Les billets à payer sur place, réglés en espèces à la porte (route 184 `cash`) ou à la caisse propre du lieu, n'arrivent jamais chez GooSwing ; la commission correspondante est **due** par le partenaire et compensée sur les transferts ou collectée (prélèvement SEPA / carte) après le relevé mensuel. Les paiements par carte à la porte via GooSwing Tap to Pay (Stripe Terminal) passent par la plateforme comme les ventes en ligne. |
| Devises | EUR (France, Stripe). MAD (Maroc) : prestataire à définir (question ouverte § P.20). Chaque montant porte `currency` ; un partenaire a une seule devise de versement. |
| Comptabilité | La comptabilité Odoo émet le relevé mensuel, la facture des frais GooSwing (`account.move`, numérotation `GS-YYYY-MM-NNNN`, TVA 20 %), la synthèse annuelle et le rapport fiscal. |

### Forme — LedgerLine

Le tableau « Transactions » de la Finance est un grand livre de tout ce qui fait bouger l'argent du partenaire.

```json
{
  "id": "uuid",
  "occurredAt": "2026-11-28T22:42:00.000Z",
  "type": "sale",
  "eventId": "uuid | null",
  "eventTitle": "Deep House Session | null",
  "reservationId": "uuid | null",
  "bookingRef": "GS-9A36 | null",
  "buyerName": "Moon R. | null",
  "ticketSummary": "2 × General | null",
  "method": "card",
  "staffName": "Inès L. | null",
  "grossCents": 4800,
  "feeCents": 216,
  "feeBreakdown": { "commissionCents": 0, "cardFeeCents": 216 },
  "netCents": 4584,
  "currency": "EUR",
  "status": "completed",
  "payoutId": "uuid | null"
}
```

| Champ | Valeurs / notes |
|---|---|
| `type` | `sale` (vente de billet en ligne), `door` (payé à la porte : carte via GooSwing ou espèces enregistrées), `refund` (négatif), `payout` (argent envoyé à la banque, négatif), `fee` (frais isolés : frais de versement instantané, frais de litige), `commission` (commission due sur les paiements au lieu, négative), `adjustment` (correction du back-office), `dispute` (montant retiré / rétabli). Filtres de la maquette : « Ticket sales » = `sale`, « Pay at venue » = `door`, « Refunds », « Fees » = `fee` + `commission`, « Payouts ». |
| `method` | `card | apple_pay | google_pay | door_card | door_cash | bank | sepa_debit | null` |
| `staffName` | Pour les lignes `door` : qui a encaissé (route 184). |
| `status` | `pending | completed | failed` |
| `netCents` | Effet sur l'argent du partenaire. Pour les lignes `door_cash`, `netCents = 0` pour le solde (les espèces sont déjà dans la caisse du lieu) et la commission apparaît sur sa propre ligne `commission`. |

### P.1 EXT route 95 — GET `/v1/admin/finance/transactions`

Devient le grand livre.

| Changement | Détail |
|---|---|
| Paramètres | `from`, `to`, `type` (csv de types LedgerLine), `eventId`, `q` (nom de l'acheteur ou bookingRef), `limit`, `cursor` (tableau complet sans `limit`, comme au § J.1). Le `status` existant est conservé. |
| Éléments | Champs de LedgerLine (champs de la Phase 3 conservés pour le site actuel : `grossCents`, `platformFeeCents` = `feeCents`, `netCents`, `provider`, `orderedAt` = `occurredAt`). Les lignes de remboursement, de versement, de frais et de commission sont nouvelles. |
| `stats` | Conservé ; calculé sur le filtre. Remplacé par la route 349 pour les KPI. |

### P.2 Route 349 — GET `/v1/admin/finance/summary`

Ligne de KPI de la Finance. **Paramètres de requête :** `from`, `to` (sélecteur de période).

```json
{
  "grossCents": 3892000, "onlineCents": 3506000,
  "ticketsSold": 2184, "eventsCount": 9,
  "doorCents": 386000, "doorCardCents": 198000, "doorCashCents": 188000,
  "refundsCents": 41200, "refundsCount": 17,
  "feesCents": 221400, "commissionCents": 160000, "cardFeesCents": 61400,
  "netCents": 3429400,
  "currency": "EUR"
}
```

Définitions du § O.0. `feesCents` = frais côté partenaire uniquement (les frais de service payés par le client ne sont pas déduits, note de la maquette). `ticketsSold` / `eventsCount` = événements commençant dans la période.

### P.3 Route 350 — GET `/v1/admin/finance/timeseries`

Graphique Revenue / Bookings. **Paramètres de requête :** `from`, `to` (fenêtres de 7/30/90 jours avec pagination Previous/Next gérée par le client), `interval=day`.

```json
{
  "points": [ { "date": "2026-11-28", "grossCents": 420000, "netCents": 391000, "feesCents": 21000, "bookings": 96, "tickets": 168 } ],
  "stats": { "grossCents": 0, "netCents": 0, "feesCents": 0, "completedCount": 1304, "bookings": 1304, "tickets": 2184, "zeroDays": 6, "bestDay": { "date": "2026-11-28", "grossCents": 420000, "bookings": 96 } },
  "currency": "EUR"
}
```

Un point par jour dans le fuseau horaire du partenaire, zéros inclus. 366 points max (400 `invalid_parameter`).

### P.4 Solde et versements

#### Route 351 — GET `/v1/admin/finance/balance`

```json
{
  "availableCents": 1248060,
  "pendingCents": 431200,
  "heldForEventsCents": 298000,
  "instantAvailableCents": 1248060,
  "owedCents": 0,
  "nextPayout": { "date": "2026-11-30", "amountCents": 1248060, "destinationLast4": "4417" },
  "paidOutThisMonthCents": 2154000,
  "currency": "EUR",
  "asOf": "ISO"
}
```

| Champ | Source |
|---|---|
| `availableCents`, `instantAvailableCents` | Solde du compte connecté Stripe (`available`, `instant_available`). |
| `pendingCents` | `pending` du compte connecté Stripe + `heldForEventsCents`. |
| `heldForEventsCents` | Ventes sur le compte plateforme pour les événements pas encore libérés (événement non terminé ou dans `[HOLD PERIOD]`), nettes de commission. Grand livre Odoo. |
| `owedCents` | Commission due non encore compensée ni collectée (§ P.15). |
| `nextPayout` | Prochain versement planifié d'après le calendrier et le solde disponible ; `null` avec un calendrier manuel. |

Lu depuis Stripe avec un cache de 60 s. Avant que Stripe soit actif, ou sans compte de versement, tous les montants valent 0 et `nextPayout` vaut `null`.

#### EXT routes 96 / 97 — liste des versements / à venir

Ajouter par élément : `arrivalDate`, `destinationLast4`, `speed` (`standard | instant`), `feeCents`, `failureReason` (string | null), `periodStart`/`periodEnd` conservés. Le statut gagne `canceled` ; correspondance avec l'interface : `pending` = Scheduled (planifié), `processing` = In transit (en transit), `completed` = Paid (payé). Paramètres `from`, `to`, `limit`, `cursor` sur 96. Les lignes sont écrites à partir des webhooks Stripe `payout.*` (aujourd'hui la table peut être vide, Phase 3 § T10).

#### Route 352 — POST `/v1/admin/finance/payouts` (verser maintenant)

**Accès :** propriétaire, admin. `Idempotency-Key` obligatoire.
**Requête** `{ "amountCents": 1248060, "speed": "instant" }` (`amountCents` optionnel = tout le disponible).
**Règles**
- `standard` : montant ≤ `availableCents`. Stripe n'accepte les versements standard manuels que lorsque le calendrier du compte est `manual` → sinon 409 `schedule_not_manual` (contrainte du prestataire à confirmer).
- `instant` : montant ≤ `instantAvailableCents` ; frais de versement instantané `[INSTANT FEE, design 1 %]` (frais de versement instantané, 1 % dans la maquette) facturés au partenaire sous forme de ligne `fee` du grand livre. Non éligible → 422 `instant_not_available`.
- Le compte de versement doit être `active` avec les versements activés → 422 `payouts_not_set_up`.
- Minimum `[MINIMUM PAYOUT]` (versement minimum) → 422 `below_minimum`.
**Réponse 201 :** versement (élément EXT 96). **Notifie :** `payout.paid` / `payout.failed` à partir des webhooks.

#### Route 353 — GET `/v1/admin/finance/payouts/:id`

« Details » du versement : l'élément EXT 96 + `lines` (LedgerLine des transferts inclus dans ce versement, 200 premières) + `linesNextCursor`. Les lignes viennent des transactions de solde Stripe du versement (rapprochement `payout`), associées aux réservations Odoo via les métadonnées de transfert.

### Forme — PayoutAccount

```json
{
  "country": "FR",
  "currency": "EUR",
  "method": "stripe_connect",
  "provider": "stripe",
  "status": "active",
  "chargesEnabled": true,
  "payoutsEnabled": true,
  "requirementsDue": [ { "code": "individual.verification.document", "label": "ID of the legal representative" } ],
  "requirementsDeadline": "ISO | null",
  "externalAccount": { "bankName": "BNP Paribas", "last4": "4417", "currency": "EUR", "country": "FR", "verifiedBy": "stripe" },
  "schedule": { "interval": "weekly", "weeklyAnchor": "monday", "monthlyAnchor": null },
  "collection": { "method": "sepa_debit", "status": "active", "mandateRef": "GSM-…", "brand": null, "last4": "4417" },
  "holdPeriodDays": "[HOLD PERIOD]",
  "minimumPayoutCents": "[MINIMUM PAYOUT]",
  "instantPayoutsAvailable": true
}
```

| Champ | Valeurs |
|---|---|
| `country` | `FR | MA` |
| `method` | `stripe_connect` (FR, en libre-service) `| bank_transfer` (FR, « on request » (sur demande), via `[PAYOUT PROVIDER]` (prestataire de versement), activé par le personnel GooSwing) `| ma_local_bank` (MA, RIB via `[LOCAL PAYOUT PROVIDER]`) `| payout_wallet` (MA, `[PROVIDER, e.g. Payoneer / Wise]`) `| null` |
| `status` | `not_set_up | pending_verification | active | restricted | disabled`. Issu de Stripe `account.updated` : `restricted` quand des éléments requis sont en retard ou que les versements sont désactivés. |
| `schedule.interval` | `daily | weekly | monthly | manual` (natif Stripe). La maquette propose aussi « Every 2 weeks » (toutes les 2 semaines), que Stripe ne gère pas nativement (décision au § B). |
| `collection.method` | Comment GooSwing collecte la commission due : `sepa_debit | card` (FR), `bank_transfer_invoice | ma_card` (MA). `status` `not_set_up | pending | active`. |

### P.5 Compte de versement (Configuration des versements, Moyens de paiement)

#### Route 354 — GET `/v1/admin/finance/payout-account`

**Bloqué :** non. Renvoie `PayoutAccount` (`status: not_set_up` et des `null` quand rien n'est configuré). Alimente aussi la carte de versement de la Finance, le « Stripe status » des moyens de paiement, la tâche 2 de newHome. **EXT route 60** (contexte) doit porter `payoutStatus` = ce `status` (§ D.10).

#### Route 355 — PATCH `/v1/admin/finance/payout-account`

**Bloqué :** non. **Requête** n'importe lequel de `{ "country", "method", "schedule": { "interval", "weeklyAnchor", "monthlyAnchor" }, "collectionMethod" }`.
**Règles**
- `country` ne peut changer que tant que `status = not_set_up` (409 `invalid_state`) ; le changer réinitialise `method`.
- `method` : seul `stripe_connect` est en libre-service pour la FR. `bank_transfer` → 422 `method_on_request` (l'interface dit « Ask support to enable it », demandez au support de l'activer). Méthodes MA → 422 `country_not_available` jusqu'au lancement au Maroc.
- `schedule` est transmis à Stripe (`settings.payouts.schedule`). Exige un compte connecté (409 `invalid_state`).
- Changer `collectionMethod` ne fait que sélectionner la méthode ; elle devient `active` après la configuration du § P.7.
**Réponse 200 :** `PayoutAccount`.

#### Route 356 — POST `/v1/admin/finance/payout-account/onboarding-link`

« Connect with Stripe ↗ » / « + Add bank account in Stripe ↗ » / « Manage ↗ ».
**Bloqué :** non. **Requête** `{ "returnUrl": "https://…/workspace/finance/payout-setup", "refreshUrl": "https://…" }` (doit être sur le domaine du site, sinon 422 `invalid_url`).
**Comportement :** crée le compte connecté Stripe Express au premier appel (pays, `business_type` d'après les informations légales de la vérification : `company` pour un professionnel, `individual` pour un particulier ; e-mail = celui du propriétaire), puis un Account Link Stripe (`account_onboarding`, ou `account_update` une fois l'inscription faite). Les mises à jour de statut arrivent par webhook (§ P.19).
**Réponse 201** `{ "url": "https://connect.stripe.com/…", "expiresAt": "ISO" }`. **Erreurs :** 409 `invalid_state` (la méthode n'est pas `stripe_connect`), 422 `provider_unavailable`.

#### Route 357 — POST `/v1/admin/finance/payout-account/dashboard-link`

« Open Stripe dashboard ↗ ». Lien de connexion Stripe Express. **201** `{ "url" }`. 409 `invalid_state` avant l'inscription.

### P.6 Blocage — `422 payouts_not_set_up`

Un événement ayant au moins un billet **payant** ne peut pas être publié (route 78 avec `publish: true`, route 79 lors du passage du statut à `published` ou de l'ajout d'un billet payant à un événement publié), et un lien de paiement ne peut pas être créé (311), sauf si :
- le compte de versement a `status = active` (ventes en ligne), et
- pour les billets payants vendus sur place (`payAtVenueEnabled`), `collection.status = active` (afin de pouvoir collecter la commission sur les paiements au lieu) — décision au § B.

Erreur : 422 `payouts_not_set_up` avec `details.missing` ⊂ `["payout_account", "collection_method"]`. Les brouillons peuvent être enregistrés. Les événements gratuits ne sont jamais bloqués. Si un compte devient `restricted` plus tard, les ventes continuent (Stripe retient les versements) et le partenaire reçoit `payout_account.requirements_due`.

### P.7 Moyens de paiement et de versement

#### EXT routes 98–101 — `/v1/admin/finance/payment-methods`

| Route | Changement |
|---|---|
| 98 GET | Champs typés à la place de `details` libre : comptes bancaires (`methodType: withdrawal`) `{ bankName, last4, currency, country, verified, isDefault, label }` ; moyens de facturation (`methodType: payment`) `{ type: card | sepa_debit, brand, last4, expMonth, expYear, mandateRef, addedBy { userId, name }, isDefault }`. Les lignes sont écrites par le serveur à partir des webhooks (`account.external_account.*`, `setup_intent.succeeded`, `mandate.updated`), jamais par le client. |
| 99 POST | **Obsolète.** Les coordonnées bancaires ne doivent jamais être envoyées à Odoo. Renvoie 422 `use_provider_onboarding` (utiliser 356 pour les banques, 358 pour les moyens de facturation). |
| 100 POST `/:id/default` | Moyens de facturation : définit celui par défaut pour la collecte de la commission. Les comptes bancaires d'un compte Express sont gérés dans Stripe → 409 `managed_by_provider` avec `details.url` (lien du tableau de bord). |
| 101 DELETE `/:id` | Moyens de facturation : le détache chez Stripe ; refus du dernier tant que `collection.status = active` et qu'une commission est due → 409 `last_method`. Comptes bancaires : 409 `managed_by_provider`. |

#### Route 358 — POST `/v1/admin/finance/billing-methods/setup`

« + Add a card ↗ », étape 4 de la configuration des versements (mandat SEPA ou carte enregistrée). **Bloqué :** non.
**Requête** `{ "type": "sepa_debit | card" }`.
**Comportement :** crée (une seule fois) un Customer Stripe pour le partenaire sur le compte plateforme et un SetupIntent (`usage: off_session` ; SEPA avec les données du mandat). Le site collecte l'IBAN/la carte avec Stripe Elements ; Odoo enregistre le moyen à partir du webhook `setup_intent.succeeded` (ligne 98, `collection.status = active`, `mandateRef`).
**Réponse 201** `{ "provider": "stripe", "setupClientSecret": "seti_…", "providerCustomerId": "cus_…" }`. Types MA → 422 `country_not_available`.

### P.8 Paramètres de la finance — routes 359, 360

- **359** GET `/v1/admin/finance/settings`
- **360** PATCH `/v1/admin/finance/settings`

```json
{ "feesFromPayoutsFirst": true, "doorCardEnabled": true, "doorCashEnabled": true, "payAtVenueDefault": true, "payoutCurrency": "EUR" }
```

| Champ | Effet |
|---|---|
| `feesFromPayoutsFirst` | true : la commission due est compensée sur les transferts avant tout prélèvement (§ P.15). false : les transferts ne sont pas réduits ; la commission due est toujours facturée et prélevée. |
| `doorCardEnabled`, `doorCashEnabled` | La route 184 refuse une méthode désactivée (422 `door_method_disabled`) ; l'application de la porte la masque. |
| `payAtVenueDefault` | Valeur par défaut de `payAtVenueEnabled` dans le formulaire d'événement pour les nouveaux événements. Les événements existants ne changent pas. |
| `payoutCurrency` | Lecture seule (issu du compte de versement) ; PATCH → 422 `read_only`. |

### P.9 Demandes de remboursement

### Forme — RefundRequest

```json
{
  "id": "uuid",
  "reservationId": "uuid",
  "bookingRef": "GS-9A27",
  "guestName": "Sara B.",
  "ticketIds": ["uuid"],
  "ticketCount": 1,
  "ticketSummary": "1 × General",
  "event": { "id": "uuid", "title": "Minimal Mondays", "startsAt": "ISO" },
  "requestedAt": "ISO",
  "message": "I can't make it anymore.",
  "amountCents": 2400,
  "currency": "EUR",
  "policyCheck": { "result": "outside", "detail": "requested 6 h before the event; refunds allowed until 24 h before", "hoursBeforeEvent": 6 },
  "source": "guest",
  "status": "open",
  "decidedAt": null,
  "decidedBy": null,
  "declineReason": null
}
```

- `policyCheck.result` ∈ `within | outside | required | unknown`. Calculé côté serveur à partir de la fenêtre de remboursement structurée de l'événement (`effectiveRefundPolicy.windowHours`, § G.5b ; placeholder `[YOUR REFUND POLICY]` (votre politique de remboursement)) : `required` quand la date, l'heure ou le lieu de l'événement ont changé après la réservation, ou que l'événement est annulé ; `unknown` quand il n'existe pas de politique structurée.
- `source` ∈ `guest | event_change` (`event_change` = la demande a été faite après une modification de l'événement, « Event moved · Required » dans la maquette).
- `status` ∈ `open | approved | declined | withdrawn`.

#### Route 361 — GET `/v1/admin/refund-requests`

**Paramètres de requête :** `status` (`open` par défaut), `eventId`, `limit`, `cursor`. **Réponse :** `{ "items": [RefundRequest], "counts": { "open": 3 }, "nextCursor", "hasMore" }`.

#### Route 362 — POST `/v1/admin/refund-requests/:id/approve`

**Requête** `{ "amountCents": null, "noteToGuest": "string | null" }` (`null` = montant total des billets demandés).
Exécute le moteur de remboursement (route 313) : `kind: tickets` pour les billets demandés, ou `kind: partial` (les billets restent valides) quand `amountCents` < le montant demandé. `Idempotency-Key` obligatoire.
**Réponse 200** `{ "request": RefundRequest, "refund": RefundRecord }`. **Erreurs :** 409 `invalid_state` (pas ouverte), 422 `amount_too_high`.

#### Route 363 — POST `/v1/admin/refund-requests/:id/decline`

**Requête** `{ "reason": "…" (obligatoire, 1..500, envoyé au client), "offerTransfer": true }`.
`offerTransfer` ajoute au message au client qu'il peut céder le billet à un ami dans l'application (les noms des détenteurs sont modifiables jusqu'à l'ouverture des portes) ; aucune fonction de transfert de billet n'est spécifiée. **200** RefundRequest. **Notifie :** le client `guest.refund_request_declined`.

#### Route 364 — POST `/v1/reservations/:id/refund-requests` (application client)

Le côté client de « Refund asked » (demande de remboursement) (MANQUANT aujourd'hui : l'annulation de la Phase 2 L.4 ne libère que les places à payer sur place).
**Authentification :** JWT consommateur, acheteur de la réservation.
**Requête** `{ "ticketIds": ["uuid"] | null, "message": "string | null" (≤ 500) }` (`null` = tous les billets payés).
**Règles :** billets payés uniquement (gratuits/impayés → 422 `nothing_to_refund`) ; avant la fin de l'événement (422 `event_ended`) ; une seule demande ouverte par réservation (409 `conflict`). Fait apparaître `refundRequest { status }` sur la réservation (EXT Phase 4 § H.1) et `displayStatus = refundRequested` pour le partenaire.
**Réponse 201** `{ "id", "status": "open", "policyCheck": {…} }`. **Notifie :** `refund.requested`.

Les remboursements lancés depuis le détail d'une réservation utilisent directement la route 313 (même moteur) ; l'annulation d'un événement l'utilise pour toutes les réservations (§ G).

### P.10 Litiges (rétrofacturations)

### Forme — Dispute

```json
{
  "id": "uuid",
  "reservationId": "uuid", "bookingRef": "GS-9A12",
  "guestName": "Moon R.", "eventTitle": "Afterwork Session",
  "amountCents": 2400, "currency": "EUR",
  "reason": "fraudulent",
  "status": "needs_response",
  "evidenceDueBy": "ISO",
  "evidenceSubmittedAt": null,
  "createdAt": "ISO"
}
```

`status` ∈ `needs_response | under_review | won | lost`. `reason` = code de motif du prestataire.

#### Route 365 — GET `/v1/admin/finance/disputes`

**Paramètres de requête :** `status`, `limit`, `cursor`. Lignes créées à partir du webhook `charge.dispute.created` (§ P.19) ; le montant contesté (et les frais de litige du prestataire, décision au § B) est retiré au partenaire (lignes `dispute` + `fee` du grand livre) et rétabli en cas de gain.

#### Route 366 — POST `/v1/admin/finance/disputes/:id/evidence`

**Requête** `{ "include": ["scan_log", "checkin_time", "confirmation_email", "refund_policy"], "note": "string | null" (≤ 2000) }`.
**Comportement :** Odoo constitue les preuves à partir de ses propres enregistrements (journal de scan des billets § K.3, heure du contrôle d'entrée, e-mail de confirmation envoyé, politique de remboursement affichée à la commande et acceptée) et les soumet au prestataire par l'API (le paiement contesté est sur le compte plateforme de GooSwing, donc le partenaire ne peut pas l'ouvrir dans Stripe : le lien « Open in Stripe ↗ » de la maquette ne peut pas fonctionner, voir § B). Une seule soumission.
**Réponse 200** Dispute (`under_review`). **Erreurs :** 409 `invalid_state` (déjà soumis / clos), 422 `deadline_passed`.

### P.11 Route 367 — GET `/v1/admin/finance/door-reconciliation`

Onglet « Door payments » (paiements à la porte) de la Finance. **Paramètres de requête :** `from`, `to`, `status`.

```json
{
  "items": [ { "eventId": "uuid", "eventTitle": "Deep House Session", "date": "2026-11-28", "staff": { "userId": "uuid", "name": "Inès L." }, "cardCents": 42000, "cashRecordedCents": 18000, "cashCountedCents": 18000, "gapCents": 0, "status": "matched" } ],
  "counts": { "toConfirm": 1 },
  "currency": "EUR"
}
```

Une ligne par (événement, membre du personnel ayant encaissé). `status` ∈ `matched | gap | to_confirm` (`to_confirm` = espèces enregistrées, pas encore comptées, événement terminé). Les écritures passent par la route 320 (§ K.9).

### P.12 Route 368 — GET `/v1/admin/finance/by-event`

Onglet « By event » (par événement). **Paramètres de requête :** `from`, `to`, `limit`, `cursor`.

```json
{ "items": [ {
  "eventId": "uuid", "title": "Deep House Session", "startsAt": "ISO",
  "place": { "venueName": "Studio Neuf", "isPartnerVenue": false, "isOffPlatform": false },
  "onlineCents": 842000, "doorCents": 68000, "refundsCents": 3000, "feesCents": 45600, "netCents": 861400,
  "payoutStatus": "scheduled", "currency": "EUR"
} ], "nextCursor": null, "hasMore": false }
```

`payoutStatus` ∈ `held` (événement non terminé / dans la période de rétention) `| scheduled` (transféré, dans le prochain versement) `| paid | owed` (net négatif). La colonne « ROOM » (Main room) de la maquette n'a pas de concept côté backend ; le nom du lieu est renvoyé à la place. Note organisateur : GooSwing verse le net complet à l'organisateur qui a créé l'événement (le partage des recettes avec les lieux partenaires est hors de GooSwing).

### P.13 Relevés et factures

### Forme — Statement

```json
{
  "id": "uuid",
  "kind": "monthly",
  "period": { "month": "2026-11", "from": "ISO", "to": "ISO" },
  "number": "GS-2026-11-0042 | null",
  "availableAt": "2026-12-01T06:00:00.000Z",
  "onlineSalesCents": 798000,
  "onlineCommissionCents": 63840,
  "venueCommissionCents": 31200,
  "paidOutCents": 686500,
  "owedCents": 0,
  "status": "paid_out",
  "settledAt": "ISO | null",
  "pdfUrl": "https://… (signed, 15 min)",
  "invoiceId": "uuid | null",
  "currency": "EUR"
}
```

`kind` ∈ `monthly | fee_invoice | annual`. `status` (mensuel) ∈ `pending | paid_out | owed | debited | settled | debit_failed`.

- **369** GET `/v1/admin/finance/statements?year&kind` — liste, du plus récent au plus ancien (Finance « Statements & billing » et Commission « Statements »).
- **370** GET `/v1/admin/finance/statements/:id` — un relevé avec un `pdfUrl` récent, et pour `fee_invoice` les données de facture de la fenêtre Invoice : `issuer { legalName, form, rcs, siret, vatNumber, address }` (GooSwing : LOVELOCK BIANCA SASU, `[[SIRET]]`, `[[TO VERIFY]]` (à vérifier)), `customer { legalName, address, vatNumber }`, `lines [{ label, amountExclVatCents, vatRate, vatCents }]`, `totalExclVatCents`, `vatCents`, `totalCents`, `issuedAt`.

Les PDF sont générés par Odoo à la création du relevé (§ P.18) et servis par des URL signées à courte durée de vie (jamais d'URL publiques permanentes).

### P.14 Coordonnées de facturation et exports de la finance

#### Routes 371, 372 — coordonnées de facturation

- **371** GET `/v1/admin/finance/billing-details`
- **372** PUT `/v1/admin/finance/billing-details`

```json
{
  "legalName": "Studio Neuf SAS",
  "registrationNumber": "85032834500012",
  "billingAddress": { "line1": "…", "line2": null, "postalCode": "75011", "city": "Paris", "countryCode": "FR" },
  "vatNumber": "FR89850328345",
  "ticketVatRate": 10,
  "invoiceEmail": "finance@studioneuf.example"
}
```

**Règles :** `legalName` et `registrationNumber` reprennent les informations légales de la vérification (source unique, § E.5) ; une fois le partenaire vérifié, ils sont en lecture seule ici (PUT avec une valeur différente → 409 `locked_by_verification` : les modifier via la vérification, qui relance une vérification). `registrationNumber` FR = SIRET à 14 chiffres. `vatNumber` : contrôle du format (+ contrôle VIES si possible, 422 `invalid_vat_number`). `ticketVatRate` ∈ 5.5, 10, 20 ou null (`[CHECK WITH YOUR ACCOUNTANT]` (à vérifier avec votre comptable)). Utilisé sur les relevés, les factures et le rapport fiscal.

#### Exports (§ A.5)

| Type | Filtres | Formats | Contenu |
|---|---|---|---|
| `transactions` | `from, to, type, eventId, q` | csv, xlsx | Colonnes de LedgerLine |
| `statement` | `month` ou `from, to` | pdf, csv | Relevé pour toute période (« Export statement ») |
| `tax_report` | `year` | pdf, csv | Par mois : ventes brutes (en ligne, porte), remboursements, frais partenaire, TVA sur les billets au `ticketVatRate`, frais GooSwing facturés et leur TVA (« sales, refunds, fees and VAT per month ») |

### P.15 Commission et compensation

Page Commission et relevés : « One balance for online and venue payments. We pay you your online sales minus the commission you owe on venue payments. » (Un seul solde pour les paiements en ligne et au lieu. Nous vous versons vos ventes en ligne moins la commission que vous devez sur les paiements au lieu.)

**Règles (serveur)**
- **Commission en ligne** (`onlineCommissionBps`, `[YOUR FEE %]`) : sur chaque réservation en ligne payée, sur le prix du billet payé. Non prélevée sur les montants remboursés ou annulés ; billets gratuits et listes d'invités → aucune. Retenue au moment du transfert.
- **Commission sur paiements au lieu** (`venueCommissionBps`) : sur les billets à payer sur place réglés hors GooSwing, **comptée** quand (a) le billet a été contrôlé à la porte (route 182), ou (b) la présence du détenteur a été vérifiée pendant l'événement : déverrouillage par le code du lieu (route 161) par ce détenteur de billet, ou signal consenti de l'application (route 376). Absent sans signal → non compté. Base du montant = prix facturé (à la porte) du billet.
- **Compensation :** à chaque transfert, la commission due sur les paiements au lieu est déduite du transfert quand `feesFromPayoutsFirst = true`.
- **Relevé mensuel (le 1er) :** ventes en ligne, commissions, transferts, dû. S'il reste un dû : prélevé le 5 via `collection.method` (SEPA/carte), ou facturé avec `[PAYMENT TERMS]` (conditions de paiement) (MA). `commission.debit_upcoming` 3 jours avant. Un prélèvement échoué → relevé `debit_failed`, nouvel essai une fois, puis ventes des nouveaux événements payants bloquées (décision au § B).
- **Lignes contestées** (§ P.16) : exclues de la compensation et du prélèvement jusqu'à la décision.

### Forme — CommissionLine

```json
{
  "id": "uuid",
  "reservationId": "uuid", "bookingRef": "GS-9A31",
  "guestName": "Yanis O.",
  "eventId": "uuid", "eventTitle": "Deep House Session",
  "ticketSummary": "Entry × 2",
  "channel": "venue",
  "statusReason": "scanned",
  "statusAt": "2026-11-28T22:41:00.000Z",
  "amountCents": 2200,
  "counted": true,
  "commissionCents": 176,
  "dispute": { "status": "open", "reason": "guest_no_show", "createdAt": "ISO", "decision": null } ,
  "currency": "EUR"
}
```

`channel` ∈ `online | venue`. `statusReason` ∈ `paid | refunded | cancelled | scanned | presence_verified | no_checkin | free`. `dispute` vaut `null` s'il n'y en a pas ; `status` ∈ `open | accepted | rejected`.

#### Route 373 — GET `/v1/admin/finance/commission`

**Paramètres de requête :** `month=YYYY-MM` (mois en cours par défaut).

```json
{
  "month": "2026-12",
  "onlineSalesCents": 842000, "onlineBookings": 214,
  "onlineCommissionCents": 67400, "onlineRateBps": "[YOUR FEE %]",
  "venueCommissionCents": 12800, "venueCountedBookings": 18, "venueRateBps": "[VENUE FEE %]",
  "net": { "kind": "payout", "amountCents": 761800, "date": "2026-12-07", "destinationLast4": "4417", "collectionMethod": null },
  "statementId": "uuid | null",
  "currency": "EUR"
}
```

`net.kind` ∈ `payout | owed` ; pour `owed`, `collectionMethod` et la date de prélèvement sont renseignés. `onlineSalesCents` est après remboursements.

#### Route 374 — GET `/v1/admin/finance/commission/lines`

**Paramètres de requête :** `month`, `channel` (`online | venue`), `counted` (`true | false`), `limit`, `cursor`. Éléments : CommissionLine. Les filtres correspondent aux puces de la maquette All / Online / At the venue / Counted / Not counted.

### P.16 Route 375 — POST `/v1/admin/finance/commission/lines/:id/dispute`

« Dispute this line » (contester cette ligne) (lignes au lieu comptées uniquement).
**Requête** `{ "reason": "guest_no_show | refunded_at_door | wrong_amount", "details": "string | null" (≤ 1000) }`.
**Règles :** uniquement les lignes `counted` (422 `not_counted`) ; dans `[DISPUTE WINDOW]` (délai de contestation) après le relevé du mois (422 `dispute_window_closed`) ; une contestation par ligne (409 `conflict`). La commission est mise en attente ; le personnel GooSwing décide dans le back-office (`accepted` → commission supprimée ; `rejected` → conservée, avec un motif).
**Réponse 201** CommissionLine. **Notifie :** `commission.dispute_decided` à la décision.

### P.17 Route 376 — POST `/v1/events/:id/presence` (application client, signal de présence consenti)

Preuve qu'un détenteur de billet à payer sur place était présent à l'événement alors que la porte ne l'a pas scanné. **P3** ; la v1 ne compte que les scans à la porte et les déverrouillages par le code du lieu (route 161).
**Authentification :** JWT consommateur. **Requête** `{ "method": "geofence", "consent": true, "lat": 48.86, "lng": 2.37, "accuracyM": 30 }`.
**Règles :** l'appelant détient un billet valide pour l'événement (403 `no_ticket`) ; événement en cours (`startsAt ≤ now < endsAt`, 422 `not_live`) ; `consent` doit être true (422 `consent_required` ; l'application le demande une fois par événement, consentement explicite, RGPD) ; point dans `[PRESENCE RADIUS]` (rayon de présence) du lieu (422 `out_of_range`). Ne stocker que `{userId, eventId, at, method}` ; les coordonnées ne sont pas conservées. Idempotent par (utilisateur, événement).
**Réponse 201** `{ "verified": true }`.

### P.18 Tâches de fond (finance et cette partie)

| Tâche | Fréquence | Effet |
|---|---|---|
| Libération de l'événement et transfert | toutes les heures | Événements terminés + `[HOLD PERIOD]` : calculer le net par événement (en ligne − remboursements − commission − frais de carte − commission due au lieu en cas de compensation) et créer le transfert Stripe ; lignes du grand livre. |
| Relevé mensuel | le 1er du mois, 6 h fuseau du partenaire | Relevé + facture des frais GooSwing (Odoo, PDF), e-mail, `statement.available`. |
| Prélèvement de la commission | le 5 du mois | PaymentIntent hors session (SEPA/carte) pour `owedCents` ; gestion de `debit_failed`. |
| Synchronisation versements/compte | toutes les 6 h (en secours des webhooks) | Actualiser le statut du compte, le cache du solde, les versements. |
| Synthèse quotidienne des ventes | 9 h fuseau du partenaire | E-mail `sales.daily_summary` (préf. `dailySummary`). |
| Expiration des bannissements | toutes les heures | Bannissements dépassant `until` → levés, étiquette recalculée. |
| Conservation des clients | quotidienne | Effacement § L.0 / L.8 après `[RETENTION PERIOD]` (durée de conservation). |
| Étiquettes clients | chaque nuit + à la réservation/au contrôle d'entrée | Étiquettes calculées du § L.1, agrégats clients. |
| Synchronisation des avis externes | quotidienne | § M.5. |
| Thèmes des avis | chaque nuit | § M.6. |
| Agrégats statistiques | chaque nuit + toutes les heures pour aujourd'hui | § O.3, tableau de bord. |
| Purge des notifications | quotidienne | Supprimer les éléments de plus de 90 jours. |
| Expiration des liens de paiement | toutes les heures | Réservations manuelles (§ J.4) dont le lien est impayé après le début de l'événement → `expired`, places libérées. |

### P.19 EXT route 150 — POST `/v1/webhooks/payments/:provider` (Stripe Connect et litiges)

Ajouter `:provider = stripe_connect` (point d'accès Stripe et secret de signature distincts pour les événements Connect). Vérifier la signature, stocker l'identifiant d'événement du prestataire, traiter de façon idempotente.

| Événement Stripe | Effet dans Odoo |
|---|---|
| `account.updated` | `status`, `chargesEnabled`, `payoutsEnabled`, `requirementsDue` de PayoutAccount ; notifie `payout_account.requirements_due` quand de nouveaux éléments sont requis. |
| `account.external_account.created / updated / deleted` | Lignes de comptes bancaires (route 98). |
| `payout.created / updated / paid / failed / canceled` | Lignes de versements (96/97), lignes `payout` du grand livre ; notifications `payout.scheduled/paid/failed`. |
| `transfer.created / reversed` | Grand livre, `payoutStatus` par événement. |
| `charge.refunded`, `refund.updated` | RefundRecord `succeeded/failed` (§ J.6). |
| `charge.dispute.created / updated / closed / funds_withdrawn / funds_reinstated` | Lignes de litiges (§ P.10), lignes `dispute` du grand livre, notifications `dispute.created/closed`. |
| `setup_intent.succeeded`, `mandate.updated`, `payment_method.detached` | Moyens de facturation (98), `collection.status`. |
| `payment_intent.succeeded / payment_failed` (prélèvements de commission) | Relevé `debited` / `debit_failed`. |
| `checkout.session.completed` / `payment_intent.succeeded` (liens de paiement du § J.4, Tap to Pay de la route 184) | Billets `paid`, réservation `confirmed`. |

### P.20 Maroc (question ouverte)

Stripe n'inscrit pas les entreprises marocaines (Phase 4 § N.1). La maquette prévoit : versements MA par virement bancaire local (RIB, 24 chiffres) depuis l'entité marocaine de GooSwing via `[LOCAL PAYOUT PROVIDER]` (prestataire local de versement) (lot hebdomadaire, MAD), ou un portefeuille de versement (`[PROVIDER, e.g. Payoneer / Wise]`, EUR/USD) ; collecte MA par virement bancaire sur facture (`[PAYMENT TERMS]`) ou carte marocaine via `[LOCAL PAYMENT PROVIDER]` (prestataire local de paiement) ; paiements des clients en MAD (CMI ou autre). Les routes ci-dessus sont indépendantes du prestataire (`method`, `provider`, lien d'inscription). Tant que le prestataire n'est pas choisi, les valeurs MA renvoient 422 `country_not_available`. OPTIDEEP doit dire quel(s) prestataire(s) et si les versements sont des lots manuels depuis la comptabilité Odoo.

---

**Exclu de J–P (rencontré dans la maquette, non spécifié) :** Communauté (signalements à examiner, données de signalement des membres de groupe, portée des publications), Messagerie / boîte de réception (« Message in the app », réponses enregistrées), Line-up (demandes de musique par artiste, artistes avec accès), Marketing (toute la page « Coming soon » : campagnes, audiences, liens de suivi, mise en avant, consentement marketing), liste de blocage de musique et import/export de playlists (gestionnaires sans boutons), social utilisateur (186–211).

---

## Q. Bugs constatés sur l'API en production

Vérifié le 2026-12-07 avec des appels GET uniquement (aucun compte de test partenaire n'existe, voir Q.3). Les points déjà dans le suivi de la Phase 4 du 2026-12-05 (F1–F9) ne sont pas répétés, sauf lorsque le nouveau site en dépend.

### Q.1 À corriger avant le lancement du nouveau site

| # | Route | Ce qui ne va pas aujourd'hui | Attendu |
|---|---|---|---|
| Q1 | 78 / 79 | Bug B1, toujours ouvert : un `startsAt` ISO est refusé avec une 400, et les dates au format Odoo donnent une 500. Le site d'administration réessaie en contournement. | ISO-8601 accepté (§ A.1). Le § G.8 en dépend. |
| Q2 | 78 / 79 → 1, 75, 116–118 | Tâche F3 : `partyTypes` vide sur chaque événement, `musicStyles` sur la plupart. Les tags ne sont ni enregistrés ni renvoyés par type. | Tags enregistrés et renvoyés regroupés par type. Les puces d'exploration en dépendent. |
| Q3 | 61 | Crée un organisateur fantôme et une adhésion `admin` pour **chaque** utilisateur connecté, si bien que tout utilisateur de l'application qui ouvre la connexion partenaire devient partenaire. | Crée uniquement le profil (§ D.4). Nettoyer les organisateurs fantômes (migration du § D.4). |
| Q4 | 60 | `needsOnboarding` est déduit du fait que la `city` de l'organisateur est nulle ; un utilisateur non provisionné reçoit `role: "dj"`. | Une règle fondée sur les adhésions (§ D.3). |
| Q5 | 65 | Ignore `addressLine1`, `region` et `postalCode` (le site d'administration les corrige ensuite avec 84). Exige `venue.name` ; n'a pas de `partnerType`. | Enregistre l'adresse ; `partnerType` obligatoire ; lieu uniquement pour les partenaires lieu (§ D.6). |
| Q6 | 64, 66, 71 | En production : `allowed: ["admin"]`. La doc de la Phase 3 dit tout rôle. | 64 : tout utilisateur connecté. 66 / 71 : propriétaire, admin, et les membres lisent ce dont ils ont besoin (§ F.1). |
| Q7 | 109–110 | En production : `allowed: ["admin"]`. La doc dit propriétaire uniquement. | Propriétaire et admin (§ F.2). Route 110 retirée. |
| Q8 | 63 | Accepte `email`, alors que Clerk possède l'e-mail (Phase 4 § K.1). | Refuser `email` (§ S.2). |
| Q9 | 33 | `GET /v1/organizers/:id/similar` répond par une 404 HTML. | L'implémenter (Phase 2 § I.6), anonyme (§ C.1). |
| Q10 | 128 / 129 | Pas de `slug`, pas de `capacity` dans la forme du lieu. | § C.2 et § H.11. |
| Q11 | 157 | Avec 0 avis, `rating` vaut `null` et `reviewCount` vaut `null` (suivi Q5). | `rating: null` seulement, comme le dit la Phase 4 § D.1. |
| Q12 | 127 / tags | Le catalogue contient un tag parasite `seed:tanger` avec `type: null`. `/v1/public/tags` rejette `interest` et `access`. | Supprimer le tag parasite ; documenter les types autorisés (§ A.1). |

### Q.2 Écarts entre la documentation et le backend (à corriger avec la section correspondante)

| # | Route | Ce qui ne va pas | Corrigé par |
|---|---|---|---|
| Q20 | 86 | `followerCount` compte les abonnés de l'organisateur, et `reviewScore` utilise les avis d'événement. La maquette veut dire les abonnés du lieu et les avis du lieu. | § I.7 |
| Q21 | 81 | La doc de la Phase 3 copie la couverture du lieu depuis l'organisateur ; la Phase 4 § R.2 donne au lieu sa propre couverture avec une valeur de repli. | § I.1 |
| Q22 | Phase 4 § L.3 | « Venue media = the organizer's gallery » (médias du lieu = galerie de l'organisateur) ne tient pas pour les partenaires ayant plusieurs lieux. | § I.5 |
| Q23 | 121 / 122, 116 | Le lieu public est réduit (pas de couverture, capacité, description, `organizerId`, code postal), et `PublicEventCard` n'a pas d'`organizerId`. Les pages de découverte de l'ancien site d'administration n'affichent aucune couverture de lieu à cause de cela. | Inutile pour le nouveau site (il utilise 1 / 128 / 129, § C.1) ; à retirer avec l'ancien site. |
| Q24 | 90 / 91 | Pas de `bookingRef` dans les formes de commande admin (uniquement sur les routes client). | § J.1, § J.3 |
| Q25 | `/v1/admin/orders/export` | N'existe pas (une 403 vient uniquement de la correspondance avec `/orders/:id`). | § A.5, type `bookings` |
| Q26 | 94 | Compte des réservations ; la maquette compte des billets. | § K.1 |
| Q27 | 182 / 184 / 185 | Les scans échoués ne sont pas stockés ; il n'y a pas de résultat `banned` ; qui a scanné, qui a encaissé et comment ne sont pas stockés ; `currency` manque sur les éléments de 185 (suivi A9). | § K.2–K.4 |
| Q28 | 178 / 179 | Les morceaux ne sont modifiables qu'en brouillon ; la suppression n'est possible qu'en brouillon ; la réouverture d'une liste fermée n'est pas spécifiée (suivi A6). | § N.2 |
| Q29 | 102–107 | Admin uniquement. La maquette laisse les membres du social répondre ; le DELETE de 107 n'est pas confirmé en production. | § M |
| Q30 | 95 vs 114 | Deux définitions du chiffre d'affaires (grand livre des paiements contre totaux des réservations). | § A.1, § O.0 |
| Q31 | 96 / 97, 99 | La table `payouts` n'est peut-être jamais remplie (Phase 3 § T10). La route 99 accepte les coordonnées bancaires en JSON libre, ce qui n'est pas sûr. | § P (lignes issues des webhooks Stripe ; 99 obsolète) |
| Q32 | Heures de contrôle d'entrée | `checkedInAt` doit provenir de vrais scans (Phase 3 T7 / T8). | § K.3 |
| Q33 | 171 | Promet l'export des données en 48 h ; la page dit 1 mois. | Correction du texte ; § S.6 |

### Q.3 Données de test nécessaires

Il n'existe **aucun compte de test partenaire**. C'est pourquoi chaque forme de réponse admin (60–115, 172–185) n'a été vérifiée que pour l'existence et les règles de rôle, jamais pour le contenu.

Merci de créer sur la préproduction (staging) :

- un **partenaire lieu** et un **partenaire organisateur**, chacun avec un utilisateur de test Clerk comme propriétaire (e-mails `+clerk_test`), plus un admin et un membre avec `entry` + `music` ;
- pour chacun : 3 événements, dont au moins un avec paiement sur place et un récurrent ; 20 réservations ; quelques avis ; une liste de vote ;
- un partenaire laissé au statut de vérification `needed`.

---

## R. Valeurs métier encore manquantes (placeholders)

Les valeurs de frais, versements, commission et TVA ci-dessous ne sont nécessaires qu'au lancement des paiements (§ A.9) ; les autres le sont dès maintenant.

La maquette laisse ces éléments sous forme de placeholders. Le backend stocke la plupart d'entre eux dans la configuration de la plateforme (route 229) ou dans le plan de frais (§ P.0), afin qu'ils puissent changer sans mise en production. **GoSwing doit fournir les valeurs.**

| Marque substitutive dans la maquette | Signification | Où le backend la conserve | Utilisée sur |
|---|---|---|---|
| `[YOUR FEE %]`, `[[FEE %]]`, `[COMMISSION]`, `[NET AMOUNT]`, `[YOUR PRICING…]` | Commission du partenaire sur les ventes en ligne | plan de frais `onlineCommissionBps` (valeur par défaut dans 229 `partnerCommission`) | finance, répartition du chiffre d'affaires dans la vue événement, vérification, aide, pages partenaires |
| (implicite) `[VENUE FEE %]` | Commission sur les billets à payer sur place | plan de frais `venueCommissionBps` | page commission |
| `[[SERVICE_FEE]]`, `[[AMOUNT OR %]]` | Frais de service du client | plan de frais `guestServiceFee*` (valeur par défaut dans 229 `serviceFee`) | page événement, détail d'une réservation, mentions légales |
| `[HOLD PERIOD]` | Jours après l'événement avant le versement des ventes en ligne | 229 `payouts.holdDays` | configuration des versements, aide |
| `[MINIMUM PAYOUT]` | Plus petit versement | 229 `payouts.minimumCents` | configuration des versements |
| `[[SCHEDULE]]`, `[YOUR PAYOUT TERMS…]` | Calendrier de versement par défaut | 229 `payouts` | aide, page de création d'événement |
| Frais de versement instantané « 1 % » | Frais d'un versement instantané | 229 `payouts.instantFeeBps` | verser maintenant |
| `[DISPUTE WINDOW]` | Jours pour contester une ligne de commission | 229 `commission.disputeWindowDays` | page commission |
| `[YOUR REFUND POLICY]` | Le texte de la politique de remboursement « GooSwing standard », et sa fenêtre | 229 `refunds.standardText`, `refunds.standardWindowHours` (`[STANDARD REFUND WINDOW]`) | formulaire d'événement, édition de la page lieu et organisateur, page événement |
| `[RETENTION PERIOD]`, `[RETENTION PERIOD AFTER CLOSURE]` | Durée de conservation des données clients et des documents KYB | 229 `privacy.guestDataRetentionMonths`, `privacy.kybDocumentRetentionMonths` + tâches de conservation | page clients, aide, vérification |
| `[RESPONSE TIME]`, « within 24 h » contre « 2 business days », « usually within 2 business days » | Délais de réponse du support et de la vérification | 229 `support.*`, `verification.reviewBusinessDays` | contacter les ventes, aide, inscription, vérification |
| `Version [[1.0]] — [[DATE]]`, `[[VERSION]]`, `[[DATE]]` | La version de l'accord partenaire | versions de l'accord (§ E, route 238) | vérification, bandeau d'accord, mentions légales |
| `[LEGAL ENTITY NAME]`, `[SIRET]`, `[[SIRET]]`, `[FR VAT NUMBER]`, `[[TO VERIFY]]` | Identité légale de GoSwing sur les factures | paramètres de la société Odoo | relevés, factures, mentions légales |
| `[CHECK WITH YOUR ACCOUNTANT]`, `[TIN FORMAT TO CONFIRM WITH ACCOUNTANT]` | Taux de TVA sur les billets, formats d'identifiant fiscal DAC7 | plan de frais / validation des informations légales | finance, vérification |
| `[PAYOUT PROVIDER]`, `[LOCAL PAYOUT PROVIDER]`, `[LOCAL PAYMENT PROVIDER]`, `[FEES]`, `[PAYMENT TERMS]` | Prestataires et conditions pour le Maroc | § P.20 | configuration des versements |
| « Kbis less than 3 months » (Kbis de moins de 3 mois), « max 10 MB » (10 Mo max) | Règles sur les documents de vérification | validation du § E.3 | vérification |
| `[GROUP NOTIF THRESHOLD]` (proposé : 4), `[MAX PARTNERS PER USER]` (proposé : 5), `[PRESENCE RADIUS]`, `[RATE LIMIT]`, `[SMS COUNTRIES]`, `[RECHECK DELAY]`, `[ACTIVITY RETENTION]`, `[REVIEW TIME]` | Valeurs introduites par cette spécification | 229 ou constantes serveur | § O.9, § D, § P.17, § C, § E.7, § F.5 |
| `[YOUR DOMAIN]`, `[[DOMAIN]]`, `[sales@YOUR DOMAIN]`, `[YOUR PHONE]`, `[WEB BASE URL]` | Le domaine public (goswing.app ou gooswing.com ?) et les coordonnées | configuration du site (notre côté) | liens de partage (`publicUrl`), mentions légales, contacter les ventes |
| `[APP STORE URL]`, `[GOOGLE PLAY URL]`, `[INSTAGRAM URL]`, `[TIKTOK URL]`, `[LINKEDIN URL]` | Liens des stores et des réseaux sociaux | configuration du site (notre côté) | accueil, télécharger l'application, pied de page |

Le contenu statique n'est pas du travail backend. Cela couvre les textes légaux (une quarantaine de marques `[[…]]`), l'histoire de la page à propos, la FAQ de l'aide, et les chiffres d'exemple des pages marketing. Nous nous en occupons dans le dépôt du site.

---

## S. Compte, réglages et aide

Les réglages du compte concernent le compte **personnel** de l'utilisateur connecté (tout rôle), le même compte GooSwing que dans l'application (« your guest profile stays private from your partner team », votre profil client reste privé vis-à-vis de votre équipe partenaire). Navigation de gauche : My profile, Partner profiles, Language & region, Notifications, Security & sign-in, Legal documents, Export my data, Delete account. Les partenaires en attente sont redirigés vers la Vérification (§ D.9).

Nouvelles routes de cette section : 253–255.

### S.1 Correspondance écran → backend

| Section | Backend |
| --- | --- |
| My profile | 62 / 63 (EXT § S.2), avatar 115 `kind: avatar` ou 169 ; carte de vérification issue de 60 `activePartner.verificationStatus` |
| Partner profiles | 232 liste, 233 quitter, « Open workspace » = changer `X-Organizer-Id`, « + Add a venue / organizer profile » = inscription 64 → 65 (§ D) |
| Language & region | `/v1/me/settings` R14 / R15 (EXT § S.3) |
| Notifications | **253 / 254** |
| Security & sign-in | Clerk uniquement (§ S.5) |
| Legal documents | 234 (signature de l'accord), 240 (PDF signé), pages légales statiques |
| Export my data | 171 (EXT § S.6) |
| Delete account | 13 + délai de grâce de la phase 4 K.4, 170 annulation (EXT § S.7), 250 transfert de propriété |

**Page organisateur, édition de la page organisateur, lieux partenaires** (`orgPage`, `orgPageEdit`, `partners`) : spécifiés au **§ I** (champs du profil organisateur, statistiques, désactivation, demandes d'accueil, lieux partenaires). Rien de plus ici.

### S.2 EXT routes 62 / 63 — profil

**Utilise (en ligne) :** 62 GET, 63 PATCH `/v1/admin/me/profile` (`displayName`, `phone`, `occupation`, `avatarUrl`).

| Changement | Détail |
| --- | --- |
| `email` en lecture seule | L'e-mail appartient à Clerk (phase 4 K.1). La route 63 doit rejeter `email` avec `400 validation_failed` (`details.fields.email: "managed_by_clerk"`) ; le web change l'e-mail via Clerk. Odoo actualise l'e-mail stocké à partir du JWT Clerk / du webhook. Aujourd'hui 63 l'accepte (bug en production). |
| Un seul avatar | `avatarUrl` (profil admin) et l'avatar du profil de l'application (169) sont le **même champ**. Écrire l'un met à jour les deux. |
| `initials` | renvoyé par 62 (déduit côté serveur, déjà stocké par 61). |
| Accès | tout utilisateur connecté, dispensé de `X-Organizer-Id`, non bloqué. |

Le champ « Job title » (fonction) = `occupation` (≤ 100).

### S.3 EXT routes 14 / 15 — `/v1/me/settings` (langue, fuseau horaire, format de date)

Un seul objet de réglages pour l'application et l'espace de travail (même compte). La langue existe déjà (`fr | en`, suivi Q2).

| Champ | Type | Notes |
| --- | --- | --- |
| `language` | `fr \| en` | existant. Aussi défini par le sélecteur FR/EN de l'en-tête de l'espace de travail et par l'inscription (`personal.language`). Détermine la langue des e-mails et des push. |
| `timeZone` | chaîne IANA | nouveau. Par défaut : fuseau horaire du premier lieu du partenaire actif, sinon `Europe/Paris`. Accepter tout fuseau IANA valide (sinon `400 validation_failed`) ; l'interface propose `Europe/Paris`, `Africa/Casablanca`. Utilisé pour la synthèse quotidienne de 9 h et les dates dans les e-mails. |
| `dateFormat` | `dmy_24h \| mdy_12h` | nouveau, `dmy_24h` par défaut (« 28/11/2026 · 24 h » / « 11/28/2026 · 12 h »). Affichage uniquement. |

La devise n'est pas un réglage utilisateur : les montants sont affichés dans la `currency` du partenaire (route 60 `activePartner.currency`, EUR ou MAD). Le sélecteur Currency de la maquette est en lecture seule.

### S.4 Préférences de notification (partenaire)

Sept types de notification partenaire, chacun avec un interrupteur e-mail et un interrupteur push, **par utilisateur et par partenaire** (un utilisateur peut vouloir des e-mails de réservation pour un partenaire et pas pour un autre). Les préférences consommateur (routes 16 / 17) sont inchangées et distinctes.

| `type` | Libellé | E-mail par défaut | Push par défaut | Qui peut l'avoir |
| --- | --- | --- | --- | --- |
| `newBooking` | Nouvelles réservations (chaque billet vendu) | activé | désactivé | propriétaire, admin |
| `dailySummary` | Synthèse quotidienne des ventes (chaque matin à 9 h) | activé | — (e-mail uniquement) | propriétaire, admin |
| `hostingRequest` | Demandes d'accueil (organisateurs demandant à utiliser votre lieu) | activé | activé | propriétaire, admin d'un partenaire **lieu** |
| `reportsReviews` | Signalements et avis à traiter | activé | activé | propriétaire, admin |
| `refundsDisputes` | Demandes de remboursement et litiges | activé | activé | propriétaire, admin |
| `payouts` | Versements (envoyés et échoués) | activé | désactivé | propriétaire, admin |
| `teamActivity` | Activité de l'équipe (invitations acceptées, changements de permissions) | désactivé | désactivé | propriétaire, admin |

Le fil de notifications dans l'application (cloche) n'est pas affecté par ces interrupteurs ; ils ne contrôlent que l'e-mail et le push. Les messages obligatoires (décisions de vérification, mises à jour de l'accord, sécurité, échecs de versement nécessitant une action) sont toujours envoyés.

#### Route 253 — GET `/v1/admin/me/notification-preferences`

**Accès :** propriétaire, admin (du partenaire actif). Non bloquée.

**Réponse 200**

```json
{
  "organizerId": "uuid",
  "items": [
    { "type": "newBooking", "email": true, "push": false, "channels": ["email", "push"] },
    { "type": "dailySummary", "email": true, "push": false, "channels": ["email"] },
    { "type": "hostingRequest", "email": true, "push": true, "channels": ["email", "push"] }
  ]
}
```

`channels` = les interrupteurs que l'interface peut afficher. `hostingRequest` est omis pour les partenaires organisateurs. Les valeurs par défaut (tableau ci-dessus) sont renvoyées tant que l'utilisateur n'a rien changé.

#### Route 254 — PATCH `/v1/admin/me/notification-preferences`

**Accès :** propriétaire, admin. Non bloquée.

**Requête**

```json
{ "items": [ { "type": "teamActivity", "email": true }, { "type": "newBooking", "push": true } ] }
```

**Réponse 200 :** identique à 253.

**Règles :** mise à jour partielle par élément. Un `type` inconnu, un type non disponible pour ce type de partenaire, ou un canal absent de `channels` → `400 validation_failed`. Stocké sur l'adhésion ; supprimé avec elle (233, 113). Les workers de notification (§ O) lisent ces valeurs avant d'envoyer e-mail / push ; la tâche de synthèse quotidienne s'exécute à 9 h dans le `timeZone` de chaque destinataire.
**Erreurs :** `400 validation_failed`.

### S.5 Sécurité et connexion

Aucune route Odoo. Le changement de mot de passe, la vérification en deux étapes (TOTP), la liste des sessions et « Sign out everywhere else » (se déconnecter partout ailleurs) passent par le SDK frontend de Clerk.

- « Last changed 3 months ago » : à afficher seulement si Clerk expose la date de changement du mot de passe ; sinon supprimer la ligne (notre côté).
- Authentification renforcée : Odoo vérifie l'ancienneté de la vérification du facteur Clerk (claim `fva`) sur les routes sensibles : 250 (transfert de propriété, § F.4) et les routes qui modifient les versements (§ P). La recommandation affichée dans l'interface (« Recommended for Admins… ») n'est pas imposée.
- Alternative pour l'historique de connexion : route 22 `GET /v1/me/login-history` (en production) si la maquette veut un historique côté Odoo ; inutile avec les sessions Clerk.

### S.6 EXT route 171 — POST `/v1/me/data-export`

**Utilise (en ligne) :** 171. Changements :

| Changement | Détail |
|---|---|
| Périmètre | ajouter le côté partenaire de l'utilisateur : adhésions (§ D.1), invitations envoyées et reçues, lignes d'activité dont l'utilisateur est l'acteur (§ F.5), demandes de support (226 / 255), consentements et signatures d'accord de l'utilisateur. Pas les données métier des partenaires (réservations, finances), qui appartiennent au partenaire. |
| Délai | la route promet 48 h, la page dit « within 1 month » (maximum RGPD). Garder 48 h comme objectif ; le texte de la page devrait dire « usually within 48 hours, at most 1 month » (en général sous 48 heures, au plus 1 mois). |

### S.7 EXT route 13 — POST `/v1/me/profile/delete` (supprimer le compte)

**Utilise (en ligne) :** 13 avec le délai de grâce de 30 jours de la phase 4 K.4, 170 annulation. Changements :

| Règle | Détail |
|---|---|
| Propriétaire unique | si l'utilisateur est `owner` d'un partenaire non archivé → `409 sole_owner` avec `details.partners: [{ organizerId, name }]`. L'utilisateur doit d'abord transférer la propriété (250) ou désactiver / clore ce partenaire (§ I). |
| Adhésions | au début du délai de grâce, toute adhésion non propriétaire est retirée (activité `member.left`), les invitations en attente envoyées par l'utilisateur restent valides. |
| Journal d'activité | les lignes conservent l'action, l'acteur devient « Deleted user » (utilisateur supprimé) après le délai de grâce. |
| Signatures, consentements | conservés (preuve légale), détachés du profil supprimé après le délai de grâce (nom conservé tel que signé). |

### S.8 Centre d'aide et contact du support

**Le contenu du centre d'aide est statique** (16 sujets, questions-réponses, liens profonds, FR/EN) dans le dépôt du site (ou un CMS plus tard). La recherche se fait côté client. « Was this helpful? » (cela vous a-t-il aidé ?) va vers les statistiques web. Aucune route Odoo.

#### Route 255 — POST `/v1/admin/support-requests`

Fenêtre « Contact support » de l'espace de travail (et « Email us »). Même modèle de ticket que la route 226.

**Accès :** tout membre du partenaire actif (propriétaire, admin, membre), y compris les partenaires en attente. Non bloquée. `Idempotency-Key` obligatoire.

**Requête**

```json
{
  "topic": "payments_payouts",
  "message": "My payout of 30 Nov did not arrive.",
  "diagnostics": { "userAgent": "Mozilla/5.0 …", "screen": "1440x900", "url": "/v/finance", "appVersion": null }
}
```

| Champ | Règle |
| --- | --- |
| `topic` | obligatoire, `tickets_bookings | payments_payouts | door_checkin | my_account | other` |
| `message` | obligatoire, 1..5000 |
| `diagnostics` | optionnel (l'interrupteur « Attach diagnostic info », joindre les informations de diagnostic) ; chaque chaîne ≤ 500 |

**Réponse 201**

```json
{ "reference": "SUP-482914", "expectedResponseHours": 24 }
```

**Règles :** le serveur joint l'utilisateur (id, nom, e-mail), le partenaire actif (id, nom, type, statut de vérification) et le rôle d'adhésion. Langue = `language` de l'utilisateur. Limite de débit : 10 par utilisateur et par jour (`429 rate_limited`). E-mail d'accusé de réception avec la référence. `expectedResponseHours` vient de la route 229 (`support.partnerResponseHours`).
**Notifie :** `support.request_created` (équipe de support partenaires).
**Erreurs :** `400 validation_failed`, `429 rate_limited`.

### S.9 Codes d'erreur introduits aux §§ C–S

| Code | HTTP | Où |
| --- | --- | --- |
| `invalid_api_key` | 401 | toute route appelée avec un `X-Api-Key` inconnu / révoqué (§ C.1) |
| `gone` | 410 | 220 (entité supprimée) |
| `unsupported_country` | 422 | 224 |
| `partner_type_immutable` | 422 | 67 (changement de partnerType) |
| `venue_required` / `venue_not_allowed` | 422 | 65 |
| `unknown_upload` | 422 | 65 (URL non téléversée par l'appelant) |
| `agreement_version_outdated` | 409 | 65, 239 |
| `agreement_not_accepted` | 403 | 79 publication, 145 / 148 après `acceptBy` (§ E.6) |
| `owner_cannot_leave` | 409 | 233 |
| `verification_locked` | 409 | 235, 236, 237, 241 |
| `verification_incomplete` | 422 | 241 (`details.missing`) |
| `legal_info_required` | 422 | 239 |
| `file_rejected` | 422 | 235 (type ou contrôle antivirus) |
| `owner_protected` | 409 | 112, 113 |
| `cannot_edit_self` | 409 | 112, 113 |
| `unknown_event` | 422 | 112, 242 (`details.eventIds`) |
| `already_member` | 409 | 242 |
| `invitation_exists` | 409 | 242 |
| `invitation_not_pending` | 409 | 244, 245, 246, 248, 249 |
| `invitation_expired` / `invitation_revoked` | 410 | 246, 248, 249 |
| `invitation_recipient_mismatch` | 403 | 248, 249 |
| `step_up_required` | 403 | 250 (même règle d'authentification renforcée que le § P) |
| `sole_owner` | 409 | 13 |

`organizer_required`, `not_a_member`, `forbidden_permission`, `partner_not_verified` sont définis aux § A.2–A.4.

### S.10 Événements de notification

Les événements produits par les §§ C–S (prospects commerciaux, demandes de support, signalements DSA, partenaire créé, vérification, accord, équipe) sont listés avec tous les autres dans le catalogue du § O.9.

---

## T. Ordre de mise en œuvre

Le nouveau site est déjà construit (§ V.2). Chaque route active son écran dès qu'elle est en ligne, et l'actuel site d'administration continue de fonctionner jusqu'à la bascule. Merci de livrer dans cet ordre. Chaque étape est utilisable seule.

### Étape 1 — Fondations (bloque tout)

- **Bugs :** § Q.1 (Q1–Q12).
- **Données de préproduction :** § Q.3, comptes et données de test partenaires.
- **§ A :**
  - `X-Organizer-Id` (A.2), le modèle de rôles et sa migration (A.3, § F.1, § F.6) ;
  - les codes d'erreur (A.8) ;
  - exports 215–216.
- **§ C.1 :** lectures anonymes avec `X-Api-Key` sur les routes de l'application listées, et **la clé du site elle-même** (§ V.1).
- **§ C.2 :** slugs, plus la route 220.

### Étape 2 — Site public et inscription des partenaires

- **§ C :** les champs EXT sur les événements et les lieux, 225–227 (formulaires) et 229 (configuration de la plateforme).
- **§ D :** EXT 60, 61, 64, 65, 115, plus 231 (configuration) et 232 (adhésions).
- **§ E :** 234–239 et 241 (vérification et accord), et le blocage du § E.8.
- **§ F :** EXT 109 / 112 / 113, plus 242–249 (invitations).
- **§ S :** EXT 13 (`sole_owner`), EXT 63, et 255 (support de l'espace de travail).

### Étape 3 — Cœur de l'espace de travail

- **§ G :**
  - EXT 75, 76, 77, 78 / 79 : publication, types de billets de base du générateur de billets, RefundPolicy ;
  - 265, 268, 269, 270.
- **§ H :** 275–280.
- **§ I :** EXT 66 / 67, 81–84, 86, 87.
- **§ J :** EXT 90 / 91, plus 310–315 (311 et 313 en mode test, § A.9).
- **§ K :** EXT 94, 182, 184, 185, plus 316, 317, 319, 320.
- **§ L :** 322–330, et la tâche de conservation.
- **§ M :** EXT 102, plus 331–333.
- **§ O :** 343 (tableau de bord), 344 (à traiter), 346–348 (notifications, recherche), et le catalogue O.9.
- **§ O.4 :** `source` / `channel` de la réservation sur 145 / L.1. C'est peu coûteux maintenant et nécessaire plus tard pour les statistiques.

### Étape 4 — Paiements (pas maintenant : seulement quand GoSwing lance les paiements, § A.9)

- **§ P :** 349 et 351–374, EXT 96–101, EXT 150 (webhooks Connect), le blocage du § P.6, les tâches de transfert / relevé / prélèvement, et les exports `transactions`, `statement`, `tax_report`.
- **Prérequis :** décisions B1–B3, B10, B11, B15–B17.

### Étape 5 — Après le lancement

**Site public et inscription des partenaires :**
- 221–223 (organisateurs publics, plan du site, lieux de l'organisateur), 224 (SMS avec lien vers l'application) ;
- 230 (brouillon d'inscription), 233 (quitter un partenaire) ;
- 240 (PDF signé), mises à jour de l'accord, nouvelle vérification (§ E.7) ;
- 250 (transfert de propriété), 252 (journal d'activité ; commencer à écrire les lignes à l'étape 2), 253 / 254 (préférences de notification) ;
- EXT 14 / 15 et 171.

**Événements et lieux :**
- 267 (dupliquer), 271–273 (séries), 274 (personnel), 281 ;
- 282–294 (désactivation de lieu, galeries, Google, statistiques et désactivation de l'organisateur) ;
- les types de billets avancés (vagues, multi-jours, étudiant, groupe, duo, accès rapide, zones), et les tags `audience`.

**Porte, avis, musique, statistiques :**
- 318, 321, 334 ;
- 336–342 (playlists), EXT 108, EXT 176–179 ;
- 345 (statistiques), 350, 375.

### Étape 6 — Plus tard

- 228 (journal des consentements), 251 (artistes avec accès) ;
- 266 (push d'aperçu), 335 (thèmes des avis), 376 (signal de présence) ;
- comptage des visites de profil (§ O.5), la synchronisation complète des avis Google, les prestataires marocains ;
- retrait de `/v1/public/*` 116–125 et des routes 110 / 111 avec l'ancien site d'administration.

---

## U. Index des routes (nouvelles routes)

| Route | Méthode et chemin | § |
|---|---|---|
| 215 | POST `/v1/admin/exports` | A |
| 216 | GET `/v1/admin/exports/:exportId` | A |
| 220 | GET `/v1/public/slugs/:type/:slug` | C |
| 221 | GET `/v1/public/organizers` | C |
| 222 | GET `/v1/public/sitemap` | C |
| 223 | GET `/v1/organizers/:idOrSlug/venues` | C |
| 224 | POST `/v1/public/app-links/sms` | C |
| 225 | POST `/v1/public/sales-leads` | C |
| 226 | POST `/v1/public/support-requests` | C |
| 227 | POST `/v1/public/content-reports` | C |
| 228 | POST `/v1/public/consents` (optionnel, P3) | C |
| 229 | GET `/v1/public/platform-config` | C |
| 230 | PUT `/v1/admin/me/onboarding/draft` | D |
| 231 | GET `/v1/admin/setup` | D |
| 232 | GET `/v1/admin/memberships` | D |
| 233 | DELETE `/v1/admin/memberships/:organizerId` | D |
| 234 | GET `/v1/admin/verification` | E |
| 235 | POST `/v1/admin/verification/documents` | E |
| 236 | DELETE `/v1/admin/verification/documents/:id` | E |
| 237 | PUT `/v1/admin/verification/legal-info` | E |
| 238 | GET `/v1/public/legal/partner-agreement` | E |
| 239 | POST `/v1/admin/verification/agreement/sign` | E |
| 240 | GET `/v1/admin/verification/agreement/signed-pdf` | E |
| 241 | POST `/v1/admin/verification/submit` | E |
| 242 | POST `/v1/admin/team/invitations` | F |
| 243 | GET `/v1/admin/team/invitations` | F |
| 244 | POST `/v1/admin/team/invitations/:id/resend` | F |
| 245 | DELETE `/v1/admin/team/invitations/:id` | F |
| 246 | GET `/v1/team-invitations/:token` | F |
| 247 | GET `/v1/me/team-invitations` | F |
| 248 | POST `/v1/me/team-invitations/:token/accept` | F |
| 249 | POST `/v1/me/team-invitations/:token/decline` | F |
| 250 | POST `/v1/admin/team/transfer-ownership` | F |
| 251 | GET `/v1/admin/team/artists` | F |
| 252 | GET `/v1/admin/activity` | F |
| 253 | GET `/v1/admin/me/notification-preferences` | S |
| 254 | PATCH `/v1/admin/me/notification-preferences` | S |
| 255 | POST `/v1/admin/support-requests` | S |
| 265 | POST `/v1/admin/events/:id/preview-link` | G |
| 266 | POST `/v1/admin/events/:id/preview-push` | G |
| 267 | POST `/v1/admin/events/:id/duplicate` | G |
| 268 | POST `/v1/admin/events/:id/sales` | G |
| 269 | GET `/v1/admin/events/:id/cancel-preview` | G |
| 270 | POST `/v1/admin/events/:id/cancel` | G |
| 271 | GET `/v1/admin/event-series/:seriesId` | G |
| 272 | PATCH `/v1/admin/event-series/:seriesId` | G |
| 273 | POST `/v1/admin/event-series/:seriesId/stop` | G |
| 274 | GET `/v1/admin/staff-candidates` | G |
| 275 | GET `/v1/admin/hosting-requests` | H |
| 276 | POST `/v1/admin/hosting-requests` | H |
| 277 | POST `/v1/admin/hosting-requests/:id/approve` | H |
| 278 | POST `/v1/admin/hosting-requests/:id/decline` | H |
| 279 | POST `/v1/admin/hosting-requests/:id/withdraw` | H |
| 280 | GET `/v1/admin/partner-venues` | H |
| 281 | GET `/v1/admin/places-used` | H |
| 282 / 283 | désactiver / réactiver un lieu | I |
| 282 | POST `/v1/admin/venues/:id/deactivate` | I |
| 283 | POST `/v1/admin/venues/:id/reactivate` | I |
| 284 | GET `/v1/admin/venues/:id/gallery` | I |
| 285 | POST `/v1/admin/venues/:id/gallery` | I |
| 286 | DELETE `/v1/admin/venues/:id/gallery/:itemId` | I |
| 287 | PUT `/v1/admin/venues/:id/gallery/order` | I |
| 288 | PUT `/v1/admin/organizer/gallery/order` | I |
| 289 | PUT `/v1/admin/venues/:id/google` | I |
| 290 | POST `/v1/admin/venues/:id/google/sync` | I |
| 291 | DELETE `/v1/admin/venues/:id/google` | I |
| 292 | GET `/v1/admin/organizer/stats` | I |
| 293 | POST `/v1/admin/organizer/deactivate` | I |
| 294 | POST `/v1/admin/organizer/reactivate` | I |
| 310 | GET `/v1/admin/orders/summary` | J |
| 311 | POST `/v1/admin/orders` (réservation manuelle) | J |
| 312 | POST `/v1/admin/orders/:id/decline` | J |
| 313 | POST `/v1/admin/orders/:id/refunds` | J |
| 314 | POST `/v1/admin/orders/:id/resend-tickets` | J |
| 315 | POST `/v1/admin/checkins/batch` | J |
| 316 | GET `/v1/admin/events/:id/door-summary` | K |
| 317 | GET `/v1/admin/events/:id/scan-log` | K |
| 318 | GET `/v1/admin/events/:id/door-stats` | K |
| 319 | GET `/v1/admin/events/:id/door-payments` | K |
| 320 | PUT `/v1/admin/events/:id/door-cash-counts` | K |
| 321 | GET `/v1/admin/door/guests` | K |
| 322 | GET `/v1/admin/guests` | L |
| 323 | GET `/v1/admin/guests/summary` | L |
| 324 | GET `/v1/admin/guests/:guestId` | L |
| 325 | PUT `/v1/admin/guests/:guestId/tags` | L |
| 326 | POST `/v1/admin/guests/:guestId/notes` | L |
| 327 | DELETE `/v1/admin/guests/:guestId/notes/:noteId` | L |
| 328 | PUT `/v1/admin/guests/:guestId/ban` | L |
| 329 | DELETE `/v1/admin/guests/:guestId/ban` | L |
| 330 | POST `/v1/admin/guests/:guestId/erase` | L |
| 331 | GET `/v1/admin/reviews/summary` | M |
| 332 | PUT `/v1/admin/organizer-reviews/:id/reply` | M |
| 333 | DELETE `/v1/admin/organizer-reviews/:id/reply` | M |
| 334 | POST `/v1/admin/reviews/:id/report` | M |
| 335 | GET `/v1/admin/reviews/themes` | M |
| 336 | GET `/v1/admin/playlists` | N |
| 337 | POST `/v1/admin/playlists` | N |
| 338 | PATCH `/v1/admin/playlists/:id` | N |
| 339 | DELETE `/v1/admin/playlists/:id` | N |
| 340 | POST `/v1/admin/playlists/:id/tracks` | N |
| 341 | DELETE `/v1/admin/playlists/:id/tracks/:trackId` | N |
| 342 | PATCH `/v1/admin/vote-lists/:id/tracks/:trackId` | N |
| 343 | GET `/v1/admin/dashboard` | O |
| 344 | GET `/v1/admin/attention` | O |
| 345 | GET `/v1/admin/analytics` | O |
| 346 | GET `/v1/admin/notifications` | O |
| 347 | POST `/v1/admin/notifications/read` | O |
| 348 | GET `/v1/admin/search` | O |
| 349 | GET `/v1/admin/finance/summary` | P |
| 350 | GET `/v1/admin/finance/timeseries` | P |
| 351 | GET `/v1/admin/finance/balance` | P |
| 352 | POST `/v1/admin/finance/payouts` (verser maintenant) | P |
| 353 | GET `/v1/admin/finance/payouts/:id` | P |
| 354 | GET `/v1/admin/finance/payout-account` | P |
| 355 | PATCH `/v1/admin/finance/payout-account` | P |
| 356 | POST `/v1/admin/finance/payout-account/onboarding-link` | P |
| 357 | POST `/v1/admin/finance/payout-account/dashboard-link` | P |
| 358 | POST `/v1/admin/finance/billing-methods/setup` | P |
| 359 | GET `/v1/admin/finance/settings` | P |
| 360 | PATCH `/v1/admin/finance/settings` | P |
| 361 | GET `/v1/admin/refund-requests` | P |
| 362 | POST `/v1/admin/refund-requests/:id/approve` | P |
| 363 | POST `/v1/admin/refund-requests/:id/decline` | P |
| 364 | POST `/v1/reservations/:id/refund-requests` (application client) | P |
| 365 | GET `/v1/admin/finance/disputes` | P |
| 366 | POST `/v1/admin/finance/disputes/:id/evidence` | P |
| 367 | GET `/v1/admin/finance/door-reconciliation` | P |
| 368 | GET `/v1/admin/finance/by-event` | P |
| 369 | GET `/v1/admin/finance/statements?year&kind` | P |
| 370 | GET `/v1/admin/finance/statements/:id` | P |
| 371 | GET `/v1/admin/finance/billing-details` | P |
| 372 | PUT `/v1/admin/finance/billing-details` | P |
| 373 | GET `/v1/admin/finance/commission` | P |
| 374 | GET `/v1/admin/finance/commission/lines` | P |
| 375 | POST `/v1/admin/finance/commission/lines/:id/dispute` | P |
| 376 | POST `/v1/events/:id/presence` (application client, signal de présence consenti) | P |

---

## V. État du site web et passation (2026-12-08)

### V.1 Action attendue : générer la clé API du site web

Le serveur du nouveau site lit les routes anonymes du § C.1 avec une clé de serveur à serveur. **Merci de la générer.** C'est le premier point de l'étape 1 (§ T).

| Point | Ce dont nous avons besoin |
|---|---|
| En-tête | `X-Api-Key: <clé>`, comme c'est déjà permis pour `/v1/public/*` (Phase 3 § A.1). |
| Format | Au moins 32 octets aléatoires, compatibles URL (par exemple 43 caractères en base64url). |
| Environnements | Une clé par environnement que vous faites tourner : production, et staging si le staging a sa propre API. Indiquez-nous l'URL de base de chaque clé. |
| Acceptée sur | Les lectures anonymes du § C.1 (routes 1, 2, 3, 5, 6, 28, 29, 31–33, 126–132, 136, 157, 158, 162), les routes `/v1/public/*` (116–127, 220–222, 224–229, 238), la route 223 et la route 246. Avec la clé et sans JWT, elles répondent en mode anonyme (règles du § C.1 : champs utilisateur à « personne », contenu publié et vérifié uniquement). |
| Refusée sur | Tout le reste : `/v1/admin/*`, `/v1/me/*`, et toute écriture sauf les formulaires publics 224–228. La clé n'agit jamais en tant qu'utilisateur. |
| IP du visiteur | Notre serveur envoie `X-Client-Ip` sur les formulaires publics (224–228). Ne s'y fier qu'avec une clé valide. Les lectures sont mises en cache 60 s par notre serveur : sur les lectures, seule la limite par clé a du sens. |
| Rotation | Accepter deux clés actives en même temps, pour changer de clé sans coupure. Clé révoquée ou inconnue → `401 invalid_api_key`. |
| Transmission | Envoyez la clé en privé à Mehdi (partage par gestionnaire de mots de passe ou lien secret à usage unique). **Jamais** dans le corps d'un e-mail, un ticket, un chat ou ce document. Nous la stockons comme variable sensible sur Vercel (`GOOSWING_API_KEY`) ; elle n'arrive jamais dans un navigateur. |

Tant que la clé et le § C.1 ne sont pas en ligne, le site utilise à la place les routes `/v1/public/*` 116–118 et 120–125. **Gardez-les inchangées** jusqu'à ce que nous vous confirmions la bascule. Quand le § C.1 sera livré, le site basculera tout seul : aucune nouvelle version du site n'est nécessaire.

### V.2 Le site web est construit sur cette spécification

Le nouveau site (dépôt `goswing-admin`, branche `claude/peaceful-newton-eqpjlg`) est construit : site public, pages partenaires, inscription et intégration, et tous les écrans de l'espace de travail de cette spécification (hors Communauté, Messagerie, Line-up et Marketing ; les finances s'affichent « Bientôt disponible » selon le § A.9). Il n'est pas encore en production.

- **Chemins vérifiés automatiquement.** Le site appelle 168 chemins d'API distincts. Chacun est un chemin défini dans cette spécification ou dans les Phases 2 à 4. Merci de garder les chemins et les formats exactement comme écrits ; si l'un doit changer, prévenez-nous avant.
- **Vérification en production (2026-12-08).** Aucune des 57 nouvelles routes `GET` du § U n'est encore déployée (toutes répondent par une page HTML 404). Le site affiche ces blocs « pas encore disponible » pour l'instant ; chacun s'active dès que sa route est livrée, sans nouvelle version du site.
- **Mode test.** Le site suit le § A.9 : aucun écran de paiement, de versement ou de commission, des annulations sans mention d'argent, des réservations manuelles gratuites ou payables sur place uniquement.

### V.3 Comment le site distingue « non déployé » d'une vraie erreur

Le site décide à partir de la seule réponse, donc ces règles comptent :

| Réponse | Le site la lit comme |
|---|---|
| `404`, `405` ou `501` en HTML (ou vide) | La route **n'est pas déployée** : le bloc est masqué ou affiche « pas encore disponible ». |
| JSON `{ "error": { "code", "message", "details" } }` avec `404` | La ressource n'existe pas (un vrai « introuvable »). |
| JSON `403` (`forbidden_permission`, `partner_not_verified`, `not_a_member`…) | Pas d'accès : l'action est masquée ou la page explique pourquoi. |
| Toute autre erreur JSON | Affichée comme une erreur avec son `code`. |

Donc, une fois une route déployée, **toutes ses erreurs doivent être en JSON** au format d'erreur de la Phase 2, jamais une page HTML, y compris le `404` d'un identifiant inexistant et les erreurs levées par Odoo lui-même.

### V.4 Collisions de chemins à éviter

Certains nouveaux chemins littéraux côtoient d'anciennes routes à paramètre. Aujourd'hui, l'ancienne route les capte : par exemple `GET /v1/admin/orders/summary` répond `401` via la route 91 (`/v1/admin/orders/:id`) au lieu de `404`. Enregistrez le chemin littéral **avant** la route à paramètre, ou n'acceptez le paramètre que sous forme d'UUID :

| Nouvelle route | Captée aujourd'hui par |
|---|---|
| 310 `GET /v1/admin/orders/summary` | route 91 `GET /v1/admin/orders/:id` |
| 243 `GET /v1/admin/team/invitations`, 242 `POST …/team/invitations`, 244 / 245 | routes 112 / 113 `…/team/:memberId` |
| 251 `GET /v1/admin/team/artists`, 250 `POST /v1/admin/team/transfer-ownership` | routes 112 / 113 `…/team/:memberId` |

Merci de vérifier la même chose pour chaque nouveau chemin placé sous un segment `:id` existant (événements, lieux, réservations, clients, avis).

### V.5 Ce qui nous aide le plus, dans l'ordre

1. La clé API (V.1) et le mode anonyme du § C.1 : les pages publiques obtiennent photos, notes, horaires d'ouverture et nombres d'abonnés.
2. Les bugs du § Q et la route 60 avec `activePartner`, `membership` et `capabilities` (§ D.3) : l'espace de travail connaît alors réellement les rôles et la vérification, au lieu de valeurs de repli.
3. Puis les étapes 2 et 3 du § T, dans l'ordre.

Après chaque livraison, une courte note avec les numéros des routes mises en ligne suffit : nous les vérifions sur le site le jour même.

### V.6 Points de contrat convenus après la version 1.35.0 (2026-12-10)

Ces points ont été réglés après la 1.35.0. Ils remplacent toute formulation antérieure de cette spec.

| Sujet | Règle |
|---|---|
| Capacité des billets | `capacity: null` sur un tarif signifie **illimité**. Le formulaire d'événement envoie `null` quand la quantité est laissée vide. Les totaux qui additionnent les capacités des tarifs valent `null` dès qu'un tarif est illimité (§ K.1). |
| Devise | Tous les partenaires et montants sont en `EUR` pour l'instant, route 60 comprise. `MAD` reste réservé au § P.20. |
| `venueType` | Enum `club \| bar \| pub \| restaurant \| rooftop \| concert_hall \| festival_ground \| lounge \| cafe \| other` plus `jazz_bar` (§ B53). Les anciennes valeurs ont été migrées : `Bar` → `bar`, `beach_club` → `club`, `open_air` → `festival_ground`, `cultural_center` → `concert_hall`. Le filtre `venueTypes[]` fonctionne sur les routes 1, 128 et 136. |
| Tags | `musicStyles` et `partyTypes` sont envoyés en **libellés**. `categories` restent des **slugs** : l'app filtre dessus. |
| `memberRole` / `role` | La route 109 envoie `memberRole` (`owner \| admin \| member`). `role` garde ses valeurs historiques (§ F.6). |
| Images | Les routes publiques et de l'app envoient des URL absolues. Les routes de l'espace de travail (`/v1/admin/*`) envoient encore des chemins relatifs (`/web/image/<id>`) ; le site les rend absolus. |
| Filtre de la porte | Voir les valeurs de `status` au § K.2. |
| Route 5 | Remplit jusqu'à `limit` et ajoute `endsAtIso`. |
| Route 343 | Les éléments de « ce soir » portent `startsAt` et `capacity`. |
| Route 344 | `hostingRequestsIncoming` est toujours présent. |
| Route 345 | `profileVisits` vaut `null` tant qu'il n'est pas suivi ; `byWeekday` a toujours 7 entrées. |
| Route 77 | Ajoute les champs du § O.3 (`showUpRate`, `doorRevenueCents`, `refundsCount`, `refundsCents`, `ticketTypes`, `arrivalsByHour`, `music`, `avgRating`). Les montants valent `null` pour un membre sans accès finance. |
| Route 238 | `pdfUrl` vaut `null` tant que GoSwing n'a pas déposé le PDF du contrat dans le back-office. |
| Statut des événements | Une tâche serveur passe les événements en `live` / `completed` toutes les 15 minutes. |
| `/v1/public/*` (116–125) | Inchangées tant que le nouveau site n'est pas en production et que nous n'avons pas confirmé la bascule. |

