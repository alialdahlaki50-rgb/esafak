import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { useData } from '../lib/data';
import { useInterval, useLiveTable, useNow } from '../lib/live';
import { api, errMsg } from '../lib/api';
import { fmtDuration, fmtTime } from '../lib/format';
import { isActive } from '../lib/status';
import type { AmbulanceStatus, EmergencyRequest } from '../lib/types';
import { AmbulanceMarker, MapView, PatientMarker, PlaceMarkers } from '../maps/GoogleMap';
import { Alarm } from '../components/Alarm';
import { AmbChip, Kpis, Loading, ReqChip, useToast } from '../components/ui';

export function CenterPage() {
  const { profile } = useAuth();
  const { centers, ambulances, hospitals, settings } = useData();
  const [params, setParams] = useSearchParams();
  const toast = useToast();
  const now = useNow();
  const isAdmin = profile?.role === 'admin';
  const cid = (isAdmin ? params.get('c') : profile?.center_id) || (isAdmin ? centers[0]?.id : undefined);
  const center = centers.find((c) => c.id === cid);
  const { rows: reqs } = useLiveTable<EmergencyRequest>('requests', {
    filter: cid ? { column: 'center_id', value: cid } : undefined, orderDesc: 'created_at', limit: 200, enabled: !!cid,
  });
  const [focus, setFocus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // إنهاء مهلة الطلبات المعلقة (احتياطًا إن لم يُفعَّل pg_cron)
  useInterval(() => { api.expireStale().catch(() => {}); }, 15000, !!cid);

  const A = useMemo(() => ambulances.filter((a) => a.center_id === cid), [ambulances, cid]);
  const active = reqs.filter((r) => isActive(r.status));
  const done = reqs.filter((r) => !isActive(r.status)).slice(0, 30);
  const accTimes = reqs.filter((r) => r.status_times.ACCEPTED)
    .map((r) => (new Date(r.status_times.ACCEPTED!).getTime() - new Date(r.created_at).getTime()) / 1000);
  const avgAcc = accTimes.length ? accTimes.reduce((s, x) => s + x, 0) / accTimes.length : null;
  const focused = reqs.find((r) => r.id === focus);

  if (!profile) return <Loading />;
  if (!cid || !center) {
    return <div className="narrow"><div className="card"><p>حسابك غير مرتبط بمركز بعد. اطلب من الإدارة ربطه بمركزك.</p></div></div>;
  }

  async function setStatus(id: string, s: AmbulanceStatus) {
    setBusy(true);
    try { await api.setAmbulanceStatus(id, s); }
    catch (e) { toast(errMsg(e), 'e'); } finally { setBusy(false); }
  }

  return (
    <div className="app wide">
      <aside className="side">
        {isAdmin && (
          <select value={cid} onChange={(e) => setParams({ c: e.target.value })} aria-label="اختر المركز">
            {centers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        )}
        <h2>{center.name}</h2>
        <Alarm requests={reqs} where="center" />
        <Kpis items={[
          ['', A.length, 'إجمالي السيارات'],
          ['g', A.filter((a) => a.status === 'AVAILABLE' && !a.awaiting_ready).length, 'جاهزة'],
          ['a', A.filter((a) => a.status === 'RESERVED').length, 'محجوزة مؤقتًا'],
          ['r', A.filter((a) => ['ASSIGNED', 'BUSY'].includes(a.status)).length, 'مشغولة'],
          ['x', A.filter((a) => ['OUT_OF_SERVICE', 'MAINTENANCE'].includes(a.status)).length, 'خارج الخدمة'],
          ['', avgAcc == null ? '—' : fmtDuration(avgAcc), 'متوسط زمن القبول'],
        ]} />

        <h3>الطلبات النشطة ({active.length})</h3>
        {!active.length && <p className="muted">لا توجد طلبات نشطة.</p>}
        {active.map((r) => {
          const amb = A.find((a) => a.id === r.ambulance_id);
          const late = r.status === 'PENDING' && (now - new Date(r.created_at).getTime()) / 1000 > (settings?.request_timeout_sec ?? 90) / 2;
          return (
            <button key={r.id} className={`req${r.status === 'PENDING' ? ' p' : ''}${focus === r.id ? ' on' : ''}`} onClick={() => setFocus(r.id)}>
              <div className="row spread"><b>{r.no}</b><ReqChip s={r.status} /></div>
              <div className="muted">{amb?.code} · {r.address || 'موقع على الخريطة'} · {fmtTime(r.created_at)}</div>
              <div className="muted">{r.for_other ? r.patient_name || 'شخص آخر' : r.contact_name} · <span dir="ltr">{r.phone}</span>{late && <b className="errt"> · متأخر</b>}</div>
            </button>
          );
        })}

        <h3>السيارات</h3>
        <div className="scroll">
          <table className="stack">
            <thead><tr><th>السيارة</th><th>الطاقم</th><th>الحالة</th><th>إجراء</th></tr></thead>
            <tbody>
              {A.map((a) => (
                <tr key={a.id}>
                  <td data-l="السيارة"><b>{a.code}</b><div className="muted">{a.plate}</div></td>
                  <td data-l="الطاقم">{a.medic_name} / {a.driver_name}</td>
                  <td data-l="الحالة"><AmbChip s={a.status} awaiting={a.awaiting_ready} /></td>
                  <td data-l="إجراء">
                    {!a.current_request_id && (
                      <select aria-label={`تغيير حالة ${a.code}`} disabled={busy}
                        value={a.awaiting_ready ? '' : a.status} onChange={(e) => setStatus(a.id, e.target.value as AmbulanceStatus)}>
                        {a.awaiting_ready && <option value="">بانتظار الجاهزية</option>}
                        {a.status === 'BUSY' && !a.awaiting_ready && <option value="BUSY">مشغولة</option>}
                        <option value="AVAILABLE">متاحة</option>
                        <option value="OUT_OF_SERVICE">خارج الخدمة</option>
                        <option value="MAINTENANCE">تحت الصيانة</option>
                      </select>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <h3>آخر الطلبات المنتهية</h3>
        <div className="scroll">
          <table className="stack">
            <thead><tr><th>الطلب</th><th>الوقت</th><th>الحالة</th><th>ملاحظة</th></tr></thead>
            <tbody>
              {done.map((r) => (
                <tr key={r.id}>
                  <td data-l="الطلب">{r.no}</td><td data-l="الوقت">{fmtTime(r.created_at)}</td>
                  <td data-l="الحالة"><ReqChip s={r.status} /></td>
                  <td data-l="ملاحظة">{r.reject_reason || r.feedback || ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </aside>
      <div className="mapw">
        <MapView center={center} zoom={14} fit={focused ? [focused, ...(A.filter((a) => a.id === focused.ambulance_id))] : undefined} fitKey={focus ?? ''}>
          <PlaceMarkers centers={[center]} hospitals={hospitals} />
          {A.map((a) => <AmbulanceMarker key={a.id} a={a} selected={focused?.ambulance_id === a.id} />)}
          {active.map((r) => <PatientMarker key={r.id} p={r} />)}
        </MapView>
      </div>
    </div>
  );
}
