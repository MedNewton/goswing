# Odoo Phase 4 : retour après le branchement de l'app

**Date :** 2026-12-05
**Serveur :** `https://web.gooswing.com`
**Pour :** le développeur Odoo (OPTIDEEP)
**Contexte :** l'app et le site admin utilisent maintenant toutes les routes Phase 4 en ligne, sauf Stripe (148–152) et le social utilisateur (186–207). Cette page liste ce que nous avons trouvé en le faisant. Les numéros comme « § H.3 » renvoient à la [spec Phase 4](2026-11-27-rest-api-phase-4-redesign-routes.fr.md).
**Version anglaise :** [2026-12-05-odoo-phase-4-followup.md](2026-12-05-odoo-phase-4-followup.md)

Merci pour ce lot : toutes les routes appelées répondent en JSON avec les formats de la spec, sauf les points ci-dessous. L'app contourne déjà chacun d'eux ; aucun ne bloque une sortie.

---

## 1. À corriger

| # | Route | Ce que nous voyons | Ce que nous attendons |
|---|---|---|---|
| F1 | `GET /v1/me/reservations` | `summary.currency` vaut `"USD"` quand le compte n'a aucune réservation comptée (aucune, ou seulement des annulées). | `"EUR"` (ou la devise de l'utilisateur). |
| F2 | `POST /v1/reservations/:id/cancel` | Une réservation **gratuite** créée avec `paymentMode: "payNow"` ne peut pas être annulée : `409 conflict`, `reason: not_pay_at_venue`. | Une réservation gratuite doit toujours pouvoir être annulée (rien à rembourser), quel que soit le mode. L'app envoie maintenant les réservations gratuites en `payAtVenue`, mais les anciennes restent bloquées. |
| F3 | Compte de test | La réservation `GS-ENQ278` (id `dd4cc0ad-5a5f-4788-9bd4-944f0d849c16`, Marché de Noël, gratuite) a été faite pendant notre test et ne peut pas être annulée à cause de F2. | Merci de l'annuler. |
| F4 | Liste, détail et annulation de réservation | Le `event.id` imbriqué est l'entier Odoo (ex. `966`) ; seul `event.externalId` porte l'uuid. | `event.id` = l'uuid, comme partout ailleurs. |
| F5 | `GET /v1/me/reservations` | Les billets de la liste n'ont pas de `holder` ; le détail l'a. | `holder` aussi sur les billets de la liste (l'écran du billet affiche le nom). |
| F6 | `PATCH /v1/me/profile`, route 168 | Des noms d'utilisateur comme `a..b`, `a__b`, `_abc`, `abc_`, `a._b` sont acceptés. | Même règle que l'app et le site web : pas de `.` ou `_` au début, à la fin, ni doublé. |
| F7 | Route 169 (avatar) | Le type de fichier vient seulement du `Content-Type` déclaré. N'importe quel fichier envoyé en `image/png` est accepté. | Vérifier le contenu du fichier (magic bytes) et refuser ce qui n'est pas une image. |
| F8 | `GET /v1/reviews/:id` | Page HTML `405`. | Erreur JSON, comme les autres routes. |
| F9 | `GET /v1/public/events/:id/lineup` | Page HTML `404` (l'app utilise `/v1/events/:id/lineup`, qui fonctionne). | `404` en JSON, ou supprimer ce chemin. |

## 2. À confirmer ou à ajouter à la spec

| # | Sujet | Question |
|---|---|---|
| Q1 | Nom d'utilisateur | Une fois défini, il ne peut plus être retiré (PATCH avec `null` ou `""` est refusé). La spec ne le dit pas. Est-ce la règle ? Si oui, merci de l'ajouter au § K.2. |
| Q2 | Réglage `language` | Il vaut `en` par défaut pour les nouveaux comptes, donc l'app ne peut pas distinguer un vrai choix de la valeur par défaut. Pourrait-il rester `null` tant que l'utilisateur n'a pas choisi ? (L'app contourne cela avec un indicateur dans Clerk.) |
| Q3 | `POST /v1/reservations` | Répond `200`, la spec dit `201`. La réponse contient aussi `bookingRef`, absent du § G.4. Merci de mettre la spec (ou le code) à jour. |
| Q4 | « Payer maintenant » sans Stripe | Une réservation `payNow` avec des billets non payés peut-elle être annulée tant que Stripe manque ? Aujourd'hui seules les réservations « payer sur place » le peuvent, donc ceux qui ont choisi « payer maintenant » ne peuvent pas libérer leurs places. |
| Q5 | Note d'un lieu | `GET /v1/venues/:id` renvoie `rating: null, reviewCount: null` avec 0 avis. Sera-t-il `{average, count}` et recalculé après chaque avis (§ I.2) ? |
| Q6 | Avis d'organisateur | Les éléments utilisent-ils `userName` / `userAvatarUrl` (Phase 2) ou `author {displayName, avatarUrl}` (§ I.4) ? L'app lit les deux. |
| Q7 | Route 159 | Quel code d'erreur est renvoyé quand un utilisateur marque son propre avis comme utile ? |
| Q8 | `/v1/me/reviews` | Envoie encore `totals` à côté de `stats`. Peut-on retirer `totals` ? |
| Q9 | Route 139 | Merci d'ajouter `notifyGigs` quand `isFollowing` vaut true, pour que la cloche d'alertes s'affiche dès l'ouverture de la page artiste. |

## 3. Site admin : formats à confirmer

Les écrans admin (line-up, musique et votes, code du lieu, contrôle à l'entrée) sont faits mais n'ont pas pu être testés avec un compte partenaire. Là où la spec laissait le choix, voici ce que nous avons retenu. Dites-nous si quelque chose diffère.

| # | Route | Ce que l'admin envoie ou lit |
|---|---|---|
| A1 | 175 `PUT /v1/admin/events/:id/lineup` | Corps `{ "lineup": [ … ] }` avec le format d'élément du § L.1. |
| A2 | 184 paiement à l'entrée | Accepte la réponse complète de check-in ou le billet seul. |
| A3 | 185 liste des invités | Valeurs du filtre `status` : `checked_in`, `not_checked_in`, `unpaid`. Id de l'invité depuis `ticketId` (ou `id`) ; annulation possible quand `checkinId` est présent. |
| A4 | 182 saisie manuelle | Les codes courts sont envoyés en `ticketCode` ; un texte qui ressemble au contenu d'un QR est envoyé en `qrValue`. Le scan caméra envoie toujours `qrValue`. |
| A5 | 76 événement admin | Réglages musique lus depuis `musicSettings` (au premier niveau ou dans `event`). |
| A6 | 178 modification d'une liste de vote | `trackIds` = la liste complète des titres à garder ; les nouveaux via `fromSuggestionIds` / `tracks`. Les titres ne changent que tant que la liste est en brouillon. |
| A7 | 180–181 code du lieu | Autorisé pour `admin` et `dj`. Ni la spec ni vos notes ne donnent les rôles. |
| A8 | Artistes | Existe-t-il un indicateur « revendiqué » (`isClaimed` / `claimedByUserId`) ? La modification n'est proposée que pour les artistes non revendiqués créés par votre organisateur. |
| A9 | Montants à l'entrée | Les billets de check-in n'ont pas de devise ; l'admin utilise la devise de l'événement. |

## 4. Données que nous n'avons pas pu tester

- Il y a **0 artiste** et tous les événements ont un `lineupPreview` vide, donc les pages artiste et les line-ups n'ont été testés qu'avec des données d'exemple.
- Il n'y a **aucun avis** ni aucune liste de vote sur le serveur.
- Aucun événement n'a `payAtVenueEnabled: true`, donc `pay_at_venue_disabled`, `sold_out` et `outside_sales_window` n'ont pas été déclenchés.

Quelques artistes, un line-up sur un événement et un événement avec le paiement sur place activé nous permettraient de tester ces écrans de bout en bout.
