// lib/api/web.ts
// Client for the mobile routes of the GoSwing web app (goswing-admin, Next.js):
//   GET {WEB}/api/mobile/places/lookup     — Google venue details (lib/api/webPlaces.ts)
//   GET {WEB}/api/mobile/places/photo      — Google photo bytes
//   GET {WEB}/api/mobile/usernames/:name   — username availability
//
// The username route only serves usernames kept in Clerk
// (EXPO_PUBLIC_CLERK_USERNAME=1 while the Odoo profile has no `username`).
// Odoo usernames — the normal case since 2026-12-05 — are checked with Odoo
// route 168 (lib/api/profile.ts checkUsername), see pages/Editprofilepage.tsx.
//
// {WEB} comes from EXPO_PUBLIC_GOSWING_WEB_URL (no trailing slash), set in
// .env to https://www.gooswing.com. When it is unset every caller here
// resolves to null and the app falls back (no Google details or nearby places,
// format-only username check).
//
// All routes take the same Clerk session token as the Odoo API
// (`Authorization: Bearer …`, see lib/api/client.ts). A 503 means "the web app
// is not configured for this" and, like any other failure, resolves to null.
import { getGooswingApiToken } from './client';

const RAW_WEB_URL = (process.env.EXPO_PUBLIC_GOSWING_WEB_URL as string | undefined) ?? '';

/** Base URL of the GoSwing web app, or null when not configured. */
export const GOSWING_WEB_URL: string | null = RAW_WEB_URL.trim().replace(/\/+$/, '') || null;

export const hasGoswingWeb = (): boolean => GOSWING_WEB_URL != null;

type Query = Record<string, string | number | null | undefined>;

/** Absolute URL of a web route, or null when the web app is not configured. */
export function webUrl(path: string, query?: Query): string | null {
  if (!GOSWING_WEB_URL) return null;
  const qs = Object.entries(query ?? {})
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
    .join('&');
  return `${GOSWING_WEB_URL}${path.startsWith('/') ? path : `/${path}`}${qs ? `?${qs}` : ''}`;
}

/** `{ Authorization: 'Bearer …' }` for the web routes (also for <Image headers>), or null. */
export async function webAuthHeaders(): Promise<Record<string, string> | null> {
  if (!GOSWING_WEB_URL) return null;
  const token = await getGooswingApiToken();
  return token ? { Authorization: `Bearer ${token}` } : null;
}

/** GET a JSON web route. Null when unconfigured, signed out, 503 or any error. */
export async function webGetJson<T>(path: string, query?: Query, signal?: AbortSignal): Promise<T | null> {
  const url = webUrl(path, query);
  if (!url) return null;
  const auth = await webAuthHeaders();
  if (!auth) return null;
  try {
    const res = await fetch(url, { headers: { Accept: 'application/json', ...auth }, signal });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

// ─── Usernames ────────────────────────────────────────────────────────────────

export type WebUsernameAvailability = Readonly<{
  username: string;
  available: boolean;
  reason: 'taken' | 'reserved' | 'invalid' | null;
}>;

/** Live availability check; null when the route is unavailable (caller falls back to a format check). */
export async function checkUsernameWeb(username: string, signal?: AbortSignal): Promise<WebUsernameAvailability | null> {
  const res = await webGetJson<WebUsernameAvailability>(`/api/mobile/usernames/${encodeURIComponent(username)}`, undefined, signal);
  return res && typeof res.available === 'boolean' ? res : null;
}
