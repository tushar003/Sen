/** Line icons from the prototype. All are decorative: the control next to them carries the label. */
const base = {
  fill: 'none',
  stroke: 'currentColor',
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
  viewBox: '0 0 24 24',
};

export const BackIcon = () => (
  <svg width="24" height="24" strokeWidth="2" {...base}><path d="M15 18l-6-6 6-6" /></svg>
);
export const NextIcon = () => (
  <svg width="24" height="24" strokeWidth="2" {...base}><path d="M9 18l6-6-6-6" /></svg>
);
export const CloseIcon = () => (
  <svg width="20" height="20" strokeWidth="2" {...base}><path d="M6 6l12 12M18 6L6 18" /></svg>
);
export const PlusIcon = () => (
  <svg width="22" height="22" strokeWidth="2.4" {...base}><path d="M12 5v14M5 12h14" /></svg>
);
export const HomeIcon = () => (
  <svg width="24" height="24" strokeWidth="2" {...base}><path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" /></svg>
);
export const ReportIcon = () => (
  <svg width="24" height="24" strokeWidth="2" {...base}><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></svg>
);
export const PeopleIcon = () => (
  <svg width="24" height="24" strokeWidth="2" {...base}>
    <circle cx="9" cy="8" r="3.5" />
    <path d="M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5" />
    <path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18.5 14.8c1.6.8 2.6 2.6 3 5.2" />
  </svg>
);
export const HistoryIcon = () => (
  <svg width="24" height="24" strokeWidth="2" {...base}><path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01" /></svg>
);
