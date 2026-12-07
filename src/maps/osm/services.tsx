import { useEffect, useRef, useState, type FormEvent } from 'react';
import { env } from '../../lib/env';
import { distanceKm, roughEtaSec } from '../../lib/geo';
import type { LatLng } from '../../lib/types';
import type { RouteInfo } from '../common';

// ---------- المسار وزمن الوصول (OSRM) ----------
const key = (p: LatLng) => `${p.lat.toFixed(3)},${p.lng.toFixed(3)}`;
const routeCache = new Map<string, RouteInfo>();

const estimate = (a: LatLng, b: LatLng): RouteInfo => {
  const d = distanceKm(a, b);
  return { path: [a, b], durationSec: roughEtaSec(d), distanceKm: d * 1.35, source: 'estimate' };
};

/** مسار القيادة عبر خادم OSRM المجاني، مع تقدير احتياطي إذا تعذّر الاتصال */
export function useRoute(from?: LatLng | null, to?: LatLng | null): RouteInfo | null {
  const [info, setInfo] = useState<RouteInfo | null>(null);
  const k = from && to ? `${key(from)}>${key(to)}` : '';
  useEffect(() => {
    if (!from || !to) { setInfo(null); return; }
    const cached = routeCache.get(k);
    if (cached) { setInfo(cached); return; }
    setInfo(estimate(from, to));
    const ctl = new AbortController();
    const url = `${env.osrmUrl}/route/v1/driving/${from.lng},${from.lat};${to.lng},${to.lat}?overview=full&geometries=geojson`;
    fetch(url, { signal: ctl.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((j) => {
        const r = j?.routes?.[0];
        if (!r) return;
        const out: RouteInfo = {
          path: (r.geometry.coordinates as [number, number][]).map(([lng, lat]) => ({ lat, lng })),
          // OSRM يقدّر بسرعة الطريق القصوى؛ نضيف 20% لزحام المدينة
          durationSec: r.duration * 1.2,
          distanceKm: r.distance / 1000,
          source: 'road',
        };
        routeCache.set(k, out);
        setInfo(out);
      })
      .catch(() => { /* نبقي التقدير */ });
    return () => ctl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [k]);
  return info;
}

// ---------- البحث والعنوان (Nominatim) ----------
interface NomResult { lat: string; lon: string; display_name: string }

/** بحث عن عنوان أو مكان في العراق (يُرسل عند الضغط على بحث فقط، حسب سياسة الخدمة المجانية) */
export function PlaceSearch({ onPick }: { onPick: (p: LatLng, address: string) => void }) {
  const [q, setQ] = useState('');
  const [res, setRes] = useState<NomResult[]>([]);
  const [msg, setMsg] = useState('');
  async function search(e: FormEvent) {
    e.preventDefault();
    if (q.trim().length < 2) return;
    setMsg('جارٍ البحث…'); setRes([]);
    try {
      const u = `${env.geocoderUrl}/search?format=jsonv2&limit=6&countrycodes=iq&accept-language=ar&q=${encodeURIComponent(q.trim())}`;
      const j: NomResult[] = await (await fetch(u)).json();
      setRes(j); setMsg(j.length ? '' : 'لا نتائج. جرّب اسمًا آخر أو حدّد الموقع على الخريطة.');
    } catch { setMsg('تعذّر البحث الآن. حدّد الموقع على الخريطة.'); }
  }
  return (
    <form className="placesearch" onSubmit={search}>
      <div className="row">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث عن حي أو شارع أو معلم" aria-label="بحث عن عنوان" />
        <button className="bo" style={{ flex: 'none' }}>بحث</button>
      </div>
      {msg && <p className="muted">{msg}</p>}
      {res.length > 0 && (
        <ul className="results">
          {res.map((r) => (
            <li key={r.lat + r.lon}>
              <button type="button" onClick={() => { onPick({ lat: +r.lat, lng: +r.lon }, r.display_name); setRes([]); }}>{r.display_name}</button>
            </li>
          ))}
        </ul>
      )}
    </form>
  );
}

const addrCache = new Map<string, string>();

/** تحويل الإحداثيات إلى عنوان مقروء */
export function useReverseGeocode(p: LatLng | null): string {
  const [addr, setAddr] = useState('');
  const k = p ? `${p.lat.toFixed(4)},${p.lng.toFixed(4)}` : '';
  const last = useRef(0);
  useEffect(() => {
    if (!p) { setAddr(''); return; }
    const fallback = `${p.lat.toFixed(5)}, ${p.lng.toFixed(5)}`;
    if (addrCache.has(k)) { setAddr(addrCache.get(k)!); return; }
    setAddr(fallback);
    let alive = true;
    // مهلة لتفادي طلب مع كل سحبة، واحترام حد طلب واحد في الثانية
    const wait = Math.max(800, 1100 - (Date.now() - last.current));
    const t = setTimeout(() => {
      last.current = Date.now();
      fetch(`${env.geocoderUrl}/reverse?format=jsonv2&zoom=17&accept-language=ar&lat=${p.lat}&lon=${p.lng}`)
        .then((r) => r.json())
        .then((j) => { if (j?.display_name) { addrCache.set(k, j.display_name); if (alive) setAddr(j.display_name); } })
        .catch(() => {});
    }, wait);
    return () => { alive = false; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [k]);
  return addr;
}
