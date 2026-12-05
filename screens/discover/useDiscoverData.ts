// screens/discover/useDiscoverData.ts
// Places and artists for the Discover tab, loaded per city. Events come from
// the shared EventsProvider. Failures hide the matching sections.
// Places are registered GoSwing venues only (Google places stay on the map):
// the city's venues, or — when the city has none — every registered venue,
// nearest first. Search looks through every registered venue.
// Artists: the month's ranking for the city (route 137); the search box also
// asks route 138 so artists without a gig this month can be found.
import { useCallback, useEffect, useState } from 'react';
import { listVenues, type Venue } from '@/lib/api/venues';
import { getDiscoverPlaces, type RankedVenue } from '@/lib/api/discover';
import { getDiscoverArtists, searchArtists, type ArtistCard, type DiscoverArtist } from '@/lib/api/artists';

/** "Paris 11e" → "Paris"; "Lyon 2e Arrondissement" → "Lyon". */
export function cityFromLabel(label: string | null | undefined): string | null {
  const s = (label ?? '').trim();
  if (!s || s === '…') return null;
  return s.replace(/\s+\d.*$/, '').replace(/,.*$/, '').trim() || null;
}

export type DiscoverData = Readonly<{
  /** null = places unavailable (section hidden). */
  venues: ReadonlyArray<Venue> | null;
  /** Every registered venue, for search. */
  allVenues: ReadonlyArray<Venue> | null;
  /** Server ranking (Phase 4 route 136); null = rank on the device. */
  rankedVenues: ReadonlyArray<RankedVenue> | null;
  /** null = artists could not be loaded (error state with retry); [] = none this month. */
  artists: ReadonlyArray<DiscoverArtist> | null;
  loading: boolean;
  reload: () => void;
}>;

export function useDiscoverData(city: string | null, origin: { latitude: number; longitude: number } | null): DiscoverData {
  const [venues, setVenues] = useState<ReadonlyArray<Venue> | null>(null);
  const [allVenues, setAllVenues] = useState<ReadonlyArray<Venue> | null>(null);
  const [rankedVenues, setRanked] = useState<ReadonlyArray<RankedVenue> | null>(null);
  const [artists, setArtists] = useState<ReadonlyArray<DiscoverArtist> | null>(null);
  const [loading, setLoading] = useState(true);
  const [nonce, setNonce] = useState(0);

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
      city ? listVenues({}) : Promise.resolve(null),
    ]).then(([v, r, a, all]) => {
      if (cancelled) return;
      const inCity = v.status === 'fulfilled' ? v.value : null;
      const every = city ? (all.status === 'fulfilled' ? all.value : null) : inCity;
      // No registered venue in this city yet: show every registered venue (sorted by distance on screen).
      setVenues(inCity && inCity.length > 0 ? inCity : every ?? inCity);
      setAllVenues(every ?? inCity);
      setRanked(r.status === 'fulfilled' ? r.value : null);
      setArtists(a.status === 'fulfilled' ? a.value : null);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
    // Coordinates only matter when there is no city.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [city, city ? 0 : lat, city ? 0 : lng, nonce]);

  const reload = useCallback(() => setNonce((n) => n + 1), []);

  return { venues, allVenues, rankedVenues, artists, loading, reload };
}

/** Route 138 search for the Discover search box, debounced. [] while idle or on failure. */
export function useArtistSearch(query: string): ReadonlyArray<ArtistCard> {
  const [hits, setHits] = useState<ReadonlyArray<ArtistCard>>([]);
  const q = query.trim();
  useEffect(() => {
    if (q.length < 2) {
      setHits([]);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      searchArtists(q).then(
        (r) => !cancelled && setHits(r ?? []),
        () => !cancelled && setHits([]),
      );
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [q]);
  return hits;
}
