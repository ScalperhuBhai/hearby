import React from 'react';
import { Pressable, ScrollView, Text, TextInput, View, useWindowDimensions, type StyleProp, type TextInputProps, type TextStyle, type ViewStyle } from 'react-native';
import type { SignalLevel } from '@hearby/shared';
import { colors, ease, font, radius, trade as tradeColor, WIDE } from '../theme';
import { meterBars } from '../lib/format';
import { Icon, type IconName } from './Icon';
import { Art, TRADE_ART } from './Art';

/** Dashboard primitives — .kiro/specs/ui-dashboard/design.md */

export function useWide(): boolean {
  const { width } = useWindowDimensions();
  return width >= WIDE;
}

const web = (s: Record<string, unknown>) => s as unknown as ViewStyle;
const motion = web({ transitionProperty: 'background-color, border-color, color, opacity, transform', transitionDuration: '160ms', transitionTimingFunction: ease });

type Tone = 'primary' | 'secondary' | 'muted' | 'accent' | 'positive' | 'negative' | 'white';
const TONE: Record<Tone, string> = { primary: colors.text, secondary: colors.secondary, muted: colors.muted, accent: colors.accentInk, positive: colors.positive, negative: colors.negative, white: colors.white };

/** Text in Geist (or Geist Mono). Sizes from the scale: 12, 13, 14, 16, 20, 28, 32, 40. */
export function T({ children, size = 14, tone = 'primary', weight = 400, mono, style, numberOfLines, label, role }: {
  children: React.ReactNode; size?: number; tone?: Tone; weight?: 400 | 500 | 600 | 800; mono?: boolean; style?: StyleProp<TextStyle>;
  numberOfLines?: number; label?: string; role?: 'header' | 'alert' | 'text';
}) {
  const lh = size <= 12 ? 16 : size <= 14 ? 20 : size <= 16 ? 24 : Math.round(size * 1.15);
  return (
    <Text numberOfLines={numberOfLines} accessibilityLabel={label} accessibilityRole={role}
      style={[{ fontFamily: mono ? font.mono : font.sans, fontSize: size, lineHeight: lh, color: TONE[tone], fontWeight: String(weight) as TextStyle['fontWeight'],
        letterSpacing: size >= 28 ? -0.02 * size : 0 }, mono ? web({ fontVariantNumeric: 'tabular-nums' }) : null, style]}>
      {children}
    </Text>
  );
}

/** Page: header (title, context, actions) + body. Scrolls; content capped at 1440. */
export function Page({ title, context, actions, children, eyebrow, hideHeader, accent }: {
  title: string; context?: React.ReactNode; actions?: React.ReactNode; children: React.ReactNode; eyebrow?: React.ReactNode;
  /** Keep the title for screen readers only (the page draws its own header, e.g. the overview map). */ hideHeader?: boolean;
  /** Second part of the title, in electric blue (reference style: "Greenpoint, NYC"). */ accent?: string;
}) {
  const wide = useWide();
  const pad = wide ? 32 : 16;
  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.page }} contentContainerStyle={{ flexGrow: 1 }}>
      <View style={{ width: '100%', maxWidth: 1440, padding: pad, paddingBottom: wide ? 48 : 96, gap: wide ? 24 : 16 }}>
        {hideHeader ? <T role="header" style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', opacity: 0 }}>{title}</T> : (
        <View style={{ flexDirection: wide ? 'row' : 'column', alignItems: wide ? 'flex-end' : 'stretch', justifyContent: 'space-between', gap: 16 }}>
          <View style={{ gap: 4, flexShrink: 1 }}>
            {eyebrow}
            <T size={wide ? 34 : 28} weight={800} role="header" style={{ fontStyle: 'italic', letterSpacing: wide ? -1 : -0.8 }}>{title}{accent ? <T size={wide ? 34 : 28} weight={800} style={{ fontStyle: 'italic', color: colors.blue }}> {accent}</T> : null}</T>
            {context != null && <T tone="secondary">{context}</T>}
          </View>
          {actions != null && <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>{actions}</View>}
        </View>)}
        {children}
      </View>
    </ScrollView>
  );
}

/** Grid row that stacks below the sidebar breakpoint. `cols` are flex weights, e.g. [2, 1]. */
export function Grid({ cols, children, gap = 16, stackBelow }: { cols: number[]; children: React.ReactNode; gap?: number; stackBelow?: number }) {
  const { width } = useWindowDimensions();
  const stacked = width < (stackBelow ?? WIDE);
  const kids = React.Children.toArray(children).filter(Boolean);
  return (
    <View style={{ flexDirection: stacked ? 'column' : 'row', gap, alignItems: stacked ? 'stretch' : 'flex-start' }}>
      {kids.map((k, i) => <View key={i} style={stacked ? { width: '100%' } : { flex: cols[i] ?? 1, minWidth: 0 }}>{k}</View>)}
    </View>
  );
}

export function Panel({ title, meta, action, children, style, pad = 20, label, tint }: {
  title?: React.ReactNode; meta?: React.ReactNode; action?: React.ReactNode; children?: React.ReactNode; style?: StyleProp<ViewStyle>; pad?: number; label?: string; tint?: string;
}) {
  return (
    <View accessible={!!label} accessibilityLabel={label}
      style={[{ backgroundColor: tint ?? colors.card, borderRadius: 22, borderWidth: 1.5, borderColor: 'rgba(15,14,14,0.14)', padding: pad, gap: 16 }, web({ boxShadow: '0 2px 0 rgba(15,14,14,0.06)' }), style]}>
      {(title != null || action != null) && (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 24 }}>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8, flexShrink: 1, flexWrap: 'wrap' }}>
            {typeof title === 'string' ? <T size={17} weight={800} style={{ fontStyle: 'italic', letterSpacing: -0.3 }}>{title}</T> : title}
            {meta != null && (typeof meta === 'string' ? <T size={13} tone="muted">{meta}</T> : meta)}
          </View>
          {action}
        </View>
      )}
      {children}
    </View>
  );
}

export function StatCard({ label, value, context, tone = 'primary', mono = true, icon }: {
  label: string; value: React.ReactNode; context?: React.ReactNode; tone?: Tone; mono?: boolean; icon?: IconName;
}) {
  const wide = useWide();
  return (
    <View accessible accessibilityLabel={`${label}: ${typeof value === 'string' || typeof value === 'number' ? value : ''}${typeof context === 'string' ? `. ${context}` : ''}`}
      style={[{ flex: 1, minWidth: wide ? 180 : 150, backgroundColor: colors.card, borderRadius: 22, borderWidth: 1.5, borderColor: 'rgba(15,14,14,0.14)', padding: wide ? 20 : 16, gap: 8 }, web({ boxShadow: '0 1px 2px rgba(0,0,0,0.04)' })]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        {icon && <View style={{ width: 16 }}><Icon name={icon} color={colors.muted} /></View>}
        <T size={13} tone="secondary">{label}</T>
      </View>
      <T size={wide ? 32 : 24} weight={800} tone={tone} numberOfLines={2} style={{ fontStyle: 'italic', letterSpacing: -0.6 }}>{value}</T>
      {context != null && (typeof context === 'string' ? <T size={13} tone="muted">{context}</T> : context)}
    </View>
  );
}

export function StatRow({ children }: { children: React.ReactNode }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 16 }}>{children}</View>;
}

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
export function Button({ title, onPress, variant = 'secondary', icon, disabled, busy, label, size = 'md', full, align = 'center' }: {
  title: string; onPress: () => void; variant?: Variant; icon?: IconName; disabled?: boolean; busy?: boolean; label?: string; size?: 'sm' | 'md' | 'lg'; full?: boolean; align?: 'center' | 'start';
}) {
  const h = size === 'lg' ? 52 : size === 'sm' ? 32 : 40;
  const fg = variant === 'primary' ? colors.onAccent : variant === 'danger' ? colors.negative : colors.text;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label ?? title} accessibilityState={{ disabled: !!disabled || !!busy, busy: !!busy }}
      disabled={disabled || busy} onPress={onPress}
      style={(st) => {
        const { pressed, hovered } = st as { pressed: boolean; hovered?: boolean };
        const bg = variant === 'primary' ? (hovered ? colors.accentHover : colors.accent)
          : variant === 'ghost' ? (hovered ? colors.raised : 'transparent')
          : variant === 'danger' ? (hovered ? colors.negativeTint : colors.card)
          : (hovered ? colors.raised : colors.card);
        return [{
          height: h, paddingHorizontal: size === 'sm' ? 12 : size === 'lg' ? 24 : 16, borderRadius: variant === 'primary' ? h / 2 : radius.control, flexDirection: 'row', alignItems: 'center', justifyContent: align === 'start' ? 'flex-start' : 'center', gap: 8,
          backgroundColor: bg, borderWidth: variant === 'ghost' ? 0 : variant === 'primary' ? 2 : 1,
          borderColor: variant === 'danger' ? 'rgba(220,38,38,0.3)' : variant === 'primary' ? colors.ink : colors.hairlineStrong,
          opacity: disabled || busy ? 0.5 : 1, alignSelf: full ? 'stretch' : 'auto',
        } as ViewStyle, motion, pressed ? { transform: [{ scale: 0.98 }] } : null];
      }}>
      {icon && <Icon name={icon} size={16} color={fg} />}
      <T size={size === 'lg' ? 16 : size === 'sm' ? 13 : 14} weight={variant === 'primary' ? 800 : 500} numberOfLines={1} style={[{ color: fg }, variant === 'primary' ? { fontStyle: 'italic' } : null]}>{busy ? 'Working…' : title}</T>
    </Pressable>
  );
}

/** The single primary action on a page — signal orange. */
export function PrimaryButton(p: { title: string; onPress: () => void; disabled?: boolean; label?: string; busy?: boolean; icon?: IconName; full?: boolean; size?: 'md' | 'lg' }) {
  return <Button {...p} variant="primary" />;
}

export function Segmented<V extends string>({ options, value, onChange, label }: {
  options: { value: V; label: string; icon?: IconName }[]; value: V; onChange: (v: V) => void; label: string;
}) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label}
      style={{ flexDirection: 'row', alignSelf: 'flex-start', backgroundColor: colors.raised, borderRadius: radius.control + 2, padding: 2, gap: 2, flexWrap: 'wrap' }}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable key={o.value} accessibilityRole="radio" accessibilityState={{ selected: on, checked: on }} accessibilityLabel={o.label} onPress={() => onChange(o.value)}
            style={[{ height: 32, paddingHorizontal: 12, borderRadius: radius.control, flexDirection: 'row', alignItems: 'center', gap: 6,
              backgroundColor: on ? colors.card : 'transparent', borderWidth: 1, borderColor: on ? colors.hairlineStrong : 'transparent' }, motion,
              on ? web({ boxShadow: '0 1px 2px rgba(0,0,0,0.06)' }) : null]}>
            {o.icon && <Icon name={o.icon} size={14} color={on ? colors.text : colors.muted} />}
            <T size={13} weight={500} tone={on ? 'primary' : 'secondary'}>{o.label}</T>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Badge({ children, tone = 'neutral', dot }: { children: React.ReactNode; tone?: 'neutral' | 'positive' | 'accent' | 'negative'; dot?: string }) {
  const bg = tone === 'positive' ? colors.accent : tone === 'accent' ? colors.ink : tone === 'negative' ? colors.negativeTint : colors.raised;
  const fg = tone === 'positive' ? colors.onAccent : tone === 'accent' ? colors.accent : tone === 'negative' ? colors.negative : colors.secondary;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', backgroundColor: bg, borderRadius: 6, paddingHorizontal: 8, height: 22 }}>
      {dot && <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: dot }} />}
      <T size={12} weight={500} style={{ color: fg }}>{children}</T>
    </View>
  );
}

export function Field({ label, hint, style, ...input }: TextInputProps & { label: string; hint?: string }) {
  return (
    <View style={{ gap: 6 }}>
      <T size={13} weight={500} tone="secondary">{label}</T>
      <TextInput accessibilityLabel={input.accessibilityLabel ?? label} placeholderTextColor={colors.muted} {...input}
        style={[{ fontFamily: font.sans, fontSize: 15, color: colors.text, minHeight: 40, paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.control,
          borderWidth: 1, borderColor: colors.hairlineStrong, backgroundColor: colors.card }, web({ outlineColor: colors.accentInk }), style]} />
      {hint && <T size={12} tone="muted">{hint}</T>}
    </View>
  );
}

export function ErrorNote({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <View accessibilityRole="alert" style={{ flexDirection: 'row', gap: 8, alignItems: 'center', backgroundColor: colors.negativeTint, borderRadius: radius.control, padding: 12 }}>
      <Icon name="alert" color={colors.negative} />
      <T size={13} tone="negative" weight={500} style={{ flexShrink: 1 }}>{message}</T>
    </View>
  );
}

export function Note({ children, icon = 'check', tone = 'positive' }: { children: React.ReactNode; icon?: IconName; tone?: 'positive' | 'neutral' }) {
  return (
    <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', gap: 8, alignItems: 'center', backgroundColor: tone === 'positive' ? colors.positiveTint : colors.raised, borderRadius: radius.control, padding: 12 }}>
      <Icon name={icon} color={tone === 'positive' ? colors.onAccent : colors.secondary} />
      <T size={13} tone={tone === 'positive' ? 'primary' : 'secondary'} weight={500} style={{ flexShrink: 1 }}>{children}</T>
    </View>
  );
}

export function Divider() {
  return <View style={{ height: 1, backgroundColor: colors.hairline }} />;
}

export function SignalMeter({ level, size = 'md' }: { level: SignalLevel; size?: 'sm' | 'md' }) {
  const bars = meterBars(level);
  const unit = size === 'sm' ? 2 : 3;
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={`Signal ${level}`} accessibilityValue={{ min: 0, max: 5, now: bars }}
      style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 2, height: 4 + 5 * unit }}>
      {[1, 2, 3, 4, 5].map((i) => (
        <View key={i} style={{ width: size === 'sm' ? 3 : 4, height: 4 + i * unit, borderRadius: 1, backgroundColor: i <= bars ? colors.accentInk : colors.hairlineStrong }} />
      ))}
    </View>
  );
}

/** Signature: "CH 36" in mono beside the signal meter. */
export function ChannelTag({ ch, level }: { ch: string; level: SignalLevel }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <T mono size={13} weight={500}>{ch}</T>
      <SignalMeter level={level} size="sm" />
    </View>
  );
}

export function TradeDot({ trade, size = 8 }: { trade: string | null | undefined; size?: number }) {
  const c = (tradeColor as Record<string, string>)[trade ?? ''] ?? '#a3a3a3';
  return <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: c }} />;
}

/** Square icon tile for a trade (used in lists and the trade picker). */
export function TradeTile({ trade, size = 36 }: { trade: string; size?: number }) {
  const c = (tradeColor as Record<string, string>)[trade] ?? colors.muted;
  const name = (['plumber', 'electrician', 'carpenter'].includes(trade) ? trade : 'users') as IconName;
  return (
    <View style={{ width: size, height: size, borderRadius: radius.control, backgroundColor: colors.raised, alignItems: 'center', justifyContent: 'center' }}>
      {TRADE_ART[trade] ? <Art name={TRADE_ART[trade]!} size={size - 6} fallback={<Icon name={name} size={size >= 36 ? 18 : 16} color={c} />} /> : <Icon name={name} size={size >= 36 ? 18 : 16} color={c} />}
    </View>
  );
}

export function Avatar({ handle, size = 32 }: { handle: string; size?: number }) {
  const initials = handle.replace(/[^a-z]/gi, ' ').trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? '').join('') || '?';
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.raised, borderWidth: 1, borderColor: colors.hairline, alignItems: 'center', justifyContent: 'center' }}>
      <T size={size >= 32 ? 12 : 11} weight={500} tone="secondary">{initials}</T>
    </View>
  );
}

/** One row in a list panel: fixed height, hairline between rows. */
export function ListRow({ children, onPress, selected, label, last }: { children: React.ReactNode; onPress?: () => void; selected?: boolean; label?: string; last?: boolean }) {
  const base: ViewStyle = { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 10, paddingHorizontal: 12, borderRadius: radius.control,
    borderBottomWidth: last ? 0 : 1, borderBottomColor: colors.hairline };
  if (!onPress) return <View accessible={!!label} accessibilityLabel={label} style={base}>{children}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: !!selected }} onPress={onPress}
      style={(st) => [base, motion, { backgroundColor: selected ? colors.accent : (st as { hovered?: boolean }).hovered ? colors.raised : 'transparent' },
        selected ? { borderBottomColor: 'transparent' } : null]}>
      {children}
    </Pressable>
  );
}

export function Empty({ icon = 'radio', title, children }: { icon?: IconName; title: string; children?: React.ReactNode }) {
  return (
    <View style={{ alignItems: 'center', justifyContent: 'center', paddingVertical: 32, paddingHorizontal: 16, gap: 8 }}>
      <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.raised, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={icon} size={18} color={colors.muted} />
      </View>
      <T weight={500}>{title}</T>
      {children != null && <T size={13} tone="muted" style={{ textAlign: 'center', maxWidth: 420 }}>{children}</T>}
    </View>
  );
}
