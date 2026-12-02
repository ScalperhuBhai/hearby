import React from 'react';
import { Platform, Text, View } from 'react-native';
import { usePathname, useRouter } from 'expo-router';
import { colors } from '../theme';
import { useSession } from '../state/session';
import { Pill } from './ui';

export function Header() {
  const { session, role, demo, switchRole, signOut } = useSession();
  const router = useRouter();
  const path = usePathname();
  const dark = path.startsWith('/offers');
  if (!session) return null;
  const canSwitch = !!demo.resident && !!demo.worker;
  const go = (p: string) => () => router.push(p as never);
  return (
    <View accessibilityRole="header" style={{ backgroundColor: dark ? colors.dark : colors.canvas, paddingHorizontal: 16, paddingTop: Platform.OS === 'web' ? 12 : 40, paddingBottom: 8, gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
        <Text accessibilityRole="header" style={{ fontSize: 20, fontWeight: '900', letterSpacing: -0.5, color: dark ? colors.white : colors.ink }}>
          hear<Text style={{ color: colors.orange }}>by</Text>
        </Text>
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <Text style={{ fontSize: 12, color: dark ? colors.mint : colors.muted }} accessibilityLabel={`Signed in as ${session.user.handle}, ${role}`}>
            @{session.user.handle} · {role}
          </Text>
          {canSwitch && <Pill title={`Switch to ${role === 'worker' ? 'resident' : 'worker'}`} onPress={() => { switchRole(); router.replace('/'); }} label="Switch role" color={colors.blue} />}
          <Pill title="Sign out" onPress={() => { signOut(); router.replace('/onboarding'); }} />
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        {role === 'resident'
          ? <><Pill title="Tune in" onPress={go('/tune')} active={path === '/tune'} />
              <Pill title="Channel chat" onPress={go('/chat')} active={path === '/chat'} />
              <Pill title="Nearby jobs" onPress={go('/range')} active={path === '/range'} />
              <Pill title="Settings" onPress={go('/settings')} active={path === '/settings'} /></>
          : <><Pill title="Offers" onPress={go('/offers')} active={path === '/offers'} />
              <Pill title="Channel chat" onPress={go('/chat')} active={path === '/chat'} />
              <Pill title="Earnings" onPress={go('/earnings')} active={path === '/earnings'} /></>}
      </View>
    </View>
  );
}
