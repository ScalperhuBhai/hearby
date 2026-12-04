import React from 'react';
import { View } from 'react-native';
import type { DistanceBand } from '@hearby/shared';
import type { ChannelPerson } from '../lib/types';
import { colors, font, trade as tradeColor } from '../theme';
import { T, TradeDot } from './ui';

/**
 * Channel radar (spec UI-6): you in the middle, a ring per distance band, the 50 m channel edge.
 * Angles are decorative (from the handle), so the radar never tells anyone where a person is.
 */
const RING: Record<DistanceBand, number> = { '<10 m': 0.13, '~20 m': 0.27, '~40 m': 0.47, '~80 m': 0.72, '~150 m': 0.93 } as Record<DistanceBand, number>;
const EDGE = 0.57; // 50 m
const MARKS: [number, string][] = [[0.13, '10 m'], [0.27, '20 m'], [0.47, '40 m'], [EDGE, '50 m'], [0.72, '80 m'], [0.93, '150 m']];

function hash(s: string): number {
  let h = 7;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 100_003;
  return h;
}

/**
 * Decorative angles: people on the same ring are spaced evenly (so dots never overlap), starting from a
 * point derived from the handles. The top 40° is kept clear for the ring labels.
 */
function layout(people: ChannelPerson[]): Map<string, number> {
  const byRing = new Map<number, ChannelPerson[]>();
  for (const p of people) {
    const f = RING[p.distanceBand] ?? 0.93;
    byRing.set(f, [...(byRing.get(f) ?? []), p]);
  }
  const out = new Map<string, number>();
  const START = -70, SPAN = 320; // degrees, clockwise from the right; skips -110..-70 (the top)
  for (const [f, ps] of byRing) {
    const sorted = [...ps].sort((a, b) => hash(a.handle) - hash(b.handle));
    const offset = (hash(sorted.map((p) => p.handle).join('|') + f) % 1000) / 1000;
    sorted.forEach((p, i) => {
      const deg = START + ((i + offset) / sorted.length) * SPAN;
      out.set(p.handle, (deg * Math.PI) / 180);
    });
  }
  return out;
}

const h = React.createElement;

export function Radar({ people, size = 420 }: { people: ChannelPerson[]; size?: number }) {
  const c = size / 2;
  const R = c - 8;
  const workers = people.filter((p) => p.role === 'worker' || p.role === 'both');
  const angles = layout(people);
  const dots = people.map((p) => {
    const r = (RING[p.distanceBand] ?? 0.93) * R;
    const a = angles.get(p.handle) ?? 0;
    const isWorker = p.role === 'worker' || p.role === 'both';
    return { p, x: c + r * Math.cos(a), y: c + r * Math.sin(a), isWorker };
  });
  const placed: { x: number; y: number; w: number }[] = [];
  const labelPos = new Map<string, { x: number; y: number; right: boolean }>();
  for (const d of dots.filter((d) => d.isWorker)) {
    const right = d.x >= c;
    const w = 8 + 7 * (d.p.handle.length + 1);
    let y = d.y + 4;
    const lx = right ? d.x + 14 : d.x - 14 - w;
    for (let k = 0; k < 8; k++) {
      const hit = placed.some((q) => Math.abs(q.y - y) < 14 && lx < q.x + q.w && q.x < lx + w)
        || dots.some((o) => o !== d && o.x > lx - 8 && o.x < lx + w + 8 && Math.abs(o.y - (y - 4)) < 12)
        || Math.hypot((right ? lx : lx + w) - c, y - c) < 30;
      if (!hit) break;
      y += d.y >= c ? 14 : -14;
    }
    placed.push({ x: lx, y, w });
    labelPos.set(d.p.handle, { x: right ? d.x + 14 : d.x - 14, y, right });
  }
  const label = `Channel radar. You are in the centre. ${workers.length} workers and ${people.length - workers.length} neighbours, shown by distance band only.`;
  const svg = h('svg', { viewBox: `0 0 ${size} ${size}`, width: '100%', style: { display: 'block', maxWidth: size, margin: '0 auto' }, role: 'img', 'aria-label': label },
    // 50 m channel area
    h('circle', { cx: c, cy: c, r: EDGE * R, fill: '#E9EDE2' }),
    ...MARKS.map(([f, t], i) => h('g', { key: `m${i}` },
      h('circle', { cx: c, cy: c, r: f * R, fill: 'none', stroke: f === EDGE ? colors.accentInk : 'rgba(23,23,23,0.10)', strokeWidth: f === EDGE ? 1.25 : 1, strokeDasharray: f === EDGE ? '4 4' : undefined }),
      h('text', { x: c + 6, y: c - f * R + 14, fill: f === EDGE ? colors.accentInk : '#8a8a8a', fontSize: 11, fontFamily: font.mono }, t),
    )),
    h('line', { x1: c - R, y1: c, x2: c + R, y2: c, stroke: 'rgba(23,23,23,0.06)' }),
    h('line', { x1: c, y1: c - R, x2: c, y2: c + R, stroke: 'rgba(23,23,23,0.06)' }),
    // people
    ...dots.filter((d) => !d.isWorker).map((d) => h('circle', { key: `n-${d.p.handle}`, cx: d.x, cy: d.y, r: 4, fill: '#a3a3a3' }, h('title', null, `@${d.p.handle} · neighbour · ${d.p.distanceBand}`))),
    ...dots.filter((d) => d.isWorker).map((d) => h('g', { key: `w-${d.p.handle}` },
      h('circle', { cx: d.x, cy: d.y, r: 9, fill: '#ffffff', stroke: (tradeColor as Record<string, string>)[d.p.trade ?? ''] ?? '#737373', strokeWidth: 2 }),
      h('circle', { cx: d.x, cy: d.y, r: 4, fill: (tradeColor as Record<string, string>)[d.p.trade ?? ''] ?? '#737373' }),
      h('text', { x: labelPos.get(d.p.handle)!.x, y: labelPos.get(d.p.handle)!.y, fill: '#404040', fontSize: 12, fontFamily: font.sans, textAnchor: labelPos.get(d.p.handle)!.right ? 'start' : 'end' }, `@${d.p.handle}`),
      h('title', null, `@${d.p.handle} · ${d.p.trade ?? 'worker'} · ${d.p.distanceBand}`),
    )),
    // you
    h('circle', { cx: c, cy: c, r: 14, fill: colors.accent }),
    h('circle', { cx: c, cy: c, r: 6, fill: colors.ink, stroke: '#ffffff', strokeWidth: 2 }),
  );
  return (
    <View style={{ gap: 12 }}>
      <View accessible accessibilityLabel={label}>{svg}</View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 16, justifyContent: 'center' }}>
        {(['plumber', 'electrician', 'carpenter'] as const).map((t) => (
          <View key={t} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><TradeDot trade={t} /><T size={12} tone="secondary">{t[0]!.toUpperCase() + t.slice(1)}</T></View>
        ))}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><TradeDot trade={null} size={6} /><T size={12} tone="secondary">Neighbour</T></View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.ink, borderWidth: 2, borderColor: colors.accent }} /><T size={12} tone="secondary">You</T></View>
      </View>
      <T size={12} tone="muted" style={{ textAlign: 'center' }}>Distance bands only. Directions on the radar are not real, so nobody can be located from it</T>
    </View>
  );
}
