import { useEffect, useState } from 'react';
import { useMapsLibrary, useMap } from '@vis.gl/react-google-maps';
import { distanceKm, roughEtaSec } from '../lib/geo';
import type { LatLng } from '../lib/types';

export interface RouteInfo {
  path: LatLng[];
  durationSec: number;
  distanceKm: number;
  /** google = مسار طرق فعلي من Routes API، estimate = تقدير بخط مستقيم */
  source: 'google' | 'estimate';
}

// نقرّب الإحداثيات (~100 م) حتى لا نطلب مسارًا جديدًا مع كل حركة صغيرة، توفيرًا للحصة
const key = (p: LatLng) => `${p.lat.toFixed(3)},${p.lng.toFixed(3)}`;
const cache = new Map<string, RouteInfo>();

function estimate(a: LatLng, b: LatLng): RouteInfo {
  const d = distanceKm(a, b);
  return { path: [a, b], durationSec: roughEtaSec(d), distanceKm: d * 1.35, source: 'estimate' };
}

/** مسار القيادة بين نقطتين عبر Google Routes (مكتبة routes في Maps JS) مع بديل تقديري */
export function useRoute(from?: LatLng | null, to?: LatLng | null): RouteInfo | null {
  const routesLib = useMapsLibrary('routes');
  const [info, setInfo] = useState<RouteInfo | null>(null);
  const k = from && to ? `${key(from)}>${key(to)}` : '';

  useEffect(() => {
    if (!from || !to) { setInfo(null); return; }
    const cached = cache.get(k);
    if (cached) { setInfo(cached); return; }
    setInfo(estimate(from, to));
    if (!routesLib) return;
    let alive = true;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const Route = (routesLib as any).Route;
    if (!Route?.computeRoutes) return;
    Route.computeRoutes({
      origin: from,
      destination: to,
      travelMode: 'DRIVING',
      routingPreference: 'TRAFFIC_AWARE',
      fields: ['path', 'durationMillis', 'distanceMeters'],
    })
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .then((res: any) => {
        const r = res?.routes?.[0];
        if (!alive || !r) return;
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const path: LatLng[] = (r.path ?? []).map((p: any) => ({
          lat: typeof p.lat === 'function' ? p.lat() : p.lat,
          lng: typeof p.lng === 'function' ? p.lng() : p.lng,
        }));
        const out: RouteInfo = {
          path: path.length ? path : [from, to],
          durationSec: (r.durationMillis ?? 0) / 1000 || roughEtaSec(distanceKm(from, to)),
          distanceKm: (r.distanceMeters ?? 0) / 1000 || distanceKm(from, to),
          source: 'google',
        };
        cache.set(k, out);
        setInfo(out);
      })
      .catch(() => { /* نبقي التقدير */ });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [k, routesLib]);

  return info;
}

/** رسم المسار على الخريطة */
export function RouteLine({ path, color = '#0a7a4a', dashed }: { path?: LatLng[] | null; color?: string; dashed?: boolean }) {
  const map = useMap();
  useEffect(() => {
    if (!map || !path || path.length < 2) return;
    const line = new google.maps.Polyline({
      path,
      map,
      strokeColor: color,
      strokeOpacity: dashed ? 0 : 0.85,
      strokeWeight: 5,
      icons: dashed
        ? [{ icon: { path: 'M 0,-1 0,1', strokeOpacity: 0.9, scale: 4 }, offset: '0', repeat: '16px' }]
        : undefined,
    });
    return () => line.setMap(null);
  }, [map, path, color, dashed]);
  return null;
}
