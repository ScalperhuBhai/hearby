import React, { useState } from 'react';
import { Pressable, View, useWindowDimensions, type ViewStyle } from 'react-native';
import { colors, ease } from '../theme';
import { Art } from './Art';
import { Icon } from './Icon';
import { T, useWide } from './ui';

/**
 * First-visit intro (spec UI-24): three bold screens in the owner's reference style (electric blue, huge italic
 * type, rendered 3D object stickers, status cards, a lime button). Phone: one screen at a time with Next.
 * Desktop: the three side by side with one button. "Get me in" opens a private demo street on the overview.
 */
const DISPLAY = { fontStyle: 'italic', letterSpacing: 0 } as const;

function Head({ children, size, color = colors.white, style }: { children: React.ReactNode; size: number; color?: string; style?: object }) {
  return <T size={size} weight={800} style={[{ color, lineHeight: size * 0.98 }, DISPLAY, { letterSpacing: -0.03 * size }, style]}>{children}</T>;
}

function Sticker({ children, bg, fg = colors.text, rotate = 0, style }: { children: React.ReactNode; bg: string; fg?: string; rotate?: number; style?: ViewStyle }) {
  return (
    <View style={[{ position: 'absolute', backgroundColor: bg, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6, borderWidth: 2, borderColor: colors.ink,
      transform: [{ rotate: `${rotate}deg` }], boxShadow: '3px 3px 0 #0F0E0E' } as ViewStyle, style]}>
      <T size={13} weight={800} style={[{ color: fg }, DISPLAY, { letterSpacing: -0.2 }]}>{children}</T>
    </View>
  );
}

function Bubble({ initials, style, ring = colors.accent }: { initials: string; style: ViewStyle; ring?: string }) {
  return (
    <View style={[{ position: 'absolute', width: 64, height: 64, borderRadius: 32, backgroundColor: colors.white, borderWidth: 4, borderColor: ring, alignItems: 'center', justifyContent: 'center' }, style]}>
      <T size={18} weight={800} style={{ color: colors.blue }}>{initials}</T>
    </View>
  );
}

function StatusRow({ tone, title, sub }: { tone: 'go' | 'mid' | 'far'; title: string; sub: string }) {
  const lime = tone === 'go';
  const dot = tone === 'go' ? colors.ink : tone === 'mid' ? '#F5B400' : '#E5484D';
  return (
    <View accessible accessibilityLabel={`${title}. ${sub}`}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: lime ? colors.accent : 'rgba(255,255,255,0.92)', borderRadius: 14, paddingVertical: 12, paddingHorizontal: 14,
        borderWidth: lime ? 2 : 0, borderColor: colors.ink }}>
      <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: dot, borderWidth: lime ? 0 : 2, borderColor: colors.white }} />
      <View style={{ flex: 1 }}>
        <T size={14} weight={800} style={DISPLAY}>{title}</T>
        <T size={12} tone="secondary" style={lime ? { color: colors.ink } : undefined}>{sub}</T>
      </View>
      {lime && <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' }}><Icon name="check" size={16} color={colors.accent} strokeWidth={2.5} /></View>}
    </View>
  );
}

function Slide1({ w, h }: { w: number; h: number }) {
  const big = Math.min(w / 4.2, 92);
  return (
    <View style={{ width: w, height: h, backgroundColor: colors.blue, overflow: 'hidden', padding: 24 }}>
      <T size={20} weight={800} style={[{ color: colors.white }, DISPLAY, { letterSpacing: 0 }]}>HEARBY</T>
      <View style={{ marginTop: h * 0.05 }}>
        <Head size={big * 0.62}>Your street's</Head>
        <Head size={big} color={colors.accent}>LIVE</Head>
        <Head size={big * 0.62}>channel</Head>
        <T size={14} style={{ color: 'rgba(255,255,255,0.85)', marginTop: 12, maxWidth: w * 0.7 }}>Plumbers, electricians and carpenters within 50 m of your door</T>
      </View>
      <Art name="tap" size={w * 0.22} rotate={10} float={0} style={{ position: 'absolute', right: 12, top: 48 + h * 0.05 + big * 0.62 }} />
      <Art name="bulb" size={w * 0.2} rotate={-12} float={1.2} style={{ position: 'absolute', right: w * 0.08, top: h * 0.36 }} />
      <Art name="street" w={w * 1.5} h={w * 1.5} style={{ position: 'absolute', left: -w * 0.25, top: h - w * 0.62, borderRadius: w * 0.75, overflow: 'hidden', borderWidth: 4, borderColor: 'rgba(255,255,255,0.25)' }} />
      <Art name="hammer" size={w * 0.22} rotate={18} float={2} style={{ position: 'absolute', right: w * 0.06, top: h * 0.56 }} />
      <Bubble initials="RP" style={{ left: w * 0.1, top: h * 0.6 }} />
      <Sticker bg={colors.accent} rotate={-8} style={{ left: w * 0.06, top: h * 0.6 + 70 }}>@rajan_plumber · 40 m</Sticker>
      <View style={{ position: 'absolute', alignSelf: 'center', left: w * 0.5 - 110, width: 220, bottom: 24 + (h > 640 ? 76 : 0), flexDirection: 'row', alignItems: 'center', gap: 8,
        backgroundColor: 'rgba(15,14,14,0.55)', borderRadius: 999, paddingVertical: 8, paddingHorizontal: 12 }}>
        <View style={{ flexDirection: 'row' }}>
          {['AR', 'SK', 'PM'].map((x, i) => <View key={x} style={{ width: 22, height: 22, borderRadius: 11, marginLeft: i ? -8 : 0, backgroundColor: [colors.accent, colors.white, '#F5B400'][i], borderWidth: 2, borderColor: colors.blue, alignItems: 'center', justifyContent: 'center' }}><T size={8} weight={800}>{x}</T></View>)}
        </View>
        <T size={12} weight={800} tone="white" style={DISPLAY}>18 NEIGHBOURS ON CH 36</T>
      </View>
    </View>
  );
}

function Slide2({ w, h }: { w: number; h: number }) {
  return (
    <View style={{ width: w, height: h, backgroundColor: colors.blue, overflow: 'hidden', padding: 20, justifyContent: 'space-between' }}>
      <View style={{ marginTop: h * 0.06, backgroundColor: 'rgba(255,255,255,0.18)', borderRadius: 22, padding: 14, gap: 10, borderWidth: 1, borderColor: 'rgba(255,255,255,0.35)' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Art name="house" size={40} />
          <View>
            <T size={18} weight={800} tone="white" style={DISPLAY}>Sector 4 · CH 36</T>
            <T size={12} style={{ color: 'rgba(255,255,255,0.85)' }}>within 50 m of your door</T>
          </View>
        </View>
        <StatusRow tone="go" title="IN RANGE" sub="Plumber at your door in 2 min" />
        <StatusRow tone="mid" title="NEARBY" sub="Electrician 80 m away, about 5 min" />
        <StatusRow tone="far" title="OUT OF RANGE" sub="Carpenter: see jobs done nearby" />
      </View>
      <Art name="antenna" size={w * 0.24} rotate={-10} float={0.5} style={{ position: 'absolute', right: -6, top: h * 0.06 + 24 }} />
      <Art name="scooter" size={w * 0.2} rotate={-8} float={1.6} style={{ position: 'absolute', left: -6, top: h * 0.33 }} />
      <Art name="toolbox" size={w * 0.18} rotate={12} float={2.4} style={{ position: 'absolute', right: -4, top: h * 0.47 }} />
      <View style={{ marginBottom: h > 640 ? 84 : 8, alignItems: 'center' }}>
        <Head size={Math.min(w / 5.2, 70)} style={{ textAlign: 'center' }}>Call the{'\n'}channel</Head>
        <T size={13} weight={600} style={{ color: 'rgba(255,255,255,0.85)', textAlign: 'center', marginTop: 12, letterSpacing: 0.6 }}>SOMETHING BROKE? ONE LINE.{'\n'}THE NEAREST WORKER ANSWERS.</T>
      </View>
    </View>
  );
}

function Slide3({ w, h }: { w: number; h: number }) {
  return (
    <View style={{ width: w, height: h, backgroundColor: colors.white, overflow: 'hidden', padding: 20 }}>
      <View style={{ marginTop: h * 0.04, alignItems: 'center' }}>
        <Head size={Math.min(w / 9, 46)} color={colors.ink} style={{ textAlign: 'center' }}>See who's</Head>
        <Head size={Math.min(w / 9, 46)} color={colors.blue} style={{ textAlign: 'center' }}>near your door</Head>
        <T size={12} weight={600} tone="secondary" style={{ textAlign: 'center', marginTop: 10, letterSpacing: 0.6 }}>TRUST FROM PRESENT-VERIFIED JOBS</T>
      </View>
      <Art name="map" w={w + 40} h={h * 0.72} style={{ position: 'absolute', left: -20, top: h * 0.24 }} />
      <Bubble initials="RP" ring={colors.accent} style={{ left: w * 0.12, top: h * 0.32 }} />
      <Art name="tap" size={34} style={{ position: 'absolute', left: w * 0.12 + 44, top: h * 0.32 - 8 }} />
      <Sticker bg={colors.accent} rotate={-6} style={{ left: w * 0.08, top: h * 0.32 + 70 }}>On my way · 2 min</Sticker>
      <Bubble initials="SE" ring={colors.blue} style={{ right: w * 0.12, top: h * 0.46 }} />
      <Sticker bg={colors.blue} fg={colors.white} rotate={5} style={{ right: w * 0.04, top: h * 0.46 + 70 }}>@sunil_electric · 20 m</Sticker>
      <Sticker bg={colors.white} rotate={-4} style={{ left: w * 0.1, top: h * 0.64 }}>Tap fixed · ★ 4.8</Sticker>
      <Art name="pin" size={56} float={0.8} style={{ position: 'absolute', left: w * 0.46, top: h * 0.52 }} />
      <Art name="star" size={46} rotate={14} float={1.8} style={{ position: 'absolute', right: w * 0.1, top: h * 0.68 }} />
    </View>
  );
}

const SLIDES = [Slide1, Slide2, Slide3];

export function Intro({ onDone, busy }: { onDone: () => void; busy: boolean }) {
  const wide = useWide();
  const { width, height } = useWindowDimensions();
  const [i, setI] = useState(0);
  const cta = (label: string, onPress: () => void) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} disabled={busy}
      style={(st) => [{ height: 56, borderRadius: 28, backgroundColor: (st as { hovered?: boolean }).hovered ? colors.accentHover : colors.accent, alignItems: 'center', justifyContent: 'center',
        borderWidth: 2, borderColor: colors.ink, paddingHorizontal: 32, minWidth: 240, opacity: busy ? 0.7 : 1,
        transitionProperty: 'transform, background-color', transitionDuration: '160ms', transitionTimingFunction: ease } as unknown as ViewStyle,
        (st as { pressed: boolean }).pressed ? { transform: [{ scale: 0.97 }] } : null]}>
      <T size={17} weight={800} style={[{ color: colors.ink }, DISPLAY, { letterSpacing: 0.4 }]}>{busy ? 'TUNING IN…' : label.toUpperCase()}</T>
    </Pressable>
  );

  if (wide) {
    const sw = Math.min(360, (width - 120) / 3), sh = Math.min(720, height - 150);
    return (
      <View style={{ flex: 1, backgroundColor: colors.page, alignItems: 'center', justifyContent: 'center', gap: 24, padding: 24 }}>
        <View style={{ flexDirection: 'row', gap: 24 }} accessibilityLabel="What Hearby does, in three screens">
          {SLIDES.map((S, k) => (
            <View key={k} style={{ borderRadius: 32, overflow: 'hidden', borderWidth: 6, borderColor: colors.ink, boxShadow: '0 24px 48px -24px rgba(15,14,14,0.45)' } as unknown as ViewStyle}>
              <S w={sw} h={sh} />
            </View>
          ))}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
          {cta('Get me in', onDone)}
          <T size={13} tone="secondary">Opens your own private demo street. No sign-up</T>
        </View>
      </View>
    );
  }

  const S = SLIDES[i]!;
  const last = i === SLIDES.length - 1;
  return (
    <View style={{ flex: 1, backgroundColor: i === 2 ? colors.white : colors.blue }}>
      <View key={i} style={{ flex: 1, animationKeyframes: { from: { opacity: 0, transform: 'translateX(24px)' }, to: { opacity: 1, transform: 'translateX(0px)' } }, animationDuration: '420ms', animationTimingFunction: ease } as unknown as ViewStyle}>
        <S w={width} h={height} />
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Skip the intro" onPress={onDone} style={{ position: 'absolute', top: 18, right: 16, paddingHorizontal: 12, height: 32, borderRadius: 16, justifyContent: 'center', backgroundColor: i === 2 ? colors.raised : 'rgba(255,255,255,0.2)' }}>
        <T size={13} weight={600} style={{ color: i === 2 ? colors.ink : colors.white }}>Skip</T>
      </Pressable>
      <View style={{ position: 'absolute', left: 16, right: 16, bottom: 20, gap: 12, alignItems: 'stretch' }}>
        <View style={{ flexDirection: 'row', gap: 6, justifyContent: 'center' }} accessibilityLabel={`Screen ${i + 1} of 3`}>
          {SLIDES.map((_, k) => <View key={k} style={{ width: k === i ? 20 : 6, height: 6, borderRadius: 3, backgroundColor: k === i ? (i === 2 ? colors.ink : colors.accent) : (i === 2 ? colors.hairlineStrong : 'rgba(255,255,255,0.45)') }} />)}
        </View>
        {cta(last ? 'Get me in' : 'Next', last ? onDone : () => setI(i + 1))}
      </View>
    </View>
  );
}
