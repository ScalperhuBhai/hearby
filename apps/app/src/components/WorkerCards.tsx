import React from 'react';
import { Pressable, View, type ViewStyle } from 'react-native';
import type { ChannelPerson } from '../lib/types';
import { bandTile, etaMinutes } from '../lib/format';
import { colors, ease, radius, trade as tradeColor } from '../theme';
import { Icon, type IconName } from './Icon';
import { Art, TRADE_ART } from './Art';
import { Badge, T, useWide } from './ui';

/**
 * Worker cards adapted from the owner's reference (4 Dec): a profile list card with three actions, and a
 * tabbed grid tile. Hearby shows no faces, so the "photo" is an initials portrait in the trade colour.
 */
const TINT: Record<string, string> = { plumber: '#e8edff', electrician: '#fdf3d6', carpenter: '#e2f3ea' };
const motion = { transitionProperty: 'background-color, border-color', transitionDuration: '160ms', transitionTimingFunction: ease } as unknown as ViewStyle;

function initials(handle: string): string {
  return handle.replace(/[^a-z]/gi, ' ').trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? '').join('') || '?';
}
const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1);

export function Portrait({ p, w, h, big }: { p: ChannelPerson; w: number | `${number}%`; h: number; big?: boolean }) {
  const t = p.trade ?? '';
  const c = (tradeColor as Record<string, string>)[t] ?? colors.muted;
  return (
    <View style={{ width: w, height: h, borderRadius: radius.card, backgroundColor: TINT[t] ?? colors.raised, padding: 10, overflow: 'hidden' }}>
      <T size={big ? 32 : 22} weight={800} style={{ color: c, fontStyle: 'italic' }}>{initials(p.handle)}</T>
      {t && (TRADE_ART[t]
        ? <Art name={TRADE_ART[t]!} size={big ? 96 : 60} rotate={-8} style={{ position: 'absolute', right: big ? 6 : 0, bottom: big ? 4 : 0 }}
            fallback={<View style={{ position: 'absolute', right: 8, bottom: 8, width: 24, height: 24, borderRadius: 12, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' }}><Icon name={t as IconName} size={14} color={c} /></View>} />
        : null)}
    </View>
  );
}

function Action({ icon, label, onPress, tone = 'neutral', on }: { icon: IconName; label: string; onPress: () => void; tone?: 'accent' | 'neutral'; on?: boolean }) {
  // Outlined; the accent shows only in the icon (Call) or when selected (Save), so a list of cards is not a wall of orange
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={on != null ? { selected: on } : undefined} onPress={onPress}
      style={(st) => [{ width: 36, height: 36, borderRadius: radius.control, alignItems: 'center', justifyContent: 'center', borderWidth: 1,
        borderColor: on || tone === 'accent' ? colors.ink : colors.hairlineStrong,
        backgroundColor: tone === 'accent' ? ((st as { hovered?: boolean }).hovered ? colors.accentHover : colors.accent) : on ? colors.ink : (st as { hovered?: boolean }).hovered ? colors.raised : colors.card } as ViewStyle, motion]}>
      <Icon name={icon} size={16} color={tone === 'accent' ? colors.onAccent : on ? colors.accent : colors.secondary} />
    </Pressable>
  );
}

function Attr({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', gap: 6, alignItems: 'baseline' }}>
      <T size={12} tone="muted" style={{ width: 104 }}>{k}</T>
      {typeof v === 'string' ? <T size={12} weight={500} mono>{v}</T> : v}
    </View>
  );
}

/** Screen 2 of the reference: one worker per row, three actions on the right. */
export function WorkerListCard({ p, sector, saved, onCall, onChat, onSave }: {
  p: ChannelPerson; sector: string; saved: boolean; onCall: () => void; onChat: () => void; onSave: () => void;
}) {
  const t = p.trade ?? 'worker';
  const wide = useWide();
  return (
    <View accessible={false} style={{ flexDirection: 'row', gap: 16, padding: 12, borderRadius: radius.panel, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.hairline, alignItems: 'stretch' }}>
      <Portrait p={p} w={88} h={108} />
      <View style={{ flex: 1, minWidth: 0, gap: 4, justifyContent: 'center' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <T size={15} weight={500} numberOfLines={1}>@{p.handle}</T>
          {p.trustLevel === 'trusted' && <Badge tone="positive">Trusted</Badge>}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Icon name="pin" size={12} color={colors.muted} />
          <T size={12} tone="muted" numberOfLines={1}>{cap(t)}{wide ? ` · ${sector}` : ''} · <T mono size={12} tone="muted">{bandTile(p.distanceBand)}</T> away · ~{etaMinutes(p.distanceBand)} min</T>
        </View>
        <View style={{ gap: 2, marginTop: 4 }}>
          <Attr k="Jobs done" v={String(p.jobs)} />
          <Attr k="Present-verified" v={String(p.verifiedJobs)} />
          <Attr k="Rating" v={p.rating != null
            ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}><Icon name="star" size={12} color={colors.accentInk} /><T size={12} weight={500} mono>{p.rating.toFixed(1)}</T></View>
            : 'not rated yet'} />
        </View>
      </View>
      <View style={{ gap: 8, justifyContent: 'center' }}>
        <Action icon="megaphone" tone="accent" label={`Call a ${t}: send your job to @${p.handle} and other ${t}s nearby`} onPress={onCall} />
        <Action icon="chat" label="Channel chat" onPress={onChat} />
        <Action icon="heart" label={saved ? `Remove @${p.handle} from saved` : `Save @${p.handle}`} on={saved} onPress={onSave} />
      </View>
    </View>
  );
}

/** Screen 3 of the reference: tall tile in a grid. */
export function WorkerTile({ p, online, sub, onPress }: { p: ChannelPerson; online: boolean; sub: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`@${p.handle}, ${p.trade ?? 'worker'}. ${sub}${online ? '. On the channel now' : ''}`} onPress={onPress}
      style={(st) => [{ borderRadius: radius.panel, backgroundColor: colors.card, borderWidth: 1, borderColor: (st as { hovered?: boolean }).hovered ? colors.hairlineStrong : colors.hairline, padding: 8, gap: 8 } as ViewStyle, motion]}>
      <View>
        <Portrait p={p} w="100%" h={150} big />
        {p.verifiedJobs > 0 && (
          <View style={{ position: 'absolute', left: 8, top: 8, backgroundColor: colors.card, borderRadius: 6, paddingHorizontal: 6, height: 22, justifyContent: 'center' }}>
            <T mono size={11} weight={500}>{p.verifiedJobs} verified</T>
          </View>
        )}
      </View>
      <View style={{ paddingHorizontal: 4, paddingBottom: 4, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <T size={13} weight={500} numberOfLines={1} style={{ flexShrink: 1 }}>@{p.handle}</T>
          <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: online ? colors.positive : colors.hairlineStrong }} />
        </View>
        <T size={12} tone="muted" numberOfLines={1}>{sub}</T>
      </View>
    </Pressable>
  );
}

/** Underlined text tabs (reference screens 2 and 3). */
export function UnderlineTabs<V extends string>({ tabs, value, onChange, label }: { tabs: { value: V; label: string; count?: number }[]; value: V; onChange: (v: V) => void; label: string }) {
  return (
    <View accessibilityRole="tablist" accessibilityLabel={label} style={{ flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: colors.hairline, gap: 4, flexWrap: 'wrap' }}>
      {tabs.map((t) => {
        const on = t.value === value;
        return (
          <Pressable key={t.value} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={t.label} onPress={() => onChange(t.value)}
            style={{ paddingHorizontal: 12, height: 40, justifyContent: 'center', borderBottomWidth: 3, borderBottomColor: on ? colors.accent : 'transparent', marginBottom: -1 }}>
            <T size={14} weight={on ? 600 : 500} style={{ color: on ? colors.text : colors.secondary }}>
              {t.label}{t.count != null ? <T size={12} mono tone="muted">  {t.count}</T> : null}
            </T>
          </Pressable>
        );
      })}
    </View>
  );
}
