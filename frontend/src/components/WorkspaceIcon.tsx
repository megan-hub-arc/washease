import type { SVGProps } from "react";

/**
 * Workspace icons.
 *
 * These are drawn for a laundry rather than taken from a generic set: orders
 * are a basket, deliveries and riders are the motorbike and helmet the shop
 * actually sends out, and zones is a pin inside a radius, which is what the
 * zoning now measures. One stroke weight, round caps, 24px box throughout.
 */
const icons = {
  // Storefront with an awning: the shop, seen from the street.
  home: (
    <>
      <path d="M3.4 9.2 5 4.6h14l1.6 4.6" />
      <path d="M4.2 9.2h15.6V20H4.2z" />
      <path d="M3.4 9.2a2.1 2.1 0 0 0 4.2 0 2.1 2.1 0 0 0 4.2 0 2.1 2.1 0 0 0 4.2 0 2.1 2.1 0 0 0 4.2 0" />
      <path d="M10 20v-4.3h4V20" />
    </>
  ),
  // Laundry basket.
  orders: (
    <>
      <path d="M3.9 8.6h16.2l-1.3 10.1a1.6 1.6 0 0 1-1.6 1.4H6.8a1.6 1.6 0 0 1-1.6-1.4z" />
      <path d="M4.5 12.6h15" />
      <path d="M9.4 12.6 9 20M14.6 12.6l.4 7.4" />
      <path d="M8.6 8.6 11 4.2M15.4 8.6 13 4.2" />
    </>
  ),
  // The motorbike the orders leave on.
  deliveries: (
    <>
      <circle cx="5.6" cy="17.4" r="2.6" />
      <circle cx="18.4" cy="17.4" r="2.6" />
      <path d="M8.2 17.4h7.6" />
      <path d="M5.6 17.4 9 11h4.6" />
      <path d="M13.6 11l3 6.4" />
      <path d="M11.4 11h5.2l1.4 3.1" />
      <path d="M14.4 7.4h2.2l1 2.1" />
    </>
  ),
  people: (
    <>
      <circle cx="12" cy="8.2" r="3.6" />
      <path d="M4.8 20.2v-1.4a7.2 7.2 0 0 1 14.4 0v1.4" />
    </>
  ),
  // Rider's helmet.
  riders: (
    <>
      <path d="M3.9 15.2a8.1 8.1 0 0 1 16.2 0" />
      <path d="M3.9 15.2h16.2v1.5a2.2 2.2 0 0 1-2.2 2.2H6.1a2.2 2.2 0 0 1-2.2-2.2z" />
      <path d="M8.6 15.2a5.6 5.6 0 0 1 10.2-3.2" />
    </>
  ),
  // Banknote.
  payments: (
    <>
      <rect x="2.8" y="6.4" width="18.4" height="11.2" rx="1.8" />
      <circle cx="12" cy="12" r="2.6" />
      <path d="M6.1 12h.01M17.9 12h.01" />
    </>
  ),
  reports: (
    <>
      <path d="M4 20h16" />
      <path d="M6.4 20v-6.4M11.4 20V7.6M16.4 20v-9.2" />
    </>
  ),
  // A pin standing inside its own radius: the zoning rule, drawn.
  zones: (
    <>
      <path d="M16.6 10.1c0 3.6-4.6 8.1-4.6 8.1s-4.6-4.5-4.6-8.1a4.6 4.6 0 0 1 9.2 0Z" />
      <circle cx="12" cy="10" r="1.7" />
      <path d="M4.3 19.4a10.6 10.6 0 0 1-1.1-2.3M19.7 19.4a10.6 10.6 0 0 0 1.1-2.3" />
    </>
  ),
  // Sliders.
  settings: (
    <>
      <path d="M4 7.4h16M4 12h16M4 16.6h16" />
      <circle cx="9" cy="7.4" r="1.9" />
      <circle cx="15.4" cy="12" r="1.9" />
      <circle cx="8.2" cy="16.6" r="1.9" />
    </>
  ),

  // Service glyphs.
  wash: (
    <>
      <rect x="4.4" y="3.4" width="15.2" height="17.2" rx="2.4" />
      <circle cx="12" cy="13.8" r="4.6" />
      <path d="M7.6 13.8c1.2 0 1.2-1.1 2.4-1.1s1.2 1.1 2.4 1.1 1.2-1.1 2.4-1.1 1.2 1.1 2.2 1.1" />
      <path d="M7.4 6.8h3.4M16.2 6.8h.01" />
    </>
  ),
  dry: (
    <>
      <circle cx="12" cy="12" r="3.8" />
      <path d="M12 3.6v2.2M12 18.2v2.2M5.1 5.1l1.6 1.6M17.3 17.3l1.6 1.6M3.6 12h2.2M18.2 12h2.2M5.1 18.9l1.6-1.6M17.3 6.7l1.6-1.6" />
    </>
  ),
  fold: (
    <>
      <path d="M8.6 3.8 12 6.1l3.4-2.3 4.4 2.6-2.2 3.9-1.8-1V20H8.2V9.3l-1.8 1-2.2-3.9z" />
      <path d="M8.2 14.4h7.6" />
    </>
  ),
  press: (
    <>
      <path d="M3.6 16.2h16.8" />
      <path d="M5.4 16.2v-2a4.6 4.6 0 0 1 4.6-4.6h4.3a3.4 3.4 0 0 0 3.4-3.4v-.9" />
      <path d="M17.7 9.6h1.1a1.6 1.6 0 0 1 1.6 1.6v5" />
      <path d="M5.4 19.4h13.4" />
    </>
  ),

  bell: (
    <>
      <path d="M18.2 9.6a6.2 6.2 0 0 0-12.4 0c0 4.3-1.6 5.6-1.6 5.6h15.6s-1.6-1.3-1.6-5.6Z" />
      <path d="M13.8 18.6a2.1 2.1 0 0 1-3.6 0" />
    </>
  ),
  signOut: <path d="M15 17l5-5-5-5M20 12H9M12 20H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h6" />,
  plus: <path d="M12 5v14M5 12h14" />,
  return: <path d="m8 4-5 5 5 5M3 9h10a7 7 0 0 1 0 14" />,
  menu: <path d="M4 6.6h16M4 12h16M4 17.4h16" />,
  check: <path d="m5 12 4 4L19 6" />,
  chevronRight: <path d="m9.5 5 7 7-7 7" />,
  chevronDown: <path d="m5 9.5 7 7 7-7" />,
  arrowRight: <path d="M4 12h16M14 6l6 6-6 6" />,
  search: (
    <>
      <circle cx="11" cy="11" r="6.4" />
      <path d="m15.8 15.8 4 4" />
    </>
  ),
} as const;

export type IconName = keyof typeof icons;

export default function WorkspaceIcon({
  name,
  ...props
}: SVGProps<SVGSVGElement> & { name: IconName }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      {icons[name]}
    </svg>
  );
}
