// preview/fixtures/staff.ts — fake API responses for team access (web preview only).
//
// Query flags on the preview URL:
//   no380=1     route 380 (staff events) is not deployed: the app falls back to 75 / 316.
//   noTeam=1    the user is in no team and has no invitation.
// Changes (check-ins, vote list edits, replies) are kept in memory until reload.
import type { MockHandler } from '../api/router';
import { at, inHours } from './time';

function flag(name: string): string | null {
  try {
    return new URLSearchParams(globalThis.location?.search ?? '').get(name);
  } catch {
    return null;
  }
}

const OA = 'org-open-air';
const CB = 'org-caveau-bleu';
const BE = 'org-berges-est';

const MEMBERSHIPS: Record<string, unknown>[] = [
  {
    organizerId: OA,
    name: 'Open Air Collective',
    initials: 'OA',
    logoUrl: null,
    partnerType: 'organizer',
    verificationStatus: 'verified',
    role: 'member',
    permissions: ['music', 'entry', 'social'],
    eventAccess: 'all',
    grantedBy: { name: 'Inès' },
    today: { eventCount: 2, firstStartsAt: inHours(1), ticketsSold: 460, checkedIn: 175, songRequests: 148, reviewsToAnswer: 3 },
  },
  {
    organizerId: CB,
    name: 'Le Caveau Bleu',
    initials: 'CB',
    logoUrl: null,
    partnerType: 'venue',
    verificationStatus: 'verified',
    role: 'member',
    permissions: ['entry', 'social'],
    eventAccess: { count: 1 },
    grantedBy: { name: 'Karim' },
    today: { eventCount: 1, firstStartsAt: inHours(3), ticketsSold: 86, checkedIn: 0, songRequests: null, reviewsToAnswer: 1 },
  },
  {
    organizerId: BE,
    name: 'Les Berges Est',
    initials: 'BE',
    logoUrl: null,
    partnerType: 'venue',
    verificationStatus: 'verified',
    role: 'member',
    permissions: ['music'],
    eventAccess: 'all',
    grantedBy: null,
    today: null,
  },
];

const INVITES = [
  {
    id: 'inv-1',
    token: 'tok-kasa-nights-0001',
    partner: { id: 'org-kasa', name: 'Kasa Nights', initials: 'KN', logoUrl: null, partnerType: 'organizer' },
    invitedBy: { displayName: 'Awa' },
    role: 'member',
    permissions: ['social'],
    eventAccess: 'all',
    expiresAt: inHours(24 * 6),
  },
];

const EV1 = 'ev-winter-open-air';
const EV2 = 'ev-vinyl-market';

function staffEvents(org: string): unknown[] {
  if (org === CB) {
    return [
      { id: 'ev-caveau-jazz', title: 'Jazz au Caveau', startsAt: inHours(3), endsAt: inHours(8), doorsOpenAt: inHours(2.5), venueName: 'Le Caveau Bleu', heroImageUrl: null, status: 'published', myPermissions: ['entry', 'social'], door: { ticketsSold: 86, checkedIn: 0, unpaidTickets: 4, dueCents: 4000, currency: 'EUR' }, music: null },
    ];
  }
  if (org === BE) {
    return [
      { id: 'ev-berges-fri', title: 'Friday at the River', startsAt: at(3, 21), endsAt: at(4, 3), doorsOpenAt: null, venueName: 'Les Berges Est', heroImageUrl: null, status: 'published', myPermissions: ['music'], door: null, music: { mode: 'both', managedBy: 'artist', canEditMusic: false, suggestionsCloseAt: at(3, 18), votingOpensAt: at(3, 22), songRequests: 12, voteList: null } },
    ];
  }
  return [
    {
      id: EV1,
      title: 'Winter Open Air Fest',
      startsAt: inHours(1),
      endsAt: inHours(9),
      doorsOpenAt: inHours(0.5),
      venueName: 'Les Berges Est',
      heroImageUrl: null,
      status: 'published',
      myPermissions: ['music', 'entry', 'social'],
      door: { ticketsSold: 320, checkedIn: checkedCount(EV1), unpaidTickets: 12, dueCents: 15400, currency: 'EUR' },
      music: { mode: 'vote', managedBy: 'venue', canEditMusic: true, suggestionsCloseAt: null, votingOpensAt: inHours(3), songRequests: 0, voteList: { id: LIST.id, status: LIST.status, trackCount: LIST.items.length } },
    },
    {
      id: EV2,
      title: 'Vinyl Market & DJs',
      startsAt: inHours(-2),
      endsAt: inHours(4),
      doorsOpenAt: inHours(-2),
      venueName: 'Studio Neuf',
      heroImageUrl: null,
      status: 'published',
      myPermissions: ['music', 'entry'],
      door: { ticketsSold: 140, checkedIn: checkedCount(EV2), unpaidTickets: 9, dueCents: 11800, currency: 'EUR' },
      music: { mode: 'suggest', managedBy: 'venue', canEditMusic: true, suggestionsCloseAt: inHours(2), votingOpensAt: null, songRequests: 148, voteList: null },
    },
  ];
}

/* ───────── guests ───────── */

type Guest = Record<string, unknown> & { id: string; eventId: string; checkedInAt: string | null; dueCents: number };
const NAMES = ['Inès Martin', 'Yanis Benali', 'Karim Tazi', 'Lina Haddad', 'Hugo Morel', 'Nadia Kaci', 'Max Durand', 'Sofia Ricci', 'Tom Leroy', 'Awa Diallo', 'Jade Petit', 'Rayan Amrani'];
const GUESTS: Guest[] = NAMES.map((n, i) => {
  const ev = i % 3 === 1 ? EV2 : EV1;
  const due = i % 4 === 1 ? 1000 + (i % 3) * 300 : 0;
  return {
    id: `tk-${i + 1}`,
    ticketCode: `GS-${(4096 + i * 377).toString(36).toUpperCase()}`,
    holderName: n,
    ticketTypeName: i % 3 === 0 ? 'Standard entry' : i % 3 === 1 ? 'Early bird' : 'Entry + 1 drink',
    eventId: ev,
    eventTitle: ev === EV1 ? 'Winter Open Air Fest' : 'Vinyl Market & DJs',
    paidVia: due ? null : 'online',
    paymentStatus: due ? 'unpaid' : 'paid',
    dueCents: due,
    currency: 'EUR',
    checkedInAt: i % 5 === 3 ? inHours(-0.4) : null,
    checkinId: i % 5 === 3 ? `ci-${i}` : null,
    reservationTickets: i === 0 ? 2 : 1,
    isGuestList: i === 9,
    isBanned: i === 11,
  };
});
const BASE_IN: Record<string, number> = { [EV1]: 120, [EV2]: 52 };
function checkedCount(ev: string): number {
  return (BASE_IN[ev] ?? 0) + GUESTS.filter((g) => g.eventId === ev && g.checkedInAt).length;
}

function guestPage(eventId: string | null, q: URLSearchParams): unknown {
  const text = (q.get('q') ?? '').toLowerCase();
  const status = q.get('status');
  const scope = GUESTS.filter((g) => (eventId ? g.eventId === eventId : LAST_ORG === OA));
  const list = scope.filter((g) => {
    if (text && !`${g.holderName} ${g.ticketCode}`.toLowerCase().includes(text)) return false;
    if (status === 'checkedIn') return !!g.checkedInAt;
    if (status === 'notCheckedIn') return !g.checkedInAt;
    if (status === 'unpaid') return g.dueCents > 0 && !g.checkedInAt;
    if (status === 'paid') return g.paidVia === 'online';
    return true;
  });
  return {
    items: list,
    nextCursor: null,
    hasMore: false,
    total: list.length,
    counts: { all: scope.length, checkedIn: scope.filter((g) => g.checkedInAt).length, notCheckedIn: scope.filter((g) => !g.checkedInAt).length, unpaid: scope.filter((g) => g.dueCents > 0 && !g.checkedInAt).length, guestList: 1, cancelled: 0 },
    events: eventId ? undefined : staffEvents(LAST_ORG).filter((e) => (e as { door: unknown }).door).map((e) => {
      const o = e as Record<string, unknown>;
      const d = o.door as Record<string, number>;
      return { id: o.id, title: o.title, startsAt: o.startsAt, endsAt: o.endsAt, venueName: o.venueName, ticketsSold: d.ticketsSold, checkedIn: d.checkedIn };
    }),
  };
}

function checkin(body: Record<string, unknown>): { status?: number; json: unknown } {
  const code = typeof body.ticketCode === 'string' ? body.ticketCode.toUpperCase() : null;
  const qr = typeof body.qrValue === 'string' ? body.qrValue : null;
  const g = GUESTS.find((x) => x.id === body.ticketId || (code && x.ticketCode === code) || (qr && qr.includes(String(x.ticketCode))));
  if (!g) return { status: 404, json: { error: { code: 'ticket_not_found', message: 'Unknown ticket' } } };
  if (body.eventId && body.eventId !== g.eventId) {
    return { status: 409, json: { error: { code: 'wrong_event', message: 'Ticket for another event', details: { otherEventId: g.eventId, otherEventTitle: g.eventTitle } } } };
  }
  if (g.checkedInAt) return { status: 409, json: { error: { code: 'already_checked_in', message: 'Already', details: { checkedInAt: g.checkedInAt, checkedInBy: { name: 'Sami' }, holderName: g.holderName } } } };
  const ticket = { id: g.id, holderName: g.holderName, ticketTypeName: g.ticketTypeName, dueCents: g.dueCents, currency: 'EUR' };
  if (g.isBanned) return { json: { result: 'banned', ticket, ban: { until: at(60, 0), reasonLabel: 'Aggressive behaviour' } } };
  if (g.dueCents > 0) return { json: { result: 'payment_due', ticket, eventId: g.eventId, eventTitle: g.eventTitle } };
  g.checkedInAt = new Date().toISOString();
  g.checkinId = `ci-${g.id}`;
  return { json: { result: 'checked_in', ticket, checkinId: g.checkinId, eventId: g.eventId, eventTitle: g.eventTitle } };
}

/* ───────── music ───────── */

const SONGS = [
  ['Show Me Love', 'Robin S.', 31],
  ['Finally', 'Kings of Tomorrow', 22],
  ['Music Sounds Better With You', 'Stardust', 19],
  ['Lady (Hear Me Tonight)', 'Modjo', 17],
  ['Gypsy Woman', 'Crystal Waters', 12],
  ['Professional Widow', 'Tori Amos', 9],
] as const;

const LIST = {
  id: 'vl-winter',
  title: 'Winter Open Air Fest',
  status: 'draft' as string,
  opensAt: inHours(3),
  votesPerUser: 3,
  voterCount: null as number | null,
  items: SONGS.slice(0, 5).map(([title, artistName], i) => ({ trackId: `vt-${i + 1}`, title: title as string, artistName: artistName as string, artworkUrl: null, voteCount: 0, fromSuggestionId: i < 3 ? `sg-${i}` : null, playedAt: null as string | null })),
};

const REVIEWS = [
  { id: 'rv-1', targetType: 'organizer', eventTitle: 'Summer Rooftop', author: { displayName: 'Camille R.' }, rating: 5, comment: 'Amazing sound and the vote for the songs was so fun!', createdAt: inHours(-20), reply: null, canReply: true },
  { id: 'rv-2', targetType: 'event', eventTitle: 'Winter Open Air Fest (last year)', author: { displayName: 'Julien B.' }, rating: 3, comment: 'Great line-up but the queue at the door was long.', createdAt: inHours(-50), reply: null, canReply: true },
  { id: 'rv-3', targetType: 'organizer', eventTitle: null, author: { displayName: 'Sara M.' }, rating: 4, comment: 'Lovely crowd.', createdAt: inHours(-120), reply: { text: 'Thank you Sara, see you soon!' }, canReply: true },
  { id: 'rv-4', targetType: 'venue', source: 'google', eventTitle: null, author: { displayName: 'Google user' }, rating: 4, comment: 'Nice place by the river.', createdAt: inHours(-200), reply: null, canReply: false },
];

let LAST_ORG = OA;

export const staffHandlers: MockHandler[] = [
  { method: 'GET', path: /^\/v1\/admin\/memberships$/, handle: () => ({ items: flag('noTeam') ? [] : MEMBERSHIPS, lastActivePartnerId: null }) },
  { method: 'GET', path: /^\/v1\/me\/team-invitations$/, handle: () => ({ items: flag('noTeam') ? [] : INVITES }) },
  {
    method: 'POST',
    path: /^\/v1\/me\/team-invitations\/([^/]+)\/(accept|decline)$/,
    handle: (req) => {
      const i = INVITES.findIndex((x) => x.token === req.params[0]);
      const inv = INVITES[i];
      if (i >= 0) INVITES.splice(i, 1);
      if (inv && req.params[1] === 'accept') {
        MEMBERSHIPS.push({ organizerId: inv.partner.id, name: inv.partner.name, initials: inv.partner.initials, logoUrl: null, partnerType: inv.partner.partnerType, verificationStatus: 'verified', role: 'member', permissions: inv.permissions, eventAccess: 'all', grantedBy: { name: 'Awa' }, today: null });
        return { organizerId: inv.partner.id, role: 'member' };
      }
      return { status: 204, json: undefined };
    },
  },
  {
    method: 'GET',
    path: /^\/v1\/admin\/staff\/events$/,
    handle: (req) => {
      if (flag('no380')) return { status: 404, json: undefined };
      const window = req.query.get('window') ?? 'tonight';
      return { items: window === 'tonight' ? staffEvents(LAST_ORG).filter((e) => (e as { id: string }).id !== 'ev-berges-fri') : staffEvents(LAST_ORG).filter((e) => (e as { id: string }).id === 'ev-berges-fri'), nextCursor: null, hasMore: false };
    },
  },
  { method: 'GET', path: /^\/v1\/admin\/door\/guests$/, handle: (req) => guestPage(null, req.query) },
  { method: 'GET', path: /^\/v1\/admin\/events\/([^/]+)\/guests$/, handle: (req) => guestPage(req.params[0] ?? null, req.query) },
  { method: 'POST', path: /^\/v1\/admin\/checkins$/, handle: (req) => checkin((req.body ?? {}) as Record<string, unknown>) },
  {
    method: 'DELETE',
    path: /^\/v1\/admin\/checkins\/([^/]+)$/,
    handle: (req) => {
      const g = GUESTS.find((x) => x.checkinId === req.params[0]);
      if (g) {
        g.checkedInAt = null;
        g.checkinId = null;
      }
      return { status: 204, json: undefined };
    },
  },
  {
    method: 'POST',
    path: /^\/v1\/admin\/tickets\/([^/]+)\/collect-payment$/,
    handle: (req) => {
      const g = GUESTS.find((x) => x.id === req.params[0]);
      if (g) {
        g.dueCents = 0;
        g.paidVia = 'door';
        g.checkedInAt = new Date().toISOString();
        g.checkinId = `ci-${g.id}`;
      }
      return { result: 'paid', checkinId: g?.checkinId };
    },
  },
  {
    method: 'GET',
    path: /^\/v1\/admin\/events\/([^/]+)\/door-stats$/,
    handle: () => ({
      arrivals: [18, 46, 58, 41, 12, 4].map((count, i) => ({ from: inHours(-3 + i * 0.5), count })),
      byTicketType: [
        { name: 'Early bird', checkedIn: 51, sold: 60 },
        { name: 'Standard entry', checkedIn: 78, sold: 102 },
        { name: 'Entry + 1 drink', checkedIn: 34, sold: 50 },
      ],
      showUpRate: 0.38,
      byStaff: [
        { staff: { name: 'You · Door 1' }, checkIns: 68 },
        { staff: { name: 'Sami · Door 2' }, checkIns: 74 },
      ],
    }),
  },
  { method: 'GET', path: /^\/v1\/admin\/events\/([^/]+)\/door-payments$/, handle: () => ({ totals: { cashCents: 9800, cardCents: 10000, totalCents: 19800 }, unpaidTickets: 21, dueCents: 27300, currency: 'EUR', byStaff: [] }) },
  { method: 'GET', path: /^\/v1\/admin\/events\/([^/]+)\/scan-log$/, handle: () => ({ items: [], hasMore: false }) },
  {
    method: 'GET',
    path: /^\/v1\/admin\/song-suggestions$/,
    handle: () =>
      SONGS.map(([title, artistName, n], i) => ({ trackKey: `k-${i}`, title, artistName, artworkUrl: null, suggestionCount: n, suggestionIds: [`sg-${i}`], inVoteList: i < 2 })),
  },
  { method: 'GET', path: /^\/v1\/admin\/events\/([^/]+)\/vote-lists$/, handle: (req) => ({ items: req.params[0] === EV1 ? [LIST] : [] }) },
  {
    method: 'PATCH',
    path: /^\/v1\/admin\/vote-lists\/([^/]+)$/,
    handle: (req) => {
      const b = (req.body ?? {}) as Record<string, unknown>;
      if (b.status === 'open' || b.status === 'closed') {
        LIST.status = b.status;
        if (b.status === 'open') {
          LIST.items.forEach((x, i) => (x.voteCount = 40 - i * 7));
          LIST.voterCount = 96;
        }
      }
      if (Array.isArray(b.trackIds)) {
        const order = b.trackIds as string[];
        LIST.items = order.map((id) => LIST.items.find((x) => x.trackId === id)).filter((x): x is (typeof LIST.items)[number] => !!x);
      }
      if (Array.isArray(b.removeTrackIds)) LIST.items = LIST.items.filter((x) => !(b.removeTrackIds as string[]).includes(x.trackId));
      const add = (b.tracks ?? b.addTracks) as Record<string, string>[] | undefined;
      if (Array.isArray(add)) add.forEach((tr, i) => LIST.items.push({ trackId: `vt-n${Date.now()}${i}`, title: tr.trackTitle ?? '', artistName: tr.artistName ?? '', artworkUrl: null, voteCount: 0, fromSuggestionId: null, playedAt: null }));
      return LIST;
    },
  },
  {
    method: 'PATCH',
    path: /^\/v1\/admin\/vote-lists\/([^/]+)\/tracks\/([^/]+)$/,
    handle: (req) => {
      const tr = LIST.items.find((x) => x.trackId === req.params[1]);
      if (tr) tr.playedAt = (req.body as { played?: boolean })?.played ? new Date().toISOString() : null;
      return tr ?? {};
    },
  },
  { method: 'GET', path: /^\/v1\/admin\/reviews$/, handle: () => ({ items: REVIEWS }) },
  { method: 'GET', path: /^\/v1\/admin\/reviews\/summary$/, handle: () => ({ average: 4.3, count: 128, toAnswer: REVIEWS.filter((r) => r.canReply && !r.reply).length }) },
  {
    method: 'PUT',
    path: /^\/v1\/admin\/(?:reviews|venue-reviews|organizer-reviews)\/([^/]+)\/reply$/,
    handle: (req) => {
      const r = REVIEWS.find((x) => x.id === req.params[0]);
      if (r) (r as Record<string, unknown>).reply = { text: (req.body as { reply?: string })?.reply ?? '' };
      return { ok: true };
    },
  },
];

/** The mock router has no headers: mockFetch passes the `X-Organizer-Id` of each request here. */
export function setPreviewActingPartner(id: string | null): void {
  LAST_ORG = id ?? OA;
}
