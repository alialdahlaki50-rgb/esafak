import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useData } from '../lib/data';
import { useInterval, useLiveTable, useNow } from '../lib/live';
import { adminWrite, api, errMsg } from '../lib/api';
import { supabase } from '../lib/supabase';
import { fmtDate, fmtDuration, fmtTime } from '../lib/format';
import { ACTIVE, isActive, REQ_STATUS, ROLE_LABEL } from '../lib/status';
import type { Ambulance, EmergencyRequest, LatLng, Profile, Role } from '../lib/types';
import { AmbulanceMarker, MapView, PatientMarker, PlaceMarkers } from '../maps/GoogleMap';
import { AmbChip, Kpis, ReqChip, useToast } from '../components/ui';

type Tab = 'overview' | 'requests' | 'ambulances' | 'places' | 'users' | 'settings';
const TABS: [Tab, string][] = [
  ['overview', 'نظرة عامة'], ['requests', 'الطلبات'], ['ambulances', 'السيارات'],
  ['places', 'المراكز والمستشفيات'], ['users', 'المستخدمون'], ['settings', 'الإعدادات'],
];

export function AdminPage() {
  const [tab, setTab] = useState<Tab>('overview');
  const { rows: reqs } = useLiveTable<EmergencyRequest>('requests', { orderDesc: 'created_at', limit: 500 });
  useInterval(() => { api.expireStale().catch(() => {}); }, 15000);
  return (
    <div className="admin">
      <nav className="tabs admintabs" role="tablist">
        {TABS.map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}
      </nav>
      {tab === 'overview' && <Overview reqs={reqs} />}
      {tab === 'requests' && <Requests reqs={reqs} />}
      {tab === 'ambulances' && <Ambulances />}
      {tab === 'places' && <Places />}
      {tab === 'users' && <Users />}
      {tab === 'settings' && <SettingsTab />}
    </div>
  );
}

function Overview({ reqs }: { reqs: EmergencyRequest[] }) {
  const { ambulances, centers, hospitals, centerName, settings } = useData();
  const now = useNow();
  const timeout = settings?.request_timeout_sec ?? 90;
  const active = reqs.filter((r) => isActive(r.status));
  const escalated = active.filter((r) => r.status === 'PENDING' && (now - new Date(r.created_at).getTime()) / 1000 > timeout / 2);
  const today = reqs.filter((r) => new Date(r.created_at).toDateString() === new Date().toDateString());
  const acc = today.filter((r) => r.status_times.ACCEPTED)
    .map((r) => (new Date(r.status_times.ACCEPTED!).getTime() - new Date(r.created_at).getTime()) / 1000);
  const arr = today.filter((r) => r.status_times.ARRIVED && r.status_times.EN_ROUTE)
    .map((r) => (new Date(r.status_times.ARRIVED!).getTime() - new Date(r.created_at).getTime()) / 1000);
  const avg = (x: number[]) => (x.length ? fmtDuration(x.reduce((s, v) => s + v, 0) / x.length) : '—');
  return (
    <div className="adm">
      <div>
        <Kpis items={[
          ['g', ambulances.filter((a) => a.status === 'AVAILABLE' && !a.awaiting_ready).length, 'سيارات متاحة'],
          ['r', ambulances.filter((a) => ['ASSIGNED', 'BUSY'].includes(a.status)).length, 'في مهمة'],
          ['a', active.length, 'طلبات نشطة'],
          ['r', escalated.length, 'طلبات مصعّدة'],
          ['', today.length, 'طلبات اليوم'],
          ['', avg(acc), 'متوسط زمن القبول'],
          ['', avg(arr), 'متوسط زمن الوصول'],
          ['x', today.filter((r) => ['REJECTED', 'EXPIRED'].includes(r.status)).length, 'مرفوضة/منتهية اليوم'],
        ]} />
        {escalated.length > 0 && (
          <div className="card" style={{ borderColor: 'var(--r)' }}>
            <h3 style={{ color: 'var(--r)' }}>طلبات تجاوزت نصف المهلة دون رد</h3>
            {escalated.map((r) => (
              <div key={r.id} className="row spread">
                <span><b>{r.no}</b> · {centerName(r.center_id)} · <span dir="ltr">{r.phone}</span></span>
                <span>{fmtDuration((now - new Date(r.created_at).getTime()) / 1000)}</span>
                <AdminAccept r={r} />
              </div>
            ))}
          </div>
        )}
        <h3>المراكز</h3>
        <table className="stack">
          <thead><tr><th>المركز</th><th>متاحة</th><th>مشغولة</th><th>طلبات نشطة</th><th></th></tr></thead>
          <tbody>
            {centers.map((c) => {
              const A = ambulances.filter((a) => a.center_id === c.id);
              return (
                <tr key={c.id}>
                  <td data-l="المركز">{c.name}</td>
                  <td data-l="متاحة">{A.filter((a) => a.status === 'AVAILABLE' && !a.awaiting_ready).length}</td>
                  <td data-l="مشغولة">{A.filter((a) => ['ASSIGNED', 'BUSY', 'RESERVED'].includes(a.status)).length}</td>
                  <td data-l="طلبات نشطة">{active.filter((r) => r.center_id === c.id).length}</td>
                  <td><Link to={`/center?c=${c.id}`}>فتح لوحة المركز</Link></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="mapw tall">
        <MapView fit={ambulances.length ? ambulances : undefined} fitKey={String(ambulances.length)}>
          <PlaceMarkers centers={centers} hospitals={hospitals} />
          {ambulances.map((a) => <AmbulanceMarker key={a.id} a={a} centerName={centerName(a.center_id)} />)}
          {active.map((r) => <PatientMarker key={r.id} p={r} />)}
        </MapView>
      </div>
    </div>
  );
}

function AdminAccept({ r }: { r: EmergencyRequest }) {
  const toast = useToast();
  return (
    <button className="mini bg" onClick={() => api.advance(r.id, 'ACCEPTED').then(() => toast('تم القبول من الإدارة')).catch((e) => toast(errMsg(e), 'e'))}>
      قبول من الإدارة
    </button>
  );
}

function Requests({ reqs }: { reqs: EmergencyRequest[] }) {
  const { centerName, ambulances } = useData();
  const toast = useToast();
  const [f, setF] = useState<'all' | 'active' | string>('active');
  const list = reqs.filter((r) => f === 'all' || (f === 'active' ? isActive(r.status) : r.status === f));
  const csv = () => {
    const rows = [['رقم', 'التاريخ', 'المركز', 'السيارة', 'الحالة', 'الهاتف', 'العنوان', 'سبب الرفض', 'ملاحظة'],
      ...list.map((r) => [r.no, r.created_at, centerName(r.center_id), ambulances.find((a) => a.id === r.ambulance_id)?.code ?? '',
        REQ_STATUS[r.status][0], r.phone, r.address ?? '', r.reject_reason ?? '', r.feedback ?? ''])];
    const blob = new Blob(['﻿' + rows.map((x) => x.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n')], { type: 'text/csv' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'esafak-requests.csv'; a.click();
  };
  return (
    <div>
      <div className="row">
        <select value={f} onChange={(e) => setF(e.target.value)} aria-label="تصفية">
          <option value="active">النشطة</option><option value="all">الكل</option>
          {Object.entries(REQ_STATUS).map(([k, v]) => <option key={k} value={k}>{v[0]}</option>)}
        </select>
        <button className="bo" onClick={csv}>تصدير CSV</button>
      </div>
      <div className="scroll">
        <table className="stack">
          <thead><tr><th>الطلب</th><th>التاريخ</th><th>المركز</th><th>السيارة</th><th>الحالة</th><th>الهاتف</th><th>تفاصيل</th><th></th></tr></thead>
          <tbody>
            {list.map((r) => (
              <tr key={r.id}>
                <td data-l="الطلب">{r.no}</td><td data-l="التاريخ">{fmtDate(r.created_at)}</td>
                <td data-l="المركز">{centerName(r.center_id)}</td>
                <td data-l="السيارة">{ambulances.find((a) => a.id === r.ambulance_id)?.code}</td>
                <td data-l="الحالة"><ReqChip s={r.status} /></td>
                <td data-l="الهاتف" dir="ltr">{r.phone}</td>
                <td data-l="تفاصيل">{r.accepted_by_label || r.reject_reason || r.feedback || ''}</td>
                <td>{ACTIVE.slice(0, 3).includes(r.status) && (
                  <button className="mini bo" onClick={() => api.advance(r.id, 'CANCELLED', 'ألغته الإدارة').catch((e) => toast(errMsg(e), 'e'))}>إلغاء</button>
                )}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const emptyAmb = { code: '', plate: '', center_id: '', medic_name: '', driver_name: '', kind: 'إسعاف أساسي' };

function Ambulances() {
  const { ambulances, centers, centerName } = useData();
  const toast = useToast();
  const [edit, setEdit] = useState<Partial<Ambulance> & typeof emptyAmb | null>(null);

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!edit) return;
    const c = centers.find((x) => x.id === edit.center_id);
    if (!c) { toast('اختر المركز', 'e'); return; }
    const row = { code: edit.code.trim(), plate: edit.plate || null, center_id: edit.center_id, kind: edit.kind,
      medic_name: edit.medic_name || null, driver_name: edit.driver_name || null };
    try {
      if (edit.id) await adminWrite(supabase.from('ambulances').update(row).eq('id', edit.id));
      else await adminWrite(supabase.from('ambulances').insert({ ...row, lat: c.lat, lng: c.lng }));
      toast('تم الحفظ'); setEdit(null);
    } catch (err) { toast(errMsg(err), 'e'); }
  }
  async function remove(a: Ambulance) {
    if (!confirm(`حذف السيارة ${a.code}؟ لا يمكن حذف سيارة لها طلبات سابقة؛ اجعلها «خارج الخدمة» بدلاً من ذلك.`)) return;
    try { await adminWrite(supabase.from('ambulances').delete().eq('id', a.id)); } catch { toast('تعذّر الحذف: للسيارة طلبات مسجلة. اجعلها خارج الخدمة.', 'e'); }
  }

  return (
    <div>
      <button className="bg" onClick={() => setEdit({ ...emptyAmb, center_id: centers[0]?.id ?? '' })}>+ إضافة سيارة</button>
      {edit && (
        <form className="card" onSubmit={save}>
          <h3>{edit.id ? `تعديل ${edit.code}` : 'سيارة جديدة'}</h3>
          <div className="grid2">
            <div><label>الرمز</label><input required maxLength={20} value={edit.code} onChange={(e) => setEdit({ ...edit, code: e.target.value })} /></div>
            <div><label>رقم اللوحة</label><input value={edit.plate ?? ''} onChange={(e) => setEdit({ ...edit, plate: e.target.value })} /></div>
            <div><label>المركز</label><select value={edit.center_id} onChange={(e) => setEdit({ ...edit, center_id: e.target.value })}>{centers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
            <div><label>النوع</label><input value={edit.kind} onChange={(e) => setEdit({ ...edit, kind: e.target.value })} /></div>
            <div><label>المسعف</label><input value={edit.medic_name ?? ''} onChange={(e) => setEdit({ ...edit, medic_name: e.target.value })} /></div>
            <div><label>السائق</label><input value={edit.driver_name ?? ''} onChange={(e) => setEdit({ ...edit, driver_name: e.target.value })} /></div>
          </div>
          <div className="row"><button className="bg">حفظ</button><button type="button" className="bo" onClick={() => setEdit(null)}>إلغاء</button></div>
        </form>
      )}
      <div className="scroll">
        <table className="stack">
          <thead><tr><th>السيارة</th><th>المركز</th><th>الطاقم</th><th>الحالة</th><th>آخر موقع</th><th></th></tr></thead>
          <tbody>
            {ambulances.map((a) => (
              <tr key={a.id}>
                <td data-l="السيارة"><b>{a.code}</b> <span className="muted">{a.plate}</span></td>
                <td data-l="المركز">{centerName(a.center_id)}</td>
                <td data-l="الطاقم">{a.medic_name} / {a.driver_name}</td>
                <td data-l="الحالة"><AmbChip s={a.status} awaiting={a.awaiting_ready} /></td>
                <td data-l="آخر موقع">{fmtTime(a.location_updated_at)}</td>
                <td>
                  <button className="mini bo" onClick={() => setEdit({ ...a, plate: a.plate ?? '', medic_name: a.medic_name ?? '', driver_name: a.driver_name ?? '' })}>تعديل</button>{' '}
                  <Link to={`/crew?a=${a.id}`}>شاشة السيارة</Link>{' '}
                  <button className="mini bo" onClick={() => remove(a)}>حذف</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Places() {
  const { centers, hospitals } = useData();
  const toast = useToast();
  const [kind, setKind] = useState<'centers' | 'hospitals'>('centers');
  const [name, setName] = useState('');
  const [pt, setPt] = useState<LatLng | null>(null);

  async function add(e: FormEvent) {
    e.preventDefault();
    if (!pt) { toast('انقر على الخريطة لتحديد الموقع', 'e'); return; }
    try {
      await adminWrite(supabase.from(kind).insert({ name: name.trim(), lat: pt.lat, lng: pt.lng }));
      toast('تمت الإضافة'); setName(''); setPt(null);
    } catch (err) { toast(errMsg(err), 'e'); }
  }
  async function toggle(table: 'centers' | 'hospitals', id: string, active: boolean) {
    try { await adminWrite(supabase.from(table).update({ active }).eq('id', id)); } catch (err) { toast(errMsg(err), 'e'); }
  }
  return (
    <div className="adm">
      <div>
        <form className="card" onSubmit={add}>
          <h3>إضافة موقع</h3>
          <div className="tabs">
            <button type="button" className={kind === 'centers' ? 'on' : ''} onClick={() => setKind('centers')}>مركز إسعاف</button>
            <button type="button" className={kind === 'hospitals' ? 'on' : ''} onClick={() => setKind('hospitals')}>مستشفى</button>
          </div>
          <label>الاسم</label><input required minLength={2} maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
          <p className="muted">{pt ? `الموقع: ${pt.lat.toFixed(5)}, ${pt.lng.toFixed(5)}` : 'انقر على الخريطة لتحديد الموقع.'}</p>
          <button className="bg">إضافة</button>
        </form>
        <h3>المراكز</h3>
        {centers.map((c) => <div key={c.id} className="row spread"><span>{c.name}</span><button className="mini bo" onClick={() => toggle('centers', c.id, false)}>تعطيل</button></div>)}
        <h3>المستشفيات</h3>
        {hospitals.map((h) => <div key={h.id} className="row spread"><span>{h.name}</span><button className="mini bo" onClick={() => toggle('hospitals', h.id, false)}>تعطيل</button></div>)}
      </div>
      <div className="mapw tall">
        <MapView onMapClick={setPt} legend={false}>
          <PlaceMarkers centers={centers} hospitals={hospitals} />
          {pt && <PatientMarker p={pt} draggable onMove={setPt} />}
        </MapView>
      </div>
    </div>
  );
}

function Users() {
  const { centers, ambulances } = useData();
  const toast = useToast();
  const [q, setQ] = useState('');
  const [users, setUsers] = useState<Profile[]>([]);
  const load = useMemo(() => async (term: string) => {
    let query = supabase.from('profiles').select('*').order('created_at', { ascending: false }).limit(100);
    const t = term.trim().replace(/[%,()]/g, '');
    if (t) query = query.or(`email.ilike.%${t}%,phone.ilike.%${t}%,full_name.ilike.%${t}%`);
    const { data } = await query;
    setUsers((data as Profile[]) ?? []);
  }, []);
  useEffect(() => { const t = setTimeout(() => void load(q), 300); return () => clearTimeout(t); }, [q, load]);

  async function update(u: Profile, patch: Partial<Profile>) {
    const next = { ...u, ...patch };
    if (next.role !== 'center_staff') next.center_id = null;
    if (next.role !== 'crew') next.ambulance_id = null;
    try {
      await adminWrite(supabase.from('profiles').update({ role: next.role, center_id: next.center_id, ambulance_id: next.ambulance_id }).eq('id', u.id));
      setUsers((x) => x.map((y) => (y.id === u.id ? next : y)));
      toast('تم تحديث الدور');
    } catch (e) { toast(errMsg(e), 'e'); }
  }

  return (
    <div>
      <p className="muted">يسجّل الموظف أو المسعف دخوله أولاً في المنصة، ثم ابحث عنه هنا وعيّن دوره.</p>
      <input placeholder="ابحث بالبريد أو الهاتف أو الاسم" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="scroll">
        <table className="stack">
          <thead><tr><th>المستخدم</th><th>الدور</th><th>المركز / السيارة</th></tr></thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <td data-l="المستخدم"><b>{u.full_name || '—'}</b><div className="muted" dir="ltr">{u.email || u.phone}</div></td>
                <td data-l="الدور">
                  <select value={u.role} onChange={(e) => update(u, { role: e.target.value as Role })}>
                    {(Object.keys(ROLE_LABEL) as Role[]).map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
                  </select>
                </td>
                <td data-l="الربط">
                  {u.role === 'center_staff' && (
                    <select value={u.center_id ?? ''} onChange={(e) => update(u, { center_id: e.target.value || null })}>
                      <option value="">اختر المركز</option>
                      {centers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  )}
                  {u.role === 'crew' && (
                    <select value={u.ambulance_id ?? ''} onChange={(e) => update(u, { ambulance_id: e.target.value || null })}>
                      <option value="">اختر السيارة</option>
                      {ambulances.map((a) => <option key={a.id} value={a.id}>{a.code}</option>)}
                    </select>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function SettingsTab() {
  const { settings } = useData();
  const toast = useToast();
  const [t, setT] = useState(settings?.request_timeout_sec ?? 90);
  useEffect(() => { if (settings) setT(settings.request_timeout_sec); }, [settings]);
  async function save(e: FormEvent) {
    e.preventDefault();
    try { await adminWrite(supabase.from('settings').update({ request_timeout_sec: t, updated_at: new Date().toISOString() }).eq('id', 1)); toast('تم الحفظ'); }
    catch (err) { toast(errMsg(err), 'e'); }
  }
  return (
    <form className="card narrow" onSubmit={save}>
      <h3>مهلة الاستجابة للطلب</h3>
      <p className="muted">إذا لم يُقبل الطلب خلال هذه المدة يُلغى تلقائيًا وتُحرَّر السيارة ويُطلب من المواطن اختيار بديل. يُصعَّد الطلب للإدارة بعد نصف المهلة.</p>
      <label htmlFor="to">المهلة بالثواني (30 – 900)</label>
      <input id="to" type="number" min={30} max={900} value={t} onChange={(e) => setT(Number(e.target.value))} />
      <button className="bg big">حفظ</button>
    </form>
  );
}
