// components/map/nearbyPlaces.ts
// Shared nearby places logic (Overpass API / OpenStreetMap)
// Used by EventsMap, FullScreenMap, and SearchEventMap.

import { useCallback, useRef, useState } from 'react';
import type { Region } from 'react-native-maps';
import type { Feather } from '@expo/vector-icons';

/* ── Types ── */

export type PlaceCategory =
  | 'restaurant' | 'brasserie' | 'bistro' | 'cafe'
  | 'bar' | 'pub' | 'lounge' | 'guinguette' | 'taverne'
  | 'rooftop'
  | 'discotheque' | 'club' | 'cabaret'
  | 'concert_hall';

export type NearbyPlace = Readonly<{
  id: string;
  name: string;
  category: PlaceCategory;
  lat: number;
  lng: number;
  address?: string;
  openingHours?: string;
}>;

export const CATEGORY_META: Record<
  PlaceCategory,
  { icon: keyof typeof Feather.glyphMap; color: string; label: string }
> = {
  restaurant:   { icon: 'coffee',  color: '#F59E0B', label: 'Restaurant' },
  brasserie:    { icon: 'coffee',  color: '#D97706', label: 'Brasserie' },
  bistro:       { icon: 'coffee',  color: '#B45309', label: 'Bistro' },
  bar:          { icon: 'moon' as any, color: '#8B5CF6', label: 'Bar' },
  pub:          { icon: 'moon' as any, color: '#7C3AED', label: 'Pub' },
  lounge:       { icon: 'moon' as any, color: '#6D28D9', label: 'Lounge' },
  guinguette:   { icon: 'sun',     color: '#10B981', label: 'Guinguette' },
  taverne:      { icon: 'moon' as any, color: '#5B21B6', label: 'Taverne' },
  rooftop:      { icon: 'sunrise', color: '#0EA5E9', label: 'Rooftop' },
  discotheque:  { icon: 'music',   color: '#EC4899', label: 'Discothèque' },
  club:         { icon: 'music',   color: '#DB2777', label: 'Club' },
  cabaret:      { icon: 'star',    color: '#E11D48', label: 'Cabaret' },
  cafe:         { icon: 'coffee',  color: '#92400E', label: 'Café' },
  concert_hall: { icon: 'mic',     color: '#BE185D', label: 'Concert hall' },
};

/* ── Classification ── */

function classifyPlace(tags: Record<string, string>): PlaceCategory {
  const amenity = (tags.amenity ?? '').toLowerCase();
  const name = (tags.name ?? '').toLowerCase();
  const cuisine = (tags.cuisine ?? '').toLowerCase();
  const desc = (tags.description ?? '').toLowerCase();
  const all = `${name} ${cuisine} ${desc}`;

  if (amenity === 'nightclub') {
    if (all.includes('cabaret')) return 'cabaret';
    if (all.includes('club')) return 'club';
    return 'discotheque';
  }

  if (amenity === 'bar' || amenity === 'pub') {
    if (all.includes('rooftop')) return 'rooftop';
    if (all.includes('lounge')) return 'lounge';
    if (all.includes('guinguette')) return 'guinguette';
    if (all.includes('tavern') || all.includes('taverne')) return 'taverne';
    if (amenity === 'pub') return 'pub';
    return 'bar';
  }

  if (amenity === 'music_venue' || amenity === 'concert_hall') return 'concert_hall';
  if (amenity === 'biergarten') return 'pub';
  if (amenity === 'cafe') return 'cafe';
  if (tags.rooftop === 'yes' || tags['roof:terrace'] === 'yes') return 'rooftop';

  if (amenity === 'restaurant') {
    if (all.includes('brasserie')) return 'brasserie';
    if (all.includes('bistro') || all.includes('bistrot')) return 'bistro';
    return 'restaurant';
  }

  return 'restaurant';
}

/* ── Fetch ── */

/** Public Overpass servers, tried in order (the main one throttles busy IPs). */
const OVERPASS_SERVERS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
];

const AMENITIES = 'bar|pub|biergarten|restaurant|cafe|nightclub|music_venue';

async function postOverpass(url: string, query: string, timeoutMs: number): Promise<any[] | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'POST',
      body: `data=${encodeURIComponent(query)}`,
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
      signal: ctrl.signal,
    });
    if (!res.ok) return null;
    const json = await res.json();
    // A query that hit the server's own timeout comes back as 200 with a remark.
    if (!Array.isArray(json?.elements) || (json.remark && json.elements.length === 0)) return null;
    return json.elements;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Bars, pubs, restaurants, cafés, clubs and music venues around a point from
 * OpenStreetMap. Includes buildings/areas (ways) as well as points, since many
 * clubs and bars are mapped as buildings. Tries each Overpass server in turn.
 */
export async function fetchNearbyPlaces(
  lat: number,
  lng: number,
  radiusM: number,
): Promise<NearbyPlace[]> {
  const query = `
    [out:json][timeout:15];
    nwr["amenity"~"^(${AMENITIES})$"]["name"](around:${Math.round(radiusM)},${lat},${lng});
    out center tags 300;
  `;

  let elements: any[] | null = null;
  for (const url of OVERPASS_SERVERS) {
    elements = await postOverpass(url, query, 12000);
    if (elements) break;
  }
  if (!elements) return [];

  return elements
    .map((el: any) => ({ ...el, lat: el.lat ?? el.center?.lat, lon: el.lon ?? el.center?.lon }))
    .filter((el: any) => el.lat && el.lon && el.tags?.name)
    .map((el: any) => ({
      id: `${el.type ?? 'node'}-${el.id}`,
      name: String(el.tags.name),
      category: classifyPlace(el.tags ?? {}),
      lat: el.lat,
      lng: el.lon,
      address: el.tags['addr:street']
        ? `${el.tags['addr:housenumber'] ?? ''} ${el.tags['addr:street']}`.trim()
        : undefined,
      openingHours: el.tags.opening_hours ?? undefined,
    }));
}

/* ── Hook: useNearbyPlaces ── */

export function useNearbyPlaces() {
  const placesMapRef = useRef<Map<string, NearbyPlace>>(new Map());
  const [nearbyPlaces, setNearbyPlaces] = useState<NearbyPlace[]>([]);
  const placesTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastPlacesFetchRef = useRef<string>('');

  const mergeNewPlaces = useCallback((incoming: NearbyPlace[]) => {
    const map = placesMapRef.current;
    let added = false;
    for (const p of incoming) {
      if (!map.has(p.id)) {
        map.set(p.id, p);
        added = true;
      }
    }
    if (added) {
      setNearbyPlaces(Array.from(map.values()));
    }
  }, []);

  const fetchPlacesForRegion = useCallback(
    (region: Region) => {
      const radiusM = Math.min((region.latitudeDelta / 2) * 111000, 5000);
      const key = `${region.latitude.toFixed(3)},${region.longitude.toFixed(3)},${Math.round(radiusM)}`;

      if (key === lastPlacesFetchRef.current) return;
      lastPlacesFetchRef.current = key;

      fetchNearbyPlaces(region.latitude, region.longitude, radiusM)
        .then(mergeNewPlaces)
        .catch(() => {});
    },
    [mergeNewPlaces],
  );

  const handleRegionChangeComplete = useCallback(
    (region: Region) => {
      if (placesTimerRef.current) clearTimeout(placesTimerRef.current);
      placesTimerRef.current = setTimeout(() => fetchPlacesForRegion(region), 600);
    },
    [fetchPlacesForRegion],
  );

  return {
    nearbyPlaces,
    fetchPlacesForRegion,
    handleRegionChangeComplete,
  };
}
