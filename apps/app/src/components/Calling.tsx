import React from 'react';
import { View, type ViewStyle } from 'react-native';
import type { DistanceBand } from '@hearby/shared';
import type { ChannelPerson } from '../lib/types';
import { bandTile } from '../lib/format';
import { colors, radius } from '../theme';
import { Icon } from './Icon';
import { Art } from './Art';
import { Button, T, useWide } from './ui';

/**
 * "Calling the channel" — reference screen 1 (searching your nearby partners): one full-colour moment,
 * a centre button with rings, and the workers being called placed by distance band (decorative angles).
 */
const RING: Partial<Record<DistanceBand, number>> = { '<10 m': 0.44, '~20 m': 0.57, '~40 m': 0.7, '~80 m': 0.83, '~150 m': 0.93 };

function hash(s: string): number { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 100_003; return h; }
function initials(handle: string): string {
  return handle.replace(/[^a-z]/gi, ' ').trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? '').join('') || '?';
}

export function Calling({ title, sub, people, state, onCancel, extra }: {
  title: string; sub: string; people: ChannelPerson[]; state: 'ringing' | 'quiet'; onCancel: () => void; extra?: React.ReactNode;
}) {
  const wide = useWide();
  const S = wide ? 460 : 320;
  const c = S / 2;
  const B = wide ? 88 : 64; // centre button
  const n = people.length;
  const start = (hash(people.map((p) => p.handle).join()) % 360) * (Math.PI / 180);
  const pulse = {
    animationKeyframes: { from: { transform: 'scale(0.35)', opacity: 0.55 }, to: { transform: 'scale(1)', opacity: 0 } },
    animationDuration: '2.4s', animationIterationCount: 'infinite', animationTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
  } as unknown as ViewStyle;
  return (
    <View accessibilityLiveRegion="polite" accessibilityLabel={`${title}. ${sub}`}
      style={{ backgroundColor: colors.blue, borderRadius: radius.panel, paddingVertical: wide ? 32 : 24, paddingHorizontal: 16, alignItems: 'center', gap: 8, overflow: 'hidden' }}>
      <T size={wide ? 36 : 28} weight={800} tone="white" style={{ textAlign: 'center', fontStyle: 'italic', letterSpacing: -1 }}>{title}</T>
      <T size={14} style={{ color: 'rgba(255,255,255,0.85)', textAlign: 'center' }}>{sub}</T>
      <View style={{ width: S, height: S, marginVertical: 8 }}>
        {[0.94, 0.7, 0.44].map((f) => (
          <View key={f} style={{ position: 'absolute', left: c - f * c, top: c - f * c, width: f * S, height: f * S, borderRadius: f * c, borderWidth: 1, borderColor: 'rgba(255,255,255,0.22)', backgroundColor: f === 0.7 ? 'rgba(255,255,255,0.05)' : 'transparent' }} />
        ))}
        {state === 'ringing' && <View style={[{ position: 'absolute', left: 0, top: 0, width: S, height: S, borderRadius: c, borderWidth: 2, borderColor: colors.accent }, pulse]} />}
        {people.map((p, i) => {
          const r = (RING[p.distanceBand] ?? 0.94) * c;
          const a = start + (i / Math.max(n, 1)) * Math.PI * 2;
          const x = c + r * Math.cos(a), y = c + r * Math.sin(a);
          return (
            <View key={p.handle} accessible accessibilityLabel={`@${p.handle}, ${bandTile(p.distanceBand)} away`} style={{ position: 'absolute', left: x - 22, top: y - 22, alignItems: 'center', width: 44 }}>
              <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: colors.white, borderWidth: 2, borderColor: 'rgba(255,255,255,0.5)', alignItems: 'center', justifyContent: 'center' }}>
                <T size={13} weight={600} style={{ color: colors.blue }}>{initials(p.handle)}</T>
              </View>
              <View style={{ position: 'absolute', top: 48, left: -48, width: 140, alignItems: 'center' }}>
                <T size={11} weight={500} tone="white" numberOfLines={1}>@{p.handle}</T>
                <T mono size={11} style={{ color: 'rgba(255,255,255,0.8)' }}>{bandTile(p.distanceBand)}</T>
              </View>
            </View>
          );
        })}
        <View style={{ position: 'absolute', left: c - B / 2, top: c - B / 2, width: B, height: B, borderRadius: B / 2, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center',
          boxShadow: '0 8px 24px rgba(0,0,0,0.12)' } as unknown as ViewStyle}>
          <Art name="radio" size={B - 14} fallback={<Icon name="megaphone" size={wide ? 32 : 26} color={colors.onAccent} strokeWidth={1.75} />} />
        </View>
      </View>
      {extra}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Button title="Cancel call" icon="x" onPress={onCancel} />
      </View>
    </View>
  );
}
