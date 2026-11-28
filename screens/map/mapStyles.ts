// screens/map/mapStyles.ts — Google Maps style for the Map tab ("pastel").
//
// Warm cream land, bright water, fresh green parks and butter-yellow main
// roads. Google styles can recolor and hide map features but not change fonts
// or add 3D shapes. Google's own business and transit icons are hidden: our
// pins are the places on the map.
import type { MapStyleElement } from 'react-native-maps';

import { gs } from '@/theme/colors';

/** No business POIs, no transit, no road shields. */
const CLEAN: ReadonlyArray<MapStyleElement> = [
  { featureType: 'poi', elementType: 'labels', stylers: [{ visibility: 'off' }] },
  { featureType: 'poi.business', stylers: [{ visibility: 'off' }] },
  { featureType: 'poi.park', elementType: 'labels.text', stylers: [{ visibility: 'simplified' }] },
  { featureType: 'road', elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
  { featureType: 'transit', stylers: [{ visibility: 'off' }] },
  { featureType: 'administrative.land_parcel', stylers: [{ visibility: 'off' }] },
];

export const MAP_STYLE: MapStyleElement[] = [
  { elementType: 'geometry', stylers: [{ color: gs.mapLand }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#6F6A7D' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#FFFFFF' }, { weight: 3 }] },
  ...CLEAN,
  { featureType: 'landscape.man_made', elementType: 'geometry.fill', stylers: [{ color: '#F5EEDF' }] },
  { featureType: 'landscape.man_made', elementType: 'geometry.stroke', stylers: [{ color: '#EDE3CF' }] },
  { featureType: 'landscape.natural', elementType: 'geometry', stylers: [{ color: '#F4F1E1' }] },
  { featureType: 'poi', elementType: 'geometry', stylers: [{ color: '#F3EEDF' }] },
  { featureType: 'poi.park', elementType: 'geometry', stylers: [{ color: gs.mapPark }] },
  { featureType: 'poi.park', elementType: 'labels.text.fill', stylers: [{ color: '#4C8A3C' }] },
  { featureType: 'road', elementType: 'geometry.fill', stylers: [{ color: '#FFFFFF' }] },
  { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: '#EFE6D3' }] },
  { featureType: 'road.arterial', elementType: 'geometry.fill', stylers: [{ color: '#FFFDF6' }] },
  { featureType: 'road.highway', elementType: 'geometry.fill', stylers: [{ color: '#FFE7A3' }] },
  { featureType: 'road.highway', elementType: 'geometry.stroke', stylers: [{ color: '#F5D27A' }] },
  { featureType: 'road.local', elementType: 'labels', stylers: [{ visibility: 'off' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: gs.mapWater }] },
  { featureType: 'water', elementType: 'labels.text.fill', stylers: [{ color: '#2F7FAE' }] },
  { featureType: 'administrative', elementType: 'labels.text.fill', stylers: [{ color: '#5A5470' }] },
];
