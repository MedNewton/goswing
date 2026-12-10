# GoSwing — REST API Phase 5 Route Specs (Admin Website & Public Site Redesign)

**Date:** 2026-12-07, updated 2026-12-08
**Status:** Ready for OPTIDEEP. The website is built against this spec (§ V).
**Apps:** `goswing-admin` (the new website: public site, partner pages, partner sign-up and onboarding, partner workspace). The mobile app is touched only where noted.
**Complements:** `2026-05-21-rest-api-phase-2-routes.md` (routes 1–59), `rest-api-phase-3-admin-routes.md` (routes 60–127), `2026-11-27-rest-api-phase-4-redesign-routes.md` (routes 128–214), and the Phase 4 follow-up of 2026-12-05.

The partner website is being redesigned end to end. The new site has four parts:

1. **Public website.** Home, explore events, explore venues, event / venue / organizer pages, get the app, about, help, legal, cookies. It is anonymous and server-rendered for search engines.
2. **Partner pages.** For venues, for organizers, create an event, talk to sales.
3. **Partner sign-up and a 5-step onboarding.** A partner is a venue or an organizer.
4. **Partner workspace.** About 38 screens: dashboard, events, venues, bookings, check-in and door, guests, reviews, music, finance, payouts, commission, analytics, team, verification, account, help. A new partner first sees a reduced "not verified yet" mode.

This document specifies **every backend change the new website needs**. Each part of the design was mapped to the live API, checked on 2026-12-07. What exists is listed as **Uses (live)**. What changes is marked **EXT route NN**. What is missing gets a new route number.

**Out of scope for Phase 5:**
- Community (groups, moderation, posts);
- Inbox / messaging (including the GoSwing ↔ partner chat during review);
- Line-up (artists on an event): the Phase 4 routes 141 and 172–175 stay as they are;
- Marketing (the design shows it as "Coming soon");
- the user social features (Phase 4 routes 186–211).

The "Social" team permission is stored (§ F) but nothing in Phase 5 uses it yet.

**No payments yet.** Stripe is not set up. In the app, tickets are "bought" with one click during the test phase, and no money moves. Phase 5 therefore runs in **test mode** (§ A.9):
- **Not built now:** § P (finance, payouts, commission: routes 349–376, EXT 95–101 and EXT 150), the payment link of route 311, and the payout gate `422 payouts_not_set_up`. § P stays in this document so the design work isn't lost; it will be built when payments start.
- **Built now, in test mode:** everything else. Refunds and cancellations change statuses only (§ A.9).

**References:** a bare "§ X.n" is a section of this document. Sections of earlier documents are written "Phase 2 § X.n", "Phase 3 § X.n" or "Phase 4 § X.n". "Route NN" or a bare number is the route catalog number.

Routes are numbered from **215**, so the catalog stays contiguous:

| Routes | Phase |
|---|---|
| 1–7 | Phase 1 |
| 8–59 | Phase 2 |
| 60–127 | Phase 3 |
| 128–214 | Phase 4 |
| 215 and up | Phase 5 |

Each area has its own block of numbers, so gaps between areas are intentional:

| Routes | Area |
|---|---|
| 215–219 | § A |
| 220–264 | § C–F and § S |
| 265–309 | § G–I |
| 310–379 | § J–P |

> **Start here (2026-12-08).**
> 1. **Please generate the website API key** (`X-Api-Key`) and send it to us privately: § V.1.
> 2. The new website is already built against this spec. None of the new routes is live yet, so each one you ship lights up a screen straight away: § V.2 and the order in § T.
> 3. Two rules the website relies on: errors are always JSON (§ V.3), and new literal paths must not be caught by older `:id` routes (§ V.4).

---

## Contents

- A. Conventions (deltas only)
- B. Decisions needed from GoSwing (read first)
- C. Public website: anonymous reads, slugs, public forms
- D. Partner identity, onboarding and memberships
- E. Verification and partner agreement
- F. Team and permissions
- G. Events
- H. Hosting requests and partner venues
- I. Venues and the organizer page
- J. Bookings
- K. Check-in and door
- L. Guests (CRM)
- M. Reviews
- N. Music
- O. Dashboard, analytics, notifications and search
- P. Finance, payouts and commission
- Q. Bugs found on the live API
- R. Business values still missing (placeholders)
- S. Account, settings and help
- T. Implementation order
- U. Route index
- V. Website status and handover (2026-12-08)

---

## A. Conventions (deltas only)

### A.1 Everything from Phases 2–4 still applies

The following conventions are unchanged:

- camelCase JSON;
- ISO-8601 UTC timestamps with milliseconds;
- money as integer cents plus `currency` (`EUR` or `MAD`);
- explicit `null`, and `[]` for an empty list;
- the error envelope `{ "error": { "code", "message", "details" } }`;
- `Idempotency-Key` on every POST;
- cursor pagination: `cursor` and `limit` in the request, `nextCursor` in the response (Phase 4 § A.4);
- geo and time-window parameters (Phase 4 § A.2–A.3).

Two Phase 3 / Phase 4 open questions are settled here:

- **Revenue:** one definition everywhere. Revenue is what guests paid for tickets, net of refunds, before GoSwing commission. It is the same number on the dashboard (114), in analytics (§ O) and in finance (§ P).
- **Tags:** the tag types are `category | party_type | music_style | extra_service | audience`. The `audience` type is new (§ I).

### A.2 Active partner: `X-Organizer-Id`

A user can now belong to **several partners**, for example a venue owner who also runs an organizer brand (§ D).

- Every `/v1/admin/*` route accepts the header `X-Organizer-Id: <organizerId>` to pick the partner the call acts on.
- The header is required only when the user has more than one active membership. Without it, those calls return `400 organizer_required`.
- A partner the user is not a member of returns `403 not_a_member`.
- Route 60 (`/v1/admin/me/context`) takes the same header and returns the context for that partner.
- A user with a single membership behaves exactly as today, with or without the header.

### A.3 Roles and permissions

A membership has:

| Field | Values | Meaning |
|---|---|---|
| `role` | `owner \| admin \| member` | `owner`: one per partner. Manages the team, payouts and verification, and can transfer ownership. `admin`: full use of the web workspace, except the owner-only actions. `member`: works in the mobile app (and in the web screens its permissions open, § F). |
| `permissions[]` | subset of `entry \| music \| social` | For `member`. `entry`: check-in, door, guest list. `music`: music settings, vote lists, suggestions. `social`: stored now, used later (community). |
| `eventAccess` | `"all"` or `[eventId, …]` | For `member`: which events the permissions apply to. |

**Owners and admins** implicitly have every permission on every event.

**Errors:**

| Status and code | When |
|---|---|
| `403 forbidden_permission` | The caller lacks a role or permission. `details.required` holds what was needed, e.g. `"admin"` or `"entry"`. |
| `403 event_not_in_scope` | A member acts on an event outside its `eventAccess`. |

Each route has an **Access:** line. The old roles `admin | dj | entrance_manager | finance_manager` are migrated as described in § F.

### A.4 Verification gate

Some actions are refused until the partner is verified (§ E). They return `403 partner_not_verified`, with `details.verificationStatus` (`needed | review | rejected`).

Routes say **Gated: yes** when the gate applies. The gate is enforced on the server, not only hidden in the UI. Unverified partners can still:

- complete their profile;
- prepare draft events and venues;
- invite their team;
- go through verification and payout setup.

### A.5 Exports (routes 215–216)

One mechanism serves every "Export" button.

#### Route 215 — POST `/v1/admin/exports`

**Access:** depends on the `kind` (see the section that defines it). **Gated:** no.

```json
// request
{ "kind": "bookings", "format": "csv", "filters": { "eventId": "…", "from": "…", "to": "…" }, "columns": ["bookingRef", "guestName", "tickets", "amountCents"] }
// 202
{ "exportId": "exp_…", "status": "pending" }
```

- `format` is `csv | xlsx | pdf | json`; each `kind` lists the formats it supports. `json` is for the GDPR data export of one guest (`guest_data`).
- `columns` (optional): the columns the user picked, in order. Each kind lists its allowed columns; when `columns` is left out, the kind's default columns are used. An unknown column returns `422 validation_failed`.
- The server builds the file in the background and stores it privately.
- It notifies `export.ready` (§ O): an in-app notification, plus an email with a link that needs sign-in.
- Error `422 unknown_export_kind` for a kind that doesn't exist.

#### Route 216 — GET `/v1/admin/exports/:exportId`

```json
{ "exportId": "exp_…", "kind": "bookings", "status": "pending|ready|failed", "downloadUrl": "https://…", "expiresAt": "…", "rowCount": 412 }
```

- `downloadUrl` is a signed URL valid for 15 minutes, and is present only when the export is `ready`.
- Files are deleted after 7 days.
- Exports of personal data (bookings, guests, door lists) are written to the partner activity log (§ F).

The kinds are defined where they are used:

| Kind | Access | Section |
|---|---|---|
| `bookings` | owner, admin | § J.9 |
| `door_guests` | owner, admin, member with entry | § K.11 |
| `guests`, `guest_data` | owner, admin | § L.7 |
| `reviews` | owner, admin | § M.7 |
| `analytics_report` | owner, admin | § O.3 |
| `transactions`, `statement`, `tax_report` | owner, admin | § P.14 |
| `activity` | owner, admin | § F.5 |

### A.6 Notifications produced by the server

Some actions notify people: an in-app notification in the workspace bell, an email, and a push for members using the mobile app.

- Routes that do this say **Notifies: `<eventName>`**.
- The catalog of event names, who receives each one, and the channels are in § O.
- Email templates exist in French and English, and follow the recipient's notification preferences (§ S).

### A.7 Anonymous public reads

The public site is rendered by our Next.js server.

- It calls the read routes listed in § C **without a user JWT**, with the server-to-server header `X-Api-Key`, as Phase 3 § A.1 already allows for `/v1/public/*`.
- In those calls, user-specific fields (`isFollowing`, `isSaved`, `isGoing`, …) are `false`.
- A call with neither a JWT nor a valid key returns `401`.

### A.8 New error codes (summary)

| Code | Status | Meaning |
|---|---|---|
| `organizer_required` | 400 | User has several memberships and sent no `X-Organizer-Id` |
| `not_a_member` | 403 | `X-Organizer-Id` names a partner the user isn't in |
| `forbidden_permission` | 403 | Missing role or permission (`details.required`) |
| `event_not_in_scope` | 403 | Member acts outside `eventAccess` |
| `partner_not_verified` | 403 | Verification gate (§ E) |
| `payouts_not_set_up` | 422 | Paid tickets need payouts set up first (§ P). Never returned in test mode (§ A.9) |
| `payments_disabled` | 422 | An action that needs real payments while payments are off (§ A.9) |
| `unknown_export_kind` | 422 | § A.5 |

Each area may add its own codes. They are listed with the routes that use them.

---

### A.9 Test mode: no payments yet

Until payments go live, the platform runs in test mode. One switch, `payments.enabled`, is stored in the platform config (route 229) and is `false` for now. While it is `false`:

| Area | Behaviour in test mode |
|---|---|
| Guest booking (Phase 4 route 145 and L.1, `paymentMode: payNow`) | As today: one click, no provider. Paid tickets are recorded as paid, with `paymentStatus: paid`, `paymentMethod: "test"` and the ticket price as the amount. No guest service fee is added (`serviceFee` = 0). |
| Revenue figures (dashboard 343, analytics 345, event overview 77, booking lists 90/91) | Count these test bookings at their ticket price, so the screens show real-looking numbers. Responses don't change shape. |
| Refunds (route 313, and decline 312, ban 328, event cancel 270, which call it) | Run as specified, but with `method: "none"`: tickets are voided, seats go back to stock, the booking becomes `refunded` or `cancelled`, and the RefundRecord is `succeeded` at once. No provider call, no ledger line, no commission. The guest notification says the booking was cancelled; it says nothing about money. |
| Manual booking (route 311) | `paymentMode` ∈ `free`, `payAtVenue` only. `paymentLink` returns `422 payments_disabled`. |
| Publishing paid events (§ G.8, check 3) | Skipped: `422 payouts_not_set_up` is never returned. |
| Pay at venue and the door (routes 184, 319, 320) | Work as specified: cash and the venue's own card terminal are recorded by staff, no provider involved. GoSwing Tap to Pay (Stripe Terminal) is not available. |
| Finance, payouts, commission (§ P), refund requests and disputes | Not built. The workspace hides these screens or shows "Coming soon". Attention counts for refund requests, disputes and commission are omitted (§ O.2). The dashboard's `nextPayout` is `null`. |
| Verification (§ E) | Built. Only the DAC7 tax fields (`tin`, `dateOfBirth`) are optional until payments start: they are needed only to report partner income. |
| Exports | `transactions`, `statement` and `tax_report` are not available (`422 unknown_export_kind`). |

When payments start, GoSwing turns `payments.enabled` on. Test bookings stay in the history as `paymentMethod: "test"`, and finance figures (§ P) count only real payments.

## B. Decisions needed from GoSwing (read first)

The design leaves some choices open, or contradicts itself. This spec is written with the **recommended** option of each one, so the backend can start now. A different answer changes only the routes named in the row.

### B.1 Decisions that shape the build

Because payments are not live (§ A.9), **B1–B3, B9–B11, B15 and B16 can wait** until payments start. The others are needed now.

These are for the product owner. Please answer them before OPTIDEEP starts the sections they touch.

| # | Question | Options | Recommended (what this spec assumes) | Touches |
|---|---|---|---|---|
| B1 | **Fee model.** The booking detail shows a guest service fee, with the partner paying only card fees. The Commission page shows a partner commission `[YOUR FEE %]` on online sales. | guest service fee only / partner commission only / both | A **fee plan per partner**, set by GoSwing staff, that can hold both. GoSwing picks the launch values (§ R). | § P.0, 229, 77, 343 |
| B2 | **Payment provider and charge model (EUR)** | Stripe Connect Express or Custom; destination charges or separate charges and transfers | **Stripe Connect Express** with **separate charges and transfers**. The payout is released after the event plus `[HOLD PERIOD]`. With Express, bank accounts are managed in Stripe's hosted pages. | § P, 148–150 |
| B3 | **Morocco (MAD):** payout and collection provider, and the legal entity | Stripe is not available for MAD payouts | Open question. **Launch EUR first**; MAD partners can sell pay-at-venue and free tickets only until a provider is chosen. | § P.20 |
| B4 | **Do organizers go through verification** (KYB, agreement) and the "not verified yet" mode? The design sends new organizers straight to the full workspace, yet says "We verify every organizer". | yes / no | **Yes, the same flow as venues.** KYB and DAC7 apply to both. | § D.9, § E |
| B5 | **Existing partners when Phase 5 ships** | grandfather as verified / everyone starts at `needed` | **Grandfather** partners that have at least one published event (`legacyVerified: true`). Staff can ask for documents later. | § E.1 |
| B6 | **Follow, save, vote and book on the public website** | the buttons open the app (deep link, QR) / add a visitor sign-in to the website | **Open the app.** There is no visitor account on the web in v1. | § C.10 |
| B7 | **The old `finance_manager` role** | becomes `admin` / becomes a member with no permission / a 4th permission `finance` | **Becomes `admin`.** Owners are told by email. | § F.6 |
| B8 | **Members (Entry / Music staff) on the web workspace** | none, app only / a reduced web workspace | **None in v1.** A member who signs in on the web sees "Use the GooSwing app". | § A.3, § F.1 |
| B9 | **Commission on pay-at-venue tickets:** what proves the guest came | door scan and venue code only / also a location "presence" signal from the guest app (needs consent) | **Door scan and venue code only in v1.** The presence signal (route 376) comes later, with consent. | § P.15, 376 |
| B10 | **Refunds:** who pays what | — | Guest gets the ticket price back. The guest service fee is **not** refunded, except when the booking is declined, the guest is banned or the event is cancelled. The partner bears card fees on refunds, and dispute amounts and fees. All of this is written in the Partner agreement. | § J.6, § P |
| B11 | **Who sells the ticket (merchant of record)** and the VAT on tickets | the partner / GoSwing as agent | **The partner** is the seller. GoSwing invoices its own fees with 20 % VAT. To confirm with the accountant. | § P.13–P.14 |
| B12 | **Partner agreement updates** | after the deadline, stop sales and publishing / banner only | **Stop ticket sales and publishing** after `acceptBy`, as the design says ("accept it to keep selling tickets"). | § E |
| B13 | **E-signature of the agreement** | in-house click-to-sign with audit trail / Yousign or DocuSign | **In-house** for v1 (version, time, IP, identity, hashed PDF). | 239–240 |
| B14 | **Public forms** (sales leads, support, DSA reports, "text me the link") | stored in Odoo / emailed to mailboxes by our website | **Odoo**: CRM leads, Helpdesk (or a small `mail.thread` model), and a DSA register. **One SMS provider** for both the app link and phone invitations; France and Morocco at launch. | 224–227, 255 |
| B15 | **Payout schedule options.** Finance offers daily / weekly / monthly / manual; Payout setup also offers "Every 2 weeks", which Stripe doesn't support. | — | **Daily / weekly / monthly / manual everywhere**; drop "Every 2 weeks". "Pay out now" is Instant when the schedule is automatic, Standard only on a manual schedule. | § P.4 |
| B16 | **What blocks publishing paid events** | payout account only / account + commission collection method | Payout account for paid tiers. **Plus** an active collection method (SEPA / card) when pay at venue is on. | § G.8, § P.6 |
| B17 | **Step-up sign-in for sensitive actions** | require a recent second factor / optional | **Require it** for transfer of ownership, pay out now and payout account changes (`403 step_up_required`). | 250, § P |

### B.2 Smaller decisions (the spec applies the recommendation unless GoSwing says otherwise)

**Public site, onboarding, team (§ C–F, § S)**

| # | Question | Recommended |
|---|---|---|
| B20 | Anonymous reads: open the app routes with `X-Api-Key`, or extend `/v1/public/*` | Open the app routes with `X-Api-Key`, so app and web share one shape. `/v1/public/*` is frozen, then retired with the old site (§ C.1). |
| B21 | "Featured this week" on the home page | Route 117 (events with a hero image) at launch; a staff `isFeatured` flag later. |
| B22 | Onboarding step-5 checkbox vs. the agreement signature | Keep both: the checkbox is a consent record; the legal signature (with the company name) happens in Verification. |
| B23 | Can a partner edit its page and venues before verification? | Yes: the data is saved but nothing is public. The UI may still show the lock. |
| B24 | Where onboarding drafts ("Save & exit") are stored | Odoo (route 230), not Clerk metadata. |
| B25 | Inviting someone who already has a GoSwing account | They must accept explicitly (one tap in the app). Nobody is added without consent. |
| B26 | Who may accept an invitation | Only the person whose verified email or phone matches the invitation. |
| B27 | `organizerType` list (onboarding and page edit differ) | One list for both: `collective, promoter, artist, label, festival, association, student_union, brand, other`. |
| B28 | How many partners one user may own | A cap of `[MAX PARTNERS PER USER]` (proposed 5) that staff can raise. |
| B29 | Proof of cookie consent | Kept in the browser at launch. Route 228 logs consent later if legal asks. |
| B30 | Registration document (SIRET / Kbis) for individuals | Optional when `legalStatus = individual`; DAC7 data is still required. |
| B31 | Venue `priceLevel`: the design shows €–€€€€, the API has 1..3 | Extend to 1..4. |

**Events, venues, hosting (§ G–I)**

| # | Question | Recommended |
|---|---|---|
| B40 | "Main room" shown as the place of a venue's own events | Drop it and show the venue name. There is no rooms model. |
| B41 | Crossed-out price on the event view | Cross out the door price; `salePriceCents` is no longer sent by the new form. |
| B42 | Monthly repeat rule (the event view and the form preview disagree) | The same weekday of the month ("2nd Friday"). |
| B43 | How far ahead a series is generated | 26 dates or 6 months, topped up daily. |
| B44 | Editing a repeating event | Route 79 edits one date. Route 272 edits all future dates and overwrites earlier one-date edits. |
| B45 | "Members only" visibility (needs Community) | Hide the option in v1. The server stores it and treats it as "unlisted" (link only). |
| B46 | Night cut-off for counting event days | An end before 08:00 local time does not add a day. |
| B47 | Cancelling an event while it is live | Refused (`409 event_started`); the design has no flow for it. |
| B48 | Revenue sharing between venue and organizer | An information flag only. GoSwing pays the full net to the host, and the venue copy changes. |
| B49 | Can a venue partner ask another venue to host? | No in v1 (`403 forbidden_partner_type`). |
| B50 | Hosting requests for a repeating event | One request per date, plus an "apply to the series" shortcut on route 277. |
| B51 | Publishing before the venue answers | Allowed. The event goes public when the venue approves. |
| B52 | Moving an approved event | A change of more than 2 h sends it back to the venue for approval. |
| B53 | "Jazz bar" category | A new `venueType: jazz_bar`, grouped under Bars in the app. |
| B54 | Gallery video size (design 50 MB, API 100 MB) | Keep 100 MB and fix the copy. |
| B55 | Google Business sync | Odoo calls Google with a daily job. Google photos are not imported (terms of use). Google and Tripadvisor give totals and at most 5 reviews; a full sync needs the owner to connect Google later. |
| B56 | "Team at this venue" | No per-venue team. Teams stay partner-wide, with access per event. |
| B57 | Venue tags vs `venueType` and `amenities` | `category` tags for secondary types only; amenities derived from `extra_service` tags. |
| B58 | Renaming a verified venue or organizer | It stays public during the re-check. |
| B59 | Reactivating a venue or partner | The routes exist (283, 294). Add a button in Settings, or keep it support-only. |
| B60 | Controls the design forgot | Add to the event form: waitlist, sharing and max tickets per order toggles, and a venue picker for partners with several venues. Add a SoundCloud field to the org page edit. Keep one "last entry" input. |
| B61 | Ticket kinds per partner type | No server restriction: any kind for any partner. |

**Bookings, door, guests, reviews, music, finance (§ J–P)**

| # | Question | Recommended |
|---|---|---|
| B70 | Can Entry members read bookings? | Yes, read only, for door use. Lists, summary and exports stay owner / admin. |
| B71 | Guest tags | Both: computed `regular`, `new`, `notBack`, `banned` (read-only), and manual `vip`, `groupLeader`. |
| B72 | Guest email visibility | Shown only if the guest gave it in a booking with this partner. |
| B73 | Ban scope | The partner's own events and every event at venues it owns. |
| B74 | Is the banned guest told? | Yes: reason category, end date and how to contest it, never the staff note. |
| B75 | "Block this guest" vs ban | The same thing: the menu opens the ban flow. |
| B76 | Review window ("7 days after check-in" vs "after the event") | 7 days after the event ends. |
| B77 | Review themes ("What guests mention") | Later (P3); can be cut. |
| B78 | Editing a vote list while it is live | Allowed, and paused lists can resume (§ N.2). |
| B79 | Song search | Our Next.js server calls the music catalog directly; no Odoo route. |
| B80 | Failed commission debit | Retry once, then block publishing new paid events until it is paid. |
| B81 | Card payments at the door | Both GoSwing Tap to Pay (through the platform, online rate) and the venue's own terminal (recorded as `card_terminal`, venue rate). |
| B82 | "Open in Stripe" for disputes | Not possible with platform charges. Drop the link; the evidence is sent from our UI (route 366). |
| B83 | In-app notification for each booking | Only for group bookings of `[GROUP NOTIF THRESHOLD]` (proposed 4) or more, and for pending approvals. An email for every booking if the preference is on. |

---

## C. Public website (anonymous reads, slugs, public forms)

The public site (home, explore events / venues, event, venue and organizer pages, get the app, about, help, legal, cookie banner, partner marketing pages, talk to sales) has **no visitor sign-in**. Every page is server-rendered by our Next.js server, which calls Odoo **server to server** with `X-Api-Key` (§ A.7). Booking, follow, save and vote are handed off to the app (§ C.10).

New routes in this section: 220–229.

### C.1 Anonymous access to app GET routes (the chosen option)

**Decision taken for the spec:** the website reads the **phase 2/4 app routes** (the same ones the mobile app uses) with `X-Api-Key` and **no JWT**. We do **not** extend the `/v1/public/*` family.

Why this option and not "extend `/v1/public/*`":

| Reason | Detail |
| --- | --- |
| One shape per resource | The app and the website show the same event, venue and organizer. The phase 4 shapes (Phase 4 § C.2/C.3 event and tickets, Phase 4 § D.1 `Venue`, Phase 2 § I.1 organizer + stats, Phase 4 § I.4 reviews) already carry everything the web pages need (`openNow`, `rating`, `amenities`, `openingHours`, `doorPriceCents`, `seatsAvailable`, `benefits`, `area`, `followerCount`, organizer `stats`). Extending `/v1/public/*` means writing these shapes and the C.1 filters a second time and keeping two copies in sync. |
| Little new code | The 21 routes exist and are live. The change is one branch in the auth layer ("valid API key, no user") plus "no user" defaults in a few serializers. |
| Already the pattern | Routes 136, 141, 157, 158, 160, 162, 208, 209, 212 are already anonymous today. |
| Control | The key is a server secret (never in a browser). Odoo can rate-limit, log and revoke it. Rich data is not opened to browser scrapers. |
| Exit path | `/v1/public/*` (116–127) is frozen as-is for the current admin site and can be retired when the new site ships. |

#### Rules (apply to every route in the table below)

| Rule | Detail |
| --- | --- |
| Auth branch | Request with a valid `X-Api-Key` and **no** `Authorization` → anonymous mode. Request with a valid JWT → normal user mode (JWT wins, key ignored). Neither → `401 unauthenticated` (unchanged). Unknown or revoked key → `401 invalid_api_key`. |
| Visitor IP | The Next.js server sends the visitor IP in `X-Client-Ip`. Odoo trusts this header **only** when the API key is valid, and uses it for per-visitor rate limits (§ C.5–C.9) and distance-free geo defaults. |
| User fields | In anonymous mode every per-user field has its "nobody" value: `isFollowing`, `isSaved`, `favorite`, `notifyNewEvents`, `isGoing` = `false`; `myAccess`, `voting` (per-user part) = `null`; friends / attendee avatars (`attendees[]`) = `[]`. Counts (`attendeeCount`, `followerCount`) stay. |
| Visibility | Same as a signed-in guest: published content only. Content of partners whose `verificationStatus ≠ verified` is never returned (detail routes answer `404 not_found`, lists skip it) — see § E.8. Cancelled events stay readable with `status: "cancelled"` (the page shows a banner). |
| Caching | Anonymous answers carry `Cache-Control: public, max-age=60, s-maxage=60` and `Vary: Authorization`. Lists and detail pages may be cached 60 s by Odoo too. |
| Rate limit | Per key: [RATE LIMIT, e.g. 50 req/s burst 200]. Over → `429 rate_limited`. |
| Slugs | Every detail route below that takes `:id` also accepts a slug (§ C.2). |

#### Routes opened to anonymous calls

| Route | Path | Used by | Change needed |
| --- | --- | --- | --- |
| 1 | GET `/v1/events` | home rows, explore events (grid + map) | anonymous mode; EXT § C.4 |
| 2 | GET `/v1/events/:idOrSlug` | event page | anonymous mode; EXT § C.3 |
| 3 | GET `/v1/events/:idOrSlug/ticket-types` | event page tickets panel | anonymous mode (no user fields) |
| 5 | GET `/v1/events/:idOrSlug/similar` | "More nights like this" | anonymous mode |
| 6 | GET `/v1/events/upcoming-by-venue-or-organizer` | venue / organizer pages | anonymous mode |
| 28 | GET `/v1/organizers/:idOrSlug` | organizer page | anonymous mode; EXT § C.6 |
| 29 | GET `/v1/organizers/:idOrSlug/summary` | organizer card on the event page | anonymous mode; EXT § C.6 |
| 31 | GET `/v1/organizers/:idOrSlug/reviews` | (organizer reviews, available) | anonymous mode |
| 32 | GET `/v1/organizers/:idOrSlug/events` | organizer upcoming / past | anonymous mode; EXT § C.6 |
| 33 | GET `/v1/organizers/:idOrSlug/similar` | (available) | **live bug: route missing** (HTML 404); implement as phase 2 I.6, anonymous |
| 126 | GET `/v1/public/cities` | city switcher, about | none (already public) |
| 127 | GET `/v1/public/tags?type=` | vibe / category chips | none (already public) |
| 128 | GET `/v1/venues` | home venues row, explore venues | anonymous mode; EXT § C.5 |
| 129 | GET `/v1/venues/:idOrSlug` | venue page | anonymous mode |
| 130 | GET `/v1/venues/:idOrSlug/events` | venue page Events tab | anonymous mode |
| 131 | GET `/v1/venues/:idOrSlug/similar` | (available) | anonymous mode |
| 132 | GET `/v1/venues/:idOrSlug/media` | venue page Photos tab | anonymous mode |
| 136 | GET `/v1/discover/places` | "Best places this week" | none (already anonymous) |
| 157 | GET `/v1/venues/:idOrSlug/reviews` | venue page Reviews tab | none (already anonymous); EXT § C.5 |
| 158 | GET `/v1/events/:idOrSlug/reviews` | (event reviews, available) | none (already anonymous) |
| 162 | GET `/v1/events/:idOrSlug/vote-list` | song vote block on the event page | none (already anonymous; `404` when no list is open) |

Until § C.1 is live, the new site falls back to the `/v1/public/*` routes 116–118 and 120–125 (§ V.1). Keep them unchanged until we confirm the switch, then until the current admin site is retired.

### C.2 Slugs for events, venues and organizers

Public URLs: `/events/[slug]` (share `/e/[slug]`), `/venues/[slug]`, `/organizers/[slug]`.

**EXT shapes:** add `slug` (string) to the Phase 4 § D.1 `Venue` shape and to the organizer shape (phase 2 I.1 / I.2, routes 28, 29). Events already have a slug (`slug` / `externalId`, phase 2 § A.2). Also add `organizerSlug` and `venueInfo.slug` to the Phase 4 § C.2 event shape so the event page can link without an extra call (§ C.3).

| Rule | Detail |
| --- | --- |
| Format | `^[a-z0-9]+(-[a-z0-9]+)*$`, max 80 chars. Accents transliterated (`é` → `e`), other characters dropped. If nothing is left (e.g. a name in Arabic script only), use `p-<first 8 chars of the uuid>`. |
| Source | Event: title (+ `-dd-mm` of `startsAt` when the title slug is taken). Venue: `name-city` (`studio-neuf-paris`). Organizer: name (`nuit-blanche-collective`). |
| Uniqueness | Unique per type (an event and a venue may share a slug). Collision → suffix `-2`, `-3`… |
| Reserved | `new`, `edit`, `app`, `e`, `search`, `map`, `api`, `admin`, `login`, `signup` are never generated. |
| Renames | A new slug is generated when the source field changes (title, name, city). The old slug is kept in a **slug history** forever and still resolves. |
| Lookup | Every route that takes an event, venue or organizer `:id` (2, 3, 5, 28–33, 129–132, 157, 158, 162, 223, and admin-side "view as guest" links) accepts the uuid, the current slug or any historical slug, and returns the current `slug`. The Next.js server compares it with the requested one and answers `308` to the current URL. |
| Deleted | A slug whose entity was deleted resolves to `410 gone` on route 220 so the site can answer `410` (SEO). |

#### C.2.1 Route 220 — GET `/v1/public/slugs/:type/:slug`

Cheap resolver used by the Next.js middleware (redirects, `/e/[slug]` share links) without loading the full page payload.

**Access:** `X-Api-Key` (anonymous) or any JWT. Not gated.

`:type` ∈ `event | venue | organizer`.

**Response 200**

```json
{ "type": "venue", "id": "uuid", "slug": "studio-neuf-paris", "isCurrent": false }
```

`isCurrent: false` = the requested slug is a historical one; redirect to `slug`.

**Rules:** Hidden content (draft, unverified partner) → `404`. Organizer with `partnerType = venue` is still resolved as `organizer` (the redirect to its venue is decided with `primaryVenue`, § C.6).

**Errors:** `400 validation_failed` (bad type), `404 not_found`, `410 gone`.

### C.3 Event page (route 2 / 3 / 5 / 162)

Shows the event, tickets (booking is finished in the app), organizer and venue cards, song vote block, similar events.
**Uses (live):** 2, 3, 5, 29, 129, 162 (all anonymous per § C.1).

**EXT § C.2 event shape** (routes 1, 2, 5, 6):

| Field | Type | Notes |
| --- | --- | --- |
| `organizerSlug` | string | for the "by Nuit Blanche Collective" link |
| `venueInfo.slug` | string \| null | `null` when the venue is not on GooSwing (`registered: false`, no link) |
| `venueInfo.area` | string \| null | "Paris 11e" next to the venue name (same value as § D.1 `area`) |
| `venueInfo.postalCode` | string \| null | address block |
| `voteListOpen` | bool | `true` when a vote list of this event is open now. Lets the page show "LIVE VOTE OPEN" without calling 162 for every card. Cacheable. |

Fields the page also needs but that belong to the event form (specified in § G, not here): `dressCode`, `idRequired` (fallback to the venue values), ticket `kind`, `options[]`, `allowsGroupBooking`, `maxPerOrder`, service fee in checkout.

"Friends going" is hidden on the web (needs a guest JWT and user social, routes 186–207, excluded). Line-up block: excluded.

### C.4 Home and explore events

**Home sections** (no new route; the Next.js server calls these in parallel, cache 60 s):

| Section | Route |
| --- | --- |
| City switcher | 126 |
| "Happening in {city}" + when chips (Tonight, This weekend, This week, Free entry) | 1 `city`, `from`/`to` (computed in the city timezone on our side), `isFree`, `limit=8` |
| Live vote showcase | static marketing (recommended), or 162 of one chosen event |
| Venues row | 136 `city&period=week` or 128 `city&sort=rating&limit=4` |
| Browse by vibe | 127 `type=party_type` and `type=music_style` |
| Artists block, communities block | excluded (static illustration) |
| Store badges, QR | site config (env), not Odoo |

**Explore events** uses route 1 with the phase 4 § C.1 filters (`q`, `city`, `from`/`to`, `isFree`, `partyTypes[]`, `musicGenres[]`, `lat`/`lng`, `sort`, `limit`, `cursor`). "Featured this week" uses 117 (events with a hero image) for launch.

**EXT route 1:**

| Param / field | Type | Notes |
| --- | --- | --- |
| `sort=price` | enum value | ascending `fromPriceCents`; free events first; ties by `startsAt` |
| `totalCount` (response) | int | total matching items for "All events in Paris (42)". Exact up to 1000, then `1000` + `totalCountCapped: true` |

Category chips must come from 127; they only return results once live bug F3 (`partyTypes` empty on every event) is fixed.

### C.5 Explore venues and venue page

**Uses (live):** 128, 129, 130, 132, 136, 157 (anonymous per § C.1).

**EXT route 128:**

| Param | Notes |
| --- | --- |
| `sort=events_this_week` | descending `eventsThisWeek`, then `rating.average` |

**EXT § D.1 `Venue`** (fields needed by explore and home only; the venue shape and the door / house-rule fields `minAge`, `idRequired`, `dressCode`, `houseRules[]`, `nearestTransit`, `priceLevel` range are owned by § I):

| Field | Type | Notes |
| --- | --- | --- |
| `eventsThisWeek` | int | published events with `startsAt` in [now, now + 7 days) |
| `nextOpensAt` | ISO \| null | next opening from `openingHours` in the venue timezone ("Opens at 18:00"); `null` when open now or unknown |
| `nextEvent` | `{ id, slug, title, startsAt }` \| null | next published event at the venue ("Next: tonight · Deep House Session") |

**EXT route 157 item:**

| Field | Type | Notes |
| --- | --- | --- |
| `event` | `{ id, slug, title }` \| null | the event the reviewer attended ("Deep House Session · 2 weeks ago") |

Explore type chips "Jazz bar", "Brunch", "Live music" are not venue types; the frontend maps them to `musicGenres[]` / `partyTypes[]` filters on 128. No backend change.

### C.6 Organizer page and public organizer list

**Uses (live):** 28, 32 (`when=upcoming|past`), 29 (anonymous per § C.1).

**EXT routes 28 / 29 (organizer shape):**

| Field | Type | Notes |
| --- | --- | --- |
| `slug` | string | § C.2 |
| `primaryVenue` | `{ id, slug, name }` \| null | only for `partnerType = venue`: its first venue. The website redirects `/organizers/[slug]` to `/venues/[primaryVenue.slug]`. `null` for organizer partners. |

**EXT route 32 (`when=past` items):**

| Field | Type | Notes |
| --- | --- | --- |
| `rating` | `{ average, count }` \| null | event reviews of that past event ("★ 4.8"); `null` when no review |

#### C.6.1 Route 221 — GET `/v1/public/organizers`

Public list of organizer pages (sitemap, future explore). Venue partners are not listed (they are reached through their venues).

**Access:** `X-Api-Key` or any JWT. Not gated (only verified partners are returned).

**Query:** `city` (case-insensitive exact), `q` (name), `limit` (default 20, max 100), `cursor`.

**Response 200**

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

Sort: `followerCount` desc, then `name`. **Errors:** `400 validation_failed`.

#### C.6.2 Route 222 — GET `/v1/public/sitemap`

Feed for `sitemap.xml`. Returns every public page of one type with its last change.

**Access:** `X-Api-Key`. Not gated.

**Query:** `type` ∈ `event | venue | organizer` (required), `limit` (default 1000, max 5000), `cursor`.

**Response 200**

```json
{ "items": [ { "id": "uuid", "slug": "deep-house-session", "updatedAt": "2026-12-01T10:00:00.000Z" } ], "nextCursor": "string | null", "hasMore": true }
```

**Rules:** events: published, upcoming and past of the last 12 months, cancelled excluded. Venues and organizers: verified partners only. `updatedAt` = latest change of the page content (name, description, media, events list).
**Errors:** `400 validation_failed`.

#### C.6.3 Route 223 — GET `/v1/organizers/:idOrSlug/venues`

"Where they play" block: distinct venues of the organizer's published events.

**Access:** `X-Api-Key` or any JWT. Not gated.

**Query:** `months` (default 12, max 36).

**Response 200**

```json
{
  "items": [
    { "id": "uuid | null", "slug": "studio-neuf-paris | null", "name": "Studio Neuf", "area": "Paris 11e", "city": "Paris", "registered": true, "eventCount": 14, "lastEventAt": "2026-11-14T22:00:00.000Z" }
  ]
}
```

**Rules:** events with `startsAt` in the last `months` months or upcoming. Off-platform places (phase 4 § R.3, `venueId: null`) are included with `id: null`, `slug: null`, `registered: false`, grouped by `googlePlaceId` or by name + city. Sort `eventCount` desc. Max 24 items.
**Errors:** `404 not_found`.

### C.7 Get the app and "Text me the link"

The Get-the-app page (`/app`) and the event page booking hand-off ("Finish your booking in the app" → "Text me the link instead") send the visitor an SMS with a link that opens the app (universal link / store fallback, built on our side).

#### Route 224 — POST `/v1/public/app-links/sms`

**Access:** `X-Api-Key` + `X-Client-Ip`. Not gated. `Idempotency-Key` required. Captcha is checked by our Next.js server before calling (Turnstile / hCaptcha).

**Request**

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

`phone` (E.164) and `locale` (`fr|en`) required; the rest optional (`ticketTypeId`, `quantity` and `optionId` only with `eventSlug`).

**Response 202**

```json
{ "status": "queued" }
```

**Rules**
- The server **builds the link itself** from its config (`[WEB BASE URL]/app` or `[WEB BASE URL]/e/{slug}?t={ticketTypeId}&q={quantity}&o={optionId}`). The client never sends a URL (no spam relay).
- SMS text from a fixed template per locale ("GooSwing: get the app and finish your booking: {link}").
- The phone number is **not stored** (the page promises "only used to send the link, then it is deleted"). Only a salted hash is kept 24 h for rate limits.
- Rate limits: 3 per number per 24 h, 10 per IP per hour → `429 rate_limited`.
- Allowed countries: [SMS COUNTRIES, e.g. FR, MA, BE, ES]; others → `422 unsupported_country`.
- Unknown `eventSlug` → the generic app link is sent (no error, no information leak).

**Errors:** `400 validation_failed`, `422 unsupported_country`, `429 rate_limited`, `503 upstream_unavailable` (SMS provider down).

### C.8 Public forms: sales leads, support requests, content reports

Common rules for routes 225–228: `X-Api-Key` + `X-Client-Ip`, `Idempotency-Key` required, captcha checked by our server before the call, rate limit 5 per IP per hour per route (`429 rate_limited`), text fields trimmed, HTML stripped, `message`-type fields max 5000 chars. Not gated.

#### Route 225 — POST `/v1/public/sales-leads`

Talk-to-sales form (`/sales`).

**Request**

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

| Field | Rule |
| --- | --- |
| `partnerType` | required, `venue | organizer | other` |
| `firstName`, `lastName` | required, 1..80 |
| `email` | required, valid email |
| `phone` | optional, E.164 or free text ≤ 30 |
| `organizationName` | required, 1..120 |
| `city` | required, 1..80 (free text) |
| `eventsPerMonth` | required, `1-4 | 5-10 | 11-30 | 30+` |
| `message` | optional, ≤ 5000 |
| `locale` | `fr | en` |
| `source` | `talk-to-sales | partner-page | create-event` (default `talk-to-sales`) |

**Response 201**

```json
{ "leadId": "uuid" }
```

**Rules:** creates a `crm.lead` (type lead, tags `partnerType`, `eventsPerMonth`, `source`). Same email within 24 h → the existing lead is updated (message appended) and its id returned. Confirmation email to the sender ("someone from our team will email you within [RESPONSE TIME]").
**Notifies:** `sales.lead_created` (sales team).
**Errors:** `400 validation_failed`, `429 rate_limited`.

#### Route 226 — POST `/v1/public/support-requests`

Help page "Still stuck?" contact form (`/help#contact`).

**Request**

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

| Field | Rule |
| --- | --- |
| `email` | required |
| `topic` | required, `tickets_bookings | payments_refunds | refund | my_account | personal_data | safety | report_content | contest_door_ban | partner_question | other` |
| `bookingRef` | optional, `^GS-[A-Z0-9]{4,12}$` |
| `message` | required, 1..5000 |
| `audience` | `guests | partners` |
| `locale` | `fr | en` |

**Response 201**

```json
{ "reference": "SUP-482913" }
```

**Rules**
- Creates a support ticket (Odoo Helpdesk if installed, else a `mail.thread` on a support model) with topic, audience, locale.
- `bookingRef` is checked silently: when it exists **and** belongs to `email`, the reservation is linked to the ticket; otherwise it is stored as text. The answer never says which.
- `personal_data` topic → also flagged for the DPO queue. `safety` → high priority.
- Acknowledgement email with the reference. Retention: 3 years after closing, then deleted (privacy notice on the page).

**Notifies:** `support.request_created` (support team).
**Errors:** `400 validation_failed`, `429 rate_limited`.

The workspace "Contact support" modal uses route 255 (§ S.7), same ticket model.

#### Route 227 — POST `/v1/public/content-reports`

DSA art. 16 notice form on the legal page "Report content".

**Request**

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

| Field | Rule |
| --- | --- |
| `contentRef` | required: a URL on our domain or a reference `GS-…` (≤ 500) |
| `category` | required, `illegal_content | hate_discrimination | harassment | fraud_scam | intellectual_property | minors_at_risk | personal_data | other` |
| `explanation` | required, 1..5000 |
| `reporterName` | optional |
| `reporterEmail` | optional; **required** when `category = intellectual_property` |
| `goodFaith` | required, must be `true` |

**Response 201**

```json
{ "reference": "DSA-123456" }
```

**Rules:** the server tries to resolve `contentRef` to a target (event, venue, organizer, review, booking ref) and stores `targetType` + `targetId` when found; it never tells the reporter whether it found one. The reference is generated server-side (today the browser invents it). Acknowledgement email when `reporterEmail` is given. Handling (statement of reasons, 6-month appeal) is done by GooSwing staff in the Odoo back office; no partner-facing route (Community moderation is excluded).
**Notifies:** `dsa.report_created` (trust & safety team).
**Errors:** `400 validation_failed`, `429 rate_limited`.

#### Route 228 — POST `/v1/public/consents` (optional, P3)

Proof-of-consent log for the cookie banner. The banner works without it (choice kept in the browser, expiring after 6 months on our side).

**Request**

```json
{ "consentId": "uuid", "action": "custom", "choices": { "measurement": true, "marketing": false }, "policyVersion": "1.0", "locale": "fr" }
```

`consentId` is generated by the browser and kept with the choice. `action` ∈ `accept_all | refuse_all | custom`.

**Response 204.** **Rules:** stores `consentId`, choices, version, timestamp and a salted IP hash for 13 months (CNIL guidance). No user link.
**Errors:** `400 validation_failed`, `429 rate_limited`.

### C.9 Platform config

#### Route 229 — GET `/v1/public/platform-config`

Business values shown on several pages (event page service fee, help, partner pages, onboarding "review takes…", verification) and the current legal versions recorded on acceptance (§ D.6, § E.5). One source so the web, the app and invoices show the same numbers.

**Access:** `X-Api-Key` or any JWT. Not gated. `Cache-Control: public, max-age=300`.

**Response 200**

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

**Rules**
- Values are edited by GooSwing staff in the Odoo back office. All numbers above are placeholders that GooSwing must provide (§ R). `serviceFee` and `partnerCommission` are the **defaults** of the per-partner fee plan (§ P.0); a partner with its own plan sees its own values in the workspace routes of § P.
- `serviceFee` **must** be the value used by checkout (routes 145 / 148). The event page shows it before the hand-off to the app.
- `legal.*.version` must equal the version printed in the static legal texts of the website repo (release process: publish the text, then bump the version here).
- Store URLs, social links and contact emails are **site config** (env), not Odoo.

**Errors:** none besides `401 invalid_api_key`.

### C.10 Follow, save and vote on the web (decision: the web opens the app)

Recommended decision applied in this spec: **no visitor sign-in on the website**. Save event (♡), Follow organizer / venue, "See friends going", "Suggest a song" and "Vote" open the "Open GooSwing in the app" modal with a deep link (universal link + QR + store fallback). Booking does the same ("Finish your booking in the app").

- **Backend work: none.** Anonymous responses always return `isFollowing / isSaved = false` (§ C.1), so the buttons render in their "off" state.
- The deep links (`/e/{slug}?action=save`, `/organizers/{slug}?action=follow`, `/e/{slug}?t=&q=&o=` for booking) are built on our side; AASA / assetlinks are our side.
- The prototype's local toggles are removed from the frontend.
- The alternative (visitor sign-in on the web) is described in § B.

---

## D. Partner identity, onboarding and memberships

New routes in this section: 230–233.

### D.1 Model

| Entity | What it is |
| --- | --- |
| **User** | A Clerk user (`jwt.sub`). Same account in the app and the workspace. Odoo keeps one profile per user (routes 62/63, phase 2 C.1). |
| **Partner** | The `organizer` record (phase 3). Has `partnerType` ∈ `venue | organizer` (phase 4 § R.1), set once at creation (route 65), never changed by the partner (`422 partner_type_immutable` on route 67). A venue partner owns 1..n venues; an organizer partner owns none. |
| **Membership** | Link user ↔ partner: `role` ∈ `owner | admin | member`, `permissions[]`, `eventAccess` (§ A.3, § F.1). **A user may hold several memberships** (e.g. owner of a venue partner and admin of an organizer partner). Exactly one `owner` per partner. |

Replaces the phase 3 rule "one organizer per user" (phase 3 § A.2). The **active partner** of a request is chosen with `X-Organizer-Id` (§ A.2).

Routes **exempt** from `X-Organizer-Id` / `organizer_required` (they work without a partner or across partners): 60, 61, 62, 63, 64, 65, 115 (kinds `avatar`, `organizerImage` only, § D.8), 230, 232, 233, 246, 247, 248, 249, and all `/v1/me/*` routes.

### Shape — Membership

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

`verificationStatus` per § E.1. `eventAccess` is `"all"` or an array of event ids (§ A.3).

### D.2 Clerk ↔ Odoo flow

| Step | Clerk (our frontend) | Odoo |
| --- | --- | --- |
| Partner page CTA, `/signup` (Google, Apple, email + password + consent) | `signUp` custom flow, email code, `legalAccepted` | nothing |
| `/login` (Google, Apple, email + password, forgot password by email code) | `signIn` | nothing |
| First signed-in request | session JWT | **61** provision (profile only, § D.4), then **60** → `needsOnboarding: true`, no active partner |
| User has a pending team invitation | — | 60 `pendingInvitationCount > 0` → the web shows the invitation (247/248) before offering onboarding |
| Onboarding steps 1–4 | — | **64** prefill + draft, **115** uploads (allowed before a partner exists, § D.8), **230** "Save & exit" |
| Step 5 "Create my workspace" | — | **65** creates the partner, the owner membership, the venue (venue partners) and records consents |
| Workspace opens | — | **60** with the new partner active; `verificationStatus: needed` → "new partner, not verified" mode (§ D.9) |
| "Add a venue or organizer profile" (switcher, Settings › Partner profiles) | — | onboarding again → **65** creates a **second** partner; switcher via **232** + `X-Organizer-Id` |
| App user (same email) clicks "Create a partner account" | Clerk says "email taken" → frontend switches to Log in, copy says the app account is reused | then same as above |

The Clerk webhook stays "verify and acknowledge"; Odoo does not depend on it. Email and phone changes are owned by Clerk (phase 4 K.1).

### D.3 EXT route 60 — GET `/v1/admin/me/context`

Called on every workspace page load. Must stay fast (`Cache-Control: private, max-age=30`). Exempt from `organizer_required`: without `X-Organizer-Id` it uses the **last active partner** (stored by the server each time 60 is called with a valid header) or, if none, the first membership by `joinedAt`.

**Response 200**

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

| Field | Notes |
| --- | --- |
| `needsOnboarding` | `true` when the user has **no active membership**. Replaces the "organizer `city` is null" heuristic. |
| `onboarding` | from the draft (§ D.7): `step` 1..5 so login resumes at the right step. |
| `activePartner`, `membership` | `null` when `membershipCount = 0`. |
| `activePartner.verificationStatus` | § E.1 (`needed | review | verified | rejected`). |
| `activePartner.payoutStatus` | `not_set_up | pending | active | restricted` (defined in § P). |
| `activePartner.agreement` | `mustAccept: true` when a newer Partner agreement version exists and the partner signed an older one; `acceptBy` = deadline after which sales stop (§ E.6). Drives the top banner. |
| `capabilities` | computed server-side; the web uses it for locks, the API enforces the same rules. `webWorkspace: false` for `member` (app only, § F.1). `createEvents`, `publishEvents`, `pageLive` = verified. `sellPaidTickets` = verified **and** `payoutStatus = active`. |
| `role`, `organizer` | **legacy** fields kept unchanged for the current admin site until it is retired (`role` mapped per § F.6). |

**Errors:** `401`, `403 not_a_member` (header names a partner the user does not belong to).

### D.4 EXT route 61 — POST `/v1/admin/me/provision`

**Change (stop the stub organizer):** route 61 only upserts the user's profile (step 1 of phase 3 B.2). It **no longer creates an organizer nor a membership**. Any app user who opens `/login` stays a plain user until route 65.

**Response 200**

```json
{ "needsOnboarding": true }
```

**Migration (one-off script):** stub organizers created by the old route 61 that were never completed (name pattern "<name> Organizer <6 chars>", `city` null, no venue, no event, no other member) are archived together with their membership. Partners whose onboarding was completed keep working; their owner membership becomes `role: owner` (§ F.6).

### D.5 EXT route 64 — GET `/v1/admin/me/onboarding`

**Access:** any signed-in user (today `admin` only → change). Not gated. Exempt from `X-Organizer-Id`.

Prefill for a **new** partner: profile values (or Clerk values when empty) + the saved draft.

**Response 200 (added fields)**

| Field | Type | Notes |
| --- | --- | --- |
| `personal.occupation` | string \| null | "Your role" |
| `personal.language` | `fr \| en` | from `/v1/me/settings` (R14) |
| `draft` | `{ draftId, partnerType, step, data, updatedAt, expiresAt }` \| null | § D.7 |
| `organizer`, `venue` | object \| null | now always `null`, except for a **legacy** user whose stub organizer was not archived (city null): then the stub is returned so 65 completes it |

### D.6 EXT route 65 — POST `/v1/admin/me/onboarding`

**Access:** any signed-in user (today `admin` only → change). Not gated. Exempt from `X-Organizer-Id`. `Idempotency-Key` **required** (a replay returns the first response).

Creates a **new partner** every time (no more upsert of "the caller's organizer"). Transactional.

**Request**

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

**Changed / added fields**

| Field | Type | Notes |
| --- | --- | --- |
| `partnerType` | `venue \| organizer` | **required**. Stored on the partner; immutable afterwards. |
| `draftId` | uuid \| null | the draft is deleted on success |
| `personal.occupation` | string ≤ 100 \| null | written to the admin profile (62/63) |
| `personal.language` | `fr \| en` | written to `/v1/me/settings.language` |
| `organizer.email` | email | **required** (public email) |
| `organizer.musicStyleTagIds` | uuid[] ≤ 5 | `music_style` tags from 73 / 127; replaces the organizer tags of that type (route 72 semantics) |
| `organizer.organizerType` | enum \| null | organizer partners only; same field and enum as § I (66/67). Onboarding values: Collective → `collective`, Promoter → `promoter`, Artist / DJ → `artist`, Student union → `student_union`, Other → `other` |
| `organizer.eventsPerMonth` | int 0..999 \| null | organizer partners; sales info only |
| `organizer.preferredVenueIds` | uuid[] ≤ 20 | "Venues you already work with"; stored on the organizer, **no** request is sent to those venues |
| `venue` | object \| null | **required** for `partnerType = venue` (`422 venue_required`); **must be null/absent** for `organizer` (`422 venue_not_allowed`) |
| `venue.name` | string | defaults to `organizer.name` when absent |
| `venue.addressLine1`, `postalCode`, `region` | string \| null | **live bug: today dropped** by route 65 → must be saved (the PATCH 84 workaround goes away) |
| `venue.googlePlaceId`, `priceLevel`, `openingHours`, `amenities`, `minAge`, `idRequired`, `dressCode`, `houseRules`, `musicStyleTagIds` | per § I venue shape | written on creation. `musicStyleTagIds` defaults to the organizer's. |
| `venue.freeAccess`, `venue.freeForLadies` | — | no longer sent ("No pricing by gender"); stored `false` |
| `galleryImageUrls` | string[] ≤ 12 | **max 12 enforced** (`400 validation_failed`) |
| `consents` | object | **required**, `accepted: true`. Versions must equal the current ones (route 229 / 238), else `409 agreement_version_outdated` with `details.current`. |

**Server actions (one transaction)**
1. Update the user's profile (`displayName`, `initials`, `occupation`, `phone`, `avatarUrl`) and `settings.language`.
2. Create the partner (organizer record) with `partnerType`, `verificationStatus: needed`, `isVerified: false`, a slug (§ C.2). Duplicate name (case-insensitive) → `409 conflict` "A partner with this name already exists". The page is **not public** until verified (§ E.8).
3. Create the `owner` membership: `permissions: ["entry","music","social"]`, `eventAccess: "all"`.
4. Venue partners: create the venue (`organizerId` = new partner), same visibility rule.
5. Tags, gallery (`sortOrder` = index), `preferredVenueIds`.
6. Claim the uploaded files referenced in the body (§ D.8). A URL that was not uploaded by this user → `422 unknown_upload`.
7. Record the consents: `{ userId, organizerId, partnerAgreementVersion, privacyVersion, acceptedAt, ip, userAgent }` (append-only). This is the sign-up consent; the **signature** of the agreement on behalf of the legal entity is done in § E.5.
8. Set the new partner as the user's last active partner; delete the draft.

**Response 201**

```json
{ "organizerId": "uuid", "venueId": "uuid | null", "partnerType": "venue", "verificationStatus": "needed", "slug": "maison-lune-paris" }
```

**Notifies:** `partner.created` (welcome email to the owner with next steps; internal alert to the verification team).
**Errors:** `400 validation_failed`, `409 conflict` (name), `409 agreement_version_outdated`, `422 venue_required`, `422 venue_not_allowed`, `422 unknown_upload`, `429 rate_limited` (more than [MAX PARTNERS PER USER, e.g. 5] partners owned).

### D.7 Onboarding draft ("Save & exit")

#### Route 230 — PUT `/v1/admin/me/onboarding/draft`

**Access:** any signed-in user. Not gated. Exempt from `X-Organizer-Id`.

**Request**

```json
{ "draftId": "uuid | null", "partnerType": "venue", "step": 3, "data": { "…": "the wizard form state, opaque to the server" } }
```

**Response 200**

```json
{ "draftId": "uuid", "partnerType": "venue", "step": 3, "updatedAt": "2026-12-07T10:00:00.000Z", "expiresAt": "2027-01-06T10:00:00.000Z" }
```

**Rules:** one draft per user (a PUT replaces it). `data` is stored as-is (JSON, max 64 KB → `413 validation_failed`), not validated; image URLs inside it are uploads from § D.8. `step` 1..5. Expires 30 days after the last update (cleanup job). Returned by route 64 (`draft`) and summarised in route 60 (`onboarding`). Deleted by a successful 65.
**Errors:** `400 validation_failed`, `413 validation_failed`.

### D.8 EXT route 115 — uploads before a partner exists

| Change | Detail |
| --- | --- |
| New `kind: avatar` | square profile picture, image ≤ 5 MB. The URL goes to `personal.avatarUrl` (65) or `avatarUrl` (63). Same stored field as the app avatar (route 169). |
| No partner needed | kinds `avatar` and `organizerImage` are accepted from a user with **no membership** (onboarding steps 2–3) and without `X-Organizer-Id`. The file is owned by the user and "unclaimed". |
| Claim | route 65 (or 63, 67, 69 later) claims the file when its URL is saved. Unclaimed files are deleted after 30 days. Max 40 unclaimed files per user (`429 rate_limited`). |
| Other kinds | `eventHero`, `eventGallery`, `organizerVideo` still need an active partner (owner/admin). |

Verification documents never use route 115 (public URLs); they use § E.3.

### D.9 "New partner, not verified" mode

The workspace shows the pending screens (`newHome`, `newEvents`, `newCreateBlocked`, `newLocked`, `newTeam`, `newVenue`) while `activePartner.verificationStatus ≠ verified`. The mapping screen → pending screen is client-side; the API enforces the same locks (§ E.8). Status `needed` = "Documents needed", `review` = "In review", `rejected` = "Action needed".

| Pending screen | Data | Route |
| --- | --- | --- |
| newHome | hero, status pill, track, 4 setup tasks, venue page preview | 60 + **231** |
| newEvents | empty lists (Upcoming 0, Drafts 0, Past 0) | 75 returns `[]` (event creation is refused) |
| newCreateBlocked | status + track | 60 |
| newLocked | none | 60 |
| newTeam | owner row + invitations; invite form (Admin / Door / Music / Social) | 109, 242, 243 (§ F.3) |
| newVenue | read-only preview "Not live yet" | 231 `preview` or 66 + 83 |

#### Route 231 — GET `/v1/admin/setup`

Setup checklist of the active partner (newHome). Also valid for verified partners (all tasks done).

**Access:** owner, admin. Not gated.

**Response 200**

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

| Field | Rule |
| --- | --- |
| `tasks[].status` | `todo | in_progress | in_review | done`. verification: `todo` (needed/rejected), `in_review` (review), `done` (verified). payout: `done` when `payoutStatus = active`, `in_progress` when `pending`. team: `done` when ≥ 1 other member, `in_progress` when only invitations, else `todo`. page: `done` when name, logo or cover and about are set. |
| `page.missing[]` | subset of `logo`, `cover`, `about`, `address`, `openingHours` |
| `preview` | venue partners: first venue; organizer partners: organizer fields, `venueType`/`priceLevel`/`area` null |

**Errors:** `401`, `403 not_a_member`, `403 forbidden_permission` (member).

### D.10 Memberships and partner switcher

The account switcher (sidebar, account menu) and Settings › Partner profiles list every partner the user belongs to. Switching = the web sends another `X-Organizer-Id`; route 60 echoes the active partner and remembers it.

#### Route 232 — GET `/v1/admin/memberships`

**Access:** any signed-in user. Not gated. Exempt from `X-Organizer-Id`.

**Response 200**

```json
{ "items": [ { "…": "Membership shape (§ D.1)" } ], "lastActivePartnerId": "uuid | null" }
```

Sorted by `lastActiveAt` desc. Includes partners in any verification status. Archived partners are not listed.

**Errors:** `401`.

#### Route 233 — DELETE `/v1/admin/memberships/:organizerId`

"Leave" a partner (Settings › Partner profiles). Confirm text: "You lose access to its events, bookings and finances."

**Access:** the member themselves (admin or member). Not gated. Exempt from `X-Organizer-Id`.

**Response 204.**

**Rules:** the owner cannot leave → `409 owner_cannot_leave` (transfer ownership first, route 250). Removes the membership, its event access and its notification preferences; open invitations sent by the leaver stay valid. Writes activity `member.left` (§ F.5).
**Notifies:** `team.member_left` (owner and admins).
**Errors:** `401`, `404 not_found` (not a member), `409 owner_cannot_leave`.

"+ Add a venue / organizer profile" starts the onboarding again (routes 64 → 65). "+ Add a venue" **inside** a venue partner (a second venue) is route 82 (§ I), not a new partner.

## E. Verification and partner agreement

"We verify every venue and organizer before it can create events on GooSwing. Only Owners and Admins see this page." The Verification screen collects KYB documents (private), legal information + DAC7 data, and a click-to-sign Partner agreement, then the partner submits for review. GooSwing staff decide in the Odoo back office. Until verified, the partner is in the "new partner" mode (§ D.9) and gated routes answer `403 partner_not_verified` (§ A.4, § E.8).

New routes in this section: 234–241. Today only a read-only `isVerified` flag exists (route 66).

### E.1 Status machine

| Status | Label in the design | Meaning |
| --- | --- | --- |
| `needed` | Documents needed | initial status after route 65 |
| `review` | In review | submitted (route 241), waiting for GooSwing |
| `verified` | Verified ✓ | approved; page live, events allowed |
| `rejected` | Action needed | at least one item refused; partner fixes and resubmits |

| Transition | By | Trigger | Side effects |
| --- | --- | --- | --- |
| `needed → review` | owner / admin | route 241 when complete | `submittedAt`; inputs locked |
| `rejected → review` | owner / admin | route 241 after fixes | same |
| `review → verified` | GooSwing staff | back-office approve | `verifiedAt`, `isVerified = true`, page and venues become public, capabilities unlocked |
| `review → rejected` | GooSwing staff | back-office reject (per document reason and/or global message) | inputs unlocked for the rejected items |
| `verified → verified` + `recheck` | system / staff | § E.7 re-verification triggers | partner keeps working; recheck sub-state |
| `verified → rejected` | GooSwing staff only | failed or overdue recheck, fraud | page hidden, gated routes refused again |

`isVerified` (existing field on organizer shapes) = `verificationStatus == "verified"`.

**Migration:** existing partners with at least one published event are set to `verified` with `legacyVerified: true` (grandfathered, staff may ask documents later through a recheck). Others start at `needed`. Decision B5 (§ B).

### Shape — Verification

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

| Field | Notes |
| --- | --- |
| `message` | global message from GooSwing staff on the last decision, or `null` |
| `recheck` | `null` or `{ reason: "legal_info_changed | name_changed | venue_address_changed | staff_request", status: "needed | review", dueAt }` (§ E.7) |
| `missing[]` | what blocks submit: document types, `legal_info`, `agreement`. Empty when `canSubmit` |
| `locked` | `true` while `review`, or `verified` without an open recheck: uploads and legal-info edits answer `409 verification_locked` |

### Shape — VerificationDocument

One row per expected document (missing ones included, so the page renders every row).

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

| Partner type | `type` | `requirement` | Per venue | Notes |
| --- | --- | --- | --- | --- |
| venue | `registration` | required | no | Kbis < 3 months or RNE extract |
| venue | `legal_rep_id` | required | no | ID of the legal representative |
| venue | `venue_address` | required | **yes** (`venueId`) | lease, licence or bill |
| venue | `alcohol_licence` | if_applicable | **yes** | required to submit only when the venue serves alcohol (partner ticks "we serve alcohol" = uploading it; staff may request it) |
| organizer | `registration` | required (optional when `legalInfo.legalStatus = individual`) | no | company, association or SIRET |
| organizer | `legal_rep_id` | required | no | |
| organizer | `past_events` | optional | no | file **or** up to 10 `links[]` (URLs to posters, pages) |

`state` ∈ `missing | uploaded | approved | rejected`. A venue added later (route 82) adds its own `venue_address` / `alcohol_licence` rows and opens a recheck (§ E.7).

### Shape — LegalInfo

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

### Shape — AgreementSignature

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

IP address and user agent are stored with the signature (audit trail) but not returned.

### E.2 Route 234 — GET `/v1/admin/verification`

Verification page, Settings › My profile card, Settings › Legal documents, agreement banner.

**Access:** owner, admin. Not gated.

**Response 200:** `Verification` shape.

**Errors:** `401`, `403 not_a_member`, `403 forbidden_permission` (`details.required: "admin"`).

### E.3 Route 235 — POST `/v1/admin/verification/documents`

Upload or replace one document. **Private storage**, never the public CDN of route 115.

**Access:** owner, admin. Not gated.

**Request (multipart/form-data)**

| Part | Required | Notes |
| --- | --- | --- |
| `type` | yes | see the VerificationDocument table for the partner type |
| `venueId` | for `venue_address`, `alcohol_licence` | must be a venue of the active partner |
| `file` | yes, unless `links` | PDF, JPG or PNG, **max 10 MB** |
| `links` | only for `past_events` | JSON array of 1..10 https URLs (sent as a JSON part) |

**Response 201:** the updated `VerificationDocument` (`state: "uploaded"`).

**Rules**
- Type checked by magic bytes (not the extension or the client MIME type); virus scan before the file is accepted (`422 file_rejected` on failure).
- Stored encrypted in a private bucket under a random name. Only GooSwing verification staff can open files, through time-limited signed URLs in the back office. The partner sees the file name only ("only GooSwing's verification team sees them").
- A new upload of the same `type` (+ `venueId`) **replaces** the previous file (kept 30 days for the audit trail, then deleted) and resets `state` to `uploaded`, clearing `rejectionReason`.
- Allowed when `status` ∈ `needed | rejected`, or when a recheck is open. Otherwise `409 verification_locked`.
- Retention: documents are kept while the partner is active and [RETENTION PERIOD AFTER CLOSURE] after closure, then deleted.

**Errors:** `400 validation_failed` (type not allowed for this partner type, links on a non-`past_events` type), `404 not_found` (venue), `409 verification_locked`, `413 validation_failed` (size), `415 validation_failed` (file type), `422 file_rejected`.

### E.4 Route 236 — DELETE `/v1/admin/verification/documents/:id`

Remove an uploaded document before submitting. **Access:** owner, admin. Not gated.

**Response 204.** Same lock rule as 235 (`409 verification_locked`). The row goes back to `state: missing`.
**Errors:** `401`, `403`, `404`, `409 verification_locked`.

### E.5 Legal information, agreement and signature

#### Route 237 — PUT `/v1/admin/verification/legal-info`

**Access:** owner, admin. Not gated.

**Request**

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

| Field | Rule |
| --- | --- |
| `legalStatus` | required, `professional | individual` |
| `legalName` | required, 2..200 (company name, or full name for an individual) |
| `registrationNumber` | required for `professional`. FR: SIRET, 14 digits + Luhn check. MA: ICE, 15 digits. Other countries: 5..30 chars |
| `legalAddress` | required, `line1`, `postalCode`, `city`, `countryCode` (ISO 3166-1) |
| `vatNumber` | optional; EU format check (`FR` + 11 chars for France) |
| `tin` | DAC7 tax identification number. Optional in test mode (§ A.9); once payments are live, required for `individual` (FR: 13 digits). For `professional` in FR, defaults to the SIREN (first 9 digits of the SIRET) when empty. MA and others: [TIN FORMAT TO CONFIRM WITH ACCOUNTANT] |
| `dateOfBirth` | optional in test mode (§ A.9); once payments are live, required for `individual`. ISO date, age ≥ 18; must be `null` for `professional` |
| `certified` | required, must be `true` ("I certify the information and documents are accurate and that I can represent…") |

**Response 200:** `LegalInfo` shape (server stamps `certifiedAt`, `certifiedBy`).

**Rules:** allowed when not locked (same rule as 235). On a `verified` partner, a change of `legalName`, `registrationNumber` or `legalAddress` is allowed and opens a recheck (§ E.7). DAC7: the data feeds the yearly DAC7 report of partner income (background job, Odoo side, see § O / jobs). Stored encrypted at rest (TIN, date of birth).
**Errors:** `400 validation_failed` (`details.fields`), `409 verification_locked`.

#### Route 238 — GET `/v1/public/legal/partner-agreement`

Current Partner agreement version and PDF. The full text is static on the website (legal texts, FR prevails); this route gives the **version that is signed** and the PDF that is hashed.

**Access:** `X-Api-Key` or any JWT. Not gated.

**Query:** `lang` ∈ `fr | en` (default `fr`).

**Response 200**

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

`changesSummary` (string | null) is shown in the update banner flow when a new version replaces a signed one.

**Errors:** `400 validation_failed`.

#### Route 239 — POST `/v1/admin/verification/agreement/sign`

Click-to-sign, in-house, with audit trail.

**Access:** owner, admin. Not gated.

**Request**

```json
{ "version": "1.0", "lang": "fr", "signerName": "Mehdi L.", "signerTitle": "Owner", "accepted": true }
```

**Response 201:** `AgreementSignature` shape.

**Rules**
- `version` must be the current version (`409 agreement_version_outdated`, `details.current`). `accepted` must be `true`.
- `legalInfo.legalName` must exist (`422 legal_info_required`); it is the `onBehalfOf` party.
- `signerName` 2..100, `signerTitle` 1..100. The signer is the JWT user (verified identity from Clerk); server stamps `signedAt`, IP, user agent.
- The server generates the signed PDF: the agreement PDF of that version + language, plus a signature page (parties, signer, title, date/time UTC and Europe/Paris, IP, user id, document SHA-256). Stored privately; a copy is emailed to the signer.
- Signing again the same version is idempotent (returns the existing signature, 200). Signing a newer version (update banner) adds a new signature; old ones are kept.
- Allowed in any verification status (an agreement update can be signed while verified).

**Notifies:** `agreement.signed` (email with the signed PDF to the signer; copy to the owner when the signer is an admin).
**Errors:** `400 validation_failed`, `409 agreement_version_outdated`, `422 legal_info_required`.

#### Route 240 — GET `/v1/admin/verification/agreement/signed-pdf`

**Access:** owner, admin. Not gated.

**Query:** `version` (default: the latest signed).

**Response 200**

```json
{ "url": "https://…signed…", "expiresAt": "2026-12-07T10:15:00.000Z", "fileName": "gooswing-partner-agreement-1.0-studio-neuf.pdf" }
```

Signed URL valid 15 minutes.
**Errors:** `404 not_found` (nothing signed for that version).

### E.6 Route 241 — POST `/v1/admin/verification/submit`

**Access:** owner, admin. Not gated. No body.

**Response 200:** `Verification` shape with `status: "review"`.

**Rules**
- Requires: every `required` document `uploaded` or `approved` (none `rejected`, none `missing`); `alcohol_licence` when present not `rejected`; `legalInfo` certified; current agreement version signed. Else `422 verification_incomplete` with `details.missing` (same values as `missing[]`).
- Allowed from `needed` or `rejected`, or to submit an open recheck (`recheck.status → review`). From `review` or plain `verified` → `409 verification_locked`.
- Sets `submittedAt`, locks inputs, puts the file in the back-office queue (target [REVIEW TIME, "usually within 2 business days"]).

**Notifies:** `verification.submitted` (email to the owner "we received your documents"; staff queue alert).
**Errors:** `409 verification_locked`, `422 verification_incomplete`.

**Agreement updates (banner):** when GooSwing publishes a new agreement version, staff set an `acceptBy` date. Partners who signed an older version get `agreement.mustAccept: true` (routes 60, 234) and the event `agreement.new_version`. They re-sign with route 239. After `acceptBy`, if not signed: their events stop selling (`isOnSale: false`, checkout 145/148 refuse with `403 agreement_not_accepted`) and publishing (79) answers `403 agreement_not_accepted`, until signed.

### E.7 Back-office decision and re-verification

**Back office (Odoo backend UI, no REST route):** GooSwing staff see the queue (oldest first), open each document through a signed URL, and for each document set `approved` or `rejected` + reason (shown to the partner as `rejectionReason`); then decide:
- **Approve** → `verified`, `verifiedAt`, `reviewedAt`; page, venues and events become public; capabilities unlocked (`payoutStatus` still governs paid tickets). **Notifies:** `verification.approved` (email + push "you can create events now").
- **Reject** → `rejected`, `reviewedAt`, optional global `message`. **Notifies:** `verification.rejected` (email + push with the reasons).
Every staff action is logged (staff user, time, before/after). Partners never see staff names.

**Re-verification (`recheck`)** — the partner stays verified and keeps working; only the changed items are reviewed:

| Trigger | `recheck.reason` | What the partner must do |
| --- | --- | --- |
| route 237 changes `legalName`, `registrationNumber` or `legalAddress` | `legal_info_changed` | upload a new `registration` |
| route 67 renames the partner (organizer name) | `name_changed` | nothing unless staff ask (staff review the name) |
| route 84 changes a venue address, or route 82 adds a venue | `venue_address_changed` | upload `venue_address` for that venue |
| staff request (expired Kbis, complaint) | `staff_request` | what `message` says |

`recheck.dueAt` = trigger + [RECHECK DELAY, e.g. 30 days]. Submit with route 241. If overdue, staff may move the partner to `rejected` (locks again). **Notifies:** `verification.recheck_requested`.

### E.8 Gating (`403 partner_not_verified`)

The API is the source of truth; the web locks (§ D.9) only mirror it. `details` of the error: `{ "verificationStatus": "needed" }`.

| Area | Routes | While not verified |
| --- | --- | --- |
| Context, profile, memberships, settings, onboarding, uploads | 60–65, 115, 230, 232, 233, 253–254, `/v1/me/*` | allowed |
| Verification | 234–241 | allowed |
| Setup, team, invitations | 231, 109, 112, 113, 242–245, 250 | allowed (invited people get access to each tool once verified) |
| Payout setup / payment methods | § P | allowed (setup only; no payouts without sales) |
| Help, support | 255 | allowed |
| Organizer page and venue edits | 66–74, 81–85 (reads and writes) | reads allowed; writes allowed (see Decisions: the design locks `newVenue` editing) |
| Event create / publish | 78 (create), 79 (status → `published` or `scheduled`) | **refused** |
| Events, bookings, attendees, check-in, door, guests, reviews, music, analytics, finance reports, commission, exports | 75–77, 80, 86–108, 114, 176–185, 215–216 and the equivalent new routes of other sections | lists return empty; writes **refused** |
| Public visibility | 1–6, 28–33, 116–132, 136, 220–223 | partner, its venues and events are **not returned** (lists skip them, details `404`) |
| Paid ticket sales | 145, 148, L.1 on the partner's events | refused while not verified (`403 partner_not_verified`). Once payments are live, also refused while `payoutStatus ≠ active` (`422 payouts_not_set_up`, § P) |

---

## F. Team and permissions

"Give each person exactly what they need in the GooSwing app. Changes apply right away." Team screen (members table, permission cards with counts, pending invitations, artists with access, activity log), invite modal, and the pending-partner `newTeam` screen.

New routes in this section: 242–252. Routes 110 (user search) and 111 (add an existing user by id) are **retired** for the new site (privacy, phase 3 § T6); keep them for the current admin site until it is removed.

### F.1 Role model

| Role | Who | Web workspace | App tools |
| --- | --- | --- | --- |
| `owner` | creator of the partner, exactly one | everything, incl. owner-only actions | all (permissions always `["entry","music","social"]`) |
| `admin` | trusted staff | everything except owner-only actions | the tools in its `permissions[]` (what the app shows); the API does not restrict admins by permission |
| `member` | door staff, DJ, community manager | **none** (`capabilities.webWorkspace = false`; web routes answer `403 forbidden_permission` `details.required: "admin"`) | the tools in `permissions[]`, limited to `eventAccess` |

| Permission | App tools | API routes it opens for a `member` |
| --- | --- | --- |
| `entry` | scan tickets, guest list, door stats, collect at the door | 182–185 (door), attendee/guest-list reads used by door mode, for events in `eventAccess` |
| `music` | song requests, vote lists, live vote | 108, 176–181, and `musicSettings` PATCH on 79 (phase 4 L.6), for events in `eventAccess` |
| `social` | post as the page, inbox, comments, reviews, community group | review replies 104–107 (Community, Inbox, posts: excluded) |

`eventAccess`: `"all"` or a list of event ids. Only meaningful for `member` (owner and admin are always `"all"`; a PATCH that makes someone admin resets it). Lists returned to a member (events, attendees) are filtered to these events; a call on another event → `403 forbidden_permission` `details.required: "eventAccess"`. Events created later are included only with `"all"`.

**Owner-only actions:** transfer ownership (250), deactivate the organizer page or a venue (§ I), delete the partner. The owner cannot be removed, demoted or leave.

**Who manages the team:** owner and admins (today owner only in the doc, `admin` live). An admin can invite, edit, make admin and remove members and other admins, never the owner, never themselves (use 233 to leave).

**Route access matrix (for the Access lines of all sections):**

| Route group | owner | admin | member |
| --- | --- | --- | --- |
| 60–63, 232–233, 247–249, 253–255, `/v1/me/*` | ✓ | ✓ | ✓ (253–254: owner, admin only) |
| 64, 65, 230 (create a new partner) | any signed-in user | | |
| 66–89, 114, 115, 172–175, 231 (page, venues, events, overview, uploads, setup) | ✓ | ✓ | — |
| 90–94 and the web bookings / guests / check-in screens | ✓ | ✓ | — |
| 182–185 door | ✓ | ✓ | `entry`, events in `eventAccess` |
| 108, 176–181 music | ✓ | ✓ | `music`, events in `eventAccess` |
| 102–107 reviews | ✓ | ✓ | 104–107 with `social` |
| 95–101 and all finance / payout / commission routes | ✓ | ✓ | — |
| 234–241 verification, agreement | ✓ | ✓ | — |
| 109, 112, 113, 242–245, 251, 252 team, invitations, artists, activity | ✓ | ✓ | — |
| 250 transfer ownership | ✓ | — | — |

### Shape — TeamMember (EXT route 109 item)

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

`lastActiveAt` = last authenticated call scoped to this partner (web or app), updated at most every 5 minutes. `status` is `active` (reserved for a future `suspended`).

### F.2 Members

#### EXT route 109 — GET `/v1/admin/team`

**Access:** owner, admin (today `admin` live / owner in the doc). Not gated.

**Response 200**

```json
{
  "items": [ "TeamMember" ],
  "counts": { "entry": 4, "music": 2, "social": 2, "admin": 2 },
  "pendingInvitationCount": 2
}
```

Sorted: owner first, then admins, then members by `joinedAt`. `counts.admin` = owner + admins (the "Admin" card; today hard-coded "2" in the design).

#### EXT route 112 — PATCH `/v1/admin/team/:memberId`

Inline Entry / Music / Social toggles, "Edit permissions", "Make admin", event access.

**Access:** owner, admin. Not gated.

**Request** (any subset)

```json
{ "role": "member", "permissions": ["entry", "music"], "eventAccess": ["uuid"] }
```

| Field | Rule |
| --- | --- |
| `role` | `admin | member` (`owner` only through route 250) |
| `permissions` | subset of `entry | music | social`, no duplicates; may be empty |
| `eventAccess` | `"all"` or 1..200 event ids of the active partner; forced to `"all"` when `role = admin` |

**Response 200:** `TeamMember`.

**Rules:** target = owner → `409 owner_protected`. Target = caller → `409 cannot_edit_self`. Changes apply at once (next API call of that member). Writes activity `member.permissionsChanged` / `member.roleChanged`. The legacy body `{ role: "dj" | "entrance_manager" | "finance_manager" }` is still accepted from the current admin site and mapped per § F.6.
**Notifies:** `team.member_updated` (to the member: "You now have the Music permission at Studio Neuf").
**Errors:** `400 validation_failed`, `404 not_found`, `409 owner_protected`, `409 cannot_edit_self`, `422 unknown_event` (`details.eventIds`).

#### EXT route 113 — DELETE `/v1/admin/team/:memberId`

**Access:** owner, admin. Not gated.

**Response 204.** "They lose access right away": the membership is deleted, the member's sessions keep working but every scoped call answers `403 not_a_member`. Owner → `409 owner_protected`; self → `409 cannot_edit_self` (use 233). Activity `member.removed`.
**Notifies:** `team.member_removed` (to the removed person).
**Errors:** `404`, `409 owner_protected`, `409 cannot_edit_self`.

### F.3 Invitations

Invite by **email or phone**. One invitation model for the main Team page (multi-permission + Admin toggle + event scope) and the pending `newTeam` form (single choice: Admin → `role: admin`; Door → `member` + `["entry"]`; Music → `member` + `["music"]`; Social → `member` + `["social"]`). Replaces the Clerk-invitation workaround (`publicMetadata.teamInvite`, `/invite-pending`).

### Shape — Invitation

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

**Access:** owner, admin. **Not gated** (allowed before verification).

**Request**

```json
{ "email": "lea@example.com", "phone": null, "role": "member", "permissions": ["entry"], "eventAccess": "all", "locale": "fr" }
```

| Field | Rule |
| --- | --- |
| `email` / `phone` | exactly one; email valid, phone E.164 |
| `role` | `admin | member` |
| `permissions` | subset of `entry | music | social`; at least one for `member` |
| `eventAccess` | `"all"` or event ids of the partner (`member` only) |
| `locale` | language of the message, default the inviter's language |

**Response 201:** `Invitation`.

**Rules**
- Already a member (email or phone matches a member's verified Clerk email / phone) → `409 already_member`. A pending invitation to the same address → `409 invitation_exists` (`details.invitationId`; the UI offers Resend).
- Token: 32 random bytes, stored hashed. Expires after 14 days.
- Delivery: email (Odoo mail, FR/EN template: partner name, inviter, permissions, link `[WEB BASE URL]/invite/{token}`) or SMS (same link). If the address belongs to an existing GooSwing user, they also get a push + in-app invitation (the app lists it with 247 and accepts with 248).
- The answer never says whether the address has a GooSwing account.
- Max 50 pending invitations per partner (`429 rate_limited`).
- Activity `invitation.sent`.

**Notifies:** `team.invitation_sent` (to the invitee).
**Errors:** `400 validation_failed`, `409 already_member`, `409 invitation_exists`, `422 unknown_event`, `429 rate_limited`.

#### Route 243 — GET `/v1/admin/team/invitations`

**Access:** owner, admin. Not gated.
**Query:** `status` (default `pending`; `all` for every status).
**Response 200:** `{ "items": [ "Invitation" ] }`, newest first.

#### Route 244 — POST `/v1/admin/team/invitations/:id/resend`

**Access:** owner, admin. Not gated. No body.
**Response 200:** `Invitation` (`sendCount + 1`, `lastSentAt`, `expiresAt` reset to now + 14 days, same token).
**Rules:** only `pending` or `expired` (expired goes back to `pending`). Max 3 sends per 24 h and 6 in total → `429 rate_limited`.
**Notifies:** `team.invitation_sent`.
**Errors:** `404`, `409 invitation_not_pending` (accepted / declined / revoked), `429 rate_limited`.

#### Route 245 — DELETE `/v1/admin/team/invitations/:id`

Cancel a pending invitation. **Access:** owner, admin. Not gated.
**Response 204.** Status → `revoked`; the token stops working (`410 invitation_revoked` on 246/248). Activity `invitation.revoked`. No message to the invitee.
**Errors:** `404`, `409 invitation_not_pending`.

#### Route 246 — GET `/v1/team-invitations/:token`

Invitation landing page `/invite/[token]` (shown before sign-up / sign-in).

**Access:** `X-Api-Key` (anonymous) or any JWT. Not gated.

**Response 200**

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

**Errors:** `404 not_found` (unknown token), `410 invitation_expired`, `410 invitation_revoked`, `409 invitation_not_pending` (already accepted or declined).

#### Route 247 — GET `/v1/me/team-invitations`

Pending invitations addressed to the signed-in user (matched on their verified Clerk email(s) and phone). Used by the app ("appears in their app") and by the web before onboarding (route 60 `pendingInvitationCount`).

**Access:** any signed-in user. Not gated.
**Response 200:** `{ "items": [ { "id": "uuid", "token": "…", "partner": { … }, "invitedBy": { … }, "role": "member", "permissions": ["entry"], "expiresAt": "…" } ] }`

#### Route 248 — POST `/v1/me/team-invitations/:token/accept`

**Access:** any signed-in user. Not gated. No body.

**Response 201:** the new `Membership` (§ D.1).

**Rules**
- Invitation must be `pending` and not expired (`410 invitation_expired` / `410 invitation_revoked`).
- **Recipient match:** one of the caller's verified Clerk emails equals the invitation email (case-insensitive), or the caller's verified phone equals the invitation phone. Else `403 invitation_recipient_mismatch` (see Decisions).
- Creates the membership with the invitation's `role`, `permissions`, `eventAccess`. Already a member → `200` with the existing membership (idempotent), invitation marked `accepted`.
- Ensures the user's profile exists (same as route 61). The new partner becomes the user's last active partner.
- Activity `invitation.accepted`.

**Notifies:** `team.invitation_accepted` (inviter + owner + admins, per their prefs "Team activity").
**Errors:** `403 invitation_recipient_mismatch`, `404`, `409 invitation_not_pending`, `410 invitation_expired`, `410 invitation_revoked`.

#### Route 249 — POST `/v1/me/team-invitations/:token/decline`

**Access:** any signed-in user (same recipient match as 248). Not gated. **Response 204.** Status → `declined`. Activity `invitation.declined`.
**Errors:** same as 248.

### F.4 Transfer ownership

#### Route 250 — POST `/v1/admin/team/transfer-ownership`

Linked from Settings (needed before the owner can delete their account).

**Access:** owner only. Not gated.

**Request**

```json
{ "memberId": "uuid", "confirmName": "Studio Neuf" }
```

**Response 200**

```json
{ "newOwner": "TeamMember", "previousOwner": "TeamMember" }
```

**Rules**
- Target must be an existing member of the partner (any role). `confirmName` must equal the partner name (case-insensitive).
- Recent sign-in factor required: the Clerk session's factor verification age (`fva`) ≤ 10 minutes, else `403 step_up_required` (the web asks Clerk to re-verify, then retries).
- Target → `role: owner`, all permissions, `eventAccess: "all"`. Previous owner → `role: admin` (keeps permissions).
- Signed agreement and verification stay valid (they bind the legal entity, not the person).
- Activity `ownership.transferred`.

**Notifies:** `team.ownership_transferred` (both people + admins).
**Errors:** `400 validation_failed` (`confirmName`), `403 step_up_required`, `404 not_found`, `409 conflict` (target is already the owner).

### F.5 Artists with access, activity log

#### Route 251 — GET `/v1/admin/team/artists`

"Artists with access": line-up artists who manage music for some events ("set from each event's line-up"). Read-only here; access is set on the event line-up (Line-up is excluded from this doc).

**Access:** owner, admin. Not gated.

**Response 200**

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

**Rules:** an artist appears when it is on the line-up (175) of an upcoming event of the partner with music management on. The linked user (artist claimed by a GooSwing user) gets the `music` permission on those events only, without a membership (not listed in 109, not counted in `counts`). Until the artist ↔ user claim exists (phase 4 open question, follow-up A8), `userId` is `null` and `musicAccess` is `false`.

#### Route 252 — GET `/v1/admin/activity`

Activity log of the partner (Team page; "Export" uses § A.5).

**Access:** owner, admin. Not gated.

**Query:** `from`, `to` (ISO), `category` (`door | team | reviews | music | events | finance | verification | settings`), `actorUserId`, `eventId`, `limit` (default 20, max 100), `cursor`.

**Response 200**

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

The web builds the sentence ("Karim B. checked in 146 guests · Deep House Session") from `action`, `count`, `target`, `subject`.

**Writes (server side, append-only):**

| `action` | category | Written by | Aggregation |
| --- | --- | --- | --- |
| `door.checkins` | door | 182 check-in | **one row per staff member per event per night**, `count` incremented |
| `door.payment` | door | 184 door payment | per staff per event per night |
| `invitation.sent`, `invitation.revoked`, `invitation.accepted`, `invitation.declined` | team | 242, 245, 248, 249 | none |
| `member.permissionsChanged`, `member.roleChanged`, `member.removed`, `member.left`, `ownership.transferred` | team | 112, 113, 233, 250 | none |
| `review.replied` | reviews | 104, 107 | per actor per day, `count` |
| `voteList.published`, `voteList.closed` | music | 176–179 | none |
| `event.created`, `event.published`, `event.cancelled`, `event.salesPaused` | events | 78, 79 and the event action routes | none |
| `payout.requested`, `payoutAccount.changed`, `refund.issued` | finance | payout / refund routes | none |
| `verification.submitted`, `agreement.signed` | verification | 241, 239 | none |
| `page.updated` | settings | 67, 84 | per actor per day |

Retention [ACTIVITY RETENTION, e.g. 24 months]. A deleted user's rows keep `displayName: "Deleted user"`, `userId: null`.

**Export:** kind `activity` (§ A.5). Filters = the query above. Columns: date/time (partner timezone), category, actor, action (human-readable EN/FR), count, target, subject.

**Errors:** `400 validation_failed`.

### F.6 Migration of the existing roles

| Today (`organizer_members.role` / owner) | New role | New permissions | Notes |
| --- | --- | --- | --- |
| `organizers.owner_user_id` | `owner` | entry, music, social | one membership row is created for the owner if missing |
| `admin` (member row) | `admin` | entry, music, social | |
| `dj` | `member` | music | `eventAccess: "all"` |
| `entrance_manager` | `member` | entry | `eventAccess: "all"` |
| `finance_manager` | `admin` (recommended, see Decisions) | none | finance is Owner/Admin in the design; owners are told in the migration email |
| no row, no ownership (old fallback `dj`) | no membership | — | route 60 returns `membership: null`; the fallback role disappears |

- **Legacy fields while the current admin site runs:** route 60 `role` and route 109 item `role` keep the old values, computed back: owner/admin → `admin`; member with `entry` only → `entrance_manager`; member with `music` (with or without others) → `dj`; member with `social` only → `dj`. The new fields are `membership.role`, `permissions`, `eventAccess`. Remove the legacy fields when the old site is gone.
- **Pending Clerk invitations** (`publicMetadata.teamInvite`) are imported once as `Invitation` rows (email from the Clerk invitation, role mapped with this table); our side then revokes the Clerk invitations.
- Phase 3 § S matrix is replaced by the § F.1 matrix.

---

## G. Events

Screens: `events` (list + calendar), `event` (overview of one event), `edit` / `editEvent` (create / edit form), and the event actions reached from them (View as guest, Duplicate, Share, Pause sales, Cancel, recurring events). Venue and organizer partners both use them. Pending (not verified) accounts see `newEvents` / `newCreateBlocked` instead (§ A.4).

Excluded here (listed only): form section 5 Line-up and the event-view line-up card (routes 141, 172–175 stay as they are); Community ("Post to your group", the group behind "Members only"); Inbox ("Message venue").

**Access, all of § G unless a route says otherwise:** owner, admin. A member reads only the events in their `eventAccess`, with every money field `null`. A member with `music` may send `musicSettings` (and only that) on route 79. This replaces the phase 4 § L.6 rule "dj may PATCH musicSettings".

### G.1 Event status model

Two fields. `status` is stored and drives the lifecycle. `displayStatus` is computed by the server for the status pill, so the web, the app and the dashboard all show the same word.

**`status`** (stored) ∈ `draft | scheduled | published | live | completed | cancelled`. `scheduled` is new.

| From | To | How |
|---|---|---|
| `draft` | `scheduled` | 78/79 with `publishAt` (§ G.8) |
| `draft`, `scheduled` | `published` | 78/79 with `publish: true`, or the publish job when `publishAt` is reached (§ G.20) |
| `scheduled` | `draft` | 79 with `publish: false, publishAt: null` |
| `published` | `draft` | 79 with `publish: false`, only if the event has no live booking (any reservation other than `cancelled`/`expired`). Otherwise `409 has_bookings` |
| `published` | `live` → `completed` | existing status job (phase 4 § M) |
| any except `completed` | `cancelled` | route 270 (or 79 `status: "cancelled"`, which runs the same logic, § G.15) |
| `cancelled`, `completed` | anything | refused: `409 event_cancelled` / `409 event_completed` |

**`displayStatus`** (computed, read-only). The first matching rule wins:

| # | Value | Rule | Design pill |
|---|---|---|---|
| 1 | `cancelled` | `status = cancelled` | Cancelled |
| 2 | `ended` | `status = completed` or `endsAt <= now` | Ended |
| 3 | `live` | `status = live` | Live |
| 4 | `draft` | `status = draft` | Draft |
| 5 | `scheduled` | `status = scheduled` | Scheduled |
| 6 | `venue_to_choose` | organizer event with no place: hosting request `declined`, `withdrawn` or `expired` and no off-platform place set | Venue to choose |
| 7 | `pending_venue` | `venueApprovalStatus = pending` | Pending venue |
| 8 | `paused` | `salesPaused = true` | Paused |
| 9 | `sold_out` | every tier has `seatsAvailable = 0` | Sold out |
| 10 | `not_on_sale` | no tier is on sale now (no tiers yet, before every sales window, or sales blocked because the venue or partner was deactivated) | Not on sale / Tickets not set |
| 11 | `on_sale` | otherwise | On sale |

**`venueApprovalStatus`** ∈ `not_needed | pending | approved | declined | withdrawn | expired`. It is `not_needed` when the host owns the venue or the place is off-platform (Phase 4 § R.3). Otherwise it mirrors the event's hosting request (§ H).

**Public visibility rule.** An event appears in public reads (routes 1–7, 116–125, 128–130 and the § C public routes) only when all of these hold:
- `status` ∈ `published | live | completed`, plus `cancelled` by direct id (unchanged, phase 4 § C.2);
- `venueApprovalStatus` ∈ `not_needed | approved`;
- the host partner and the venue are active (§ I.4, § I.9).

On top of that, `visibility = public` is needed to appear in lists (Explore, Map, the organizer and venue pages). For `visibility = members`, see § G.8.

### G.2 Shape — AdminEventListItem (EXT route 75 item)

Existing route 75 fields stay. Added:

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

| Field | Type | Notes |
|---|---|---|
| `displayStatus`, `venueApprovalStatus` | enum | § G.1 |
| `publishAt` | ISO \| null | set when `status = scheduled` |
| `updatedAt` | ISO | last write on the event or its tiers. Used by the "Recently edited" sort |
| `salesPaused` | bool | § G.13 |
| `isSoldOut` | bool | every tier sold out |
| `ticketsSold` | int | Σ `soldCount` over tiers of every kind except `guest`. Units sold: a table or a group pack counts 1 |
| `capacity` | int | Σ `capacity` over tiers except `guest`. A `waves` tier counts the sum of its waves. `0` when there are no tiers ("Tickets not set") |
| `guestList` | object \| null | `{sold, capacity}` over `guest` tiers. `null` when there is no guest tier |
| `revenueCents` | int \| null | online ticket sales, minus refunds, plus door payments (route 184), gross before commission. `null` for members (§ A.3) and on guest events |
| `pendingApprovalCount` | int | reservations in `pending` (manual approval, § G.18). Feeds the "Pending approval (n)" chip and § O attention |
| `venue.registered`, `venue.googlePlaceId` | bool, string \| null | Phase 4 § R.3. Off-platform places show "Le Patio · Google place" |
| `hostPartnerType` | `venue \| organizer` | Phase 4 § R.3 |
| `isGuestEvent` | bool | true when the caller is the venue partner and another partner hosts the event (§ G.3) |
| `canEdit` | bool | false on guest events, and for members without write access |
| `series` | object \| null | § G.16. `null` for one-off events. The "↻ Weekly" badge |
| `visibility` | `public \| members` | § G.8 |
| `slug` | string | = existing `externalId`. Public link `/e/<slug>` (§ G.19) |
| `lineupPreview` | array | phase 4 § C.2 shape (read-only here). Lets the list search by artist |

Also on each item, for the dashboard, bookings and music screens (§ J–§ O): `musicMode` (from `musicSettings`), `payAtVenueEnabled` (boolean) and `waitlistCount` (integer).

### G.3 EXT route 75 — GET `/v1/admin/events`

**Access:** owner, admin. Members get only events in their `eventAccess`. **Gated:** no (a pending partner has no events).

New optional query params. Without them the response is the full array, as today.

| Param | Notes |
|---|---|
| `tab` | `upcoming` (`endsAt > now` and status ∈ `scheduled, published, live, cancelled`), `drafts` (`status = draft`), `past` (`endsAt <= now`, status ≠ `draft`), `all` |
| `from`, `to` | overlap window (phase 4 § A.3). Used by the date range picker and the calendar month |
| `q` | accent-insensitive match on title, venue name and line-up artist names |
| `sort` | `date_asc` (default for upcoming), `date_desc` (default for past), `best_selling` (`ticketsSold` desc), `recently_edited` (`updatedAt` desc) |

**Response 200:**

```json
{ "items": [ AdminEventListItem ], "counts": { "upcoming": 5, "drafts": 1, "past": 38, "all": 44 } }
```

`counts` ignore `tab`, `q` and `from/to`: they are the tab badges.

**Guest events.** For a venue partner, the list also includes events hosted by other partners at its venues once the hosting request is `approved` (§ H). Those items have `isGuestEvent: true`, `canEdit: false`, `organizerName` = the host, and `revenueCents: null`. The design shows "Hosted by Nuit Blanche Collective" and "Organizer event" in place of the revenue.

### G.4 EXT route 76 — GET `/v1/admin/events/:id`

**Access:** owner, admin; members for events in their `eventAccess` (money fields `null`). The venue partner of an approved guest event can read it with `canEdit: false`. **Gated:** no.

`event` gains every § G.2 field plus the fields below. Each one is also writable on 78/79 (§ G.8) unless marked read-only.

| Field | Type | Notes |
|---|---|---|
| `shortDescription` | string \| null | ≤ 140 chars |
| `dressCode` | string \| null | ≤ 80 chars |
| `visibility` | `public \| members` | |
| `notifyFollowers` | bool | |
| `followersNotifiedAt` | ISO \| null | read-only. Set once the follower push went out |
| `refundPolicy` | RefundPolicy \| null | § G.5b. `null` = inherit |
| `effectiveRefundPolicy` | RefundPolicy | read-only. The policy shown at checkout after inheritance (§ G.5b) |
| `waitlistEnabled` | bool | already read on 75. Now writable |
| `sharingEnabled` | bool | exists |
| `maxTicketsPerOrder` | int | exists (phase 4 § L.1) |
| `staff` | `[{memberId, displayName, avatarUrl, role: "entry" \| "music", fromPartner: "uuid"}]` | § G.17. `fromPartner` is the venue partner when the person comes from the hosting venue's team |
| `doorNotes` | string \| null | ≤ 1000 chars. Shown in the door app (§ G.9) |
| `musicSettings` | object | phase 4 § J.1 plus `votingOpens`, `votingOpensAt`, `managedBy` (§ G.8) |
| `recurrence` | Recurrence \| null | § G.16 |
| `eventDays` | `["2026-12-12", "2026-12-13"]` | read-only. Local dates the event runs on (§ G.5). Used by day and multi-day passes |
| `ticketTypes` | `[AdminTicketTier]` | § G.5, replaces the phase 3 tier item |
| `hostingRequest` | object \| null | read-only: `{id, status, venueId, answeredAt, useVenueDoorTeam, showOnVenuePage}` (§ H). Gives "approved 2 Nov" on the venue card |
| `venue` | object | adds `registered`, `capacity`, `venueType`, `addressLine1`, `postalCode`, `location {lat, lng}`, `googlePlaceId` |
| `organizer` | object | adds `partnerType`, `city`, `otherCities[]`, `email` ("Public contact") |
| `publicUrl` | string | read-only. `https://<site>/e/<slug>` |

### G.5 Shape — AdminTicketTier

One shape for the tier in 76 (read) and in `ticketTiers[]` of 78/79 (write). Existing phase 3 / phase 4 § L.1 fields keep their meaning. Mapping from the design's ticket builder:

- **GooSwing price** → `priceCents`: the price charged in the app. For `waves` it is the price of wave 1.
- **Door price** → `doorPriceCents`: what the same entry costs at the door.
- `salePriceCents` (phase 4) is not in the new form. The form sends `null`, and a value already stored is kept only if the client resends it. The crossed price on the event view uses `doorPriceCents` (see § B).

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

| Field | Type | Rules |
|---|---|---|
| `kind` | enum | `guest \| timed \| ga \| drink \| table \| early \| waves \| day \| multi \| vippass \| custom`. Required on write. Tiers stored before this change are read back as `ga` (or `guest` when free) |
| `name` | string | required, ≤ 60 |
| `description` | string \| null | the "Note" (≤ 300). For `custom` it is "What's included" (required). For `table` it is the "Table package" (required) |
| `priceCents` | int | `guest`: forced to 0 and `isFree = true`. Every other kind: > 0 ("Enter the GooSwing price") |
| `doorPriceCents` | int \| null | required for `guest`, `timed`, `ga`, `drink`, `table` ("Enter the door price"); optional for the others. When set and `priceCents > 0`: `priceCents < doorPriceCents` ("The GooSwing price must be lower than the door price") |
| `capacity` | int | > 0 ("Enter a quantity"). For `waves` it is computed as Σ wave capacities and ignored on write |
| `soldCount` | int | read-only. Units sold (confirmed, checked in, or reserved pay-at-venue) |
| `seatsAvailable` | int | read-only. `capacity − soldCount − active holds` (phase 4 § C.3) |
| `isFree` | bool | read-only from now on. Derived (`priceCents = 0`) |
| `sortOrder` | int | array order on write |
| `salesStartAt`, `salesEndAt` | ISO \| null | existing. `early` uses `salesEndAt` ("Early bird ends") |
| `salesEndAfterQty` | int \| null | `early` only: sales stop after N sold. With `salesEndAt` too, whichever comes first. `early` requires at least one of the two |
| `opensNextOnEnd` | bool | `early` only, default `true`: the next tier in `sortOrder` stays off sale until this tier ends (date, quantity or sold out). The server stores this as `opensAfterTierId` on that next tier |
| `opensAfterTierId` | uuid \| null | read-only. A tier with this set is on sale only once the referenced tier has ended |
| `validUntil` | `"HH:MM"` \| null | local time in the venue timezone, on the night of the event (a value before `startsAt`'s local time means after midnight). `timed`: required, the door refuses the ticket after it. `guest`: optional, after it the guest pays `doorPriceCents` at the door |
| `drinks` | object \| null | `drink` only, required. `type` ∈ `glass \| bucket \| bottle`. `glass`: `count` 1..10 and `kinds[]` ⊂ `softs, beers, cocktails, wine` (≥ 1). `bucket` / `bottle`: `description` required ≤ 120 ("1 bucket of 5 beers") |
| `admitsCount` | int | guests admitted by one unit. Default 1. `table`: 2..20 (required). `drink` with `bucket`/`bottle`: 2..15. Other kinds: 1 (`duo` handles couples) |
| `qrMode` | `group \| per_guest` | only when `admitsCount > 1`. `group`: one ticket whose QR scans `admitsCount` times. `per_guest`: the unit issues `admitsCount` tickets, one QR each. Default `per_guest` |
| `waves` | `[{id, name, priceCents, capacity, soldCount, status}]` | `waves` only, ≥ 2 rows. Each `priceCents` must be greater than the previous one ("Each wave must cost more than the one before"). `status` (read-only) ∈ `sold_out \| on_sale \| upcoming`. The next wave goes on sale when the previous one sells out. A wave with sales cannot be removed or have its capacity set below `soldCount` |
| `validDays` | `["YYYY-MM-DD"]` | `day`: exactly 1. `multi`: ≥ 2 ("Pick at least 2 days for a multi-day pass"). Each one must be in the event's `eventDays` |
| `zones` | array | `vippass` only. ⊂ `vip_area, backstage, fast_lane, front_stage, private_bar`. "Other perks" go in `benefits[]` |
| `studentPrice` | `{mode: "fixed" \| "pct", value}` \| null | not on `guest`. `fixed`: `value` in cents, < `priceCents`. `pct`: 1..90 |
| `fastTrack` | bool | paid kinds only |
| `groupPack` | `{size, mode, value}` \| null | kinds `ga`, `timed`, `custom`, and `drink` with `glass`. `size` 2..12. Pack price (fixed value, or `size × priceCents × (1 − pct)`) must be lower than `size × priceCents` |
| `duo` | `{mode, value}` \| null | kinds `timed`, `ga`, `custom`, `drink` (not bucket/bottle), and `guest` (free duo: `mode: "fixed", value: 0`). Price must be lower than `2 × priceCents`. One QR admits 2 guests arriving together |
| `benefits` | string[] | existing. Free text, also used for `vippass` "other perks" |
| `revenueCents` | int \| null | read-only. Online sales minus refunds, plus door payments, for this tier. `null` for members and on guest events |
| `isOnSale` | bool | read-only. As phase 4 § C.3, and also false when `salesPaused`, when waiting on `opensAfterTierId`, or when `venueApprovalStatus = pending` |
| `seriesTierKey` | string | read-only. Same value on matching tiers of every occurrence of a series (§ G.16) |

**Edit locks** (edit mode shows "38 / 150 sold"):
- `soldCount > 0`: `kind` cannot change (`422 tier_kind_locked`).
- `soldCount > 0`: the tier cannot be removed (`422 tier_in_use`, live).
- `capacity` (and each wave's capacity) cannot go below `soldCount` (`422 capacity_below_sold`).
- Price changes apply to new sales only. Sold tickets keep their price snapshot.

**Tier validation errors** use one code, `422 invalid_tier`, with `details: { tierIndex, waveIndex?, field, reason }`. `reason` is one of `required`, `must_be_positive`, `price_not_below_door`, `waves_not_increasing`, `student_price_too_high`, `group_price_too_high`, `duo_price_too_high`, `days_count`, `day_not_in_event`, `not_allowed_for_kind`. The client points the user to the ticket ("Fix 1 ticket price · Go to the ticket").

**`eventDays`** (read-only on 76): every local date, in the venue timezone, from `startsAt` to `endsAt`. The end date is not counted when `endsAt` local time is before 08:00 (an overnight party is one day). A one-night event therefore has one day, and day / multi-day passes need an event that spans several days.

### G.5b Shape — RefundPolicy

Used by the event (78/79), the venue (§ I.3) and the organizer's default (§ I.9). § P's refund engine evaluates it.

```json
{ "kind": "until_48h", "details": "Full refund up to 48 h before doors. After that, tickets can be transferred." }
```

- `kind` ∈ `goswing_standard | none | until_48h | custom`. `goswing_standard` is the design's `[YOUR REFUND POLICY]` option; its wording is a placeholder (§ R).
- `details`: string ≤ 1000, nullable. Required when `kind = custom`. It is shown at checkout and on the ticket.
- `windowHours`: integer ≥ 0, nullable. How many hours before doors open a guest can still get a refund. It is derived for the fixed kinds (`until_48h` → 48, `none` → 0, `goswing_standard` → the platform value, [STANDARD REFUND WINDOW]) and set by the partner for `custom` (`null` = no automatic window). § J ("Refundable until") and § P.9 (`policyCheck`) use the effective policy's `windowHours`.
- **Inheritance** for `effectiveRefundPolicy`:
  1. the event's own `refundPolicy`;
  2. else the venue's, when the host owns the venue;
  3. else the organizer's `defaultRefundPolicy`;
  4. else `{kind: "goswing_standard"}`.

### G.6 EXT route 77 — GET `/v1/admin/events/:id/overview`

Event view KPIs and the Tickets card. **Access:** as 76. Money fields are `null` for members and on guest events.

Added fields:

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

- `ticketsSold`, `capacity`, `guestList`: same definitions as § G.2. They replace `totalTicketsSold` for the new UI (keep the old field). The hero "TICKETS SOLD" and the per-tier rows must use the same source, so they always add up (the design's sample numbers disagree today).
- `revenueSplit`:
  - `grossCents = onlineCents + doorCents − refundsCents`;
  - `commissionCents` / `commissionRate` come from § P's commission rules (the design shows `[YOUR FEE %]`, `[COMMISSION]`);
  - `netCents = grossCents − commissionCents`;
  - the hero "REVENUE" is `grossCents`.
- `ticketSalesBreakdown` is keyed by `ticketTypeId` from now on (the name snapshot stays for old builds) and gains `kind`, `capacity`, `revenueCents`, `doorRevenueCents`.
- `votesCount` = total votes on the event's vote lists (route 176 `voteCount` summed).
- The "Performance" block (page views, conversion, refund rate, group bookings, top channel) is not here: → § O (event deep dive). Until then the block shows "—".

### G.7 Dashboard numbers → § O.1 (route 343)

The new dashboard reads one new route, 343 (§ O.1), not route 114. Route 114 stays unchanged for the current admin site until that site is retired. The event-related rules (tonight card, show-up rate, rating sources, upcoming events) are specified in § O.1.

### G.8 EXT routes 78 / 79 — create / update an event

**Access:**
- 78: owner, admin.
- 79: owner, admin. A member with `music` (event in `eventAccess`) may send `musicSettings` only, anything else gets `403 forbidden_permission`.
- The venue partner of a guest event cannot write it (`403 not_event_host`).

**Gated:**
- 78 is gated (`403 partner_not_verified`), drafts included: pending partners see `newCreateBlocked`.
- 79 is gated only for a transition to `scheduled` / `published`.

New body fields (on top of phase 3, § L.1 and Phase 4 § R.3). Each one is returned by 76.

| Field | Type | Rules |
|---|---|---|
| `shortDescription` | string \| null | ≤ 140 chars, else `422 validation_failed` (`details.field`) |
| `dressCode` | string \| null | ≤ 80 |
| `publishAt` | ISO \| null | § G.8a |
| `visibility` | `public \| members` | default `public`. `members` = "Map and Discover for your group members only". Until Community ships, `members` events are left out of every public list and stay reachable by direct link only (see § B) |
| `notifyFollowers` | bool | default `false`. § G.8a |
| `refundPolicy` | RefundPolicy \| null | § G.5b. `null` = inherit |
| `waitlistEnabled` | bool | now writable (no form control in the design yet, see § B) |
| `staff` | `[{memberId, role: "entry" \| "music"}]` | authoritative list (replace-all). Each person must be a candidate from route 274, else `422 staff_not_eligible` with `details.memberId` |
| `doorNotes` | string \| null | ≤ 1000 |
| `musicSettings.votingOpens` | `live \| at_time \| on_publish` | default `on_publish` (today's behaviour: a vote list opens when someone opens it with route 178). `live`: the job opens the first `draft` vote list at `startsAt`. `at_time`: it opens at `votingOpensAt` |
| `musicSettings.votingOpensAt` | ISO \| null | required when `votingOpens = at_time`. Must be ≤ `endsAt` |
| `musicSettings.managedBy` | `artist \| team \| both` | default `both`. Stored and returned. `team`: only owners, admins and members with `music` edit vote lists. Artist-side access comes with line-up (excluded) |
| `ticketTiers[]` | AdminTicketTier | § G.5. Authoritative list as today. Tiers with `id` are updated, tiers without `id` are created, missing tiers are removed (`422 tier_in_use` if sold) |
| `recurrence` | Recurrence \| null | 78 only. § G.16. On 79 it is refused (`422 use_series_route`): use route 272 |
| `hostingRequestId` | uuid \| null | 78 only. Links the event to an already approved request without an event (§ H.4) |

#### G.8a Publishing

The form's "Status" control maps to `publish` + `publishAt`:

| Form | Body | Resulting `status` |
|---|---|---|
| Draft | `publish: false, publishAt: null` | `draft` |
| Schedule (date picked) | `publish: false, publishAt: ISO` | `scheduled`. `publishAt` must be > now + 5 min and < `startsAt`, else `422 validation_failed` |
| Publish now | `publish: true` | `published` |

**Checks before `scheduled` or `published`**, in this order. They also run again in the publish job:
1. Partner verified, else `403 partner_not_verified`.
2. Ready to publish, else `422 not_ready_to_publish` with `details.missing[]` ⊂ `title, startsAt, endsAt, place, heroImageUrl, ticketTiers`. That means a title, a future `startsAt`, an `endsAt`, a place (`venueId` or the off-platform fields), a cover, and at least one tier, all valid.
3. Payouts (**only when `payments.enabled` is true**; skipped in test mode, § A.9). Any tier with `priceCents > 0` needs the partner's payout account to be active (§ P), else **`422 payouts_not_set_up`** with `details: { paidTierIds: [...], payoutStatus: "not_set_up" | "pending" | "restricted" }`. Drafts with paid tiers can always be saved. Free and guest-list events are never blocked.

**Effects when the event becomes public.** That is the first moment it is `published`, its venue is `not_needed` or `approved`, and `visibility = public`:
- If `notifyFollowers` is true and `followersNotifiedAt` is null, the server sends one push to the organizer's followers and to the venue's new-event alert subscribers (routes 213–214). Then it sets `followersNotifiedAt`. **Notifies:** `event.published_to_followers`. The push is never sent twice: unpublish and republish does not resend it.
- The existing venue new-event alert (phase 4 § D.7) keeps firing as today. The server must not send it twice to someone who is both a follower and an alert subscriber.

**Pending venue.** An organizer event at another partner's venue can be published while its hosting request is `pending`. It stays out of public reads and off sale (`displayStatus: pending_venue`) until the venue approves (§ H.5). The follower push fires then.

#### G.8b Other rules on 78 / 79

- **Place and hosting** (Phase 4 § R.3 unchanged, plus):
  - When 78/79 sets `venueId` to a registered venue the host does not own, the server creates a hosting request (`pending`, § H.4) for that event, unless one is already pending or approved for the same event and venue.
  - Changing `venueId` away from an approved venue withdraws that request (`withdrawn`).
  - Changing it on an event with live bookings → `409 has_bookings`. The partner cancels and recreates instead.
  - A venue partner's `venueId` must be an **active** own venue, else `422 venue_inactive`.
  - The design has no venue picker for a venue partner with two venues. The API already takes any own `venueId` (see § B).
- **Date change on a published event with bookings** (`startsAt` or `endsAt` moves by more than 1 h): ticket holders are told, and § P opens refund requests with `source: event_change`. **Notifies:** `event.date_changed`.
- **`approvalMode` change** `manual → auto`: existing `pending` reservations stay `pending`, and the partner still approves or declines them (§ J).
- **`status: "cancelled"` on 79** (live today) runs route 270 with `reason: "other"` and a default message. Kept for the current admin site; the new site uses 270.
- **Occurrence of a series**: 79 edits this date only (§ G.16).
- **Errors** (new):
  - `422 invalid_tier`, `422 tier_kind_locked`, `422 capacity_below_sold` (§ G.5);
  - `422 not_ready_to_publish`, `422 payouts_not_set_up`;
  - `422 staff_not_eligible`, `422 venue_inactive`, `422 use_series_route`;
  - `409 has_bookings`, `409 event_cancelled`, `409 event_completed`;
  - `403 not_event_host`;
  - bug B1 (ISO dates refused) must be fixed first (see § Q).

### G.9 Downstream: what the app, checkout and door must read

The ticket builder only works if guests and the door see the same options. Each item names the route to change. 

| Route | Change |
|---|---|
| Public tier shape: phase 4 § C.3, route 3, route 118 `ticketTypes[]` | Add `kind`, `validUntil`, `drinks`, `admitsCount`, `qrMode`, `waves[]` (`name`, `priceCents`, `status` only), `validDays`, `zones`, `studentPrice`, `fastTrack`, `groupPack`, `duo`. `isOnSale` follows § G.5. For `waves`, `priceCents` = the price of the wave on sale |
| Event shape: phase 4 § C.2, route 118 `event` | Add `shortDescription`, `dressCode`, `effectiveRefundPolicy`, `eventDays`, `salesPaused` |
| 145 / 146 POST/PATCH `/v1/reservation-holds`, L.1 POST `/v1/reservations` | Lines may carry `option` ∈ `single \| duo \| student \| groupPack` (default `single`). Body form: `quantities: { "<tierId>": 2 }` stays valid; new form `lines: [{ticketTypeId, option, quantity}]`. Pricing uses the option price. A `duo` line issues 1 ticket admitting 2. A `groupPack` line issues `size` tickets (or one group QR when the tier's `qrMode = group`). Errors: `422 option_not_available`, and **`422 sales_paused`** when the event's sales are paused (§ G.13) |
| 182 POST `/v1/admin/checkins` | `ticket` gains `kind`, `option`, `admitsCount`, `admitsUsed`, `fastTrack`, `isStudent`, `validUntil`. New results and errors: (1) a `timed` ticket after `validUntil` → `422 entry_time_passed` (`details.validUntil`); (2) a `guest` ticket after `validUntil` → `result: "payment_due"` with `dueCents = doorPriceCents`; (3) a `day`/`multi` pass scanned on a day not in `validDays` → `422 wrong_day`; (4) a `qrMode: group` ticket accepts `admitsCount` scans, then `409 already_checked_in` |
| 185 GET `/v1/admin/events/:id/guests` and the door context | Return `doorNotes` and the event `staff` (the door app shows them) |

### G.10 Route 265 — POST `/v1/admin/events/:id/preview-link`

"View as guest" for any event, drafts and scheduled ones included. A published event can use its public URL directly; this route is for the rest.

**Access:** owner, admin, members with the event in `eventAccess`. **Gated:** no.

**Request:** no body.

**Response 201:**

```json
{ "token": "pvw_8f3K…", "url": "https://<site>/e/deep-house-session?preview=pvw_8f3K…", "expiresAt": "2026-12-07T15:10:00.000Z" }
```

**Rules:**
- The token is valid for 60 min, read-only, and scoped to this event.
- **EXT route 118** `GET /v1/public/events/:id`: new param `previewToken`. With a valid token it returns the event whatever its `status`, `visibility` or venue approval, with `isPreview: true`. Without one, unchanged.
- The token must not open bookings: 145 refuses any event that is not public.
- Errors: `404 not_found`; on 118, `404 not_found` for a bad or expired token (never reveal the event).

### G.11 Route 266 — POST `/v1/admin/events/:id/preview-push`

"Preview in the app": sends a push to the caller's own GooSwing app with a deep link to the preview.

**Access:** as 265. **Gated:** no.

**Request:** no body. **Response 202:** `{ "sentToDevices": 2 }`.

**Rules:** the deep link carries a 265 token, which the app passes to route 2 / 118. Rate limit: 5 per event per hour (`429 rate_limited`).

**Errors:** `409 no_device` (the caller has no registered push token), `404`.

### G.12 Route 267 — POST `/v1/admin/events/:id/duplicate`

"Duplicate & edit" from the duplicate modal (events page, form header, More menu).

**Access:** owner, admin. **Gated:** yes (`403 partner_not_verified`, same as 78).

**Request:**

```json
{ "startsAt": "2027-01-09T19:00:00.000Z", "copy": ["tickets", "lineup", "music", "media", "team"] }
```

**Response 201:** `{ "eventId": "uuid", "status": "draft" }`

**Rules:**
- The source can be any event of the caller, past events included (the modal lists past events), but not a guest event (`403 not_event_host`).
- The new event:
  - is `draft`, with no `publishAt`, `notifyFollowers: false` and `followersNotifiedAt: null`;
  - has a new `slug`, no series (`recurrence: null`), and keeps the same place;
  - keeps `title` (no suffix), `shortDescription`, `description`, tags, `dressCode`, `policies`, `minAge`, `visibility`, `approvalMode`, `payAtVenueEnabled`, `maxTicketsPerOrder`, `refundPolicy`, `waitlistEnabled`, `sharingEnabled` and `doorNotes`.
- Times are shifted by `Δ = new startsAt − source startsAt`. That covers `endsAt`, `doorsOpenAt` and `lastEntryAt`, and with `tickets` also tier `salesStartAt` / `salesEndAt` (a shifted `salesEndAt` already in the past becomes `null`).
- What `copy[]` adds:
  - `tickets`: every tier with all its options, `soldCount` 0 and new ids;
  - `lineup`: line-up rows with set times shifted (excluded topic, plain copy);
  - `music`: `musicSettings`, with `suggestionsCloseAt` and `votingOpensAt` shifted. Vote lists are not copied;
  - `media`: `heroImageUrl` and gallery items (same URLs);
  - `team`: `staff[]`, keeping only people still eligible (route 274).
- When the place is another partner's venue, a new `pending` hosting request is created (§ H.4). Approval is per event.
- Errors: `422 validation_failed` (`startsAt` in the past), `404`.

### G.13 Route 268 — POST `/v1/admin/events/:id/sales`

Pause or resume sales (More › Pause sales / Resume sales).

**Access:** owner, admin. **Gated:** no.

**Request:** `{ "paused": true }`

**Response 200:** `{ "id": "uuid", "salesPaused": true, "displayStatus": "paused" }`

**Rules:**
- Allowed when `status` ∈ `scheduled, published, live`, else `409 invalid_state`.
- While paused:
  - every tier reports `isOnSale: false` on public routes;
  - 145/146 and L.1 refuse with `422 sales_paused`;
  - holds already open may still complete within their 10 min;
  - sold tickets stay valid, and door check-in (182) and door payment (184) keep working.
- Idempotent: same state → 200 with no change.
- Pausing does not notify guests.

### G.14 Route 269 — GET `/v1/admin/events/:id/cancel-preview`

Numbers for the red cancel modal ("121 guests will be refunded · €2 420 refunded…").

**Access:** owner, admin. **Gated:** no.

**Response 200:**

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

- `refund`: reservations with paid-online tickets. `amountCents` = Σ the charged prices of paid, not yet refunded tickets. `feesNotRefundedCents` = the service fees on them, which are not returned (see § B).
- `releasedUnpaidTickets`: unpaid pay-at-venue tickets.
- `freeTickets`: free and guest-list tickets.
- `doorPaidCents`: money already taken at the door (normally 0 before the event). § P decides how it is returned.
- `hostingVenueName`: set when the event is at a partner venue, which will be told.

**Errors:** `409 event_cancelled`, `409 event_completed`.

### G.15 Route 270 — POST `/v1/admin/events/:id/cancel`

"Cancel event & refund".

**Access:** owner, admin. **Gated:** no. **Idempotency-Key** required.

**Request:**

```json
{ "reason": "artist_cancelled", "message": "We're sorry, … You'll get a full refund within 5–10 days." }
```

- `reason` ∈ `artist_cancelled | venue_issue | low_sales | weather | other` (required).
- `message`: required, 1..2000 chars.

**Response 200:**

```json
{ "id": "uuid", "status": "cancelled", "refundsCreated": 96, "refundAmountCents": 242000, "currency": "EUR", "releasedTickets": 18, "cancelledReservations": 121 }
```

**Server behaviour (one transaction, then async work):**
1. Set `status = cancelled`, plus `cancelledAt`, `cancelReason` and `cancelMessage`. Sales stop at once, holds are dropped, and a pending `publishAt` is cleared.
2. Each reservation that is not already `cancelled`, `expired` or `refunded`:
   - paid-online tickets get a full refund through **§ P** (refund engine, `reason: event_cancelled`, policy check `required`, ticket price back to the original payment method, fees per decision 7);
   - the reservation goes to `refunded` once § P confirms. Booking statuses and their display are in **§ J**;
   - unpaid pay-at-venue tickets → `released`;
   - free tickets → reservation `cancelled`;
   - `pending` (manual approval) reservations → `cancelled`.
3. Hosting request: `pending` → `withdrawn`. `approved` → stays, and the venue partner is told.
4. Open vote lists are closed, and suggestions are closed.
5. A series occurrence: only this date is cancelled (§ G.16).
6. Guests get a push and an email with `message` (**Notifies:** `event.cancelled` to ticket holders; `event.cancelled_at_venue` to the hosting venue partner).

**Notes:**
- Test mode (§ A.9): the refunds are status changes only (`method: "none"`, `succeeded` at once). `refundsCreated` and `refundAmountCents` still count them, so the partner sees what was cancelled.
- Errors:
  - `409 event_cancelled` (already done; with the same `Idempotency-Key` → 200 with the first result);
  - `409 event_completed`;
  - `409 event_started` (`status = live`: the design has no cancel-while-live flow);
  - `403 not_event_host`.

### G.16 Recurring events (event series)

Form § 4 "Repeat" and "Ends". The badge "↻ Weekly" in the list, and "REPEATS Monthly · next 8 Jan" on the event view.

#### Shape — Recurrence

```json
{ "freq": "weekly", "until": "2027-03-31", "seriesId": "uuid", "index": 3, "nextOccurrenceStartsAt": "2026-12-19T22:00:00.000Z" }
```

- `freq` ∈ `weekly | biweekly | monthly`.
  - `monthly` = the same weekday in the same week of the month. Fri 11 Dec (2nd Friday) → Fri 8 Jan. When that week doesn't exist (5th weekday), the last such weekday of the month is used (see § B).
- `until`: `YYYY-MM-DD` \| `null` ("Keep repeating"). Inclusive, venue local date. Must be after the first date and ≤ 2 years ahead.
- Read-only: `seriesId`, `index` (1-based), `nextOccurrenceStartsAt` (the next non-cancelled occurrence after this one, `null` if none).

#### Rules

- **Create (78 with `recurrence`).** The body describes the first date. The server creates that event plus the following occurrences as separate events sharing `seriesId`. Each one has its own tiers (same definitions, `soldCount` 0), its own guest list and its own bookings ("Each date gets its own tickets and guest list").
  - Every field is copied, with times shifted by the gap between dates (`doorsOpenAt`, `lastEntryAt`, tier sales windows, `suggestionsCloseAt`, `votingOpensAt`).
  - `publishAt`: each occurrence gets its own, shifted the same way.
  - Matching tiers share a `seriesTierKey`.
  - Occurrences are created up to `until`, but never more than 26 occurrences or 6 months ahead. For `until: null`, the daily series job (§ G.20) tops up to that horizon from the last occurrence (decision 4).
  - The publish checks of § G.8a apply to each occurrence. The response stays `{eventId}` (the first one) plus `seriesId` and `occurrencesCreated`.
  - A hosting request (§ H.4) is created per occurrence. The venue answers each date; its list groups them by `seriesId`.
- **Edit one date** (79 on an occurrence): changes only that event. It stays in the series.
- **Edit the series** (route 272): changes every future occurrence, overwriting earlier one-date edits of the same fields.
- **Cancel or delete one date**: route 270 / route 80 on that event. The series goes on.
- **Stop the series** (route 273): no new occurrences. Future occurrences without bookings are deleted; those with bookings are kept for the partner to cancel one by one.
- **Duplicate** (267) never copies the series.
- The events list shows each occurrence as its own row.

### G.16a Route 271 — GET `/v1/admin/event-series/:seriesId`

**Access:** owner, admin (members: occurrences in their `eventAccess` only). **Gated:** no.

**Response 200:**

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

**Errors:** `404 not_found`.

### G.16b Route 272 — PATCH `/v1/admin/event-series/:seriesId`

Apply edits to all future dates. **Access:** owner, admin. **Gated:** as 79.

**Request:**

```json
{
  "fromEventId": "uuid",
  "recurrence": { "freq": "monthly", "until": "2027-06-30" },
  "fields": { "title": "Soirée Jazz", "startTime": "20:00", "durationMinutes": 360, "ticketTiers": [ AdminTicketTier ], "musicSettings": { } }
}
```

**Rules:**
- **Targets:** `fromEventId` (default: the next occurrence) and every later occurrence whose `status` ∈ `draft, scheduled, published`.
- **`fields`** takes any 79 field except `startsAt`, `endsAt`, `publishAt` and `venueId`:
  - times of day change via `startTime` (`HH:MM`, venue local) and `durationMinutes`, and `doorsOpenAt` / `lastEntryAt` move with the start;
  - `ticketTiers` are matched by `seriesTierKey` per occurrence;
  - a tier with sales on some date cannot be removed there. That date is skipped and reported, and the others are updated.
- **`recurrence`:**
  - a new `until` deletes the occurrences after it that have no bookings (those with bookings are reported);
  - a later `until` lets the job create more;
  - changing `freq` is refused (`422 freq_locked`): stop the series and create a new one.
- Each occurrence is validated as in 79. The response lists the result per date.

**Response 200:**

```json
{ "updated": ["uuid", "uuid"], "skipped": [ { "eventId": "uuid", "reason": "tier_in_use" } ], "deleted": [] }
```

**Errors:** `404`, `422 freq_locked`, `422 invalid_tier` (with `details.eventId`).

### G.16c Route 273 — POST `/v1/admin/event-series/:seriesId/stop`

"Stop repeating". **Access:** owner, admin. **Gated:** no.

**Request:** no body. **Response 200:** `{ "seriesId": "uuid", "deletedEventIds": ["uuid"], "keptEventIds": ["uuid"] }`

**Rules:**
- Sets `isStopped` and `until = today`.
- Deletes future occurrences that have no reservation (any status).
- Keeps occurrences with bookings, which stay normal events in the series.
- Idempotent.

### G.17 Route 274 — GET `/v1/admin/staff-candidates`

People who can be picked as Entry crew or Music crew in form § 8.

**Access:** owner, admin. **Gated:** no.

**Query:** `eventId` (optional; for a new event, omit it), `venueId` (optional, the place picked in the form).

**Response 200:**

```json
{ "items": [
  { "memberId": "uuid", "displayName": "Karim B.", "avatarUrl": null, "permissions": ["entry"], "isAdmin": false, "partnerId": "uuid", "partnerName": "Studio Neuf", "fromHostingVenue": false }
] }
```

**Rules:**
- Candidates are the caller partner's active members, owners and admins included (memberships in § D). A member must have `entry` or `music`, and an `eventAccess` that is `all` or contains `eventId`.
- When the event's hosting request is `approved` with `useVenueDoorTeam: true` (§ H.5), the venue partner's members with `entry` / `music` and `eventAccess = all` are added, with `fromHostingVenue: true`.
- On 78/79, role `entry` needs the `entry` permission and role `music` needs `music` (owners and admins can take either).
- Assigning staff does not change anyone's permissions or `eventAccess`. It decides who is shown as "on tonight" and in the door app's crew list.
- Artists from the line-up ("Lina K. (artist)") are excluded with line-up.

### G.18 Booking approvals (WS_APPR)

Per event: `approvalMode` `auto | manual` (live, 78/79/75/76).
- Approving uses route 92 (live).
- Decline (`POST /v1/admin/orders/:id/decline`, new status `declined`, guest notified and refunded) belongs to **§ J**.
- What this section adds:
  - `pendingApprovalCount` on 75 (§ G.2);
  - the rule on switching `manual → auto` (§ G.8b);
  - the `manual` badge on the event Settings card (read from 76).

### G.19 Share link & QR

- **Slug:** `slug` = `externalId` (live, server-derived, unique), returned on 75 and 76 with `publicUrl`.
- **Client-side:** the QR code, share intents, "Download QR" and the A3 poster PDF. No route.
- **Public resolution:** route 118 must accept the slug as well as the uuid (`/v1/public/events/:idOrSlug`) → **§ C**.
- **`sharingEnabled`** (live) has no server effect besides being returned. The form has no control for it yet (see § B).

### G.20 Background jobs (events)

| Job | Schedule | Effect |
|---|---|---|
| Scheduled publish | every minute | `scheduled` events with `publishAt <= now`: run the § G.8a checks. If they pass → `published` (+ follower push). If they fail → stay `scheduled`, and the partner is told (**Notifies:** `event.schedule_failed`, with the error code) |
| Series top-up | daily | Series with `until: null` (or `until` beyond the horizon) and not stopped: create occurrences up to the § G.16 horizon. New occurrences at another partner's venue get a pending hosting request |
| Voting opens | every minute | `votingOpens = live` at `startsAt`, `at_time` at `votingOpensAt`: open the event's first `draft` vote list, if any and none is open (same effect as route 178 `status: open`) |
| Event status | existing | phase 4 § M. `displayStatus` is computed on read |

### G.21 Workspace-wide elements — where they land

| Workspace element | Where |
|---|---|
| Notifications panel | → § O. Events produced here: `event.published_to_followers`, `event.date_changed`, `event.cancelled`, `event.cancelled_at_venue`, `event.schedule_failed`, and the `hosting_request.*` events of § H |
| Global search | → § O (uses 75 `q` for events) |
| "Needs your attention" | → § O. Hosting-request counts come from route 275 (§ H.3 `counts`) |
| Account switcher | → § D / § A.2 |
| View as guest / Preview in the app | § G.10, § G.11. Venue and organizer pages are public already (→ § C) |
| Booking approvals | § G.18 + § J |
| Recurring events | § G.16 |
| Duplicate | § G.12 |
| Pause sales | § G.13 |
| Cancel & refund | § G.14, § G.15 + § P + § J |
| Share link & QR | § G.19 |

## H. Hosting requests and partner venues

How an organizer's event gets a GooSwing venue. Phase 4 § R.3 lets an organizer set any registered `venueId` with no approval step. The design adds one: the venue partner approves each event before it goes on sale.

Screens:
- venue side: `venues` ("Hosting requests · 2 to review", Approve / Decline modals);
- organizer side: `partners` (ask a venue to host, requests sent, partner venues, other places), `orgPage` "Where we play";
- the event form § 1 ("Studio Neuf will be asked to approve"), and the `Pending venue` / `Venue to choose` statuses (§ G.1).

"Message venue" opens Inbox (excluded).

### H.1 Model and lifecycle

A **hosting request** links an organizer partner (the host), a venue owned by another (venue) partner, and either an event or just a date ("A new event").

| Status | Meaning | Event effect (`venueApprovalStatus`) |
|---|---|---|
| `pending` | waiting for the venue | `pending`: event not public, not on sale (§ G.1) |
| `approved` | venue said yes | `approved`: event public once published |
| `declined` | venue said no | `declined`: event `venueId` cleared → `displayStatus: venue_to_choose`, event hidden |
| `withdrawn` | organizer took it back, or changed the venue (§ G.8b), or cancelled the event (§ G.15) | `withdrawn`: same as declined |
| `expired` | still `pending` when the requested start time passed | `expired`: same as declined |

Transitions:
- `pending` → `approved`, `declined`, `withdrawn` or `expired`;
- `approved` → `withdrawn` (only through the organizer changing venue or cancelling the event);
- any other change → `409 request_not_pending`.

**Rules:**
- **One open request per pair.** One `pending` or `approved` request per (event, venue). A second one → `409 duplicate_request` (`details.requestId`).
- **Requests without an event.**
  - They hold `startsAt`, `endsAt` and `expectedGuests`.
  - Once approved, the organizer creates the event with 78 and `hostingRequestId` (§ G.8). That event gets `venueApprovalStatus: approved` straight away if its `venueId` matches. If its start is more than 2 h away from the requested one, a fresh `pending` request is made instead.
  - An approved request with no event expires 24 h after its `endsAt`.
- **When an event is moved.** A date change of more than 2 h on an `approved` event puts it back to `pending`, and the venue is asked again. **Notifies:** `hosting_request.received`.
- **What the venue sees.** The organizer's page, rating and past events (the request item carries a summary). Money is not part of the request. `shareRevenue` is an information flag only: GooSwing pays the full net to the event's host. The split with the venue is agreed outside GooSwing (see § B).
- **Which venues accept requests.** Requests can target any active registered venue that the caller does not own. Own venue → `422 venue_not_hostable` (`details.reason: "own_venue"`). Inactive → `422 venue_inactive`. Only organizer partners send requests: a venue partner hosting at someone else's venue is not in the design, so it gets `403 forbidden_partner_type` until decided (see § B).

### H.2 Shape — HostingRequest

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

- `event` is `null` for a request without an event ("A new event").
- `startsAt` / `endsAt`:
  - with an event: copied from it and kept in sync while `pending`;
  - without one: as sent.
- `direction` is relative to the caller: `incoming` (I own the venue) or `outgoing` (I host).
- The answer fields are set on approve or decline:
  - `answerMessage`: the venue's message;
  - `declineReason` ∈ `date_not_available | not_a_fit | capacity_too_large | other`.

### H.3 Route 275 — GET `/v1/admin/hosting-requests`

Venue side ("Hosting requests") and organizer side ("Requests sent").

**Access:** owner, admin. **Gated:** no.

**Query:**
- `direction` ∈ `incoming | outgoing` (required);
- `status` (comma list, default all);
- `venueId` (incoming, optional);
- `eventId` (optional);
- `limit`, `cursor` (§ A.1).

**Response 200:**

```json
{ "items": [ HostingRequest ], "nextCursor": null, "counts": { "pending": 2, "approved": 14, "declined": 2, "withdrawn": 1, "expired": 0 } }
```

- Sort: `pending` first (oldest first, so the oldest waits least), then the rest by `createdAt` desc.
- `counts` ignore `status`. They feed "2 to review" on `venues` and the § O attention counts:
  - incoming pending = "Hosting requests";
  - outgoing pending = "Venue approval pending", with `oldestPendingVenueName` added to `counts` for the outgoing direction.

### H.4 Route 276 — POST `/v1/admin/hosting-requests`

"Send request" from the "+ Ask a venue to host" panel. The same record is created automatically by 78/79 when an event is placed at another partner's venue (§ G.8b), with `message: null` and `expectedGuests: null`.

**Access:** owner, admin. **Gated:** yes (`403 partner_not_verified`). **Idempotency-Key** required.

**Request:**

```json
{ "venueId": "uuid", "eventId": "uuid | null", "startsAt": "2026-12-31T21:00:00.000Z", "endsAt": "2027-01-01T05:00:00.000Z", "expectedGuests": 300, "message": "string" }
```

| Field | Rules |
|---|---|
| `venueId` | registered, active, not owned by the caller (§ H.1) |
| `eventId` | optional. One of the caller's events with `status` ∈ `draft, scheduled, published` that is not at another approved venue. Its `venueId` is set to `venueId` and it gets `venueApprovalStatus: pending`. An event with live bookings → `409 has_bookings` |
| `startsAt`, `endsAt` | required when `eventId` is null; ignored otherwise (taken from the event). Future, `endsAt > startsAt` |
| `expectedGuests` | int 1..100 000, optional |
| `message` | ≤ 2000, optional |

**Response 201:** HostingRequest.

**Notifies:** `hosting_request.received` (venue partner's owners and admins).

**Errors:** `422 venue_not_hostable`, `422 venue_inactive`, `409 duplicate_request`, `409 has_bookings`, `404`.

### H.5 Route 277 — POST `/v1/admin/hosting-requests/:id/approve`

Venue partner's Approve modal.

**Access:** owner, admin of the venue's partner. **Gated:** yes (a venue still in review cannot host).

**Request:**

```json
{ "useVenueDoorTeam": true, "showOnVenuePage": true, "shareRevenue": false, "message": "Welcome! Load-in from 20:00.", "applyToSeries": false }
```

- The defaults follow the design: `useVenueDoorTeam: true`, `showOnVenuePage: true`, `shareRevenue: false`.
- `message` is optional, ≤ 2000.
- `applyToSeries`: when the request's event is part of a series (§ G.16), also approve every other `pending` request of the same `seriesId` at this venue, with the same options. Not shown in the design (see § B).

**Response 200:** HostingRequest (`status: approved`, `answeredAt`).

**Server behaviour:**
- Event (if any) → `venueApprovalStatus: approved`. If it is already `published` it now becomes public and on sale, and the § G.8a follower push fires if requested.
- `showOnVenuePage: false`: the event is left out of the venue's public event lists (routes 123, 130 and the § C venue page). It still shows in Explore and on the organizer page.
- `useVenueDoorTeam: true`: cross-partner access, § H.10.
- The event appears in the venue partner's route 75 / 87 as a guest event (§ G.3).

**Notifies:** `hosting_request.approved` (host).

**Errors:** `409 request_not_pending`, `403 not_a_member` (not the venue's partner), `409 slot_passed` (start time already passed).

### H.6 Route 278 — POST `/v1/admin/hosting-requests/:id/decline`

**Access:** owner, admin of the venue's partner. **Gated:** no.

**Request:** `{ "reason": "date_not_available", "message": "Sorry, we have a private event that night." }`
- `reason` is required (§ H.2 enum);
- `message` is required, 1..2000 (the design marks it required).

**Response 200:** HostingRequest (`status: declined`).

**Server behaviour:** the event (if any) gets `venueId: null`, `venueApprovalStatus: declined`, and `displayStatus: venue_to_choose`. It stays in its status, but off sale and out of public reads until a new place is set.

**Notifies:** `hosting_request.declined` (host, with the reason and message).

**Errors:** `409 request_not_pending`.

### H.7 Route 279 — POST `/v1/admin/hosting-requests/:id/withdraw`

Organizer side, pending requests only ("The venue is told you withdrew it").

**Access:** owner, admin of the host. **Gated:** no.

**Request:** no body. **Response 200:** HostingRequest (`status: withdrawn`).

**Server behaviour:** the event (if any) behaves as for decline (`venue_to_choose`).

**Notifies:** `hosting_request.withdrawn` (venue).

**Errors:** `409 request_not_pending`.

### H.8 Route 280 — GET `/v1/admin/partner-venues`

The organizer's "Your partner venues" cards with their KPIs. It also feeds `orgPage` "Where we play" and the `partnerVenueCount` of § I.9.

**Access:** owner, admin. **Gated:** no.

**Response 200:**

```json
{
  "kpis": { "partnerVenues": 6, "pending": 1, "eventsAtPartners": 31, "approvalRate": 0.86 },
  "items": [ {
    "venue": { "id": "uuid", "name": "Studio Neuf", "venueType": "club", "area": "Paris 11e", "city": "Paris", "capacity": 450, "coverImageUrl": "string | null", "logoUrl": null },
    "eventsCount": 14, "guestsCount": 6120, "nextEventAt": "2026-12-12T22:00:00.000Z", "hasPendingRequest": false
  } ]
}
```

- A **partner venue** is a venue with at least one `approved` request from the caller ("Approved at least once").
- `kpis`:
  - `pending` = the caller's outgoing `pending` requests;
  - `eventsAtPartners` = the caller's non-cancelled events at partner venues with approved requests, all time;
  - `approvalRate` = approved ÷ (approved + declined), `null` when that is 0.
- Per venue:
  - `eventsCount`: the caller's events there;
  - `guestsCount`: checked-in tickets at those events;
  - `nextEventAt`: the next one, or `null` ("No date yet").
- Sort: `nextEventAt` asc, nulls last, then name.
- Venues with only a pending request are not listed here (they are in 275). `hasPendingRequest` flags a partner venue that has another pending request.

### H.9 Route 281 — GET `/v1/admin/places-used`

"Other places you've used": off-platform places from the caller's events (`venueId: null`, Phase 4 § R.3).

**Access:** owner, admin. **Gated:** no.

**Response 200:**

```json
{ "items": [ { "venueName": "Les Berges Est", "addressLine1": "Quai de la Rapée", "city": "Paris", "area": "Paris 12e", "googlePlaceId": "ChIJ…", "location": { "lat": 48.84, "lng": 2.37 }, "eventsCount": 2, "lastUsedAt": "2026-09-12T20:00:00.000Z" } ] }
```

Places are grouped by `googlePlaceId`, else by normalised `venueName + city`, newest first. Cancelled events are not counted. The form can reuse an item to prefill "Another place".

### H.10 Cross-partner access after approval

Today the door and music routes are scoped to the event's own partner. With `useVenueDoorTeam: true` on an approved request, the venue partner's team can work the event.

- Members of the venue partner with `entry` and `eventAccess = all` (plus its owners and admins) may call 182–185 and the other door routes of § K for that event, while sending their own `X-Organizer-Id` (§ A.2).
- With `music` instead, they may call 176–181 (vote lists, venue code) and read 108 for that event.
- They never see money: no route 77/90/95 revenue for the guest event. Route 76 is read-only for them (`canEdit: false`).
- They are offered as staff candidates (route 274, `fromHostingVenue: true`).
- Access ends when the request leaves `approved` or the event ends + 24 h.

With `useVenueDoorTeam: false`, only the host's team works the event. The venue partner still sees it in its lists (§ G.3) with check-in counts.

### H.11 EXT route 128 / phase 4 § D.1 — venue search in the request panel

The panel searches GooSwing venues with route 128 (`GET /v1/venues?q=`, JWT, live). Results show "Rooftop bar · Paris 8e · 300 guests".
- Add `capacity` (int \| null) to the Phase 4 § D.1 `Venue` shape.
- Add the param `hostable=true`, which leaves out the caller's own venues and inactive venues.

### H.12 Background job

| Job | Schedule | Effect |
|---|---|---|
| Hosting request expiry | every 15 min | `pending` requests whose `startsAt <= now` → `expired` (+ event `venue_to_choose`). Approved requests without an event, 24 h after `endsAt` → `expired`. **Notifies:** `hosting_request.expired` (both sides) |

## I. Venues and the organizer page

Screens:
- venue partner: `venues` (list + add), `venue` (workspace view of one venue page), `venueEdit`;
- organizer partner: `orgPage` (workspace view of the public organizer page), `orgPageEdit`.

The public pages themselves (web venue, web organizer) are in **§ C**. This section lists the fields they must also return (§ I.11).

**Access, all of § I unless a route says otherwise:** owner, admin. Deactivate / reactivate: **owner only** (`403 forbidden_permission`, `details.required: "owner"`).

**Gated:** no. A pending partner fills in its venue page before verification (`newVenue`).

### I.1 Shape — AdminVenue (EXT routes 81 / 83)

Phase 3 fields and phase 4 § L.2 fields stay. Full item:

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

New fields:

| Field | Type | Notes |
|---|---|---|
| `minAge` | `18 \| 21 \| null` | `null` = all ages |
| `entryPolicy` | `paid_on_event_nights \| depends_on_event \| free` | "Entry" select. `freeAccess` becomes read-only and derived (`= entryPolicy == free`) |
| `coverImageUrl` | string \| null | now stored on the venue and writable. Read fallback on the owner's cover (Phase 4 § R.2) |
| `area` | string \| null | Phase 4 § L.2, now shown ("Paris 11e") |
| `entranceNote` | string \| null | ≤ 200. "Entrance notes" |
| `email` | string \| null | public email |
| `tiktokHandle`, `facebookHandle`, `snapchatHandle`, `youtubeHandle`, `twitterHandle` | string \| null | handles without `@` or URL, same rules as the organizer's (route 67) |
| `tags` | `[Tag]` | the venue's own tags (§ I.10). `partyTypes` / `musicStyles` of the public Phase 4 § D.1 shape are derived from them |
| `openingExceptions` | array | § I.3 |
| `openNow`, `closesAt`, `opensAt` | bool, ISO \| null | computed as phase 4 § D.1, with the § I.3 rules. `opensAt` = the next opening when closed ("Opens at 18:00"), `null` if unknown |
| `refundPolicy` | RefundPolicy \| null | § G.5b. Default for the venue's own events. `null` = use the partner's `defaultRefundPolicy` |
| `customPolicies` | `[{title, description}]` | house rules (same shape as the organizer's) |
| `google`, `externalRatings` | object, array | § I.6 |
| `rating` | `{average, count}` \| null | GooSwing **venue** reviews (route 89 stats) |
| `followerCount` | int | the **venue's** followers (routes 133–135), not the organizer's |
| `upcomingEventsCount` | int | own events plus approved guest events, `status` ∈ `scheduled, published, live` |
| `verificationStatus`, `verifiedAt` | enum, ISO \| null | per-venue verification, read-only. Values and the review flow are in § E. A new venue starts `pending` |
| `isActive`, `deactivatedAt` | bool, ISO \| null | § I.4 |

`venueType` gains `jazz_bar` (design category "Jazz bar"). The app groups it under Bars on the map (see § B).

### I.2 EXT routes 81 / 83 — read

- **81** GET `/v1/admin/venues`: items are AdminVenue. It keeps `view=select` (`id, name, city`, plus `isActive`). New param `includeInactive` (default `true` in the workspace list, which shows an "Inactive" badge). For an organizer partner the list is `[]`.
- **83** GET `/v1/admin/venues/:id`: one AdminVenue.
- **Access:**
  - owner, admin;
  - members get `view=select` only (for pickers);
  - the live role list (`admin` only) must follow § A.3.

### I.3 EXT routes 82 / 84 — create / update a venue

New writable fields (82 and 84). Everything in § I.1 is writable except the read-only fields:
- `openNow`, `closesAt`, `opensAt`;
- `google`, `externalRatings`, `rating`;
- `followerCount`, `upcomingEventsCount`;
- `verificationStatus`, `verifiedAt`;
- `isActive`, `deactivatedAt`;
- `freeAccess`, `createdAt`.

| Field | Rules |
|---|---|
| `tagIds` | uuid[], authoritative (replace-all). Tags of type `category`, `party_type`, `music_style`, `extra_service` (§ I.10). Unknown id → `422 validation_failed` |
| `priceLevel` | integer 1..4 (was 1..3; the design shows € to €€€€, decision B31). Existing values are kept. The app and the public site show 1..4 |
| `openingHours` | phase 4 § D.1 rules (day 0..6, `HH:MM`, `closes < opens` = after midnight, several per day allowed). A closed day = no entry |
| `openingExceptions` | authoritative list, ≤ 60 items. Each: `date` (local `YYYY-MM-DD`, today or later; past ones are dropped from reads 7 days after the date), `closedAllDay` (bool), `opens` / `closes` (`HH:MM`, required when `closedAllDay` is false), `reason` (≤ 80, shown to guests). One per date (`422 validation_failed`, `details.reason: "duplicate_date"`) |
| `refundPolicy` | RefundPolicy \| null (§ G.5b) |
| `customPolicies` | ≤ 20 rows; `title` ≤ 60 required, `description` ≤ 500 |
| `minAge`, `entryPolicy`, `entranceNote`, `email`, social handles, `coverImageUrl`, `logoUrl`, `area` | as § I.1 |
| `venueType` | § D.1 enum + `jazz_bar` |

**Rules:**
- **82 create:**
  - only venue partners (Phase 4 § R.2, live);
  - the "+ Add a venue" modal sends `name`, `venueType`, `capacity`, and the address picked with our Google proxy (`addressLine1`, `city`, `postalCode`, `countryCode`, `lat`, `lng`, `googlePlaceId`);
  - `lat`/`lng` may be `null`: the venue is then left off the map until set;
  - the new venue starts `verificationStatus: pending`.
- **Re-check:** on 84, a change of `name`, `addressLine1`, `postalCode` or `city` on a `verified` venue sets `verificationStatus: in_review` (the "quick re-check"; the flow is in § E). The venue stays public and selling during the re-check. The response carries the new status.
- **`openNow` with exceptions and events:**
  1. a live event at the venue (`hasEventNow`) → open, `closesAt` = that event's `endsAt` ("Event nights override these hours");
  2. else today's `openingExceptions` entry, if any;
  3. else `openingHours`.
- **Google sync:** a sync never overwrites `openingHours` once the partner has edited them by hand (§ I.6).
- **Inactive venue:** 84 is allowed, so the partner can fix the page before reactivating.

### I.4 Routes 282 / 283 — deactivate / reactivate a venue

#### Route 282 — POST `/v1/admin/venues/:id/deactivate`

"Type 'Studio Neuf' to confirm". "Hides the page and stops new bookings. Existing tickets stay valid."

**Access:** **owner** of the venue's partner. **Gated:** no.

**Request:** `{ "confirmName": "Studio Neuf" }`. It must equal the venue name, trimmed and case-insensitive, else `422 confirm_name_mismatch`.

**Response 200:** AdminVenue (`isActive: false`, `deactivatedAt`).

**Server behaviour:**
- The venue leaves every public read: lists, map, search. The public venue page answers `404 not_found`.
- Upcoming events at the venue, own and guest events alike, stop selling (`displayStatus: not_on_sale`; 145 → `422 sales_paused`, `details.reason: "venue_inactive"`). They are not cancelled, and existing tickets, the door and check-in keep working.
- New events and hosting requests for the venue are refused (`422 venue_inactive`). Pending incoming hosting requests → `declined` with `reason: other`.
- **Notifies:** `venue.deactivated` (hosts of approved guest events at the venue).

**Errors:** `409 invalid_state` (already inactive).

#### Route 283 — POST `/v1/admin/venues/:id/reactivate`

**Access:** owner. **Gated:** no.

**Request:** no body. **Response 200:** AdminVenue (`isActive: true`).

Reverses the effects above, except declined requests, which stay declined. The design has no reactivate button yet (see § B).

Route 85 DELETE stays as is (refused with `409` when events use the venue).

### I.5 Venue gallery (per venue), gallery order, upload kinds

Phase 4 § L.3 used the organizer gallery as "the venue's photos". A venue partner with several venues needs one gallery per venue.

#### Route 284 — GET `/v1/admin/venues/:id/gallery`

**Access:** owner, admin.

**Response 200:**

```json
{ "items": [ { "id": "uuid", "url": "string", "mediaType": "image", "thumbnailUrl": null, "durationSec": null, "caption": null, "sortOrder": 0 } ] }
```

#### Route 285 — POST `/v1/admin/venues/:id/gallery`

**Access:** owner, admin.

**Request:** `{ "url": "string", "mediaType": "image | video", "caption": "string | null" }`. The `url` comes from route 115.

**Response 201:** the item, appended last.

**Limits:** ≤ 30 items per venue (`422 gallery_full`).

#### Route 286 — DELETE `/v1/admin/venues/:id/gallery/:itemId`

**Access:** owner, admin. **204.**

#### Route 287 — PUT `/v1/admin/venues/:id/gallery/order`

Drag to reorder.

**Request:** `{ "itemIds": ["uuid", "uuid"] }`. It must list every item of the gallery exactly once, else `422 validation_failed`.

**Response 200:** the reordered list.

#### Route 288 — PUT `/v1/admin/organizer/gallery/order`

The same for the organizer gallery (routes 68–70), used by `orgPageEdit`. **Access:** owner, admin. Same body and rules.

**Rules:**
- **Public venue media (route 132 and the § C venue page):**
  - source = the venue gallery, then gallery items of past events at the venue;
  - when the venue gallery is empty, fall back on the owner's organizer gallery;
  - migration: for venue partners with exactly one venue, copy the organizer gallery into that venue's gallery once.
- **Profile highlights:** the venue gallery also feeds the app's profile highlights ("These also feed your profile highlights in the app"). Same source as route 132.

**EXT route 115** POST `/v1/admin/uploads`, new `kind` values:
- `venueLogo` and `venueCover`: images only, ≤ 5 MB;
- `venueGallery`: images ≤ 5 MB, videos mp4/mov/webm. The video limit must match the existing `organizerVideo` limit (design says 50 MB, phase 4 § L.3 says 100 MB, see § B);
- videos return `thumbnailUrl` and `durationSec`.

### I.6 Google Business Profile and external ratings

`venueEdit` › Contact: "connected · Hours, photos and Google rating sync every day. Last sync 2 h ago", Sync now ("2 new reviews"), Disconnect.

The Google calls are made **server-side by Odoo** (or by our Google proxy on Odoo's behalf, see § B), because the sync is a daily job.

#### Route 289 — PUT `/v1/admin/venues/:id/google`

Connect.

**Access:** owner, admin. **Gated:** no.

**Request:** `{ "googlePlaceId": "ChIJ…" }`

**Response 200:** `{ "googlePlaceId": "ChIJ…", "connected": true, "syncedAt": "ISO", "externalRatings": [ … ], "newReviews": 0 }`

**Rules:**
- The server checks the place exists (`422 google_place_not_found`) and runs a first sync at once.
- One Google place cannot be connected to two GooSwing venues (`409 google_place_in_use`).
- Replacing an existing connection is allowed.

#### Route 290 — POST `/v1/admin/venues/:id/google/sync`

"Sync now".

**Access:** owner, admin.

**Response 200:** `{ "syncedAt": "ISO", "newReviews": 2, "externalRatings": [ … ], "hoursUpdated": false }`

**Errors:**
- `409 google_not_connected`;
- `429 rate_limited` (once per 10 min per venue);
- `502 google_sync_failed` (`google.lastSyncStatus = "failed"`, the previous values are kept).

#### Route 291 — DELETE `/v1/admin/venues/:id/google`

Disconnect. **Access:** owner, admin. **204.**

Clears `google.connected` and removes the `google` entry from `externalRatings`. `googlePlaceId` itself is kept: it still de-duplicates the venue on the map (§ D.1).

**What a sync stores:**
- `externalRatings[source=google]` `{average, count, syncedAt}`;
- `newReviews` = the increase in `count` since the last sync;
- opening hours: copied into `openingHours` only while the venue's hours were never edited by hand (the server tracks `openingHoursSource: google | manual`; any 84 write of `openingHours` sets `manual`). `hoursUpdated` tells whether they changed;
- photos: not imported (Google terms; see § B).

**Tripadvisor:** there is no connect flow in the design. `externalRatings` accepts `source: tripadvisor`, set by GooSwing staff only (back office), and shown read-only.

**Shape — ExternalRating:** `{ "source": "google | tripadvisor", "average": 4.5, "count": 1180, "syncedAt": "ISO" }`.

**Job:** Google sync, daily, for every connected and active venue.

### I.7 EXT route 86 — GET `/v1/admin/venues/:id/stats`

Venue header stats: EVENTS, GUESTS, RATING, FOLLOWERS, PAGE VISITS, and the team line.

| Field | Type | Notes |
|---|---|---|
| `eventCount` | int | existing. All events at the venue (own + approved guest), excluding drafts and cancelled |
| `upcomingEventsCount` | int | new ("9 upcoming") |
| `totalAttendees` | int | existing. Checked-in tickets, all time |
| `rating` | `{average, count}` \| null | new. GooSwing venue reviews (route 89). Replaces `reviewScore` / `reviewCount` (event reviews), which stay for old builds |
| `ratingSources` | `[{source, average, count}]` | new. `goswing` + `externalRatings` ("GooSwing 4.7 · 312, Google 4.5 · 1 180, Tripadvisor 4.0 · 96") |
| `ratingAll` | `{average, count}` | new. The headline "4.7 · 1 588 reviews": all sources, weighted by count |
| `followerCount` | int | existing. Now the **venue's** followers (routes 133–135) |
| `followerGrowthPct30d` | number \| null | new. (followers now − followers 30 days ago) ÷ followers 30 days ago × 100, 1 decimal. `null` without history |
| `pageViews30d` | int \| null | new. Venue page views (app + web) over the last 30 days. Counting comes from § O; `null` until it exists |
| `teamMemberCount` | int | new. Active members whose `eventAccess` is `all`, plus owners ("6 members") |
| `staffOnTonightCount` | int | new. Distinct people in `staff[]` (§ G.17) of events at this venue running tonight ("2 door staff on tonight") |

No per-venue team scope is added: the team model stays partner-wide with per-event access (§ A.3; see § B).

### I.8 EXT route 87 — GET `/v1/admin/venues/:id/events`

Venue page "LIVE NOW / COMING UP / PAST". Per item, add:
- `displayStatus`;
- `ticketsSold`, `capacity`;
- `checkedInCount`;
- `reviewScore`;
- `organizerId`, `organizerName`;
- `isGuestEvent`, `canEdit`;
- `revenueCents` (`null` on guest events).

Guest events with an approved request are included (Phase 4 § R.3). Drafts are included for own events only.

### I.9 Organizer page: EXT routes 66 / 67, and routes 292–294

**EXT route 66 / 67 — GET / PATCH `/v1/admin/organizer`.**

**Access:** owner, admin. Reading the name and logo for members comes through § D's memberships, not 66.

New fields (read on 66, writable on 67 unless marked):

| Field | Type | Rules |
|---|---|---|
| `partnerType` | `venue \| organizer` | read-only (Phase 4 § R.1) |
| `organizerType` | `collective \| promoter \| artist \| label \| festival \| association \| student_union \| brand \| other \| null` | "Type" select (Collective / Promoter / Artist label / Festival / Association / Brand). Onboarding also offers Artist / DJ, Student union and Other (§ D.6), so the enum is the union of both lists |
| `otherCities` | string[] | ≤ 10, each ≤ 60, no duplicate of `city`. "Guests in these cities see your events first": discovery ranking uses `city` + `otherCities` (→ § C) |
| `audienceMinAge` | `18 \| 21 \| null` | "Usual audience age" |
| `soundcloudHandle` | string \| null | shown on `orgPage`. The edit form needs a field for it (see § B) |
| `residentArtistIds` | uuid[] | ≤ 20, artist ids from route 172 (write). Read as `residentArtists: [{id, name, avatarUrl}]`. Adjacent to line-up, so P3 |
| `defaultRefundPolicy` | RefundPolicy \| null | § G.5b. "Default rules": the default for the partner's events. The old string fields `refundPolicy` / `cancellationPolicy` stay readable. On write, a client sending only the old strings keeps working, and the server mirrors `defaultRefundPolicy.details` into `refundPolicy` |
| `customPolicies` | existing | house rules, unchanged |
| `verifiedAt` | ISO \| null | read-only |
| `verificationStatus` | enum | read-only (§ E) |
| `isActive`, `deactivatedAt` | bool, ISO \| null | read-only (route 293) |

**Re-check:** renaming a `verified` organizer sets `verificationStatus: in_review`, as for venues (§ I.3).

#### Route 292 — GET `/v1/admin/organizer/stats`

`orgPage` header and stats.

**Access:** owner, admin. **Gated:** no.

**Response 200:**

```json
{
  "eventCount": 43, "upcomingEventsCount": 5, "totalAttendees": 9860,
  "rating": { "average": 4.8, "count": 540 },
  "followerCount": 8920, "followerGrowthPct30d": 3.1, "pageViews30d": 6140,
  "partnerVenueCount": 6, "teamMemberCount": 5, "eventsSinceYear": 2021
}
```

- `rating`: organizer reviews (phase 4 § I.3, `/v1/organizers/:id/reviews`).
- `partnerVenueCount` = route 280 `kpis.partnerVenues`.
- `eventsSinceYear` = `establishedYear`, else the year of the first event.
- `pageViews30d`: from § O, `null` until it exists.

Replying to organizer reviews is not in this section (→ reviews section; inventory § 7 lists it MISSING).

#### Route 293 — POST `/v1/admin/organizer/deactivate`

"Type 'Nuit Blanche Collective' to confirm". "Hides the page and stops new bookings. Existing tickets stay valid."

**Access:** **owner**. **Gated:** no.

**Request:** `{ "confirmName": "Nuit Blanche Collective" }` (`422 confirm_name_mismatch` otherwise).

**Response 200:** `{ "isActive": false, "deactivatedAt": "ISO" }`.

**Server behaviour:**
- The organizer page leaves public reads (`404`).
- Every upcoming event of the partner stops selling (as § I.4) and leaves public lists, but stays readable by id for ticket holders.
- For a venue partner, all its venues are deactivated too (§ I.4 effects).
- Outgoing pending hosting requests → `withdrawn`.
- The workspace stays usable: door, bookings, finance.
- **Notifies:** `partner.deactivated` (hosting venues of approved requests).

#### Route 294 — POST `/v1/admin/organizer/reactivate`

**Access:** owner.

Reverses the effects. Venues deactivated by 293 are reactivated; venues deactivated one by one before it stay inactive. Withdrawn requests stay withdrawn.

### I.10 Tags (venue tags, organizer tags, `audience` type)

- **New tag type `audience`** (organizer "Audience" group: Students, Afterwork crowd, LGBTQ+ friendly, International).
  - EXT route 73 `GET /v1/admin/tags?type=audience`.
  - EXT route 74: custom tags may be created for `audience` (≤ 24 chars, like the others).
  - EXT route 127 `/v1/public/tags`: accepts `audience`.
  - Route 72 (organizer tags) accepts it.
  - Seed the 4 design values.
- **Venue tags** are written with `tagIds` on 82/84 (§ I.3) and read as `tags[]` on 81/83. Allowed types: `category`, `party_type`, `music_style`, `extra_service`. The design's "Venue types" chips (Nightclub, Bar, Live music, Rooftop, Lounge, Concert hall) map to `category` tags; `venueType` stays the single main category (see § B).
- **`amenities[]` (§ D.1, closed list) vs "Extra services" tags:** the server derives `amenities[]` from the venue's `extra_service` tags with a fixed mapping:
  - `cloakroom` → `cloakroom`;
  - `smoking-area` → `smoking_area`;
  - `step-free-access` → `accessible`;
  - `food` → `food`;
  - `vip-tables` → `vip_area`.
  Writing `amenities` directly stays possible for old clients (see § B).
- **Custom tags:** "Add your own" uses route 74 (live), max 24 chars.
- **Event tags:** the live bug "partyTypes empty on every event" (todo F3) must be fixed, see § Q.

### I.11 What the public pages must also return (→ § C)

So that "View as guest" matches the workspace:
- **Public venue** (§ C, and phase 4 § D.1 for the app):
  - `minAge`, `entryPolicy`, `entranceNote`, `email`, all social handles;
  - `openingExceptions` (next 30 days), `opensAt`;
  - `customPolicies`, `refundPolicy` (effective), `tags[]`;
  - `externalRatings`, `capacity`;
  - the venue gallery (§ I.5);
  - the § I.3 `openNow` rules;
  - inactive venues → `404`.
- **Public organizer:** `organizerType`, `otherCities`, `audienceMinAge`, `soundcloudHandle`, `residentArtists`, `defaultRefundPolicy`, and the `audience` tags. Inactive → `404`.

### I.12 Background jobs (venues)

| Job | Schedule | Effect |
|---|---|---|
| Google sync | daily | § I.6 |
| Opening exceptions cleanup | daily | drop exceptions older than 7 days |
| Follower snapshots | daily | store venue and organizer follower counts per day (for `followerGrowthPct30d`) |

---

## J. Bookings

Screens: Bookings list (`orders`, S_WsBookings), Booking detail (`order`, S_WsOrder). Both account types.
Not covered here: "Message in the app" (Inbox, excluded); event cancel & refund all guests (§ G.15, which reuses the refund engine of § J.6 / § P.9).

**Access for the whole section** (unless a route says otherwise): owner, admin. Read routes 90, 91 also: member with entry (events in eventAccess), because the door app opens a booking from a scan.
**Gated (§ A.4):** every route in J returns 403 `partner_not_verified` for a partner that is not verified (the sidebar shows these screens locked).
**Activity log:** decline, refund, manual booking, resend and check-in write an entry in the team activity log (§ F).

### J.0 Booking status model

Phase 4 reservation `status` is `awaitingPayment | pending | confirmed | checkedIn | expired | cancelled | refunded`. Phase 5 adds `declined` (partner refused a pending booking, § J.5). The design shows more states than that, so the server returns a derived **`displayStatus`** on every booking (list and detail) and the list filters on it. The client never derives it.

| `displayStatus` | Rule (first match wins) | Design label |
|---|---|---|
| `declined` | `status = declined` | Declined |
| `cancelled` | `status ∈ cancelled, expired` | Cancelled |
| `refunded` | every non-free ticket has `paymentStatus = refunded` | Refunded |
| `refundRequested` | an open refund request exists (§ P.9) | Refund asked |
| `pendingApproval` | `status = pending` | Pending approval |
| `awaitingPayment` | `status = awaitingPayment` | (not shown in the list by default) |
| `checkedIn` | every valid ticket checked in | Checked in |
| `partlyCheckedIn` | at least one, not all, valid tickets checked in | Checked in 2/6 |
| `partlyRefunded` | some money refunded (`refundedCents > 0`), booking still valid | Confirmed + "partly refunded" chip |
| `payAtVenue` | `paymentMode = payAtVenue` and at least one ticket `unpaid` | Pay at venue |
| `confirmed` | otherwise | Confirmed |

"Valid ticket" = ticket not `refunded`, `released` or cancelled.

List tabs (`tab` filter on route 90) map to `displayStatus`:

| `tab` | displayStatus included |
|---|---|
| `all` (default) | all except `awaitingPayment` |
| `confirmed` | `confirmed`, `partlyRefunded` |
| `checkedIn` | `checkedIn`, `partlyCheckedIn` |
| `payAtVenue` | `payAtVenue` |
| `refunds` | `refundRequested`, `refunded`, `partlyRefunded` |
| `cancelled` | `cancelled`, `declined` |
| `pendingApproval` | `pendingApproval` (the "Pending approval (n)" toggle) |

### Shape — AdminTicket

Used by route 91, 315, 185 (EXT § K.2), 321.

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

| Field | Type | Notes |
|---|---|---|
| `option` | enum | `single | duo | student | groupPack | comp`. The tier options (Duo, Student, Group pack) are defined in the event form section; `comp` = free ticket added by staff (§ J.4). |
| `groupSize` | int | Guests admitted by this one ticket (shared tickets "1 per group · up to N guests"); 1 otherwise. |
| `holderName` | string \| null | `null` = "Name not set" (guest has not named the friend's ticket yet). `nameSet` is the same information as a boolean. |
| `holderEmail` | string \| null | Only when the holder shared it (same privacy rule as § L.0). |
| `paidVia` | enum \| null | `online | door | null` (null when unpaid or free). |
| `doorMethod` | enum \| null | `cash | card_terminal` when `paidVia = door`. |
| `checkinMethod` | enum \| null | `qr | name | manual` (§ K.3). |
| `checkedInBy` | object \| null | Staff member who scanned (JWT user of route 182). |

### J.1 EXT route 90 — GET `/v1/admin/orders` (list)

The list needs search, multi filters, server paging and more row fields.

**New query parameters**

| Param | Type | Notes |
|---|---|---|
| `q` | string | Accent-insensitive search on buyer name, buyer email, `bookingRef`, ticket holder name. |
| `tab` | enum | See § J.0. Replaces the single raw `status` (keep `status` for the current admin site). |
| `ticketTypeIds` | csv of uuid | Any of these tiers. Pseudo-value `payAtVenue` = bookings with `paymentMode = payAtVenue`. |
| `sort` | enum | `newest` (default) `| oldest | amount_desc`. |
| `limit`, `cursor` | § A.1 | When `limit` is absent the route keeps returning the full array (the current admin site depends on it). With `limit`, cursor paging. |

Existing `eventId`, `from`, `to`, `paymentStatus` stay.

**Response** adds `nextCursor`, `hasMore` and `total` (count matching the filters, for "Showing 1–8 of N").

**New fields per item**

| Field | Type | Notes |
|---|---|---|
| `bookingRef` | string | "GS-9A36". Same value as the consumer routes (Phase 4 § H.1). |
| `displayStatus` | enum | § J.0 |
| `ticketsTotal` | int | Valid tickets in the booking |
| `ticketsCheckedIn` | int | For "Checked in 2/6" |
| `guestCount` | int | Σ `groupSize` of the tickets ("Yanis B. + 5 friends") |
| `isGroup` | bool | `guestCount > 1` and booked by one buyer |
| `createdBy` | enum | `guest | staff` |
| `isComp` | bool | Every ticket `option = comp` ("Team · comp") |
| `paymentMethod` | enum \| null | `card | apple_pay | google_pay | door_cash | door_card | payment_link | none` |
| `cardLastFour` | string \| null | "4242" when `paymentMethod = card` |
| `paymentLinkSent` | bool | Manual booking waiting for an online payment ("Payment link sent") |
| `refundedCents` | int | Σ refunds |
| `items[].option` | enum | as AdminTicket `option` (one line per tier + option) |

**Errors:** 400 `invalid_parameter` (unknown `tab`, bad cursor).

### J.2 Route 310 — GET `/v1/admin/orders/summary`

KPIs and tab counts of the Bookings header.

**Access:** owner, admin. **Gated:** yes.
**Query:** `eventId`, `from`, `to` (default: last 30 days on `orderedAt`), `ticketTypeIds`. Same meaning as route 90.

**Response 200**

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

**Rules**
- `ticketsIssued` counts valid tickets (§ J.0) of non-cancelled bookings. `showUpRate = ticketsCheckedIn / ticketsIssued` over tickets of events that have **ended** (`null` when there are none), so upcoming events do not drag it down.
- `groupBookings` = bookings with `guestCount > 1`. `avgGroupSize` over those (1 decimal, `null` when 0).
- `tabCounts` ignore the `tab` filter (they label the tabs).

### J.3 EXT route 91 — GET `/v1/admin/orders/:id` (detail)

Add to the Phase 3 / Phase 4 detail:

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

| Field | Notes |
|---|---|
| `event.isPartnerVenue` | true when the event is hosted by an organizer at a venue it does not own ("Studio Neuf (partner venue)"). |
| `buyer.guestId` | Link to the Guests CRM profile (§ L). `null` for a caller without Guests access (member with entry). |
| `buyer.phoneMasked` | Server-side masking, only the last 2 digits visible. The full phone is never returned on admin routes. |
| `buyer.visitCount`, `followsPartner` | "4th night with you · follows Studio Neuf". Same numbers as the guest profile (§ L.3). |
| `channel` | `app_ios | app_android | web | staff` (captured at booking, § O.4). |
| `source` | Booking source (§ O.4) or `null` for old bookings. |
| `payment.providerChargeRef` | Provider charge id, masked to the last 3 characters. |
| `payment.refundableUntil` | `doorsOpenAt` (else `startsAt`) minus the event's `effectiveRefundPolicy.windowHours` (§ G.5b). `null` when the window is `null`. Equal to the booking time or earlier when the policy is "no refunds" (`windowHours = 0` still gives doors-open; the UI shows "No refunds" for `kind = none`). |
| `money.processingFeeCents` | Card processing fee of the provider for this booking (partner pays it in the design). |
| `money.commissionCents` | GooSwing commission taken from the partner on this booking (fee model decision, § P.0). |
| `money.partnerNetCents` | `subtotalCents − processingFeeCents − commissionCents − refundedCents` (guest service fee goes to GooSwing). |
| `timeline[].type` | `created | payment_succeeded | payment_failed | approved | declined | tickets_shared | holder_named | checked_in | checkin_undone | door_payment | refund_requested | refunded | refund_request_declined | tickets_resent | cancelled | released`. Written by the server on each state change; newest first. |

### J.4 Route 311 — POST `/v1/admin/orders` (manual booking)

"+ Add a booking": staff add a guest (guest list, comp, phone booking, booking paid later by link).

**Access:** owner, admin. **Gated:** yes. `Idempotency-Key` required.

**Request**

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

| Field | Rules |
|---|---|
| `option` | `single | duo | student | groupPack | comp`. Must be offered by the tier (§ G.8), else 422 `option_not_available`. `comp` forces a free ticket. |
| `quantity` | 1..6 (design). For a shared tier ("1 per group · up to N guests") `quantity` counts tickets, each admitting `groupSize`. Also ≤ the event `maxTicketsPerOrder`. |
| `guest.name` | required, 1..80 chars. `email` or `phone` required when `paymentMode = paymentLink` or `sendTicketEmail = true`. |
| `paymentMode` | `paymentLink | payAtVenue | free`. `payAtVenue` only when the event has `payAtVenueEnabled` (422 `pay_at_venue_disabled`). `free` turns every ticket into `option = comp`, price 0. |
| `sendTicketEmail` | Sends the tickets (or the payment link) to `guest.email`. |

**Behaviour**
- Takes seats like a normal reservation; ignores the tier sales window (staff may add after sales close) but not capacity: 422 `sold_out`. A disabled tier (sold out, "opens after Phase 2") → 422 `ticket_type_unavailable` with `details.reason`.
- Ignores the event approval mode: staff bookings are `confirmed` at once (`free`, `payAtVenue`) or `awaitingPayment` (`paymentLink`).
- `paymentLink`: the server creates a provider payment link for the booking (Stripe Payment Link / Checkout Session, `expiresAt` = event start). Paid via webhook (route 150) → tickets `paid`, booking `confirmed`. Requires the partner payout account to be active (422 `payouts_not_set_up`, § P.6) and the provider to be live (422 `provider_unavailable`).
- Booking `createdBy = staff`, `channel = staff`, `source = staff`. Guest profile (§ L) matched or created by email/phone.
- Refuses a banned guest: 403 `guest_banned` (§ L.6).

**Test mode (§ A.9):** `paymentLink` returns `422 payments_disabled`; `paymentLinkUrl` is always `null`.

**Response 201:** the § J.3 detail, plus `paymentLinkUrl` (string | null).

**Notifies:** `booking.created` (partner feed, not for comps); guest email `guest.tickets_issued` or `guest.payment_link` when `sendTicketEmail`.
**Errors:** 404 event/tier, 422 `sold_out`, 422 `ticket_type_unavailable`, 422 `option_not_available`, 422 `pay_at_venue_disabled`, 422 `max_per_order`, 422 `payouts_not_set_up`, 422 `provider_unavailable`, 403 `guest_banned`, 409 `event_ended`.

### J.5 Route 312 — POST `/v1/admin/orders/:id/decline`

Decline a booking waiting for manual approval. (Approve stays route 92 `{status: "confirmed"}`.)

**Access:** owner, admin. **Gated:** yes.

**Request** `{ "reason": "event_full", "message": "string | null" }`
`reason` ∈ `event_full | guest_list_closed | group_too_large | other`; `message` ≤ 500 chars, sent to the guest.

**Behaviour:** only when `status = pending` (else 409 `invalid_state` with `details.status`). Sets `status = declined`, frees the seats, refunds in full every paid ticket through the refund engine (§ J.6, reason `declined`, guest service fee **included** since the guest got nothing), releases unpaid tickets.
**Response 200:** § J.3 detail.
**Notifies:** guest `guest.booking_declined` (push + email with reason label and message).
**EXT route 92:** approving (`pending → confirmed`) now notifies the guest `guest.booking_approved`. 92 keeps refusing `declined` (use 312).

### Shape — RefundRecord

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

`kind` ∈ `full | tickets | partial`; `reason` ∈ `guest_request | event_changed | duplicate | declined | event_cancelled | ban | dispute | other`; `method` ∈ `original_payment | cash | none` (`none` = unpaid tickets just cancelled); `status` ∈ `pending | succeeded | failed`.

### J.6 Route 313 — POST `/v1/admin/orders/:id/refunds`

Refund modal of the booking detail (full or partial), also used by the Finance refund requests (§ P.9) and by decline / ban / event cancel internally. This is **the refund engine**: one implementation for every refund.

**Access:** owner, admin. **Gated:** yes. `Idempotency-Key` required.

**Request**

```json
{ "kind": "tickets", "ticketIds": ["uuid"], "amountCents": null, "reason": "guest_request", "note": "string | null", "notifyGuest": true }
```

| `kind` | Effect |
|---|---|
| `full` | Every valid ticket refunded and voided. Amount = Σ charged prices still refundable. |
| `tickets` | Listed tickets refunded and voided. Amount = Σ their charged prices; an optional `amountCents` lower than that refunds less (tickets still voided). |
| `partial` | Goodwill amount `amountCents` (required, > 0). **Tickets stay valid.** |

**Rules**
- Amount cap: Σ paid − Σ already refunded (422 `amount_too_high` with `details.maxCents`). Guest service fee is **not** refunded (design: "fees are not returned") except for `reason ∈ declined, event_cancelled` (decision in § B).
- Money routing per paid ticket: paid online or by door card → provider refund to the original payment method; paid at the door in cash → recorded as `method: cash` (the venue hands cash back; shows in door reconciliation, § P.11); unpaid / free → `method: none`, ticket voided.
- Voided tickets: `paymentStatus = refunded` (or `released` if unpaid), seat back to stock; route 182 then answers 410 with `details.reason: "refunded"`.
- Booking `status` becomes `refunded` when no valid ticket is left. Ledger: a `refund` line (Shape LedgerLine, § P) per refund; commission on refunded online sales is reversed; provider processing fee is not returned by the provider and stays as a fee line (decision in § B).
- With separate charges and transfers (§ P.0) a refund after the transfer to the partner reverses that much of the transfer; if the partner balance is short the amount becomes "owed" and is netted (§ P.15).
- An open refund request on the booking is closed as `approved` by this call.
- **Test mode (§ A.9):** every refund uses `method: "none"`, is `succeeded` at once and writes no ledger line; tickets are voided as above.
- Provider refunds are async: `status: pending` until webhook `charge.refunded` / `refund.updated` (route 150) → `succeeded | failed`. Failed → notification `refund.failed` to the partner.

**Response 201:** `RefundRecord` + the updated `displayStatus`.
**Notifies:** guest `guest.refunded` when `notifyGuest` (amount, tickets, note); partner `refund.failed` on failure.
**Errors:** 404, 409 `invalid_state` (booking cancelled/declined with nothing to refund), 422 `amount_too_high`, 422 `ticket_not_in_booking`, 422 `ticket_already_refunded`, 422 `provider_unavailable` (online payment and provider not live).

### J.7 Route 314 — POST `/v1/admin/orders/:id/resend-tickets`

**Access:** owner, admin. **Gated:** yes.
**Request** `{ "ticketIds": ["uuid"] }` (optional; default every valid ticket). Sends the ticket email (QR) again to each ticket's holder email, or the buyer's when the holder has none. Unpaid pay-at-venue tickets are included (they carry a QR, Phase 4 § H.1).
**Rate limit:** 3 calls per booking per hour → 429 `rate_limited`.
**Response 202** `{ "sentTo": ["yanis@example.com"] }` (masked if the email is not shared with the partner).
**Notifies:** guest `guest.tickets_issued`. Timeline entry `tickets_resent`.
**Errors:** 404, 409 `invalid_state` (no valid ticket), 422 `no_email` (nobody to send to).

### J.8 Route 315 — POST `/v1/admin/checkins/batch`

"Check in all (N)" on the booking detail and the group check-in modal at the door.

**Access:** owner, admin, member with entry (events in eventAccess). **Gated:** yes.

**Request**

```json
{ "eventId": "uuid", "ticketIds": ["uuid", "uuid"], "conditionChecked": true, "method": "name" }
```

**Behaviour:** runs the route 182 logic for each ticket (same checks, same scan-log rows, § K.3), in one transaction per ticket (one failure does not block the others). `conditionChecked` is required `true` when any ticket's tier has an entry condition (timed entry, student ID, duo) → else 422 `condition_not_confirmed`. `method` defaults to `name`.

**Response 200**

```json
{
  "results": [
    { "ticketId": "uuid", "result": "checked_in", "checkinId": "uuid", "checkedInAt": "ISO", "error": null },
    { "ticketId": "uuid", "result": "error", "checkinId": null, "checkedInAt": null, "error": { "code": "already_checked_in", "checkedInAt": "ISO" } }
  ],
  "reservation": { "id": "uuid", "ticketsTotal": 6, "ticketsCheckedIn": 4 }
}
```

`result` per ticket ∈ `checked_in | payment_due | banned | error` (same meanings as route 182, § K.3). Max 20 tickets (422 `too_many`). All tickets must belong to `eventId` (else that item → `error.code = wrong_event`).

### J.9 Export — kind `bookings` (§ A.5)

`POST /v1/admin/exports { "kind": "bookings", "format": "csv | xlsx", "filters": { "eventId", "from", "to", "tab", "ticketTypeIds", "q" }, "columns": [...] }`
Columns (default all): `bookingRef, guestName, guestEmail, eventTitle, eventStartsAt, tickets` ("2 × Entry + 2 drinks · Duo"), `amountCents` (formatted as money in the file), `currency, paymentMethod, displayStatus, orderedAt, checkedInAt` (first check-in of the booking). Period presets of the modal (Last 30 days, This month, Last month, All time) are sent as `from`/`to`. Access as route 90 (owner, admin). Guest emails not shared with the partner stay empty.

---

## K. Check-in and door

Screen: Check-in & door (`checkin`, S_WsAttendees). The scanning itself happens in the mobile door app with the same routes.
**Access for the whole section** (unless a route says otherwise): owner, admin, member with entry (events in eventAccess).
**Gated:** yes for every route (403 `partner_not_verified`).
**Live:** the guest list, door summary, scan log and door stats are polled every 5–10 s while the screen is open. Routes 185, 316, 317, 318 and 321 must return `ETag` and answer `304` to `If-None-Match` (Phase 4 § A.5 model).

Uses (live, unchanged): 183 DELETE `/v1/admin/checkins/:checkinId` (undo; must also write a scan-log row `undone`), 180 GET `/v1/admin/events/:id/venue-code`, 181 POST `/v1/admin/events/:id/venue-code/rotate` (QR on screen / poster; access: owner, admin, member with music; the poster PDF is generated by the website). Venue code rotation stays the Phase 4 job.

### K.1 EXT route 94 — GET `/v1/admin/attendees/checkin-summary` ("Check-ins by event" card)

Route 94 counts **reservations**; the design counts **tickets**. Add per item:

| Field | Type | Notes |
|---|---|---|
| `startsAt`, `doorsOpenAt` | ISO | |
| `heroImageUrl` | string \| null | |
| `ticketsSold` | int | Valid tickets (§ J.0) |
| `ticketsCheckedIn` | int | |
| `capacity` | int \| null | Σ tier capacities, `null` if any tier is unlimited |

New query `from`, `to` (events overlapping the window, Phase 4 § A.3) and `liveAt`, so the card lists tonight + the next events.

### K.2 EXT route 185 — GET `/v1/admin/events/:id/guests` (door guest list)

**New query parameters:** `ticketTypeIds` (csv), `status` adds `guest_list` (tiers flagged as guest list / free list) and `cancelled` (refunded, released, cancelled tickets; hidden from the other statuses). `q` also matches the holder and buyer **email**.

**`status` values (final, 1.35.0):** `checkedIn | notCheckedIn | paid | unpaid | free | released | refunded | guest_list | cancelled`. Accepted aliases: `checked_in`, `not_checked_in`, `guestList`. Any other value returns `400 invalid_parameter` with `details.field = "status"`.

**Items** become `AdminTicket` (§ J) plus:

| Field | Type | Notes |
|---|---|---|
| `reservationId`, `bookingRef` | | already there (follow-up A3) |
| `buyerName` | string | |
| `reservationTickets` | int | "Group · 3 tickets" |
| `reservationCheckedIn` | int | "2 of 3 in" |
| `flags` | string[] | `fast_track | check_student_id | duo_together | valid_before` |
| `validBefore` | ISO \| null | Timed-entry condition of the tier ("VALID BEFORE 00:30") |
| `isGuestList` | bool | Tier is a guest list |
| `isBanned` | bool | Holder or buyer banned by this partner (§ L.6). Visible to entry members too (door safety). |
| `guestId` | uuid \| null | Link "Open guest profile"; `null` for members without Guests access. |
| `currency` | string | Missing today (follow-up A9). |

**Response** adds `counts { all, checkedIn, notCheckedIn, unpaid, guestList, cancelled }` computed without the `status` filter (chip counts), and `total`.
Tier flags (`fast_track`, student/duo options, `validBefore`) are tier fields from the event form section; this route only reads them.

### K.3 EXT route 182 — POST `/v1/admin/checkins` (scan)

| Change | Detail |
|---|---|
| New input variant | `{ "eventId", "ticketId" }` — check in by name from the guest list (no code typed). |
| New input `method` | `qr | name | manual` (optional; default `qr` for `qrValue`, `manual` for `ticketCode`, `name` for `ticketId`). Stored on the check-in. |
| Staff | The check-in stores the JWT user as `checkedInBy`. |
| New `result: "banned"` | When the ticket holder (app user or holder email) or the buyer is banned by the event's partner (§ L.6) and the ban is active. **200**, ticket **not** checked in. Body adds `ban { until, reasonLabel }`. `reasonLabel` is the reason category ("Aggressive behaviour"), never the internal note. The door app shows "DO NOT LET IN · name · Banned until …". |
| Order of checks | unknown code → wrong event → voided (`410`, `details.reason: released | refunded | cancelled`) → banned → already checked in → payment due → checked in. |
| Scan log | **Every** attempt, including errors, writes one row in a scan log (`ticket_scan_attempts`): `at, eventId, result, ticketId|null, rawCode (truncated 64 chars), staffUserId, method, otherEventId|null`. Undo (183) writes `undone`. |

`result` ∈ `checked_in | payment_due | banned` (200); errors unchanged.

### K.4 EXT route 184 — POST `/v1/admin/tickets/:ticketId/collect-payment`

- Store `collectedByUserId` (JWT user) and `collectedAt`; the door payments tab and Finance reconciliation group by them.
- Refuse a door method switched off in Finance settings (§ P.8): 422 `door_method_disabled` with `details.method`.
- `card_terminal` with GooSwing Tap to Pay needs the provider: the ticket is marked paid only from the provider webhook (route 150) when the app took the card payment through Stripe Terminal; an external card terminal of the venue is recorded as `card_terminal` with `details.external: true` (decision in § B).
- Writes a scan-log row `paid_at_door` when `checkInAfterPayment = true`.

### K.5 Route 316 — GET `/v1/admin/events/:id/door-summary`

KPI row of the check-in screen.

**Response 200**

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

**Rules:** counts are tickets (§ J.0). `releaseAt` = pay-at-venue release time (Phase 4 § G.6). `isOpen` = now ≥ `doorsOpenAt` (else the UI shows "Doors not open yet"). `waitlistCount` = people on the event waitlist (`null` when the event has no waitlist; the waitlist itself is § G's). `ETag` required.

### K.6 Route 317 — GET `/v1/admin/events/:id/scan-log`

"Check-in log" tab. Cursor list, newest first. `ETag` required.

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

`result` ∈ `valid | paid_at_door | already_checked_in | wrong_event | invalid | released | refunded | banned | undone`. `invalid` = unknown code (no ticket fields). Query: `result` (csv), `staffUserId`.

### K.7 Route 318 — GET `/v1/admin/events/:id/door-stats`

"Door stats" tab (LIVE badge) and the Analytics deep dive "arrivals by hour".

**Query:** `bucketMin` ∈ 15, 30 (default), 60.

```json
{
  "arrivals": [ { "from": "2026-11-28T22:00:00.000Z", "count": 8 } ],
  "peak": { "from": "2026-11-28T23:30:00.000Z", "count": 31 },
  "byTicketType": [ { "ticketTypeId": "uuid", "name": "Entry before 00:30", "checkedIn": 38, "sold": 60, "capacity": 60, "soldOut": true } ],
  "showUpRate": 0.54
}
```

Buckets span `doorsOpenAt` (or `startsAt`) to `endsAt`, in UTC (the client labels them in local time). Counts are first check-ins per ticket (undone check-ins removed). `showUpRate = checkedIn / ticketsSold`. `ETag` required.

### K.8 Route 319 — GET `/v1/admin/events/:id/door-payments`

"Door payments" tab.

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

Built from route 184 records (`collectedByUserId`) and cash counts (§ K.9). Cash refunds at the door (§ J.6, `method: cash`) are subtracted from `cashCents` of the staff who recorded them. `cashCount` is `null` until counted. The "To pay at the door" KPI (316) and "Still to collect" here use the same numbers (fixes the design inconsistency).

### K.9 Route 320 — PUT `/v1/admin/events/:id/door-cash-counts`

"Mark cash as counted" (check-in screen) and the Finance door reconciliation (§ P.11) write here.

**Access:** owner, admin. **Gated:** yes.

**Request**

```json
{ "counts": [ { "staffUserId": "uuid", "countedCents": 3600 } ], "note": "string | null" }
```

**Behaviour:** one record per (event, staff member) holding cash recorded by route 184. `recordedCents` is computed by the server (never sent). `gapCents = countedCents − recordedCents`. Status `matched` when gap = 0, else `gap`. Re-sending replaces the count (audit row kept). Allowed once the event has started; a staff member with no cash recorded → 422 `nothing_to_count`.
**Response 200:** `{ "items": [ { "staffUserId", "staffName", "recordedCents", "countedCents", "gapCents", "status": "matched | gap", "countedBy", "countedAt", "note" } ], "currency": "EUR" }`
**Notifies:** `door.cash_gap` when any gap ≠ 0 (owners/admins).

### K.10 Route 321 — GET `/v1/admin/door/guests`

Event picker option "All events tonight": one guest list across the events happening now.

**Query:** `liveAt` (required, Phase 4 § A.3), `q`, `status`, `limit`, `cursor`. Events where `doorsOpenAt (or startsAt) − 2 h ≤ liveAt < endsAt`, restricted to the caller's eventAccess.
**Response:** route 185 items + `eventId`, `eventTitle`; `counts` as § K.2; `events [{id, title}]` used. `ETag` required.

### K.11 Export — kind `door_guests` (§ A.5)

Export CSV of the check-in screen and event "⋯ → Download guest list" (PDF).
`{ "kind": "door_guests", "format": "csv | xlsx | pdf", "filters": { "eventId" (required), "status", "ticketTypeIds" }, "columns": [...] }`
Columns: `holderName, holderEmail, buyerName, bookingRef, ticketCode, ticketTypeName, paymentStatus, dueCents, checkedInAt, checkedInBy`. The PDF is a printable door list sorted by holder name with an empty check box per line. Access: owner, admin, member with entry (eventAccess). Emails not shared stay empty.

---

## L. Guests CRM

Screen: Guests (`guests`, S_WsGuests). "Everyone who booked, checked in, follows {partner} or joined your group. One profile per person, across all your events." No backend exists today.
**Access for the whole section:** owner, admin (design: "Only Owners and Admins see this page"). Exception: the `isBanned` flag and ban result at the door (§ K) are visible to entry members.
**Gated:** yes (403 `partner_not_verified`).
**Activity log:** tag changes, notes, ban, lift, export, erase write an entry in the team activity log.

### L.0 Guest identity and privacy rules

- **Profile key:** one guest profile per (partner, person). A person is the GooSwing user (`userId`) when known, else a normalised email, else a normalised phone (staff bookings, § J.4). When a user later books with an email already known, the two profiles are merged.
- **Who appears:** buyers and named ticket holders of the partner's events (any status except `awaitingPayment`/`expired`), followers of the partner (organizer follows and follows of its venues), and group members (Community, excluded: only the `groupMember` flag is computed if the data exists).
- **Visible contact:** `email` is the email the person gave in a booking with this partner (billing or holder). It is `null` for people known only as followers or group members, and for erased guests. Phone is never listed (masked on the booking only, § J.3). Display name = booking name, else the app display name reduced to "First L.".
- **Aggregates** (`visitsCount`, `lastVisitAt`, `totalSpentCents`) are computed from the partner's own bookings only. A "visit" = one event for which the guest had at least one checked-in ticket (or, for past events without door scanning, a confirmed booking — same fallback as Phase 4 N.7).
- **Retention:** a daily job erases (§ L.8 rules) every profile whose last visit (or last booking, or follow end) is older than `[RETENTION PERIOD]`. Accounting data stays (anonymised).
- **Notes rule** (help text): factual, no sensitive data. The server cannot judge content; it enforces length and keeps an author + timestamp audit trail.

### L.1 Tags: computed and manual (decision)

The spec asks for **both**. Decision taken here:

| Tag | Kind | Rule |
|---|---|---|
| `regular` | computed | ≥ 3 visits in the last 6 months |
| `new` | computed | first visit in the last 30 days |
| `notBack` | computed | last visit > 6 months ago |
| `banned` | computed | active ban (§ L.6) |
| `vip` | manual | set by staff |
| `groupLeader` | manual | set by staff (design chip "Group leader") |

Computed tags are recomputed nightly and on every check-in/booking of the guest; staff **cannot** toggle them (the UI shows them as read-only chips). Manual tags are a closed list (no free tags in the design). Each tag in responses: `{ "key": "vip", "kind": "manual" }`.

### Shape — GuestListItem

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

`relation.bookingsCount` feeds the line shown when the email is hidden ("Booked twice"). `totalSpentCents` = Σ paid − refunds on the partner's bookings where the guest is the buyer.

### L.2 Route 322 — GET `/v1/admin/guests`

**Query:** `q` (name or email, accent-insensitive), `segment` ∈ `all | regular | vip | new | notBack | banned` (default `all`), `eventId` ("Event attended"), `sort` ∈ `lastVisit` (default) `| visits | spent | name`, `limit`, `cursor`.
**Response 200:** `{ "items": [GuestListItem], "total": 11480, "nextCursor", "hasMore" }`.
**Errors:** 400 `invalid_parameter`.

### L.3 Route 323 — GET `/v1/admin/guests/summary`

KPIs and segment counts.

```json
{ "total": 11480, "regulars": 1120, "vip": 38, "new30d": 920, "notBack": 2900, "banned": 4 }
```

`total` = profiles with at least one booking or check-in ("Booked or checked in"); followers without a booking are listed under `all` but not counted in the KPI (they have no visit). Cached, may lag up to 1 h.

### L.4 Route 324 — GET `/v1/admin/guests/:guestId`

Profile side panel.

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

`visits` newest first, max 50 (the panel shows a few). `review` = the guest's latest review of this partner (event, venue or organizer), `null` if none. `ban` is `null` when none is active. `avgRatingGiven` over the guest's reviews of this partner.
**Errors:** 404 (unknown or erased guest).

### L.5 Routes 325–327 — tags and notes

- **325** PUT `/v1/admin/guests/:guestId/tags` — body `{ "manualTags": ["vip", "groupLeader"] }` replaces the manual tags. Unknown or computed key → 422 `invalid_tag`. **200** `{ "tags": [...] }`.
- **326** POST `/v1/admin/guests/:guestId/notes` — body `{ "text": "…" }` (1..500 chars, trimmed). Author = JWT user. **201** note. Max 100 notes per guest (422 `too_many`).
- **327** DELETE `/v1/admin/guests/:guestId/notes/:noteId` — owner, admin (any note; needed to correct factual errors). **204**.

### L.6 Routes 328–329 — ban at the door

- **328** PUT `/v1/admin/guests/:guestId/ban`

```json
{ "reason": "aggressive", "durationMonths": 3, "note": "Pushed door staff on 28 Nov, 01:10." }
```

| Field | Rules |
|---|---|
| `reason` | `aggressive | harassment | fake_id | ticket_fraud | other` (required) |
| `durationMonths` | 1, 3, 6 or 12 (12 months maximum, design rule). More than 12 → 422 `ban_too_long`; any other value → 400 `invalid_parameter`. |
| `note` | required, 1..500 chars, "facts only". Team-only. |

**Behaviour**
- `until = now + durationMonths`. Re-sending replaces the active ban (new `until` counted from now, still ≤ 12 months).
- Scope: the banning partner's events, and events held at venues the partner owns (decision in § B).
- Effects: (1) new bookings by this person for those events → 403 `guest_banned` on route 145 (hold), Phase 2 L.1 / Phase 4 G.4 (reservation) and route 311; (2) the person's future bookings for those events are refunded in full through the refund engine (§ J.6, `reason: ban`, service fee included) and cancelled; (3) route 182 answers `result: banned` for tickets they hold or bought; (4) tag `banned`.
- Auto-expiry at `until` (job). The person can contest through GooSwing support (help text); GooSwing staff can lift a ban in the back office.

**Response 200:** `{ "ban": {...}, "refundedBookings": 1, "refundedCents": 4800 }`
**Notifies:** guest `guest.banned` (decision in § B: recommended yes, with the reason category, the end date and how to contest, never the note), partner `guest.banned` to owners/admins (team activity).

- **329** DELETE `/v1/admin/guests/:guestId/ban` — lift. **200** with the profile. Refunded bookings are not restored. **Notifies:** guest `guest.ban_lifted`.

**"Block this guest"** (event view menu: "They can't message you, join your group or book your events") is treated as the same ban without a door alert: not specced separately; the event view menu should open the ban flow (decision in § B).

### L.7 Export — kinds `guests` and `guest_data` (§ A.5)

- `kind: "guests"`, `format: csv | xlsx`, `filters { q, segment, eventId, sort }`. Columns: `displayName, email, tags, visitsCount, lastVisitAt, totalSpentCents, currency, follows, isBanned`. (The design's modal reuses the bookings column list; the guest columns above are the right ones.)
- `kind: "guest_data"` (GDPR access/portability for one guest, "Export this guest's data"), `filters { guestId }`, `format: csv` (zip of CSV files: profile, visits/bookings, tickets, reviews, notes, tags, ban history) or `pdf`. Owner, admin only.

### L.8 Route 330 — POST `/v1/admin/guests/:guestId/erase`

"Delete on request" (GDPR erasure for this partner).

**Request** `{ "confirm": true }` (else 422 `confirmation_required`).
**Behaviour (irreversible):**
- Deletes the CRM profile, notes and manual tags.
- Anonymises the partner-visible personal data on this partner's bookings of that person: billing name → "Erased guest", billing email/phone → null, ticket holder names/emails of that person → null. Amounts, dates, ticket types and payment records stay (accounting).
- Keeps an **active ban** as a minimal record (hash of userId/email + `until`) until it expires, so the door alert still works (safety, legitimate interest). Everything else about the ban is deleted.
- The person's own GooSwing account and app bookings are **not** affected.
- The same function runs for the retention job (§ L.0).
**Response 200** `{ "erased": true, "bookingsAnonymised": 31 }`.
**Errors:** 404.

---

## M. Reviews

Screen: Reviews (`reviews`, S_WsReviews). Venue: GooSwing reviews (event, venue, organizer) + synced Google and Tripadvisor. Organizer: GooSwing only.
**Access for the whole section:** owner, admin, member with social.
**Gated:** yes.
Uses (live): 104 PUT / 105 DELETE `/v1/admin/reviews/:id/reply` (event reviews), 107 PUT `/v1/admin/venue-reviews/:id/reply`. Routes 103/106 (like) stay unused by the new design. Partners cannot edit, hide or delete a review (help text): no such route.

### M.0 Review rules (EXT Phase 4 routes 154–156, Phase 2 event review create)

- Only guests with a checked-in ticket can review on GooSwing (Phase 4 § I.1), **within 7 days after the check-in's event ended**. Add the 7-day window to route 154 (eligibility drops the item after the window) and to the create routes (event review, 155, 156): 403 `review_not_eligible` with `details.reason: "window_closed"`. (The design's page says "7 days after they check in", the help says "after the event": decision in § B, recommendation = 7 days after the event ends.)
- Replies are public, signed with the partner name, one reply per review (PUT replaces). 1..2000 chars.

### Shape — AdminReview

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

| Field | Notes |
|---|---|
| `targetType` | `event | venue | organizer` |
| `source` | `gooswing | google | tripadvisor` |
| `canReply` | `false` for external reviews (reply on the external site through `externalUrl`) |
| `author.guestId` | CRM link; `null` for external reviews and for callers without Guests access |
| `reply` | `null` when not answered. Replaces Phase 3 `adminReply`/`adminReplyAt` (keep those on 102 for the current site). |
| `report` | `null` when the partner never reported it. `decision` ∈ `removed | kept`. |

### M.1 EXT route 102 — GET `/v1/admin/reviews` (unified list)

Route 102 becomes the single list across targets and sources.

**New query parameters**

| Param | Notes |
|---|---|
| `targetType` | `event | venue | organizer | all`. **Default stays `event`** so the current admin site keeps working; the new site sends `all`. |
| `venueId` | Reviews of that venue (venue target) and of events at that venue. |
| `source` | `gooswing | google | tripadvisor` (venue partners only) |
| `replied` | `true | false` (tabs "Replied" / "To answer"; external reviews never count as "to answer") |
| `sort` | `recent` (default) `| lowest | highest` |
| `limit`, `cursor` | As § J.1: full array without `limit` (current site), cursor with it. |

Existing `eventId`, `minRating` stay. Items gain the `AdminReview` fields. The response keeps `stats` (Phase 3) for the current filter.

### M.2 Route 331 — GET `/v1/admin/reviews/summary`

Rating overview, KPIs, tab counts, by source, by event.

**Query:** `targetType` (default `all`), `venueId`, `eventId`, `source`.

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

**Rules:** `average`/`count` over all sources, weighting each review once (external counts come from the provider's totals, § M.5). `toAnswer`, `replied`, `replyRate` over GooSwing reviews only. `averageDelta30d` = average now − average of reviews created before now − 30 d (`null` when either has < 5 reviews). `byEvent` sorted by count desc, max 20. Organizer partners get `bySource` with GooSwing only. Also used by the dashboard rating card and the Analytics ratings card (§ O).

### M.3 Routes 332–333 — organizer review replies

Organizer reviews (Phase 4 route 156) have no admin reply today.
- **332** PUT `/v1/admin/organizer-reviews/:id/reply` — body `{ "reply": "…" }` (1..2000) → **200** `{ "id", "reply": {...} }`. Creates or edits.
- **333** DELETE `/v1/admin/organizer-reviews/:id/reply` — **200** with `reply: null`.

Access: owner, admin, member with social. 404 when the review is not about the caller's partner. **EXT route 107:** the DELETE variant on `/v1/admin/venue-reviews/:id/reply` must exist (asked in Phase 3 § K.6, unconfirmed live). **EXT 104/105/107:** member with social may call them (today admin only).
**Notifies:** the reviewer `guest.review_replied` (push) on first reply.

### M.4 Route 334 — POST `/v1/admin/reviews/:id/report`

"Report this review" (DSA notice to GooSwing moderation).

**Request** `{ "targetType": "event", "reason": "fake_or_spam", "details": "string | null" }`
`reason` ∈ `fake_or_spam | offensive | off_topic | conflict_of_interest | other`; `details` ≤ 1000 chars (required when `other`). Only GooSwing reviews (`422 external_review` for Google/Tripadvisor: report on their site).

**Behaviour:** creates a moderation case in the GooSwing back office (Odoo) with the review, reporter user, partner, reason, details, timestamp. One open report per (review, partner): a second call → 409 `already_reported`. The review stays visible during review. A GooSwing moderator decides `removed | kept` with a written reason (statement of reasons, DSA art. 17); removal hides the review on every route and recomputes ratings. The review author is told when their review is removed (with the reason and how to contest); the partner is told the decision.
**Response 201** `{ "report": { "status": "open", ... } }`. Target time: decision within 48 h (design copy, not enforced).
**Notifies:** GooSwing moderation queue (staff email); partner `review.report_decided` on decision; reviewer `guest.review_removed` on removal.

### M.5 External reviews (Google, Tripadvisor) — sync

In the design for venue partners ("synced from your venue", "Reply on Google ↗"). Server-side job, no new route:
- Input: venue `googlePlaceId` (Phase 4 § D.1, live) and a Tripadvisor location id (new venue field `tripadvisorLocationId`, venue section).
- Daily job per venue stores `{source, average, count, syncedAt}` and the reviews the provider returns (`source`, `rating`, `comment`, `authorName`, `createdAt`, `externalUrl`), `canReply: false`.
- **Limit to know:** the Google Places API returns the rating, the total count and at most **5** reviews; Tripadvisor's Content API also returns at most 5. A full Google review list needs the Google Business Profile API with the owner's OAuth consent (decision in § B). So in v1 the list shows the last ≤ 5 per external source while `bySource` shows the full totals.
- Disconnect = clear the id on the venue (§ I); the job then deletes that source's stored reviews.

### M.6 Route 335 — GET `/v1/admin/reviews/themes`

"What guests mention". **Query:** `targetType`, `venueId`, `eventId`, `from`, `to` (default last 90 days).
**Response 200** `{ "items": [ { "key": "sound", "label": "Sound", "count": 214, "sentiment": "positive" } ], "computedAt": "ISO" }` (max 8, by count). `sentiment` ∈ `positive | negative | mixed`.
Computed by a nightly batch over GooSwing review text (keyword lists or an LLM classifier: implementer's choice). Themes are aggregates only, no quote. Returns `[]` below 20 reviews. P3 (can be cut from v1).

### M.7 Export — kind `reviews` (§ A.5)

`{ "kind": "reviews", "format": "csv | xlsx", "filters": { "targetType", "venueId", "eventId", "source", "from", "to" } }`. Columns: `createdAt, source, targetType, eventTitle, authorName, rating, comment, reply, repliedAt`. Access: owner, admin, member with social.

---

## N. Music

Screen: Music (`music`, S_WsMusic). Builds on Phase 4 routes 108, 160, 176–181 and event `musicSettings` (78/79).
**Access for the whole section:** owner, admin, member with music (events in eventAccess). Playlists are partner-wide: any member with music may use them.
**Gated:** yes.
Not in this spec (handlers without a button in the design, or out of scope): blocklist of songs/words, import a playlist from Spotify/Apple Music/Deezer, export to Spotify, "requests by artist" (Line-up, excluded).
**Song search:** the website calls Deezer's public search through its own Next.js server (Deezer has no CORS); no Odoo route. Tracks are sent to Odoo as the Deezer payload already used by route 177 (`provider: "deezer"`, `providerTrackId`, `title`, `artistName`, `albumTitle`, `artworkUrl`, `previewUrl`, `durationSec`, `deezerLink`).

### N.1 EXT route 108 — GET `/v1/admin/song-suggestions`

| Change | Detail |
|---|---|
| `groupBy=track` | One row per track per event: `trackKey` (provider + providerTrackId), track fields, `suggestionCount` (distinct guests, Phase 4 § L.7), `firstSuggestedAt`, `latestSuggestedAt`, `inVoteList` (bool, in a non-closed list of that event), `savedInPlaylistIds[]`, `suggestionIds[]` (to pass to 177/178 `fromSuggestionIds`). |
| `sort` | `most` (default) `| newest` (by `latestSuggestedAt`) |
| `eventId` | required with `groupBy=track` |

Without `groupBy` the Phase 3/4 per-suggestion list is unchanged.

### N.2 EXT routes 176–179 — vote lists (edit/reopen semantics)

The design has three states: **Not started** (`draft`), **Live** (`open`), **Paused** (`closed`, can resume). Changes:

| Route | Change |
|---|---|
| 176 GET | `ETag` / `304` (polled every 5 s while voting is live). Each track adds `playedAt` (ISO \| null). Each list adds `totalVotes`, `wasOpened` (bool). |
| 177 POST | Accepts `fromPlaylistId` (copy all tracks of a playlist, § N.3) next to `trackIds`, `fromSuggestionIds`, `tracks`. |
| 178 PATCH | (a) **Tracks may be added and removed while `open`** ("Update live list"): body `addTracks[]`, `addSuggestionIds[]`, `addPlaylistId`, `removeTrackIds[]`. Removing a track deletes its votes and gives the voters their votes back. (b) **`closed → open` is allowed** (Resume). Still at most one `open` list per event (409 `conflict`). (c) `open → draft` is refused (422 `invalid_transition`). Max 50 tracks per list (422 `too_many`). |
| 179 DELETE | Allowed for `draft` **and** `closed` lists (design "Delete list · votes are lost"); `open` → 409 `invalid_state` (stop voting first). Votes are deleted. |

Rules: votes cast stay attached when a list is paused and resumed; `votesPerUser` cannot change once the list has been opened (422 `invalid_transition`).

### N.3 Routes 336–341 — playlists

Partner-scoped lists of tracks (the "Playlists" tab), used to seed vote lists.

### Shape — Playlist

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

`source` ∈ `suggestion | manual` ("From suggestions" / "Added by you").

- **336** GET `/v1/admin/playlists` — `{ "items": [Playlist] }` with tracks (max 50 playlists × 200 tracks; no paging).
- **337** POST `/v1/admin/playlists` — `{ "name": "…" (1..60), "tracks"?: [Deezer payload], "fromSuggestionIds"?: [] }` → **201** Playlist. Duplicate name in the partner → 409 `conflict`.
- **338** PATCH `/v1/admin/playlists/:id` — `{ "name" }` → **200**.
- **339** DELETE `/v1/admin/playlists/:id` — **204**. Vote lists already built from it are untouched.
- **340** POST `/v1/admin/playlists/:id/tracks` — `{ "track": {Deezer payload} }` or `{ "fromSuggestionId": "uuid" }` → **201** track. Idempotent on (playlist, provider, providerTrackId): returns the existing track with 200. Max 200 tracks (422 `too_many`).
- **341** DELETE `/v1/admin/playlists/:id/tracks/:trackId` — **204**.

### N.4 Route 342 — PATCH `/v1/admin/vote-lists/:id/tracks/:trackId`

"Mark played" (the DJ played the song). Needed by Analytics ("Played / Not played", "9 songs played from requests").
**Request** `{ "played": true }` → sets `playedAt = now` (or `null` with `false`). Allowed in any list status. **200** with the track (176 item shape).
**Errors:** 404.

### N.5 Event music settings (read here, written in the event form)

The Music screen reads `musicSettings` from route 76 (follow-up A5) and shows the mode chip from route 75: **EXT route 75** items add `musicMode`. The new event-form fields `votingOpensMode` (`on_live | at_time | on_publish`) + `votingOpensAt`, and `managedBy` (`artist | team | both`) belong to the event form section; when `votingOpensMode = at_time`, the job that opens lists (or the 162 read) must honour `votingOpensAt`.

---

## O. Dashboard, analytics, notifications and search

Screens: Home (`dash`, S_WsHome), Analytics (`stats`, S_WsAnalytics), the notifications panel (bell, `WS_NOTIFS`), the top-bar search (`WS_FIND`). Global elements covered here: G1 notifications, G2 search, G3 "Needs your attention", and the dashboard KPIs. (G4 switcher → memberships section; G5–G11 → events section.)
Marketing (`marketing`) is "Coming soon" in the design and is not specced.

### O.0 Shared metric definitions

One definition everywhere (dashboard, analytics, finance, booking detail). Today overview (114) and finance (95) compute revenue differently (Phase 3 open question).

| Metric | Definition |
|---|---|
| `ticketsSold` | Valid tickets (§ J.0) of bookings not cancelled/declined/expired, paid or free or unpaid pay-at-venue. Guest-list and comp tickets included. |
| `checkedIn` | Tickets with a check-in (undo removes it). |
| `showUpRate` | `checkedIn / ticketsSold` over events that **ended** in the period; `null` if none. |
| `grossCents` | Ticket price actually paid (online + door), before refunds. Excludes the guest service fee. |
| `refundsCents` | Σ refunds (§ J.6). |
| `feesCents` | Partner-side fees: GooSwing commission + card processing (§ P.0). |
| `netCents` | `grossCents − refundsCents − feesCents`. |
| `revenue` (dashboard, analytics) | = `grossCents − refundsCents` ("Revenue"). Finance shows gross and net separately. |
| `songRequests` | Song suggestions created (one per guest per track). Votes are counted separately. |
| Period | `from` inclusive, `to` exclusive; the previous period is the same length right before `from`. Events are attributed by `startsAt`, sales by payment time. |

### O.1 Route 343 — GET `/v1/admin/dashboard`

Home KPIs, tonight card, revenue and rating. (Route 114 stays as is for the current admin site.)

**Access:** owner, admin. **Gated:** no (unverified partners see `newHome`, which does not call it; the route answers with zeros).
**Query:** `liveAt` (required, the client's now, Phase 4 § A.3), `days` (default 30).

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

**Rules:** `tonight` = events with `startsAt − 6 h ≤ liveAt < endsAt` (several possible; the UI shows the first). `liveVotes` = `totalVotes` of the event's open vote list, else 0. `guestList` `null` when the event has no guest-list tier. `daily` has one point per day (`days` points, zeros included), in the partner's time zone. `nextPayout` from § P.4 (`null` when none). `rating*` = route 331 summary. `ETag` required (the tonight card is polled every 15–30 s).
Upcoming events and latest bookings use route 75 (EXT below) and route 90 (`limit=4`).

Upcoming events also come back inline as `"upcomingEvents": [AdminEventListItem]` (the next 3, § G.2 shape), so the Home screen needs one call.

**More rules:**
- `showUpRate` = checked-in tickets ÷ sold tickets, over events that ended in the period.
- `ratingBySource`:
  - `gooswing` = the partner's venue reviews (venue partner) or organizer reviews (organizer partner), as in § I.7 / § I.9;
  - `google` / `tripadvisor` = `externalRatings` of the partner's venues, weighted by count (§ I.6);
  - `kpis.rating.average` = weighted by `count` across sources.
- Several events tonight: they are sorted by tickets sold, highest first.
- Members: money fields `null`; only events in their `eventAccess` are counted.
- The list fields this screen needs on route 75 are in § G.2.

### O.2 Route 344 — GET `/v1/admin/attention`

"Needs your attention" (G3) and the sidebar badges.

**Access:** any member; each counter is returned only when the caller may act on it (others are omitted). **Gated:** no.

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

| Counter | Who sees it | Source |
|---|---|---|
| `hostingRequestsIncoming` (venue partners), `venueApprovalsPending` (organizers) | owner, admin | hosting requests (§ G–I) |
| `refundRequests`, `disputesOpen`, `doorCashToConfirm`, `payoutAccount` | owner, admin | § P.9, § P.10, § P.11 (`to_confirm` rows), § P.5 (omitted when `active` with nothing due) |
| `reviewsToAnswer` | owner, admin, member with social | § M.2 |
| `agreementToSign` | owner, admin | verification section (omitted when nothing to sign) |

"Reports to review" (Community) is excluded. `ETag` required (polled with the notifications, § O.6).

### O.3 Route 345 — GET `/v1/admin/analytics`

Analytics page: period KPIs with deltas, weekly chart, booking sources, events table, music, page, ratings, audience.

**Access:** owner, admin. **Gated:** yes.
**Query:** `from`, `to` (required; presets 7 d / 30 d / this year / custom are computed by the client), `eventId` (optional: restrict to one event).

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

**Rules**
- Definitions § O.0. `previous` values use `previousPeriod`. `avgRating` = GooSwing reviews created in the period.
- `sources`: bookings in the period grouped by bucket (§ O.4); `share` over bookings with a known source; unknown sources are not shown.
- `events`: events starting in the period, max 50, by `startsAt` desc.
- `music.participationRate` = distinct ticket holders (with an app account) who suggested or voted ÷ distinct ticket holders with an app account, events of the period. `topSongs` max 10 by votes; `played` from § N.4.
- `page`: followers of the partner and its venues. `profileVisits` = distinct (viewer, day) views of the partner's organizer page and venue pages (app reads 129 / Phase 2 I.1 with a JWT, and the public website, see § O.5). `null` until visit counting exists.
- `audience.returningShare` = buyers in the period with an earlier visit ÷ buyers. `groupShare` = bookings with `guestCount > 1` ÷ bookings. `byWeekday` (0 = Sunday) share of checked-in tickets per weekday of the event.
- **Privacy:** aggregates only. Any group under 10 people is returned as `null` (same idea as Phase 4 § N.17).
- Computed from nightly aggregates plus today's live data; may lag up to 1 h. `ETag` recommended.

**EXT route 77 — event deep dive** (`GET /v1/admin/events/:id/overview`), add: `capacity`, `showUpRate`, `doorRevenueCents`, `refundsCount`, `refundsCents`, `ticketTypes[{ticketTypeId, name, sold, capacity, soldOut, isGuestList, isPayAtVenue}]`, `arrivalsByHour` (same as route 318 with `bucketMin=60`), `music { requests, votes, playedFromRequests, topSongs[{title, artistName, votes, played}] }`, `avgRating`.

**Export — kind `analytics_report` (§ A.5):** `filters { from, to, eventId }`, `format: csv | xlsx`; one sheet per block (KPIs, weekly, sources, events, music, audience).

### O.4 Booking source attribution (EXT route 145, Phase 2 L.1 / Phase 4 G.4)

The apps and the website send where the booking came from; Odoo stores it on the reservation.

| Field (request body of 145 and L.1) | Type | Notes |
|---|---|---|
| `source` | enum \| null | `map | discover | search | partner_page | follow_notification | shared_link | chat | group | tracking_link | other`. Set by the client from the screen that opened the event. Stored on the hold, copied to the reservation. Unknown value → stored as `other`. |
| `sourceRef` | string \| null | ≤ 64 chars: the share link token or tracking link id (`?src=` of the public URL). |
| `channel` | enum | `app_ios | app_android | web`. Staff bookings (311) are `staff`. Missing → derived from the client `User-Agent`, else `null`. |

Buckets used by Analytics ("Where bookings come from"):

| Bucket (design label) | Sources |
|---|---|
| `map` (Map) | `map` |
| `discover` (Discover) | `discover`, `search` |
| `page_followers` (Your page & followers) | `partner_page`, `follow_notification` |
| `shared_links` (Shared links & chats) | `shared_link`, `chat`, `tracking_link` |
| `groups` (Groups) | `group` |
| `other` (not shown) | `other`, `staff`, null |

### O.5 Profile visits (counting, no new route)

Count one visit per (viewer, partner page, day): app reads of route 129 (venue) and Phase 2 I.1 (organizer) with a JWT (viewer = user id), and public website page views. For the website, the Next.js server forwards a hashed, rotating visitor id in header `X-Visitor-Id` on routes 122 and the public organizer route (§ C); Odoo counts one visit per id per day. No IP or raw cookie is stored. P3; until it exists `profileVisits` is `null`.

### Shape — Notification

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

`category` ∈ `bookings | reviews | finance | team | verification | general` (tabs All / Bookings / Reviews / Finance / Team; Community tab excluded). `title` and `body` are rendered by the server in the user's language (`/v1/me/settings` `language`). `target.screen` ∈ `order | orders | reviews | finance | refund_requests | payouts | payout_setup | team | verification | event | checkin | music | dash`.

### O.6 Route 346 — GET `/v1/admin/notifications`

**Access:** any member; items are produced only for recipients allowed to see the target (catalog § O.9). **Gated:** no (pending partners get verification/welcome items).
**Query:** `category`, `unread=true`, `limit` (default 20), `cursor`.
**Response 200:** `{ "items": [Notification], "unreadCount": 4, "nextCursor", "hasMore" }`. `unreadCount` is over all categories. `ETag` required: the bell polls `?limit=1` every 60 s and gets `304` when nothing changed.
Notifications are per (user, partner): a user in two partners sees each partner's feed under its `X-Organizer-Id`. Kept 90 days.

### O.7 Route 347 — POST `/v1/admin/notifications/read`

**Request** `{ "ids": ["uuid"] }` or `{ "all": true, "category": "bookings | null" }`. **200** `{ "unreadCount": 3 }`. Unknown ids are ignored. Opening an item calls this with its id.

### O.8 Route 348 — GET `/v1/admin/search`

Top-bar search (G2): events, guests, bookings, songs.

**Access:** any member; groups are filtered by access: `events` (events in eventAccess), `guests` (owner, admin), `bookings` (owner, admin, member with entry), `songs` (owner, admin, member with music). **Gated:** no.
**Query:** `q` (≥ 2 chars, else 400 `invalid_parameter`), `limit` per group (default 4, max 10).

```json
{
  "events": [ { "id": "uuid", "title": "Deep House Session", "startsAt": "ISO", "status": "published" } ],
  "guests": [ { "guestId": "uuid", "name": "Moon R.", "email": "moon@example.com", "subtitle": null } ],
  "bookings": [ { "id": "uuid", "bookingRef": "GS-9A36", "guestName": "Moon R.", "eventTitle": "Deep House Session" } ],
  "songs": [ { "trackKey": "deezer:3135556", "title": "Innerbloom", "artistName": "Rüfüs Du Sol", "eventId": "uuid", "eventTitle": "Deep House Session" } ]
}
```

Matching is accent- and case-insensitive (`unaccent` + `ilike`, prefix on words). Bookings also match an exact `bookingRef`. Guests with a hidden email show `subtitle` ("Group booking", "Booked twice"). Songs = suggestions and vote-list tracks of the partner's events. Must answer in < 300 ms (indexes on the searched columns). Groups the caller cannot see are omitted.

### O.9 Notification event catalog (§ A.6)

Every `Notifies:` in this part is one row below. Partner events create in-app items (route 346) and emails/push according to the partner notification preferences (§ S.4; preference keys `booking, dailySummary, hostingRequest, reportsReviews, refundsDisputes, payouts, teamActivity`). Guest events use the existing consumer notification worker (Phase 2 § S.4) and consumer preferences. Email templates FR/EN.

**Partner events** (recipients: owners and admins unless stated)

| Event | Trigger | In-app (category) | Email / push pref | Target |
|---|---|---|---|---|
| `booking.created` | new booking (L.1, 311) | only group bookings (≥ `[GROUP NOTIF THRESHOLD]`, proposed 4 tickets) (bookings) | `booking` (email per booking) | order |
| `booking.pending_approval` | booking `pending` (manual approval) | yes (bookings) | `booking` | orders?tab=pendingApproval |
| `refund.requested` | route 364 | yes (bookings) | `refundsDisputes` | refund_requests |
| `refund.failed` | provider refund failed (§ J.6) | yes (finance) | `refundsDisputes` | order |
| `dispute.created` / `dispute.closed` | webhook `charge.dispute.*` | yes (finance) | `refundsDisputes` | finance |
| `review.created` | new GooSwing review | yes (reviews); title "to answer" for ≤ 3★. Recipients + members with social | `reportsReviews` | reviews |
| `review.report_decided` | moderation decision (§ M.4) | yes (reviews) | `reportsReviews` | reviews |
| `payout.scheduled` / `payout.paid` / `payout.failed` | webhooks `payout.*` | yes (finance) | `payouts` | payouts |
| `payout_account.requirements_due` | webhook `account.updated` with requirements | yes (finance) | `payouts` (always email, cannot be turned off) | payout_setup |
| `statement.available` | monthly job (§ P.18) | yes (finance) | `payouts` | finance |
| `commission.debit_upcoming` | 3 days before the SEPA/card debit | yes (finance) | `payouts` | finance |
| `commission.dispute_decided` | back office (§ P.16) | yes (finance) | `payouts` | finance |
| `door.cash_gap` | route 320 with a gap | yes (finance) | — | finance |
| `guest.banned` | route 328 | no | `teamActivity` | guests |
| `sales.daily_summary` | job 09:00 partner time zone | no | `dailySummary` (email only) | — |
| `team.invitation_accepted`, `team.member_left`, `team.ownership_transferred` | routes 248, 233, 250 (§ F) | yes (team) | `teamActivity` | team |
| `team.member_updated` | route 112 | yes; the member (push in the app) | — | team |
| `hosting_request.received` | route 276 (§ H) | yes (bookings); venue partner | `hostingRequest` | venues (hosting requests) |
| `hosting_request.approved` / `.declined` / `.withdrawn` / `.expired` | routes 277–279, expiry job (§ H) | yes (bookings); the other side of the request | `hostingRequest` | event / partners |
| `event.schedule_failed` | publish job could not publish at `publishAt` (§ G.20) | yes (events) | always email | event |
| `event.cancelled_at_venue` | route 270 on an event hosted at the partner's venue | yes (events); venue partner | `hostingRequest` | event |
| `venue.deactivated` / `partner.deactivated` | routes 282, 293 (§ I) | yes (events); partners with events there | always email | venues / partners |
| `export.ready` | export finished (§ A.5) | yes; the requester only | always email | download |
| `partner.created` | route 65 (§ D) | no; owner (welcome email) + GooSwing verification team | always email | — |
| `verification.submitted` | route 241 (§ E) | no; owner + GooSwing verification team | always email | — |
| `verification.approved` / `.rejected` / `.recheck_requested` | back office (§ E.7) | yes (verification) | always email + push | verification |
| `agreement.signed` | route 239 | no; signer gets the signed PDF, owner a copy | always email | — |
| `agreement.new_version` | staff publish a version (§ E) | yes (verification) | always email | verification |

**GooSwing staff events** (internal mailboxes, no in-app item): `sales.lead_created` (225, plus an acknowledgement to the sender), `support.request_created` (226, 255, plus an acknowledgement), `dsa.report_created` (227, plus an acknowledgement when an email was given), `review.reported` (334).

**Other people** (email only): `team.invitation_sent` (242, 244: email or SMS to the invitee, plus push / in-app when they already have an account), `team.member_removed` (113: the removed person).

**Guest events** (consumer push + email)

| Event | Trigger |
|---|---|
| `guest.tickets_issued` | manual booking with email, resend (311, 314) |
| `guest.payment_link` | manual booking `paymentLink` (311) |
| `guest.booking_approved` / `guest.booking_declined` | 92 / 312 |
| `guest.refunded` | refund succeeded (§ J.6) |
| `guest.refund_request_declined` | 363 |
| `guest.banned` / `guest.ban_lifted` | 328 / 329 |
| `guest.review_replied` / `guest.review_removed` | 332, 104, 107 / § M.4 |
| `event.published_to_followers` | event published with `notifyFollowers` (§ G.8): followers of the organizer / venue |
| `event.date_changed` | 79 changes `startsAt` of an event with bookings: ticket holders |
| `event.cancelled` | route 270: ticket holders, with the partner's message |

---

## P. Finance, payouts and commission

> **Not built now.** Payments are not live (§ A.9). This section is the design for when GoSwing starts payments; OPTIDEEP should not build it in this phase.

Screens: Finance (`finance`, S_WsPayments), Payment & payout methods (`payMethods`, S_WsPayMethods), Payout setup (`payoutSetup`, S_WsPayoutSetup), Commission & statements (`commission`, S_WsCommission). Door reconciliation shares data with § K.
**Access for the whole section:** owner, admin ("Only Admins and Owners see this page"). Members never see finance.
**Gated (§ A.4):** yes (403 `partner_not_verified`) for every route except the payout setup routes 354–358, which pending partners use ("Before paid tickets").
Nothing here trusts amounts from the client: balances, fees and commissions are computed server-side from Odoo records and provider data. Partner money has **no** backend today (routes 148–152 are guest-side and not live; 95–101 are thin reads).

### P.0 Money model (decisions to confirm in § B)

| Topic | Spec assumption (recommendation) |
|---|---|
| Provider (EUR) | **Stripe Connect, Express accounts.** Stripe hosts onboarding (KYC), the bank account form and the Express dashboard; GooSwing never sees full bank details. With Express, adding / making default / removing a bank account happens in Stripe's hosted UI, not through our API (affects routes 100/101, § P.7). |
| Charge model | **Separate charges and transfers.** Guest payments (route 148) are charged on GooSwing's platform account with `transfer_group = event`. After the event + `[HOLD PERIOD]`, a job transfers to the partner's connected account: online sales − refunds − GooSwing online commission − card processing fees − venue-payment commission owed (netting, § P.15). This is what the design says ("Online sales are paid after the event, minus commissions you owe") and it makes refunds/disputes after the event possible. |
| Payouts | Stripe pays the connected account balance to the partner's bank on the account's payout schedule (daily / weekly / monthly / manual). Instant payouts through Stripe where eligible. |
| Fee model | The design shows **two different models**: booking detail = guest pays a service fee, partner pays only card processing ("Service fee (paid by guest) €4.50 … You receive €85.95"); Commission page = partner pays `[YOUR FEE %]` on online sales. The spec supports a per-partner **fee plan** (set by GooSwing staff in the back office): `guestServiceFeeBps` + `guestServiceFeeFixedCents`, `onlineCommissionBps`, `venueCommissionBps`, `cardFeesPaidBy: partner | gooswing`. Any of them can be 0. |
| Venue payments | Pay-at-venue tickets paid in cash at the door (route 184 `cash`) or to the venue's own till never reach GooSwing; the commission on them is **owed** by the partner and netted from transfers or collected (SEPA debit / card) after the monthly statement. Door card payments through GooSwing Tap to Pay (Stripe Terminal) flow through the platform like online sales. |
| Currencies | EUR (France, Stripe). MAD (Morocco): provider TBD (open question § P.20). Every amount carries `currency`; a partner has one payout currency. |
| Accounting | Odoo accounting issues the monthly statement, the GooSwing fee invoice (`account.move`, numbering `GS-YYYY-MM-NNNN`, VAT 20 %), the annual summary and the tax report. |

### Shape — LedgerLine

The Finance "Transactions" table is a ledger of everything that moves the partner's money.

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

| Field | Values / notes |
|---|---|
| `type` | `sale` (online ticket sale), `door` (paid at the door: card through GooSwing or cash recorded), `refund` (negative), `payout` (money sent to the bank, negative), `fee` (standalone fees: instant payout fee, dispute fee), `commission` (venue-payment commission owed, negative), `adjustment` (back-office correction), `dispute` (amount withdrawn / reinstated). Design filter "Ticket sales" = `sale`, "Pay at venue" = `door`, "Refunds", "Fees" = `fee` + `commission`, "Payouts". |
| `method` | `card | apple_pay | google_pay | door_card | door_cash | bank | sepa_debit | null` |
| `staffName` | For `door` lines: who collected (route 184). |
| `status` | `pending | completed | failed` |
| `netCents` | Effect on the partner's money. For `door_cash` lines `netCents = 0` for the balance (the cash is already in the venue's till) and the commission appears as its own `commission` line. |

### P.1 EXT route 95 — GET `/v1/admin/finance/transactions`

Becomes the ledger.

| Change | Detail |
|---|---|
| Query | `from`, `to`, `type` (csv of LedgerLine types), `eventId`, `q` (buyer name or bookingRef), `limit`, `cursor` (full array without `limit`, as § J.1). Existing `status` stays. |
| Items | LedgerLine fields (Phase 3 fields kept for the current site: `grossCents`, `platformFeeCents` = `feeCents`, `netCents`, `provider`, `orderedAt` = `occurredAt`). Refund, payout, fee and commission lines are new. |
| `stats` | Keep; computed over the filter. Superseded by route 349 for the KPIs. |

### P.2 Route 349 — GET `/v1/admin/finance/summary`

Finance KPI row. **Query:** `from`, `to` (period select).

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

Definitions § O.0. `feesCents` = partner-side fees only (guest service fees are not deducted, design note). `ticketsSold` / `eventsCount` = events starting in the period.

### P.3 Route 350 — GET `/v1/admin/finance/timeseries`

Revenue / Bookings chart. **Query:** `from`, `to` (7/30/90-day windows with Previous/Next paging done by the client), `interval=day`.

```json
{
  "points": [ { "date": "2026-11-28", "grossCents": 420000, "netCents": 391000, "feesCents": 21000, "bookings": 96, "tickets": 168 } ],
  "stats": { "grossCents": 0, "netCents": 0, "feesCents": 0, "completedCount": 1304, "bookings": 1304, "tickets": 2184, "zeroDays": 6, "bestDay": { "date": "2026-11-28", "grossCents": 420000, "bookings": 96 } },
  "currency": "EUR"
}
```

One point per day in the partner's time zone, zeros included. Max 366 points (400 `invalid_parameter`).

### P.4 Balance and payouts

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

| Field | Source |
|---|---|
| `availableCents`, `instantAvailableCents` | Stripe connected-account balance (`available`, `instant_available`). |
| `pendingCents` | Stripe connected-account `pending` + `heldForEventsCents`. |
| `heldForEventsCents` | Sales on the platform account for events not yet released (event not ended or within `[HOLD PERIOD]`), net of commission. Odoo ledger. |
| `owedCents` | Commission owed not yet netted or collected (§ P.15). |
| `nextPayout` | Next scheduled payout from the schedule and available balance; `null` with a manual schedule. |

Read from Stripe with a 60 s cache. Before Stripe is live, or with no payout account, all amounts are 0 and `nextPayout` is `null`.

#### EXT routes 96 / 97 — payouts list / upcoming

Add per item: `arrivalDate`, `destinationLast4`, `speed` (`standard | instant`), `feeCents`, `failureReason` (string | null), `periodStart`/`periodEnd` kept. Status gains `canceled`; UI mapping `pending` = Scheduled, `processing` = In transit, `completed` = Paid. Query `from`, `to`, `limit`, `cursor` on 96. Rows are written from Stripe webhooks `payout.*` (today the table may be empty, Phase 3 § T10).

#### Route 352 — POST `/v1/admin/finance/payouts` (pay out now)

**Access:** owner, admin. `Idempotency-Key` required.
**Request** `{ "amountCents": 1248060, "speed": "instant" }` (`amountCents` optional = all available).
**Rules**
- `standard`: amount ≤ `availableCents`. Stripe only accepts manual standard payouts when the account's schedule is `manual` → otherwise 409 `schedule_not_manual` (provider constraint to confirm).
- `instant`: amount ≤ `instantAvailableCents`; instant fee `[INSTANT FEE, design 1 %]` charged to the partner as a `fee` ledger line. Not eligible → 422 `instant_not_available`.
- Payout account must be `active` with payouts enabled → 422 `payouts_not_set_up`.
- Minimum `[MINIMUM PAYOUT]` → 422 `below_minimum`.
**Response 201:** payout (EXT 96 item). **Notifies:** `payout.paid` / `payout.failed` from webhooks.

#### Route 353 — GET `/v1/admin/finance/payouts/:id`

Payout "Details": the EXT 96 item + `lines` (LedgerLine of the transfers included in this payout, first 200) + `linesNextCursor`. Lines come from Stripe balance transactions of the payout (`payout` reconciliation), mapped to Odoo bookings via transfer metadata.

### Shape — PayoutAccount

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

| Field | Values |
|---|---|
| `country` | `FR | MA` |
| `method` | `stripe_connect` (FR, self-serve) `| bank_transfer` (FR, "on request", via `[PAYOUT PROVIDER]`, enabled by GooSwing staff) `| ma_local_bank` (MA, RIB through `[LOCAL PAYOUT PROVIDER]`) `| payout_wallet` (MA, `[PROVIDER, e.g. Payoneer / Wise]`) `| null` |
| `status` | `not_set_up | pending_verification | active | restricted | disabled`. From Stripe `account.updated`: `restricted` when requirements are past due or payouts are disabled. |
| `schedule.interval` | `daily | weekly | monthly | manual` (Stripe-native). The design also offers "Every 2 weeks", which Stripe does not support natively (decision in § B). |
| `collection.method` | How GooSwing collects commission owed: `sepa_debit | card` (FR), `bank_transfer_invoice | ma_card` (MA). `status` `not_set_up | pending | active`. |

### P.5 Payout account (Payout setup, Payment methods)

#### Route 354 — GET `/v1/admin/finance/payout-account`

**Gated:** no. Returns `PayoutAccount` (`status: not_set_up` and nulls when nothing is set). Also feeds the Finance payout card, Payment methods "Stripe status", newHome task 2. **EXT route 60** (context) should carry `payoutStatus` = this `status` (§ D.10).

#### Route 355 — PATCH `/v1/admin/finance/payout-account`

**Gated:** no. **Request** any of `{ "country", "method", "schedule": { "interval", "weeklyAnchor", "monthlyAnchor" }, "collectionMethod" }`.
**Rules**
- `country` can change only while `status = not_set_up` (409 `invalid_state`); changing it resets `method`.
- `method`: only `stripe_connect` is self-serve for FR. `bank_transfer` → 422 `method_on_request` (UI says "Ask support to enable it"). MA methods → 422 `country_not_available` until the Morocco launch.
- `schedule` is pushed to Stripe (`settings.payouts.schedule`). Requires a connected account (409 `invalid_state`).
- `collectionMethod` change only selects the method; it becomes `active` after § P.7 setup.
**Response 200:** `PayoutAccount`.

#### Route 356 — POST `/v1/admin/finance/payout-account/onboarding-link`

"Connect with Stripe ↗" / "+ Add bank account in Stripe ↗" / "Manage ↗".
**Gated:** no. **Request** `{ "returnUrl": "https://…/workspace/finance/payout-setup", "refreshUrl": "https://…" }` (must be on the website's domain, else 422 `invalid_url`).
**Behaviour:** creates the Stripe Express connected account on first call (country, `business_type` from the verification legal info: `company` for professional, `individual` for a private person; email = owner's), then a Stripe Account Link (`account_onboarding`, or `account_update` once onboarded). Status updates arrive by webhook (§ P.19).
**Response 201** `{ "url": "https://connect.stripe.com/…", "expiresAt": "ISO" }`. **Errors:** 409 `invalid_state` (method is not `stripe_connect`), 422 `provider_unavailable`.

#### Route 357 — POST `/v1/admin/finance/payout-account/dashboard-link`

"Open Stripe dashboard ↗". Stripe Express login link. **201** `{ "url" }`. 409 `invalid_state` before onboarding.

### P.6 Gate — `422 payouts_not_set_up`

An event with at least one **paid** tier cannot be published (route 78 with `publish: true`, route 79 when setting status to `published` or adding a paid tier to a published event), and a payment link cannot be created (311), unless:
- the payout account `status = active` (online sales), and
- for paid tiers sold at the venue (`payAtVenueEnabled`), a `collection.status = active` (so commission on venue payments can be collected) — decision in § B.

Error: 422 `payouts_not_set_up` with `details.missing` ⊂ `["payout_account", "collection_method"]`. Drafts can be saved. Free events are never blocked. If an account becomes `restricted` later, sales continue (Stripe holds payouts) and the partner gets `payout_account.requirements_due`.

### P.7 Payment & payout methods

#### EXT routes 98–101 — `/v1/admin/finance/payment-methods`

| Route | Change |
|---|---|
| 98 GET | Typed fields instead of free `details`: bank accounts (`methodType: withdrawal`) `{ bankName, last4, currency, country, verified, isDefault, label }`; billing methods (`methodType: payment`) `{ type: card | sepa_debit, brand, last4, expMonth, expYear, mandateRef, addedBy { userId, name }, isDefault }`. Rows are written by the server from webhooks (`account.external_account.*`, `setup_intent.succeeded`, `mandate.updated`), never by the client. |
| 99 POST | **Deprecated.** Bank details must never be posted to Odoo. Returns 422 `use_provider_onboarding` (use 356 for banks, 358 for billing methods). |
| 100 POST `/:id/default` | Billing methods: sets the default for commission collection. Bank accounts on an Express account are managed in Stripe → 409 `managed_by_provider` with `details.url` (dashboard link). |
| 101 DELETE `/:id` | Billing methods: detaches it at Stripe; refusing the last one while `collection.status = active` and commission is owed → 409 `last_method`. Bank accounts: 409 `managed_by_provider`. |

#### Route 358 — POST `/v1/admin/finance/billing-methods/setup`

"+ Add a card ↗", Payout setup step 4 (SEPA mandate or card on file). **Gated:** no.
**Request** `{ "type": "sepa_debit | card" }`.
**Behaviour:** creates (once) a Stripe Customer for the partner on the platform account and a SetupIntent (`usage: off_session`; SEPA with mandate data). The website collects the IBAN/card with Stripe Elements; Odoo stores the method from webhook `setup_intent.succeeded` (98 row, `collection.status = active`, `mandateRef`).
**Response 201** `{ "provider": "stripe", "setupClientSecret": "seti_…", "providerCustomerId": "cus_…" }`. MA types → 422 `country_not_available`.

### P.8 Finance settings — routes 359, 360

- **359** GET `/v1/admin/finance/settings`
- **360** PATCH `/v1/admin/finance/settings`

```json
{ "feesFromPayoutsFirst": true, "doorCardEnabled": true, "doorCashEnabled": true, "payAtVenueDefault": true, "payoutCurrency": "EUR" }
```

| Field | Effect |
|---|---|
| `feesFromPayoutsFirst` | true: commission owed is netted from transfers before any debit (§ P.15). false: transfers are not reduced; owed commission is always invoiced and debited. |
| `doorCardEnabled`, `doorCashEnabled` | Route 184 refuses a disabled method (422 `door_method_disabled`); the door app hides it. |
| `payAtVenueDefault` | Default of `payAtVenueEnabled` in the event form for new events. Existing events unchanged. |
| `payoutCurrency` | Read-only (from the payout account); PATCH → 422 `read_only`. |

### P.9 Refund requests

### Shape — RefundRequest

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

- `policyCheck.result` ∈ `within | outside | required | unknown`. Computed server-side from the event's structured refund window (`effectiveRefundPolicy.windowHours`, § G.5b; placeholder `[YOUR REFUND POLICY]`): `required` when the event's date, time or venue changed after the booking was made, or the event is cancelled; `unknown` when no structured policy exists.
- `source` ∈ `guest | event_change` (`event_change` = the request was made after a change of the event, design "Event moved · Required").
- `status` ∈ `open | approved | declined | withdrawn`.

#### Route 361 — GET `/v1/admin/refund-requests`

**Query:** `status` (default `open`), `eventId`, `limit`, `cursor`. **Response:** `{ "items": [RefundRequest], "counts": { "open": 3 }, "nextCursor", "hasMore" }`.

#### Route 362 — POST `/v1/admin/refund-requests/:id/approve`

**Request** `{ "amountCents": null, "noteToGuest": "string | null" }` (`null` = full amount of the requested tickets).
Runs the refund engine (route 313): `kind: tickets` for the requested tickets, or `kind: partial` (tickets stay valid) when `amountCents` < the requested amount. `Idempotency-Key` required.
**Response 200** `{ "request": RefundRequest, "refund": RefundRecord }`. **Errors:** 409 `invalid_state` (not open), 422 `amount_too_high`.

#### Route 363 — POST `/v1/admin/refund-requests/:id/decline`

**Request** `{ "reason": "…" (required, 1..500, sent to the guest), "offerTransfer": true }`.
`offerTransfer` adds to the guest message that they can pass the ticket to a friend in the app (holder names are editable until doors open); no ticket transfer feature is specced. **200** RefundRequest. **Notifies:** guest `guest.refund_request_declined`.

#### Route 364 — POST `/v1/reservations/:id/refund-requests` (guest app)

The guest side of "Refund asked" (MISSING today: Phase 2 L.4 cancel only frees pay-at-venue seats).
**Auth:** consumer JWT, buyer of the reservation.
**Request** `{ "ticketIds": ["uuid"] | null, "message": "string | null" (≤ 500) }` (`null` = every paid ticket).
**Rules:** paid tickets only (free/unpaid → 422 `nothing_to_refund`); before the event ends (422 `event_ended`); one open request per reservation (409 `conflict`). Shows `refundRequest { status }` on the reservation (EXT Phase 4 § H.1) and `displayStatus = refundRequested` for the partner.
**Response 201** `{ "id", "status": "open", "policyCheck": {…} }`. **Notifies:** `refund.requested`.

Refunds started from the booking detail use route 313 directly (same engine); event cancel uses it for all bookings (§ G).

### P.10 Disputes (chargebacks)

### Shape — Dispute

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

`status` ∈ `needs_response | under_review | won | lost`. `reason` = provider reason code.

#### Route 365 — GET `/v1/admin/finance/disputes`

**Query:** `status`, `limit`, `cursor`. Rows created from webhook `charge.dispute.created` (§ P.19); the disputed amount (and the provider dispute fee, decision in § B) is withdrawn from the partner (ledger `dispute` + `fee` lines) and reinstated if won.

#### Route 366 — POST `/v1/admin/finance/disputes/:id/evidence`

**Request** `{ "include": ["scan_log", "checkin_time", "confirmation_email", "refund_policy"], "note": "string | null" (≤ 2000) }`.
**Behaviour:** Odoo builds the evidence from its own records (ticket scan log § K.3, check-in time, the confirmation email sent, the refund policy shown at checkout and accepted) and submits it to the provider through the API (the disputed charge is on GooSwing's platform account, so the partner cannot open it in Stripe: the design's "Open in Stripe ↗" link cannot work, see § B). One submission only.
**Response 200** Dispute (`under_review`). **Errors:** 409 `invalid_state` (already submitted / closed), 422 `deadline_passed`.

### P.11 Route 367 — GET `/v1/admin/finance/door-reconciliation`

"Door payments" tab of Finance. **Query:** `from`, `to`, `status`.

```json
{
  "items": [ { "eventId": "uuid", "eventTitle": "Deep House Session", "date": "2026-11-28", "staff": { "userId": "uuid", "name": "Inès L." }, "cardCents": 42000, "cashRecordedCents": 18000, "cashCountedCents": 18000, "gapCents": 0, "status": "matched" } ],
  "counts": { "toConfirm": 1 },
  "currency": "EUR"
}
```

One row per (event, staff member who collected). `status` ∈ `matched | gap | to_confirm` (`to_confirm` = cash recorded, not counted yet, event ended). Writes go through route 320 (§ K.9).

### P.12 Route 368 — GET `/v1/admin/finance/by-event`

"By event" tab. **Query:** `from`, `to`, `limit`, `cursor`.

```json
{ "items": [ {
  "eventId": "uuid", "title": "Deep House Session", "startsAt": "ISO",
  "place": { "venueName": "Studio Neuf", "isPartnerVenue": false, "isOffPlatform": false },
  "onlineCents": 842000, "doorCents": 68000, "refundsCents": 3000, "feesCents": 45600, "netCents": 861400,
  "payoutStatus": "scheduled", "currency": "EUR"
} ], "nextCursor": null, "hasMore": false }
```

`payoutStatus` ∈ `held` (event not ended / in hold period) `| scheduled` (transferred, in the next payout) `| paid | owed` (net negative). The design's "ROOM" column (Main room) has no backend concept; the venue name is returned instead. Organizer note: GooSwing pays the full net to the organizer that created the event (revenue sharing with partner venues is outside GooSwing).

### P.13 Statements and invoices

### Shape — Statement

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

`kind` ∈ `monthly | fee_invoice | annual`. `status` (monthly) ∈ `pending | paid_out | owed | debited | settled | debit_failed`.

- **369** GET `/v1/admin/finance/statements?year&kind` — list, newest first (Finance "Statements & billing" and Commission "Statements").
- **370** GET `/v1/admin/finance/statements/:id` — one statement with a fresh `pdfUrl`, and for `fee_invoice` the invoice data of the Invoice modal: `issuer { legalName, form, rcs, siret, vatNumber, address }` (GooSwing: LOVELOCK BIANCA SASU, `[[SIRET]]`, `[[TO VERIFY]]`), `customer { legalName, address, vatNumber }`, `lines [{ label, amountExclVatCents, vatRate, vatCents }]`, `totalExclVatCents`, `vatCents`, `totalCents`, `issuedAt`.

PDFs are generated by Odoo when the statement is created (§ P.18) and served by signed, short-lived URLs (never public permanent URLs).

### P.14 Billing details and finance exports

#### Routes 371, 372 — billing details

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

**Rules:** `legalName` and `registrationNumber` mirror the verification legal info (single source, § E.5); once the partner is verified they are read-only here (PUT with a different value → 409 `locked_by_verification`: change them through verification, which re-verifies). `registrationNumber` FR = 14-digit SIRET. `vatNumber` format check (+ VIES check when possible, 422 `invalid_vat_number`). `ticketVatRate` ∈ 5.5, 10, 20 or null (`[CHECK WITH YOUR ACCOUNTANT]`). Used on statements, invoices and the tax report.

#### Exports (§ A.5)

| Kind | Filters | Formats | Content |
|---|---|---|---|
| `transactions` | `from, to, type, eventId, q` | csv, xlsx | LedgerLine columns |
| `statement` | `month` or `from, to` | pdf, csv | Statement for any period ("Export statement") |
| `tax_report` | `year` | pdf, csv | Per month: gross sales (online, door), refunds, partner fees, VAT on tickets at `ticketVatRate`, GooSwing fees invoiced and their VAT ("sales, refunds, fees and VAT per month") |

### P.15 Commission and netting

Commission & statements page: "One balance for online and venue payments. We pay you your online sales minus the commission you owe on venue payments."

**Rules (server)**
- **Online commission** (`onlineCommissionBps`, `[YOUR FEE %]`): on every paid online booking, on the ticket price paid. Not charged on refunded or cancelled amounts; free tickets and guest lists → none. Kept at transfer time.
- **Venue-payment commission** (`venueCommissionBps`): on pay-at-venue tickets paid outside GooSwing, **counted** when (a) the ticket was checked in at the door (route 182), or (b) the holder's presence was verified during the event: venue-code unlock (route 161) by that ticket holder, or the consented app signal (route 376). No-show without a signal → not counted. Amount basis = the ticket's charged (door) price.
- **Netting:** at each transfer, owed venue commission is deducted from the transfer when `feesFromPayoutsFirst = true`.
- **Monthly statement (1st):** online sales, commissions, transfers, owed. If still owed: debited on the 5th through `collection.method` (SEPA/card), or invoiced with `[PAYMENT TERMS]` (MA). `commission.debit_upcoming` 3 days before. A failed debit → statement `debit_failed`, retried once, then sales of new paid events blocked (decision in § B).
- **Disputed lines** (§ P.16) are excluded from netting and debit until decided.

### Shape — CommissionLine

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

`channel` ∈ `online | venue`. `statusReason` ∈ `paid | refunded | cancelled | scanned | presence_verified | no_checkin | free`. `dispute` is `null` when none; `status` ∈ `open | accepted | rejected`.

#### Route 373 — GET `/v1/admin/finance/commission`

**Query:** `month=YYYY-MM` (default current).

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

`net.kind` ∈ `payout | owed`; for `owed`, `collectionMethod` and the debit date are set. `onlineSalesCents` is after refunds.

#### Route 374 — GET `/v1/admin/finance/commission/lines`

**Query:** `month`, `channel` (`online | venue`), `counted` (`true | false`), `limit`, `cursor`. Items: CommissionLine. Filters match the design chips All / Online / At the venue / Counted / Not counted.

### P.16 Route 375 — POST `/v1/admin/finance/commission/lines/:id/dispute`

"Dispute this line" (counted venue lines only).
**Request** `{ "reason": "guest_no_show | refunded_at_door | wrong_amount", "details": "string | null" (≤ 1000) }`.
**Rules:** only `counted` lines (422 `not_counted`); within `[DISPUTE WINDOW]` after the month's statement (422 `dispute_window_closed`); one dispute per line (409 `conflict`). The commission is put on hold; GooSwing staff decide in the back office (`accepted` → commission removed; `rejected` → kept, with a reason).
**Response 201** CommissionLine. **Notifies:** `commission.dispute_decided` on decision.

### P.17 Route 376 — POST `/v1/events/:id/presence` (guest app, consented presence signal)

Proof that a pay-at-venue ticket holder was at the event when the door did not scan them. **P3**; v1 counts only door scans and venue-code unlocks (route 161).
**Auth:** consumer JWT. **Request** `{ "method": "geofence", "consent": true, "lat": 48.86, "lng": 2.37, "accuracyM": 30 }`.
**Rules:** caller holds a valid ticket for the event (403 `no_ticket`); event live (`startsAt ≤ now < endsAt`, 422 `not_live`); `consent` must be true (422 `consent_required`; the app asks once per event, opt-in, GDPR); point within `[PRESENCE RADIUS]` of the venue (422 `out_of_range`). Store only `{userId, eventId, at, method}`; coordinates are not kept. Idempotent per (user, event).
**Response 201** `{ "verified": true }`.

### P.18 Background jobs (finance and this part)

| Job | Schedule | Effect |
|---|---|---|
| Event release & transfer | hourly | Events ended + `[HOLD PERIOD]`: compute net per event (online − refunds − commission − card fees − owed venue commission if netting) and create the Stripe transfer; ledger lines. |
| Monthly statement | 1st of the month, 06:00 partner TZ | Statement + GooSwing fee invoice (Odoo, PDF), email, `statement.available`. |
| Commission debit | 5th of the month | Off-session PaymentIntent (SEPA/card) for `owedCents`; `debit_failed` handling. |
| Payout/account sync | every 6 h (fallback to webhooks) | Refresh account status, balance cache, payouts. |
| Daily sales summary | 09:00 partner TZ | Email `sales.daily_summary` (pref `dailySummary`). |
| Ban expiry | hourly | Bans past `until` → lifted, tag recomputed. |
| Guest retention | daily | § L.0 / L.8 erasure after `[RETENTION PERIOD]`. |
| Guest tags | nightly + on booking/check-in | § L.1 computed tags, guest aggregates. |
| External reviews sync | daily | § M.5. |
| Review themes | nightly | § M.6. |
| Analytics aggregates | nightly + hourly for today | § O.3, dashboard. |
| Notifications purge | daily | Delete items older than 90 days. |
| Payment links expiry | hourly | Manual bookings (§ J.4) with an unpaid link after event start → `expired`, seats freed. |

### P.19 EXT route 150 — POST `/v1/webhooks/payments/:provider` (Stripe Connect and disputes)

Add `:provider = stripe_connect` (separate Stripe endpoint and signing secret for Connect events). Verify the signature, store the provider event id, process idempotently.

| Stripe event | Effect in Odoo |
|---|---|
| `account.updated` | PayoutAccount `status`, `chargesEnabled`, `payoutsEnabled`, `requirementsDue`; notifies `payout_account.requirements_due` when new items are due. |
| `account.external_account.created / updated / deleted` | Bank account rows (route 98). |
| `payout.created / updated / paid / failed / canceled` | Payout rows (96/97), ledger `payout` lines; `payout.scheduled/paid/failed` notifications. |
| `transfer.created / reversed` | Ledger, `payoutStatus` per event. |
| `charge.refunded`, `refund.updated` | RefundRecord `succeeded/failed` (§ J.6). |
| `charge.dispute.created / updated / closed / funds_withdrawn / funds_reinstated` | Dispute rows (§ P.10), ledger `dispute` lines, `dispute.created/closed` notifications. |
| `setup_intent.succeeded`, `mandate.updated`, `payment_method.detached` | Billing methods (98), `collection.status`. |
| `payment_intent.succeeded / payment_failed` (commission debits) | Statement `debited` / `debit_failed`. |
| `checkout.session.completed` / `payment_intent.succeeded` (payment links of § J.4, Tap to Pay of route 184) | Tickets `paid`, booking `confirmed`. |

### P.20 Morocco (open question)

Stripe does not onboard Moroccan businesses (Phase 4 § N.1). The design plans: MA payouts by local bank transfer (RIB, 24 digits) from GooSwing's Moroccan entity through `[LOCAL PAYOUT PROVIDER]` (weekly batch, MAD), or a payout wallet (`[PROVIDER, e.g. Payoneer / Wise]`, EUR/USD); MA collection by bank transfer on invoice (`[PAYMENT TERMS]`) or Moroccan card via `[LOCAL PAYMENT PROVIDER]`; guest payments in MAD (CMI or other). The routes above are provider-agnostic (`method`, `provider`, onboarding link). Until the provider is chosen, MA values return 422 `country_not_available`. OPTIDEEP to say which provider(s) and whether payouts are manual batches from Odoo accounting.

---

**Excluded in J–P (met in the design, not specced):** Community (reports to review, group member flag data, posts reach), Inbox / messaging ("Message in the app", saved replies), Line-up (music requests by artist, artists with access), Marketing (whole page "Coming soon": campaigns, audiences, tracking links, featured, marketing consent), music blocklist and playlist import/export (handlers without buttons), user social (186–211).

---

## Q. Bugs found on the live API

Checked on 2026-12-07 with GET calls only (no partner test account exists, see Q.3). Items already in the Phase 4 follow-up of 2026-12-05 (F1–F9) are not repeated, except where the new site depends on them.

### Q.1 To fix before the new site can launch

| # | Route | What is wrong today | Expected |
|---|---|---|---|
| Q1 | 78 / 79 | Bug B1, still open: an ISO `startsAt` is refused with 400, and Odoo-format dates give 500. The admin site retries as a workaround. | ISO-8601 accepted (§ A.1). § G.8 depends on it. |
| Q2 | 78 / 79 → 1, 75, 116–118 | Todo F3: `partyTypes` empty on every event, `musicStyles` on most. Tags are not saved or returned by type. | Tags saved and returned grouped by type. The explore chips depend on it. |
| Q3 | 61 | Creates a stub organizer and an `admin` membership for **every** signed-in user, so any app user who opens the partner login becomes a partner. | Creates the profile only (§ D.4). Clean up the stub organizers (§ D.4 migration). |
| Q4 | 60 | `needsOnboarding` is derived from the organizer's `city` being null; a user who isn't provisioned gets `role: "dj"`. | A rule based on memberships (§ D.3). |
| Q5 | 65 | Drops `addressLine1`, `region` and `postalCode` (the admin site patches them with 84 afterwards). Requires `venue.name`; has no `partnerType`. | Saves the address; `partnerType` required; venue only for venue partners (§ D.6). |
| Q6 | 64, 66, 71 | Live: `allowed: ["admin"]`. The Phase 3 doc says any role. | 64: any signed-in user. 66 / 71: owner, admin, and members read what they need (§ F.1). |
| Q7 | 109–110 | Live: `allowed: ["admin"]`. The doc says owner only. | Owner and admin (§ F.2). Route 110 retired. |
| Q8 | 63 | Accepts `email`, although Clerk owns the email (Phase 4 § K.1). | Refuse `email` (§ S.2). |
| Q9 | 33 | `GET /v1/organizers/:id/similar` answers an HTML 404. | Implement it (Phase 2 § I.6), anonymous (§ C.1). |
| Q10 | 128 / 129 | No `slug`, no `capacity` on the venue shape. | § C.2 and § H.11. |
| Q11 | 157 | With 0 reviews, `rating` is `null` and `reviewCount` is `null` (follow-up Q5). | `rating: null` only, as Phase 4 § D.1 says. |
| Q12 | 127 / tags | The catalog has a junk tag `seed:tanger` with `type: null`. `/v1/public/tags` rejects `interest` and `access`. | Delete the junk tag; document the allowed types (§ A.1). |

### Q.2 Differences between the docs and the backend (fix with the matching section)

| # | Route | What is wrong | Fixed by |
|---|---|---|---|
| Q20 | 86 | `followerCount` counts the organizer's followers, and `reviewScore` uses event reviews. The design means the venue's followers and the venue's reviews. | § I.7 |
| Q21 | 81 | The Phase 3 doc copies the venue cover from the organizer; Phase 4 § R.2 gives the venue its own cover with a fallback. | § I.1 |
| Q22 | Phase 4 § L.3 | "Venue media = the organizer's gallery" breaks for partners with several venues. | § I.5 |
| Q23 | 121 / 122, 116 | The public venue is slim (no cover, capacity, description, `organizerId`, postal code), and `PublicEventCard` has no `organizerId`. The old admin site's discover pages show no venue covers because of this. | Not needed by the new site (it uses 1 / 128 / 129, § C.1); retire with the old site. |
| Q24 | 90 / 91 | No `bookingRef` in the admin order shapes (only on the guest routes). | § J.1, § J.3 |
| Q25 | `/v1/admin/orders/export` | Doesn't exist (a 403 comes only from matching `/orders/:id`). | § A.5, kind `bookings` |
| Q26 | 94 | Counts reservations; the design counts tickets. | § K.1 |
| Q27 | 182 / 184 / 185 | Failed scans are not stored; there is no `banned` result; who scanned, who collected and how are not stored; `currency` is missing on 185 items (follow-up A9). | § K.2–K.4 |
| Q28 | 178 / 179 | Tracks can be edited only in draft; delete is draft-only; reopening a closed list is unspecified (follow-up A6). | § N.2 |
| Q29 | 102–107 | Admin only. The design lets Social members reply; the DELETE of 107 is unconfirmed live. | § M |
| Q30 | 95 vs 114 | Two revenue definitions (payments ledger vs reservation totals). | § A.1, § O.0 |
| Q31 | 96 / 97, 99 | The `payouts` table may never be filled (Phase 3 § T10). Route 99 takes bank details as free JSON, which is unsafe. | § P (rows from Stripe webhooks; 99 deprecated) |
| Q32 | Check-in times | `checkedInAt` must come from real scans (Phase 3 T7 / T8). | § K.3 |
| Q33 | 171 | Promises the data export in 48 h; the page says 1 month. | Copy fix; § S.6 |

### Q.3 Test data needed

There is **no partner test account**. That is why every admin response shape (60–115, 172–185) has been checked only for existence and role rules, never for content.

Please create the following on staging:

- one **venue partner** and one **organizer partner**, each with a Clerk test user as owner (`+clerk_test` emails), plus one admin and one member with `entry` + `music`;
- for each: 3 events, at least one with pay at venue and one repeating; 20 bookings; a few reviews; one vote list;
- one partner left in `needed` verification status.

---

## R. Business values still missing (placeholders)

The fee, payout, commission and VAT values below are needed only when payments start (§ A.9); the others are needed now.

The design leaves these as placeholders. The backend stores most of them in the platform config (route 229) or the fee plan (§ P.0), so they can change without a release. **GoSwing must provide the values.**

| Placeholder in the design | Meaning | Where the backend keeps it | Used on |
|---|---|---|---|
| `[YOUR FEE %]`, `[[FEE %]]`, `[COMMISSION]`, `[NET AMOUNT]`, `[YOUR PRICING…]` | Partner commission on online sales | fee plan `onlineCommissionBps` (default in 229 `partnerCommission`) | finance, event view revenue split, verification, help, partner pages |
| (implied) `[VENUE FEE %]` | Commission on pay-at-venue tickets | fee plan `venueCommissionBps` | commission page |
| `[[SERVICE_FEE]]`, `[[AMOUNT OR %]]` | Guest service fee | fee plan `guestServiceFee*` (default in 229 `serviceFee`) | event page, booking detail, legal |
| `[HOLD PERIOD]` | Days after the event before online sales are paid out | 229 `payouts.holdDays` | payout setup, help |
| `[MINIMUM PAYOUT]` | Smallest payout | 229 `payouts.minimumCents` | payout setup |
| `[[SCHEDULE]]`, `[YOUR PAYOUT TERMS…]` | Default payout schedule | 229 `payouts` | help, create-event page |
| "1 %" instant payout fee | Fee for an instant payout | 229 `payouts.instantFeeBps` | pay out now |
| `[DISPUTE WINDOW]` | Days to contest a commission line | 229 `commission.disputeWindowDays` | commission page |
| `[YOUR REFUND POLICY]` | The wording of the "GooSwing standard" refund policy, and its window | 229 `refunds.standardText`, `refunds.standardWindowHours` (`[STANDARD REFUND WINDOW]`) | event form, venue and org page edit, event page |
| `[RETENTION PERIOD]`, `[RETENTION PERIOD AFTER CLOSURE]` | How long guest data and KYB documents are kept | 229 `privacy.guestDataRetentionMonths`, `privacy.kybDocumentRetentionMonths` + retention jobs | guests page, help, verification |
| `[RESPONSE TIME]`, "within 24 h" vs "2 business days", "usually within 2 business days" | Support and verification response times | 229 `support.*`, `verification.reviewBusinessDays` | talk to sales, help, onboarding, verification |
| `Version [[1.0]] — [[DATE]]`, `[[VERSION]]`, `[[DATE]]` | The partner agreement version | agreement versions (§ E, route 238) | verification, agreement banner, legal |
| `[LEGAL ENTITY NAME]`, `[SIRET]`, `[[SIRET]]`, `[FR VAT NUMBER]`, `[[TO VERIFY]]` | GoSwing's legal identity on invoices | Odoo company settings | statements, invoices, legal |
| `[CHECK WITH YOUR ACCOUNTANT]`, `[TIN FORMAT TO CONFIRM WITH ACCOUNTANT]` | VAT rate on tickets, DAC7 tax ID formats | fee plan / legal info validation | finance, verification |
| `[PAYOUT PROVIDER]`, `[LOCAL PAYOUT PROVIDER]`, `[LOCAL PAYMENT PROVIDER]`, `[FEES]`, `[PAYMENT TERMS]` | Morocco providers and terms | § P.20 | payout setup |
| "Kbis less than 3 months", "max 10 MB" | Verification document rules | § E.3 validation | verification |
| `[GROUP NOTIF THRESHOLD]` (proposed 4), `[MAX PARTNERS PER USER]` (proposed 5), `[PRESENCE RADIUS]`, `[RATE LIMIT]`, `[SMS COUNTRIES]`, `[RECHECK DELAY]`, `[ACTIVITY RETENTION]`, `[REVIEW TIME]` | Values this spec introduces | 229 or server constants | § O.9, § D, § P.17, § C, § E.7, § F.5 |
| `[YOUR DOMAIN]`, `[[DOMAIN]]`, `[sales@YOUR DOMAIN]`, `[YOUR PHONE]`, `[WEB BASE URL]` | The public domain (goswing.app or gooswing.com?) and contact details | website config (our side) | share links (`publicUrl`), legal, talk to sales |
| `[APP STORE URL]`, `[GOOGLE PLAY URL]`, `[INSTAGRAM URL]`, `[TIKTOK URL]`, `[LINKEDIN URL]` | Store and social links | website config (our side) | home, get the app, footer |

Static copy is not backend work. That covers the legal texts (about 40 `[[…]]` placeholders), the about page story, the help FAQ, and the sample figures on the marketing pages. We handle it in the website repo.

---

## S. Account, settings and help

Account settings is the **personal** account of the signed-in user (any role), same GooSwing account as in the app ("your guest profile stays private from your partner team"). Left nav: My profile, Partner profiles, Language & region, Notifications, Security & sign-in, Legal documents, Export my data, Delete account. Pending partners are redirected to Verification (§ D.9).

New routes in this section: 253–255.

### S.1 Screen → backend map

| Section | Backend |
| --- | --- |
| My profile | 62 / 63 (EXT § S.2), avatar 115 `kind: avatar` or 169; verification card from 60 `activePartner.verificationStatus` |
| Partner profiles | 232 list, 233 leave, "Open workspace" = switch `X-Organizer-Id`, "+ Add a venue / organizer profile" = onboarding 64 → 65 (§ D) |
| Language & region | `/v1/me/settings` R14 / R15 (EXT § S.3) |
| Notifications | **253 / 254** |
| Security & sign-in | Clerk only (§ S.5) |
| Legal documents | 234 (agreement signature), 240 (signed PDF), static legal pages |
| Export my data | 171 (EXT § S.6) |
| Delete account | 13 + phase 4 K.4 grace period, 170 cancel (EXT § S.7), 250 transfer ownership |

**Organizer page, organizer page edit, partner venues** (`orgPage`, `orgPageEdit`, `partners`): specified in **§ I** (organizer profile fields, stats, deactivate, hosting requests, partner venues). Nothing extra here.

### S.2 EXT routes 62 / 63 — profile

**Uses (live):** 62 GET, 63 PATCH `/v1/admin/me/profile` (`displayName`, `phone`, `occupation`, `avatarUrl`).

| Change | Detail |
| --- | --- |
| `email` read-only | Email is owned by Clerk (phase 4 K.1). Route 63 must reject `email` with `400 validation_failed` (`details.fields.email: "managed_by_clerk"`); the web changes email through Clerk. Odoo refreshes the stored email from the Clerk JWT / webhook. Today 63 accepts it (live bug). |
| One avatar | `avatarUrl` (admin profile) and the app profile avatar (169) are the **same field**. Writing either updates both. |
| `initials` | returned by 62 (derived server-side, already stored by 61). |
| Access | any signed-in user, exempt from `X-Organizer-Id`, not gated. |

The "Job title" field = `occupation` (≤ 100).

### S.3 EXT routes 14 / 15 — `/v1/me/settings` (language, time zone, date format)

One settings object for the app and the workspace (same account). Language already exists (`fr | en`, follow-up Q2).

| Field | Type | Notes |
| --- | --- | --- |
| `language` | `fr \| en` | existing. Also set by the workspace header FR/EN switch and by onboarding (`personal.language`). Drives emails and push language. |
| `timeZone` | IANA string | new. Default: timezone of the active partner's first venue, else `Europe/Paris`. Accept any valid IANA zone (`400 validation_failed` otherwise); the UI offers `Europe/Paris`, `Africa/Casablanca`. Used for the 09:00 daily summary and dates in emails. |
| `dateFormat` | `dmy_24h \| mdy_12h` | new, default `dmy_24h` ("28/11/2026 · 24 h" / "11/28/2026 · 12 h"). Display only. |

Currency is not a user setting: amounts are shown in the partner's `currency` (route 60 `activePartner.currency`, EUR or MAD). The design's Currency select is read-only.

### S.4 Notification preferences (partner)

Seven partner notification types, each with an email and a push switch, **per user and per partner** (a user can want bookings emails for one partner and not another). Consumer preferences (routes 16 / 17) are unchanged and separate.

| `type` | Label | Email default | Push default | Who can have it |
| --- | --- | --- | --- | --- |
| `newBooking` | New bookings (each ticket sold) | on | off | owner, admin |
| `dailySummary` | Daily sales summary (every morning 9:00) | on | — (email only) | owner, admin |
| `hostingRequest` | Hosting requests (organizers asking to use your venue) | on | on | owner, admin of a **venue** partner |
| `reportsReviews` | Reports & reviews to answer | on | on | owner, admin |
| `refundsDisputes` | Refund requests & disputes | on | on | owner, admin |
| `payouts` | Payouts (sent and failed) | on | off | owner, admin |
| `teamActivity` | Team activity (invites accepted, permission changes) | off | off | owner, admin |

The in-app notification feed (bell) is not affected by these switches; they only control email and push. Mandatory messages (verification decisions, agreement updates, security, payout failures requiring action) are always sent.

#### Route 253 — GET `/v1/admin/me/notification-preferences`

**Access:** owner, admin (of the active partner). Not gated.

**Response 200**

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

`channels` = the switches the UI may show. `hostingRequest` is omitted for organizer partners. Defaults (table above) are returned until the user changes something.

#### Route 254 — PATCH `/v1/admin/me/notification-preferences`

**Access:** owner, admin. Not gated.

**Request**

```json
{ "items": [ { "type": "teamActivity", "email": true }, { "type": "newBooking", "push": true } ] }
```

**Response 200:** same as 253.

**Rules:** partial update per item. Unknown `type`, a type not available for this partner type, or a channel not in `channels` → `400 validation_failed`. Stored on the membership; deleted with it (233, 113). The notification workers (§ O) read these before sending email / push; the daily summary job runs at 09:00 in each recipient's `timeZone`.
**Errors:** `400 validation_failed`.

### S.5 Security & sign-in

No Odoo route. Password change, two-step verification (TOTP), sessions list and "Sign out everywhere else" are done with the Clerk frontend SDK.

- "Last changed 3 months ago": show only if Clerk exposes the password change date; otherwise drop the line (our side).
- Step-up: Odoo checks the Clerk factor verification age (`fva` claim) on sensitive routes: 250 (transfer ownership, § F.4) and the payout-changing routes (§ P). Recommendation shown in the UI ("Recommended for Admins…") is not enforced.
- Login history alternative: route 22 `GET /v1/me/login-history` (live) if the design wants Odoo-side history; not needed with Clerk sessions.

### S.6 EXT route 171 — POST `/v1/me/data-export`

**Uses (live):** 171. Changes:

| Change | Detail |
| --- | --- |
| Scope | add the partner side of the user: memberships (§ D.1), invitations sent and received, activity rows where the user is the actor (§ F.5), support requests (226 / 255), consents and agreement signatures by the user. Not the partners' business data (bookings, finances), which belong to the partner. |
| Delay | the route promises 48 h, the page says "within 1 month" (GDPR maximum). Keep 48 h as the target; the page copy should say "usually within 48 hours, at most 1 month". |

### S.7 EXT route 13 — POST `/v1/me/profile/delete` (delete account)

**Uses (live):** 13 with the phase 4 K.4 30-day grace period, 170 cancel. Changes:

| Rule | Detail |
| --- | --- |
| Sole owner | if the user is `owner` of any non-archived partner → `409 sole_owner` with `details.partners: [{ organizerId, name }]`. The user must transfer ownership (250) or deactivate / close that partner (§ I) first. |
| Memberships | at the start of the grace period every non-owner membership is removed (activity `member.left`), pending invitations sent by the user stay valid. |
| Activity log | rows keep the action, actor becomes "Deleted user" after the grace period. |
| Signatures, consents | kept (legal proof), detached from the deleted profile after the grace period (name kept as signed). |

### S.8 Help center and contact support

**Help center content is static** (16 topics, Q&A, deep links, FR/EN) in the website repo (or a CMS later). Search is client-side. "Was this helpful?" goes to web analytics. No Odoo route.

#### Route 255 — POST `/v1/admin/support-requests`

Workspace "Contact support" modal (and "Email us"). Same ticket model as route 226.

**Access:** any member of the active partner (owner, admin, member), including pending partners. Not gated. `Idempotency-Key` required.

**Request**

```json
{
  "topic": "payments_payouts",
  "message": "My payout of 30 Nov did not arrive.",
  "diagnostics": { "userAgent": "Mozilla/5.0 …", "screen": "1440x900", "url": "/v/finance", "appVersion": null }
}
```

| Field | Rule |
| --- | --- |
| `topic` | required, `tickets_bookings | payments_payouts | door_checkin | my_account | other` |
| `message` | required, 1..5000 |
| `diagnostics` | optional (the "Attach diagnostic info" switch); each string ≤ 500 |

**Response 201**

```json
{ "reference": "SUP-482914", "expectedResponseHours": 24 }
```

**Rules:** the server attaches the user (id, name, email), the active partner (id, name, type, verification status) and the membership role. Language = user's `language`. Rate limit 10 per user per day (`429 rate_limited`). Acknowledgement email with the reference. `expectedResponseHours` from route 229 (`support.partnerResponseHours`).
**Notifies:** `support.request_created` (partner support team).
**Errors:** `400 validation_failed`, `429 rate_limited`.

### S.9 Error codes introduced in §§ C–S

| Code | HTTP | Where |
| --- | --- | --- |
| `invalid_api_key` | 401 | any route called with an unknown / revoked `X-Api-Key` (§ C.1) |
| `gone` | 410 | 220 (deleted entity) |
| `unsupported_country` | 422 | 224 |
| `partner_type_immutable` | 422 | 67 (partnerType change) |
| `venue_required` / `venue_not_allowed` | 422 | 65 |
| `unknown_upload` | 422 | 65 (URL not uploaded by the caller) |
| `agreement_version_outdated` | 409 | 65, 239 |
| `agreement_not_accepted` | 403 | 79 publish, 145 / 148 after `acceptBy` (§ E.6) |
| `owner_cannot_leave` | 409 | 233 |
| `verification_locked` | 409 | 235, 236, 237, 241 |
| `verification_incomplete` | 422 | 241 (`details.missing`) |
| `legal_info_required` | 422 | 239 |
| `file_rejected` | 422 | 235 (type or virus check) |
| `owner_protected` | 409 | 112, 113 |
| `cannot_edit_self` | 409 | 112, 113 |
| `unknown_event` | 422 | 112, 242 (`details.eventIds`) |
| `already_member` | 409 | 242 |
| `invitation_exists` | 409 | 242 |
| `invitation_not_pending` | 409 | 244, 245, 246, 248, 249 |
| `invitation_expired` / `invitation_revoked` | 410 | 246, 248, 249 |
| `invitation_recipient_mismatch` | 403 | 248, 249 |
| `step_up_required` | 403 | 250 (same step-up rule as § P) |
| `sole_owner` | 409 | 13 |

`organizer_required`, `not_a_member`, `forbidden_permission`, `partner_not_verified` are defined in § A.2–A.4.

### S.10 Notification events

The events produced by §§ C–S (sales leads, support requests, DSA reports, partner created, verification, agreement, team) are listed with all the others in the catalog in § O.9.

---

## T. Implementation order

The new website is already built (§ V.2). Each route lights up its screen as soon as it is live, and the current admin site keeps working until the switch. Please ship in this order. Each step is usable on its own.

### Step 1 — Foundations (blocks everything)

- **Bugs:** § Q.1 (Q1–Q12).
- **Staging data:** § Q.3, partner test accounts and data.
- **§ A:**
  - `X-Organizer-Id` (A.2), the role model and its migration (A.3, § F.1, § F.6);
  - the error codes (A.8);
  - exports 215–216.
- **§ C.1:** anonymous reads with `X-Api-Key` on the listed app routes, and **the website key itself** (§ V.1).
- **§ C.2:** slugs, plus route 220.

### Step 2 — Public site and partner sign-up

- **§ C:** the EXT fields on events and venues, 225–227 (forms) and 229 (platform config).
- **§ D:** EXT 60, 61, 64, 65, 115, plus 231 (setup) and 232 (memberships).
- **§ E:** 234–239 and 241 (verification and agreement), and the § E.8 gate.
- **§ F:** EXT 109 / 112 / 113, plus 242–249 (invitations).
- **§ S:** EXT 13 (`sole_owner`), EXT 63, and 255 (workspace support).

### Step 3 — Workspace core

- **§ G:**
  - EXT 75, 76, 77, 78 / 79: publishing, the ticket builder base kinds, RefundPolicy;
  - 265, 268, 269, 270.
- **§ H:** 275–280.
- **§ I:** EXT 66 / 67, 81–84, 86, 87.
- **§ J:** EXT 90 / 91, plus 310–315 (311 and 313 in test mode, § A.9).
- **§ K:** EXT 94, 182, 184, 185, plus 316, 317, 319, 320.
- **§ L:** 322–330, and the retention job.
- **§ M:** EXT 102, plus 331–333.
- **§ O:** 343 (dashboard), 344 (attention), 346–348 (notifications, search), and the O.9 catalog.
- **§ O.4:** booking `source` / `channel` on 145 / L.1. It is cheap now and needed for analytics later.

### Step 4 — Payments (not now: only when GoSwing starts payments, § A.9)

- **§ P:** 349 and 351–374, EXT 96–101, EXT 150 (Connect webhooks), the § P.6 gate, the transfer / statement / debit jobs, and the exports `transactions`, `statement`, `tax_report`.
- **Prerequisite:** decisions B1–B3, B10, B11, B15–B17.

### Step 5 — After launch

**Public site and partner sign-up:**
- 221–223 (public organizers, sitemap, organizer venues), 224 (app-link SMS);
- 230 (onboarding draft), 233 (leave a partner);
- 240 (signed PDF), agreement updates, re-verification (§ E.7);
- 250 (transfer ownership), 252 (activity log; start writing rows in step 2), 253 / 254 (notification preferences);
- EXT 14 / 15 and 171.

**Events and venues:**
- 267 (duplicate), 271–273 (series), 274 (staff), 281;
- 282–294 (venue deactivate, galleries, Google, organizer stats and deactivate);
- the advanced ticket kinds (waves, multi-day, student, group, duo, fast track, zones), and `audience` tags.

**Door, reviews, music, analytics:**
- 318, 321, 334;
- 336–342 (playlists), EXT 108, EXT 176–179;
- 345 (analytics), 350, 375.

### Step 6 — Later

- 228 (consent log), 251 (artists with access);
- 266 (preview push), 335 (review themes), 376 (presence signal);
- profile visit counting (§ O.5), the full Google review sync, the Morocco providers;
- retiring `/v1/public/*` 116–125 and routes 110 / 111 with the old admin site.

---

## U. Route index (new routes)

| Route | Method and path | § |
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
| 228 | POST `/v1/public/consents` (optional, P3) | C |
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
| 282 / 283 | deactivate / reactivate a venue | I |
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
| 311 | POST `/v1/admin/orders` (manual booking) | J |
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
| 352 | POST `/v1/admin/finance/payouts` (pay out now) | P |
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
| 364 | POST `/v1/reservations/:id/refund-requests` (guest app) | P |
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
| 376 | POST `/v1/events/:id/presence` (guest app, consented presence signal) | P |

---

## V. Website status and handover (2026-12-08)

### V.1 Action needed: generate the website API key

The new website's server reads the anonymous routes of § C.1 with a server-to-server key. **Please generate it.** It is the first item of step 1 (§ T).

| Item | What we need |
|---|---|
| Header | `X-Api-Key: <key>`, as already allowed for `/v1/public/*` (Phase 3 § A.1). |
| Format | At least 32 random bytes, URL-safe (for example 43 characters of base64url). |
| Environments | One key per environment you run: production, and staging if staging has its own API. Tell us which base URL each key is for. |
| Accepted on | The anonymous reads of § C.1 (routes 1, 2, 3, 5, 6, 28, 29, 31–33, 126–132, 136, 157, 158, 162), the `/v1/public/*` routes (116–127, 220–222, 224–229, 238), route 223, and route 246. With the key and no JWT, these answer in anonymous mode (§ C.1 rules: "nobody" user fields, published and verified content only). |
| Refused on | Everything else: `/v1/admin/*`, `/v1/me/*`, and every write except the public forms 224–228. The key never acts as a user. |
| Visitor IP | Our server sends `X-Client-Ip` on the public forms (224–228). Trust it only together with a valid key. Reads are cached by our server for 60 s, so on reads only the per-key limit is meaningful. |
| Rotation | Accept two active keys at once, so we can rotate without downtime. Revoked or unknown key → `401 invalid_api_key`. |
| Delivery | Send the key privately to Mehdi (a password-manager share or a one-time secret link). **Never** in an email body, a ticket, a chat or this document. We store it as a sensitive variable on Vercel (`GOOSWING_API_KEY`); it never reaches a browser. |

Until the key and § C.1 are live, the website uses the `/v1/public/*` routes 116–118 and 120–125 instead. **Keep them unchanged** until we tell you the website has switched. When § C.1 ships, the website switches by itself: no website release is needed.

### V.2 The website is built against this spec

The new website (repository `goswing-admin`, branch `claude/peaceful-newton-eqpjlg`) is built: public site, partner pages, sign-up and onboarding, and every workspace screen of this spec (Community, Inbox, Line-up and Marketing excluded; finance shown as "Coming soon" per § A.9). It is not in production yet.

- **Paths checked automatically.** The website calls 168 distinct API paths. Every one of them is a path defined in this spec or in Phases 2–4. Please keep the paths and shapes exactly as written; if one must change, tell us first.
- **Live check (2026-12-08).** None of the 57 new `GET` routes of § U is deployed yet (all answer an HTML 404). The website shows those blocks as "not available yet" for now; each one lights up as soon as its route ships, without a website release.
- **Test mode.** The website follows § A.9: no payment, payout or commission screen, cancellations without money wording, manual bookings free or pay-at-venue only.

### V.3 How the website tells "not deployed" from a real error

The website decides from the response alone, so these rules matter:

| Response | The website reads it as |
|---|---|
| HTML (or empty) `404`, `405` or `501` | The route is **not deployed**: the block is hidden or shows "not available yet". |
| JSON `{ "error": { "code", "message", "details" } }` with `404` | The resource does not exist (a real "not found"). |
| JSON `403` (`forbidden_permission`, `partner_not_verified`, `not_a_member`…) | No access: the action is hidden or the page says why. |
| Any other JSON error | Shown as an error with its `code`. |

So once a route is deployed, **every error it returns must be JSON** in the Phase 2 error shape, never an HTML page, including `404` for a missing id and errors raised by Odoo itself.

### V.4 Path collisions to avoid

Some new literal paths sit next to older routes with a parameter. Today they are caught by the older route, for example `GET /v1/admin/orders/summary` answers `401` from route 91 (`/v1/admin/orders/:id`) instead of `404`. Register the literal path **before** the parameter route, or match the parameter as a UUID only:

| New route | Caught today by |
|---|---|
| 310 `GET /v1/admin/orders/summary` | route 91 `GET /v1/admin/orders/:id` |
| 243 `GET /v1/admin/team/invitations`, 242 `POST …/team/invitations`, 244 / 245 | routes 112 / 113 `…/team/:memberId` |
| 251 `GET /v1/admin/team/artists`, 250 `POST /v1/admin/team/transfer-ownership` | routes 112 / 113 `…/team/:memberId` |

Please check the same thing for every new path under an existing `:id` segment (events, venues, bookings, guests, reviews).

### V.5 What helps us most, in order

1. The API key (V.1) and § C.1 anonymous mode: the public pages get photos, ratings, opening hours and follower counts.
2. § Q bugs and route 60 with `activePartner`, `membership` and `capabilities` (§ D.3): the workspace then knows roles and verification for real instead of falling back.
3. Then § T steps 2 and 3 in order.

After each delivery, a short note with the route numbers that went live is enough: we check them against the website the same day.

### V.6 Contract notes agreed after release 1.35.0 (2026-12-10)

These points were settled after 1.35.0. They replace any earlier wording in this spec.

| Topic | Rule |
|---|---|
| Ticket capacity | `capacity: null` on a tier means **unlimited**. The event form sends `null` when the quantity is left empty. Totals that add tier capacities are `null` as soon as one tier is unlimited (§ K.1). |
| Currency | Every partner and amount is in `EUR` for now, route 60 included. `MAD` stays reserved for § P.20. |
| `venueType` | Enum `club \| bar \| pub \| restaurant \| rooftop \| concert_hall \| festival_ground \| lounge \| cafe \| other` plus `jazz_bar` (§ B53). Old values were migrated: `Bar` → `bar`, `beach_club` → `club`, `open_air` → `festival_ground`, `cultural_center` → `concert_hall`. The `venueTypes[]` filter works on routes 1, 128 and 136. |
| Tags | `musicStyles` and `partyTypes` are sent as **labels**. `categories` stay **slugs**: the app filters on them. |
| `memberRole` / `role` | Route 109 sends `memberRole` (`owner \| admin \| member`). `role` keeps its legacy values (§ F.6). |
| Images | Public and app routes send absolute URLs. Workspace (`/v1/admin/*`) routes still send server-relative paths (`/web/image/<id>`); the website makes them absolute. |
| Door filter | See the `status` values in § K.2. |
| Route 5 | Fills up to `limit` and adds `endsAtIso`. |
| Route 343 | Tonight items carry `startsAt` and `capacity`. |
| Route 344 | `hostingRequestsIncoming` is always present. |
| Route 345 | `profileVisits` is `null` until tracked; `byWeekday` always has 7 entries. |
| Route 77 | Adds the § O.3 fields (`showUpRate`, `doorRevenueCents`, `refundsCount`, `refundsCents`, `ticketTypes`, `arrivalsByHour`, `music`, `avgRating`). Amounts are `null` for a member without finance access. |
| Route 238 | `pdfUrl` is `null` until GoSwing uploads the agreement PDF in the back office. |
| Event status | A server job moves events to `live` / `completed` every 15 minutes. |
| `/v1/public/*` (116–125) | Unchanged until the new website is in production and we confirm the switch. |

