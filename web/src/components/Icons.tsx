// 塗りつぶし系のアイコン（Figma と同じ形）
import type { SVGProps } from 'react';

type P = SVGProps<SVGSVGElement> & { size?: number };

const base = ({ size = 20, ...rest }: P) => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'currentColor',
  fillRule: 'evenodd' as const,
  'aria-hidden': true,
  ...rest,
});

export const IconDashboard = (p: P) => (
  <svg {...base(p)}>
    <rect x="3" y="3" width="8" height="10" rx="2.5" />
    <rect x="13" y="3" width="8" height="6" rx="2.5" />
    <rect x="13" y="11" width="8" height="10" rx="2.5" />
    <rect x="3" y="15" width="8" height="6" rx="2.5" />
  </svg>
);
export const IconCalendar = (p: P) => (
  <svg {...base(p)}>
    <rect x="3" y="5" width="18" height="4.5" rx="2" />
    <rect x="3" y="11" width="18" height="10" rx="3" />
    <rect x="6.5" y="2" width="2.6" height="5" rx="1.3" />
    <rect x="14.9" y="2" width="2.6" height="5" rx="1.3" />
  </svg>
);
export const IconBed = (p: P) => (
  <svg {...base(p)}>
    <rect x="2" y="11" width="20" height="7" rx="2.5" />
    <rect x="5" y="6.5" width="6.5" height="5.5" rx="2" />
    <rect x="2" y="16" width="3" height="5" rx="1.2" />
    <rect x="19" y="16" width="3" height="5" rx="1.2" />
  </svg>
);
export const IconBus = (p: P) => (
  <svg {...base(p)}>
    <path d="M7 3h10a4 4 0 0 1 4 4v7a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4zM6 6.5v4h12v-4z" />
    <circle cx="7.5" cy="19.5" r="2" />
    <circle cx="16.5" cy="19.5" r="2" />
  </svg>
);
export const IconDoc = (p: P) => (
  <svg {...base(p)}>
    <path d="M6 2h8l6 6v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zM8 12h8v2H8zM8 16h6v2H8z" />
  </svg>
);
export const IconUsers = (p: P) => (
  <svg {...base(p)}>
    <circle cx="9" cy="8" r="4" />
    <path d="M2 20a7 7 0 0 1 14 0v1H2z" />
    <circle cx="17" cy="9" r="3" />
    <path d="M17.5 14a5.5 5.5 0 0 1 4.5 5.4V21h-4v-1a8.9 8.9 0 0 0-2.3-6z" />
  </svg>
);
export const IconBell = (p: P) => (
  <svg {...base(p)}>
    <path d="M12 2a6 6 0 0 0-6 6v4.5L4.3 15.6A1 1 0 0 0 5.2 17h13.6a1 1 0 0 0 .9-1.4L18 12.5V8a6 6 0 0 0-6-6z" />
    <path d="M9.5 19a2.5 2.5 0 0 0 5 0z" />
  </svg>
);
export const IconMap = (p: P) => (
  <svg {...base(p)}>
    <path d="M9 3 3 5.5V21l6-2.5 6 2.5 6-2.5V3l-6 2.5z" />
  </svg>
);
export const IconHelp = (p: P) => (
  <svg {...base(p)}>
    <path d="M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20zm-1 14v2h2v-2zm1-10a4 4 0 0 0-4 4h2a2 2 0 1 1 3 1.7c-1.2.7-2 1.6-2 3.3h2c0-.9.4-1.3 1.2-1.8A4 4 0 0 0 12 6z" />
  </svg>
);
export const IconGlobe = (p: P) => (
  <svg {...base(p)}>
    <path d="M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20zm-1.6 2.2A8 8 0 0 0 4.1 11h3.4c.1-2.5.9-4.9 2.9-6.8zm3.2 0c2 1.9 2.8 4.3 2.9 6.8h3.4a8 8 0 0 0-6.3-6.8zM9.5 11h5c-.1-2.4-1-4.4-2.5-6-1.5 1.6-2.4 3.6-2.5 6zm-5.4 2a8 8 0 0 0 6.3 6.8c-2-1.9-2.8-4.3-2.9-6.8zm5.4 0c.1 2.4 1 4.4 2.5 6 1.5-1.6 2.4-3.6 2.5-6zm7 0c-.1 2.5-.9 4.9-2.9 6.8a8 8 0 0 0 6.3-6.8z" />
  </svg>
);
export const IconBuilding = (p: P) => (
  <svg {...base(p)}>
    <path d="M4 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v4h2a2 2 0 0 1 2 2v10h-6v-4h-4v4zM7 6v2h2V6zm4 0v2h2V6zM7 10v2h2v-2zm4 0v2h2v-2zm6 3v2h1v-2z" />
  </svg>
);
export const IconChevronDown = (p: P) => (
  <svg {...base(p)}>
    <path d="M6.7 8.3 12 13.6l5.3-5.3 1.4 1.4L12 16.4 5.3 9.7z" />
  </svg>
);
export const IconSearch = (p: P) => (
  <svg {...base(p)}>
    <path d="M10.5 3a7.5 7.5 0 0 1 6 12l4.2 4.3-1.4 1.4-4.3-4.2A7.5 7.5 0 1 1 10.5 3zm0 2a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11z" />
  </svg>
);
export const IconUser = (p: P) => (
  <svg {...base(p)}>
    <circle cx="12" cy="7.5" r="4.5" />
    <path d="M3.5 20.5a8.5 8.5 0 0 1 17 0v.5h-17z" />
  </svg>
);
export const IconFolder = (p: P) => (
  <svg {...base(p)}>
    <path d="M3 6.5A2.5 2.5 0 0 1 5.5 4H10l2 2.5h6.5A2.5 2.5 0 0 1 21 9v8.5a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5z" />
  </svg>
);
export const IconToggle = (p: P) => (
  <svg {...base(p)}>
    <path d="M8 6h8a6 6 0 0 1 0 12H8A6 6 0 0 1 8 6zM8 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z" />
  </svg>
);
export const IconLogout = (p: P) => (
  <svg {...base(p)}>
    <path d="M5 3h8a2 2 0 0 1 2 2v3h-2V5H5v14h8v-3h2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z" />
    <path d="M16 8l5 4-5 4v-3H9v-2h7z" />
  </svg>
);
export const IconInfo = (p: P) => (
  <svg {...base(p)}>
    <path d="M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20zM11 10.5h2V17h-2zM11 7h2v2h-2z" />
  </svg>
);
export const IconCheck = (p: P) => (
  <svg {...base(p)}>
    <path d="M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20zm-1.2 13.6 6-6-1.4-1.4-4.6 4.6-2.2-2.2-1.4 1.4z" />
  </svg>
);
export const IconSpark = (p: P) => (
  <svg {...base(p)}>
    <path d="M12 2l2.2 6.3L20.5 10l-6.3 2.2L12 18.5l-2.2-6.3L3.5 10l6.3-1.7z" />
  </svg>
);
export const IconSend = (p: P) => (
  <svg {...base(p)}>
    <path d="M3 11.5 21 3l-8.5 18-2-7.5z" />
  </svg>
);
export const IconGrip = (p: P) => (
  <svg {...base(p)}>
    <circle cx="9" cy="6" r="1.6" />
    <circle cx="15" cy="6" r="1.6" />
    <circle cx="9" cy="12" r="1.6" />
    <circle cx="15" cy="12" r="1.6" />
    <circle cx="9" cy="18" r="1.6" />
    <circle cx="15" cy="18" r="1.6" />
  </svg>
);
export const IconMenu = (p: P) => (
  <svg {...base(p)}>
    <path d="M3 5h18v2H3zm0 6h18v2H3zm0 6h18v2H3z" />
  </svg>
);
export const IconClose = (p: P) => (
  <svg {...base(p)}>
    <path d="M6.4 5 12 10.6 17.6 5 19 6.4 13.4 12l5.6 5.6-1.4 1.4-5.6-5.6L6.4 19 5 17.6l5.6-5.6L5 6.4z" />
  </svg>
);
export const IconLocate = (p: P) => (
  <svg width={p.size ?? 20} height={p.size ?? 20} viewBox="0 0 24 24" fill="none" aria-hidden>
    <circle cx="12" cy="12" r="6.5" stroke="currentColor" strokeWidth="2" />
    <circle cx="12" cy="12" r="2.6" fill="currentColor" />
    <path d="M12 2v3M12 19v3M2 12h3M19 12h3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
  </svg>
);
export const IconShare = (p: P) => (
  <svg width={p.size ?? 20} height={p.size ?? 20} viewBox="0 0 24 24" fill="none" aria-hidden className={p.className}>
    <path d="M12 3v12M7.5 7.5 12 3l4.5 4.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M7 10.5H6a2 2 0 0 0-2 2V19a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-6.5a2 2 0 0 0-2-2h-1" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
  </svg>
);
export const IconPrint = (p: P) => (
  <svg {...base(p)}>
    <path d="M7 3h10v4H7z" />
    <path d="M5 8h14a3 3 0 0 1 3 3v5h-4v-3H6v3H2v-5a3 3 0 0 1 3-3zm13 2.2a1 1 0 1 0 0 2 1 1 0 0 0 0-2z" />
    <path d="M7 15h10v6H7z" />
  </svg>
);
export const IconPdf = (p: P) => (
  <svg {...base(p)}>
    <path d="M6 2h8l6 6v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zm7 1.5V9h5.5z" />
    <text x="12" y="18.5" textAnchor="middle" fontSize="6.2" fontWeight="700" fill="#fff" fontFamily="sans-serif">PDF</text>
  </svg>
);

/* ---------- 左メニュー用の線画アイコン（単色・線の太さをそろえる） ---------- */

const line = ({ size = 20, ...rest }: P) => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.75,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
  ...rest,
});

/** 案件一覧（飛行機） */
export const NavPlane = (p: P) => (
  <svg {...line(p)}>
    <path d="M10.2 13.8L3.5 11.6l1.6-1.6 7.4.9 4.3-4.3a1.9 1.9 0 0 1 2.7 2.7l-4.3 4.3.9 7.4-1.6 1.6-2.2-6.7-3 3 .3 2.4-1.2 1.2-1.4-3.1-3.1-1.4 1.2-1.2 2.4.3z" />
  </svg>
);
/** 宿泊手配（ベッド） */
export const NavBed = (p: P) => (
  <svg {...line(p)}>
    <path d="M3 6v13M3 15h18v4M21 15v-3a3 3 0 0 0-3-3h-7v6" />
    <circle cx="7" cy="11" r="2" />
  </svg>
);
/** 配車手配（バス） */
export const NavBus = (p: P) => (
  <svg {...line(p)}>
    <rect x="4" y="3.5" width="16" height="14" rx="3" />
    <path d="M4 11h16M8 21v-3.5M16 21v-3.5" />
    <path d="M8 14.5h.01M16 14.5h.01" strokeWidth={2.6} />
  </svg>
);
/** 書類（ファイル） */
export const NavDoc = (p: P) => (
  <svg {...line(p)}>
    <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
    <path d="M14 3v5h5M9 13h6M9 17h4" />
  </svg>
);
/** 顧客一覧（人物） */
export const NavUsers = (p: P) => (
  <svg {...line(p)}>
    <circle cx="9" cy="8" r="3.5" />
    <path d="M2.5 20a6.5 6.5 0 0 1 13 0" />
    <path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18.5 14.2A6.5 6.5 0 0 1 21.5 20" />
  </svg>
);
/** 変更（えんぴつ） */
export const NavPencil = (p: P) => (
  <svg {...line(p)}>
    <path d="M4 20h4L19 9a2.1 2.1 0 0 0-3-3L5 17v3z" />
    <path d="M14.5 7.5l2 2" />
  </svg>
);
/** 削除（ごみ箱） */
export const NavTrash = (p: P) => (
  <svg {...line(p)}>
    <path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13M10 11v5M14 11v5" />
  </svg>
);
