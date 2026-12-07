import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { AMB_STATUS, REQ_STATUS, type Tone } from '../lib/status';
import type { AmbulanceStatus, EmergencyRequest, RequestStatus } from '../lib/types';
import { fmtTime } from '../lib/format';

export function Chip({ tone, children }: { tone: Tone; children: ReactNode }) {
  return <span className={`chip c-${tone}`}>{children}</span>;
}

export const ReqChip = ({ s }: { s: RequestStatus }) => <Chip tone={REQ_STATUS[s][1]}>{REQ_STATUS[s][0]}</Chip>;

export const AmbChip = ({ s, awaiting }: { s: AmbulanceStatus; awaiting?: boolean }) =>
  awaiting ? <Chip tone="a">بانتظار تأكيد الجاهزية</Chip> : <Chip tone={AMB_STATUS[s][1]}>{AMB_STATUS[s][0]}</Chip>;

export function Modal({ open, onClose, alarm, children, label }: {
  open: boolean; onClose?: () => void; alarm?: boolean; children: ReactNode; label: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const f = box.current?.querySelector<HTMLElement>('[autofocus],button');
    f?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && onClose) onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="modal" onClick={(e) => { if (e.target === e.currentTarget && onClose) onClose(); }}>
      <div ref={box} className={`mbox${alarm ? ' alarm' : ''}`} role="dialog" aria-modal="true" aria-label={label}>
        {children}
      </div>
    </div>
  );
}

type ToastFn = (msg: string, kind?: 'e') => void;
const ToastCtx = createContext<ToastFn>(() => {});
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<{ id: number; msg: string; kind?: 'e' }[]>([]);
  const push = useCallback<ToastFn>((msg, kind) => {
    const id = Date.now() + Math.random();
    setItems((x) => [...x, { id, msg, kind }]);
    setTimeout(() => setItems((x) => x.filter((t) => t.id !== id)), 5000);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="toasts" aria-live="polite">
        {items.map((t) => <div key={t.id} className={`toast${t.kind ? ' ' + t.kind : ''}`}>{t.msg}</div>)}
      </div>
    </ToastCtx.Provider>
  );
}

export function Timeline({ r }: { r: EmergencyRequest }) {
  const steps: RequestStatus[] = ['PENDING', 'ACCEPTED', 'ACKNOWLEDGED', 'EN_ROUTE', 'ARRIVED',
    ...(r.status_times.TRANSPORTING ? (['TRANSPORTING', 'AT_HOSPITAL'] as RequestStatus[]) : []), 'COMPLETED'];
  if (!steps.includes(r.status)) {
    // طلب انتهى برفض أو إلغاء أو انتهاء مهلة
    const done = (Object.keys(r.status_times) as RequestStatus[]);
    return (
      <ol className="tl">
        {done.map((s) => <li key={s} className="done">{REQ_STATUS[s][0]}<time>{fmtTime(r.status_times[s])}</time></li>)}
      </ol>
    );
  }
  const ci = steps.indexOf(r.status);
  return (
    <ol className="tl">
      {steps.map((s, i) => (
        <li key={s} className={i < ci || r.status === 'COMPLETED' ? 'done' : i === ci ? 'cur' : ''}>
          {REQ_STATUS[s][0]}<time>{fmtTime(r.status_times[s])}</time>
        </li>
      ))}
    </ol>
  );
}

export function Kpis({ items }: { items: [Tone | '', number | string, string][] }) {
  return (
    <div className="kpis">
      {items.map(([t, v, l]) => <div key={l} className={`kpi ${t}`}><b>{v}</b><span>{l}</span></div>)}
    </div>
  );
}

export function Loading({ text = 'جارٍ التحميل…' }: { text?: string }) {
  return <div className="loading">{text}</div>;
}
