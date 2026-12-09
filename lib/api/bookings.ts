// lib/api/bookings.ts
// Bookings & checkout for the redesign.
//
// Live (Phase 4, checked against the server on 2026-12-05):
//   GET  /v1/me/reservations?include=qr  → { active, past, nextCursor, hasMore, summary }
//   GET  /v1/reservations/:id            → detail with the § H.1 fields
//   POST /v1/reservation-holds (145), PATCH (146, re-price + extend), DELETE (147)
//   POST /v1/reservations (L.1 + holdId / paymentMode / showOnProfile) → 200
//   POST /v1/reservations/:id/cancel (L.4, pay-at-venue bookings with no paid ticket)
//   PATCH /v1/reservations/:id (153, { showOnProfile })
// Not built yet: online payments (routes 148–152). Until they are, a booking is
// confirmed with its tickets `unpaid` and the user pays at the door — see
// ONLINE_PAYMENTS_LIVE.
import { ApiError, getBoundApiCall } from './client';
import type {
  ApiMyReservation,
  ApiMyReservationsResponse,
  ApiReservationDetail,
  ApiReservationTicket,
  ApiTicketType,
} from './types';
import { buildTicketQr } from '@/lib/qr/ticketQr';

// ───────────────────────── Phase 4 raw shapes (optional) ─────────────────────────

export type P4PaymentStatus = 'paid' | 'partlyPaid' | 'unpaid' | 'free' | 'refunded';
export type P4TicketPaymentStatus = 'paid' | 'unpaid' | 'free' | 'released' | 'refunded';
export type P4PaymentMode = 'payNow' | 'payAtVenue';

type P4Ticket = ApiReservationTicket &
  Readonly<{
    paymentStatus?: P4TicketPaymentStatus | null;
    paidAt?: string | null;
    chargedPriceCents?: number | null;
  }>;

type P4Event = Readonly<{
  /** The server sends Odoo's numeric id here; `externalId` carries the uuid. */
  id?: string | number | null;
  externalId?: string | null;
  title?: string | null;
  startsAtIso?: string | null;
  endsAtIso?: string | null;
  venueName?: string | null;
  venueCity?: string | null;
  imageUrl?: string | null;
  addressLine1?: string | null;
}>;

type P4ReservationFields = Readonly<{
  bookingRef?: string | null;
  paymentMode?: P4PaymentMode | null;
  paymentStatus?: P4PaymentStatus | null;
  paidCents?: number | null;
  dueCents?: number | null;
  releaseAt?: string | null;
  paymentDueAt?: string | null;
  savingsCents?: number | null;
  showOnProfile?: boolean | null;
  event?: P4Event | null;
  tickets?: ReadonlyArray<P4Ticket> | null;
}>;

type P4MyReservation = Omit<ApiMyReservation, 'tickets'> & P4ReservationFields;
type P4ReservationDetail = Omit<ApiReservationDetail, 'tickets' | 'event'> &
  P4ReservationFields &
  Readonly<{ eventId?: string | null; venueName?: string | null; venueCity?: string | null; title?: string | null; startsAtIso?: string | null; endsAtIso?: string | null; savingsCents?: number | null }>;

export type BookingsSummary = Readonly<{
  totalSavingsCents: number;
  currency: string;
  bookingsCount: number;
  ticketsCount: number;
  activeCount: number;
}>;

type P4MyReservationsResponse = Omit<ApiMyReservationsResponse, 'active' | 'past'> &
  Readonly<{
    active: ReadonlyArray<P4MyReservation>;
    past: ReadonlyArray<P4MyReservation>;
    summary?: Partial<BookingsSummary> | null;
  }>;

/** Ticket type with the Phase 4 pricing fields (spec § C.3). */
export type P4TicketType = ApiTicketType &
  Readonly<{
    description?: string | null;
    salePriceCents?: number | null;
    doorPriceCents?: number | null;
    isOnSale?: boolean | null;
  }>;

/** Event fields the checkout reads when present (spec § C.2). */
export type P4EventCheckoutFields = Readonly<{
  payAtVenueEnabled?: boolean | null;
  maxTicketsPerOrder?: number | null;
  /** Shipped as `venueInfo`; the `venue` string stays for old builds. */
  venueInfo?: Readonly<{ name?: string | null; addressLine1?: string | null; city?: string | null }> | null;
  venue?: Readonly<{ name?: string | null; addressLine1?: string | null; city?: string | null }> | string | null;
  addressLine1?: string | null;
  lastEntryAt?: string | null;
}>;

// ───────────────────────── App model ─────────────────────────

export type BookingTicket = Readonly<{
  id: string;
  no: number;
  holderName: string;
  holderEmail: string | null;
  typeName: string;
  priceCents: number;
  benefits: ReadonlyArray<string>;
  /** Empty when the server withholds the QR (e.g. cancelled booking). */
  qrValue: string;
  /** Human code printed under the QR. */
  code: string;
  checkedInAt: string | null;
  /** Phase 4 only. */
  paymentStatus: P4TicketPaymentStatus | null;
}>;

export type Booking = Readonly<{
  id: string;
  eventId: string | null;
  title: string;
  imageUrl: string | null;
  startsAtIso: string | null;
  endsAtIso: string | null;
  venueName: string | null;
  venueCity: string | null;
  addressLine1: string | null;
  currency: string;
  totalCents: number;
  savingsCents: number;
  ticketsCount: number;
  /** Phase 4 `bookingRef`, else a short id. */
  bookingRef: string;
  /** Raw reservation status (confirmed, pending, cancelled…). */
  status: string;
  /** Phase 4 only. */
  paymentStatus: P4PaymentStatus | null;
  paymentMode: P4PaymentMode | null;
  paidCents: number | null;
  dueCents: number | null;
  /** Unpaid pay-at-venue tickets are released at this time (§ G.6). */
  releaseAt: string | null;
  showOnProfile: boolean | null;
  isPast: boolean;
  tickets: ReadonlyArray<BookingTicket>;
  /** Payment state comes from the on-device test-mode records, not the API. */
  mockPayment?: boolean;
}>;

export type BookingsData = Readonly<{
  active: ReadonlyArray<Booking>;
  past: ReadonlyArray<Booking>;
  /** Phase 4 summary when the server sends it. */
  summary: Partial<BookingsSummary> | null;
}>;

// ───────────────────────── helpers ─────────────────────────

function call() {
  return getBoundApiCall();
}

const trim = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

function int(v: unknown, fallback = 0): number {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? Math.max(0, Math.trunc(n)) : fallback;
}

/** 404 / 405 / 501 (or a "not implemented" code) = route not shipped yet. */
export function isUnavailable(e: unknown): boolean {
  if (!(e instanceof ApiError)) return false;
  return e.status === 404 || e.status === 405 || e.status === 501 || e.code === 'not_implemented';
}

export function isNetworkError(e: unknown): boolean {
  return e instanceof ApiError && e.code === 'network_error';
}

export function shortRef(id: string): string {
  const clean = id.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  return `GS-${clean.slice(-6) || clean}`;
}

function holderName(h: ApiReservationTicket['holder']): string {
  return [trim(h?.firstName), trim(h?.lastName)].filter(Boolean).join(' ');
}

function mapTickets(
  reservationId: string,
  ref: string,
  raw: ReadonlyArray<P4Ticket>,
  items: ApiMyReservation['items'],
): BookingTicket[] {
  const itemById = new Map((items ?? []).map((it) => [String(it.id), it]));
  const sorted = raw.slice().sort((a, b) => int(a.ticketNo) - int(b.ticketNo));
  const many = sorted.length > 1;
  return sorted.map((t, i) => {
    const no = int(t.ticketNo) || i + 1;
    const item = itemById.get(String(t.reservationItemId ?? '')) ?? null;
    const fallback = buildTicketQr({ reservationId, ticketId: String(t.id), ticketNo: no, ticketCode: t.ticketCode ?? null });
    // `qrCaption` is the text to print under the QR. `ticketCode` is an internal
    // 32-character id (sent once cancelled, when the caption is gone): not shown.
    const caption = trim(t.qrCaption);
    return {
      id: String(t.id),
      no,
      holderName: holderName(t.holder),
      holderEmail: trim(t.holder?.email) || null,
      typeName: trim(t.ticketTypeName) || trim(item?.ticketTypeName) || '',
      priceCents: int(t.chargedPriceCents ?? t.unitPriceCents ?? item?.unitPriceCents),
      benefits: (item?.benefits ?? []).map((b) => String(b).trim()).filter(Boolean),
      // Phase 4 sends `qrValue` on every ticket (null once cancelled / released):
      // build one on the device only for old payloads that lack the field.
      qrValue: 'qrValue' in t ? trim(t.qrValue) : fallback.qrValue,
      code: caption && !caption.startsWith('#') ? caption : many ? `${ref}-${no}` : ref,
      checkedInAt: t.checkedInAt ?? null,
      paymentStatus: t.paymentStatus ?? null,
    };
  });
}

function isEnded(endsAtIso: string | null, startsAtIso: string | null, now = Date.now()): boolean {
  const end = endsAtIso ? Date.parse(endsAtIso) : startsAtIso ? Date.parse(startsAtIso) + 4 * 3600_000 : NaN;
  return Number.isFinite(end) && end <= now;
}

function mapListReservation(r: P4MyReservation, past: boolean): Booking {
  const id = String(r.id);
  const ref = trim(r.bookingRef) || shortRef(id);
  const tickets = mapTickets(id, ref, r.tickets ?? [], r.items);
  const ticketsCount =
    int(r.totalTickets) || tickets.length || (r.items ?? []).reduce((acc, it) => acc + int(it.quantity), 0);
  const startsAtIso = r.startsAtIso ?? r.event?.startsAtIso ?? null;
  const endsAtIso = r.endsAtIso ?? r.event?.endsAtIso ?? null;
  return {
    id,
    eventId: trim(r.eventId) || trim(r.event?.externalId) || trim(r.event?.id) || trim(r.eventExternalId) || null,
    title: trim(r.title) || trim(r.event?.title) || '',
    imageUrl: trim(r.event?.imageUrl) || null,
    startsAtIso,
    endsAtIso,
    venueName: trim(r.venueName) || trim(r.event?.venueName) || null,
    venueCity: trim(r.venueCity) || trim(r.event?.venueCity) || null,
    addressLine1: trim(r.event?.addressLine1) || null,
    currency: trim(r.currency).toUpperCase() || 'EUR',
    totalCents: int(r.totalAmountCents),
    savingsCents: int(r.savingsCents),
    ticketsCount,
    bookingRef: ref,
    status: trim(r.status).toLowerCase() || 'confirmed',
    paymentStatus: r.paymentStatus ?? null,
    paymentMode: r.paymentMode ?? null,
    paidCents: r.paidCents == null ? null : int(r.paidCents),
    dueCents: r.dueCents == null ? null : int(r.dueCents),
    releaseAt: r.releaseAt ?? null,
    showOnProfile: typeof r.showOnProfile === 'boolean' ? r.showOnProfile : null,
    isPast: past,
    tickets,
  };
}

function mapDetail(r: P4ReservationDetail): Booking {
  const ev = r.event ?? null;
  const startsAtIso = ev?.startsAtIso ?? r.startsAtIso ?? null;
  const endsAtIso = ev?.endsAtIso ?? r.endsAtIso ?? null;
  const base = mapListReservation(
    {
      ...(r as unknown as P4MyReservation),
      eventId: trim(r.eventId) || trim(ev?.externalId) || trim(ev?.id) || null,
      eventExternalId: ev?.externalId ?? null,
      title: trim(ev?.title) || trim(r.title) || null,
      startsAtIso,
      endsAtIso,
      venueName: trim(ev?.venueName) || trim(r.venueName) || null,
      venueCity: trim(ev?.venueCity) || trim(r.venueCity) || null,
    },
    isEnded(endsAtIso, startsAtIso),
  );
  return base;
}

function bySoonest(a: Booking, b: Booking): number {
  return (Date.parse(a.startsAtIso ?? '') || 0) - (Date.parse(b.startsAtIso ?? '') || 0);
}

// ───────────────────────── reads ─────────────────────────

const MAX_PAGES = 5;

/** The summary covers ALL bookings (§ H.2); its currency means nothing while it counts none. */
function mapSummary(s: Partial<BookingsSummary> | null | undefined): Partial<BookingsSummary> | null {
  if (!s || typeof s !== 'object') return null;
  const bookingsCount = int(s.bookingsCount);
  const currency = trim(s.currency).toUpperCase();
  return {
    totalSavingsCents: int(s.totalSavingsCents),
    bookingsCount,
    ticketsCount: int(s.ticketsCount),
    activeCount: int(s.activeCount),
    ...(bookingsCount > 0 && currency ? { currency } : {}),
  };
}

export async function fetchMyBookings(): Promise<BookingsData> {
  const active: P4MyReservation[] = [];
  const past: P4MyReservation[] = [];
  let summary: Partial<BookingsSummary> | null = null;
  let cursor: string | undefined;
  for (let page = 0; page < MAX_PAGES; page++) {
    const res = await call()<P4MyReservationsResponse>('/v1/me/reservations', {
      query: { include: 'qr', limit: 50, cursor },
    });
    active.push(...(res.active ?? []));
    past.push(...(res.past ?? []));
    if (page === 0) summary = mapSummary(res.summary);
    if (!res.hasMore || !res.nextCursor || res.nextCursor === cursor) break;
    cursor = res.nextCursor;
  }
  return {
    active: active.map((r) => mapListReservation(r, false)).sort(bySoonest),
    past: past.map((r) => mapListReservation(r, true)).sort((a, b) => bySoonest(b, a)),
    summary,
  };
}

export async function fetchBooking(reservationId: string): Promise<Booking> {
  const res = await call()<P4ReservationDetail>(`/v1/reservations/${encodeURIComponent(reservationId)}`, {
    query: { include: 'qr' },
  });
  return mapDetail(res);
}

/** Raw ticket types with the Phase 4 pricing fields when present. */
export async function fetchTicketTypesRaw(eventId: string): Promise<ReadonlyArray<P4TicketType>> {
  return call()<ReadonlyArray<P4TicketType>>(`/v1/events/${encodeURIComponent(eventId)}/ticket-types`);
}

/** Raw event (to read Phase 4 checkout fields such as payAtVenueEnabled). */
export async function fetchEventCheckoutFields(eventId: string): Promise<P4EventCheckoutFields | null> {
  try {
    return await call()<P4EventCheckoutFields>(`/v1/events/${encodeURIComponent(eventId)}`);
  } catch {
    return null;
  }
}

// ───────────────────────── Phase 4: holds (routes 145–147) ─────────────────────────

export type HoldPricingLine = Readonly<{
  ticketTypeId: string;
  quantity: number;
  unitPriceCents: number;
  regularUnitPriceCents: number | null;
  doorUnitPriceCents: number | null;
  lineTotalCents: number;
}>;

export type HoldPricing = Readonly<{
  lines: ReadonlyArray<HoldPricingLine>;
  subtotalCents: number;
  serviceFeeCents: number;
  totalCents: number;
  savingsCents: number;
  currency: string;
}>;

export type ReservationHold = Readonly<{
  holdId: string;
  expiresAt: string | null;
  quantities: Readonly<Record<string, number>>;
  pricing: HoldPricing | null;
}>;

type RawHold = Readonly<{
  holdId: string;
  expiresAt?: string | null;
  quantities?: Readonly<Record<string, number>> | null;
  pricing?: (Partial<Omit<HoldPricing, 'lines'>> & { lines?: ReadonlyArray<Partial<HoldPricingLine>> | null }) | null;
}>;

const intOrNull = (v: unknown): number | null => (v == null ? null : int(v));

function mapHold(h: RawHold): ReservationHold {
  const p = h.pricing;
  const quantities: Record<string, number> = {};
  for (const [k, v] of Object.entries(h.quantities ?? {})) quantities[k] = int(v);
  return {
    holdId: String(h.holdId),
    expiresAt: h.expiresAt ?? null,
    quantities,
    pricing: p
      ? {
          lines: (p.lines ?? []).map((l) => ({
            ticketTypeId: String(l.ticketTypeId ?? ''),
            quantity: int(l.quantity),
            unitPriceCents: int(l.unitPriceCents),
            regularUnitPriceCents: intOrNull(l.regularUnitPriceCents),
            doorUnitPriceCents: intOrNull(l.doorUnitPriceCents),
            lineTotalCents: int(l.lineTotalCents),
          })),
          subtotalCents: int(p.subtotalCents),
          serviceFeeCents: int(p.serviceFeeCents),
          totalCents: int(p.totalCents),
          savingsCents: int(p.savingsCents),
          currency: trim(p.currency).toUpperCase() || 'EUR',
        }
      : null,
  };
}

/** Why the server refused a hold or a booking (spec § A.6 / § G). */
export type CheckoutErrorCode =
  | 'sold_out'
  | 'outside_sales_window'
  | 'max_per_order'
  | 'hold_expired'
  | 'pay_at_venue_disabled'
  /** The organiser's account is deactivated (Phase 5 route 293). */
  | 'sales_paused'
  | 'not_found'
  | 'other';

export type HoldResult =
  | Readonly<{ kind: 'ok'; hold: ReservationHold }>
  /** The server refused the selection: show it, don't book. */
  | Readonly<{ kind: 'refused'; code: CheckoutErrorCode; message: string; maxPerOrder: number | null }>
  /** Network error / route missing: fall back to booking without a hold. */
  | Readonly<{ kind: 'unavailable' }>;

/** Reads `code` or `details.reason` (`422 unprocessable` + reason, § G.1). */
export function checkoutErrorCode(e: unknown): CheckoutErrorCode | null {
  if (!(e instanceof ApiError)) return null;
  const d = (e.details ?? {}) as { reason?: unknown };
  const raw = typeof d.reason === 'string' && d.reason ? d.reason : e.code;
  switch (raw) {
    case 'sold_out':
    case 'outside_sales_window':
    case 'max_per_order':
    case 'hold_expired':
    case 'pay_at_venue_disabled':
    case 'sales_paused':
      return raw;
    default:
      if (e.status === 410) return 'hold_expired';
      if (e.status === 404) return 'not_found';
      return null;
  }
}

function holdError(e: unknown): HoldResult {
  if (isNetworkError(e) || !(e instanceof ApiError) || e.status >= 500 || e.status === 405 || e.status === 501) {
    return { kind: 'unavailable' };
  }
  const details = (e.details ?? {}) as { maxTicketsPerOrder?: unknown };
  return {
    kind: 'refused',
    code: checkoutErrorCode(e) ?? 'other',
    message: e.message,
    maxPerOrder: details.maxTicketsPerOrder == null ? null : int(details.maxTicketsPerOrder) || null,
  };
}

function positive(quantities: Readonly<Record<string, number>>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(quantities)) if (int(v) > 0) out[k] = int(v);
  return out;
}

/** Route 145: hold seats for 10 minutes (201). */
export async function createHold(eventId: string, quantities: Readonly<Record<string, number>>): Promise<HoldResult> {
  try {
    const res = await call()<RawHold>('/v1/reservation-holds', {
      method: 'POST',
      body: { eventId, quantities: positive(quantities) },
      headers: { 'Idempotency-Key': idempotencyKey() },
    });
    return res?.holdId ? { kind: 'ok', hold: mapHold(res) } : { kind: 'unavailable' };
  } catch (e) {
    return holdError(e);
  }
}

/** Route 146: re-price and extend. `refused` + `hold_expired` (410) → create a new hold. */
export async function updateHold(holdId: string, quantities: Readonly<Record<string, number>>): Promise<HoldResult> {
  try {
    const res = await call()<RawHold>(`/v1/reservation-holds/${encodeURIComponent(holdId)}`, {
      method: 'PATCH',
      body: { quantities: positive(quantities) },
    });
    return res?.holdId ? { kind: 'ok', hold: mapHold(res) } : { kind: 'unavailable' };
  } catch (e) {
    return holdError(e);
  }
}

/** Route 147 (204, idempotent). Fire and forget. */
export function releaseHold(holdId: string): void {
  void call()<void>(`/v1/reservation-holds/${encodeURIComponent(holdId)}`, { method: 'DELETE' }).catch(() => undefined);
}

// ───────────────────────── create (L.1 + Phase 4 fields) ─────────────────────────

export function idempotencyKey(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export type CreateBookingInput = Readonly<{
  eventId: string;
  quantities: Readonly<Record<string, number>>;
  attendees: ReadonlyArray<{ ticketTypeId: string; index: number; firstName: string; lastName: string; email: string }>;
  billing: Readonly<{ email: string; firstName: string; lastName: string }>;
  /** Phase 4 fields: only sent when the Phase 4 checkout is live (a hold exists). */
  phase4?: Readonly<{ holdId: string; paymentMode: P4PaymentMode; showOnProfile?: boolean }> | null;
}>;

export type CreateBookingResult = Readonly<{
  reservationId: string;
  bookingRef: string | null;
  status: string | null;
  totalCents: number | null;
  currency: string | null;
  paymentMode: P4PaymentMode | null;
  paymentStatus: P4PaymentStatus | null;
  paymentDueAt: string | null;
  savingsCents: number | null;
}>;

/** POST /v1/reservations (answers 200 with the Phase 4 fields). */
export async function createBooking(input: CreateBookingInput, key: string): Promise<CreateBookingResult> {
  const res = await call()<{
    reservationId: string;
    bookingRef?: string | null;
    status?: string | null;
    totals?: { totalCents?: number | null; currency?: string | null } | null;
    paymentMode?: P4PaymentMode | null;
    paymentStatus?: P4PaymentStatus | null;
    paymentDueAt?: string | null;
    savingsCents?: number | null;
  }>('/v1/reservations', {
    method: 'POST',
    headers: { 'Idempotency-Key': key },
    body: {
      eventId: input.eventId,
      quantities: positive(input.quantities),
      attendees: input.attendees,
      billing: input.billing,
      status: 'pending',
      ...(input.phase4
        ? { holdId: input.phase4.holdId, paymentMode: input.phase4.paymentMode, showOnProfile: input.phase4.showOnProfile ?? false }
        : {}),
    },
  });
  return {
    reservationId: String(res.reservationId),
    bookingRef: trim(res.bookingRef) || null,
    status: res.status ?? null,
    totalCents: res.totals?.totalCents ?? null,
    currency: res.totals?.currency ?? null,
    paymentMode: res.paymentMode ?? null,
    paymentStatus: res.paymentStatus ?? null,
    paymentDueAt: res.paymentDueAt ?? null,
    savingsCents: res.savingsCents == null ? null : int(res.savingsCents),
  };
}

// ───────────────────────── cancel (L.4) & show on profile (153) ─────────────────────────

/**
 * Only pay-at-venue bookings with no paid ticket can be cancelled (§ H.3); the
 * server answers `409 conflict` otherwise. Past, cancelled or used bookings: no.
 */
export function canCancelBooking(b: Booking): boolean {
  if (b.isPast || b.paymentMode !== 'payAtVenue') return false;
  if (!['confirmed', 'pending'].includes(b.status)) return false;
  if (b.paidCents != null && b.paidCents > 0) return false;
  return b.tickets.every((t) => t.paymentStatus !== 'paid' && t.paymentStatus !== 'refunded' && !t.checkedInAt);
}

/** POST /v1/reservations/:id/cancel → the cancelled reservation. `409 conflict` when not allowed. */
export async function cancelBooking(reservationId: string): Promise<Booking> {
  const res = await call()<P4ReservationDetail>(`/v1/reservations/${encodeURIComponent(reservationId)}/cancel`, {
    method: 'POST',
    body: {},
  });
  return mapDetail(res);
}

/** Route 153: stored only, for the future social profile (no visible effect yet). */
export async function setShowOnProfile(reservationId: string, showOnProfile: boolean): Promise<Booking> {
  const res = await call()<P4ReservationDetail>(`/v1/reservations/${encodeURIComponent(reservationId)}`, {
    method: 'PATCH',
    body: { showOnProfile },
  });
  return mapDetail(res);
}

// ───────────────────────── Phase 4: payments (route 148) ─────────────────────────

/**
 * Online payments (Stripe, routes 148–152) are not built on the server yet.
 * While false the app never starts a payment: bookings are confirmed with
 * `unpaid` tickets and the user pays at the door. Flip it when route 148 ships.
 */
export const ONLINE_PAYMENTS_LIVE = false;

export type PaymentMethodKind = 'apple_pay' | 'google_pay' | 'card' | 'saved_card';

export type StartPaymentResult =
  | Readonly<{ kind: 'unavailable' }>
  | Readonly<{ kind: 'started'; paymentId: string; status: string; clientSecret: string | null; amountCents: number; currency: string }>;

/**
 * Starts a payment for unpaid tickets (route 148). Returns `unavailable` while
 * online payments are not live (no request is sent). The provider SDK step
 * (Apple/Google Pay sheet, card sheet, 3-D Secure with `clientSecret`) is not
 * wired yet — see TODO below.
 */
export async function startPayment(
  reservationId: string,
  args: Readonly<{ ticketIds?: ReadonlyArray<string>; method: PaymentMethodKind; paymentMethodId?: string | null }>,
): Promise<StartPaymentResult> {
  if (!ONLINE_PAYMENTS_LIVE) return { kind: 'unavailable' };
  try {
    const res = await call()<{ paymentId: string; status?: string; clientSecret?: string | null; amountCents?: number; currency?: string }>(
      `/v1/reservations/${encodeURIComponent(reservationId)}/payments`,
      {
        method: 'POST',
        headers: { 'Idempotency-Key': idempotencyKey() },
        body: {
          ticketIds: args.ticketIds,
          method: args.method,
          paymentMethodId: args.paymentMethodId ?? null,
          savePaymentMethod: false,
          returnUrl: 'goswing://payments/return',
        },
      },
    );
    // TODO(payments): hand `clientSecret` to the provider SDK (Stripe
    // initPaymentSheet / confirmPlatformPayPayment), then poll route 149.
    return {
      kind: 'started',
      paymentId: String(res.paymentId),
      status: res.status ?? 'requires_confirmation',
      clientSecret: res.clientSecret ?? null,
      amountCents: int(res.amountCents),
      currency: trim(res.currency).toUpperCase() || 'EUR',
    };
  } catch (e) {
    if (isUnavailable(e)) return { kind: 'unavailable' };
    throw e;
  }
}

/** True when this unpaid booking is settled at the door (pay at venue, or no online payment yet). */
export function paysAtDoor(b: Booking): boolean {
  if (b.paymentStatus !== 'unpaid' && b.paymentStatus !== 'partlyPaid') return false;
  return b.paymentMode === 'payAtVenue' || !ONLINE_PAYMENTS_LIVE;
}

// ───────────────────────── derived labels ─────────────────────────

export type BookingChip = Readonly<{ key: string; tone: 'green' | 'orange' | 'gray' | 'red' | 'violet' }>;

/** Status chip for a booking card. Unpaid tickets read "Pay at the door" while online payment is off. */
export function bookingChip(b: Booking): BookingChip {
  const s = b.status;
  if (s === 'cancelled' || s === 'canceled' || s === 'expired') return { key: 'cancelled', tone: 'red' };
  if (s === 'refunded' || b.paymentStatus === 'refunded') return { key: 'refunded', tone: 'gray' };
  if (b.isPast) {
    const used = b.tickets.length > 0 && b.tickets.every((t) => !!t.checkedInAt);
    return used ? { key: 'used', tone: 'gray' } : { key: 'ended', tone: 'gray' };
  }
  if (b.paymentStatus === 'paid') return { key: 'paid', tone: 'green' };
  if (s === 'pending' || s === 'awaitingpayment') return { key: 'pending', tone: 'orange' };
  if (paysAtDoor(b)) return { key: b.paymentStatus === 'partlyPaid' ? 'partlyPaid' : 'payAtDoor', tone: 'orange' };
  if (b.paymentStatus === 'partlyPaid') return { key: 'partlyPaid', tone: 'orange' };
  if (b.paymentStatus === 'unpaid') return { key: 'unpaid', tone: 'orange' };
  if (b.paymentStatus === 'free') return { key: 'free', tone: 'green' };
  if (s === 'checkedin') return { key: 'used', tone: 'gray' };
  return { key: 'confirmed', tone: 'green' };
}

export function unpaidTickets(b: Booking): ReadonlyArray<BookingTicket> {
  return b.tickets.filter((t) => t.paymentStatus === 'unpaid');
}
