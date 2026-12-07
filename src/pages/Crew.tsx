import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { useData } from '../lib/data';
import { useLiveTable } from '../lib/live';
import { api, errMsg } from '../lib/api';
import { fmtKm, fmtMinutes, fmtTime } from '../lib/format';
import { CREW_NEXT, isActive } from '../lib/status';
import type { EmergencyRequest, LatLng, RequestStatus } from '../lib/types';
import { AmbulanceMarker, MapView, PatientMarker, PlaceMarkers } from '../maps/GoogleMap';
import { RouteLine, useRoute } from '../maps/useRoute';
import { Alarm } from '../components/Alarm';
import { AmbChip, Loading, ReqChip, Timeline, useToast } from '../components/ui';
import { distanceKm } from '../lib/geo';

const navUrl = (p: LatLng) => `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}&travelmode=driving`;

export function CrewPage() {
  const { profile } = useAuth();
  const { ambulances, hospitals, centerName } = useData();
  const [params, setParams] = useSearchParams();
  const toast = useToast();
  const isAdmin = profile?.role === 'admin';
  const aid = isAdmin ? params.get('a') || ambulances[0]?.id : profile?.ambulance_id;
  const amb = ambulances.find((a) => a.id === aid);
  const { rows: reqs } = useLiveTable<EmergencyRequest>('requests', {
    filter: aid ? { column: 'ambulance_id', value: aid } : undefined, orderDesc: 'created_at', limit: 50, enabled: !!aid,
  });
  const mission = reqs.find((r) => isActive(r.status) && r.status !== 'PENDING');
  const hosp = hospitals.find((h) => h.id === mission?.hospital_id);
  const target = mission && (['TRANSPORTING', 'AT_HOSPITAL'].includes(mission.status) ? hosp : mission);
  const route = useRoute(amb && target ? amb : null, target ?? null);
  const [busy, setBusy] = useState(false);
  const gps = useGpsShare(!isAdmin && !!amb);

  if (!profile) return <Loading />;
  if (!amb) return <div className="narrow"><div className="card"><p>حسابك غير مرتبط بسيارة إسعاف بعد. اطلب من الإدارة ربطه بسيارتك.</p></div></div>;

  async function go(to: RequestStatus) {
    if (!mission) return;
    setBusy(true);
    try { await api.advance(mission.id, to); } catch (e) { toast(errMsg(e), 'e'); } finally { setBusy(false); }
  }
  async function ready() {
    setBusy(true);
    try { await api.markReady(amb!.id); toast('السيارة متاحة الآن لطلبات جديدة'); } catch (e) { toast(errMsg(e), 'e'); } finally { setBusy(false); }
  }

  return (
    <div className="app">
      <aside className="side">
        {isAdmin && (
          <select value={aid ?? ''} onChange={(e) => setParams({ a: e.target.value })} aria-label="اختر السيارة">
            {ambulances.map((a) => <option key={a.id} value={a.id}>{a.code} – {centerName(a.center_id)}</option>)}
          </select>
        )}
        <div className="row spread"><h2>السيارة {amb.code}</h2><AmbChip s={amb.status} awaiting={amb.awaiting_ready} /></div>
        <p className="muted">{centerName(amb.center_id)} · {amb.medic_name} / {amb.driver_name}</p>
        {!isAdmin && (
          <p className={gps.error ? 'err' : 'muted'}>
            {gps.error ? gps.error : gps.last ? `مشاركة الموقع مفعّلة · آخر إرسال ${fmtTime(gps.last)}` : 'جارٍ تفعيل مشاركة الموقع…'}
          </p>
        )}
        <Alarm requests={reqs} where="crew" />

        {mission ? (
          <div className="card">
            <div className="row spread"><b>{mission.no}</b><ReqChip s={mission.status} /></div>
            <dl className="kv">
              <dt>المريض</dt><dd>{mission.for_other ? mission.patient_name || 'شخص آخر' : mission.contact_name}</dd>
              <dt>الهاتف</dt><dd><a href={`tel:${mission.phone}`} dir="ltr">{mission.phone}</a></dd>
              <dt>الموقع</dt><dd>{mission.address || `${mission.lat.toFixed(5)}, ${mission.lng.toFixed(5)}`}</dd>
              {mission.note && <><dt>الوصف</dt><dd>{mission.note}</dd></>}
              {hosp && <><dt>المستشفى</dt><dd>{hosp.name}</dd></>}
              {route && <><dt>المتبقي</dt><dd>{fmtKm(route.distanceKm)} · ~{fmtMinutes(route.durationSec)}</dd></>}
            </dl>
            {target && <a className="navlink" href={navUrl(target)} target="_blank" rel="noreferrer">فتح الملاحة في خرائط Google</a>}
            {(CREW_NEXT[mission.status] ?? []).map((n) => (
              <button key={n.to} className="bg crewbig" disabled={busy} onClick={() => go(n.to)}>{n.label}</button>
            ))}
            <Timeline r={mission} />
          </div>
        ) : amb.awaiting_ready ? (
          <div className="card">
            <h3>انتهت المهمة</h3>
            <p>بعد التعقيم والتزود، أكّد جاهزية السيارة لتظهر متاحة للمواطنين.</p>
            <button className="bg crewbig" disabled={busy} onClick={ready}>السيارة جاهزة</button>
          </div>
        ) : (
          <p className="muted">لا توجد مهمة حالية. ستظهر الطلبات الجديدة هنا مع إنذار صوتي.</p>
        )}

        <h3>سجل المهام</h3>
        <table className="stack">
          <thead><tr><th>الطلب</th><th>الوقت</th><th>الحالة</th></tr></thead>
          <tbody>
            {reqs.filter((r) => !isActive(r.status)).slice(0, 20).map((r) => (
              <tr key={r.id}><td data-l="الطلب">{r.no}</td><td data-l="الوقت">{fmtTime(r.created_at)}</td><td data-l="الحالة"><ReqChip s={r.status} /></td></tr>
            ))}
          </tbody>
        </table>
      </aside>
      <div className="mapw">
        <MapView center={amb} zoom={15} fit={mission && target ? [amb, target] : [amb]} fitKey={(mission?.id ?? '') + mission?.status}>
          <AmbulanceMarker a={amb} selected />
          {mission && <PatientMarker p={mission} />}
          {hosp && <PlaceMarkers centers={[]} hospitals={[hosp]} />}
          {route && <RouteLine path={route.path} />}
        </MapView>
      </div>
    </div>
  );
}

/** مشاركة موقع السيارة من GPS الهاتف: كل 10 ثوانٍ أو عند التحرك أكثر من 25 مترًا */
function useGpsShare(enabled: boolean) {
  const [last, setLast] = useState<number | null>(null);
  const [error, setError] = useState('');
  const sent = useRef<{ p: LatLng; t: number } | null>(null);
  useEffect(() => {
    if (!enabled) return;
    if (!navigator.geolocation) { setError('الجهاز لا يدعم تحديد الموقع.'); return; }
    const id = navigator.geolocation.watchPosition(
      (pos) => {
        const p = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        const s = sent.current;
        const t = Date.now();
        if (s && t - s.t < 10000 && distanceKm(s.p, p) < 0.025) return;
        sent.current = { p, t };
        api.updateLocation(p.lat, p.lng).then(() => { setLast(t); setError(''); }).catch((e) => setError(errMsg(e)));
      },
      () => setError('مشاركة الموقع متوقفة: اسمح للمتصفح بالوصول إلى الموقع ليراك المواطن والمركز.'),
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [enabled]);
  return { last, error };
}
