import type { ReactNode } from 'react';

// Inline 24x24 stroke icons (currentColor). Add a feature-only icon inside its own feature folder.
const PATHS = {
  back: <path d="M15 5l-7 7 7 7" />,
  chevron: <path d="M9 5l7 7-7 7" />,
  'chevron-down': <path d="M5 9l7 7 7-7" />,
  arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  plus: <path d="M12 5v14M5 12h14" />,
  search: <><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5" /></>,
  filter: <path d="M4 7h16M7 12h10M10 17h4" />,
  pin: <><path d="M12 21s-6.5-5.6-6.5-10.5a6.5 6.5 0 0113 0C18.5 15.4 12 21 12 21z" /><circle cx="12" cy="10.5" r="2.3" /></>,
  map: <><path d="M9 4.5L3.5 6.5v13L9 17.5l6 2 5.5-2v-13L15 6.5l-6-2z" /><path d="M9 4.5v13M15 6.5v13" /></>,
  report: <><path d="M4 5h16v11H10l-4 3.5V16H4V5z" /><path d="M7.5 11.5l2.5-2.5 2.5 2.5L16 8" /></>,
  gift: <><path d="M4 9h16v3.5H4zM5.5 12.5V20h13v-7.5M12 9v11" /><path d="M12 9S10.8 4.5 8.5 4.5a2.2 2.2 0 000 4.5H12zM12 9s1.2-4.5 3.5-4.5a2.2 2.2 0 010 4.5H12z" /></>,
  wallet: <><path d="M4 7.5A2.5 2.5 0 016.5 5H18v3M4 7.5V17a2 2 0 002 2h14V8H6.5A2.5 2.5 0 014 7.5z" /><path d="M15 12h5v3.5h-5a1.75 1.75 0 010-3.5z" /></>,
  clock: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>,
  user: <><circle cx="12" cy="8.5" r="3.5" /><path d="M5 20c.8-3.5 3.5-5.5 7-5.5s6.2 2 7 5.5" /></>,
  signout: <><path d="M10 4.5H6a1.5 1.5 0 00-1.5 1.5v12A1.5 1.5 0 006 19.5h4" /><path d="M15 8l4 4-4 4M19 12H9.5" /></>,
  info: <><circle cx="12" cy="12" r="8.5" /><path d="M12 11v5.5M12 7.6v.4" /></>,
  alert: <><path d="M12 4.5l8.5 15h-17l8.5-15z" /><path d="M12 10.5v4M12 17v.4" /></>,
  lock: <><rect x="5.5" y="10.5" width="13" height="9.5" rx="2" /><path d="M8.5 10.5V8a3.5 3.5 0 017 0v2.5" /></>,
  wifi: <><path d="M3.5 9.5a12.5 12.5 0 0117 0M6.5 13a8 8 0 0111 0M9.5 16.3a3.6 3.6 0 015 0" /><path d="M12 19.3v.2" /></>,
  power: <><path d="M9 3.5v5M15 3.5v5M6.5 8.5h11v3a5.5 5.5 0 01-11 0v-3zM12 17v3.5" /></>,
  quiet: <><path d="M4 10v4h3.5l4.5 4V6L7.5 10H4z" /><path d="M16 9.5l4.5 5M20.5 9.5l-4.5 5" /></>,
  group: <><circle cx="8.5" cy="9" r="2.8" /><circle cx="16.5" cy="10" r="2.2" /><path d="M3.5 19c.5-3 2.4-4.6 5-4.6s4.5 1.6 5 4.6M15 15c2.6-.4 4.8 1 5.5 4" /></>,
  external: <><path d="M13.5 5H19v5.5M19 5l-8 8" /><path d="M17 14v4.5a.5.5 0 01-.5.5h-11a.5.5 0 01-.5-.5v-11a.5.5 0 01.5-.5H10" /></>,
  refresh: <><path d="M19.5 12a7.5 7.5 0 11-2.3-5.4" /><path d="M19.5 4.5v4.6h-4.6" /></>,
  list: <path d="M8.5 7h11M8.5 12h11M8.5 17h11M4.5 7h.5M4.5 12h.5M4.5 17h.5" />,
  qr: <><rect x="4.5" y="4.5" width="6" height="6" rx="1" /><rect x="13.5" y="4.5" width="6" height="6" rx="1" /><rect x="4.5" y="13.5" width="6" height="6" rx="1" /><path d="M13.5 13.5h2.5v2.5M19.5 13.5v6h-3M13.5 19.5v-.5" /></>,
  walk: <><circle cx="13" cy="5" r="1.7" /><path d="M9 21l2-6.5-2.5-2 1-5 3.5 1 2 3.5 3 1M11.5 14.5l3 2.5.5 4" /></>,
  percent: <><path d="M18.5 5.5l-13 13" /><circle cx="7.5" cy="7.5" r="2.5" /><circle cx="16.5" cy="16.5" r="2.5" /></>,
  edit: <path d="M4.5 19.5l1-4L16 5l3 3L8.5 18.5l-4 1zM14 7l3 3" />,
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof PATHS;

interface IconProps {
  name: IconName;
  /** Pixel size (width = height). Default 24. */
  size?: number;
  /** Accessible name. Omit for decorative icons (they are hidden from screen readers). */
  label?: string;
  className?: string;
}

export function Icon({ name, size = 24, label, className }: IconProps) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
    >
      {PATHS[name]}
    </svg>
  );
}
