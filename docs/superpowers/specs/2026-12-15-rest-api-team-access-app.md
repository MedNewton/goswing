# GoSwing — Team access in the app (staff mode): backend spec

**Date:** 2026-12-15
**Status:** Ready for OPTIDEEP.
**Apps:** the mobile app (`goswing`). The website (`goswing-admin`) is already done for this part: Team & permissions is live.
**Complements:** Phase 5 (`2026-12-07-rest-api-phase-5-admin-website.md`), mainly § A.3 (roles), § D (memberships), § F (team and invitations), § K (door), § N (music) and § M (reviews).

## What "Accesses" is

A venue or an organizer (a **partner**) gives its staff access in GoSwing Business (the website, § F of Phase 5). The owner invites a person by email or phone and gives them:

- a **role**: `owner`, `admin` or `member`;
- **app permissions**: `entry`, `music` and/or `social`;
- an **event scope** (`eventAccess`): all events, or only some events.

Admins work on the website. **Members work only in the mobile app.** This spec covers that app side, the **staff mode**:

1. **Partner profiles.** The app shows the partners you belong to and your pending invitations. You accept or decline in the app, and you switch between your personal profile and a partner profile. Long-press the Profile tab to switch.
2. **Home** of a partner profile. Tonight's events and one card per permission ("146 / 240 in", "148 song requests", "3 reviews to answer").
3. **Entry** (door staff). Scan QR codes, guest list, check in, collect payment at the door, door stats, and an offline mode.
4. **Music** (DJ, music staff). Song requests, the vote list, the live vote (pause, resume, mark played) and music insights.
5. **Social** (community manager). In this phase: **reading and replying to reviews only**.

Most of it runs on Phase 5 routes that the website already uses and that are **live** (checked on 2026-12-15 with the owner test account). This document lists:

- what must hold for **members** (§ B). This could not be tested yet: we only have an owner test account;
- the **small additions** the app needs (§ C–F, new routes **380–385**);
- the order of work (§ G).

**Out of scope (unchanged from Phase 5):**
- Social beyond reviews: inbox and messages, comments, posts, media and stories, editing the public page, the community group. The design has them; they come with Community / Messaging.
- The artist side ("manage music from my artist profile", "Artists with access" for line-up artists). It depends on Line-up, which is excluded.
- Payments: test mode (Phase 5 § A.9). Collect at the door records card or cash and moves no money.

**References:** "§ X" is a section of this document. "Phase 5 § X" is a section of the Phase 5 spec. Route numbers are the shared catalog: Phase 5 ends at 376 and this document uses **380–385**.

> **Start here.**
> 1. Check the member rules in § B. They are the base of the whole staff mode.
> 2. Then fix the header bug in § B.3, a one-line fix.
> 3. Then build the additions in the order of § G. The app is built against this spec. Like the website, it hides a block while its route answers an HTML `404` (Phase 5 § V.3), so each route you ship lights up a screen.

---

## Contents

- A. Screens and the routes they use
- B. Members: access rules that must hold
- C. Partner profiles, invitations and Home
- D. Entry (door)
- E. Music
- F. Social (reviews) and notifications
- G. Order of work
- H. Decisions

---

## A. Screens and the routes they use

"Live" = answered 200 for the owner test account on 2026-12-15. All `/v1/admin/*` calls are sent with `X-Organizer-Id` = the partner profile the user is acting as.

| Screen (design) | Uses (live) | New or changed |
|---|---|---|
| Profile switcher: personal profile, partner profiles, invitation card | 232 `GET /v1/admin/memberships`, 247 `GET /v1/me/team-invitations`, 248 accept, 249 decline | EXT 232 `include=today` (§ C.1), EXT 247 (§ C.2) |
| "What each permission unlocks", "Set by … in GoSwing Business" | 232 (`role`, `permissions`, `eventAccess`) | EXT 232 `grantedBy` (§ C.1) |
| Partner Home (tonight's events, cards per permission) | — | **380** `GET /v1/admin/staff/events` (§ C.3) |
| Event picker ("All tonight", one chip per event) | 321 `GET /v1/admin/door/guests` (`events[]`) | 380 |
| Entry · Scan (QR, ticket code, result card, collect, recent scans) | 182 `POST /v1/admin/checkins`, 184 collect payment, 183 undo, 317 scan log (`staffUserId`) | EXT 182 offline fields (§ D.2) |
| Entry · Guests (search, filters, check in, collect, undo) | 185 `GET /v1/admin/events/:id/guests`, 321 (all tonight), 315 batch | EXT 185 `updatedSince` (§ D.3) |
| Entry · Stats (in / expected / show-up, arrivals per 30 min, by ticket type, door payments, by door team) | 316 door summary, 318 door stats, 319 door payments | EXT 318 `byStaff` (§ D.4) |
| Entry · offline banner "Offline · 12 check-ins will sync" | — | **381** `POST /v1/admin/checkins/sync` (§ D.2) |
| Music · Requests (most requested, newest, add to vote list, dismiss, show dismissed) | 108 `GET /v1/admin/song-suggestions?groupBy=track` | **382**, **383** dismiss / restore (§ E.2) |
| Music · Vote list (draft, publish, reorder, own picks, auto-add top) | 176–179, 342 | EXT 176/177/178 (§ E.3) |
| Music · Live (pause, resume, mark played, votes, voters) | 176, 178, 342 | EXT 176 `voterCount` (§ E.3) |
| Music · Insights (event, and across the partner's events) | — | **384**, **385** (§ E.4) |
| Music · "Managed by the artist · you can view" lock | `musicSettings.managedBy` (Phase 5 § G.8) | `canEditMusic` in 380, 403 `music_managed_by_artist` (§ E.1) |
| Social · Reviews (list, reply, edit reply) | 102 list, 103 stats, 104–107 replies | members with `social` may read 102–103 (§ B.1) |
| "Your access to X was removed", "Music permission removed by an admin" | 403 `not_a_member`, 403 `forbidden_permission` | push `team.member_removed`, `team.member_updated` (§ F.2) |

Song search for "add your own picks" uses Deezer's public search from the app (no Odoo route), with the Deezer payload already accepted by route 177 (Phase 5 § N).

---

## B. Members: access rules that must hold

Phase 5 § F.1 defines them. The app depends on each line below. We could only test as an **owner**, so please test each line with a real `member` account.

### B.1 What a member can call

For a `member`, with `X-Organizer-Id` = the partner:

| Routes | `entry` | `music` | `social` | none of these |
|---|---|---|---|---|
| 60, 232, 233, 247–249, `/v1/me/*` | ✓ | ✓ | ✓ | ✓ |
| **380** staff events (§ C.3) | ✓ | ✓ | ✓ | ✓ (returns no events) |
| 182–185, 315, 316–319, 321, **381** (door) | ✓ events in `eventAccess` | — | — | — |
| 108, 176–181, 342, **382–385** (music) | — | ✓ events in `eventAccess` | — | — |
| 102, 103 (read reviews), 104–107 (replies) | — | — | ✓ | — |
| Everything else under `/v1/admin/*` (events CRUD 66–89, bookings 90–94, guests, finance, team, verification…) | 403 `forbidden_permission`, `details.required: "admin"` |

**Change from Phase 5:** members with `social` may also call **102 and 103**. Phase 5's matrix only opened 104–107, so a member could reply to a review without being able to list reviews.

**Event scope:**
- Route 380 returns only events in the member's `eventAccess`.
- Routes 321 and 108 (without `eventId`) return only rows of events in scope.
- A call on an event outside the scope returns **403 `forbidden_permission`** with `details.required: "eventAccess"`.
- Route 182 (scan) has a special case: a ticket of an out-of-scope event answers **`wrong_event`**, the same as today, so the door shows "Ticket for another event". It does not answer 403.

**Owners and admins:**
- They have every permission on every event (Phase 5 § A.3).
- The app shows an admin only the tools in their `permissions[]`. The API does not restrict them by permission.

### B.2 Errors the app reacts to

| Response | When | What the app does |
|---|---|---|
| 403 `not_a_member` (live) | The user was removed from the partner, or left it. | Back to the personal profile, toast "Your access to X was removed", reload 232. |
| 403 `forbidden_permission` + `details.required` = `entry`, `music` or `social` | The permission was removed while the app was open. | Reload 232, close that tool, toast "Music permission removed by an admin". |
| 403 `forbidden_permission` + `details.required` = `eventAccess` | The event was removed from the member's scope. | Reload 380. |
| 403 `partner_not_verified` | Door and music routes are gated (Phase 5 § A.4). | Tool shows "Available once X is verified". |

### B.3 Bug: exempt routes must ignore a stale `X-Organizer-Id`

- **Today:** `GET /v1/admin/memberships` (232) answers **403 `not_a_member`** when the request carries an `X-Organizer-Id` the user no longer belongs to.
- **Expected:** Phase 5 § D lists 232 as **exempt** from `X-Organizer-Id`. Exempt routes (60–65, 115, 230, 232, 233, 246–249, `/v1/me/*`) must **ignore** the header.
- **Why it matters:** this is exactly the moment the app needs 232: after an access was removed, to find out which profiles are left.

---

## C. Partner profiles, invitations and Home

### C.1 EXT route 232 — GET `/v1/admin/memberships`

New optional query: `include=today` (comma list, currently only `today`). New fields on each item:

| Field | Type | Notes |
|---|---|---|
| `grantedBy` | `{ "name": "Inès" }` \| null | Who gave or last changed this membership. The switcher shows "Set by Inès (founder) in GoSwing Business". `null` for the owner. |
| `today` | object \| null | Only with `include=today`. `null` when the partner has no event in the window. |

`today` (window: events where `(doorsOpenAt or startsAt) − 2 h ≤ now < endsAt`, or starting before 06:00 tomorrow in the partner's time zone, limited to the member's `eventAccess`):

```json
{
  "eventCount": 2,
  "firstStartsAt": "2026-12-15T21:45:00Z",
  "ticketsSold": 320,
  "checkedIn": 146,
  "songRequests": 148,
  "reviewsToAnswer": 3
}
```

- `ticketsSold` and `checkedIn` count tickets (Phase 5 § J.0). Send them only when the membership has `entry` (or is owner or admin), else `null`.
- `songRequests` counts distinct (guest, track) suggestions (Phase 5 § O.0). Send it only with `music`, else `null`.
- `reviewsToAnswer` counts reviews of the partner without a reply. Send it only with `social`, else `null`. It is not limited to tonight.

It builds the switcher subtitles: "Tonight · 2 events · 320 guests", "Tonight · 148 song requests".

### C.2 EXT route 247 — GET `/v1/me/team-invitations`

The invitation card says "Kasa Nights invited you · Organizer · permission Social". Below it, the card lists what each permission allows, then the Accept and Decline buttons. Each item must carry:

| Field | Notes |
|---|---|
| `partner { id, name, initials, logoUrl, partnerType }` | `partnerType` drives the "Venue" or "Organizer" label. |
| `invitedBy { displayName }` | "sent by Awa" |
| `role`, `permissions[]` | already specified |
| `eventAccess` | **new**: `"all"` or `{ "count": 2, "titles": ["Deep House Session", "Afro Night"] }`. The app shows "All events" or "2 events". |
| `expiresAt` | already specified |

**Push:** `team.invitation_sent` must reach the invitee's devices when they already have an account (Phase 5 § O says so). Use the deep link `gooswing://team-invitations`.

### C.3 Route 380 — GET `/v1/admin/staff/events`

Events the caller can work on, for the partner Home, the event picker and Music's event list. Members can call this route, unlike route 75 (events list), which is closed to them.

**Access:** owner, admin, member (any permission). **Gated:** no. Returns no events when the partner is not verified, because unverified partners have no published event.

**Query**

| Param | Notes |
|---|---|
| `window` | `tonight` (default; same window as § C.1), `upcoming` (start ≥ now, the next 30 days) or `past` (ended in the last 30 days). |
| `permission` | optional `entry \| music \| social`. Keeps only events where the caller has that permission. |
| `limit`, `cursor` | Default 20, max 50. |

**Response 200**

```json
{
  "items": [
    {
      "id": "uuid",
      "title": "Deep House Session",
      "startsAt": "2026-12-15T22:00:00Z",
      "endsAt": "2026-12-16T04:00:00Z",
      "doorsOpenAt": "2026-12-15T21:45:00Z",
      "lastEntryAt": "2026-12-16T01:00:00Z",
      "venueName": "Studio Neuf",
      "heroImageUrl": "https://… | null",
      "status": "published",
      "myPermissions": ["entry", "music"],
      "door": { "ticketsSold": 240, "checkedIn": 146, "unpaidTickets": 18, "dueCents": 32400, "currency": "EUR" },
      "music": {
        "mode": "both",
        "managedBy": "both",
        "canEditMusic": true,
        "suggestionsCloseAt": "2026-12-15T21:00:00Z",
        "votingOpensAt": "2026-12-15T22:00:00Z",
        "songRequests": 148,
        "voteList": { "id": "uuid", "status": "draft", "trackCount": 5 }
      }
    }
  ],
  "nextCursor": null,
  "hasMore": false
}
```

**Rules**
- `myPermissions` are the caller's permissions on this event: owner and admin get the full set, a member gets their `permissions[]` when the event is in `eventAccess`. Events where it would be empty are left out.
- `door` is present only when `entry` is in `myPermissions`, else `null`. Counts are the same as route 316.
- `music` is present only when `music` is in `myPermissions`, else `null`.
  - `mode` is `both | vote | suggest | none` (event `musicSettings`).
  - `canEditMusic` is explained in § E.1.
  - `voteList` is the event's current list (open, else the newest draft or closed one), or `null`.
- `lastEntryAt` is the door rule "last entry" when the venue sets one, else `null`.
- `ETag` / `304` are required. The Home polls every 30 s.

---

## D. Entry (door)

Phase 5 § K is the reference. The app uses the same routes as the website's check-in screen. Additions:

### D.1 Scan flow (live, for reference)

- The scanner sends `POST /v1/admin/checkins` (182) with `{ eventId, qrValue }`, or `{ eventId, ticketCode }` for a typed code.
- The result card shows one of four states. The first three come from `result`; "not valid tonight" comes from the error codes:
  - valid, from `checked_in`;
  - payment due at the door, from `payment_due`. Collect through 184 with `checkInAfterPayment: true`;
  - "do not let in", from `banned`;
  - not valid tonight, from `already_checked_in` (shows the time and who checked them in), `wrong_event` (shows "Switch to …") or a voided ticket.
- "All tonight" mode sends the scan without `eventId`. **Please confirm** that 182 accepts `eventId: null` when the caller can work on several events tonight. The server then finds the ticket's event and checks it is in scope and in tonight's window.
  - If yes: the result adds `eventId` and `eventTitle`.
  - If not: the app scans against one event at a time, and `wrong_event` returns `otherEventId` / `otherEventTitle` so the app can offer "Switch to {e}".

### D.2 Offline check-ins

The door often has no network. While offline, the app:
- keeps scanning against the guest list it downloaded (§ D.3);
- marks guests as checked in on the device;
- queues the scans.

When the network is back, it sends the queue.

**EXT route 182:** new optional fields.

| Field | Notes |
|---|---|
| `clientScanId` | UUID made by the app. **Idempotency key per user:** the same value sent again returns the first result, with no new check-in and no new scan-log row. |
| `scannedAt` | ISO time of the scan on the device. Accepted from `doorsOpenAt − 2 h` to now plus 2 minutes of clock skew; else 422 `invalid_scanned_at`. Stored as the check-in time, and as `at` in the scan log. |
| `offline` | bool. Stored on the scan-log row, so the website's log can show "synced". |
| `gate` | Optional label, 1 to 20 characters ("Door 1"). Stored on the check-in and the scan-log row. Returned in 317 items and in 318 `byStaff`. The design shows "You · Door 1". |

**Route 381 — POST `/v1/admin/checkins/sync`**

Sends the queued scans in one call. **Access:** as 182. **Gated:** yes.

```json
// request (max 100 items, in scan order)
{ "items": [ { "clientScanId": "uuid", "eventId": "uuid", "qrValue": "…", "scannedAt": "ISO", "method": "qr", "gate": "Door 1" } ] }
// 200
{ "results": [ { "clientScanId": "uuid", "result": "checked_in", "checkinId": "uuid", "checkedInAt": "ISO", "error": null },
               { "clientScanId": "uuid", "result": "error", "error": { "code": "already_checked_in", "checkedInAt": "ISO", "checkedInBy": "Sami" } } ] }
```

- Each item runs the 182 logic, idempotent on `clientScanId`. Items accept `qrValue`, `ticketCode` or `ticketId`, like 182.
- One failure does not block the others. 422 `too_many` above 100 items.
- **Conflict rule:** two doors may check in the same ticket while offline. The **earliest** `scannedAt` wins. The other item gets `already_checked_in`, with the winner's time and staff name.
- **Payment collected offline:** the item adds `collect { "method": "cash" | "card_terminal", "amountCents": 1300 }`. It runs the 184 logic before the check-in, with `collectedAt = scannedAt`. Test mode applies: no money moves.

### D.3 EXT route 185 — guest list for offline use

- New query `updatedSince` (ISO). It returns only the tickets whose check-in, payment or validity changed since then. Each item carries `updatedAt`. Removed or voided tickets come back with their new status, so the app can drop them.
- `limit` may go up to **500** for this route, so a full list downloads in a few pages.
- The response adds `serverTime` (ISO). The app sends it as the next `updatedSince`.
- With `updatedSince`, the `ETag` still applies.

Same for **321** (all tonight).

### D.4 EXT route 318 — door stats: by door team

Adds the "By door team" block (one row per staff member: "You · Door 1 · 68 check-ins"):

```json
"byStaff": [ { "staff": { "userId": "uuid", "name": "Nora" }, "gate": "Door 1", "checkins": 38 } ]
```

- Counts are first check-ins per ticket made by that user. Undone check-ins are removed.
- `gate` is the user's most recent gate on this event, or `null`.

---

## E. Music

Phase 5 § N is the reference. The DJ tools use routes 108, 176–179 and 342 for one event.

### E.1 Who may edit the music of an event (`canEditMusic`)

`musicSettings.managedBy` is `artist | team | both` (Phase 5 § G.8). The design shows a read-only view when the music is not the team's to manage: "Music for this event is managed by Moreau from his artist profile. You can follow requests, the vote list, live votes and insights."

| `managedBy` | Owner, admin, member with `music` |
|---|---|
| `team`, `both` | can edit |
| `artist` | **read-only**, but only while at least one line-up artist of the event has artist music access. Until artist access exists (Line-up, excluded), `artist` behaves like `both`, so no event is left without an editor. |

- Route 380 returns the result as `music.canEditMusic`.
- Writes refused by this rule answer **403 `music_managed_by_artist`**, with `details.artistName`. This applies to 177, 178, 179, 342 and 382–383.
- Reads stay allowed.

### E.2 Dismissing requests

The DJ hides requests they will not play. "Show 3 dismissed" brings them back.

**Route 382 — POST `/v1/admin/events/:id/song-suggestions/dismiss`**

`{ "trackKeys": ["deezer:3135556"] }` → **204**.
- Marks those tracks as dismissed for this event. This is per event, not per user: the whole music team sees the same list.
- Idempotent.
- Activity row `music.suggestion_dismissed`.

**Route 383 — DELETE `/v1/admin/events/:id/song-suggestions/dismiss`**

`{ "trackKeys": [...] }` to restore some, or no body to restore all → **204**.

**EXT route 108** (`groupBy=track`):
- Each row adds `dismissed` (bool).
- New query `dismissed=exclude` (default), `only` or `include`.
- The response adds `dismissedCount`.
- A dismissed track that gets a new suggestion stays dismissed.

### E.3 Vote list details

| Route | Change |
|---|---|
| EXT 176 | Each list adds `voterCount` (distinct guests who voted), next to `totalVotes`. The live header reads "1 240 votes · 312 voters". |
| EXT 177, 178 | New list field `autoAddTop` (int 0–10, default 0). When the event's suggestions close (`suggestionsCloseAt`), a job adds the N most-requested tracks that are not dismissed and not already in the list. It adds them to the event's draft list, or to the open list if there is one. It adds each track once, writes activity `music.auto_added`, and leaves `autoAddTop` set. The design toggle is "Auto-add top suggestions · adds the 3 most-requested songs when suggestions close". |
| 178 | Reordering: please confirm that `trackIds` in the new order is accepted while `draft` and `open`. The DJ moves songs up and down. |

### E.4 Music insights

**Route 384 — GET `/v1/admin/events/:id/music-insights`**

```json
{
  "songRequests": 148,
  "suggesters": 61,
  "suggestersShareOfGuests": 0.25,
  "votes": 1240,
  "voters": 74,
  "votersShareOfCheckedIn": 0.51,
  "top": [
    { "trackKey": "deezer:3135556", "title": "Show Me Love", "artistName": "Robin S.", "artworkUrl": "…", "requests": 31, "votes": 142, "status": "played" }
  ],
  "sources": [ { "provider": "deezer", "share": 0.68 }, { "provider": "apple_music", "share": 0.32 } ]
}
```

- `top` has the 10 most-requested tracks. `status` is `played` (`playedAt` set in a list of the event), `in_list` or `not_added`.
- `suggestersShareOfGuests` = suggesters ÷ `ticketsSold`. `votersShareOfCheckedIn` = voters ÷ `checkedIn`. Both are `null` when the divisor is 0.
- `sources` groups suggestions by `provider`.
- `ETag` required.

**Route 385 — GET `/v1/admin/music-insights`**

The same numbers across the partner's events. **Query:** `from`, `to`, default the last 90 days.

```json
{ "eventsWithRequests": 14, "avgRequestsPerEvent": 121, "topTrack": { "title": "Show Me Love", "artistName": "Robin S.", "requests": 212 } }
```

Members only count events in their `eventAccess`.

---

## F. Social (reviews) and notifications

### F.1 Reviews

- A member with `social` reads reviews with **102 / 103** (§ B.1) and replies with **104–107**. Replies are signed with the partner's name: "Reply from Studio Neuf".
- **Please confirm** that a reply stores the staff user who wrote it, for the activity log ("Inès R. replied to 3 reviews as Studio Neuf").

### F.2 Notifications to the member

| Event | Today (Phase 5 § O) | Needed for the app |
|---|---|---|
| `team.invitation_sent` | email/SMS, plus push when the person has an account | unchanged; deep link `gooswing://team-invitations` |
| `team.member_updated` (permission or event scope changed) | push to the member | add `data { organizerId, permissions, eventAccess }` so the app updates without a reload |
| `team.member_removed` | email only | **add push + in-app** with `data { organizerId, organizerName }`. The app shows "Your access to X was removed". |
| `staff.event_tonight` (new, optional) | — | push at doors − 1 h to members with `entry` or `music` on that event: "Tonight at Studio Neuf · doors 22:45". Off by default; preference `teamShifts`. |

---

## G. Order of work

1. **§ B.1 and § B.3:** member access rules and the exempt-header bug. Without them, nothing works for a member.
2. **380** staff events. The partner Home and every tool open from it.
3. **EXT 232** (`today`, `grantedBy`) and **EXT 247** (`eventAccess`): switcher and invitation card.
4. **381**, EXT 182 and EXT 185: offline door. Scanning works online without them.
5. **382–383**, EXT 176–178: DJ requests and the vote-list details.
6. **384–385**: music insights.
7. **EXT 318** `byStaff` and § F.2 notifications.

## H. Decisions

| # | Decision | Why |
|---|---|---|
| H1 | Members see a partner's events only through **380**, not route 75. | Route 75 returns the full event (prices, settings) for the website's editor. 380 returns only what staff need, per permission. |
| H2 | Offline conflicts: **earliest scan wins**. | It matches what happened at the door, and both staff members see the same answer after the sync. |
| H3 | Dismissed requests are **per event**, shared by the music team. | Two DJs on one night must see the same list. |
| H4 | `managedBy: artist` behaves like `both` until artist access ships. | Otherwise an event could end up with nobody allowed to edit its music. |
| H5 | The "Social" tools other than reviews stay out. | Messaging and Community are not built. The permission is already stored. |
