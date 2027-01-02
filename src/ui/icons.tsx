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
/** Sen's tab: a speech bubble with three dots. */
export const ChatIcon = () => (
  <svg width="24" height="24" strokeWidth="2" {...base}>
    <path d="M5.5 3h13A2.5 2.5 0 0 1 21 5.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-4.5 4v-4A2.5 2.5 0 0 1 3 13.5v-8A2.5 2.5 0 0 1 5.5 3z" />
    <path d="M8 9.5h.01M12 9.5h.01M16 9.5h.01" strokeWidth="2.6" />
  </svg>
);
/** Attach a screenshot: a picture. */
export const PictureIcon = () => (
  <svg width="24" height="24" strokeWidth="2" {...base}>
    <rect x="3" y="4" width="18" height="16" rx="2.5" />
    <circle cx="9" cy="9.5" r="1.8" />
    <path d="M21 16l-5-5-9 9" />
  </svg>
);
export const SendIcon = () => (
  <svg width="22" height="22" strokeWidth="2.4" {...base}><path d="M12 19V5M5 12l7-7 7 7" /></svg>
);
export const MoreIcon = () => (
  <svg width="24" height="24" strokeWidth="2.6" {...base}><path d="M12 5h.01M12 12h.01M12 19h.01" /></svg>
);
