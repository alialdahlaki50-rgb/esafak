export const AmbIcon = ({ w = 34, h = 20 }: { w?: number; h?: number }) => (
  <svg viewBox="0 0 40 24" width={w} height={h} aria-hidden="true">
    <rect x="1" y="5" width="25" height="15" rx="2" fill="#fff" stroke="currentColor" strokeWidth="2" />
    <path d="M26 9h7l5 6v5H26z" fill="#fff" stroke="currentColor" strokeWidth="2" />
    <path d="M11.5 8h4v2.5h2.5v4h-2.5v2.5h-4v-2.5H9v-4h2.5z" fill="currentColor" />
    <rect x="9" y="2" width="9" height="3" rx="1" fill="currentColor" />
    <circle cx="9" cy="21" r="2.6" fill="#fff" stroke="currentColor" strokeWidth="2" />
    <circle cx="31" cy="21" r="2.6" fill="#fff" stroke="currentColor" strokeWidth="2" />
  </svg>
);

export const PinIcon = () => (
  <svg viewBox="0 0 24 34" width="30" height="42" aria-hidden="true">
    <path d="M12 1C6 1 1 6 1 12c0 8 11 21 11 21s11-13 11-21C23 6 18 1 12 1z" fill="currentColor" stroke="#fff" strokeWidth="2" />
    <circle cx="12" cy="12" r="4.5" fill="#fff" />
  </svg>
);

export const Logo = () => (
  <svg width="34" height="22" viewBox="0 0 40 24" aria-hidden="true">
    <rect x="1" y="5" width="25" height="15" rx="2" fill="none" stroke="currentColor" strokeWidth="2" />
    <path d="M26 9h7l5 6v5H26z" fill="none" stroke="currentColor" strokeWidth="2" />
    <path d="M11.5 8h4v2.5h2.5v4h-2.5v2.5h-4v-2.5H9v-4h2.5z" fill="currentColor" />
  </svg>
);
