# Odoo Phase 4: follow-up after wiring the app

**Date:** 2026-12-05
**Server:** `https://web.gooswing.com`
**For:** the Odoo developer (OPTIDEEP)
**Context:** the app and the admin site now use every Phase 4 route that is live, except Stripe (148–152) and user social (186–207). This page lists what we found while doing it. Section numbers like "§ H.3" point to the [Phase 4 spec](2026-11-27-rest-api-phase-4-redesign-routes.md).
**French version:** [2026-12-05-odoo-phase-4-followup.fr.md](2026-12-05-odoo-phase-4-followup.fr.md)

Thank you for the batch: every route we called answered in JSON with the shapes in the spec, apart from the points below. The app already works around each of them; none blocks a release.

---

## 1. Please fix

| # | Route | What we see | What we expect |
|---|---|---|---|
| F1 | `GET /v1/me/reservations` | `summary.currency` is `"USD"` when the account has no counted booking (none, or only cancelled ones). | `"EUR"` (or the user's currency). |
| F2 | `POST /v1/reservations/:id/cancel` | A **free** booking created with `paymentMode: "payNow"` can't be cancelled: `409 conflict`, `reason: not_pay_at_venue`. | Free bookings can always be cancelled (nothing to refund), whatever the mode. The app now sends free bookings as `payAtVenue`, but older ones are stuck. |
| F3 | Test account | Booking `GS-ENQ278` (id `dd4cc0ad-5a5f-4788-9bd4-944f0d849c16`, Marché de Noël, free) was made during our test and can't be cancelled because of F2. | Please cancel it. |
| F4 | Reservation list, detail, cancel | The nested `event.id` is Odoo's integer (e.g. `966`); only `event.externalId` carries the uuid. | `event.id` = the uuid, like everywhere else. |
| F5 | `GET /v1/me/reservations` | List tickets have no `holder`; the detail has it. | `holder` on list tickets too (the ticket screen shows the name). |
| F6 | `PATCH /v1/me/profile`, route 168 | Usernames like `a..b`, `a__b`, `_abc`, `abc_`, `a._b` are accepted. | Same rule as the app and the web app: no leading, trailing or doubled `.` or `_`. |
| F7 | Route 169 (avatar) | The file type is taken from the declared `Content-Type` only. Any file sent as `image/png` is accepted. | Check the file's content (magic bytes) and refuse anything that isn't an image. |
| F8 | `GET /v1/reviews/:id` | HTML `405` page. | JSON error, like the other routes. |
| F9 | `GET /v1/public/events/:id/lineup` | HTML `404` page (the app uses `/v1/events/:id/lineup`, which works). | JSON `404`, or remove the path. |

## 2. Please confirm or add to the spec

| # | Topic | Question |
|---|---|---|
| Q1 | Username | Once set, a username can't be removed (PATCH `null` or `""` is refused). The spec doesn't say this. Is that the rule? If so, please add it to § K.2. |
| Q2 | Settings `language` | It defaults to `en` for new accounts, so the app can't tell a real choice from the default. Could it be `null` until the user picks one? (The app now works around this with a flag in Clerk.) |
| Q3 | `POST /v1/reservations` | Answers `200`, spec says `201`. It also returns `bookingRef`, which isn't in § G.4. Please update the spec (or the status). |
| Q4 | "Pay now" without Stripe | Can a `payNow` booking with unpaid tickets be cancelled while Stripe is missing? Today only pay-at-venue bookings can, so users who booked "pay now" can't free their seats. |
| Q5 | Venue rating | `GET /v1/venues/:id` returns `rating: null, reviewCount: null` with 0 reviews. Will it be `{average, count}` and recomputed after each review (§ I.2)? |
| Q6 | Organizer reviews | Do items use the Phase 2 `userName` / `userAvatarUrl` or the § I.4 `author {displayName, avatarUrl}`? The app reads both. |
| Q7 | Route 159 | Which error code is returned when a user marks their own review as helpful? |
| Q8 | `/v1/me/reviews` | It still sends `totals` next to `stats`. Can `totals` be dropped? |
| Q9 | Route 139 | Please add `notifyGigs` when `isFollowing` is true, so the gig-alert bell shows when the artist page opens. |

## 3. Admin site: please confirm these shapes

The admin screens (line-up, music and voting, venue code, door check-in) are built but couldn't be tried with a partner account. Where the spec was open, we chose the following. Please tell us if anything differs.

| # | Route | What the admin sends or reads |
|---|---|---|
| A1 | 175 `PUT /v1/admin/events/:id/lineup` | Body `{ "lineup": [ … ] }` with the § L.1 item shape. |
| A2 | 184 door payment | Accepts the full check-in response or the ticket alone. |
| A3 | 185 guest list | `status` filter values `checked_in`, `not_checked_in`, `unpaid`. Guest id from `ticketId` (or `id`); undo when `checkinId` is set. |
| A4 | 182 manual entry | Short codes are sent as `ticketCode`; text that looks like QR content is sent as `qrValue`. Camera scans always send `qrValue`. |
| A5 | 76 admin event | Music settings read from `musicSettings` (top level or inside `event`). |
| A6 | 178 vote list edit | `trackIds` = the full list of tracks to keep; new ones via `fromSuggestionIds` / `tracks`. Tracks only change while the list is a draft. |
| A7 | 180–181 venue code | Allowed for `admin` and `dj`. The spec and your notes don't list the roles. |
| A8 | Artists | Is there a "claimed" flag (`isClaimed` / `claimedByUserId`)? Edit is offered only on unclaimed artists your organizer created. |
| A9 | Door amounts | Check-in tickets have no currency; the admin uses the event currency. |

## 4. Data we couldn't test

- There are **0 artists** and every event has an empty `lineupPreview`, so artist pages and line-ups were only tested with sample data.
- There are **no reviews** and no vote lists on the server.
- No event has `payAtVenueEnabled: true`, so `pay_at_venue_disabled`, `sold_out` and `outside_sales_window` weren't triggered.

A few artists, a line-up on one event, and one event with pay-at-venue on would let us test those screens end to end.
