// lib/api/webPlaces.ts
// Google venue details through the GoSwing web app (see lib/api/web.ts):
//   GET {WEB}/api/mobile/places/lookup?name=&lat=&lng=&lang=en|fr → { place }
//   GET {WEB}/api/mobile/places/photo?name=<photo.name>&w=800    → image bytes
//
// Used by the map place pop-up and the place page to fill what GoSwing/Odoo
// does not send (hours, phone, website, price level, photos, Google rating).
// GoSwing data always wins; Google data is always labelled as Google's.
// When EXPO_PUBLIC_GOSWING_WEB_URL is unset, or the route fails / answers 503,
// everything here resolves to null and the screens look as before.
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { webAuthHeaders, webGetJson, webUrl } from './web';

export type GooglePlacePoint = Readonly<{ day: number; hour: number; minute: number }>;

export type GooglePlaceDetails = Readonly<{
  placeId: string;
  name: string;
  address: string | null;
  location: Readonly<{ lat: number; lng: number }> | null;
  rating: number | null;
  ratingCount: number | null;
  /** 0 (free) … 4 (very expensive). */
  priceLevel: number | null;
  openNow: boolean | null;
  /** Localized, Monday first, e.g. "Monday: 6:00 PM – 1:00 AM". */
  weekdayHours: ReadonlyArray<string>;
  /** day 0 = Sunday; `close` null means open 24/7. */
  periods: ReadonlyArray<Readonly<{ open: GooglePlacePoint; close: GooglePlacePoint | null }>>;
  phone: string | null;
  website: string | null;
  googleMapsUri: string | null;
  photos: ReadonlyArray<Readonly<{ name: string; width: number; height: number; attribution: string | null }>>;
}>;

export type GooglePlaceSeed = Readonly<{ name: string; lat?: number | null; lng?: number | null }>;
export type GoogleLang = 'en' | 'fr';

// ─── Lookup + cache ───────────────────────────────────────────────────────────

/** Settled lookups (null = nothing found / unavailable) and in-flight ones, per key. */
const resolved = new Map<string, GooglePlaceDetails | null>();
const inflight = new Map<string, Promise<GooglePlaceDetails | null>>();

const normName = (s: string): string =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

/** Name + coordinates rounded to ~100 m + language. */
function cacheKey(seed: GooglePlaceSeed, lang: GoogleLang): string {
  const ll = seed.lat != null && seed.lng != null ? `${seed.lat.toFixed(3)},${seed.lng.toFixed(3)}` : '-';
  return `${lang}|${normName(seed.name)}|${ll}`;
}

export const googleLang = (language: string | undefined): GoogleLang => (language?.toLowerCase().startsWith('fr') ? 'fr' : 'en');

/** Cached result, `undefined` when this seed has not been looked up yet. */
export function cachedGooglePlace(seed: GooglePlaceSeed, lang: GoogleLang): GooglePlaceDetails | null | undefined {
  return resolved.get(cacheKey(seed, lang));
}

export function lookupGooglePlace(seed: GooglePlaceSeed, lang: GoogleLang): Promise<GooglePlaceDetails | null> {
  if (!seed.name.trim() || !webUrl('/')) return Promise.resolve(null);
  const key = cacheKey(seed, lang);
  if (resolved.has(key)) return Promise.resolve(resolved.get(key) ?? null);
  const running = inflight.get(key);
  if (running) return running;
  const p = webGetJson<{ place?: GooglePlaceDetails | null }>('/api/mobile/places/lookup', {
    name: seed.name.trim(),
    lat: seed.lat ?? undefined,
    lng: seed.lng ?? undefined,
    lang,
  })
    .then((res) => {
      const place = res?.place && typeof res.place === 'object' ? normalize(res.place) : null;
      // Only remember real answers; a failed call (res null) is retried next time.
      if (res) resolved.set(key, place);
      return place;
    })
    .catch(() => null)
    .finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}

/** Defensive copy: the screens can rely on arrays and nulls. */
function normalize(p: GooglePlaceDetails): GooglePlaceDetails {
  const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);
  return {
    placeId: String(p.placeId ?? ''),
    name: str(p.name) ?? '',
    address: str(p.address),
    location: p.location && num(p.location.lat) != null && num(p.location.lng) != null ? p.location : null,
    rating: num(p.rating),
    ratingCount: num(p.ratingCount),
    priceLevel: num(p.priceLevel),
    openNow: typeof p.openNow === 'boolean' ? p.openNow : null,
    weekdayHours: Array.isArray(p.weekdayHours) ? p.weekdayHours.filter((s) => typeof s === 'string') : [],
    periods: Array.isArray(p.periods) ? p.periods.filter((x) => x && x.open) : [],
    phone: str(p.phone),
    website: str(p.website),
    googleMapsUri: str(p.googleMapsUri),
    photos: Array.isArray(p.photos) ? p.photos.filter((x) => x && typeof x.name === 'string') : [],
  };
}

/** Photo route URL (needs the bearer header, see useGooglePlace().photoHeaders). */
export function googlePhotoUrl(photoName: string, width = 800): string | null {
  return webUrl('/api/mobile/places/photo', { name: photoName, w: width });
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

export type UseGooglePlace = Readonly<{
  place: GooglePlaceDetails | null;
  loading: boolean;
  /** `{ Authorization }` for <Image source={{ uri, headers }}> on photo URLs. */
  photoHeaders: Record<string, string> | null;
}>;

/** Google details for a venue / OSM place; `null` seed (or no web URL) → nothing. */
export function useGooglePlace(seed: GooglePlaceSeed | null | undefined): UseGooglePlace {
  const { i18n } = useTranslation();
  const lang = googleLang(i18n.language);
  const name = seed?.name ?? '';
  const lat = seed?.lat ?? null;
  const lng = seed?.lng ?? null;
  const enabled = !!name.trim() && webUrl('/') != null;

  const initial = enabled ? cachedGooglePlace({ name, lat, lng }, lang) : null;
  const [place, setPlace] = useState<GooglePlaceDetails | null>(initial ?? null);
  const [loading, setLoading] = useState(enabled && initial === undefined);
  const [photoHeaders, setPhotoHeaders] = useState<Record<string, string> | null>(null);

  useEffect(() => {
    let alive = true;
    if (!enabled) {
      setPlace(null);
      setLoading(false);
      return;
    }
    const s = { name, lat, lng };
    const hit = cachedGooglePlace(s, lang);
    setPlace(hit ?? null);
    setLoading(hit === undefined);
    void lookupGooglePlace(s, lang).then((p) => {
      if (!alive) return;
      setPlace(p);
      setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, [enabled, name, lat, lng, lang]);

  const hasPhotos = (place?.photos.length ?? 0) > 0;
  useEffect(() => {
    let alive = true;
    if (!hasPhotos) return;
    void webAuthHeaders().then((h) => alive && setPhotoHeaders(h));
    return () => {
      alive = false;
    };
  }, [hasPhotos]);

  return { place, loading, photoHeaders };
}

// ─── Display helpers ──────────────────────────────────────────────────────────

export type GoogleOpenState = Readonly<{ open: boolean; closes: string | null; closingSoon: boolean }>;

const WEEK = 7 * 1440;
const pad = (n: number): string => String(n).padStart(2, '0');
const pointMin = (p: GooglePlacePoint): number => p.day * 1440 + p.hour * 60 + p.minute;

/**
 * Open now / closes at. `openNow` (computed by Google at lookup time) decides
 * open vs closed when present; `periods` give the closing time, or the state
 * itself when `openNow` is missing. Times are read in the device's clock,
 * which matches the venue for people browsing their own city.
 */
export function googleOpenState(p: GooglePlaceDetails | null, now: Date = new Date()): GoogleOpenState | null {
  if (!p) return null;
  const t = now.getDay() * 1440 + now.getHours() * 60 + now.getMinutes();
  let match: { close: number | null } | null = null;
  for (const period of p.periods) {
    if (!period.close) {
      match = { close: null }; // open 24/7
      break;
    }
    const o = pointMin(period.open);
    let c = pointMin(period.close);
    if (c <= o) c += WEEK;
    for (const tt of [t, t + WEEK]) {
      if (o <= tt && tt < c) {
        match = { close: c - (tt - t) };
        break;
      }
    }
    if (match) break;
  }
  const open = p.openNow ?? (p.periods.length ? match != null : null);
  if (open == null) return null;
  if (!open || !match || match.close == null) return { open, closes: null, closingSoon: false };
  const closeMin = ((match.close % 1440) + 1440) % 1440;
  return { open, closes: `${pad(Math.floor(closeMin / 60))}:${pad(closeMin % 60)}`, closingSoon: match.close - t <= 60 };
}

/** "Monday: 6:00 PM – 1:00 AM" → { day: "Monday", hours: "6:00 PM – 1:00 AM" }. */
export function splitWeekdayLine(line: string): Readonly<{ day: string; hours: string }> {
  const i = line.indexOf(':');
  // A colon inside the times ("6:00") never comes before the day name's colon.
  if (i <= 0 || /\d/.test(line.slice(0, i))) return { day: '', hours: line.trim() };
  return { day: line.slice(0, i).trim(), hours: line.slice(i + 1).trim() };
}

/** € … €€€€ for Google levels 1–4 (0 = free and unknown → null). */
export const googlePriceLabel = (level: number | null | undefined): string | null =>
  level && level >= 1 && level <= 4 ? '€'.repeat(Math.round(level)) : null;

/** "https://www.studio.fr/path/" → "studio.fr/path". */
export const prettyWebsite = (url: string): string => url.replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/\/$/, '');

// ─── Nearby places for the map ────────────────────────────────────────────────

export type GoogleNearbyKind = 'club' | 'bar' | 'pub' | 'restaurant' | 'cafe' | 'concert_hall';

export type GoogleNearbyPlace = Readonly<{
  placeId: string;
  name: string;
  kind: GoogleNearbyKind;
  location: Readonly<{ lat: number; lng: number }>;
  address: string | null;
  /** With `details` (Discover) only. */
  rating?: number | null;
  ratingCount?: number | null;
  openNow?: boolean | null;
  priceLevel?: number | null;
  photo?: Readonly<{ name: string; attribution: string | null }> | null;
}>;

/**
 * Bars, clubs, pubs, restaurants, cafés and concert halls around a point
 * (GET {WEB}/api/mobile/places/nearby). Null when the web app is not
 * configured or the call fails, so the map falls back to OpenStreetMap.
 */
export async function fetchGoogleNearby(
  lat: number,
  lng: number,
  radiusM: number,
  lang: GoogleLang,
  details = false,
): Promise<ReadonlyArray<GoogleNearbyPlace> | null> {
  const res = await webGetJson<{ places?: GoogleNearbyPlace[] }>('/api/mobile/places/nearby', {
    lat: lat.toFixed(5),
    lng: lng.toFixed(5),
    radius: Math.round(radiusM),
    lang,
    ...(details ? { details: '1' } : {}),
  });
  return res && Array.isArray(res.places) ? res.places : null;
}

/** Bearer headers for photos served by our web app (null until known). */
export function useWebPhotoHeaders(enabled: boolean): Record<string, string> | null {
  const [headers, setHeaders] = useState<Record<string, string> | null>(null);
  useEffect(() => {
    let alive = true;
    if (!enabled) return;
    void webAuthHeaders().then((h) => alive && setHeaders(h));
    return () => {
      alive = false;
    };
  }, [enabled]);
  return headers;
}
