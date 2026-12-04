import React, { useState } from 'react';
import { Platform, Pressable, View, type ViewStyle } from 'react-native';
import { usePathname, useRouter } from 'expo-router';
import { colors, ease, radius } from '../theme';
import { useSession } from '../state/session';
import { channelLabel } from '../lib/format';
import { Icon, type IconName } from './Icon';
import { Avatar, Button, ChannelTag, ErrorNote, T, useWide } from './ui';

/** App shell — sidebar at 1024 px and wider, top bar + bottom tabs below (spec UI-1, UI-2). */

interface NavItem { href: string; label: string; short: string; icon: IconName; phone?: boolean }
const RESIDENT: NavItem[] = [
  { href: '/tune', label: 'Overview', short: 'Overview', icon: 'radio', phone: true },
  { href: '/workers', label: 'Workers', short: 'Workers', icon: 'users', phone: true },
  { href: '/call', label: 'Call the channel', short: 'Call', icon: 'megaphone', phone: true },
  { href: '/range', label: 'Jobs done nearby', short: 'Nearby', icon: 'pin', phone: false },
  { href: '/chat', label: 'Channel chat', short: 'Chat', icon: 'chat', phone: true },
  { href: '/settings', label: 'Settings', short: 'Settings', icon: 'sliders', phone: true },
];
const WORKER: NavItem[] = [
  { href: '/offers', label: 'Offers', short: 'Offers', icon: 'inbox' },
  { href: '/chat', label: 'Channel chat', short: 'Chat', icon: 'chat' },
  { href: '/earnings', label: 'Earnings', short: 'Earnings', icon: 'wallet' },
];

const motion = { transitionProperty: 'background-color, color', transitionDuration: '160ms', transitionTimingFunction: ease } as unknown as ViewStyle;

export function Shell({ children }: { children: React.ReactNode }) {
  const { session, booted } = useSession();
  const wide = useWide();
  // Render nothing until the stored session is restored, so a reload of /app/range never bounces to onboarding.
  if (!booted) return <View accessibilityLabel="Loading Hearby" style={{ flex: 1, backgroundColor: colors.page }} />;
  if (!session) return <View style={{ flex: 1, backgroundColor: colors.page }}>{children}</View>;
  return wide ? (
    <View style={{ flex: 1, flexDirection: 'row', backgroundColor: colors.page }}>
      <Sidebar />
      <View style={{ flex: 1, minWidth: 0 }}>{children}</View>
    </View>
  ) : (
    <View style={{ flex: 1, backgroundColor: colors.page }}>
      <TopBar />
      <View style={{ flex: 1 }}>{children}</View>
      <BottomTabs />
    </View>
  );
}

function useNav() {
  const { role } = useSession();
  const path = usePathname();
  const items = role === 'worker' ? WORKER : RESIDENT;
  return { items, path };
}

function Wordmark() {
  return (
    <T size={19} weight={800} label="Hearby" style={{ letterSpacing: -0.4, fontStyle: 'italic' }}>hear<T size={18} weight={800} style={{ backgroundColor: colors.accent, color: colors.onAccent, paddingHorizontal: 3, borderRadius: 4 }}>by</T></T>
  );
}

function ChannelBlock() {
  const { channel } = useSession();
  const l = channel ? channelLabel(channel.geohash7) : null;
  return (
    <View accessible accessibilityLabel={l ? `Your channel ${l.ch}, ${l.sector}, ${channel?.memberCount ?? 0} on the channel` : 'Finding your channel'}
      style={{ backgroundColor: colors.card, borderRadius: radius.card, borderWidth: 1, borderColor: colors.hairline, padding: 12, gap: 4 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <ChannelTag ch={l?.ch ?? 'CH --'} level={channel?.signalLevel ?? 'none'} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: channel ? colors.positive : colors.hairlineStrong }} />
          <T size={12} tone="muted">{channel ? 'On air' : 'Tuning'}</T>
        </View>
      </View>
      <T size={12} tone="muted">{l ? `${l.sector} · ${channel?.memberCount ?? 0} on the channel` : 'Finding your channel…'}</T>
    </View>
  );
}

function NavLink({ item, active, onGo }: { item: NavItem; active: boolean; onGo: () => void }) {
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={item.label} accessibilityState={{ selected: active }}
      {...({ 'aria-current': active ? 'page' : undefined } as object)}
      onPress={onGo}
      style={(st) => [{ height: 36, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 10, borderRadius: radius.control,
        backgroundColor: active ? colors.blue : (st as { hovered?: boolean }).hovered ? colors.raised : 'transparent',
        borderWidth: 1, borderColor: active ? colors.blue : 'transparent' } as ViewStyle, motion,
        active ? ({ boxShadow: '0 1px 2px rgba(0,0,0,0.05)' } as unknown as ViewStyle) : null]}>
      <View style={{ width: 18, alignItems: 'center' }}><Icon name={item.icon} size={16} color={active ? colors.accent : colors.muted} /></View>
      <T size={14} weight={active ? 800 : 400} tone={active ? 'white' : 'secondary'} style={active ? { fontStyle: 'italic' } : undefined}>{item.label}</T>
    </Pressable>
  );
}

function DemoControls({ compact }: { compact?: boolean }) {
  const { session, demo, role, switchRole, resetDemo } = useSession();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  if (!session?.demo) return null;
  const other = role === 'worker' ? 'resident' : 'worker';
  const canSwitch = !!demo.resident && !!demo.worker;
  const openOther = () => {
    const g = globalThis as unknown as { open?: (u: string, t: string) => void; location?: { origin: string; pathname: string } };
    if (Platform.OS === 'web' && g.open && g.location) g.open(`${g.location.origin}${g.location.pathname}?as=${other}`, '_blank');
  };
  return (
    <View accessibilityLabel="Demo neighbourhood controls" style={{ gap: 8 }}>
      <View style={{ gap: 2 }}>
        <T size={12} weight={500} tone="secondary">Demo neighbourhood</T>
        <T size={12} tone="muted">Private to you. You are the demo {role}; deleted after 24 h</T>
      </View>
      <View style={{ gap: 6, flexDirection: compact ? 'row' : 'column', flexWrap: 'wrap' }}>
        {canSwitch && <Button size="sm" icon="swap" title={`Switch to ${other}`} label="Switch role" full={!compact} align={compact ? 'center' : 'start'} onPress={() => { switchRole(); router.replace('/' as never); }} />}
        {Platform.OS === 'web' && <Button size="sm" variant="ghost" icon="external" title={`Open ${other} tab`} full={!compact} align={compact ? 'center' : 'start'} onPress={openOther} />}
        <Button size="sm" variant="ghost" icon="refresh" title={busy ? 'Setting up…' : 'New demo neighbourhood'} disabled={busy} full={!compact} align={compact ? 'center' : 'start'}
          onPress={async () => { setBusy(true); setErr(null); try { await resetDemo(); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); } }} />
      </View>
      <ErrorNote message={err} />
    </View>
  );
}

function UserRow() {
  const { session, role, signOut } = useSession();
  const router = useRouter();
  if (!session) return null;
  const sub = role === 'worker' ? `Worker${session.user.trade ? ` · ${session.user.trade}` : ''}` : 'Resident';
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }} accessibilityLabel={`Signed in as ${session.user.handle}, ${role}`}>
      <Avatar handle={session.user.handle} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <T size={13} weight={500} numberOfLines={1}>@{session.user.handle}</T>
        <T size={12} tone="muted">{sub}</T>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Sign out" onPress={() => { signOut(); router.replace('/onboarding' as never); }}
        style={(st) => [{ width: 32, height: 32, borderRadius: radius.control, alignItems: 'center', justifyContent: 'center',
          backgroundColor: (st as { hovered?: boolean }).hovered ? colors.raised : 'transparent' }, motion]}>
        <Icon name="logout" size={16} color={colors.muted} />
      </Pressable>
    </View>
  );
}

function Sidebar() {
  const { items, path } = useNav();
  const { role } = useSession();
  const router = useRouter();
  return (
    <View accessibilityRole="navigation" style={{ width: 248, backgroundColor: colors.sidebar, borderRightWidth: 1, borderRightColor: colors.hairline, padding: 16, gap: 20 }}>
      <View style={{ height: 32, justifyContent: 'center', paddingHorizontal: 4 }}><Wordmark /></View>
      <ChannelBlock />
      <View style={{ gap: 2 }}>
        <T size={12} tone="muted" style={{ paddingHorizontal: 10, marginBottom: 6 }}>{role === 'worker' ? 'Worker' : 'Resident'}</T>
        {items.map((it) => <NavLink key={it.href} item={it} active={path === it.href} onGo={() => router.push(it.href as never)} />)}
      </View>
      <View style={{ flex: 1 }} />
      <View style={{ gap: 16, borderTopWidth: 1, borderTopColor: colors.hairline, paddingTop: 16 }}>
        <DemoControls />
        <UserRow />
      </View>
    </View>
  );
}

function TopBar() {
  const { channel } = useSession();
  const [open, setOpen] = useState(false);
  const l = channel ? channelLabel(channel.geohash7) : null;
  return (
    <View accessibilityRole="header" style={{ backgroundColor: colors.card, borderBottomWidth: 1, borderBottomColor: colors.hairline }}>
      <View style={{ height: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16 }}>
        <Wordmark />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <ChannelTag ch={l?.ch ?? 'CH --'} level={channel?.signalLevel ?? 'none'} />
          <Pressable accessibilityRole="button" accessibilityLabel={open ? 'Close menu' : 'Open menu'} accessibilityState={{ expanded: open }} onPress={() => setOpen((v) => !v)}
            style={{ width: 40, height: 40, borderRadius: radius.control, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.hairlineStrong }}>
            <Icon name={open ? 'x' : 'menu'} size={18} color={colors.text} />
          </Pressable>
        </View>
      </View>
      {open && (
        <View style={{ padding: 16, gap: 16, borderTopWidth: 1, borderTopColor: colors.hairline }}>
          <DemoControls compact />
          <UserRow />
        </View>
      )}
    </View>
  );
}

function BottomTabs() {
  const { items, path } = useNav();
  const router = useRouter();
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', backgroundColor: colors.card, borderTopWidth: 1, borderTopColor: colors.hairline, paddingBottom: 4 }}>
      {items.filter((it) => it.phone !== false).map((it) => {
        const on = path === it.href;
        return (
          <Pressable key={it.href} accessibilityRole="tab" accessibilityLabel={it.label} accessibilityState={{ selected: on }} onPress={() => router.push(it.href as never)}
            style={{ flex: 1, height: 56, alignItems: 'center', justifyContent: 'center', gap: 4 }}>
            <View style={{ width: 52, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? colors.accent : 'transparent' }}>
              <Icon name={it.icon} size={18} color={on ? colors.onAccent : colors.muted} />
            </View>
            <T size={11} weight={on ? 600 : 400} style={{ color: on ? colors.text : colors.muted }}>{it.short}</T>
          </Pressable>
        );
      })}
    </View>
  );
}
