import type { JSX } from 'react';
import './icon.css';

const shapes = {
  file: (
    <>
      <path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9Z" />
      <path d="M14 3v6h6M8 13h8M8 17h5" />
    </>
  ),
  folder: (
    <path d="M3 8V5a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v1M3 8h18l-3 12H3Z" />
  ),
  upload: (
    <path d="M12 16V3m-5 5 5-5 5 5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4" />
  ),
  assessment: (
    <>
      <path d="M4 19V5m0 14h10M8 15v-4m4 2V7" />
      <circle cx="17" cy="15" r="4" />
      <path d="m20 18 2 3" />
    </>
  ),
  checklist: (
    <path d="m3 6 2 2 3-4m-5 9 2 2 3-4m3-5h10m-10 7h10m-10 7h10M4 20h2" />
  ),
  check: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="m8 12 3 3 5-6" />
    </>
  ),
  replace: (
    <path d="M20 7h-5V2M4 17h5v5M20 7a8 8 0 0 0-14-2M4 17a8 8 0 0 0 14 2" />
  ),
  edit: (
    <path d="m15 5 4 4M4 20l5-1L20 8a3 3 0 0 0-4-4L5 15ZM13 20h7" />
  ),
  trash: (
    <path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7" />
  ),
  briefcase: (
    <>
      <rect x="3" y="7" width="18" height="14" rx="2" />
      <path d="M8 7V3h8v4M3 12a21 21 0 0 0 18 0M10 12v3h4v-3" />
    </>
  ),
  pin: (
    <>
      <path d="M20 10c0 6-8 11-8 11S4 16 4 10a8 8 0 1 1 16 0Z" />
      <circle cx="12" cy="10" r="2.5" />
    </>
  ),
  calendar: (
    <>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M7 3v4m10-4v4M3 11h18m-13 4h2m4 0h2m-8 3h2" />
    </>
  ),
  arrowLeft: <path d="m10 5-7 7 7 7M3 12h18" />,
  dashboard: (
    <>
      <rect x="3" y="3" width="7" height="7" rx="1.5" />
      <rect x="14" y="3" width="7" height="7" rx="1.5" />
      <rect x="3" y="14" width="7" height="7" rx="1.5" />
      <rect x="14" y="14" width="7" height="7" rx="1.5" />
    </>
  ),
  pipeline: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <path d="M9 3v18m6-18v18M5 7h2m4 3h2m4-3h2M5 11h2m12 0h-2" />
    </>
  ),
  shield: (
    <>
      <path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6Z" />
      <path d="m8 12 3 3 5-6" />
    </>
  ),
} satisfies Record<string, JSX.Element>;

export type IconName = keyof typeof shapes;
export const iconNames = Object.keys(shapes) as IconName[];

interface IconProps {
  name: IconName;
  size?: 16 | 18 | 20 | 24 | 32;
  className?: string;
}

/** Decorative icons supplement visible text; they never replace accessible labels. */
export function Icon({ name, size = 18, className = '' }: IconProps): JSX.Element {
  const classes = className ? `app-icon ${className}` : 'app-icon';

  return (
    <svg
      className={classes}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {shapes[name]}
    </svg>
  );
}
