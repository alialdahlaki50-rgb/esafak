import { useEffect, useRef, useState } from 'react';
import { api, errMsg } from '../lib/api';
import { useData } from '../lib/data';
import { useInterval } from '../lib/live';
import { distanceKm, roughEtaSec } from '../lib/geo';
import { fmtKm, fmtMinutes, fmtTime } from '../lib/format';
import { REJECT_REASONS, REQ_STATUS } from '../lib/status';
import { beep, soundReady, unlockSound } from '../lib/sound';
import type { EmergencyRequest } from '../lib/types';
import { Modal, useToast } from './ui';

/** إنذار الطلب الجديد في المركز وفي شاشة السيارة. أول قبول فقط يُسجَّل (تضمنه قاعدة البيانات). */
export function Alarm({ requests, where }: { requests: EmergencyRequest[]; where: 'center' | 'crew' }) {
  const { ambulances } = useData();
  const toast = useToast();
  const pending = requests.filter((r) => r.status === 'PENDING').sort((a, b) => a.created_at.localeCompare(b.created_at));
  const [shown, setShown] = useState<string | null>(null);
  const [muted, setMuted] = useState<Record<string, boolean>>({});
  const [reason, setReason] = useState(REJECT_REASONS[0]);
  const [busy, setBusy] = useState(false);
  const marked = useRef(new Set<string>());
  const mine = useRef(new Set<string>());

  const cur = shown ? requests.find((r) => r.id === shown) : undefined;

  // فتح أقدم طلب معلّق تلقائيًا
  useEffect(() => {
    if (!shown && pending.length) setShown(pending[0].id);
  }, [shown, pending]);

  // إذا تعامل طرف آخر مع الطلب أثناء عرضه
  useEffect(() => {
    if (cur && cur.status !== 'PENDING') {
      if (!mine.current.has(cur.id)) toast(`الطلب ${cur.no}: ${REQ_STATUS[cur.status][0]}${cur.accepted_by_label ? ' – ' + cur.accepted_by_label : ''}`);
      setShown(null);
    }
  }, [cur, toast]);

  // تسجيل استلام الإنذار
  useEffect(() => {
    if (cur && cur.status === 'PENDING' && !marked.current.has(cur.id)) {
      marked.current.add(cur.id);
      api.markSeen(cur.id).catch(() => {});
    }
  }, [cur]);

  useInterval(() => { if (cur && cur.status === 'PENDING' && !muted[cur.id]) beep(4); }, 2600, !!cur);

  async function act(to: 'ACCEPTED' | 'REJECTED') {
    if (!cur) return;
    setBusy(true);
    mine.current.add(cur.id);
    try {
      await api.advance(cur.id, to, to === 'REJECTED' ? reason : undefined);
      toast(to === 'ACCEPTED' ? `تم قبول الطلب ${cur.no}` : `تم رفض الطلب ${cur.no}`);
      setShown(null);
    } catch (e) {
      toast(errMsg(e), 'e');
      setShown(null);
      mine.current.add(cur.id);
    } finally { setBusy(false); }
  }

  const amb = cur ? ambulances.find((a) => a.id === cur.ambulance_id) : undefined;
  const d = cur && amb ? distanceKm(amb, cur) : 0;

  return (
    <>
      {!soundReady() && (
        <button className="mini bo" onClick={unlockSound}>🔔 تفعيل الإنذار الصوتي</button>
      )}
      {pending.length > 0 && !cur && (
        <button className="br big" onClick={() => setShown(pending[0].id)}>طلبات بانتظار الرد: {pending.length}</button>
      )}
      <Modal open={!!cur} alarm label="طلب إسعاف طارئ" onClose={() => cur && setMuted((m) => ({ ...m, [cur.id]: true }))}>
        {cur && (
          <>
            <h2 style={{ color: 'var(--r)' }}>طلب إسعاف طارئ</h2>
            <dl className="kv">
              <dt>رقم الطلب</dt><dd><b>{cur.no}</b> · {fmtTime(cur.created_at)}</dd>
              <dt>الموقع</dt><dd>{cur.address || `${cur.lat.toFixed(5)}, ${cur.lng.toFixed(5)}`}</dd>
              <dt>السيارة المطلوبة</dt><dd>{amb?.code ?? '—'}</dd>
              <dt>المسافة</dt><dd>{fmtKm(d * 1.35)} · ~{fmtMinutes(roughEtaSec(d))} (تقديري)</dd>
              <dt>المريض</dt><dd>{cur.for_other ? cur.patient_name || 'شخص آخر' : cur.contact_name}</dd>
              <dt>الهاتف</dt><dd><a href={`tel:${cur.phone}`} dir="ltr">{cur.phone}</a></dd>
              {cur.note && <><dt>الوصف</dt><dd>{cur.note}</dd></>}
            </dl>
            <p className="muted">الإنذار نفسه ظاهر في {where === 'crew' ? 'المركز' : 'شاشة السيارة'}؛ أول قبول فقط يُسجَّل.</p>
            <button className="bg big" disabled={busy} onClick={() => act('ACCEPTED')} autoFocus>قبول الطلب</button>
            <label htmlFor="rr">سبب الرفض</label>
            <select id="rr" value={reason} onChange={(e) => setReason(e.target.value)}>
              {REJECT_REASONS.map((x) => <option key={x}>{x}</option>)}
            </select>
            <button className="bo big" disabled={busy} onClick={() => act('REJECTED')}>رفض بسبب موثّق</button>
            <div className="row" style={{ marginTop: 10 }}>
              <button className="mini" onClick={() => setMuted((m) => ({ ...m, [cur.id]: true }))}>إيقاف الصوت (لا يعني القبول)</button>
              {pending.length > 1 && <span className="muted">+{pending.length - 1} طلبات أخرى بالانتظار</span>}
            </div>
          </>
        )}
      </Modal>
    </>
  );
}
