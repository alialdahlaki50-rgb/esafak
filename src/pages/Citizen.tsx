import { useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../lib/auth';
import { useData } from '../lib/data';
import { useLiveTable, useNow } from '../lib/live';
import { api, errMsg } from '../lib/api';
import { distanceKm, nearest, DEFAULT_CENTER } from '../lib/geo';
import { fmtDate, fmtDuration, fmtKm, fmtMinutes, fmtTime } from '../lib/format';
import { isActive, REQ_STATUS } from '../lib/status';
import { beep } from '../lib/sound';
import type { Ambulance, EmergencyRequest, LatLng, RequestStatus } from '../lib/types';
import { AmbulanceMarker, MapView, PatientMarker, PlaceMarkers, ambTone } from '../maps/GoogleMap';
import { RouteLine, useRoute } from '../maps/useRoute';
import { PlaceSearch, useReverseGeocode } from '../maps/places';
import { AmbIcon } from '../components/icons';
import { AmbChip, Modal, ReqChip, Timeline, useToast } from '../components/ui';

const available = (a: Ambulance) => a.status === 'AVAILABLE' && !a.awaiting_ready;

export function Citizen() {
  const { profile } = useAuth();
  const { rows: mine } = useLiveTable<EmergencyRequest>('requests', {
    filter: profile ? { column: 'requester_id', value: profile.id } : undefined,
    orderDesc: 'created_at', limit: 50, enabled: !!profile,
  });
  const [focus, setFocus] = useState<string | null>(null);
  const current = mine.find((r) => isActive(r.status)) ?? (focus ? mine.find((r) => r.id === focus) : undefined);
  const history = mine.filter((r) => !isActive(r.status) && r.id !== current?.id);

  // تنبيه عند تغيّر حالة الطلب
  const toast = useToast();
  const seen = useRef<Record<string, RequestStatus>>({});
  useEffect(() => {
    if (!current) return;
    const prev = seen.current[current.id];
    if (prev && prev !== current.status) {
      toast('تحديث الطلب: ' + REQ_STATUS[current.status][0]);
      beep(2, 660);
    }
    seen.current[current.id] = current.status;
    if (isActive(current.status) && focus !== current.id) setFocus(current.id);
  }, [current, focus, toast]);

  return (
    <div className="app">
      {current
        ? <Tracking r={current} onNew={() => setFocus(null)} history={history} />
        : <BookForm history={history} onBooked={setFocus} />}
    </div>
  );
}

function History({ list }: { list: EmergencyRequest[] }) {
  const { ambulances } = useData();
  if (!list.length) return null;
  return (
    <>
      <h2>الطلبات السابقة</h2>
      <div className="scroll">
        <table className="stack">
          <thead><tr><th>الطلب</th><th>التاريخ</th><th>السيارة</th><th>الحالة</th></tr></thead>
          <tbody>
            {list.map((x) => (
              <tr key={x.id}>
                <td data-l="الطلب">{x.no}</td><td data-l="التاريخ">{fmtDate(x.created_at)}</td>
                <td data-l="السيارة">{ambulances.find((a) => a.id === x.ambulance_id)?.code ?? '—'}</td>
                <td data-l="الحالة"><ReqChip s={x.status} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function BookForm({ history, onBooked }: { history: EmergencyRequest[]; onBooked: (id: string) => void }) {
  const { profile } = useAuth();
  const { ambulances, centers, hospitals, centerName } = useData();
  const toast = useToast();
  const [p, setP] = useState<LatLng>(DEFAULT_CENTER);
  const [placed, setPlaced] = useState(false);
  const [pickedAddr, setPickedAddr] = useState('');
  const [tab, setTab] = useState<'center' | 'nearest'>('center');
  const [sel, setSel] = useState<string | null>(null);
  const [phone, setPhone] = useState(profile?.phone ?? '');
  const [forOther, setForOther] = useState(false);
  const [patient, setPatient] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [gpsMsg, setGpsMsg] = useState('');
  const [fitKey, setFitKey] = useState('init');
  const geoAddr = useReverseGeocode(placed ? p : null);
  const address = pickedAddr || geoAddr;

  const move = (q: LatLng, addr = '') => { setP(q); setPlaced(true); setPickedAddr(addr); setFitKey(`${q.lat},${q.lng}`); };

  function locate() {
    if (!navigator.geolocation) { setGpsMsg('جهازك لا يدعم تحديد الموقع. حدّده على الخريطة.'); return; }
    setGpsMsg('جارٍ تحديد موقعك…');
    navigator.geolocation.getCurrentPosition(
      (pos) => { move({ lat: pos.coords.latitude, lng: pos.coords.longitude }); setGpsMsg(`تم تحديد موقعك (دقة ~${Math.round(pos.coords.accuracy)} م). اسحب الدبوس لتصحيحه إن لزم.`); },
      () => setGpsMsg('تعذّر تحديد الموقع. اسمح للمتصفح بالوصول للموقع أو حدّده يدويًا على الخريطة.'),
      { enableHighAccuracy: true, timeout: 15000 },
    );
  }
  // محاولة تلقائية عند الفتح
  useEffect(() => { locate(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const cover = useMemo(() => nearest(p, centers), [p, centers]);
  const list = useMemo(() => ambulances
    .filter((a) => tab === 'nearest' || a.center_id === cover?.id)
    .map((a) => ({ a, d: distanceKm(a, p) }))
    .sort((x, y) => Number(available(y.a)) - Number(available(x.a)) || x.d - y.d), [ambulances, tab, cover, p]);
  const first = list.find((x) => available(x.a));
  const selAmb = sel ? ambulances.find((a) => a.id === sel) : undefined;
  useEffect(() => { if (selAmb && !available(selAmb)) setSel(null); }, [selAmb]);
  const route = useRoute(selAmb ?? null, selAmb ? p : null);

  async function book() {
    if (!sel || busy) return;
    if (!placed) { setErr('حدّد موقع المريض أولاً (زر «موقعي» أو انقر على الخريطة).'); return; }
    if (phone.trim().length < 5) { setErr('أدخل رقم هاتف للتواصل.'); return; }
    setErr(''); setBusy(true);
    try {
      const r = await api.book({
        ambulanceId: sel, lat: p.lat, lng: p.lng, phone: phone.trim(), contactName: profile?.full_name ?? undefined,
        address, forOther, patientName: forOther ? patient : undefined, note, choice: tab,
      });
      toast('تم إرسال الطلب، بانتظار الموافقة');
      setSel(null);
      onBooked(r.id);
    } catch (e) {
      setErr(errMsg(e));
      setSel(null);
    } finally { setBusy(false); }
  }

  return (
    <>
      <aside className="side">
        <h2>طلب سيارة إسعاف</h2>
        <div className="card">
          <h3>١. موقع المريض</h3>
          <div className="row"><button className="bg" onClick={locate}>📍 موقعي الحالي</button></div>
          {gpsMsg && <p className="muted">{gpsMsg}</p>}
          <PlaceSearch onPick={(q, a) => move(q, a)} />
          <p className="muted">أو انقر على الخريطة / اسحب الدبوس الأحمر.</p>
          <p><b>{placed ? address : 'لم يُحدَّد الموقع بعد'}</b></p>
          <label className="check"><input type="checkbox" checked={forOther} onChange={(e) => setForOther(e.target.checked)} /> الطلب لشخص آخر</label>
          {forOther && <><label htmlFor="fpn">اسم المريض</label><input id="fpn" maxLength={80} value={patient} onChange={(e) => setPatient(e.target.value)} /></>}
          <label htmlFor="fph">رقم هاتف للتواصل</label>
          <input id="fph" inputMode="tel" dir="ltr" maxLength={20} value={phone} onChange={(e) => setPhone(e.target.value)} />
          <label htmlFor="fn">وصف موجز للحالة (اختياري)</label>
          <textarea id="fn" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder="مثال: كبير سن، صعوبة تنفس" />
        </div>
        <div className="card">
          <h3>٢. اختيار السيارة</h3>
          <div className="tabs" role="tablist">
            <button className={tab === 'center' ? 'on' : ''} onClick={() => setTab('center')}>سيارات المركز المختص</button>
            <button className={tab === 'nearest' ? 'on' : ''} onClick={() => setTab('nearest')}>الأقرب من كل المراكز</button>
          </div>
          <p className="muted">{tab === 'center' ? `المركز المختص بموقعك: ${cover?.name ?? '—'}` : 'مرتبة حسب القرب من الموقع.'}</p>
          {list.map((x) => (
            <button key={x.a.id} className={`amb${sel === x.a.id ? ' on' : ''}`} disabled={!available(x.a)}
              aria-pressed={sel === x.a.id} onClick={() => setSel(x.a.id)}>
              <span className={`ic st-${ambTone(x.a)}`}><AmbIcon /></span>
              <span className="nm">{x.a.code}{x === first && <span className="fast">الأقرب</span>}</span>
              <span className="ds">{fmtKm(x.d)}</span>
              <span className="muted">{centerName(x.a.center_id)}</span>
              <span className="ds"><AmbChip s={x.a.status} awaiting={x.a.awaiting_ready} /></span>
            </button>
          ))}
          {!list.some((x) => available(x.a)) && <p className="err">لا توجد سيارة متاحة الآن في هذا الخيار. جرّب الخيار الآخر أو اتصل بـ 122.</p>}
        </div>
        {selAmb && (
          <p className="muted">
            السيارة المختارة: <b>{selAmb.code}</b> من {centerName(selAmb.center_id)}
            {route && <> · الوصول المتوقع ~<b>{fmtMinutes(route.durationSec)}</b> ({fmtKm(route.distanceKm)}{route.source === 'estimate' ? '، تقديري' : ''})</>}
          </p>
        )}
        <button className="br big" disabled={!selAmb || busy} onClick={book}>{busy ? 'جارٍ الإرسال…' : 'تأكيد طلب الإسعاف'}</button>
        {err && <p className="err">{err}</p>}
        <History list={history} />
      </aside>
      <div className="mapw">
        <MapView onMapClick={(q) => move(q)} fit={placed ? [p] : undefined} fitKey={fitKey}>
          <PlaceMarkers centers={centers} hospitals={hospitals} />
          {ambulances.map((a) => (
            <AmbulanceMarker key={a.id} a={a} selected={a.id === sel} centerName={centerName(a.center_id)}
              onClick={available(a) ? () => setSel(a.id) : undefined} />
          ))}
          <PatientMarker p={p} draggable onMove={(q) => { setP(q); setPlaced(true); setPickedAddr(''); }} />
          {route && <RouteLine path={route.path} dashed />}
        </MapView>
      </div>
    </>
  );
}

function Tracking({ r, onNew, history }: { r: EmergencyRequest; onNew: () => void; history: EmergencyRequest[] }) {
  const { ambulances, hospitals, centerName, settings } = useData();
  const toast = useToast();
  const now = useNow();
  const a = ambulances.find((x) => x.id === r.ambulance_id);
  const hosp = hospitals.find((h) => h.id === r.hospital_id);
  const goingToPatient = ['ACCEPTED', 'ACKNOWLEDGED', 'EN_ROUTE'].includes(r.status);
  const target = goingToPatient ? r : r.status === 'TRANSPORTING' ? hosp : undefined;
  const route = useRoute(a && target ? a : null, target ?? null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [fb, setFb] = useState('');
  const [busy, setBusy] = useState(false);
  const near = useRef(false);
  const fin = !isActive(r.status);
  const timeout = settings?.request_timeout_sec ?? 90;
  const waited = (now - new Date(r.created_at).getTime()) / 1000;

  useEffect(() => {
    if (r.status === 'EN_ROUTE' && a && distanceKm(a, r) < 0.3 && !near.current) {
      near.current = true; toast('سيارة الإسعاف تقترب من موقعك'); beep(3, 990);
    }
  }, [a, r, toast]);

  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    try { await fn(); } catch (e) { toast(errMsg(e), 'e'); } finally { setBusy(false); }
  }

  return (
    <>
      <aside className="side">
        <h2>طلبك الحالي</h2>
        <div className="card">
          <div className="row spread"><b>{r.no}</b><ReqChip s={r.status} /></div>
          {r.status === 'PENDING' && (
            <>
              <p>تم إرسال الطلب إلى المركز وشاشة السيارة. {r.seen_center_at || r.seen_crew_at
                ? <b>تم استلام الإنذار{r.seen_center_at ? ' في المركز' : ''}{r.seen_crew_at ? ' وفي السيارة' : ''}.</b>
                : 'بانتظار استلام الإنذار…'}</p>
              <p className="muted">بانتظار الموافقة: {fmtDuration(waited)} من {fmtDuration(timeout)}. إذا انتهت المهلة تُحرَّر السيارة ويمكنك اختيار غيرها.</p>
            </>
          )}
          {r.status === 'ACCEPTED' && r.accepted_by_label && <p>قُبل الطلب من: <b>{r.accepted_by_label}</b></p>}
          {r.status === 'REJECTED' && <p className="err">رُفض الطلب{r.reject_reason ? ': ' + r.reject_reason : ''}. اطلب سيارة أخرى أو اتصل بـ 122.</p>}
          {r.status === 'EXPIRED' && <p className="err">انتهت مهلة الاستجابة دون تأكيد. اطلب سيارة بديلة أو اتصل بـ 122 فورًا.</p>}
          {route && (goingToPatient || r.status === 'TRANSPORTING') && (
            <p>{r.status === 'TRANSPORTING' ? `جارٍ النقل إلى ${hosp?.name ?? 'المستشفى'}` : 'السيارة في الطريق إليك'}:
              {' '}الوصول المتوقع خلال <b>{fmtMinutes(route.durationSec)}</b> ({fmtKm(route.distanceKm)}{route.source === 'estimate' ? '، تقديري' : ''}).</p>
          )}
          <Timeline r={r} />
          <dl className="kv">
            <dt>السيارة</dt><dd>{a?.code ?? '—'}{a?.plate ? ' · ' + a.plate : ''}</dd>
            <dt>المركز</dt><dd>{centerName(r.center_id)}</dd>
            <dt>الطاقم</dt><dd>{a?.medic_name ?? '—'} / {a?.driver_name ?? '—'}</dd>
            <dt>الموقع</dt><dd>{r.address || `${r.lat.toFixed(5)}, ${r.lng.toFixed(5)}`}</dd>
            <dt>وقت الإرسال</dt><dd>{fmtTime(r.created_at)}</dd>
            <dt>آخر موقع للسيارة</dt><dd>{fmtTime(a?.location_updated_at ?? a?.updated_at)}</dd>
          </dl>
          {['PENDING', 'ACCEPTED', 'ACKNOWLEDGED'].includes(r.status) && (
            <button className="bo big" disabled={busy} onClick={() => setConfirmCancel(true)}>إلغاء الطلب</button>
          )}
          {r.status === 'COMPLETED' && (r.feedback
            ? <p className="muted">شكرًا، تم حفظ ملاحظتك.</p>
            : <>
                <label htmlFor="fb">ملاحظة أو شكوى حول المهمة (اختياري)</label>
                <textarea id="fb" maxLength={500} value={fb} onChange={(e) => setFb(e.target.value)} />
                <button className="bo big" disabled={busy || !fb.trim()} onClick={() => run(() => api.feedback(r.id, fb))}>إرسال الملاحظة</button>
              </>)}
          {fin && <button className="bg big" onClick={onNew}>طلب جديد</button>}
        </div>
        <History list={history} />
      </aside>
      <div className="mapw">
        <MapView fit={a ? [r, a] : [r]} fitKey={r.id + r.status}>
          <PatientMarker p={r} />
          {a && <AmbulanceMarker a={a} selected />}
          {hosp && r.status === 'TRANSPORTING' && <PlaceMarkers centers={[]} hospitals={[hosp]} />}
          {route && !fin && <RouteLine path={route.path} />}
        </MapView>
      </div>
      <Modal open={confirmCancel} onClose={() => setConfirmCancel(false)} label="إلغاء الطلب">
        <h2>إلغاء الطلب؟</h2>
        <p>ستُحرَّر السيارة لطلبات أخرى.</p>
        <div className="row">
          <button className="br" onClick={() => { setConfirmCancel(false); void run(() => api.advance(r.id, 'CANCELLED', 'ألغاه المواطن')); }}>نعم، إلغاء</button>
          <button className="bo" onClick={() => setConfirmCancel(false)}>رجوع</button>
        </div>
      </Modal>
    </>
  );
}
