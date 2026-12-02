import React, { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Body, Card, ErrorNote, Label, Screen } from '../src/components/ui';
import { DemoPanel } from '../src/components/DemoPanel';
import { api } from '../src/lib/api';
import { getItem, setItem } from '../src/lib/storage';
import { useSession } from '../src/state/session';
import { colors } from '../src/theme';

export default function Settings() {
  const { session } = useSession();
  const router = useRouter();
  const key = `hearby.onlyTrusted.${session?.user.id ?? ''}`;
  const [only, setOnly] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { if (!session) router.replace('/onboarding' as never); else setOnly(getItem('local', key) === '1'); }, [session, router, key]);

  const toggle = async () => {
    if (!session) return;
    const next = !only;
    setErr(null);
    try {
      await api('/v1/auth/settings', { method: 'PATCH', token: session.token, body: { onlyTrusted: next } });
      setOnly(next); setItem('local', key, next ? '1' : '0');
    } catch (e) { setErr((e as Error).message); }
  };

  return (
    <Screen>
      <Label>Settings</Label>
      <Card>
        <Pressable accessibilityRole="switch" accessibilityState={{ checked: only }} accessibilityLabel="Only trusted workers" onPress={toggle}
          style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 56 }}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 18, fontWeight: '800' }}>Only trusted workers</Text>
            <Body color={colors.muted} style={{ fontSize: 13 }}>Your calls go only to workers with 10 or more present-verified jobs.</Body>
          </View>
          <View style={{ width: 56, height: 32, borderRadius: 16, backgroundColor: only ? colors.mint : '#cfcfcc', padding: 3, alignItems: only ? 'flex-end' : 'flex-start' }}>
            <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: colors.ink }} />
          </View>
        </Pressable>
        <ErrorNote message={err} />
      </Card>
      <Card>
        <Label>Privacy</Label>
        <Body style={{ marginTop: 6 }}>Neighbours see your handle and a distance band, never a phone number or address. Your exact spot is shared with a worker only after they accept your call.</Body>
      </Card>
      <DemoPanel />
    </Screen>
  );
}
