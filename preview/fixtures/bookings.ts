// preview/fixtures/bookings.ts — fake API responses for the bookings area (web preview only).
//
// Query flags on the preview URL (http://localhost:8103/?p4=1):
//   p4=1        Phase 4 checkout: reservation holds, pay at venue, door/sale prices.
//   p4=0        strip every Phase 4 field from bookings (today's API shape).
//   offline=1   bookings requests fail like a network error (shows the cache).
//   empty=1     no bookings at all.
// By default bookings include Phase 4 fields on SOME reservations only.
import type { MockHandler } from '../api/router';
import { at, inHours } from './time';
import { EVENTS } from './core';

function flag(name: string): string | null {
  try {
    return new URLSearchParams(globalThis.location?.search ?? '').get(name);
  } catch {
    return null;
  }
}

type Holder = { firstName: string; lastName: string; email: string };
type T = { holder: Holder; price: number; type: string; paid?: boolean | null; checkedInAt?: string | null };

const ME: Holder = { firstName: 'Mehdi', lastName: 'Louijab', email: 'mehdi@example.com' };
const h = (firstName: string, lastName: string): Holder => ({ firstName, lastName, email: `${firstName.toLowerCase()}@example.com` });

function reservation(
  id: string,
  ev: { id: string; title: string; venue: string; city: string; startsAt: string; endsAt: string; address?: string },
  tickets: T[],
  opts: { status?: string; savings?: number; ref?: string; mode?: 'payNow' | 'payAtVenue'; p4?: boolean } = {},
): Record<string, unknown> {
  const total = tickets.reduce((a, t) => a + t.price, 0);
  const paidCount = tickets.filter((t) => t.paid !== false).length;
  const p4 = opts.p4 ?? false;
  const paymentStatus = paidCount === tickets.length ? 'paid' : paidCount === 0 ? 'unpaid' : 'partlyPaid';
  const items = [{ id: `${id}-it1`, ticketTypeId: `${ev.id}-tt1`, ticketTypeName: tickets[0].type, quantity: tickets.length, unitPriceCents: tickets[0].price, lineTotalCents: total, benefits: [] }];
  const base: Record<string, unknown> = {
    id,
    eventId: ev.id,
    eventExternalId: ev.id,
    status: opts.status ?? 'confirmed',
    title: ev.title,
    startsAtIso: ev.startsAt,
    endsAtIso: ev.endsAt,
    venueName: ev.venue,
    venueCity: ev.city,
    currency: 'EUR',
    totalAmountCents: total,
    savingsCents: opts.savings ?? 0,
    orderedAt: inHours(-72),
    totalTickets: tickets.length,
    items,
    tickets: tickets.map((t, i) => ({
      id: `${id}-t${i + 1}`,
      reservationItemId: `${id}-it1`,
      ticketNo: i + 1,
      ticketCode: null,
      ticketTypeName: t.type,
      unitPriceCents: t.price,
      currency: 'EUR',
      holder: t.holder,
      qrValue: opts.status === 'cancelled' ? null : `GSV1:res=${id};tkt=${id}-t${i + 1};n=${i + 1}`,
      qrCaption: null,
      checkedInAt: t.checkedInAt ?? null,
      ...(p4 ? { paymentStatus: t.price === 0 ? 'free' : t.paid === false ? 'unpaid' : 'paid', paidAt: null, chargedPriceCents: t.price } : {}),
    })),
  };
  if (p4) {
    Object.assign(base, {
      bookingRef: opts.ref ?? null,
      paymentMode: opts.mode ?? 'payNow',
      paymentStatus,
      paidCents: tickets.filter((t) => t.paid !== false).reduce((a, t) => a + t.price, 0),
      dueCents: tickets.filter((t) => t.paid === false).reduce((a, t) => a + t.price, 0),
      // Pay-at-venue tickets still unpaid are released when entry closes (§ G.6).
      releaseAt: opts.mode === 'payAtVenue' && paidCount < tickets.length ? new Date(Date.parse(ev.startsAt) + 2 * 3600_000).toISOString() : null,
      paymentDueAt: null,
      showOnProfile: false,
      // Like the live API: `event.id` is Odoo's numeric id, `externalId` the uuid.
      event: { id: 900, externalId: ev.id, title: ev.title, imageUrl: null, addressLine1: ev.address ?? null, venueName: ev.venue, venueCity: ev.city },
    });
  }
  return base;
}

function data(): { active: unknown[]; past: unknown[]; summary?: unknown } {
  // Like the live API for an account with no bookings (its summary currency is then meaningless).
  if (flag('empty') === '1') return { active: [], past: [], summary: { totalSavingsCents: 0, currency: 'USD', bookingsCount: 0, ticketsCount: 0, activeCount: 0 } };
  const p4 = flag('p4') !== '0';
  const active = [
    ...createdList,
    reservation('r-e1', { id: 'e1', title: 'Deep House Session', venue: 'Studio Neuf', city: 'Paris', startsAt: inHours(-1), endsAt: inHours(4), address: '9 rue Oberkampf, Paris 11e' },
      [{ holder: ME, price: 1300, type: 'GoSwing early entry' }],
      { savings: 700, ref: 'GS-KTQZ22', p4 }),
    reservation('r-e3', { id: 'e3', title: 'Afro Night on the Roof', venue: 'Toit Rouge', city: 'Paris', startsAt: at(1, 19), endsAt: at(2, 1), address: '12 bd Voltaire, Paris 11e' },
      [
        { holder: ME, price: 1900, type: 'Group of 4 · terrace table' },
        { holder: h('Inès', 'R.'), price: 1900, type: 'Group of 4 · terrace table' },
        { holder: h('Omar', 'T.'), price: 1900, type: 'Group of 4 · terrace table', paid: false },
        { holder: h('Léa', 'P.'), price: 1900, type: 'Group of 4 · terrace table' },
      ],
      { savings: 1200, ref: 'GS-AFR4X9', mode: 'payAtVenue', p4 }),
    // No Phase 4 fields here: the UI must look right with today's API shape.
    reservation('r-e4', { id: 'e4', title: 'Winter Open Air Fest', venue: 'Les Berges Est', city: 'Paris', startsAt: at(3, 16), endsAt: at(3, 23, 59) },
      [{ holder: ME, price: 3900, type: 'Early bird' }, { holder: h('Yanis', 'B.'), price: 3900, type: 'Early bird' }],
      { savings: 3200 }),
  ];
  const past = [
    reservation('r-p1', { id: 'p1', title: 'Soirée Jazz Live', venue: 'Le Caveau Bleu', city: 'Paris', startsAt: at(-4, 21), endsAt: at(-3, 1) },
      [{ holder: ME, price: 1000, type: 'Entry + 1 drink', checkedInAt: at(-4, 21, 12) }],
      { savings: 500 }),
    reservation('r-p2', { id: 'p2', title: 'Techno Marathon', venue: 'Hangar Nord', city: 'Saint-Denis', startsAt: at(-12, 23), endsAt: at(-11, 7) },
      [
        { holder: ME, price: 1800, type: 'Standard entry', checkedInAt: at(-12, 23, 48) },
        { holder: h('Karim', 'L.'), price: 1800, type: 'Standard entry', checkedInAt: at(-12, 23, 49) },
        { holder: h('Julie', 'V.'), price: 1800, type: 'Standard entry' },
      ],
      { savings: 2100, ref: 'GS-TCH552', p4 }),
  ];
  return {
    active,
    past,
    ...(p4 ? { summary: { totalSavingsCents: 7700, currency: 'EUR', bookingsCount: 5, ticketsCount: 11, activeCount: 3 } } : {}),
  };
}

function offline(): void {
  if (flag('offline') === '1') throw new TypeError('Network request failed');
}

/** Reservations made in the preview (POST /v1/reservations), kept across reloads. */
const CREATED_KEY = 'preview.bookings.created';
const createdList: Array<Record<string, unknown>> = (() => {
  try {
    return JSON.parse(globalThis.localStorage?.getItem(CREATED_KEY) ?? '[]') as Array<Record<string, unknown>>;
  } catch {
    return [];
  }
})();
function saveCreated(): void {
  try {
    globalThis.localStorage?.setItem(CREATED_KEY, JSON.stringify(createdList));
  } catch {
    // ignore
  }
}

export const bookingsHandlers: MockHandler[] = [
  { method: 'GET', path: /^\/v1\/me\/reservations$/, handle: () => { offline(); return data(); } },
  {
    method: 'GET',
    path: /^\/v1\/reservations\/([^/]+)$/,
    handle: (r) => {
      offline();
      const id = r.params[0];
      const d = data();
      const all = [...d.active, ...d.past] as Array<Record<string, unknown>>;
      const found = all.find((x) => x.id === id);
      if (!found) return { status: 404, json: { error: { code: 'not_found', message: 'Reservation not found' } } };
      const { title, startsAtIso, endsAtIso, venueName, venueCity, eventId, ...rest } = found;
      const ev = (found.event as Record<string, unknown> | undefined) ?? {};
      return { ...rest, event: { ...ev, id: eventId, title, startsAtIso, endsAtIso, venueName, venueCity } };
    },
  },
  {
    method: 'POST',
    path: /^\/v1\/reservations$/,
    handle: (r) => {
      const body = (r.body ?? {}) as {
        eventId?: string;
        quantities?: Record<string, number>;
        paymentMode?: string;
        attendees?: Array<{ firstName: string; lastName: string; email: string }>;
      };
      const qty = Object.values(body.quantities ?? {}).reduce((a, b) => a + b, 0);
      const id = `r-new-${Date.now().toString(36)}`;
      const p4 = flag('p4') === '1';
      const ev = EVENTS.find((e) => e.id === body.eventId);
      const price = p4 ? 1000 : 1500;
      if (ev) {
        createdList.push(
          reservation(
            id,
            { id: ev.id, title: ev.title, venue: String(ev.venue), city: 'Paris', startsAt: String(ev.startsAtIso), endsAt: String(ev.endsAtIso), address: p4 ? '14 rue de la Roquette, Paris 11e' : undefined },
            // No online payment yet: tickets stay unpaid and are paid at the door.
            (body.attendees ?? []).map((a) => ({ holder: a, price, type: 'Entry + 1 drink', paid: p4 ? false : null })),
            { ref: `GS-${id.slice(-6).toUpperCase()}`, mode: body.paymentMode === 'payAtVenue' ? 'payAtVenue' : 'payNow', p4 },
          ),
        );
        saveCreated();
      }
      // POST /v1/reservations answers 200. Until Stripe exists a payNow booking is
      // confirmed too, with unpaid tickets (paid at the door).
      return {
        reservationId: id,
        status: 'confirmed',
        totals: { totalTickets: qty, subtotalCents: qty * 1000, serviceFeeCents: p4 ? 0 : qty * 500, totalCents: qty * price, currency: 'EUR' },
        ...(p4
          ? { bookingRef: `GS-${id.slice(-6).toUpperCase()}`, paymentMode: body.paymentMode ?? 'payNow', paymentStatus: 'unpaid', paymentDueAt: null, savingsCents: qty * 500 }
          : {}),
      };
    },
  },
  // L.4 cancel: only pay-at-venue bookings with no paid ticket (else 409).
  {
    method: 'POST',
    path: /^\/v1\/reservations\/([^/]+)\/cancel$/,
    handle: (r) => {
      const id = r.params[0];
      const mine = createdList.find((x) => x.id === id);
      const fixed = [...data().active, ...data().past].find((x) => (x as Record<string, unknown>).id === id) as Record<string, unknown> | undefined;
      const res = mine ?? fixed;
      if (!res) return { status: 404, json: { error: { code: 'not_found', message: 'Not found' } } };
      const paid = (res.tickets as Array<{ paymentStatus?: string }>).some((t) => t.paymentStatus === 'paid');
      if (res.status === 'cancelled') return { status: 409, json: { error: { code: 'conflict', message: 'Reservation is already closed', details: { reason: 'already_closed' } } } };
      if (res.paymentMode !== 'payAtVenue' || paid) return { status: 409, json: { error: { code: 'conflict', message: 'Only unpaid pay-at-venue bookings can be cancelled' } } };
      if (!mine) return { status: 409, json: { error: { code: 'conflict', message: 'Preview: only bookings made in the preview can be cancelled' } } };
      mine.status = 'cancelled';
      mine.tickets = (mine.tickets as Array<Record<string, unknown>>).map((t) => ({ ...t, qrValue: null }));
      saveCreated();
      return mine;
    },
  },
  // Route 153: showOnProfile (stored only).
  {
    method: 'PATCH',
    path: /^\/v1\/reservations\/([^/]+)$/,
    handle: (r) => {
      const mine = createdList.find((x) => x.id === r.params[0]);
      if (!mine) return { status: 404, json: { error: { code: 'not_found', message: 'Not found' } } };
      mine.showOnProfile = !!(r.body as { showOnProfile?: boolean })?.showOnProfile;
      saveCreated();
      return mine;
    },
  },
  {
    method: 'GET',
    path: /^\/v1\/me\/payment-methods$/,
    handle: () => ({
      items: [
        { id: 'pm1', userId: 'user_preview', provider: 'stripe', cardBrand: 'visa', cardLastFour: '4242', cardExpMonth: 8, cardExpYear: 2028, isDefault: true },
      ],
      nextCursor: null,
      hasMore: false,
    }),
  },
  // Phase 4 holds (routes 145–147): only with ?p4=1, otherwise "not available".
  {
    method: 'POST',
    path: /^\/v1\/reservation-holds$/,
    handle: (r) => {
      if (flag('p4') !== '1') return { status: 404, json: { error: { code: 'not_found', message: 'No route' } } };
      return hold((r.body as { quantities?: Record<string, number> })?.quantities ?? {});
    },
  },
  {
    method: 'PATCH',
    path: /^\/v1\/reservation-holds\/([^/]+)$/,
    handle: (r) => {
      if (flag('p4') !== '1') return { status: 404, json: { error: { code: 'not_found', message: 'No route' } } };
      return hold((r.body as { quantities?: Record<string, number> })?.quantities ?? {});
    },
  },
  { method: 'DELETE', path: /^\/v1\/reservation-holds\/([^/]+)$/, handle: () => ({ status: 204, json: undefined }) },
  // Soirée Jazz Live (e2) is the checkout example of the prototype. With ?p4=1 it
  // gets the Phase 4 checkout fields (pay at venue, max per order, address).
  {
    method: 'GET',
    path: /^\/v1\/events\/(e2)$/,
    handle: () => {
      const ev = EVENTS.find((e) => e.id === 'e2');
      return flag('p4') === '1'
        ? { ...ev, payAtVenueEnabled: true, maxTicketsPerOrder: 10, venueInfo: { name: 'Le Caveau Bleu', addressLine1: '14 rue de la Roquette', city: 'Paris' } }
        : ev;
    },
  },
  // Indie Live (e7) allows paying at the venue with ?p4=1: a booking made there
  // can be cancelled from the ticket screen (L.4).
  {
    method: 'GET',
    path: /^\/v1\/events\/(e7)$/,
    handle: () => {
      const ev = EVENTS.find((e) => e.id === 'e7');
      return flag('p4') === '1' ? { ...ev, payAtVenueEnabled: true, maxTicketsPerOrder: 10 } : ev;
    },
  },
  {
    method: 'GET',
    path: /^\/v1\/events\/(e2)\/ticket-types$/,
    handle: () => {
      const p4 = flag('p4') === '1';
      return [
        { id: 'e2-tt1', name: 'Entry + 1 drink', priceCents: p4 ? 1500 : 1000, currency: 'EUR', isFree: false, freeForLadies: false, benefits: ['1 drink'], seatsMax: 200, seatsAvailable: 12,
          ...(p4 ? { salePriceCents: 1000, doorPriceCents: 1500 } : {}) },
      ];
    },
  },
];

function hold(quantities: Record<string, number>): unknown {
  const qty = Object.values(quantities).reduce((a, b) => a + b, 0);
  if (qty > 10) {
    return { status: 422, json: { error: { code: 'max_per_order', message: 'Too many tickets for one order', details: { maxTicketsPerOrder: 10, requested: qty } } } };
  }
  // Same prices as the ticket types served for the event (e2 has a GoSwing sale price).
  const price = (id: string): { unit: number; regular: number; door: number | null } =>
    id === 'e2-tt1' ? { unit: 1000, regular: 1500, door: 1500 } : id.endsWith('-tt2') ? { unit: 1800, regular: 1800, door: null } : { unit: 1300, regular: 1300, door: null };
  const lines = Object.entries(quantities)
    .filter(([, q]) => q > 0)
    .map(([ticketTypeId, quantity]) => {
      const p = price(ticketTypeId);
      return { ticketTypeId, quantity, unitPriceCents: p.unit, regularUnitPriceCents: p.regular, doorUnitPriceCents: p.door, lineTotalCents: p.unit * quantity };
    });
  const subtotal = lines.reduce((a, l) => a + l.lineTotalCents, 0);
  const savings = lines.reduce((a, l) => {
    const p = price(l.ticketTypeId);
    return a + ((p.door ?? p.regular) - p.unit) * l.quantity;
  }, 0);
  return {
    holdId: 'hold-1',
    expiresAt: new Date(Date.now() + 10 * 60_000).toISOString(),
    quantities,
    pricing: { lines, subtotalCents: subtotal, serviceFeeCents: 0, totalCents: subtotal, savingsCents: savings, currency: 'EUR' },
  };
}
