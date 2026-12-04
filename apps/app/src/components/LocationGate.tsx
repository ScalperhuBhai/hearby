import React, { useEffect, useState } from 'react';
import { Pressable, View, type ViewStyle } from 'react-native';
import { useSession } from '../state/session';
import { locationPermission, requestLiveFix, type PermState } from '../lib/location';
import { getItem, setItem } from '../lib/storage';
import { colors, ease } from '../theme';
import { Art } from './Art';
import { Icon } from './Icon';
import { T } from './ui';

/**
 * "Tune in" (spec UI-29): a centre-screen prompt that explains why Hearby needs location, in the CB-radio voice, before
 * the browser's own prompt appears. Shows once per tab while location is not allowed; the GPS chip on the map opens it
 * again. "Use the demo street" keeps today's behaviour (a private demo location), so nobody is ever stuck.
 */
const K = 'hearby.locgate';
const ITALIC = { fontStyle: 'italic' } as const;
type Phase = 'ask' | 'waiting' | 'denied' | 'failed' | 'done';

export function LocationGate() {
  const { session, liveFix, setLiveFix, askLocation, setAskLocation } = useSession();
  const [perm, setPerm] = useState<PermState | null>(null);
  const [phase, setPhase] = useState<Phase>('ask');
  const [acc, setAcc] = useState<number | null>(null);
  const [dismissed, setDismissed] = useState(() => getItem('session', K) === 'later');

  useEffect(() => { if (session) void locationPermission().then(setPerm); }, [session]);
  useEffect(() => { if (askLocation) { setPhase(perm === 'denied' ? 'denied' : 'ask'); } }, [askLocation, perm]);

  const auto = !!session && !liveFix && !dismissed && (perm === 'prompt' || perm === 'denied');
  const open = !!session && (askLocation || auto || phase === 'done');
  if (!open) return null;
  const shown: Phase = phase === 'ask' && perm === 'denied' && !askLocation ? 'denied' : phase;

  const close = () => { setItem('session', K, 'later'); setDismissed(true); setAskLocation(false); setPhase('ask'); };
  const allow = async () => {
    setPhase('waiting');
    try {
      const f = await requestLiveFix();
      setLiveFix(f); setAcc(f.accuracy); setPerm('granted'); setPhase('done');
      setTimeout(() => { setAskLocation(false); setDismissed(true); setItem('session', K, 'later'); setPhase('ask'); }, 1600);
    } catch (e) {
      const code = (e as { code?: number }).code;
      setPhase(code === 1 ? 'denied' : 'failed');
      if (code === 1) setPerm('denied');
    }
  };

  const ring = (delay: number) => ({
    animationKeyframes: { from: { transform: 'scale(0.55)', opacity: 0.9 }, to: { transform: 'scale(1.35)', opacity: 0 } },
    animationDuration: '2.4s', animationIterationCount: 'infinite', animationTimingFunction: ease, animationDelay: `${delay}s`,
  } as unknown as ViewStyle);
  const pop = {
    animationKeyframes: { from: { transform: 'translateY(24px) scale(0.96)', opacity: 0 }, to: { transform: 'translateY(0) scale(1)', opacity: 1 } },
    animationDuration: '380ms', animationTimingFunction: ease,
  } as unknown as ViewStyle;

  const title = shown === 'done' ? 'You’re tuned in' : shown === 'denied' ? 'Location is blocked' : shown === 'failed' ? 'No GPS fix yet' : 'Tune in to your street';
  const body = shown === 'done' ? `Live GPS is on${acc != null ? `, accurate to about ${acc} m` : ''}. Your channel follows you.`
    : shown === 'denied' ? 'Your browser said no. Click the lock icon next to the address bar, set Location to Allow, then press Try again.'
    : shown === 'failed' ? 'We couldn’t get a fix. Try again near a window, or use the demo street for now.'
    : 'Hearby works like CB radio: your channel is everyone within 50 m of your door. Turn on location so we can tune you in.';

  return (
    <View accessibilityViewIsModal accessibilityRole={'dialog' as never} accessibilityLabel={title}
      style={{ position: 'fixed' as unknown as 'absolute', left: 0, top: 0, right: 0, bottom: 0, zIndex: 1000, alignItems: 'center', justifyContent: 'center', padding: 16,
        backgroundColor: 'rgba(15,14,14,0.55)', backdropFilter: 'blur(6px)' } as unknown as ViewStyle}>
      <View style={[{ width: '100%', maxWidth: 440, backgroundColor: colors.blue, borderRadius: 28, borderWidth: 3, borderColor: colors.ink, padding: 24, paddingTop: 20,
        boxShadow: '10px 10px 0 #0F0E0E', overflow: 'hidden' } as unknown as ViewStyle, pop]}>
        {/* radio + rings */}
        <View style={{ height: 150, alignItems: 'center', justifyContent: 'center' }}>
          {shown !== 'done' && [0, 0.8, 1.6].map((d) => (
            <View key={d} pointerEvents="none" style={[{ position: 'absolute', width: 150, height: 150, borderRadius: 75, borderWidth: 3, borderColor: colors.accent }, ring(d)]} />
          ))}
          {shown === 'done'
            ? <View style={{ width: 96, height: 96, borderRadius: 48, backgroundColor: colors.accent, borderWidth: 3, borderColor: colors.ink, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="check" size={48} color={colors.ink} strokeWidth={3} />
              </View>
            : <Art name="radio" size={120} />}
        </View>
        <T size={12} mono weight={800} style={{ color: colors.accent, letterSpacing: 2, textAlign: 'center', marginTop: 6 }}>
          {shown === 'done' ? 'ON AIR' : 'CB RADIO · RESURRECTED'}
        </T>
        <T size={34} weight={800} tone="white" style={[{ textAlign: 'center', letterSpacing: -1, marginTop: 6, lineHeight: 36 }, ITALIC]}>{title}</T>
        <T size={16} tone="white" style={{ textAlign: 'center', marginTop: 10, lineHeight: 23, opacity: 0.95 }}>{body}</T>

        {shown !== 'done' && (
          <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.12)', borderRadius: 14, padding: 12, marginTop: 16 }}>
            <Icon name="shield" size={20} color={colors.accent} />
            <T size={13} tone="white" style={{ flex: 1, lineHeight: 18 }}>Your address is never shown. Neighbours only see a distance band, like “~40 m”.</T>
          </View>
        )}

        {shown !== 'done' && (
          <View style={{ gap: 10, marginTop: 18 }}>
            <Pressable accessibilityRole="button" accessibilityLabel={shown === 'ask' ? 'Allow location' : 'Try again'} onPress={allow} disabled={shown === 'waiting'}
              style={(st) => ({ height: 56, borderRadius: 28, backgroundColor: (st as { hovered?: boolean }).hovered ? colors.accentHover : colors.accent, borderWidth: 3, borderColor: colors.ink,
                flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, opacity: shown === 'waiting' ? 0.7 : 1,
                transform: [{ scale: (st as { pressed: boolean }).pressed ? 0.97 : 1 }] })}>
              <Icon name="pin" size={20} color={colors.ink} strokeWidth={2.2} />
              <T size={19} weight={800} style={ITALIC}>{shown === 'waiting' ? 'Waiting for your browser…' : shown === 'ask' ? 'Allow location' : 'Try again'}</T>
            </Pressable>
            {shown === 'waiting' && <T size={12} tone="white" style={{ textAlign: 'center', opacity: 0.85 }}>Look for the prompt near the address bar</T>}
            <Pressable accessibilityRole="button" accessibilityLabel="Not now, use the demo street" onPress={close}
              style={(st) => ({ height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center',
                backgroundColor: (st as { hovered?: boolean }).hovered ? 'rgba(255,255,255,0.12)' : 'transparent' })}>
              <T size={15} weight={800} tone="white">Not now · use the demo street</T>
            </Pressable>
          </View>
        )}
      </View>
    </View>
  );
}
