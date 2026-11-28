// screens/map/groupPlaces.ts — group nearby place pins into one counted bubble.
//
// Pins closer than about one pin width on screen are merged; tapping the bubble
// zooms in until they separate. Places on GoSwing and the selected place always
// keep their own pin. Grouping stops at street level, where places that share
// a building would otherwise never split.
import type { MapPlace } from './model';

/** Pins whose centers are closer than this (in screen points) are grouped. */
const GROUP_PTS = 44;
/** Zoomed in further than this latitude span, every place gets its own pin. */
export const GROUP_MIN_DELTA = 0.004;

export type PlaceGroup = Readonly<{
  /** Stable key: the place id for a single pin, `group-<first id>` for a bubble. */
  key: string;
  latitude: number;
  longitude: number;
  places: ReadonlyArray<MapPlace>;
}>;

type Draft = { latitude: number; longitude: number; places: MapPlace[]; solo: boolean };

/** Screen points per degree of latitude, for a map `viewHeight` points tall. */
export function ptsPerDegree(latitudeDelta: number, viewHeight: number): number {
  return viewHeight / Math.max(latitudeDelta, 1e-6);
}

/**
 * Groups `places` (nearest first) for a map showing `latitudeDelta` over
 * `viewHeight` points. The first place of a group anchors it; the bubble sits
 * at the group's average position.
 */
export function groupPlaces(
  places: ReadonlyArray<MapPlace>,
  latitudeDelta: number,
  viewHeight: number,
  keepSingle?: string | null,
): ReadonlyArray<PlaceGroup> {
  const grouping = latitudeDelta >= GROUP_MIN_DELTA;
  const radiusLat = GROUP_PTS / ptsPerDegree(latitudeDelta, viewHeight);
  const drafts: Draft[] = [];

  for (const p of places) {
    const solo = !grouping || p.source === 'goswing' || p.id === keepSingle;
    const radiusLng = radiusLat / Math.max(0.2, Math.cos((p.lat * Math.PI) / 180));
    const into = solo
      ? undefined
      : drafts.find(
          (d) => !d.solo && Math.abs(d.latitude - p.lat) < radiusLat && Math.abs(d.longitude - p.lng) < radiusLng,
        );
    if (into) into.places.push(p);
    else drafts.push({ latitude: p.lat, longitude: p.lng, places: [p], solo });
  }

  return drafts.map((d) => {
    if (d.places.length === 1) {
      const p = d.places[0];
      return { key: p.id, latitude: p.lat, longitude: p.lng, places: d.places };
    }
    const n = d.places.length;
    return {
      key: `group-${d.places[0].id}`,
      latitude: d.places.reduce((s, p) => s + p.lat, 0) / n,
      longitude: d.places.reduce((s, p) => s + p.lng, 0) / n,
      places: d.places,
    };
  });
}

/**
 * Whether a single pin has room for its name: no other pin in the strip its
 * label covers (to the right of the icon, about one line high).
 */
export function hasRoomForLabel(
  group: PlaceGroup,
  others: ReadonlyArray<PlaceGroup>,
  latitudeDelta: number,
  viewHeight: number,
): boolean {
  const ppd = ptsPerDegree(latitudeDelta, viewHeight);
  const cosLat = Math.max(0.2, Math.cos((group.latitude * Math.PI) / 180));
  for (const o of others) {
    if (o.key === group.key) continue;
    const dx = (o.longitude - group.longitude) * ppd * cosLat; // points, east is +
    const dy = (group.latitude - o.latitude) * ppd; // points, south is +
    // Label: from the icon's right edge to ~150 pt further, ~30 pt tall.
    if (dx > -20 && dx < 170 && Math.abs(dy) < 30) return false;
  }
  return true;
}

/** Region that shows every place of a group, a little zoomed in on tiny spreads. */
export function zoomRegionFor(
  group: PlaceGroup,
  currentDelta: number,
): Readonly<{ latitude: number; longitude: number; latitudeDelta: number; longitudeDelta: number }> {
  const lats = group.places.map((p) => p.lat);
  const lngs = group.places.map((p) => p.lng);
  const spanLat = Math.max(...lats) - Math.min(...lats);
  const cosLat = Math.max(0.2, Math.cos((group.latitude * Math.PI) / 180));
  const spanLng = (Math.max(...lngs) - Math.min(...lngs)) * cosLat;
  // Fit the group with some margin, at least 2.5x closer than now, never past street level.
  const fit = Math.max(spanLat, spanLng) * 2.6;
  const delta = Math.max(GROUP_MIN_DELTA * 0.6, Math.min(currentDelta / 2.5, fit || currentDelta / 2.5));
  return {
    latitude: (Math.max(...lats) + Math.min(...lats)) / 2,
    longitude: (Math.max(...lngs) + Math.min(...lngs)) / 2,
    latitudeDelta: delta,
    longitudeDelta: delta,
  };
}
