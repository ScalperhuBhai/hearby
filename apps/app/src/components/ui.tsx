import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { colors, font, radius, shadow } from '../theme';

export function Screen({ children, dark = false, scroll = true }: { children: React.ReactNode; dark?: boolean; scroll?: boolean }) {
  const { width } = useWindowDimensions();
  const pad = width >= 720 ? 32 : 16;
  const bg = dark ? colors.dark : colors.canvas;
  const inner = <View style={{ width: '100%', maxWidth: 880, alignSelf: 'center', padding: pad, gap: 16, paddingBottom: 64 }}>{children}</View>;
  return scroll
    ? <ScrollView style={{ flex: 1, backgroundColor: bg }} contentContainerStyle={{ flexGrow: 1 }}>{inner}</ScrollView>
    : <View style={{ flex: 1, backgroundColor: bg }}>{inner}</View>;
}

export function Card({ children, style, tint, dark, label }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; tint?: string; dark?: boolean; label?: string }) {
  return (
    <View
      accessible={!!label}
      accessibilityLabel={label}
      style={[s.card, dark && { backgroundColor: '#1a1a1a' }, tint ? { backgroundColor: tint } : null, style]}
    >{children}</View>
  );
}

export function Label({ children, color, style }: { children: React.ReactNode; color?: string; style?: StyleProp<TextStyle> }) {
  return <Text style={[{ fontSize: 12, letterSpacing: 0.6, fontWeight: '600', color: color ?? colors.muted, textTransform: 'uppercase' }, style]}>{children}</Text>;
}

export function Big({ children, size = 72, color = colors.ink, style }: { children: React.ReactNode; size?: number; color?: string; style?: StyleProp<TextStyle> }) {
  return <Text style={[font.display, { fontSize: size, lineHeight: size * 1.02, color }, style]} adjustsFontSizeToFit numberOfLines={1}>{children}</Text>;
}

export function Body({ children, color, style }: { children: React.ReactNode; color?: string; style?: StyleProp<TextStyle> }) {
  return <Text style={[{ fontSize: 15, lineHeight: 21, color: color ?? colors.ink }, style]}>{children}</Text>;
}

/** The single primary action on a screen — always signal orange. */
export function PrimaryButton({ title, onPress, disabled, label, busy }: { title: string; onPress: () => void; disabled?: boolean; label?: string; busy?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label ?? title}
      accessibilityState={{ disabled: !!disabled || !!busy, busy: !!busy }}
      disabled={disabled || busy}
      onPress={onPress}
      style={({ pressed }) => [s.primary, (disabled || busy) && { opacity: 0.45 }, pressed && { transform: [{ scale: 0.98 }] }]}
    >
      <Text style={s.primaryText}>{busy ? '…' : title}</Text>
    </Pressable>
  );
}

export function GhostButton({ title, onPress, label, tone = 'ink', disabled }: { title: string; onPress: () => void; label?: string; tone?: 'ink' | 'blue' | 'light' | 'danger'; disabled?: boolean }) {
  const c = tone === 'blue' ? colors.blue : tone === 'light' ? colors.white : tone === 'danger' ? '#b3261e' : colors.ink;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label ?? title} disabled={disabled} onPress={onPress}
      style={({ pressed }) => [s.ghost, { borderColor: c }, disabled && { opacity: 0.4 }, pressed && { opacity: 0.6 }]}>
      <Text style={{ color: c, fontWeight: '700', fontSize: 14 }}>{title}</Text>
    </Pressable>
  );
}

/** Small black rounded navigation pill. */
export function Pill({ title, onPress, active, label, color }: { title: string; onPress?: () => void; active?: boolean; label?: string; color?: string }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label ?? title} accessibilityState={{ selected: !!active }} onPress={onPress}
      style={[s.pill, { backgroundColor: color ?? (active ? colors.ink : '#2a2a2a') }]}>
      <Text style={{ color: colors.white, fontSize: 12, fontWeight: '600' }}>{title}</Text>
    </Pressable>
  );
}

export function PagerDots({ count, index }: { count: number; index: number }) {
  return (
    <View accessible accessibilityLabel={`Page ${index + 1} of ${count}`} style={{ flexDirection: 'row', gap: 6, justifyContent: 'center' }}>
      {Array.from({ length: count }, (_, i) => (
        <View key={i} style={{ width: i === index ? 18 : 6, height: 6, borderRadius: 3, backgroundColor: i === index ? colors.ink : '#b9b9b6' }} />
      ))}
    </View>
  );
}

export function ErrorNote({ message }: { message: string | null }) {
  if (!message) return null;
  return <Text accessibilityRole="alert" style={{ color: '#b3261e', fontSize: 13, fontWeight: '600' }}>{message}</Text>;
}

export function Chip({ title, selected, onPress, label }: { title: string; selected: boolean; onPress: () => void; label?: string }) {
  return (
    <Pressable accessibilityRole="radio" accessibilityLabel={label ?? title} accessibilityState={{ selected }} onPress={onPress}
      style={[s.chip, selected && { backgroundColor: colors.ink }]}>
      <Text style={{ color: selected ? colors.white : colors.ink, fontWeight: '600', fontSize: 14 }}>{title}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: colors.card, borderRadius: radius.card, padding: 20, ...(shadow as object) },
  primary: { backgroundColor: colors.orange, borderRadius: radius.pill, paddingVertical: 18, paddingHorizontal: 28, alignItems: 'center', justifyContent: 'center', minHeight: 56 },
  primaryText: { color: colors.white, fontSize: 17, fontWeight: '800', letterSpacing: 0.2 },
  ghost: { borderWidth: 1.5, borderRadius: radius.pill, paddingVertical: 10, paddingHorizontal: 18, alignItems: 'center', minHeight: 44, justifyContent: 'center' },
  pill: { borderRadius: radius.pill, paddingVertical: 10, paddingHorizontal: 16, minHeight: 44, justifyContent: 'center' },
  chip: { borderRadius: radius.pill, paddingVertical: 10, paddingHorizontal: 18, backgroundColor: '#dcdcd9', minHeight: 44, justifyContent: 'center' },
});
