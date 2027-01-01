import type { JSX } from 'react';
import './icon.css';

const shapes = {
  cloud_off: <><path d="m3 3 18 18M6.5 6.5A6 6 0 0 0 6 18h10m4-1a4.5 4.5 0 0 0-3-8A6 6 0 0 0 10 4"/></>,
 lock: <><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></>,
clock: <><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></>,
star: <path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9Z"/>,
badge: <><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M9 5V3h6v2M14 11h4m-4 4h4"/><circle cx="8" cy="11" r="2"/><path d="M5 17c0-3 6-3 6 0"/></>,
calendarToday: <><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 11h18"/><rect x="7" y="14" width="4" height="4" rx=".5"/></>,
close: <path d="m6 6 12 12M6 18 18 6"/>,
chevronRight: <path d="m9 5 7 7-7 7"/>,
chevronDown: <path d="m5 9 7 7 7-7"/>,
  save: <><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h12l4 4v12a2 2 0 0 1-2 2Z"/><path d="M7 3v6h10V3M7 21v-8h10v8"/></>,
  auto_awesome: <><path d="m12 3 2.2 5.8L20 11l-5.8 2.2L12 19l-2.2-5.8L4 11l5.8-2.2Z"/><path d="M19 3v4m-2-2h4M5 17v4m-2-2h4"/></>,
  restart_alt: <><path d="M4 12a8 8 0 1 0 2.3-5.7L4 8.6"/><path d="M4 4v4.6h4.6"/></>,
  key: <><circle cx="8" cy="8" r="5"/><path d="m12 12 9 9m-3-3 3-3m-6 0 3-3"/></>,
  settings: <><path d="M4 6h16M4 12h16M4 18h16"/><circle cx="9" cy="6" r="2"/><circle cx="15" cy="12" r="2"/><circle cx="9" cy="18" r="2"/></>,
  server: <><rect x="3" y="3" width="18" height="7" rx="2"/><rect x="3" y="14" width="18" height="7" rx="2"/><path d="M7 6.5h.01M7 17.5h.01M11 6.5h6M11 17.5h6"/></>,
  sparkles: <><path d="m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5ZM20 2v4m-2-2h4"/></>,
  factCheck: <><rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 3h6v3H9zM8 11l2 2 4-4M8 17h8"/></>,
  refresh: <><path d="M20 6v5h-5M4 18v-5h5M19 11a7 7 0 0 0-12-3L4 11m16 2-3 3a7 7 0 0 1-12-3"/></>,
  addTask: <><path d="M4 6h10M4 12h7M4 18h7"/><path d="m15 15 3 3 5-5"/></>,
  error: <><circle cx="12" cy="12" r="9"/><path d="M12 8v5m0 3h.01"/></>,
  power: <><path d="M12 2v10M6 5a9 9 0 1 0 12 0"/></>,
  file: <><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9Z"/><path d="M14 3v6h6M8 13h8M8 17h5"/></>,
  folder: <><path d="M3 8V5a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v1M3 8h18l-3 12H3Z"/></>,
  upload: <><path d="M12 16V3m-5 5 5-5 5 5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/></>,
  assessment: <><path d="M4 19V5m0 14h10M8 15v-4m4 2V7"/><circle cx="17" cy="15" r="4"/><path d="m20 18 2 3"/></>,
  checklist: <><path d="m3 6 2 2 3-4m-5 9 2 2 3-4m3-5h10m-10 7h10m-10 7h10M4 20h2"/></>,
  check: <><circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/></>,
  replace: <><path d="M20 7h-5V2M4 17h5v5M20 7a8 8 0 0 0-14-2M4 17a8 8 0 0 0 14 2"/></>,
  edit: <><path d="m15 5 4 4M4 20l5-1L20 8a3 3 0 0 0-4-4L5 15ZM13 20h7"/></>,
  trash: <><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/></>,
  briefcase: <><rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7V3h8v4M3 12a21 21 0 0 0 18 0M10 12v3h4v-3"/></>,
  pin: <><path d="M20 10c0 6-8 11-8 11S4 16 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/></>,
  calendar: <><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 11h18m-13 4h2m4 0h2m-8 3h2"/></>,
  arrowLeft: <path d="m10 5-7 7 7 7M3 12h18"/>,
  dashboard: <><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></>,
  pipeline: <><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18m6-18v18M5 7h2m4 3h2m4-3h2M5 11h2m12 0h-2"/></>,
  shield: <><path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6Z"/><path d="m8 12 3 3 5-6"/></>,
  duplicate: <><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></>,
  trendingUp: <><path d="m3 17 6-6 4 4 8-8"/><path d="M14 7h7v7"/></>,
  verified: <><path d="m12 2 2.4 2.1 3.2-.3.6 3.1 2.7 1.8-1.5 2.8 1.5 2.8-2.7 1.8-.6 3.1-3.2-.3L12 22l-2.4-2.1-3.2.3-.6-3.1L3.1 15.3l1.5-2.8-1.5-2.8 2.7-1.8.6-3.1 3.2.3Z"/><path d="m8.5 12 2.5 2.5 4.5-5"/></>,
  workspacePremium: <><path d="m12 3 2.5 5.3 5.5.6-4.1 3.9 1.1 5.6L12 15.9l-5 2.5 1.1-5.6L4 8.9l5.5-.6Z"/><path d="M5 19.5 4 22l4-1.5M19 19.5 20 22l-4-1.5"/></>,
} satisfies Record<string, JSX.Element>;

export type IconName = keyof typeof shapes;
export const iconNames = Object.keys(shapes) as IconName[];

/** Decorative icons supplement visible text; they never replace accessible labels. */
export function Icon({ name, size = 18, className = '' }: {
  name: IconName; size?: 14 | 15 | 16 | 18 | 20 | 24 | 32; className?: string;
}): JSX.Element {
  return <svg className={'app-icon' + (className ? ' ' + className : '')} width={size} height={size}
    viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75}
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    {shapes[name]}
  </svg>;
}
