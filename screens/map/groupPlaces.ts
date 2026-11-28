// screens/map/groupPlaces.ts — group nearby place pins into one counted bubble.
//
// Pins closer than about one pin width on screen are merged; tapping the bubble
// zooms in until they separate. Places on GoSwing and the selected place always
// keep their own pin. Grouping stops at street level, where places that share
// a building would otherwise never split.
import type { MapPlace } from './model';

/** Pins or bubbles closer than this on screen (in points) are merged. */
const GROUP_PTS = 46;
/** Zoomed in further than this latitude span, every place gets its own pin. */
export const GROUP_MIN_DELTA = 0.004;

export type PlaceGroup = Readonly<{
  /** Stable key: the place id for a single pin, `group-<first id>` for a bubble. */
  key: string;
  latitude: number;
  longitude: number;
  places: ReadonlyArray<MapPlace>;
}>;

type Item = { x: number; y: number; places: Array<{ place: MapPlace; order: number }>; solo: boolean };

/** Screen points per degree of latitude, for a map `viewHeight` points tall. */
export function ptsPerDegree(latitudeDelta: number, viewHeight: number): number {
  return viewHeight / Math.max(latitudeDelta, 1e-6);
}

/**
 * Groups `places` (nearest first) for a map showing `latitudeDelta` over
 * `viewHeight` points. Repeatedly merges the two closest pins or bubbles on
 * screen until none are closer than one pin width, so bubbles never overlap
 * each other or a pin they could hold. A bubble sits at its places' average
 * position.
 */
export function groupPlaces(
  places: ReadonlyArray<MapPlace>,
  latitudeDelta: number,
  viewHeight: number,
  keepSingle?: string | null,
): ReadonlyArray<PlaceGroup> {
  const grouping = latitudeDelta >= GROUP_MIN_DELTA;
  const ppd = ptsPerDegree(latitudeDelta, viewHeight);
  const lat0 = places.length ? places.reduce((s, p) => s + p.lat, 0) / places.length : 0;
  const cos0 = Math.max(0.2, Math.cos((lat0 * Math.PI) / 180));

  const items: Item[] = places.map((p, order) => ({
    x: p.lng * ppd * cos0,
    y: -p.lat * ppd,
    places: [{ place: p, order }],
    solo: !grouping || p.source === 'goswing' || p.id === keepSingle,
  }));

  if (grouping) {
    for (;;) {
      let best: [number, number] | null = null;
      let bestD = GROUP_PTS;
      for (let i = 0; i < items.length; i++) {
        if (items[i].solo) continue;
        for (let j = i + 1; j < items.length; j++) {
          if (items[j].solo) continue;
          const d = Math.hypot(items[i].x - items[j].x, items[i].y - items[j].y);
          if (d < bestD) {
            bestD = d;
            best = [i, j];
          }
        }
      }
      if (!best) break;
      const [i, j] = best;
      const merged = [...items[i].places, ...items[j].places].sort((a, b) => a.order - b.order);
      const n = merged.length;
      items[i] = {
        x: merged.reduce((s, m) => s + m.place.lng, 0) / n * ppd * cos0,
        y: -(merged.reduce((s, m) => s + m.place.lat, 0) / n) * ppd,
        places: merged,
        solo: false,
      };
      items.splice(j, 1);
    }
  }

  return items
    .sort((a, b) => a.places[0].order - b.places[0].order)
    .map((it) => {
      const ps = it.places.map((m) => m.place);
      if (ps.length === 1) return { key: ps[0].id, latitude: ps[0].lat, longitude: ps[0].lng, places: ps };
      return {
        key: `group-${ps[0].id}`,
        latitude: ps.reduce((s, p) => s + p.lat, 0) / ps.length,
        longitude: ps.reduce((s, p) => s + p.lng, 0) / ps.length,
        places: ps,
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
