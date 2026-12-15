// lib/api/staff.ts — team access in the app ("staff mode").
//
// A team member acts for a partner (venue or organizer) by sending the
// `X-Organizer-Id` header on /v1/admin/* routes (Phase 5 § D). This file holds
// those calls and maps their responses defensively, the same way the website
// (goswing-admin src/features/{door,music,reviews}) reads them.
//
// Routes that are specified but not deployed yet answer an HTML 404, which the
// client turns into `ApiError` code `http_404`: `isNotDeployed()` lets the
// screens hide that block or fall back (spec docs/superpowers/specs/
// 2026-12-15-rest-api-team-access-app.md, routes 380–385).
import { ApiError, getBoundApiCall, type ApiCallOptions } from './client';

/* ───────── small readers ───────── */

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : {});
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v : null);
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const items = (v: unknown): unknown[] => (Array.isArray(v) ? v : arr(obj(v).items));
const enc = encodeURIComponent;

export function isNotDeployed(e: unknown): boolean {
  return e instanceof ApiError && (e.code === 'http_404' || e.code === 'http_405' || e.code === 'http_501');
}

export function newIdempotencyKey(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (c?.randomUUID) return c.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
    const r = (Math.random() * 16) | 0;
    return (ch === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

/** Call a /v1/admin route as the given partner. */
function asPartner<T>(org: string, path: string, opts: ApiCallOptions = {}): Promise<T> {
  return getBoundApiCall()<T>(path, { ...opts, headers: { ...(opts.headers ?? {}), 'X-Organizer-Id': org } });
}

/* ───────── memberships (232) and invitations (247–249) ───────── */

export type Permission = 'entry' | 'music' | 'social';
export const PERMISSIONS: readonly Permission[] = ['music', 'entry', 'social'];
export type Role = 'owner' | 'admin' | 'member';

export type Membership = Readonly<{
  organizerId: string;
  name: string;
  initials: string;
  logoUrl: string | null;
  partnerType: 'venue' | 'organizer';
  role: Role;
  permissions: Permission[];
  /** "all", or the number of events the member can work on. */
  eventAccess: 'all' | number;
  verified: boolean;
  grantedBy: string | null;
  today: Readonly<{
    eventCount: number;
    firstStartsAt: string | null;
    ticketsSold: number | null;
    checkedIn: number | null;
    songRequests: number | null;
    reviewsToAnswer: number | null;
  }> | null;
}>;

const roleOf = (r: unknown): Role => (r === 'owner' || r === 'admin' ? r : 'member');
const permsOf = (v: unknown): Permission[] =>
  arr(v).filter((p): p is Permission => p === 'entry' || p === 'music' || p === 'social');

export function initialsOf(name: string): string {
  return (
    name
      .replace(/^\[[^\]]*\]\s*/, '')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() ?? '')
      .join('') || '?'
  );
}

function mapMembership(v: unknown): Membership | null {
  const o = obj(v);
  const id = str(o.organizerId) ?? str(o.id);
  if (!id) return null;
  const name = str(o.name) ?? '—';
  const role = roleOf(o.role);
  const ea = o.eventAccess;
  const today = o.today && typeof o.today === 'object' ? obj(o.today) : null;
  return {
    organizerId: id,
    name,
    initials: str(o.initials) ?? initialsOf(name),
    logoUrl: str(o.logoUrl),
    partnerType: o.partnerType === 'venue' ? 'venue' : 'organizer',
    role,
    // Owners and admins can use every tool (Phase 5 § A.3).
    permissions: role === 'member' ? permsOf(o.permissions) : ['music', 'entry', 'social'],
    eventAccess: ea === 'all' || role !== 'member' ? 'all' : Array.isArray(ea) ? ea.length : (num(obj(ea).count) ?? 0),
    verified: (str(o.verificationStatus) ?? 'verified') === 'verified',
    grantedBy: str(obj(o.grantedBy).name),
    today: today
      ? {
          eventCount: num(today.eventCount) ?? 0,
          firstStartsAt: str(today.firstStartsAt),
          ticketsSold: num(today.ticketsSold),
          checkedIn: num(today.checkedIn),
          songRequests: num(today.songRequests),
          reviewsToAnswer: num(today.reviewsToAnswer),
        }
      : null,
  };
}

/** Route 232 (exempt from `X-Organizer-Id`, so it is sent without it). */
export async function fetchMemberships(): Promise<Membership[]> {
  const res = await getBoundApiCall()<unknown>('/v1/admin/memberships', { query: { include: 'today' } });
  return items(res)
    .map(mapMembership)
    .filter((m): m is Membership => m !== null);
}

export type Invitation = Readonly<{
  token: string;
  partner: Readonly<{ id: string; name: string; initials: string; logoUrl: string | null; partnerType: 'venue' | 'organizer' }>;
  invitedBy: string | null;
  role: Role;
  permissions: Permission[];
  eventAccess: 'all' | number | null;
  expiresAt: string | null;
}>;

/** Route 247: the signed-in user's pending invitations. */
export async function fetchInvitations(): Promise<Invitation[]> {
  const res = await getBoundApiCall()<unknown>('/v1/me/team-invitations');
  return items(res)
    .map((v): Invitation | null => {
      const o = obj(v);
      const token = str(o.token);
      if (!token) return null;
      const p = obj(o.partner);
      const name = str(p.name) ?? '—';
      const ea = o.eventAccess;
      return {
        token,
        partner: {
          id: str(p.id) ?? '',
          name,
          initials: str(p.initials) ?? initialsOf(name),
          logoUrl: str(p.logoUrl),
          partnerType: p.partnerType === 'venue' ? 'venue' : 'organizer',
        },
        invitedBy: str(obj(o.invitedBy).displayName),
        role: roleOf(o.role),
        permissions: permsOf(o.permissions),
        eventAccess: ea === 'all' ? 'all' : ea && typeof ea === 'object' ? (num(obj(ea).count) ?? null) : null,
        expiresAt: str(o.expiresAt),
      };
    })
    .filter((i): i is Invitation => i !== null);
}

/** Routes 248 / 249. */
export async function answerInvitation(token: string, accept: boolean): Promise<string | null> {
  const res = await getBoundApiCall()<unknown>(`/v1/me/team-invitations/${enc(token)}/${accept ? 'accept' : 'decline'}`, { method: 'POST' });
  return str(obj(res).organizerId);
}

/** Why a staff call was refused (spec § B.2). */
export type AccessError =
  | { kind: 'removed' }
  | { kind: 'permission'; permission: Permission | 'eventAccess' | null }
  | { kind: 'notVerified' }
  | { kind: 'managedByArtist' };

export function accessError(e: unknown): AccessError | null {
  if (!(e instanceof ApiError)) return null;
  if (e.code === 'not_a_member') return { kind: 'removed' };
  if (e.code === 'partner_not_verified') return { kind: 'notVerified' };
  if (e.code === 'music_managed_by_artist') return { kind: 'managedByArtist' };
  if (e.code === 'forbidden_permission') {
    const r = str(obj(e.details).required);
    return { kind: 'permission', permission: r === 'entry' || r === 'music' || r === 'social' || r === 'eventAccess' ? r : null };
  }
  return null;
}

/* ───────── staff events (380, with fallbacks on live routes) ───────── */

export type MusicMode = 'both' | 'suggest' | 'vote' | 'none';

export type StaffEvent = Readonly<{
  id: string;
  title: string;
  startsAt: string;
  endsAt: string | null;
  doorsOpenAt: string | null;
  venueName: string | null;
  heroImageUrl: string | null;
  myPermissions: Permission[];
  door: Readonly<{ ticketsSold: number; checkedIn: number; unpaidTickets: number | null; dueCents: number | null; currency: string }> | null;
  music: Readonly<{
    mode: MusicMode | null;
    canEditMusic: boolean;
    suggestionsCloseAt: string | null;
    votingOpensAt: string | null;
    songRequests: number | null;
    voteList: Readonly<{ id: string; status: string; trackCount: number }> | null;
  }> | null;
}>;

export type StaffWindow = 'tonight' | 'upcoming';

const modeOf = (v: unknown): MusicMode | null => {
  const s = str(v);
  if (s === 'off') return 'none';
  return s === 'both' || s === 'suggest' || s === 'vote' || s === 'none' ? s : null;
};

function mapStaffEvent(v: unknown, fallbackPerms: Permission[]): StaffEvent | null {
  const o = obj(v);
  const id = str(o.id) ?? str(o.eventId);
  const startsAt = str(o.startsAt);
  if (!id || !startsAt) return null;
  const perms = Array.isArray(o.myPermissions) ? permsOf(o.myPermissions) : fallbackPerms;
  const d = o.door && typeof o.door === 'object' ? obj(o.door) : null;
  const m = o.music && typeof o.music === 'object' ? obj(o.music) : null;
  const vl = m && m.voteList && typeof m.voteList === 'object' ? obj(m.voteList) : null;
  const venue = obj(o.venue);
  return {
    id,
    title: str(o.title) ?? str(o.eventTitle) ?? '—',
    startsAt,
    endsAt: str(o.endsAt),
    doorsOpenAt: str(o.doorsOpenAt),
    venueName: str(o.venueName) ?? str(venue.name),
    heroImageUrl: str(o.heroImageUrl) ?? str(o.coverImageUrl),
    myPermissions: perms,
    door: d
      ? {
          ticketsSold: num(d.ticketsSold) ?? 0,
          checkedIn: num(d.checkedIn) ?? 0,
          unpaidTickets: num(d.unpaidTickets),
          dueCents: num(d.dueCents),
          currency: str(d.currency) ?? 'EUR',
        }
      : null,
    music: m
      ? {
          mode: modeOf(m.mode),
          canEditMusic: m.canEditMusic !== false,
          suggestionsCloseAt: str(m.suggestionsCloseAt),
          votingOpensAt: str(m.votingOpensAt),
          songRequests: num(m.songRequests),
          voteList: vl && str(vl.id) ? { id: str(vl.id) ?? '', status: str(vl.status) ?? 'draft', trackCount: num(vl.trackCount) ?? 0 } : null,
        }
      : null,
  };
}

const HOUR = 3600_000;

/** Same window as spec § C.1: from 2 h before doors (or start) until the end. */
function inTonight(startsAt: string, endsAt: string | null, doorsOpenAt: string | null, now: number): boolean {
  const start = Date.parse(doorsOpenAt ?? startsAt);
  const end = endsAt ? Date.parse(endsAt) : Date.parse(startsAt) + 6 * HOUR;
  const tomorrow6 = new Date(now);
  tomorrow6.setDate(tomorrow6.getDate() + 1);
  tomorrow6.setHours(6, 0, 0, 0);
  return (start - 2 * HOUR <= now && now < end) || (start >= now && start < tomorrow6.getTime());
}

/**
 * Events the caller can work on. Route 380 when deployed; until then, owners
 * and admins read route 75 (+ 316 per event for the door counts), and members
 * read the events of the tonight guest list (321 `events[]`).
 */
export async function fetchStaffEvents(org: string, window: StaffWindow, membership: Membership): Promise<{ events: StaffEvent[]; source: 'staff' | 'fallback' }> {
  try {
    const res = await asPartner<unknown>(org, '/v1/admin/staff/events', { query: { window, limit: 50 } });
    return { events: items(res).map((v) => mapStaffEvent(v, membership.permissions)).filter((e): e is StaffEvent => e !== null), source: 'staff' };
  } catch (e) {
    if (!isNotDeployed(e)) throw e;
  }
  const now = Date.now();
  const perms = membership.permissions;
  if (membership.role !== 'member') {
    const raw = items(await asPartner<unknown>(org, '/v1/admin/events'));
    const list = raw
      .map((v) => {
        const o = obj(v);
        const status = str(o.status);
        if (status === 'draft' || status === 'cancelled' || o.isGuestEvent === true) return null;
        const base = mapStaffEvent({ ...o, myPermissions: undefined }, perms);
        if (!base) return null;
        const start = Date.parse(base.startsAt);
        const keep = window === 'tonight' ? inTonight(base.startsAt, base.endsAt, base.doorsOpenAt, now) : start >= now && start < now + 30 * 24 * HOUR;
        if (!keep) return null;
        const music = { mode: modeOf(o.musicMode) ?? modeOf(obj(o.musicSettings).musicMode), canEditMusic: true, suggestionsCloseAt: str(obj(o.musicSettings).suggestionsCloseAt), votingOpensAt: null, songRequests: null, voteList: null };
        return { ...base, music } as StaffEvent;
      })
      .filter((e): e is StaffEvent => e !== null)
      .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
    if (window !== 'tonight') return { events: list, source: 'fallback' };
    // Door counts for tonight's events (route 316).
    const withDoor = await Promise.all(
      list.map(async (ev) => {
        try {
          const s = obj(await asPartner<unknown>(org, `/v1/admin/events/${enc(ev.id)}/door-summary`));
          return { ...ev, door: { ticketsSold: num(s.ticketsSold) ?? 0, checkedIn: num(s.checkedIn) ?? 0, unpaidTickets: num(s.unpaidTickets), dueCents: num(s.dueCents), currency: str(s.currency) ?? 'EUR' } };
        } catch {
          return { ...ev, door: { ticketsSold: 0, checkedIn: 0, unpaidTickets: null, dueCents: null, currency: 'EUR' } };
        }
      }),
    );
    return { events: withDoor, source: 'fallback' };
  }
  // Member: only the door's tonight list is open to them on today's server.
  if (window !== 'tonight' || !perms.includes('entry')) return { events: [], source: 'fallback' };
  const page = obj(await asPartner<unknown>(org, '/v1/admin/door/guests', { query: { liveAt: new Date(now).toISOString(), limit: 1 } }));
  const events = arr(page.events)
    .map((v) => {
      const o = obj(v);
      const e = mapStaffEvent({ ...o, myPermissions: ['entry'] }, ['entry']);
      if (!e) return null;
      return { ...e, door: { ticketsSold: num(o.ticketsSold) ?? num(o.total) ?? 0, checkedIn: num(o.checkedIn) ?? 0, unpaidTickets: num(o.unpaidTickets), dueCents: num(o.dueCents), currency: str(o.currency) ?? 'EUR' }, music: null } as StaffEvent;
    })
    .filter((e): e is StaffEvent => e !== null);
  return { events, source: 'fallback' };
}

/* ───────── Entry (door): routes 182–185, 315–319, 321 ───────── */

export type DoorFilter = 'all' | 'toCheck' | 'checkedIn' | 'payAtDoor' | 'paidOnline';

export type DoorGuest = Readonly<{
  ticketId: string;
  ticketCode: string | null;
  holderName: string | null;
  ticketTypeName: string | null;
  eventId: string | null;
  eventTitle: string | null;
  paidVia: 'online' | 'door' | null;
  paymentStatus: string | null;
  dueCents: number | null;
  currency: string;
  checkedInAt: string | null;
  checkinId: string | null;
  checkedInBy: string | null;
  reservationTickets: number | null;
  isGuestList: boolean;
  isBanned: boolean;
  cancelled: boolean;
}>;

export type DoorCounts = Readonly<{ all: number | null; checkedIn: number | null; notCheckedIn: number | null; unpaid: number | null }>;

function mapGuest(v: unknown): DoorGuest | null {
  const o = obj(v);
  const id = str(o.id) ?? str(o.ticketId);
  if (!id) return null;
  return {
    ticketId: id,
    ticketCode: str(o.ticketCode),
    holderName: str(o.holderName) ?? str(o.buyerName),
    ticketTypeName: str(o.ticketTypeName),
    eventId: str(o.eventId),
    eventTitle: str(o.eventTitle),
    paidVia: o.paidVia === 'online' || o.paidVia === 'door' ? o.paidVia : null,
    paymentStatus: str(o.paymentStatus)?.toLowerCase() ?? null,
    dueCents: num(o.dueCents),
    currency: str(o.currency)?.trim() ?? 'EUR',
    checkedInAt: str(o.checkedInAt),
    checkinId: str(o.checkinId),
    checkedInBy: str(obj(o.checkedInBy).name),
    reservationTickets: num(o.reservationTickets),
    isGuestList: o.isGuestList === true,
    isBanned: o.isBanned === true,
    cancelled: !!str(o.cancelledAt),
  };
}

/** Server `status` values of routes 185 / 321. "paidOnline" has no server filter and is applied here. */
const FILTER_PARAM: Record<DoorFilter, string | undefined> = {
  all: undefined,
  toCheck: 'notCheckedIn',
  checkedIn: 'checkedIn',
  payAtDoor: 'unpaid',
  paidOnline: 'paid',
};

/** Route 185 (one event) or 321 (every event tonight, `eventId` null). */
export async function fetchGuests(
  org: string,
  eventId: string | null,
  p: { q?: string; filter?: DoorFilter; cursor?: string | null },
): Promise<{ items: DoorGuest[]; nextCursor: string | null; counts: DoorCounts | null }> {
  const query = { q: p.q?.trim() || undefined, status: FILTER_PARAM[p.filter ?? 'all'], cursor: p.cursor ?? undefined, limit: 50 };
  const res = obj(
    eventId
      ? await asPartner<unknown>(org, `/v1/admin/events/${enc(eventId)}/guests`, { query })
      : await asPartner<unknown>(org, '/v1/admin/door/guests', { query: { ...query, liveAt: new Date().toISOString() } }),
  );
  const c = res.counts && typeof res.counts === 'object' ? obj(res.counts) : null;
  let list = arr(res.items).map(mapGuest).filter((g): g is DoorGuest => g !== null);
  if (p.filter === 'paidOnline') list = list.filter((g) => g.paidVia === 'online');
  return {
    items: list,
    nextCursor: res.hasMore === false ? null : (str(res.nextCursor) ?? null),
    counts: c ? { all: num(c.all), checkedIn: num(c.checkedIn), notCheckedIn: num(c.notCheckedIn), unpaid: num(c.unpaid) } : null,
  };
}

export type CheckinResult =
  | { kind: 'checkedIn'; ticket: TicketBrief; checkinId: string | null }
  | { kind: 'paymentDue'; ticket: TicketBrief }
  | { kind: 'banned'; ticket: TicketBrief; until: string | null; reason: string | null }
  | { kind: 'already'; at: string | null; by: string | null; name: string | null }
  | { kind: 'wrongEvent'; otherEventId: string | null; otherEventTitle: string | null }
  | { kind: 'notFound' }
  | { kind: 'voided' };

export type TicketBrief = Readonly<{
  id: string;
  holderName: string | null;
  ticketTypeName: string | null;
  dueCents: number;
  currency: string;
  eventId: string | null;
  eventTitle: string | null;
}>;

function brief(v: unknown, top: Obj): TicketBrief {
  const t = obj(v);
  return {
    id: str(t.id) ?? '',
    holderName: str(t.holderName),
    ticketTypeName: str(t.ticketTypeName),
    dueCents: num(t.dueCents) ?? 0,
    currency: str(t.currency) ?? 'EUR',
    eventId: str(top.eventId) ?? str(t.eventId),
    eventTitle: str(top.eventTitle) ?? str(t.eventTitle),
  };
}

/** Route 182. `code` is a scanned QR value or a typed ticket code. */
export async function checkIn(
  org: string,
  eventId: string | null,
  input: { qrValue: string } | { ticketCode: string } | { ticketId: string },
): Promise<CheckinResult> {
  const method = 'qrValue' in input ? 'qr' : 'ticketCode' in input ? 'manual' : 'name';
  try {
    const res = obj(
      await asPartner<unknown>(org, '/v1/admin/checkins', {
        method: 'POST',
        body: { eventId, ...input, method },
        headers: { 'Idempotency-Key': newIdempotencyKey() },
      }),
    );
    const r = str(res.result);
    if (r === 'payment_due') return { kind: 'paymentDue', ticket: brief(res.ticket, res) };
    if (r === 'banned') {
      const ban = obj(res.ban);
      return { kind: 'banned', ticket: brief(res.ticket, res), until: str(ban.until), reason: str(ban.reasonLabel) };
    }
    return { kind: 'checkedIn', ticket: brief(res.ticket, res), checkinId: str(res.checkinId) ?? str(obj(res.checkin).id) };
  } catch (e) {
    if (!(e instanceof ApiError)) throw e;
    const d = obj(e.details);
    if (e.code === 'already_checked_in' || e.status === 409) {
      return { kind: 'already', at: str(d.checkedInAt), by: str(obj(d.checkedInBy).name) ?? str(d.checkedInBy), name: str(d.holderName) };
    }
    if (e.code === 'wrong_event') return { kind: 'wrongEvent', otherEventId: str(d.otherEventId) ?? str(d.eventId), otherEventTitle: str(d.otherEventTitle) ?? str(d.eventTitle) };
    if (e.status === 410 || e.code === 'ticket_released' || e.code === 'ticket_refunded' || e.code === 'ticket_cancelled') return { kind: 'voided' };
    if (e.status === 404 && e.code !== 'http_404') return { kind: 'notFound' };
    if (e.code === 'not_found' || e.code === 'ticket_not_found' || e.code === 'invalid_code') return { kind: 'notFound' };
    throw e;
  }
}

/** Route 183: undo a check-in. */
export async function undoCheckIn(org: string, checkinId: string): Promise<void> {
  await asPartner(org, `/v1/admin/checkins/${enc(checkinId)}`, { method: 'DELETE' });
}

/** Route 184: collect a payment at the door, then check in. */
export async function collectPayment(org: string, ticketId: string, amountCents: number, method: 'cash' | 'card_terminal'): Promise<void> {
  await asPartner(org, `/v1/admin/tickets/${enc(ticketId)}/collect-payment`, {
    method: 'POST',
    body: { method, amountCents, checkInAfterPayment: true },
    headers: { 'Idempotency-Key': newIdempotencyKey() },
  });
}

export type ScanLogItem = Readonly<{ id: string; at: string; result: string; ticketCode: string | null; holderName: string | null; ticketTypeName: string | null; otherEventTitle: string | null; staffName: string | null }>;

/** Route 317. */
export async function fetchScanLog(org: string, eventId: string): Promise<ScanLogItem[]> {
  const res = await asPartner<unknown>(org, `/v1/admin/events/${enc(eventId)}/scan-log`, { query: { limit: 20 } });
  return items(res)
    .map((v, i): ScanLogItem | null => {
      const o = obj(v);
      const at = str(o.at);
      if (!at) return null;
      return {
        id: str(o.id) ?? String(i),
        at,
        result: str(o.result) ?? 'invalid',
        ticketCode: str(o.ticketCode),
        holderName: str(o.holderName),
        ticketTypeName: str(o.ticketTypeName),
        otherEventTitle: str(o.otherEventTitle),
        staffName: str(obj(o.staff).name),
      };
    })
    .filter((x): x is ScanLogItem => x !== null);
}

export type DoorStats = Readonly<{
  arrivals: ReadonlyArray<{ from: string; count: number }>;
  byTicketType: ReadonlyArray<{ name: string; checkedIn: number; sold: number }>;
  showUpRate: number | null;
  byStaff: ReadonlyArray<{ name: string; count: number }>;
}>;

/** Route 318 (with EXT `byStaff`, spec § D.4). */
export async function fetchDoorStats(org: string, eventId: string): Promise<DoorStats> {
  const d = obj(await asPartner<unknown>(org, `/v1/admin/events/${enc(eventId)}/door-stats`, { query: { bucketMin: 30 } }));
  return {
    arrivals: arr(d.arrivals)
      .map(obj)
      .filter((a) => str(a.from) && num(a.count) !== null)
      .map((a) => ({ from: str(a.from) ?? '', count: num(a.count) ?? 0 })),
    byTicketType: arr(d.byTicketType).map((x) => {
      const o = obj(x);
      return { name: str(o.name) ?? '—', checkedIn: num(o.checkedIn) ?? 0, sold: num(o.sold) ?? 0 };
    }),
    showUpRate: num(d.showUpRate),
    byStaff: arr(d.byStaff).map((x) => {
      const o = obj(x);
      return { name: str(obj(o.staff).name) ?? str(o.name) ?? '—', count: num(o.checkIns) ?? num(o.count) ?? 0 };
    }),
  };
}

export type DoorPayments = Readonly<{ collectedCents: number; collectedCount: number | null; dueCents: number | null; unpaidTickets: number | null; currency: string }>;

/** Route 319. */
export async function fetchDoorPayments(org: string, eventId: string): Promise<DoorPayments> {
  const d = obj(await asPartner<unknown>(org, `/v1/admin/events/${enc(eventId)}/door-payments`));
  const totals = obj(d.totals);
  return {
    collectedCents: num(totals.totalCents) ?? 0,
    collectedCount: num(totals.count),
    dueCents: num(d.dueCents),
    unpaidTickets: num(d.unpaidTickets),
    currency: str(d.currency) ?? 'EUR',
  };
}

/* ───────── Music: routes 108, 176–179, 342, 382/383 ───────── */

export type SongRequest = Readonly<{
  key: string;
  providerTrackId: string | null;
  title: string;
  artistName: string;
  artworkUrl: string | null;
  count: number;
  suggestionIds: string[];
  inVoteList: boolean | null;
  dismissed: boolean;
}>;

/** Route 108 `groupBy=track` (Phase 4 servers send one row per suggestion: grouped here). */
export async function fetchSongRequests(org: string, eventId: string): Promise<SongRequest[]> {
  const raw = items(await asPartner<unknown>(org, '/v1/admin/song-suggestions', { query: { eventId, groupBy: 'track', sort: 'most' } }));
  const map = new Map<string, { row: SongRequest; ids: string[]; count: number }>();
  for (const r of raw) {
    const o = obj(r);
    const title = str(o.title) ?? str(o.trackTitle);
    const artistName = str(o.artistName);
    if (!title || !artistName) continue;
    if (str(o.eventId) && str(o.eventId) !== eventId) continue;
    const pid = str(o.providerTrackId) ?? str(o.deezerTrackId);
    const key = str(o.trackKey) ?? (pid ? `deezer:${pid}` : `${title.toLowerCase()}|${artistName.toLowerCase()}`);
    const ids = arr(o.suggestionIds).map(str).filter((s): s is string => s !== null);
    const id = str(o.id);
    if (!ids.length && id) ids.push(id);
    const n = num(o.suggestionCount) ?? 1;
    const prev = map.get(key);
    if (prev) {
      prev.ids.push(...ids);
      prev.count = Math.max(prev.count + (num(o.suggestionCount) === null ? 1 : 0), n);
    } else {
      map.set(key, {
        row: {
          key,
          providerTrackId: pid,
          title,
          artistName,
          artworkUrl: str(o.artworkUrl),
          count: n,
          suggestionIds: [],
          inVoteList: typeof o.inVoteList === 'boolean' ? o.inVoteList : null,
          dismissed: o.dismissed === true,
        },
        ids,
        count: n,
      });
    }
  }
  return [...map.values()]
    .map(({ row, ids, count }) => ({ ...row, suggestionIds: ids, count }))
    .sort((a, b) => b.count - a.count);
}

/** Route 382 / 383: hide or restore song requests (spec § E.2). */
export async function setRequestsDismissed(org: string, eventId: string, trackKeys: string[], dismissed: boolean): Promise<void> {
  await asPartner(org, `/v1/admin/events/${enc(eventId)}/song-suggestions/dismiss`, { method: dismissed ? 'POST' : 'DELETE', body: { trackKeys } });
}

export type VoteTrack = Readonly<{ trackId: string; title: string; artistName: string; artworkUrl: string | null; voteCount: number; playedAt: string | null; fromSuggestionId: string | null }>;
export type VoteList = Readonly<{ id: string; title: string; status: 'draft' | 'open' | 'closed'; opensAt: string | null; votesPerUser: number; voterCount: number | null; tracks: VoteTrack[] }>;

function mapVoteList(v: unknown): VoteList | null {
  const o = obj(v);
  const id = str(o.voteListId) ?? str(o.id);
  if (!id) return null;
  const s = str(o.status);
  return {
    id,
    title: str(o.title) ?? '',
    status: s === 'open' || s === 'closed' ? s : 'draft',
    opensAt: str(o.opensAt),
    votesPerUser: num(o.votesPerUser) ?? 3,
    voterCount: num(o.voterCount),
    tracks: arr(o.items ?? o.tracks)
      .map((t, i): VoteTrack => {
        const x = obj(t);
        return {
          trackId: str(x.trackId) ?? str(x.id) ?? `track-${i}`,
          title: str(x.title) ?? '—',
          artistName: str(x.artistName) ?? '',
          artworkUrl: str(x.artworkUrl),
          voteCount: num(x.voteCount) ?? 0,
          playedAt: str(x.playedAt),
          fromSuggestionId: str(x.fromSuggestionId),
        };
      }),
  };
}

/** Route 176. The current list: open, else the newest draft or closed one. */
export async function fetchVoteLists(org: string, eventId: string): Promise<VoteList[]> {
  const res = await asPartner<unknown>(org, `/v1/admin/events/${enc(eventId)}/vote-lists`);
  return items(res)
    .map(mapVoteList)
    .filter((l): l is VoteList => l !== null);
}

export function currentList(lists: readonly VoteList[]): VoteList | null {
  return lists.find((l) => l.status === 'open') ?? lists.find((l) => l.status === 'draft') ?? lists[0] ?? null;
}

/** Deezer track payload (Phase 2 § O.1 + Phase 4 § J.3), as the website sends it. */
export type TrackInput = Readonly<{
  deezerTrackId: string;
  trackTitle: string;
  artistName: string;
  deezerArtistId: string | null;
  deezerAlbumId: string | null;
  albumTitle: string | null;
  artworkUrl: string | null;
  deezerLink: string | null;
  previewUrl: string | null;
  durationSec: number | null;
}>;

/** Route 177. */
export async function createVoteList(org: string, eventId: string, input: { title: string; fromSuggestionIds?: string[]; tracks?: TrackInput[] }): Promise<VoteList | null> {
  const body: Obj = { title: input.title, votesPerUser: 3 };
  if (input.fromSuggestionIds?.length) body.fromSuggestionIds = input.fromSuggestionIds;
  if (input.tracks?.length) body.tracks = input.tracks;
  return mapVoteList(await asPartner<unknown>(org, `/v1/admin/events/${enc(eventId)}/vote-lists`, { method: 'POST', body }));
}

/**
 * Route 178, tracks. A draft is rewritten with `trackIds` (order = list order);
 * an open or closed list uses the Phase 5 add/remove fields, which keep votes.
 */
export async function changeVoteList(
  org: string,
  list: VoteList,
  change: { order?: string[]; addSuggestionIds?: string[]; addTracks?: TrackInput[]; removeTrackIds?: string[] },
): Promise<VoteList | null> {
  let body: Obj;
  if (list.status === 'draft') {
    const remove = new Set(change.removeTrackIds ?? []);
    body = { trackIds: (change.order ?? list.tracks.map((t) => t.trackId)).filter((id) => !remove.has(id)) };
    if (change.addTracks?.length) body.tracks = change.addTracks;
    if (change.addSuggestionIds?.length) body.fromSuggestionIds = change.addSuggestionIds;
  } else {
    body = {};
    if (change.addTracks?.length) body.addTracks = change.addTracks;
    if (change.addSuggestionIds?.length) body.addSuggestionIds = change.addSuggestionIds;
    if (change.removeTrackIds?.length) body.removeTrackIds = change.removeTrackIds;
  }
  return mapVoteList(await asPartner<unknown>(org, `/v1/admin/vote-lists/${enc(list.id)}`, { method: 'PATCH', body }));
}

/** Route 178 `{status}`: publish / open (draft → open), pause (open → closed), resume. */
export async function setVoteListStatus(org: string, listId: string, status: 'open' | 'closed'): Promise<VoteList | null> {
  return mapVoteList(await asPartner<unknown>(org, `/v1/admin/vote-lists/${enc(listId)}`, { method: 'PATCH', body: { status } }));
}

/** Route 342: mark a track played (or not). */
export async function setTrackPlayed(org: string, listId: string, trackId: string, played: boolean): Promise<void> {
  await asPartner(org, `/v1/admin/vote-lists/${enc(listId)}/tracks/${enc(trackId)}`, { method: 'PATCH', body: { played } });
}

/* ───────── Reviews (social): routes 102–107, 332/333 ───────── */

export type ReviewTarget = 'event' | 'venue' | 'organizer';
export type StaffReview = Readonly<{
  id: string;
  targetType: ReviewTarget;
  eventTitle: string | null;
  authorName: string;
  authorInitials: string;
  rating: number;
  comment: string;
  createdAt: string;
  reply: string | null;
  canReply: boolean;
}>;

export async function fetchReviews(org: string): Promise<{ reviews: StaffReview[]; average: number | null; toAnswer: number | null }> {
  const [list, summary] = await Promise.all([
    asPartner<unknown>(org, '/v1/admin/reviews', { query: { targetType: 'all' } }),
    asPartner<unknown>(org, '/v1/admin/reviews/summary', { query: { targetType: 'all' } }).catch(() => null),
  ]);
  const reviews = items(list)
    .map((v): StaffReview | null => {
      const o = obj(v);
      const id = str(o.id);
      const rating = num(o.rating);
      if (!id || rating === null) return null;
      const a = obj(o.author);
      const name = str(a.displayName) ?? str(o.userName) ?? '—';
      const t = str(o.targetType);
      const reply = o.reply && typeof o.reply === 'object' ? str(obj(o.reply).text) : str(o.adminReply);
      const source = str(o.source) ?? 'gooswing';
      return {
        id,
        targetType: t === 'venue' || t === 'organizer' ? t : 'event',
        eventTitle: str(o.eventTitle),
        authorName: name,
        authorInitials: str(a.initials) ?? initialsOf(name),
        rating: Math.max(1, Math.min(5, Math.round(rating))),
        comment: str(o.comment) ?? '',
        createdAt: str(o.createdAt) ?? '',
        reply,
        canReply: typeof o.canReply === 'boolean' ? o.canReply : source === 'gooswing',
      };
    })
    .filter((r): r is StaffReview => r !== null)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const s = obj(summary);
  return { reviews, average: num(s.average), toAnswer: num(s.toAnswer) ?? reviews.filter((r) => r.canReply && !r.reply).length };
}

function replyPath(id: string, target: ReviewTarget): string {
  if (target === 'venue') return `/v1/admin/venue-reviews/${enc(id)}/reply`;
  if (target === 'organizer') return `/v1/admin/organizer-reviews/${enc(id)}/reply`;
  return `/v1/admin/reviews/${enc(id)}/reply`;
}

export async function saveReviewReply(org: string, id: string, target: ReviewTarget, reply: string): Promise<void> {
  await asPartner(org, replyPath(id, target), { method: 'PUT', body: { reply } });
}

/** Reviews without a reply (route 103 `toAnswer`), for the Home card. */
export async function fetchReviewsToAnswer(org: string): Promise<number | null> {
  const s = obj(await asPartner<unknown>(org, '/v1/admin/reviews/summary', { query: { targetType: 'all' } }));
  return num(s.toAnswer);
}

/** Deezer search (public API, same as the guest "Suggest songs" sheet), mapped to the vote-list track payload. */
export async function searchTracks(q: string): Promise<TrackInput[]> {
  const query = q.trim();
  if (!query) return [];
  const res = await fetch(`https://api.deezer.com/search/track?q=${enc(query)}&limit=20`);
  if (!res.ok) throw new Error(`Deezer search failed (${res.status})`);
  return arr(obj(await res.json()).data)
    .map((r): TrackInput | null => {
      const o = obj(r);
      const id = num(o.id) ?? (str(o.id) ? Number(o.id) : null);
      const title = str(o.title);
      if (id === null || !Number.isFinite(id) || !title) return null;
      const album = obj(o.album);
      const artist = obj(o.artist);
      return {
        deezerTrackId: String(id),
        trackTitle: title,
        artistName: str(artist.name) ?? '',
        deezerArtistId: num(artist.id) !== null ? String(artist.id) : null,
        deezerAlbumId: num(album.id) !== null ? String(album.id) : null,
        albumTitle: str(album.title),
        artworkUrl: str(album.cover_medium) ?? str(album.cover_small),
        deezerLink: str(o.link),
        previewUrl: str(o.preview),
        durationSec: num(o.duration),
      };
    })
    .filter((t): t is TrackInput => t !== null);
}
