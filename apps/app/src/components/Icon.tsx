import React from 'react';

/**
 * Line icons, inline SVG (web). Paths from lucide (https://lucide.dev, ISC licence).
 * One size per use (16 or 18), stroke 1.5, colour = the text role around it.
 */
type El = [string, Record<string, string | number>];
const P = (d: string): El => ['path', { d }];
const C = (cx: number, cy: number, r: number): El => ['circle', { cx, cy, r }];
const L = (x1: number, y1: number, x2: number, y2: number): El => ['line', { x1, y1, x2, y2 }];

const ICONS = {
  radio: [P('M4.9 19.1C1 15.2 1 8.8 4.9 4.9'), P('M7.8 16.2c-2.3-2.3-2.3-6.1 0-8.5'), C(12, 12, 2), P('M16.2 7.8c2.3 2.3 2.3 6.1 0 8.5'), P('M19.1 4.9C23 8.8 23 15.1 19.1 19')],
  megaphone: [P('m3 11 18-5v12L3 14v-3z'), P('M11.6 16.8a3 3 0 1 1-5.8-1.6')],
  pin: [P('M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z'), C(12, 10, 3)],
  chat: [P('M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z')],
  sliders: [L(21, 4, 14, 4), L(10, 4, 3, 4), L(21, 12, 12, 12), L(8, 12, 3, 12), L(21, 20, 16, 20), L(12, 20, 3, 20), L(14, 2, 14, 6), L(8, 10, 8, 14), L(16, 18, 16, 22)],
  inbox: [['polyline', { points: '22 12 16 12 14 15 10 15 8 12 2 12' }], P('M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z')],
  wallet: [P('M21 12V7H5a2 2 0 0 1 0-4h14v4'), P('M3 5v14a2 2 0 0 0 2 2h16v-5'), P('M18 12a2 2 0 0 0 0 4h4v-4Z')],
  logout: [P('M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4'), ['polyline', { points: '16 17 21 12 16 7' }], L(21, 12, 9, 12)],
  swap: [P('M8 3 4 7l4 4'), P('M4 7h16'), P('m16 21 4-4-4-4'), P('M20 17H4')],
  external: [P('M15 3h6v6'), P('M10 14 21 3'), P('M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6')],
  plumber: [P('M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5C6 11.1 5 13 5 15a7 7 0 0 0 7 7z')],
  electrician: [P('M13 2 3 14h9l-1 8 10-12h-9l1-8z')],
  carpenter: [P('m15 12-8.5 8.5c-.83.83-2.17.83-3 0a2.12 2.12 0 0 1 0-3L12 9'), P('M17.64 15 22 10.64'), P('m20.91 11.7-1.25-1.25c-.6-.6-.93-1.4-.93-2.25v-.86L16.01 4.6a5.56 5.56 0 0 0-3.94-1.64H9l.92.82A6.18 6.18 0 0 1 12 8.4v1.56l2 2h2.47l2.26 1.91')],
  shield: [P('M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z'), P('m9 12 2 2 4-4')],
  alert: [P('m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3'), P('M12 9v4'), P('M12 17h.01')],
  share: [C(18, 5, 3), C(6, 12, 3), C(18, 19, 3), L(8.59, 13.51, 15.42, 17.49), L(15.41, 6.51, 8.59, 10.49)],
  flag: [P('M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z'), L(4, 22, 4, 15)],
  check: [P('M20 6 9 17l-5-5')],
  clock: [C(12, 12, 10), ['polyline', { points: '12 6 12 12 16 14' }]],
  star: [['polygon', { points: '12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2' }]],
  users: [P('M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2'), C(9, 7, 4), P('M22 21v-2a4 4 0 0 0-3-3.87'), P('M16 3.13a4 4 0 0 1 0 7.75')],
  x: [P('M18 6 6 18'), P('m6 6 12 12')],
  chevron: [P('m9 18 6-6-6-6')],
  refresh: [P('M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8'), P('M21 3v5h-5'), P('M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16'), P('M8 16H3v5')],
  send: [P('m22 2-7 20-4-9-9-4Z'), P('M22 2 11 13')],
  route: [['polygon', { points: '3 11 22 2 13 21 11 13 3 11' }]],
  door: [P('M13 4h3a2 2 0 0 1 2 2v14'), P('M2 20h3'), P('M13 20h9'), P('M10 12v.01'), P('M13 4.562v16.157a1 1 0 0 1-1.242.97L5 20V5.562a2 2 0 0 1 1.515-1.94l4-1A2 2 0 0 1 13 4.561Z')],
  phone: [P('M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z')],
  sound: [['polygon', { points: '11 5 6 9 2 9 2 15 6 15 11 19 11 5' }], P('M15.54 8.46a5 5 0 0 1 0 7.07'), P('M19.07 4.93a10 10 0 0 1 0 14.14')],
  mic: [P('M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z'), P('M19 10v2a7 7 0 0 1-14 0v-2'), L(12, 19, 12, 22)],
  lock: [['rect', { width: 18, height: 11, x: 3, y: 11, rx: 2, ry: 2 }], P('M7 11V7a5 5 0 0 1 10 0v4')],
  menu: [L(4, 12, 20, 12), L(4, 6, 20, 6), L(4, 18, 20, 18)],
  back: [P('m12 19-7-7 7-7'), P('M19 12H5')],
  plus: [P('M5 12h14'), P('M12 5v14')],
  heart: [P('M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z')],
} satisfies Record<string, El[]>;

export type IconName = keyof typeof ICONS;

export function Icon({ name, size = 16, color = 'currentColor', strokeWidth = 1.5 }: { name: IconName; size?: number; color?: string; strokeWidth?: number }) {
  const els = ICONS[name] as El[];
  return React.createElement(
    'svg',
    { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: color, strokeWidth, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true, focusable: 'false', style: { flexShrink: 0, display: 'block' } },
    ...els.map(([tag, attrs], i) => React.createElement(tag, { key: i, ...attrs })),
  );
}
