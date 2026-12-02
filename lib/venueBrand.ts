// lib/venueBrand.ts — a venue's profile picture (logo) and cover.
//
// Venue records rarely carry them yet, so they fall back to the organizer that
// runs the venue: the one we already know (e.g. from an event), else the
// organizer of an event held at that venue. Organizer lookups are cached.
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

export type VenueBrandInput = Readonly<{
  name: string;
  venueId?: string | null;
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
      : (input.organizerId ??
        events.find((e) => e.organizerId && ((venueId && e.venueId === venueId) || (!!name && e.venue.trim().toLowerCase() === name)))?.organizerId ??
        null);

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
