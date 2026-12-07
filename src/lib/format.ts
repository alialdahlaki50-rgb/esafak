const locale = 'ar-u-nu-latn';

export const fmtTime = (t?: string | number | null) =>
  t ? new Date(t).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' }) : '—';

export const fmtDate = (t?: string | number | null) =>
  t ? new Date(t).toLocaleString(locale, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';

export const fmtDuration = (sec?: number | null) => {
  if (sec == null || Number.isNaN(sec)) return '—';
  const s = Math.max(0, Math.round(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

export const fmtKm = (km: number) => (km < 1 ? `${Math.round(km * 1000)} م` : `${km.toFixed(1)} كم`);

export const fmtMinutes = (sec: number) => `${Math.max(1, Math.round(sec / 60))} د`;
