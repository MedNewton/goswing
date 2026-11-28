// preview/fixtures/web.ts — fake responses for the GoSwing web app's mobile
// routes (EXPO_PUBLIC_GOSWING_WEB_URL, see lib/api/web.ts). Web preview only.
//
//   GET /api/mobile/places/lookup   → Google details for the preview venues and OSM places
//   GET /api/mobile/places/photo    → generated SVG placeholder
//   GET /api/mobile/usernames/:name → "mehdi.night" available, "goswing" reserved, "lina" taken
//
// Open the preview with `?noWeb` to make every web route answer 503 ("not
// configured") and check the fallbacks.
import type { MockHandler, MockResult } from '../api/router';
import { googleOpenState, type GooglePlaceDetails } from '@/lib/api/webPlaces';

const NO_WEB = typeof location !== 'undefined' && /noWeb/.test(location.search);

// ── Opening hours ──
// Spec per weekday (0 = Monday … 6 = Sunday): [open "HH:MM", close "HH:MM"] or null when closed.
type DaySpec = readonly [string, string] | null;

const EN_DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const FR_DAYS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];

const en12 = (hhmm: string): string => {
  const [h, m] = hhmm.split(':').map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
};

function weekdayHours(spec: ReadonlyArray<DaySpec>, lang: 'en' | 'fr'): string[] {
  return spec.map((d, i) => {
    const day = (lang === 'fr' ? FR_DAYS : EN_DAYS)[i];
    if (!d) return `${day}: ${lang === 'fr' ? 'Fermé' : 'Closed'}`;
    return lang === 'fr' ? `${day}: ${d[0]} – ${d[1]}` : `${day}: ${en12(d[0])} – ${en12(d[1])}`;
  });
}

function periods(spec: ReadonlyArray<DaySpec>): GooglePlaceDetails['periods'] {
  const out: Array<GooglePlaceDetails['periods'][number]> = [];
  spec.forEach((d, i) => {
    if (!d) return;
    const day = (i + 1) % 7; // Google: 0 = Sunday
    const [oh, om] = d[0].split(':').map(Number);
    const [ch, cm] = d[1].split(':').map(Number);
    const overnight = ch * 60 + cm <= oh * 60 + om;
    out.push({ open: { day, hour: oh, minute: om }, close: { day: overnight ? (day + 1) % 7 : day, hour: ch, minute: cm } });
  });
  return out;
}

const every = (d: DaySpec): DaySpec[] => Array.from({ length: 7 }, () => d);
/** Opens two hours ago and closes in three hours, every day, so "open now" shows. */
const aroundNow = (): DaySpec => {
  const now = new Date();
  const hm = (h: number): string => `${String((h + 24) % 24).padStart(2, '0')}:00`;
  return [hm(now.getHours() - 2), hm(now.getHours() + 3)];
};

type Fake = Readonly<{
  name: string;
  address: string;
  lat: number;
  lng: number;
  rating: number;
  ratingCount: number;
  priceLevel: number | null;
  hours: ReadonlyArray<DaySpec>;
  phone?: string;
  website?: string;
  photos: number;
}>;

const PLACES: ReadonlyArray<Fake> = [
  { name: 'Studio Neuf', address: '9 Rue Oberkampf, 75011 Paris, France', lat: 48.8655, lng: 2.3757, rating: 4.3, ratingCount: 6480, priceLevel: 2, hours: every(['23:00', '06:00']), phone: '+33 1 43 55 21 00', website: 'https://www.studioneuf-club.fr/', photos: 5 },
  { name: 'Le Caveau Bleu', address: '14 Rue de la Roquette, 75011 Paris, France', lat: 48.8606, lng: 2.3702, rating: 4.6, ratingCount: 2210, priceLevel: 2, hours: every(['18:00', '02:00']), phone: '+33 1 47 00 12 80', photos: 4 },
  { name: 'Les Berges Est', address: 'Quai de la Rapée, 75012 Paris, France', lat: 48.8536, lng: 2.3707, rating: 4.1, ratingCount: 940, priceLevel: 2, hours: [null, null, ['12:00', '00:00'], ['12:00', '00:00'], ['12:00', '02:00'], ['11:00', '02:00'], ['11:00', '22:00']], phone: '+33 1 53 17 40 00', website: 'https://bergesest.paris', photos: 6 },
  { name: 'La Cave 11', address: '11 Rue Saint-Maur, 75011 Paris, France', lat: 48.8662, lng: 2.3812, rating: 4.0, ratingCount: 385, priceLevel: 1, hours: [null, null, ['22:00', '05:00'], ['22:00', '05:00'], ['23:00', '06:00'], ['23:00', '06:00'], null], website: 'http://lacave11.fr', photos: 3 },
  { name: 'Maison Sauvage', address: '22 Rue Saint-Maur, 75011 Paris, France', lat: 48.8669, lng: 2.3689, rating: 4.4, ratingCount: 1120, priceLevel: 3, hours: [null, ['19:00', '23:30'], ['19:00', '23:30'], ['19:00', '23:30'], ['19:00', '00:00'], ['19:00', '00:00'], null], phone: '+33 9 81 22 14 30', website: 'https://maisonsauvage.fr', photos: 4 },
  { name: 'Le Comptoir 11', address: '41 Rue Jean-Pierre Timbaud, 75011 Paris, France', lat: 48.8682, lng: 2.3748, rating: 4.2, ratingCount: 1610, priceLevel: 1, hours: every(['16:00', '02:00']), phone: '+33 1 48 06 37 11', photos: 3 },
  { name: 'Le Mary Céleste', address: '1 Rue Commines, 75003 Paris, France', lat: 48.8641, lng: 2.3812, rating: 4.5, ratingCount: 6530, priceLevel: 3, hours: every(aroundNow()), phone: '+33 9 80 72 98 83', website: 'https://www.lemaryceleste.com/', photos: 6 },
  { name: 'Café Charbon', address: '109 Rue Oberkampf, 75011 Paris, France', lat: 48.8617, lng: 2.3779, rating: 4.0, ratingCount: 3870, priceLevel: 2, hours: [['09:00', '02:00'], ['09:00', '02:00'], ['09:00', '02:00'], ['09:00', '02:00'], ['09:00', '04:00'], ['09:00', '04:00'], ['09:00', '02:00']], phone: '+33 1 43 57 55 13', website: 'https://www.lecafecharbon.fr/', photos: 5 },
  { name: 'Chez Aline', address: '85 Rue de la Roquette, 75011 Paris, France', lat: 48.8598, lng: 2.3662, rating: 4.7, ratingCount: 512, priceLevel: 1, hours: [['12:00', '15:00'], ['12:00', '15:00'], ['12:00', '15:00'], ['12:00', '15:00'], ['12:00', '15:00'], null, null], phone: '+33 1 43 71 90 75', photos: 2 },
  { name: 'Gibus Club', address: '18 Rue du Faubourg du Temple, 75011 Paris, France', lat: 48.8697, lng: 2.3788, rating: 3.9, ratingCount: 2050, priceLevel: 2, hours: [null, null, ['23:30', '06:00'], ['23:30', '06:00'], ['23:30', '06:00'], ['23:30', '06:00'], null], website: 'https://gibusclub.fr', photos: 4 },
  // "The Frog Bastille" is intentionally missing: the lookup answers { place: null }.
];

const strip = (s: string): string =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]/g, '');

const ATTRIBUTIONS = ['Camille R.', 'Thomas B.', 'Inès M.', null, 'Yanis K.', 'Léa P.'];

function details(f: Fake, lang: 'en' | 'fr'): GooglePlaceDetails {
  const slug = strip(f.name);
  const base: GooglePlaceDetails = {
    placeId: `ChIJ-preview-${slug}`,
    name: f.name,
    address: f.address,
    location: { lat: f.lat, lng: f.lng },
    rating: f.rating,
    ratingCount: f.ratingCount,
    priceLevel: f.priceLevel,
    openNow: null,
    weekdayHours: weekdayHours(f.hours, lang),
    periods: periods(f.hours),
    phone: f.phone ?? null,
    website: f.website ?? null,
    googleMapsUri: `https://maps.google.com/?cid=${slug}`,
    photos: Array.from({ length: f.photos }, (_, i) => ({
      name: `places/${slug}/photos/${i + 1}`,
      width: 1200,
      height: 900,
      attribution: ATTRIBUTIONS[i % ATTRIBUTIONS.length],
    })),
  };
  // Like Google: openNow is computed when the details are fetched.
  return { ...base, openNow: googleOpenState(base)?.open ?? null };
}

// ── Photo placeholder ──
const PHOTO_TONES = [
  ['#2B1B5E', '#E0296B'],
  ['#14121F', '#5B36F2'],
  ['#3A0E2A', '#F59E0B'],
  ['#0F3B3A', '#5B36F2'],
  ['#1F1147', '#22C3E6'],
  ['#341A0B', '#E0296B'],
];

function photoSvg(name: string): string {
  const m = /^places\/([^/]+)\/photos\/(\d+)$/.exec(name);
  const slug = m?.[1] ?? 'place';
  const n = Number(m?.[2] ?? 1);
  const [a, b] = PHOTO_TONES[(slug.length + n) % PHOTO_TONES.length];
  const cx = 20 + ((n * 37) % 60);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>
<radialGradient id="l" cx="${cx}%" cy="30%" r="45%"><stop offset="0" stop-color="#fff" stop-opacity="0.55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>
<rect width="800" height="600" fill="url(#g)"/><rect width="800" height="600" fill="url(#l)"/>

<text x="400" y="535" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="40" font-weight="700" fill="#fff" opacity="0.8">Photo ${n}</text>
</svg>`;
}

// ── Usernames ──
const RESERVED = new Set(['goswing', 'admin', 'support', 'help', 'api', 'www']);
const TAKEN = new Set(['lina', 'mehdi', 'paris', 'nightowl']);
const USERNAME_RE = /^(?=.{3,24}$)[a-z0-9]+(?:[._][a-z0-9]+)*$/;

const unavailable = (): MockResult => ({ status: 503, json: { error: 'not_configured' } });

// Fake Google nearby places: a fixed mix laid out around whatever point the map asks for.
const NEARBY_MIX: ReadonlyArray<readonly [string, string]> = [
  ['club', 'Le Bataclan Club'], ['bar', 'Le Perchoir'], ['restaurant', 'Chez Paul'], ['cafe', 'Café Charbon'],
  ['pub', 'The Frog & Rosbif'], ['bar', 'Candelaria'], ['restaurant', 'Le Servan'], ['cafe', 'Ten Belles'],
  ['club', 'Badaboum'], ['concert_hall', 'La Maroquinerie'], ['bar', 'Le Syndicat'], ['restaurant', 'Septime'],
  ['cafe', 'Café Méricourt'], ['pub', 'The Auld Alliance'],
];

function nearby(lat: number, lng: number): unknown[] {
  return NEARBY_MIX.map(([kind, name], i) => {
    const angle = (i / NEARBY_MIX.length) * Math.PI * 2;
    const r = 0.0025 + (i % 4) * 0.0018;
    return {
      placeId: `nearby-${lat.toFixed(3)}-${lng.toFixed(3)}-${i}`,
      name,
      kind,
      location: { lat: lat + Math.sin(angle) * r, lng: lng + Math.cos(angle) * r * 1.4 },
      address: null,
    };
  });
}

export const webHandlers: MockHandler[] = [
  {
    method: 'GET',
    path: /^\/api\/mobile\/places\/nearby$/,
    handle: (r) => {
      if (NO_WEB) return unavailable();
      return { places: nearby(Number(r.query.get('lat')), Number(r.query.get('lng'))) };
    },
  },
  {
    method: 'GET',
    path: /^\/api\/mobile\/places\/lookup$/,
    handle: (r) => {
      if (NO_WEB) return unavailable();
      const name = strip(r.query.get('name') ?? '');
      const lang = r.query.get('lang') === 'fr' ? 'fr' : 'en';
      const f = PLACES.find((p) => strip(p.name) === name);
      return { place: f ? details(f, lang) : null };
    },
  },
  {
    method: 'GET',
    path: /^\/api\/mobile\/places\/photo$/,
    handle: (r) =>
      NO_WEB ? unavailable() : new Response(photoSvg(r.query.get('name') ?? ''), { status: 200, headers: { 'Content-Type': 'image/svg+xml' } }),
  },
  {
    method: 'GET',
    path: /^\/api\/mobile\/usernames\/([^/]+)$/,
    handle: (r) => {
      if (NO_WEB) return unavailable();
      const u = decodeURIComponent(r.params[0]).toLowerCase();
      if (!USERNAME_RE.test(u)) return { username: u, available: false, reason: 'invalid' };
      if (RESERVED.has(u)) return { username: u, available: false, reason: 'reserved' };
      if (TAKEN.has(u)) return { username: u, available: false, reason: 'taken' };
      return { username: u, available: true, reason: null };
    },
  },
];
