import React, { useEffect, useRef } from 'react';
import { Animated, Platform, Text, View, type ViewStyle } from 'react-native';
import type { SignalLevel } from '@hearby/shared';
import { colors, radius, PERSPECTIVE } from '../theme';
import { meterBars } from '../lib/format';
import { Big, Label } from './ui';
import { tilt, useReducedMotion } from './motion';

export function SignalMeter({ level, dark }: { level: SignalLevel; dark?: boolean }) {
  const bars = meterBars(level);
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={`Signal ${level}`} accessibilityValue={{ min: 0, max: 5, now: bars }}
      style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 5, height: 36 }}>
      {[1, 2, 3, 4, 5].map((i) => (
        <View key={i} style={{ width: 10, height: 8 + i * 5.6, borderRadius: 4, backgroundColor: i <= bars ? colors.mint : (dark ? '#333' : '#cfcfcc') }} />
      ))}
    </View>
  );
}

/** Big channel dial tile: "CH 09 · Sector 9" + mint signal meter. */
export function ChannelDial({ ch, sector, level, count }: { ch: string; sector: string; level: SignalLevel; count: number }) {
  const reduced = useReducedMotion();
  const spin = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduced) { spin.setValue(0); return; }
    const a = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 60000, useNativeDriver: Platform.OS !== 'web' }));
    a.start();
    return () => a.stop();
  }, [reduced, spin]);
  const rot = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  return (
    <View
      accessible
      accessibilityLabel={`${ch}, ${sector}. ${count} ${count === 1 ? 'person' : 'people'} on the channel. Signal ${level}.`}
      style={[{ backgroundColor: colors.blue, borderRadius: radius.card, padding: 24, overflow: 'hidden', boxShadow: '0 30px 60px -20px rgba(31,75,255,0.45)' } as ViewStyle, tilt(4, -4, reduced)]}
    >
      <Animated.View style={{ position: 'absolute', right: -60, top: -60, width: 220, height: 220, borderRadius: 110, borderWidth: 3, borderColor: 'rgba(255,255,255,0.25)', transform: [{ rotate: rot }] }}>
        <View style={{ position: 'absolute', top: 6, left: 104, width: 10, height: 26, borderRadius: 5, backgroundColor: colors.white }} />
      </Animated.View>
      <Label color="rgba(255,255,255,0.8)">Your channel</Label>
      <Big size={84} color={colors.white}>{ch}</Big>
      <Text style={{ color: colors.white, fontSize: 16, fontWeight: '600', marginBottom: 14 }}>{sector}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
        <View>
          <Text style={{ color: colors.white, fontSize: 40, fontWeight: '800', letterSpacing: -1 }}>{count}</Text>
          <Label color="rgba(255,255,255,0.8)">on the channel</Label>
        </View>
        <SignalMeter level={level} />
      </View>
    </View>
  );
}

/** Slowly rotating ring of cards (web, 3D). Flat row when motion is reduced or on native. */
export function CardCylinder({ items }: { items: { title: string; sub: string; color: string; ink?: string }[] }) {
  const reduced = useReducedMotion();
  const isWeb = Platform.OS === 'web';
  if (!isWeb || reduced) {
    return (
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, justifyContent: 'center' }}>
        {items.slice(0, 4).map((it, i) => <MiniCard key={i} {...it} />)}
      </View>
    );
  }
  const n = items.length;
  const R = 150;
  const ring = {
    width: 120, height: 140, transformStyle: 'preserve-3d',
    animationKeyframes: { from: { transform: 'rotateY(0deg)' }, to: { transform: 'rotateY(360deg)' } },
    animationDuration: '50s', animationIterationCount: 'infinite', animationTimingFunction: 'linear',
  } as unknown as ViewStyle;
  return (
    <View accessible accessibilityLabel="Neighbours on the channel, shown as a slowly turning ring of cards" style={{ height: 190, alignItems: 'center', justifyContent: 'center', perspective: PERSPECTIVE } as unknown as ViewStyle}>
      <View style={ring}>
        {items.map((it, i) => (
          <View key={i} style={{ position: 'absolute', transform: `rotateY(${(360 / n) * i}deg) translateZ(${R}px)` } as unknown as ViewStyle}>
            <MiniCard {...it} />
          </View>
        ))}
      </View>
    </View>
  );
}

function MiniCard({ title, sub, color, ink }: { title: string; sub: string; color: string; ink?: string }) {
  return (
    <View style={{ width: 120, height: 140, borderRadius: radius.card, backgroundColor: color, padding: 14, justifyContent: 'space-between', boxShadow: '0 20px 40px -16px rgba(0,0,0,0.3)' } as ViewStyle}>
      <Text style={{ fontSize: 32, fontWeight: '900', letterSpacing: -1.5, color: ink ?? colors.ink }} numberOfLines={1} adjustsFontSizeToFit>{title}</Text>
      <Text style={{ fontSize: 12, fontWeight: '600', color: ink ?? colors.ink }} numberOfLines={2}>{sub}</Text>
    </View>
  );
}

export { MiniCard };

/** Ripple growing outward to a 50 m radius. */
export function Ripple({ active, label = '50 m' }: { active: boolean; label?: string }) {
  const reduced = useReducedMotion();
  const vals = useRef([new Animated.Value(0), new Animated.Value(0), new Animated.Value(0)]).current;
  useEffect(() => {
    if (!active || reduced) { vals.forEach((v) => v.setValue(0)); return; }
    const anims = vals.map((v, i) => Animated.loop(Animated.sequence([
      Animated.delay(i * 900),
      Animated.timing(v, { toValue: 1, duration: 2700, useNativeDriver: Platform.OS !== 'web' }),
    ])));
    anims.forEach((a) => a.start());
    return () => anims.forEach((a) => a.stop());
  }, [active, reduced, vals]);
  return (
    <View accessible accessibilityLabel={active ? 'Call sent. Reaching workers within 50 metres.' : 'Ripple idle'} style={{ height: 220, alignItems: 'center', justifyContent: 'center' }}>
      {vals.map((v, i) => (
        <Animated.View key={i} style={{
          position: 'absolute', width: 200, height: 200, borderRadius: 100, borderWidth: 3, borderColor: colors.orange,
          opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.7, 0] }),
          transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.15, 1] }) }],
        }} />
      ))}
      {(!active || reduced) && <View style={{ position: 'absolute', width: 200, height: 200, borderRadius: 100, borderWidth: 3, borderColor: colors.orange, opacity: active ? 0.6 : 0.15 }} />}
      <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: colors.orange, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: colors.white, fontWeight: '900', fontSize: 14 }}>{label}</Text>
      </View>
    </View>
  );
}
