// screens/map/mapStyles.ts — Google Maps styles for the Map tab.
//
// Google styles can recolor and hide map features but not change fonts or
// add 3D shapes. Every style hides Google's own business and transit icons:
// our pins are the places on the map.
import type { MapStyleElement } from 'react-native-maps';

export type MapStyleKey = 'light' | 'pastel' | 'pop' | 'night';

/** Rules shared by every style: no business POIs, no transit, no road shields. */
const CLEAN: ReadonlyArray<MapStyleElement> = [
  { featureType: 'poi', elementType: 'labels', stylers: [{ visibility: 'off' }] },
  { featureType: 'poi.business', stylers: [{ visibility: 'off' }] },
  { featureType: 'poi.park', elementType: 'labels.text', stylers: [{ visibility: 'simplified' }] },
  { featureType: 'road', elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
  { featureType: 'transit', stylers: [{ visibility: 'off' }] },
  { featureType: 'administrative.land_parcel', stylers: [{ visibility: 'off' }] },
];

/** The current style: muted, close to the first prototype. */
const LIGHT: MapStyleElement[] = [
  { elementType: 'geometry', stylers: [{ color: '#EEF0EB' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#8A8799' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#FFFFFF' }] },
  ...CLEAN,
  { featureType: 'poi.park', elementType: 'geometry', stylers: [{ color: '#DCE8D3' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#FFFFFF' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#BCDCF0' }] },
  { featureType: 'water', elementType: 'labels.text.fill', stylers: [{ color: '#6E8FA6' }] },
];

/** Soft and playful: warm cream land, bright water, fresh green parks, butter-yellow main roads. */
const PASTEL: MapStyleElement[] = [
  { elementType: 'geometry', stylers: [{ color: '#FBF6EC' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#6F6A7D' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#FFFFFF' }, { weight: 3 }] },
  ...CLEAN,
  { featureType: 'landscape.man_made', elementType: 'geometry.fill', stylers: [{ color: '#F5EEDF' }] },
  { featureType: 'landscape.man_made', elementType: 'geometry.stroke', stylers: [{ color: '#EDE3CF' }] },
  { featureType: 'landscape.natural', elementType: 'geometry', stylers: [{ color: '#F4F1E1' }] },
  { featureType: 'poi', elementType: 'geometry', stylers: [{ color: '#F3EEDF' }] },
  { featureType: 'poi.park', elementType: 'geometry', stylers: [{ color: '#BDEBA7' }] },
  { featureType: 'poi.park', elementType: 'labels.text.fill', stylers: [{ color: '#4C8A3C' }] },
  { featureType: 'road', elementType: 'geometry.fill', stylers: [{ color: '#FFFFFF' }] },
  { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: '#EFE6D3' }] },
  { featureType: 'road.arterial', elementType: 'geometry.fill', stylers: [{ color: '#FFFDF6' }] },
  { featureType: 'road.highway', elementType: 'geometry.fill', stylers: [{ color: '#FFE7A3' }] },
  { featureType: 'road.highway', elementType: 'geometry.stroke', stylers: [{ color: '#F5D27A' }] },
  { featureType: 'road.local', elementType: 'labels', stylers: [{ visibility: 'off' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#86D4F5' }] },
  { featureType: 'water', elementType: 'labels.text.fill', stylers: [{ color: '#2F7FAE' }] },
  { featureType: 'administrative', elementType: 'labels.text.fill', stylers: [{ color: '#5A5470' }] },
];

/** Brand pop: lavender land, saturated cyan water, vivid parks, violet-tinted labels. */
const POP: MapStyleElement[] = [
  { elementType: 'geometry', stylers: [{ color: '#F2EFFF' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#5B4F8C' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#FFFFFF' }, { weight: 3 }] },
  ...CLEAN,
  { featureType: 'landscape.man_made', elementType: 'geometry.fill', stylers: [{ color: '#EAE5FF' }] },
  { featureType: 'landscape.man_made', elementType: 'geometry.stroke', stylers: [{ color: '#DDD5FB' }] },
  { featureType: 'poi', elementType: 'geometry', stylers: [{ color: '#EBE6FD' }] },
  { featureType: 'poi.park', elementType: 'geometry', stylers: [{ color: '#A6E9A0' }] },
  { featureType: 'poi.park', elementType: 'labels.text.fill', stylers: [{ color: '#2F8A45' }] },
  { featureType: 'road', elementType: 'geometry.fill', stylers: [{ color: '#FFFFFF' }] },
  { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: '#DCD4F7' }] },
  { featureType: 'road.highway', elementType: 'geometry.fill', stylers: [{ color: '#FFD86B' }] },
  { featureType: 'road.highway', elementType: 'geometry.stroke', stylers: [{ color: '#F2B940' }] },
  { featureType: 'road.arterial', elementType: 'geometry.fill', stylers: [{ color: '#FFFFFF' }] },
  { featureType: 'road.local', elementType: 'labels', stylers: [{ visibility: 'off' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#5CCBFF' }] },
  { featureType: 'water', elementType: 'labels.text.fill', stylers: [{ color: '#14628F' }] },
  { featureType: 'administrative', elementType: 'labels.text.fill', stylers: [{ color: '#4A3F7A' }] },
];

/** Night out: deep ink land, indigo water, violet main roads — the event glow pops on it. */
const NIGHT: MapStyleElement[] = [
  { elementType: 'geometry', stylers: [{ color: '#1C1A2E' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#A9A3C9' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#1C1A2E' }, { weight: 3 }] },
  ...CLEAN,
  { featureType: 'landscape.man_made', elementType: 'geometry.fill', stylers: [{ color: '#221F38' }] },
  { featureType: 'landscape.man_made', elementType: 'geometry.stroke', stylers: [{ color: '#2A2645' }] },
  { featureType: 'poi', elementType: 'geometry', stylers: [{ color: '#211E36' }] },
  { featureType: 'poi.park', elementType: 'geometry', stylers: [{ color: '#1F3A33' }] },
  { featureType: 'poi.park', elementType: 'labels.text.fill', stylers: [{ color: '#6FB59A' }] },
  { featureType: 'road', elementType: 'geometry.fill', stylers: [{ color: '#2E2A4A' }] },
  { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: '#1C1A2E' }] },
  { featureType: 'road.arterial', elementType: 'geometry.fill', stylers: [{ color: '#36315A' }] },
  { featureType: 'road.highway', elementType: 'geometry.fill', stylers: [{ color: '#5B45C9' }] },
  { featureType: 'road.highway', elementType: 'geometry.stroke', stylers: [{ color: '#3A2C8A' }] },
  { featureType: 'road.highway', elementType: 'labels.text.fill', stylers: [{ color: '#D6CCFF' }] },
  { featureType: 'road.local', elementType: 'labels', stylers: [{ visibility: 'off' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#1E3A66' }] },
  { featureType: 'water', elementType: 'labels.text.fill', stylers: [{ color: '#7FA6D9' }] },
  { featureType: 'administrative', elementType: 'labels.text.fill', stylers: [{ color: '#C9C3E8' }] },
];

export const MAP_STYLES: Readonly<Record<MapStyleKey, MapStyleElement[]>> = {
  light: LIGHT,
  pastel: PASTEL,
  pop: POP,
  night: NIGHT,
};

/** Background behind the map while tiles load. */
export const MAP_LAND: Readonly<Record<MapStyleKey, string>> = {
  light: '#EEF0EB',
  pastel: '#FBF6EC',
  pop: '#F2EFFF',
  night: '#1C1A2E',
};

export const STYLE_ORDER: ReadonlyArray<MapStyleKey> = ['light', 'pastel', 'pop', 'night'];
