// screens/discover/useDiscoverData.ts
// Places and artists for the Discover tab, loaded per city. Events come from
// the shared EventsProvider. Failures hide the matching sections.
// Places = GoSwing venues + Google places around the city / position (bars,
// clubs, pubs, restaurants, cafés), like the map — so Discover is never empty
// where GoSwing has no venues yet.
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { listVenues, type Venue } from '@/lib/api/venues';
import { fetchGoogleNearby, googleLang, googlePhotoUrl, type GoogleNearbyPlace } from '@/lib/api/webPlaces';
import { distanceKm } from '@/lib/format';
import { getDiscoverPlaces, type RankedVenue } from '@/lib/api/discover';
import { getDiscoverArtists, type DiscoverArtist } from '@/lib/api/artists';

/** "Paris 11e" → "Paris"; "Lyon 2e Arrondissement" → "Lyon". */
export function cityFromLabel(label: string | null | undefined): string | null {
  const s = (label ?? '').trim();
  if (!s || s === '…') return null;
  return s.replace(/\s+\d.*$/, '').replace(/,.*$/, '').trim() || null;
}

/** Radius of the Google places search around the city / position. */
const GOOGLE_RADIUS_M = 3000;

function googleVenue(p: GoogleNearbyPlace): Venue {
  const pl = p.priceLevel != null ? Math.min(3, Math.max(1, Math.round(p.priceLevel))) : null;
  return {
    id: `g-${p.placeId}`,
    name: p.name,
    venueType: p.kind,
    addressLine1: p.address,
    city: null,
    lat: p.location.lat,
    lng: p.location.lng,
    description: null,
    coverImageUrl: p.photo ? googlePhotoUrl(p.photo.name, 640) : null,
    capacity: null,
    freeAccess: false,
    freeForLadies: false,
    organizerId: null,
    priceLevel: pl === 1 || pl === 2 || pl === 3 ? pl : null,
    openNow: p.openNow ?? null,
    rating: p.rating ? { average: p.rating, count: p.ratingCount ?? 0 } : null,
    source: 'google',
    coverNeedsAuth: !!p.photo,
  };
}

/** GoSwing venues first; Google places that are the same place are dropped. */
function mergePlaces(own: ReadonlyArray<Venue>, google: ReadonlyArray<Venue>): ReadonlyArray<Venue> {
  const norm = (s: string): string => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');
  const dup = (g: Venue): boolean =>
    own.some(
      (v) =>
        norm(v.name) === norm(g.name) &&
        (v.lat == null || v.lng == null || g.lat == null || g.lng == null || distanceKm({ latitude: v.lat, longitude: v.lng }, { latitude: g.lat, longitude: g.lng }) < 0.25),
    );
  return [...own, ...google.filter((g) => !dup(g))];
}

export type DiscoverData = Readonly<{
  /** null = places unavailable (section hidden). */
  venues: ReadonlyArray<Venue> | null;
  /** Server ranking (Phase 4 route 136); null = rank on the device. */
  rankedVenues: ReadonlyArray<RankedVenue> | null;
  /** null = artists not available yet ("coming soon"). */
  artists: ReadonlyArray<DiscoverArtist> | null;
  loading: boolean;
  reload: () => void;
}>;

export function useDiscoverData(city: string | null, origin: { latitude: number; longitude: number } | null): DiscoverData {
  const [venues, setVenues] = useState<ReadonlyArray<Venue> | null>(null);
  const [rankedVenues, setRanked] = useState<ReadonlyArray<RankedVenue> | null>(null);
  const [artists, setArtists] = useState<ReadonlyArray<DiscoverArtist> | null>(null);
  const [loading, setLoading] = useState(true);
  const [nonce, setNonce] = useState(0);
  const { i18n } = useTranslation();
  const lang = googleLang(i18n.language);

  const lat = origin?.latitude;
  const lng = origin?.longitude;

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const geo = city ? {} : { lat, lng };
    void Promise.allSettled([
      listVenues({ city }),
      getDiscoverPlaces({ city, ...geo }),
      getDiscoverArtists({ city, ...geo }),
      lat != null && lng != null ? fetchGoogleNearby(lat, lng, GOOGLE_RADIUS_M, lang, true) : Promise.resolve(null),
    ]).then(([v, r, a, g]) => {
      if (cancelled) return;
      const own = v.status === 'fulfilled' ? v.value : null;
      const google = g.status === 'fulfilled' && g.value ? g.value.map(googleVenue) : [];
      setVenues(own == null && google.length === 0 ? null : mergePlaces(own ?? [], google));
      setRanked(r.status === 'fulfilled' ? r.value : null);
      setArtists(a.status === 'fulfilled' ? a.value : null);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
    // Google places follow the position (the chosen city's centre or GPS).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [city, lat != null ? lat.toFixed(2) : null, lng != null ? lng.toFixed(2) : null, lang, nonce]);

  const reload = useCallback(() => setNonce((n) => n + 1), []);

  return { venues, rankedVenues, artists, loading, reload };
}
