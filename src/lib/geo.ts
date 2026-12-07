import type { LatLng } from './types';

const rad = (x: number) => (x * Math.PI) / 180;

/** المسافة المستقيمة بالكيلومتر (Haversine) */
export function distanceKm(a: LatLng, b: LatLng): number {
  const dLa = rad(b.lat - a.lat);
  const dLn = rad(b.lng - a.lng);
  const h = Math.sin(dLa / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLn / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

/** تقدير تقريبي لزمن الوصول عند تعذّر حساب المسار من Google: سرعة مدينة 30 كم/س ومعامل التفاف 1.35 */
export const roughEtaSec = (km: number) => ((km * 1.35) / 30) * 3600;

export function nearest<T extends LatLng>(p: LatLng, items: T[]): T | undefined {
  let best: T | undefined;
  let bd = Infinity;
  for (const it of items) {
    const d = distanceKm(p, it);
    if (d < bd) { bd = d; best = it; }
  }
  return best;
}

// مركز الخريطة الافتراضي: بغداد
export const DEFAULT_CENTER: LatLng = { lat: 33.386, lng: 44.463 };
