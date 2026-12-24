import type { ReactNode } from 'react';

const paths = {
  play: (
    <>
      <path d="M8 5.5v13l10.5-6.5z"/>
    </>
  ),
  down: (
    <>
      <path d="M12 5v14M6 13l6 6 6-6"/>
    </>
  ),
  up: (
    <>
      <path d="M12 19V5M6 11l6-6 6 6"/>
    </>
  ),
  doc: (
    <>
      <path d="M6 3h9l4 4v14H6zM9 12h6M9 16h6"/>
    </>
  ),
  home: (
    <>
      <path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>
    </>
  ),
  cal: (
    <>
      <rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M8.5 3v4M15.5 3v4"/>
    </>
  ),
  check: (
    <>
      <path d="M5.5 12.5l4 4 9-9.5"/>
    </>
  ),
  pin: (
    <>
      <path d="M12 21c5-5.3 7-8.4 7-11a7 7 0 0 0-14 0c0 2.6 2 5.7 7 11z"/><circle cx="12" cy="10" r="2.5"/>
    </>
  ),
  left: (
    <>
      <path d="M14.5 6l-6 6 6 6"/>
    </>
  ),
  right: (
    <>
      <path d="M9.5 6l6 6-6 6"/>
    </>
  ),
  cup: (
    <>
      <path d="M5 9h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5zM16 10h2a2 2 0 0 1 0 5h-2M9 3v3M12.5 3v3"/>
    </>
  ),
  cart: (
    <>
      <path d="M3 5h2.5l2 10h9.5l2-7H6.5"/><circle cx="9" cy="19" r="1.3"/><circle cx="16" cy="19" r="1.3"/>
    </>
  ),
  bus: (
    <>
      <rect x="5" y="4" width="14" height="13" rx="3"/><path d="M5 11h14M8 17v3M16 17v3"/>
    </>
  ),
  phone: (
    <>
      <rect x="7" y="3" width="10" height="18" rx="2.5"/><path d="M11 18h2"/>
    </>
  ),
  gift: (
    <>
      <path d="M4 9h16v4H4zM5.5 13v7h13v-7M12 9v11M12 9C8 9 7 4.5 9.5 4.5 11.5 4.5 12 9 12 9s.5-4.5 2.5-4.5C17 4.5 16 9 12 9z"/>
    </>
  ),
  close: (
    <>
      <path d="M6 6l12 12M18 6L6 18"/>
    </>
  ),
  stop: (
    <>
      <rect x="7" y="7" width="10" height="10" rx="2"/>
    </>
  ),
  plus: (
    <>
      <path d="M12 5v14M5 12h14"/>
    </>
  ),
  back: (
    <>
      <path d="M9 6h11v12H9l-6-6zM12.5 9.5l4.5 5M17 9.5l-4.5 5"/>
    </>
  ),
  coin: (
    <>
      <circle cx="12" cy="12" r="8.5"/><path d="M15 8.8a4 4 0 1 0 0 6.4M7.5 11h5M7.5 13.2h5"/>
    </>
  ),
  todo: (
    <>
      <rect x="4" y="4" width="16" height="16" rx="5"/><path d="M8.5 12.2l2.5 2.5 4.8-5"/>
    </>
  ),
  heart: (
    <>
      <path d="M12 20S4 15 4 9.5A4 4 0 0 1 12 8a4 4 0 0 1 8 1.5C20 15 12 20 12 20z"/>
    </>
  ),
  bolt: (
    <>
      <path d="M13 3L5 14h6l-1 7 8-11h-6z"/>
    </>
  ),
  bag: (
    <>
      <path d="M5 8h14l-1 12H6zM9 8V7a3 3 0 0 1 6 0v1"/>
    </>
  ),
  fork: (
    <>
      <path d="M7 3v7a2 2 0 0 0 4 0V3M9 12v9M16 3c-2 1-2.5 4-2.5 7H16v11"/>
    </>
  ),
  star: (
    <>
      <path d="M12 4l2.4 5 5.6.7-4.1 3.8 1.1 5.5-5-2.8L7 19l1.1-5.5L4 9.7 9.6 9z"/>
    </>
  ),
  plane: (
    <>
      <path d="M20 4L3.5 11l6 2.5L12 20z"/>
    </>
  ),
  repeat: (
    <>
      <path d="M5 11a6 6 0 0 1 10-4l3 3M18 5v5h-5M19 13a6 6 0 0 1-10 4l-3-3M6 19v-5h5"/>
    </>
  ),
  note: (
    <>
      <path d="M5 4h14v11l-5 5H5zM14 20v-5h5M8.5 9h7M8.5 12.5h4"/>
    </>
  ),
  tag: (
    <>
      <path d="M4 4h8l8 8-8 8-8-8z"/><circle cx="8.5" cy="8.5" r="1.2"/>
    </>
  ),
  brief: (
    <>
      <rect x="4" y="8" width="16" height="11" rx="2.5"/><path d="M9 8V5.5h6V8M4 13h16"/>
    </>
  ),
  sliders: (
    <>
      <path d="M4 7h9M18 7h2M4 17h2M11 17h9"/><circle cx="15.5" cy="7" r="2.5"/><circle cx="8.5" cy="17" r="2.5"/>
    </>
  ),
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof paths;

/** Line icons on a 24 × 24 grid. */
export const ICONS: Record<IconName, ReactNode> = paths;
