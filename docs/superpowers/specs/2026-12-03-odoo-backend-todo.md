# Odoo backend: what's missing and how to build it

**Date:** 2026-12-03
**Server:** `https://web.gooswing.com`
**For:** the Odoo developer (OPTIDEEP)
**Full contract (request and response shapes):** [REST API Phase 4 spec](2026-11-27-rest-api-phase-4-redesign-routes.md). This document says *what* is missing and *how* to build it; the spec stays the reference for every field. Section numbers like "§ G.1" point to the spec.
**Previous report:** [Phase 4 status](2026-12-03-odoo-phase-4-status.md)
**French version:** [2026-12-03-odoo-backend-todo.fr.md](2026-12-03-odoo-backend-todo.fr.md)

---

## 0. First: please restore the test account

During this check, our test script sent `POST /v1/me/profile/deactivate` and `POST /v1/me/profile/delete` to the test account by mistake. Both answered `200` and the account is now deleted on the Odoo side.

- **Account:** `goswing.simtest+clerk_test@example.com`, Clerk id `user_3Mk23RucT2rewjbm1cIzCoDdPaj`
- **Now:** `accountStatus: "deleted"`, `deactivatedAt` and `deletedAt` = `2026-12-03T18:49:46Z`
- **Please:** set `accountStatus` back to `active` and clear `deactivatedAt` and `deletedAt`.

This also shows a bug: deletion happened **immediately**. See fix F8 below.

---

## 1. How this was checked

- The app's code was scanned for every API call: **112 routes** (method + path). The spec routes the app doesn't call yet (admin, payments) were added: **151 checks**.
- Every route was called signed in as the test account (normal user, not a partner), with real event, venue and organizer IDs.
- **Route exists:** the server answers in JSON (200, or a JSON 4xx such as `401`, `403`, `404 not_found`, `422`).
- **Route missing:** the server answers with Odoo's HTML "Page not found", or HTML `405 Method Not Allowed` when the path exists for another method only.
- Response fields were checked on the routes that exist (events, venues, organizers, profile, settings, bookings, reviews, tags, gallery).

## 2. Summary

| | Count |
| --- | --- |
| Routes the app calls | 112 |
| ...that work | **68** |
| ...that are missing | **44** |
| All missing routes (including admin and payments the app doesn't call yet) | **80** |
| Bugs and gaps in routes that exist | **12** (section 4) |

Nothing new was built since the last report: the 78 routes it listed as missing are still missing. Two more missing routes were found: `DELETE /v1/me/avatar` and `POST /v1/reservations/:id/cancel`.

**Payments (§ G, routes 145–152):** we don't have a Stripe account yet. Build them last; section 5.6 says what can be done before Stripe exists.

## 3. Fixed since the last report

- **§ B.3 tags:** `GET /v1/tags?type=interest` now returns 17 tags. ✅
- **§ B.4 access values:** events now return `free_ladies`, `paid`. ✅
- **§ C.4 gallery:** `GET /v1/public/events/:id/gallery` items have `mediaType`, `thumbnailUrl`, `durationSec`. ✅
- **Venues list:** `GET /v1/venues` paginates with `nextCursor` (20 per page). ✅

---

## 4. Fixes to routes that already exist

Do these first: they're small and the app already calls these routes.

### F1. Route 131 returns 500 (bug)

- **Call:** `GET /v1/venues/ee60a44d-c82b-4d17-a300-727b62981bf9/similar` (Jazz Music Bar) → `500 {"error": {"code": "internal_error"}}`.
- **Works:** Le 13e Art (empty list).
- **Likely cause:** Jazz Music Bar has `venueType` and `musicStyles` set, so it goes down the "same type or same music styles" path that the empty venue skips. Check the Odoo log for the traceback.
- **Fix:** the domain on music styles is probably comparing a many2many with a list of names, or a `None` location breaks the distance sort. Guard venues without `location`, and search music styles by tag id (`('music_style_ids', 'in', venue.music_style_ids.ids)`).
- **Done when:** the call returns `200` with up to 6 venues, nearest first.

### F2. Category slugs drop accented letters (bug)

- **Now:** "Marché de Noël" → `march-de-no-l`, "Événement culturel" → `v-nement-culturel`.
- **Fix:** transliterate before slugifying. In Python: `unicodedata.normalize('NFKD', s).encode('ascii', 'ignore').decode()`, then lower-case and replace non `[a-z0-9]` by `-`. Odoo's `slugify` from `odoo.addons.http_routing.models.ir_http` already does this if you call it instead of a custom regex.
- **Then:** run a one-time script to recompute slugs on existing categories.
- **Done when:** `marche-de-noel`, `evenement-culturel`.

### F3. `partyTypes` empty on every event, `musicStyles` on most (bug)

- **Now:** all 11 events have `partyTypes: []`. Only "Soirée Jazz" has `musicStyles` (`["jazz"]`).
- **Check:** does the admin event form (routes 78–79) save `party_type` and `music_style` tags on the event? If the tags are saved under one tag field, split them by tag `type` when serializing.
- **Done when:** events created with party types and music styles in the admin return them in routes 1 and 2. Then fill the existing events.

### F4. Event search and filters on route 1 (§ C.1)

- **Now:** `GET /v1/events` ignores every parameter and returns a plain list of all 11 events.
- **Build:** read the parameters in the § C.1 table and add them to the search domain:
  - `q`: `ilike` on title, venue name, organizer name, line-up artist names (`|` domain).
  - `city`: `('venue_id.city', '=ilike', city)`.
  - `lat`/`lng`/`radiusKm`: bounding-box prefilter in SQL, then exact great-circle distance in Python; fill `distanceKm`.
  - `from`/`to`: overlap, `starts_at < to AND ends_at > from`. `liveAt`: `starts_at <= liveAt < ends_at`.
  - `venueTypes[]`, `musicGenres[]`, `partyTypes[]`: read repeated params with `request.httprequest.args.getlist('venueTypes[]')`.
  - `maxPriceCents`, `isFree`, `access[]`, `artistId`, `sort` (`startsAt`, `popular`, `distance`).
- **Paging:** only when `limit` or `cursor` is sent, answer `{ items, nextCursor, hasMore }` and `X-Total-Count`. Without them, keep the plain list (old app builds).
- **Done when:** `GET /v1/events?q=jazz` returns only "Soirée Jazz".

### F5. Route 129: `notifyNewEvents` missing (§ D.7)

- **Now:** `GET /v1/venues/:id` has `isFollowing` but no `notifyNewEvents`.
- **Fix:** add `notifyNewEvents` (bool) for the signed-in user, read from the venue alerts table (route 213 below). `false` when signed out.

### F6. Route 133 must not turn alerts on (§ D.7)

- Following and the bell are now separate. `PUT /v1/me/followed-venues/:id` must stop accepting and returning `notifyNewEvents`.
- **Checked today (still wrong):** following Le 13e Art (`de397344-388f-4977-adc3-387e27e8c4af`) answered `{ "isFollowing": true, "followerCount": 1, "notifyNewEvents": true }`, so following still turns alerts on. `GET /v1/me/followed-venues` also returns `notifyNewEvents: true` on the item. (The test follow was undone right after.)
- **Fix:** remove `notifyNewEvents` from the follow table and from routes 133–135. Store alerts only in the venue alerts table (route 213). If existing follows were saved with `notifyNewEvents = true`, move those rows into the alerts table once, so nobody loses alerts they rely on.

### F7. Profile fields (§ K.1)

- **Now:** `GET /v1/me/profile` has no `username`, `bio`, `dateOfBirth`, `emailVerified`.
- **Build:** add the four fields to the user profile model and to `GET`/`PATCH /v1/me/profile`.
  - `username`: 3–24 chars, `^[a-z0-9._]+$`, no dot at start or end, unique case-insensitive (SQL unique index on `lower(username)`), reserved words blocked. Conflict → `409 username_taken`. Generate one at `POST /v1/me/profile/init` for new users.
  - `bio` ≤ 150 chars. `dateOfBirth` ISO date, age ≥ 16. `emailVerified` comes from Clerk.

### F8. Account deletion must wait 30 days (§ K.4)

- **Now:** `POST /v1/me/profile/delete` sets `accountStatus: "deleted"` at once.
- **Fix:** set `accountStatus = "pendingDeletion"` and `scheduledDeletionAt = now + 30 days`. At once: release future pay-at-venue tickets and drop unpaid holds.
- Add route 170 `POST /v1/me/profile/cancel-deletion` (section 5.8) and a daily job that runs the real deletion when the date passes.

### F9. Settings: `language` field (§ K.7)

- **Now:** `GET /v1/me/settings` has no `language`.
- **Fix:** add `language` (`en` | `fr`) to `GET`/`PATCH /v1/me/settings`.

### F10. Bookings list: `summary` block and new fields (§ H.1, § H.2)

- **Now:** `GET /v1/me/reservations` returns `{ active, past, nextCursor, hasMore }`, with no `summary`.
- **Build:** add `summary { totalSavingsCents, currency, bookingsCount, ticketsCount, activeCount }`, computed over **all** the user's bookings, not just the page.
- Add to each booking and ticket the § H.1 fields (`bookingRef`, `paymentMode`, `paymentStatus`, `paidCents`, `dueCents`, `releaseAt`, `savingsCents`, ticket `paymentStatus`, `chargedPriceCents`, `qrValue`, `checkedInAt`). The test account has no bookings, so these weren't checked one by one.

### F11. Reviews: `summary` and `stats` blocks (§ I.4, § I.6)

- **Organizer reviews** (`GET /v1/organizers/:id/reviews`): add `summary { average, count, breakdown { "5".."1" } }` next to `items`.
- **My reviews** (`GET /v1/me/reviews`): returns `totals { publishedCount, draftCount, averageRating }`; the spec asks for `stats { count, averageGiven, helpfulReceived }`, `type=event|venue|organizer` filtering, and `targetType` + `target { id, name, imageUrl }` on each item. `helpfulCount` must be real.
- `PATCH`/`DELETE /v1/reviews/:id` must also work for venue and organizer reviews.

### F12. Similar events: `distanceKm` (§ C.5)

- `GET /v1/events/:id/similar` should accept `lat`, `lng` and fill `distanceKm`. Route 6 (`upcoming-by-venue-or-organizer`) should accept `from`.

---

## 5. Missing routes and how to build them

General rules for every new route (spec § A):

- **Controller:** same pattern as the existing `/v1` controllers (Clerk JWT check, JSON error envelope `{ "error": { "code", "message", "details" } }`, camelCase, ISO-8601 UTC, money in integer cents).
- **Adding a method to a path that already exists** (for example `POST /v1/organizers/:id/reviews` while `GET` exists): Odoo answers `405` when the path is registered for other methods only. Add the method to the existing route's `methods=[...]`, or register a second route on the same path with the new method.
- **Lists:** cursor paging, `limit` (default 20, max 100), `{ items, nextCursor, hasMore }`.
- **Signed-out calls** to `/v1/me/*` → `401`. Unknown ids → `404 not_found`.
- **Idempotent** PUT/DELETE (follow, vote, save): calling twice returns the same result, never `409`.

Order below follows what unblocks the most app screens.

### 5.1 Venue alerts (§ D.7): routes 213–214

| Route | Method | Path |
| --- | --- | --- |
| 213 | PUT | `/v1/me/venue-alerts/:venueId` |
| 214 | DELETE | `/v1/me/venue-alerts/:venueId` |

- **Model:** `goswing.venue.alert` (`user_id`, `venue_id`, unique pair). Separate from venue follows.
- **PUT:** create if missing → `{ "venueId", "notifyNewEvents": true }`. **DELETE:** remove if present → `{ "venueId", "notifyNewEvents": false }`.
- **Effect:** when an event at that venue is published, send each user with an alert one push "New event at {venue}: {title}", once per event, skipping users who turned off event notifications.
- Also F5 (return `notifyNewEvents` on route 129).

### 5.2 Music (§ J): routes 160–167

The event page already shows the music cards and waits for these.

| Route | Method | Path |
| --- | --- | --- |
| 160 | GET | `/v1/events/:id/music` |
| 161 | POST | `/v1/events/:id/music/unlock` |
| 162 | GET | `/v1/events/:id/vote-list` |
| 163 | PUT | `/v1/vote-lists/:voteListId/tracks/:trackId/vote` |
| 164 | DELETE | `/v1/vote-lists/:voteListId/tracks/:trackId/vote` |
| 165 | GET | `/v1/me/saved-songs` |
| 166 | PUT | `/v1/me/saved-songs` |
| 167 | DELETE | `/v1/me/saved-songs/:id` |

**Models (suggested names):**
- On the event: `music_mode` (`both|suggest|vote|none`), `suggestions_close_at`, `suggestions_per_user`, `voting_requires_ticket` (§ J.1).
- `goswing.vote.list`: `event_id`, `title`, `status` (`draft|open|closed`), `opens_at`, `closes_at`, `votes_per_user`. At most one `open` per event.
- `goswing.vote.list.track`: `vote_list_id`, `title`, `artist_name`, `artwork_url`, `preview_url`, `duration_sec`, `provider`, `provider_track_id`, `from_suggestion_id`.
- `goswing.vote`: `track_id`, `user_id`, unique pair.
- `goswing.music.unlock`: `user_id`, `event_id`, unique pair.
- `goswing.saved.song`: `user_id`, `provider`, `provider_track_id`, title fields, `event_id`, unique on (user, provider, provider_track_id).

**Logic:**
- **160:** compute `phase` from event times (`before|live|ended`). `suggestions.canSuggest` = mode allows suggest, before the cutoff, user has a ticket, under the limit; otherwise `reason` (`no_ticket|closed|limit_reached|mode_disabled`). `voting.canVote` = a list is open and the user has a ticket or an unlock (unless `votingRequiresTicket`); `unlockedBy` = `ticket|venue_code|null`.
- **161:** body `{ "venueCode" }`. Valid only while `startsAt <= now < endsAt` and the code equals the event's current code (route 180). Store the unlock and count one visit for popular times (§ D.8). Errors `422` with `details.reason` = `invalid_code|not_started|ended`.
- **162:** the open list, tracks sorted by `voteCount` desc, with `votedByMe` and `myVotesLeft`. `404` when no list is open. The app polls every 5 s: send an `ETag` (hash of the vote counts) and answer `304` when `If-None-Match` matches.
- **163/164:** check access (`403 voting_locked`), list open (`409 voting_closed`), votes left (`422`, `details.reason: "no_votes_left"`). Return `{ voteCount, votedByMe, myVotesLeft }`. Use a unique constraint so double taps don't double count.
- **165–167:** saved songs list, upsert (`201`), delete (`204`).
- **Also (§ J.3):** `POST /v1/events/:id/song-suggestions` must enforce the cutoff (`409`, `suggestions_closed`), the mode (`422`, `mode_disabled`) and the per-user limit (`422 suggestion_limit`), and accept optional `previewUrl` and `durationSec`.

### 5.3 Music admin (§ L.6–L.8): routes 176–181

| Route | Method | Path |
| --- | --- | --- |
| 176 | GET | `/v1/admin/events/:id/vote-lists` |
| 177 | POST | `/v1/admin/events/:id/vote-lists` |
| 178 | PATCH | `/v1/admin/vote-lists/:id` |
| 179 | DELETE | `/v1/admin/vote-lists/:id` |
| 180 | GET | `/v1/admin/events/:id/venue-code` |
| 181 | POST | `/v1/admin/events/:id/venue-code/rotate` |

- **Access:** same organizer scoping as the other `/v1/admin/*` routes. Roles `admin` and `dj`. Non-partner → `403 no_organizer` (as `/v1/admin/song-suggestions` does today).
- **177:** create a list from `trackIds`, `fromSuggestionIds` (copy the suggestion's track) or `tracks` (Deezer payload). **178:** edit, or `{ "status": "open"|"closed" }`; a second open list → `409 conflict`. **179:** drafts only, `204`.
- **180/181:** store `venue_code` and `venue_code_rotates_at` on the event. Code format `GSVENUE:evt=<eventId>;c=<6 random chars>`. Rotate every 24 h (job) or on demand (181).
- **Also:** event create/update (routes 78–79) accept `musicSettings` (§ L.1), and route 108 returns `suggestionCount` per track.

### 5.4 Artists and line-ups (§ F, § L.4–L.5): routes 137–144, 172–175

| Route | Method | Path |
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

- **Models:** `goswing.artist` (`uuid`, `slug`, `name`, `normalized_name` unique, `kind`, `avatar_url`, `cover_image_url`, `bio`, `city`, `genre_ids` → `music_style` tags (max 5), link fields, `spotify_artist_id`, `is_verified`, `created_by_organizer_id`). `goswing.event.artist` (`event_id`, `artist_id`, `role`, `set_starts_at`, `set_ends_at`, `is_headliner`, `sort_order`). `goswing.artist.follow` (`user_id`, `artist_id`, `notify_gigs`, unique pair).
- **139** accepts a uuid or a slug. `playsWith` = distinct venues and organizers from the artist's gigs in the last 12 months, max 6. `gigsThisMonth` = count of published events this month.
- **140** `when=upcoming|past`. **141** sorted by `sort_order`, then `set_starts_at`.
- **142** optional body `{ "notifyGigs" }`; returns `{ artistId, isFollowing, followerCount, notifyGigs }`.
- **173** get-or-create on the normalized name (lower-case, no accents, single spaces): `201 { artistId, created: true }` or `200 { created: false }`. **174** only the creating organizer, only while unclaimed, else `403`.
- **175** replaces the whole line-up, returns the 141 shape. Also accept `lineup` in event create/update (§ L.1), and fill `lineupPreview` (up to 3, headliners first) in the event shape.
- **137:** artists with at least one published gig in the period and area, ranked. `city` or `lat`/`lng` required. Rankings can be precomputed hourly (§ M).
- Add `artistId` to the route 1 filters (F4).

### 5.5 Reviews (§ I): routes 154–159

| Route | Method | Path |
| --- | --- | --- |
| 154 | GET | `/v1/me/review-eligibility` |
| 155 | POST | `/v1/venues/:id/reviews` |
| 156 | POST | `/v1/organizers/:id/reviews` (today `405`: only GET exists) |
| 157 | GET | `/v1/venues/:id/reviews` |
| 158 | GET | `/v1/events/:id/reviews` (today `405`: only POST exists) |
| 159 | PUT / DELETE | `/v1/reviews/:id/helpful` |

- **Model:** extend the review model with `target_type` (`event|venue|organizer`), `venue_id`, `organizer_id`, `reservation_id`. Unique on (user, target, reservation). `goswing.review.helpful` (`review_id`, `user_id`, unique pair).
- **154 rule:** one review per target per past booking with at least one ticket checked in. Until door scanning is used everywhere, also accept a `confirmed` booking whose event has ended (§ N.7). Return one item per (booking × event, venue, organizer) with `reviewed` true/false. Filters `targetType`, `targetId`.
- **155/156:** body `{ reservationId, rating 1..5, comment ≤ 500 }`. Not eligible → `403 review_not_eligible`; already reviewed → `409 conflict`. Recompute the venue/organizer `rating` after each write.
- **157/158:** `{ summary { average, count, breakdown }, items [...], nextCursor, hasMore }`; items have `helpfulCount`, `isHelpfulByMe`, `adminReply`.
- **159:** returns `{ helpfulCount, isHelpfulByMe }`. Own review → `403`.
- Also F11.

### 5.6 Checkout and payments (§ G, § H): routes 145–153 and cancel

**Waiting on Stripe.** We have no Stripe account yet. What can be built now, without Stripe:

| Route | Method | Path | Needs Stripe? |
| --- | --- | --- | --- |
| 145 | POST | `/v1/reservation-holds` | No |
| 146 | PATCH | `/v1/reservation-holds/:holdId` | No |
| 147 | DELETE | `/v1/reservation-holds/:holdId` | No |
| — | POST | `/v1/reservations/:id/cancel` (Phase 2 L.4) | No |
| 153 | PATCH | `/v1/reservations/:id` (today `405`: only GET exists) | No |
| 148 | POST | `/v1/reservations/:id/payments` | Yes |
| 149 | GET | `/v1/payments/:paymentId` | Yes |
| 150 | POST | `/v1/webhooks/payments/:provider` | Yes |
| 151 | POST | `/v1/me/payment-methods/setup` (today `405`) | Yes |
| 152 | GET | `/v1/me/payments` | Partly (the list can exist, empty) |

**Without Stripe:**
- **145–147 holds:** model `goswing.reservation.hold` (`user_id`, `event_id`, quantities per ticket type, `expires_at`). Creating a hold reserves seats for 10 minutes; `seatsAvailable` on ticket types must subtract active holds. Return the `pricing` block (§ G.1, with `savingsCents`). PATCH re-prices and extends to now + 10 min; expired → `410 hold_expired`. DELETE `204`, idempotent. Errors `422 sold_out`, `outside_sales_window`, `max_per_order`.
- **`POST /v1/reservations` (§ G.4):** accept `holdId`, `paymentMode` (`payNow|payAtVenue`), `showOnProfile`. `payAtVenue` on an event without `payAtVenueEnabled` → `422 pay_at_venue_disabled`. Store `paymentStatus` per ticket (`paid|unpaid|free|released|refunded`). Pay-at-venue can be fully used before Stripe exists.
- **Cancel:** only for pay-at-venue bookings with no paid ticket; otherwise `409 conflict`. Releases the seats.
- **153:** `{ "showOnProfile": bool }`, stored, returns the booking.
- **Jobs (§ M):** hold expiry every minute; pay-at-venue release at `lastEntryAt` (or start + 2 h), plus reminders 2 h and 30 min before.

**With Stripe (later):** 148 creates a PaymentIntent for the tickets' server-side price and returns `clientSecret`; 150 verifies the Stripe signature and marks payment and tickets `paid` in one transaction, idempotent on the Stripe event id; the app never marks a payment as paid itself. 149 is polled by the app until `succeeded|failed`. 151 creates a SetupIntent.

### 5.7 Discover places (§ E.1): route 136

| Route | Method | Path |
| --- | --- | --- |
| 136 | GET | `/v1/discover/places` |

- `city` or `lat`/`lng` required, `period=week|month`, `venueTypes[]`, `limit` (max 30).
- Response `{ items: [ { rank, score, venue } ], period { from, to } }`.
- Score: bookings in the period at the venue's events + new follows + review count × average rating, normalized per city. Precompute hourly.

### 5.8 Profile and account (§ K): routes 168–171 and avatar delete

| Route | Method | Path |
| --- | --- | --- |
| 168 | GET | `/v1/usernames/:username/availability` |
| 169 | POST | `/v1/me/avatar` (multipart) |
| — | DELETE | `/v1/me/avatar` |
| 170 | POST | `/v1/me/profile/cancel-deletion` |
| 171 | POST | `/v1/me/data-export` |

- **168:** `{ username, available, reason }`, `reason` = `taken|reserved|invalid|null`. The caller's own username is `available: true`. Rate limit ~30/min per user. Needs F7.
- **169:** multipart field `file` (JPEG/PNG/HEIC/WebP, ≤ 10 MB). Store as an attachment, resize to 512 px, set the profile's `avatarUrl` to a public URL. `201 { avatarUrl }`. **DELETE:** clear it, `204`.
- **170:** `pendingDeletion` → `active`, clear `scheduledDeletionAt`. Needs F8.
- **171:** `202 { requestId, estimatedReadyAt }`; queue a job that builds a ZIP/JSON of the user's data and emails a link within 48 h. One open request at a time (`409`).

### 5.9 Social (§ Q): routes 186–211

| Route | Method | Path |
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

- **Models:** `goswing.media` (upload, `status` `processing|ready`, type, url, thumbnail, size, duration); `goswing.post` (author user or organizer, caption, location, media lines); `goswing.post.report`; `goswing.user.follow` (follower, followed, unique, no self-follow → `409`); `goswing.story` (author, media, `expires_at` = created + 24 h); `goswing.story.view` (unique per viewer, author's own views not counted); `goswing.highlight` (owner, title, cover, ordered stories).
- **Start with 187:** the app uses `GET /v1/users/me` to detect that the social API is live. Until it answers `200`, the app keeps the profile tab on local data.
- **186:** multipart upload; images resized, videos transcoded to H.264 MP4 with a thumbnail in a queued job. Uploads not attached within 24 h are deleted (job).
- Details of every shape: § Q of the spec.

### 5.10 Door check-in and payment (§ L.9): routes 182–185

| Route | Method | Path |
| --- | --- | --- |
| 182 | POST | `/v1/admin/checkins` |
| 183 | DELETE | `/v1/admin/checkins/:checkinId` |
| 184 | POST | `/v1/admin/tickets/:ticketId/collect-payment` |
| 185 | GET | `/v1/admin/events/:id/guests` |

- Roles `admin`, `entrance_manager`. Use the existing `ticket_checkins` table so `checkedInAt` is the real scan time.
- **182:** `{ eventId, qrValue }` or `{ eventId, ticketCode }`. Paid or free ticket → check in, `result: "checked_in"`. Unpaid pay-at-venue ticket → `result: "payment_due"`, not checked in. Errors `409 already_checked_in` (with the earlier time), `422 wrong_event`, `404`, `410` (released ticket). Each check-in counts one visit for popular times (§ D.8).
- **184:** `{ method: cash|card_terminal, amountCents, checkInAfterPayment }` → ticket `paid` with `paidVia: "door"`, recorded as a door transaction in finance. No Stripe needed.
- **185:** guest search (`q`, `status`), cursor list.

---

## 6. Background jobs to add (§ M)

| Job | When | Needed by |
| --- | --- | --- |
| Hold expiry | every minute | 5.6 |
| Pay-at-venue release + reminders | every minute / 5 min | 5.6 |
| Event status `published → live → completed` | every minute | event pages |
| Account deletion after 30 days | daily | F8 |
| Data export | queued | 5.8 |
| Venue code rotation | every 24 h | 5.3 |
| Rankings (places, artists) | hourly | 5.4, 5.7 |
| Rating aggregates | on review write | 5.5 |
| Story expiry, media cleanup, video transcoding | 5 min / hourly / queued | 5.9 |
| Popular times | daily + every 5 min | route 212 (already live) |

## 7. Suggested order

1. Restore the test account (section 0).
2. Fixes F1–F12 on routes that already exist.
3. Venue alerts (5.1).
4. Music (5.2), then music admin (5.3).
5. Artists and line-ups (5.4).
6. Reviews (5.5).
7. Checkout without Stripe: holds, pay at venue, cancel, door check-in (5.6, 5.10).
8. Discover places (5.7), profile and account (5.8).
9. Social (5.9).
10. Stripe payments (148–152) once the account exists.

## 8. How we'll re-check

When a block is done, tell us; we re-run the same check (signed in, every route, response fields) and send back an updated report. A route counts as done when it answers JSON with the spec's shape for a real id, and the right error codes for the cases listed above.
