// اختيار مزود الخرائط: Google إذا وُضع مفتاحها، وإلا OpenStreetMap المجانية
import { env } from '../lib/env';
import * as G from './google/GoogleMap';
import * as GR from './google/useRoute';
import * as GP from './google/places';
import * as O from './osm/OsmMap';
import * as OS from './osm/services';

const useGoogle = !!env.googleMapsKey;

export { ambTone } from './common';
export type { RouteInfo } from './common';
export const MapsProvider = G.MapsProvider;
export const MapView = useGoogle ? G.MapView : O.MapView;
export const AmbulanceMarker = useGoogle ? G.AmbulanceMarker : O.AmbulanceMarker;
export const PatientMarker = useGoogle ? G.PatientMarker : O.PatientMarker;
export const PlaceMarkers = useGoogle ? G.PlaceMarkers : O.PlaceMarkers;
export const RouteLine = useGoogle ? GR.RouteLine : O.RouteLine;
export const useRoute = useGoogle ? GR.useRoute : OS.useRoute;
export const PlaceSearch = useGoogle ? GP.PlaceSearch : OS.PlaceSearch;
export const useReverseGeocode = useGoogle ? GP.useReverseGeocode : OS.useReverseGeocode;
export const mapsProviderName = useGoogle ? 'google' : 'osm';
