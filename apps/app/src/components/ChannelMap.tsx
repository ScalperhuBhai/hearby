import React, { useState } from 'react';
import { Image, Pressable, View, type ImageStyle, type LayoutChangeEvent, type ViewStyle } from 'react-native';
import type { DistanceBand, SignalLevel } from '@hearby/shared';
import type { ChannelPerson } from '../lib/types';
import { bandTile, etaMinutes, isInRange } from '../lib/format';
import { colors, ease, trade as tradeColor } from '../theme';
import { Art, artUrl, TRADE_ART } from './Art';
import { Icon } from './Icon';
import { SignalMeter, T } from './ui';

/**
 * The overview map (spec UI-27, owner reference uix.PNG): you in the middle of your street, a dashed 50 m channel
 * ring, workers as bubbles at their distance band, neighbours as anonymous "?" squares, and the channel's numbers as
 * stickers on the map. Positions are decorative (angles from the handle): distance bands only, never a location.
 */
const RING: Record<DistanceBand, number> = { '<10 m': 0.36, '~20 m': 0.5, '~40 m': 0.66, '~80 m': 0.86, '~150 m': 0.98 } as Record<DistanceBand, number>;
const EDGE = 0.75;
const ITALIC = { fontStyle: 'italic' } as const;

function hash(s: string): number { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 100_003; return h; }
function initials(handle: string): string {
  return handle.replace(/[^a-z]/gi, ' ').trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? '').join('') || '?';
}
const isWorker = (p: ChannelPerson) => p.role === 'worker' || p.role === 'both';

/**
 * Place people on their distance ring without overlaps: workers first (nearest first), each takes the free spot that is
 * farthest from everyone already placed; then neighbours fill the gaps. Two arcs (right -45°..75°, left 105°..225°)
 * keep the title (top) and the call button (bottom) clear. Deterministic: ties break by the handle.
 */
function place(people: ChannelPerson[], cx: number, cy: number, RX: number, RY: number): Map<string, { x: number; y: number }> {
  const cands: number[] = [];
  for (let d = -45; d <= 75; d += 5) cands.push(d);
  for (let d = 105; d <= 225; d += 5) cands.push(d);
  const at = (f: number, deg: number) => ({ x: cx + f * RX * Math.cos((deg * Math.PI) / 180), y: cy + f * RY * Math.sin((deg * Math.PI) / 180) });
  const placed: { x: number; y: number; r: number }[] = [{ x: cx, y: cy, r: 30 }];
  const out = new Map<string, { x: number; y: number }>();
  const order = [...people].sort((a, b) => Number(isWorker(b)) - Number(isWorker(a))
    || (RING[a.distanceBand] ?? 1) - (RING[b.distanceBand] ?? 1) || hash(a.handle) - hash(b.handle));
  for (const p of order) {
    const f = RING[p.distanceBand] ?? 0.98;
    const size = isWorker(p) ? 46 : 16;
    let best = at(f, cands[0]!), bestScore = -Infinity;
    const pref = hash(p.handle) % cands.length;
    cands.forEach((deg, i) => {
      const q = at(f, deg);
      let gap = Infinity;
      for (const o of placed) gap = Math.min(gap, Math.hypot(q.x - o.x, (q.y - o.y) * 1.25) - o.r - size);
      const score = Math.min(gap, 80) - Math.abs(i - pref) * 0.01; // room first, then a stable preference
      if (score > bestScore) { bestScore = score; best = q; }
    });
    out.set(p.handle, best);
    placed.push({ ...best, r: size });
  }
  return out;
}

export function ChannelMap({ ch, sector, members, level, people, booking, onCall, onOpenBooking, onWorker, tall }: {
  ch: string; sector: string; members: number; level: SignalLevel; people: ChannelPerson[];
  booking?: { label: string } | null; onCall: () => void; onOpenBooking?: () => void; onWorker?: (p: ChannelPerson) => void; tall?: boolean;
}) {
  const [box, setBox] = useState({ w: 0, h: 0 });
  const onLayout = (e: LayoutChangeEvent) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height });
  const workers = people.filter(isWorker);
  const inRange = workers.filter((p) => isInRange(p.distanceBand));
  const nearest = [...workers].sort((a, b) => etaMinutes(a.distanceBand) - etaMinutes(b.distanceBand))[0];
  const cx = box.w / 2, cy = box.h * 0.5;
  // An ellipse that uses the whole panel: wide on desktop, tall on a phone
  const RX = Math.max(80, box.w / 2 - 48), RY = Math.max(80, box.h / 2 - 96);
  const spots = place(people, cx, cy, RX, RY);
  const pos = (p: ChannelPerson) => spots.get(p.handle) ?? { x: cx, y: cy };
  const pulse = {
    animationKeyframes: { from: { transform: 'scale(0.4)', opacity: 0.7 }, to: { transform: 'scale(1)', opacity: 0 } },
    animationDuration: '2.6s', animationIterationCount: 'infinite', animationTimingFunction: ease,
  } as unknown as ViewStyle;
  const label = `${ch}, ${sector}. ${members} on the channel, ${inRange.length} workers within 50 metres${nearest ? `, nearest ${nearest.trade} about ${etaMinutes(nearest.distanceBand)} minutes away` : ''}. Distance bands only.`;

  return (
    <View onLayout={onLayout} accessibilityLabel={label}
      style={{ height: tall ? 640 : 600, borderRadius: 28, overflow: 'hidden', backgroundColor: '#E9EEF2', borderWidth: 2, borderColor: colors.ink } as ViewStyle}>
      <Image source={{ uri: artUrl('map') }} resizeMode="cover" style={{ position: 'absolute', left: 0, top: 0, width: '100%', height: '100%', opacity: 0.85 } as ImageStyle} />
      <View style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, backgroundColor: 'rgba(255,255,255,0.28)' }} />

      {box.w > 0 && (
        <>
          {/* 50 m channel ring + you */}
          <View pointerEvents="none" style={{ position: 'absolute', left: cx - EDGE * RX, top: cy - EDGE * RY, width: EDGE * RX * 2, height: EDGE * RY * 2, borderRadius: '50%' as unknown as number,
            borderWidth: 2, borderStyle: 'dashed', borderColor: colors.blue, backgroundColor: 'rgba(31,75,255,0.07)' }} />
          <View pointerEvents="none" style={{ position: 'absolute', left: cx - EDGE * RX - 18, top: cy - 10, backgroundColor: colors.blue, borderRadius: 8, paddingHorizontal: 6, height: 20, justifyContent: 'center' }}>
            <T size={11} weight={800} tone="white" style={ITALIC}>50 m</T>
          </View>
          <View pointerEvents="none" style={[{ position: 'absolute', left: cx - 40, top: cy - 40, width: 80, height: 80, borderRadius: 40, backgroundColor: 'rgba(31,75,255,0.25)' }, pulse]} />
          <View accessibilityLabel="You" style={{ position: 'absolute', left: cx - 11, top: cy - 11, width: 22, height: 22, borderRadius: 11, backgroundColor: colors.blue, borderWidth: 4, borderColor: colors.white,
            boxShadow: '0 2px 6px rgba(15,14,14,0.35)' } as unknown as ViewStyle} />

          {/* neighbours: anonymous */}
          {people.filter((p) => !isWorker(p)).map((p) => {
            const { x, y } = pos(p);
            return (
              <View key={p.handle} accessible accessibilityLabel={`A neighbour, ${bandTile(p.distanceBand)} away`}
                style={{ position: 'absolute', left: x - 11, top: y - 11, width: 22, height: 22, borderRadius: 6, backgroundColor: colors.blue, alignItems: 'center', justifyContent: 'center',
                  transform: [{ rotate: `${(hash(p.handle) % 20) - 10}deg` }], boxShadow: '0 2px 4px rgba(15,14,14,0.25)' } as unknown as ViewStyle}>
                <T size={13} weight={800} tone="white">?</T>
              </View>
            );
          })}

          {/* workers: bubbles with trade art */}
          {workers.map((p) => {
            const { x, y } = pos(p);
            const near = nearest?.handle === p.handle;
            const S = near ? 68 : 48;
            const c = (tradeColor as Record<string, string>)[p.trade ?? ''] ?? colors.muted;
            const name = p.handle.split('_')[0]!.toUpperCase();
            return (
              <Pressable key={p.handle} accessibilityRole="button" onPress={() => onWorker?.(p)}
                accessibilityLabel={`@${p.handle}, ${p.trade}, ${bandTile(p.distanceBand)} away, about ${etaMinutes(p.distanceBand)} minutes${near ? '. Nearest worker' : ''}`}
                style={{ position: 'absolute', left: x - 60, top: y - S / 2 - (near ? 27 : 0), width: 120, alignItems: 'center' }}>
                {near && (
                  <View style={{ backgroundColor: colors.accent, borderRadius: 8, paddingHorizontal: 6, marginBottom: 3, borderWidth: 2, borderColor: colors.ink }}>
                    <T size={13} weight={800} style={ITALIC} numberOfLines={1}>NEAREST · {(p.trade ?? '').toUpperCase()}</T>
                  </View>
                )}
                <View style={{ width: S, height: S, borderRadius: S / 2, backgroundColor: colors.white, borderWidth: near ? 4 : 3, borderColor: near ? colors.blue : c, alignItems: 'center', justifyContent: 'center',
                  boxShadow: '0 4px 10px rgba(15,14,14,0.25)' } as unknown as ViewStyle}>
                  <T size={near ? 20 : 14} weight={800} style={[{ color: c }, ITALIC]}>{initials(p.handle)}</T>
                  {TRADE_ART[p.trade ?? ''] && (
                    <View style={{ position: 'absolute', left: -6, bottom: -6, width: near ? 32 : 24, height: near ? 32 : 24, borderRadius: 16, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: colors.hairlineStrong }}>
                      <Art name={TRADE_ART[p.trade ?? '']!} size={near ? 26 : 18} />
                    </View>
                  )}
                </View>
                <View style={{ backgroundColor: 'rgba(255,255,255,0.9)', borderRadius: 6, paddingHorizontal: 5, marginTop: 4 }}>
                  <T size={11} weight={600} numberOfLines={1}>{name} · <T size={11} weight={600} mono>{etaMinutes(p.distanceBand) <= 1 ? '1 MIN' : `${etaMinutes(p.distanceBand)} MINS`}</T></T>
                </View>
              </Pressable>
            );
          })}
        </>
      )}

      {/* title, top-left (reference: "Greenpoint, NYC") */}
      <View pointerEvents="box-none" style={{ position: 'absolute', left: 16, top: 14, right: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
        <View style={{ backgroundColor: 'rgba(255,255,255,0.88)', borderRadius: 14, paddingHorizontal: 10, paddingVertical: 6 }}>
          <T size={26} weight={800} style={[{ color: colors.blue, letterSpacing: -0.8 }, ITALIC]}>{ch},<T size={18} weight={800} style={[{ color: colors.secondary }, ITALIC]}> {sector}</T></T>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2 }}>
            <SignalMeter level={level} size="sm" />
            <T size={12} weight={600}><T size={12} weight={800} mono>{members}</T> on the channel</T>
          </View>
        </View>
        <View style={{ alignItems: 'flex-end', gap: 8 }}>
          <View accessible accessibilityLabel={`${inRange.length} workers within 50 metres`}
            style={{ backgroundColor: colors.accent, borderRadius: 12, borderWidth: 2, borderColor: colors.ink, paddingHorizontal: 10, paddingVertical: 4, transform: [{ rotate: '3deg' }], boxShadow: '3px 3px 0 #0F0E0E' } as unknown as ViewStyle}>
            <T size={22} weight={800} style={ITALIC}>{inRange.length}<T size={12} weight={800} style={ITALIC}> WORKERS · 50 M</T></T>
          </View>
          {booking && (
            <Pressable accessibilityRole="button" accessibilityLabel={`Open your booking: ${booking.label}`} onPress={onOpenBooking}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.ink, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 6, transform: [{ rotate: '-2deg' }] }}>
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.accent }} />
              <T size={12} weight={800} tone="white" style={ITALIC}>{booking.label}</T>
              <Icon name="chevron" size={14} color={colors.accent} />
            </Pressable>
          )}
        </View>
      </View>

      {/* the one action, bottom (reference: "Ping 6 People") */}
      <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: 16, alignItems: 'center', gap: 8 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Call the channel: post a quick job to everyone nearby" onPress={onCall}
          style={(st) => [{ height: 56, paddingHorizontal: 28, borderRadius: 28, backgroundColor: (st as { hovered?: boolean }).hovered ? colors.blueDeep : colors.blue, flexDirection: 'row', alignItems: 'center', gap: 10,
            borderWidth: 3, borderColor: colors.white, boxShadow: '0 8px 20px rgba(31,75,255,0.45)', transitionProperty: 'background-color, transform', transitionDuration: '160ms' } as unknown as ViewStyle,
            (st as { pressed: boolean }).pressed ? { transform: [{ scale: 0.97 }] } : null]}>
          <Icon name="megaphone" size={20} color={colors.accent} strokeWidth={2} />
          <T size={18} weight={800} tone="white" style={ITALIC}>{inRange.length ? `Call ${inRange.length} worker${inRange.length === 1 ? '' : 's'}` : 'Call the channel'}</T>
        </Pressable>
        <T size={11} weight={600} style={{ backgroundColor: 'rgba(255,255,255,0.85)', borderRadius: 6, paddingHorizontal: 6 }}>Distance bands only · nobody's address is shown</T>
      </View>
    </View>
  );
}
