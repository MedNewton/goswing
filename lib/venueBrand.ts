// lib/venueBrand.ts — a venue's profile picture (logo) and cover.
//
// Venue records rarely carry them yet, so they fall back to the venue partner
// that owns the venue (`venue.organizerId`). Organizers can also host events at
// a registered venue they don't own, so an event's organizer is never taken as
// the venue's owner — except, until the API sends `organizerId` on every venue,
// when every known event at that venue has the same host. Lookups are cached.
import { useEffect, useState } from 'react';

import { getOrganizerById } from '@/lib/supabase/organizers';
import { useEvents } from '@/providers/EventsProvider';

export type VenueBrand = Readonly<{ logoUrl: string | null; coverUrl: string | null }>;

const cache = new Map<string, Promise<VenueBrand | null>>();

export function organizerBrand(organizerId: string): Promise<VenueBrand | null> {
  let hit = cache.get(organizerId);
  if (!hit) {
    hit = getOrganizerById(organizerId)
      .then((o) => (o ? { logoUrl: o.logoUrl ?? null, coverUrl: o.coverImageUrl ?? null } : null))
      .catch(() => null);
    cache.set(organizerId, hit);
  }
  return hit;
}

type HostedEvent = Readonly<{ organizerId?: string | null; venueId?: string | null; venue: string }>;

/**
 * Interim owner guess for a venue record without `organizerId`: the single
 * host of all known events at that venue (by id, else by name). Two or more
 * hosts means guest organizers play there, so we can't tell — null.
 */
export function venueOwnerFromEvents(events: ReadonlyArray<HostedEvent>, venueId: string | null | undefined, name: string): string | null {
  const key = name.trim().toLowerCase();
  const hosts = new Set<string>();
  for (const e of events) {
    const here = venueId ? e.venueId === venueId : !!key && !e.venueId && e.venue.trim().toLowerCase() === key;
    if (here && e.organizerId) hosts.add(e.organizerId);
  }
  return hosts.size === 1 ? [...hosts][0] : null;
}

export type VenueBrandInput = Readonly<{
  name: string;
  venueId?: string | null;
  /** The venue record's owner (venue partner) — never an event's organizer. */
  organizerId?: string | null;
  logoUrl?: string | null;
  coverUrl?: string | null;
}>;

/** Logo and cover for a registered venue; pass null for places not on GoSwing. */
export function useVenueBrand(input: VenueBrandInput | null): VenueBrand {
  const { events } = useEvents();
  const name = input?.name.trim().toLowerCase() ?? '';
  const venueId = input?.venueId ?? null;
  const ownLogo = input?.logoUrl ?? null;
  const ownCover = input?.coverUrl ?? null;
  const organizerId =
    input == null || (ownLogo && ownCover)
      ? null
      : (input.organizerId ?? venueOwnerFromEvents(events, venueId, name));

  const [org, setOrg] = useState<VenueBrand | null>(null);
  useEffect(() => {
    let alive = true;
    setOrg(null);
    if (!organizerId) return;
    void organizerBrand(organizerId).then((b) => alive && setOrg(b));
    return () => {
      alive = false;
    };
  }, [organizerId]);

  return { logoUrl: ownLogo ?? org?.logoUrl ?? null, coverUrl: ownCover ?? org?.coverUrl ?? null };
}
