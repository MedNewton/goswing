# Phase 4 API — status check against the live server

**Date:** 2026-12-03
**Server:** `https://web.gooswing.com`
**Checked against:** [REST API Phase 4 spec](2026-11-27-rest-api-phase-4-redesign-routes.md) (version of 2026-12-04, routes 128–214)
**French version:** [2026-12-03-odoo-phase-4-status.fr.md](2026-12-03-odoo-phase-4-status.fr.md)

## How this was checked

- Every route was called while **signed in** as the test account (`goswing.simtest`, a normal user, not a partner), with real event, venue and organizer IDs where the route takes one.
- **Route exists:** the server answers in JSON (200, or a JSON 4xx such as `403`, `404 not_found`, `422`).
- **Route missing:** the server answers with Odoo's HTML "Page not found" (or `405 Method Not Allowed` when the path exists for another method only).
- Write routes (POST / PUT / PATCH / DELETE) were sent with an empty body, so nothing was created. The only real write was a venue follow followed by an unfollow on the test account. Route 150 (payment webhook) was not called.

## Summary

These numbers cover only the **new** Phase 4 routes (128–214). The routes from earlier phases (1–127), which the app runs on today, still work; this report doesn't re-test them one by one.

| | Count |
| --- | --- |
| New routes in the spec (128–214) | 87 |
| Live | **9** (128–135, 212) |
| Missing | **78** |
| Bugs found in live routes | 3 (see "Bugs") |

Also done:

- **§ C.2 event shape:** done (see "Changes to existing routes").
- **§ C.3 ticket types:** done.
- **§ R.1 partner type:** done.

Not done yet:

- **§ C.1 event search and filters:** not done.

## What works

### Venues (§ D) — routes 128–135

| Route | Result |
| --- | --- |
| **128** GET `/v1/venues` | ✅ 22 venues. All have `organizerId`. 20 have `coverImageUrl` and `logoUrl`. |
| **129** GET `/v1/venues/:id` | ✅ Full § D.1 shape. |
| **130** GET `/v1/venues/:id/events` | ✅ |
| **131** GET `/v1/venues/:id/similar` | ⚠️ Works for Le 13e Art (empty list), **500** for Jazz Music Bar. See "Bugs". |
| **132** GET `/v1/venues/:id/media` | ✅ Answers (empty for Le 13e Art). |
| **133** PUT `/v1/me/followed-venues/:venueId` | ✅ Works, but see "Spec change since you started". |
| **134** DELETE `/v1/me/followed-venues/:venueId` | ✅ |
| **135** GET `/v1/me/followed-venues` | ✅ |

### Popular times (§ D.8) — route 212

✅ GET `/v1/venues/:id/popular-times` answers `404` with `details.reason: "not_enough_data"` for every venue today, as the spec says. The app hides the card in that case. Nothing to change.

### Changes to existing routes

- **§ C.2 event shape (routes 1, 2 and the public list):** ✅ `status`, `doorsOpenAt`, `lastEntryAt`, `minAge`, `fromPriceCents`, `fromRegularPriceCents`, `currency`, `isFree`, `payAtVenueEnabled`, `maxTicketsPerOrder`, `lineupPreview`, `musicMode`, `isSaved`, `distanceKm` are all there.
  - The venue object is named **`venueInfo`** (the old `venue` string is kept). That's fine for the app, and the spec now says `venueInfo` too.
  - `venueInfo.registered` and `hostPartnerType` (§ R.3) are there. ✅
- **§ C.3 ticket types (route 3):** ✅ `salePriceCents`, `doorPriceCents`, `benefits`, `seatsAvailable`, `salesStartAt`, `salesEndAt`, `isOnSale` are there.
- **§ R.1 `partnerType` on organizers:** ✅ (`"venue"` for GoSwing Paris).
- **§ C.1 event search and filters (route 1):** ❌ not done. `q`, `city`, `limit`, `isFree` and the other parameters change nothing: the same 11 events come back as a plain list.
- **Music that already existed (Phase 2):** song suggestions still work (routes 51–53, and the admin list, route 108). The new Phase 4 music features below are separate and missing.

## Bugs in live routes

1. **Route 131 returns 500.** GET `/v1/venues/ee60a44d-c82b-4d17-a300-727b62981bf9/similar` (Jazz Music Bar) → `500 {"error": {"code": "internal_error"}}`. Le 13e Art works. Probably a venue with a `venueType` or music styles set goes down a code path that fails.
2. **Category slugs drop accented letters.** In `categories`:
   - "Marché de Noël" → `march-de-no-l`
   - "Événement culturel" → `v-nement-culturel`

   Fix: transliterate before slugifying (é → e, ë → e), giving `marche-de-noel` and `evenement-culturel`. Existing slugs need a one-time fix.
3. **`partyTypes` is empty on every event** (and `musicStyles` on most). The app now falls back to `category`, but the Discover filters and the venue About tab need these tags. Is the event form saving them?

## Spec change since you started (2026-12-04)

**Venue alerts are now separate from following** (§ D.7). The bell on the venue page only turns new-event alerts on or off, and the Follow button only follows.

- **Route 133:** stop accepting and returning `notifyNewEvents`. Following must not turn alerts on.
- **New routes 213–214:** PUT / DELETE `/v1/me/venue-alerts/:venueId` → `{ "venueId", "notifyNewEvents" }`.
- **Route 129:** return `notifyNewEvents` for the signed-in user, next to `isFollowing`.
- Details are in § D.7 of the spec.

## Missing routes

All of these answer "Page not found" (or 405) today.

### Discover rankings (§ E)

| Route | Method | Path |
| --- | --- | --- |
| 136 | GET | `/v1/discover/places` |
| 137 | GET | `/v1/discover/artists` |

### Artists and line-ups (§ F)

| Route | Method | Path |
| --- | --- | --- |
| 138 | GET | `/v1/artists` |
| 139 | GET | `/v1/artists/:id` |
| 140 | GET | `/v1/artists/:id/gigs` |
| 141 | GET | `/v1/events/:id/lineup` |
| 142 | PUT | `/v1/me/followed-artists/:artistId` |
| 143 | DELETE | `/v1/me/followed-artists/:artistId` |
| 144 | GET | `/v1/me/followed-artists` |

### Checkout and payments (§ G)

| Route | Method | Path |
| --- | --- | --- |
| 145 | POST | `/v1/reservation-holds` |
| 146 | PATCH | `/v1/reservation-holds/:holdId` |
| 147 | DELETE | `/v1/reservation-holds/:holdId` |
| 148 | POST | `/v1/reservations/:id/payments` |
| 149 | GET | `/v1/payments/:paymentId` |
| 150 | POST | `/v1/webhooks/payments/:provider` (not called) |
| 151 | POST | `/v1/me/payment-methods/setup` (405) |
| 152 | GET | `/v1/me/payments` |

### Bookings (§ H)

| Route | Method | Path |
| --- | --- | --- |
| 153 | PATCH | `/v1/reservations/:id` (405: only GET exists) |

### Reviews (§ I)

| Route | Method | Path |
| --- | --- | --- |
| 154 | GET | `/v1/me/review-eligibility` |
| 155 | POST | `/v1/venues/:id/reviews` |
| 156 | POST | `/v1/organizers/:id/reviews` (405: only GET exists) |
| 157 | GET | `/v1/venues/:id/reviews` |
| 158 | GET | `/v1/events/:id/reviews` (405: only POST exists) |
| 159 | PUT / DELETE | `/v1/reviews/:id/helpful` |

### Music: state, live voting, saved songs (§ J)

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

### Profile and account (§ K)

| Route | Method | Path |
| --- | --- | --- |
| 168 | GET | `/v1/usernames/:username/availability` |
| 169 | POST | `/v1/me/avatar` |
| 170 | POST | `/v1/me/profile/cancel-deletion` |
| 171 | POST | `/v1/me/data-export` |

### Admin (§ L)

| Route | Method | Path |
| --- | --- | --- |
| 172 | GET | `/v1/admin/artists` |
| 173 | POST | `/v1/admin/artists` |
| 174 | PATCH | `/v1/admin/artists/:id` |
| 175 | PUT | `/v1/admin/events/:id/lineup` |
| 176 | GET | `/v1/admin/events/:id/vote-lists` |
| 177 | POST | `/v1/admin/events/:id/vote-lists` |
| 178 | PATCH | `/v1/admin/vote-lists/:id` |
| 179 | DELETE | `/v1/admin/vote-lists/:id` |
| 180 | GET | `/v1/admin/events/:id/venue-code` |
| 181 | POST | `/v1/admin/events/:id/venue-code/rotate` |
| 182 | POST | `/v1/admin/checkins` |
| 183 | DELETE | `/v1/admin/checkins/:checkinId` |
| 184 | POST | `/v1/admin/tickets/:ticketId/collect-payment` |
| 185 | GET | `/v1/admin/events/:id/guests` |

The admin routes were called with a non-partner account. A route that exists would answer `403 no_organizer` (as `/v1/admin/song-suggestions` does), not "Page not found".

### Social: media, profiles, posts, stories, highlights (§ Q)

| Route | Method | Path |
| --- | --- | --- |
| 186 | POST | `/v1/media` |
| 187 | GET | `/v1/users/:idOrUsername` |
| 188 | GET | `/v1/users/:id/posts` |
| 189 | POST | `/v1/users/:id/follow` |
| 190 | DELETE | `/v1/users/:id/follow` |
| 191 | GET | `/v1/users/:id/followers` |
| 192 | GET | `/v1/users/:id/following` |
| 193 | POST | `/v1/posts` |
| 194 | GET | `/v1/posts/:id` |
| 195 | PATCH | `/v1/posts/:id` |
| 196 | DELETE | `/v1/posts/:id` |
| 197 | POST | `/v1/posts/:id/report` |
| 198 | POST | `/v1/stories` |
| 199 | GET | `/v1/users/:id/stories` |
| 200 | POST | `/v1/stories/:id/views` |
| 201 | GET | `/v1/stories/:id/viewers` |
| 202 | GET | `/v1/me/stories/archive` |
| 203 | GET | `/v1/users/:id/highlights` |
| 204 | GET | `/v1/highlights/:id` |
| 205 | POST | `/v1/highlights` |
| 206 | PATCH | `/v1/highlights/:id` |
| 207 | DELETE | `/v1/highlights/:id` |
| 208 | GET | `/v1/organizers/:id/posts` |
| 209 | GET | `/v1/venues/:id/posts` |
| 210 | POST | `/v1/admin/organizers/:id/posts` |
| 211 | DELETE | `/v1/admin/posts/:id` |

### Venue alerts (§ D.7, new)

| Route | Method | Path |
| --- | --- | --- |
| 213 | PUT | `/v1/me/venue-alerts/:venueId` |
| 214 | DELETE | `/v1/me/venue-alerts/:venueId` |

## Not checked here

- **§ B prerequisites and the other "EXT" changes:** only § C.1, C.2, C.3 and R.1 were checked.
- **Jobs in § M** (holds expiry, reminders, deletion, etc.): these can't be seen from outside.
- **Responses for partner accounts:** the test account isn't a partner, so admin answers for a real partner weren't seen.

## Suggested order

What unblocks the most app screens first:

1. **Bugs 1–3 above**, and the follow/alerts change on route 133.
2. **§ J music (160–167), then the admin side (176–181).** The event page already shows the music cards and is waiting on these routes.
3. **§ F artists and line-ups (138–144, 172–175).**
4. **§ I reviews (154–159).**
5. **§ G checkout and payments (145–152), and § H (153).**
6. **§ E Discover rankings (136–137).**
7. **§ K profile (168–171), then § Q social (186–211).**
