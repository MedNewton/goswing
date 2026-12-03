# Backend Odoo : ce qui manque et comment le construire

**Date :** 2026-12-03
**Serveur :** `https://web.gooswing.com`
**Pour :** le développeur Odoo (OPTIDEEP)
**Contrat complet (formats des requêtes et réponses) :** [spec REST API Phase 4](2026-11-27-rest-api-phase-4-redesign-routes.fr.md). Ce document dit *ce qui* manque et *comment* le construire ; la spec reste la référence pour chaque champ. Les numéros comme « § G.1 » renvoient à la spec.
**Rapport précédent :** [état de la Phase 4](2026-12-03-odoo-phase-4-status.fr.md)
**Version anglaise :** [2026-12-03-odoo-backend-todo.md](2026-12-03-odoo-backend-todo.md)

---

## 0. D'abord : merci de restaurer le compte de test

Pendant cette vérification, notre script de test a envoyé par erreur `POST /v1/me/profile/deactivate` et `POST /v1/me/profile/delete` au compte de test. Les deux ont répondu `200` et le compte est maintenant supprimé côté Odoo.

- **Compte :** `goswing.simtest+clerk_test@example.com`, id Clerk `user_3Mk23RucT2rewjbm1cIzCoDdPaj`
- **Actuellement :** `accountStatus: "deleted"`, `deactivatedAt` et `deletedAt` = `2026-12-03T18:49:46Z`
- **À faire :** remettre `accountStatus` à `active` et vider `deactivatedAt` et `deletedAt`.

Cela révèle aussi un bug : la suppression a eu lieu **immédiatement**. Voir la correction F8 plus bas.

---

## 1. Comment la vérification a été faite

- Le code de l'app a été parcouru pour relever chaque appel à l'API : **112 routes** (méthode + chemin). Les routes de la spec que l'app n'appelle pas encore (admin, paiements) ont été ajoutées : **151 vérifications**.
- Chaque route a été appelée connecté avec le compte de test (utilisateur normal, pas partenaire), avec de vrais ids d'événement, de lieu et d'organisateur.
- **Route présente :** le serveur répond en JSON (200, ou un 4xx JSON comme `401`, `403`, `404 not_found`, `422`).
- **Route manquante :** le serveur répond avec la page HTML « Page not found » d'Odoo, ou un `405 Method Not Allowed` HTML quand le chemin n'existe que pour une autre méthode.
- Les champs des réponses ont été vérifiés sur les routes présentes (événements, lieux, organisateurs, profil, réglages, réservations, avis, tags, galerie).

## 2. Résumé

| | Nombre |
| --- | --- |
| Routes appelées par l'app | 112 |
| ...qui fonctionnent | **68** |
| ...qui manquent | **44** |
| Toutes les routes manquantes (y compris admin et paiements que l'app n'appelle pas encore) | **80** |
| Bugs et manques dans les routes présentes | **12** (section 4) |

Rien de nouveau n'a été construit depuis le dernier rapport : les 78 routes qu'il listait comme manquantes le sont toujours. Deux autres routes manquantes ont été trouvées : `DELETE /v1/me/avatar` et `POST /v1/reservations/:id/cancel`.

**Paiements (§ G, routes 145–152) :** nous n'avons pas encore de compte Stripe. À faire en dernier ; la section 5.6 indique ce qui peut être fait avant Stripe.

## 3. Corrigé depuis le dernier rapport

- **§ B.3 tags :** `GET /v1/tags?type=interest` renvoie maintenant 17 tags. ✅
- **§ B.4 valeurs d'accès :** les événements renvoient maintenant `free_ladies`, `paid`. ✅
- **§ C.4 galerie :** les éléments de `GET /v1/public/events/:id/gallery` ont `mediaType`, `thumbnailUrl`, `durationSec`. ✅
- **Liste des lieux :** `GET /v1/venues` pagine avec `nextCursor` (20 par page). ✅

---

## 4. Corrections sur les routes qui existent déjà

À faire en premier : ce sont de petits changements et l'app appelle déjà ces routes.

### F1. La route 131 renvoie une erreur 500 (bug)

- **Appel :** `GET /v1/venues/ee60a44d-c82b-4d17-a300-727b62981bf9/similar` (Jazz Music Bar) → `500 {"error": {"code": "internal_error"}}`.
- **Fonctionne :** Le 13e Art (liste vide).
- **Cause probable :** Jazz Music Bar a un `venueType` et des `musicStyles`, donc il passe par le code « même type ou mêmes styles » que le lieu vide évite. Regarder la trace dans le log Odoo.
- **Correction :** le domaine sur les styles compare probablement un many2many à une liste de noms, ou un lieu sans `location` casse le tri par distance. Ignorer les lieux sans `location` et chercher les styles par id de tag (`('music_style_ids', 'in', venue.music_style_ids.ids)`).
- **Terminé quand :** l'appel renvoie `200` avec jusqu'à 6 lieux, du plus proche au plus loin.

### F2. Les slugs de catégories perdent les lettres accentuées (bug)

- **Actuellement :** « Marché de Noël » → `march-de-no-l`, « Événement culturel » → `v-nement-culturel`.
- **Correction :** translittérer avant de créer le slug. En Python : `unicodedata.normalize('NFKD', s).encode('ascii', 'ignore').decode()`, puis minuscules, et remplacer tout ce qui n'est pas `[a-z0-9]` par `-`. Le `slugify` d'Odoo (`odoo.addons.http_routing.models.ir_http`) le fait déjà si on l'utilise à la place d'une regex maison.
- **Ensuite :** lancer un script unique pour recalculer les slugs des catégories existantes.
- **Terminé quand :** `marche-de-noel`, `evenement-culturel`.

### F3. `partyTypes` vide sur tous les événements, `musicStyles` sur la plupart (bug)

- **Actuellement :** les 11 événements ont `partyTypes: []`. Seule « Soirée Jazz » a des `musicStyles` (`["jazz"]`).
- **À vérifier :** le formulaire d'événement de l'admin (routes 78–79) enregistre-t-il les tags `party_type` et `music_style` sur l'événement ? Si tous les tags sont dans un seul champ, les séparer par `type` de tag à la sérialisation.
- **Terminé quand :** un événement créé dans l'admin avec des types de soirée et des styles les renvoie dans les routes 1 et 2. Compléter ensuite les événements existants.

### F4. Recherche et filtres sur la route 1 (§ C.1)

- **Actuellement :** `GET /v1/events` ignore tous les paramètres et renvoie une simple liste des 11 événements.
- **À construire :** lire les paramètres du tableau § C.1 et les ajouter au domaine de recherche :
  - `q` : `ilike` sur le titre, le nom du lieu, le nom de l'organisateur, les noms des artistes du line-up (domaine `|`).
  - `city` : `('venue_id.city', '=ilike', city)`.
  - `lat`/`lng`/`radiusKm` : préfiltre par rectangle en SQL, puis distance exacte (grand cercle) en Python ; remplir `distanceKm`.
  - `from`/`to` : chevauchement, `starts_at < to AND ends_at > from`. `liveAt` : `starts_at <= liveAt < ends_at`.
  - `venueTypes[]`, `musicGenres[]`, `partyTypes[]` : lire les paramètres répétés avec `request.httprequest.args.getlist('venueTypes[]')`.
  - `maxPriceCents`, `isFree`, `access[]`, `artistId`, `sort` (`startsAt`, `popular`, `distance`).
- **Pagination :** seulement si `limit` ou `cursor` est envoyé, répondre `{ items, nextCursor, hasMore }` avec `X-Total-Count`. Sans eux, garder la simple liste (anciennes versions de l'app).
- **Terminé quand :** `GET /v1/events?q=jazz` ne renvoie que « Soirée Jazz ».

### F5. Route 129 : `notifyNewEvents` manquant (§ D.7)

- **Actuellement :** `GET /v1/venues/:id` a `isFollowing` mais pas `notifyNewEvents`.
- **Correction :** ajouter `notifyNewEvents` (booléen) pour l'utilisateur connecté, lu dans la table des alertes de lieu (route 213 plus bas). `false` si non connecté.

### F6. La route 133 ne doit pas activer les alertes (§ D.7)

- Suivre et la cloche sont maintenant séparés. `PUT /v1/me/followed-venues/:id` ne doit plus accepter ni renvoyer `notifyNewEvents`.
- **Vérifié aujourd'hui (toujours incorrect) :** suivre Le 13e Art (`de397344-388f-4977-adc3-387e27e8c4af`) a répondu `{ "isFollowing": true, "followerCount": 1, "notifyNewEvents": true }` : suivre active donc toujours les alertes. `GET /v1/me/followed-venues` renvoie aussi `notifyNewEvents: true` sur l'élément. (Le suivi de test a été annulé juste après.)
- **Correction :** retirer `notifyNewEvents` de la table des suivis et des routes 133–135. Stocker les alertes uniquement dans la table des alertes de lieu (route 213). Si des suivis existants ont été enregistrés avec `notifyNewEvents = true`, déplacer ces lignes une fois dans la table des alertes, pour que personne ne perde des alertes sur lesquelles il compte.

### F7. Champs du profil (§ K.1)

- **Actuellement :** `GET /v1/me/profile` n'a ni `username`, ni `bio`, ni `dateOfBirth`, ni `emailVerified`.
- **À construire :** ajouter ces quatre champs au modèle du profil et à `GET`/`PATCH /v1/me/profile`.
  - `username` : 3 à 24 caractères, `^[a-z0-9._]+$`, pas de point au début ni à la fin, unique sans tenir compte de la casse (index SQL unique sur `lower(username)`), mots réservés bloqués. Conflit → `409 username_taken`. En générer un à `POST /v1/me/profile/init` pour les nouveaux utilisateurs.
  - `bio` ≤ 150 caractères. `dateOfBirth` date ISO, âge ≥ 16 ans. `emailVerified` vient de Clerk.

### F8. La suppression du compte doit attendre 30 jours (§ K.4)

- **Actuellement :** `POST /v1/me/profile/delete` met `accountStatus: "deleted"` tout de suite.
- **Correction :** mettre `accountStatus = "pendingDeletion"` et `scheduledDeletionAt = maintenant + 30 jours`. Tout de suite : libérer les billets « payer sur place » à venir et supprimer les blocages de places non payés.
- Ajouter la route 170 `POST /v1/me/profile/cancel-deletion` (section 5.8) et une tâche quotidienne qui fait la vraie suppression quand la date est passée.

### F9. Réglages : champ `language` (§ K.7)

- **Actuellement :** `GET /v1/me/settings` n'a pas de `language`.
- **Correction :** ajouter `language` (`en` | `fr`) à `GET`/`PATCH /v1/me/settings`.

### F10. Liste des réservations : bloc `summary` et nouveaux champs (§ H.1, § H.2)

- **Actuellement :** `GET /v1/me/reservations` renvoie `{ active, past, nextCursor, hasMore }`, sans `summary`.
- **À construire :** ajouter `summary { totalSavingsCents, currency, bookingsCount, ticketsCount, activeCount }`, calculé sur **toutes** les réservations de l'utilisateur, pas seulement la page.
- Ajouter à chaque réservation et chaque billet les champs § H.1 (`bookingRef`, `paymentMode`, `paymentStatus`, `paidCents`, `dueCents`, `releaseAt`, `savingsCents`, et sur le billet `paymentStatus`, `chargedPriceCents`, `qrValue`, `checkedInAt`). Le compte de test n'a pas de réservation, donc ces champs n'ont pas été vérifiés un par un.

### F11. Avis : blocs `summary` et `stats` (§ I.4, § I.6)

- **Avis d'un organisateur** (`GET /v1/organizers/:id/reviews`) : ajouter `summary { average, count, breakdown { "5".."1" } }` à côté de `items`.
- **Mes avis** (`GET /v1/me/reviews`) : renvoie `totals { publishedCount, draftCount, averageRating }` ; la spec demande `stats { count, averageGiven, helpfulReceived }`, le filtre `type=event|venue|organizer`, et `targetType` + `target { id, name, imageUrl }` sur chaque élément. `helpfulCount` doit être réel.
- `PATCH`/`DELETE /v1/reviews/:id` doivent aussi marcher pour les avis de lieu et d'organisateur.

### F12. Événements similaires : `distanceKm` (§ C.5)

- `GET /v1/events/:id/similar` doit accepter `lat`, `lng` et remplir `distanceKm`. La route 6 (`upcoming-by-venue-or-organizer`) doit accepter `from`.

---

## 5. Routes manquantes et comment les construire

Règles communes à toutes les nouvelles routes (spec § A) :

- **Contrôleur :** même modèle que les contrôleurs `/v1` existants (vérification du JWT Clerk, enveloppe d'erreur JSON `{ "error": { "code", "message", "details" } }`, camelCase, ISO-8601 UTC, montants en centimes entiers).
- **Ajouter une méthode à un chemin qui existe déjà** (par exemple `POST /v1/organizers/:id/reviews` alors que `GET` existe) : Odoo répond `405` quand le chemin n'est enregistré que pour d'autres méthodes. Ajouter la méthode au `methods=[...]` de la route existante, ou enregistrer une seconde route sur le même chemin avec la nouvelle méthode.
- **Listes :** pagination par curseur, `limit` (20 par défaut, 100 max), `{ items, nextCursor, hasMore }`.
- **Appels non connectés** sur `/v1/me/*` → `401`. Id inconnu → `404 not_found`.
- **PUT/DELETE idempotents** (suivre, voter, enregistrer) : deux appels donnent le même résultat, jamais `409`.

L'ordre ci-dessous suit ce qui débloque le plus d'écrans de l'app.

### 5.1 Alertes de lieu (§ D.7) : routes 213–214

| Route | Méthode | Chemin |
| --- | --- | --- |
| 213 | PUT | `/v1/me/venue-alerts/:venueId` |
| 214 | DELETE | `/v1/me/venue-alerts/:venueId` |

- **Modèle :** `goswing.venue.alert` (`user_id`, `venue_id`, paire unique). Séparé du suivi des lieux.
- **PUT :** créer si absent → `{ "venueId", "notifyNewEvents": true }`. **DELETE :** supprimer si présent → `{ "venueId", "notifyNewEvents": false }`.
- **Effet :** quand un événement est publié dans ce lieu, envoyer à chaque utilisateur qui a l'alerte un push « Nouvel événement à {lieu} : {titre} », une fois par événement, sauf à ceux qui ont coupé les notifications d'événements.
- Voir aussi F5 (renvoyer `notifyNewEvents` sur la route 129).

### 5.2 Musique (§ J) : routes 160–167

La page événement affiche déjà les cartes musique et attend ces routes.

| Route | Méthode | Chemin |
| --- | --- | --- |
| 160 | GET | `/v1/events/:id/music` |
| 161 | POST | `/v1/events/:id/music/unlock` |
| 162 | GET | `/v1/events/:id/vote-list` |
| 163 | PUT | `/v1/vote-lists/:voteListId/tracks/:trackId/vote` |
| 164 | DELETE | `/v1/vote-lists/:voteListId/tracks/:trackId/vote` |
| 165 | GET | `/v1/me/saved-songs` |
| 166 | PUT | `/v1/me/saved-songs` |
| 167 | DELETE | `/v1/me/saved-songs/:id` |

**Modèles (noms suggérés) :**
- Sur l'événement : `music_mode` (`both|suggest|vote|none`), `suggestions_close_at`, `suggestions_per_user`, `voting_requires_ticket` (§ J.1).
- `goswing.vote.list` : `event_id`, `title`, `status` (`draft|open|closed`), `opens_at`, `closes_at`, `votes_per_user`. Au plus une liste `open` par événement.
- `goswing.vote.list.track` : `vote_list_id`, `title`, `artist_name`, `artwork_url`, `preview_url`, `duration_sec`, `provider`, `provider_track_id`, `from_suggestion_id`.
- `goswing.vote` : `track_id`, `user_id`, paire unique.
- `goswing.music.unlock` : `user_id`, `event_id`, paire unique.
- `goswing.saved.song` : `user_id`, `provider`, `provider_track_id`, champs du titre, `event_id`, unique sur (utilisateur, provider, provider_track_id).

**Logique :**
- **160 :** calculer `phase` à partir des horaires (`before|live|ended`). `suggestions.canSuggest` = le mode permet de suggérer, avant la date limite, l'utilisateur a un billet, sous la limite ; sinon `reason` (`no_ticket|closed|limit_reached|mode_disabled`). `voting.canVote` = une liste est ouverte et l'utilisateur a un billet ou un déverrouillage (sauf si `votingRequiresTicket`) ; `unlockedBy` = `ticket|venue_code|null`.
- **161 :** corps `{ "venueCode" }`. Valide seulement si `startsAt <= maintenant < endsAt` et si le code est le code actuel de l'événement (route 180). Enregistrer le déverrouillage et compter une visite pour l'affluence (§ D.8). Erreurs `422` avec `details.reason` = `invalid_code|not_started|ended`.
- **162 :** la liste ouverte, titres triés par `voteCount` décroissant, avec `votedByMe` et `myVotesLeft`. `404` si aucune liste n'est ouverte. L'app interroge toutes les 5 s : envoyer un `ETag` (hash des votes) et répondre `304` quand `If-None-Match` correspond.
- **163/164 :** vérifier l'accès (`403 voting_locked`), la liste ouverte (`409 voting_closed`), les votes restants (`422`, `details.reason: "no_votes_left"`). Renvoyer `{ voteCount, votedByMe, myVotesLeft }`. Utiliser une contrainte unique pour qu'un double appui ne compte pas deux fois.
- **165–167 :** liste des titres enregistrés, ajout idempotent (`201`), suppression (`204`).
- **Aussi (§ J.3) :** `POST /v1/events/:id/song-suggestions` doit appliquer la date limite (`409`, `suggestions_closed`), le mode (`422`, `mode_disabled`) et la limite par utilisateur (`422 suggestion_limit`), et accepter `previewUrl` et `durationSec` en option.

### 5.3 Musique côté admin (§ L.6–L.8) : routes 176–181

| Route | Méthode | Chemin |
| --- | --- | --- |
| 176 | GET | `/v1/admin/events/:id/vote-lists` |
| 177 | POST | `/v1/admin/events/:id/vote-lists` |
| 178 | PATCH | `/v1/admin/vote-lists/:id` |
| 179 | DELETE | `/v1/admin/vote-lists/:id` |
| 180 | GET | `/v1/admin/events/:id/venue-code` |
| 181 | POST | `/v1/admin/events/:id/venue-code/rotate` |

- **Accès :** même rattachement à l'organisateur que les autres routes `/v1/admin/*`. Rôles `admin` et `dj`. Non partenaire → `403 no_organizer` (comme `/v1/admin/song-suggestions` aujourd'hui).
- **177 :** créer une liste à partir de `trackIds`, `fromSuggestionIds` (copier le titre de la suggestion) ou `tracks` (format Deezer). **178 :** modifier, ou `{ "status": "open"|"closed" }` ; une seconde liste ouverte → `409 conflict`. **179 :** brouillons seulement, `204`.
- **180/181 :** stocker `venue_code` et `venue_code_rotates_at` sur l'événement. Format du code `GSVENUE:evt=<eventId>;c=<6 caractères aléatoires>`. Rotation toutes les 24 h (tâche) ou à la demande (181).
- **Aussi :** la création/modification d'événement (routes 78–79) accepte `musicSettings` (§ L.1), et la route 108 renvoie `suggestionCount` par titre.

### 5.4 Artistes et line-ups (§ F, § L.4–L.5) : routes 137–144, 172–175

| Route | Méthode | Chemin |
| --- | --- | --- |
| 137 | GET | `/v1/discover/artists` |
| 138 | GET | `/v1/artists` |
| 139 | GET | `/v1/artists/:id` |
| 140 | GET | `/v1/artists/:id/gigs` |
| 141 | GET | `/v1/events/:id/lineup` |
| 142 | PUT | `/v1/me/followed-artists/:artistId` |
| 143 | DELETE | `/v1/me/followed-artists/:artistId` |
| 144 | GET | `/v1/me/followed-artists` |
| 172 | GET | `/v1/admin/artists` |
| 173 | POST | `/v1/admin/artists` |
| 174 | PATCH | `/v1/admin/artists/:id` |
| 175 | PUT | `/v1/admin/events/:id/lineup` |

- **Modèles :** `goswing.artist` (`uuid`, `slug`, `name`, `normalized_name` unique, `kind`, `avatar_url`, `cover_image_url`, `bio`, `city`, `genre_ids` → tags `music_style` (5 max), champs de liens, `spotify_artist_id`, `is_verified`, `created_by_organizer_id`). `goswing.event.artist` (`event_id`, `artist_id`, `role`, `set_starts_at`, `set_ends_at`, `is_headliner`, `sort_order`). `goswing.artist.follow` (`user_id`, `artist_id`, `notify_gigs`, paire unique).
- **139** accepte un uuid ou un slug. `playsWith` = lieux et organisateurs distincts des dates de l'artiste sur les 12 derniers mois, 6 max. `gigsThisMonth` = nombre d'événements publiés ce mois-ci.
- **140** `when=upcoming|past`. **141** trié par `sort_order`, puis `set_starts_at`.
- **142** corps optionnel `{ "notifyGigs" }` ; renvoie `{ artistId, isFollowing, followerCount, notifyGigs }`.
- **173** récupérer-ou-créer sur le nom normalisé (minuscules, sans accents, espaces simples) : `201 { artistId, created: true }` ou `200 { created: false }`. **174** seulement l'organisateur créateur, et seulement tant que l'artiste n'est pas revendiqué, sinon `403`.
- **175** remplace tout le line-up et renvoie le format de la 141. Accepter aussi `lineup` dans la création/modification d'événement (§ L.1), et remplir `lineupPreview` (3 max, têtes d'affiche d'abord) dans le format événement.
- **137 :** les artistes avec au moins une date publiée dans la période et la zone, classés. `city` ou `lat`/`lng` obligatoire. Les classements peuvent être calculés toutes les heures (§ M).
- Ajouter `artistId` aux filtres de la route 1 (F4).

### 5.5 Avis (§ I) : routes 154–159

| Route | Méthode | Chemin |
| --- | --- | --- |
| 154 | GET | `/v1/me/review-eligibility` |
| 155 | POST | `/v1/venues/:id/reviews` |
| 156 | POST | `/v1/organizers/:id/reviews` (aujourd'hui `405` : seul GET existe) |
| 157 | GET | `/v1/venues/:id/reviews` |
| 158 | GET | `/v1/events/:id/reviews` (aujourd'hui `405` : seul POST existe) |
| 159 | PUT / DELETE | `/v1/reviews/:id/helpful` |

- **Modèle :** étendre le modèle des avis avec `target_type` (`event|venue|organizer`), `venue_id`, `organizer_id`, `reservation_id`. Unique sur (utilisateur, cible, réservation). `goswing.review.helpful` (`review_id`, `user_id`, paire unique).
- **Règle de la 154 :** un avis par cible et par réservation passée ayant au moins un billet scanné. Tant que le scan à l'entrée n'est pas utilisé partout, accepter aussi une réservation `confirmed` dont l'événement est terminé (§ N.7). Renvoyer un élément par (réservation × événement, lieu, organisateur) avec `reviewed` vrai/faux. Filtres `targetType`, `targetId`.
- **155/156 :** corps `{ reservationId, rating 1..5, comment ≤ 500 }`. Pas éligible → `403 review_not_eligible` ; déjà noté → `409 conflict`. Recalculer la `rating` du lieu ou de l'organisateur après chaque écriture.
- **157/158 :** `{ summary { average, count, breakdown }, items [...], nextCursor, hasMore }` ; les éléments ont `helpfulCount`, `isHelpfulByMe`, `adminReply`.
- **159 :** renvoie `{ helpfulCount, isHelpfulByMe }`. Son propre avis → `403`.
- Voir aussi F11.

### 5.6 Paiement et réservations (§ G, § H) : routes 145–153 et annulation

**En attente de Stripe.** Nous n'avons pas encore de compte Stripe. Ce qui peut être construit dès maintenant, sans Stripe :

| Route | Méthode | Chemin | Besoin de Stripe ? |
| --- | --- | --- | --- |
| 145 | POST | `/v1/reservation-holds` | Non |
| 146 | PATCH | `/v1/reservation-holds/:holdId` | Non |
| 147 | DELETE | `/v1/reservation-holds/:holdId` | Non |
| — | POST | `/v1/reservations/:id/cancel` (Phase 2 L.4) | Non |
| 153 | PATCH | `/v1/reservations/:id` (aujourd'hui `405` : seul GET existe) | Non |
| 148 | POST | `/v1/reservations/:id/payments` | Oui |
| 149 | GET | `/v1/payments/:paymentId` | Oui |
| 150 | POST | `/v1/webhooks/payments/:provider` | Oui |
| 151 | POST | `/v1/me/payment-methods/setup` (aujourd'hui `405`) | Oui |
| 152 | GET | `/v1/me/payments` | En partie (la liste peut exister, vide) |

**Sans Stripe :**
- **145–147 blocages :** modèle `goswing.reservation.hold` (`user_id`, `event_id`, quantités par type de billet, `expires_at`). Créer un blocage réserve les places 10 minutes ; `seatsAvailable` sur les types de billets doit retirer les blocages actifs. Renvoyer le bloc `pricing` (§ G.1, avec `savingsCents`). PATCH recalcule le prix et prolonge à maintenant + 10 min ; expiré → `410 hold_expired`. DELETE `204`, idempotent. Erreurs `422 sold_out`, `outside_sales_window`, `max_per_order`.
- **`POST /v1/reservations` (§ G.4) :** accepter `holdId`, `paymentMode` (`payNow|payAtVenue`), `showOnProfile`. `payAtVenue` sur un événement sans `payAtVenueEnabled` → `422 pay_at_venue_disabled`. Stocker `paymentStatus` par billet (`paid|unpaid|free|released|refunded`). « Payer sur place » peut être entièrement utilisé avant Stripe.
- **Annulation :** seulement pour les réservations « payer sur place » sans billet payé ; sinon `409 conflict`. Libère les places.
- **153 :** `{ "showOnProfile": bool }`, enregistré, renvoie la réservation.
- **Tâches (§ M) :** expiration des blocages chaque minute ; libération des billets « payer sur place » à `lastEntryAt` (ou début + 2 h), avec rappels 2 h et 30 min avant.

**Avec Stripe (plus tard) :** la 148 crée un PaymentIntent au prix calculé côté serveur et renvoie `clientSecret` ; la 150 vérifie la signature Stripe et passe paiement et billets à `paid` en une seule transaction, idempotente sur l'id d'événement Stripe ; l'app ne marque jamais elle-même un paiement comme payé. L'app interroge la 149 jusqu'à `succeeded|failed`. La 151 crée un SetupIntent.

### 5.7 Lieux sur Découvrir (§ E.1) : route 136

| Route | Méthode | Chemin |
| --- | --- | --- |
| 136 | GET | `/v1/discover/places` |

- `city` ou `lat`/`lng` obligatoire, `period=week|month`, `venueTypes[]`, `limit` (30 max).
- Réponse `{ items: [ { rank, score, venue } ], period { from, to } }`.
- Score : réservations de la période aux événements du lieu + nouveaux abonnés + nombre d'avis × note moyenne, normalisé par ville. Calcul toutes les heures.

### 5.8 Profil et compte (§ K) : routes 168–171 et suppression de l'avatar

| Route | Méthode | Chemin |
| --- | --- | --- |
| 168 | GET | `/v1/usernames/:username/availability` |
| 169 | POST | `/v1/me/avatar` (multipart) |
| — | DELETE | `/v1/me/avatar` |
| 170 | POST | `/v1/me/profile/cancel-deletion` |
| 171 | POST | `/v1/me/data-export` |

- **168 :** `{ username, available, reason }`, `reason` = `taken|reserved|invalid|null`. Le nom d'utilisateur actuel de l'appelant est `available: true`. Limite ~30/min par utilisateur. Nécessite F7.
- **169 :** champ multipart `file` (JPEG/PNG/HEIC/WebP, ≤ 10 Mo). Stocker en pièce jointe, redimensionner à 512 px, mettre une URL publique dans `avatarUrl` du profil. `201 { avatarUrl }`. **DELETE :** l'effacer, `204`.
- **170 :** `pendingDeletion` → `active`, vider `scheduledDeletionAt`. Nécessite F8.
- **171 :** `202 { requestId, estimatedReadyAt }` ; mettre en file une tâche qui prépare un ZIP/JSON des données de l'utilisateur et envoie un lien par e-mail sous 48 h. Une seule demande ouverte à la fois (`409`).

### 5.9 Social (§ Q) : routes 186–211

| Route | Méthode | Chemin |
| --- | --- | --- |
| 186 | POST | `/v1/media` |
| 187 | GET | `/v1/users/:idOrUsername` |
| 188 | GET | `/v1/users/:id/posts` |
| 189 / 190 | POST / DELETE | `/v1/users/:id/follow` |
| 191 | GET | `/v1/users/:id/followers` |
| 192 | GET | `/v1/users/:id/following` |
| 193 | POST | `/v1/posts` |
| 194 / 195 / 196 | GET / PATCH / DELETE | `/v1/posts/:id` |
| 197 | POST | `/v1/posts/:id/report` |
| 198 | POST | `/v1/stories` |
| 199 | GET | `/v1/users/:id/stories` |
| 200 | POST | `/v1/stories/:id/views` |
| 201 | GET | `/v1/stories/:id/viewers` |
| 202 | GET | `/v1/me/stories/archive` |
| 203 | GET | `/v1/users/:id/highlights` |
| 204 / 206 / 207 | GET / PATCH / DELETE | `/v1/highlights/:id` |
| 205 | POST | `/v1/highlights` |
| 208 | GET | `/v1/organizers/:id/posts` |
| 209 | GET | `/v1/venues/:id/posts` |
| 210 | POST | `/v1/admin/organizers/:id/posts` |
| 211 | DELETE | `/v1/admin/posts/:id` |

- **Modèles :** `goswing.media` (fichier envoyé, `status` `processing|ready`, type, url, vignette, taille, durée) ; `goswing.post` (auteur utilisateur ou organisateur, légende, lieu, médias) ; `goswing.post.report` ; `goswing.user.follow` (abonné, suivi, unique, pas d'auto-abonnement → `409`) ; `goswing.story` (auteur, média, `expires_at` = création + 24 h) ; `goswing.story.view` (unique par spectateur, les vues de l'auteur ne comptent pas) ; `goswing.highlight` (propriétaire, titre, couverture, stories ordonnées).
- **Commencer par la 187 :** l'app utilise `GET /v1/users/me` pour savoir si l'API sociale est en ligne. Tant qu'elle ne répond pas `200`, l'onglet profil reste sur les données locales.
- **186 :** envoi multipart ; images redimensionnées, vidéos converties en MP4 H.264 avec vignette par une tâche en file. Les fichiers non rattachés sous 24 h sont supprimés (tâche).
- Détail de chaque format : § Q de la spec.

### 5.10 Scan à l'entrée et paiement sur place (§ L.9) : routes 182–185

| Route | Méthode | Chemin |
| --- | --- | --- |
| 182 | POST | `/v1/admin/checkins` |
| 183 | DELETE | `/v1/admin/checkins/:checkinId` |
| 184 | POST | `/v1/admin/tickets/:ticketId/collect-payment` |
| 185 | GET | `/v1/admin/events/:id/guests` |

- Rôles `admin`, `entrance_manager`. Utiliser la table existante `ticket_checkins` pour que `checkedInAt` soit l'heure réelle du scan.
- **182 :** `{ eventId, qrValue }` ou `{ eventId, ticketCode }`. Billet payé ou gratuit → scanné, `result: "checked_in"`. Billet « payer sur place » non payé → `result: "payment_due"`, pas scanné. Erreurs `409 already_checked_in` (avec l'heure du premier scan), `422 wrong_event`, `404`, `410` (billet libéré). Chaque scan compte une visite pour l'affluence (§ D.8).
- **184 :** `{ method: cash|card_terminal, amountCents, checkInAfterPayment }` → billet `paid` avec `paidVia: "door"`, enregistré comme transaction sur place dans les finances. Pas besoin de Stripe.
- **185 :** recherche des invités (`q`, `status`), liste paginée.

---

## 6. Tâches de fond à ajouter (§ M)

| Tâche | Quand | Nécessaire pour |
| --- | --- | --- |
| Expiration des blocages | chaque minute | 5.6 |
| Libération « payer sur place » + rappels | chaque minute / 5 min | 5.6 |
| Statut des événements `published → live → completed` | chaque minute | pages événement |
| Suppression du compte après 30 jours | chaque jour | F8 |
| Export des données | en file | 5.8 |
| Rotation du code du lieu | toutes les 24 h | 5.3 |
| Classements (lieux, artistes) | toutes les heures | 5.4, 5.7 |
| Moyennes des notes | à chaque avis | 5.5 |
| Expiration des stories, nettoyage des médias, conversion vidéo | 5 min / heure / en file | 5.9 |
| Affluence | chaque jour + toutes les 5 min | route 212 (déjà en ligne) |

## 7. Ordre conseillé

1. Restaurer le compte de test (section 0).
2. Corrections F1–F12 sur les routes existantes.
3. Alertes de lieu (5.1).
4. Musique (5.2), puis musique côté admin (5.3).
5. Artistes et line-ups (5.4).
6. Avis (5.5).
7. Réservation sans Stripe : blocages, payer sur place, annulation, scan à l'entrée (5.6, 5.10).
8. Lieux sur Découvrir (5.7), profil et compte (5.8).
9. Social (5.9).
10. Paiements Stripe (148–152) une fois le compte créé.

## 8. Comment nous revérifierons

Quand un bloc est terminé, prévenez-nous : nous relançons la même vérification (connecté, toutes les routes, champs des réponses) et renvoyons un rapport à jour. Une route est considérée comme terminée quand elle répond en JSON au format de la spec pour un vrai id, avec les bons codes d'erreur dans les cas listés plus haut.
