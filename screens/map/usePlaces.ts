// screens/map/usePlaces.ts — place pins for the visible map area.
//
// Places show whether or not there are events. Sources, in order:
//  - GoSwing venues from the API (see ./api.ts);
//  - nearby bars, clubs, pubs, restaurants, cafés and concert halls from Google
//    through the GoSwing web app (lib/api/webPlaces.ts) when it is configured;
//  - otherwise, or when that call fails, OpenStreetMap (components/map/nearbyPlaces.ts).
// A nearby place that matches a GoSwing venue is shown once, as the GoSwing venue.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Region } from 'react-native-maps';

import { useTranslation } from 'react-i18next';

import { fetchNearbyPlaces, type NearbyPlace } from '@/components/map/nearbyPlaces';
import { fetchGoogleNearby, googleLang, type GoogleNearbyPlace } from '@/lib/api/webPlaces';
import { fetchMapVenues } from './api';
import { categoriesOfText, samePlace, type MapPlace } from './model';
import { distanceKm } from '@/lib/format';

/** Nearby places kept in memory: within this distance of the last load… */
const KEEP_KM = 8;
/** …and at most this many. */
const MAX_KEPT = 300;

function osmToPlace(p: NearbyPlace): MapPlace {
  return {
    id: `osm-${p.id}`,
    name: p.name,
    source: 'osm',
    kind: p.category,
    lat: p.lat,
    lng: p.lng,
    address: p.address ?? null,
    openingHours: p.openingHours ?? null,
    categories: categoriesOfText([p.category]),
  };
}

function googleToPlace(p: GoogleNearbyPlace): MapPlace {
  return {
    id: `g-${p.placeId}`,
    name: p.name,
    source: 'google',
    kind: p.kind,
    lat: p.location.lat,
    lng: p.location.lng,
    address: p.address,
    openingHours: null,
    categories: categoriesOfText([p.kind]),
  };
}

/** Nearby places from Google, falling back to OpenStreetMap. */
async function fetchNearby(lat: number, lng: number, radiusM: number, lang: 'en' | 'fr'): Promise<MapPlace[]> {
  const google = await fetchGoogleNearby(lat, lng, radiusM, lang).catch(() => null);
  if (google && google.length > 0) return google.map(googleToPlace);
  const osm = await fetchNearbyPlaces(lat, lng, radiusM).catch(() => [] as NearbyPlace[]);
  return osm.map(osmToPlace);
}

export function useMapPlaces(cityLabel: string): Readonly<{
  places: ReadonlyArray<MapPlace>;
  onRegion: (r: Region) => void;
}> {
  const { i18n } = useTranslation();
  const lang = googleLang(i18n.language);
  // Nearby places (Google or OpenStreetMap), keyed by id.
  const [osm, setOsm] = useState<ReadonlyMap<string, MapPlace>>(new Map());
  const [venues, setVenues] = useState<ReadonlyArray<MapPlace>>([]);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastKey = useRef<string>('');
  const venueKey = useRef<string>('');

  const load = useCallback(
    (r: Region) => {
      const radiusM = Math.round(Math.min(Math.max((r.latitudeDelta / 2) * 111_000, 600), 4000));
      const key = `${r.latitude.toFixed(3)},${r.longitude.toFixed(3)},${radiusM}`;
      if (key !== lastKey.current) {
        lastKey.current = key;
        fetchNearby(r.latitude, r.longitude, radiusM, lang)
          .then((list) => {
            if (!list.length) return;
            setOsm((prev) => {
              const next = new Map(prev);
              for (const p of list) if (!next.has(p.id)) next.set(p.id, p);
              // Forget places far from where the user is looking, so memory
              // stays bounded however much they pan.
              const keep = [...next.values()]
                .map((p) => ({ p, km: distanceKm({ latitude: r.latitude, longitude: r.longitude }, { latitude: p.lat, longitude: p.lng }) }))
                .filter((x) => x.km <= KEEP_KM)
                .sort((a, b) => a.km - b.km)
                .slice(0, MAX_KEPT);
              return new Map(keep.map((x) => [x.p.id, x.p]));
            });
          })
          .catch(() => undefined);
      }
      // GoSwing venues: once per ~10 km area / city.
      const vKey = `${r.latitude.toFixed(1)},${r.longitude.toFixed(1)},${cityLabel}`;
      if (vKey !== venueKey.current) {
        venueKey.current = vKey;
        fetchMapVenues({ lat: r.latitude, lng: r.longitude, city: cityLabel })
          .then((list) =>
            setVenues((prev) => {
              const seen = new Set(prev.map((v) => v.id));
              return [...prev, ...list.filter((v) => !seen.has(v.id))];
            }),
          )
          .catch(() => undefined);
      }
    },
    [cityLabel, lang],
  );

  const onRegion = useCallback(
    (r: Region) => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => load(r), 500);
    },
    [load],
  );

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const places = useMemo(() => {
    const osmList = [...osm.values()];
    // A GoSwing venue borrows the OSM address / opening hours it lacks.
    const out: MapPlace[] = venues.map((v) => {
      const m = osmList.find((p) => samePlace(v, p));
      return m ? { ...v, address: v.address ?? m.address, openingHours: v.openingHours ?? m.openingHours } : v;
    });
    for (const p of osmList) {
      if (venues.some((v) => samePlace(v, p))) continue;
      out.push(p);
    }
    return out;
  }, [osm, venues]);

  return { places, onRegion };
}
