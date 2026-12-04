import React, { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { ErrorNote, Page, Panel, T } from '../src/components/ui';
import { Icon } from '../src/components/Icon';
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
  useEffect(() => { if (!session) router.replace('/' as never); else setOnly(getItem('local', key) === '1'); }, [session, router, key]);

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
    <Page title="Settings" context="Who can answer your calls, and what your neighbours can see">
      <View style={{ maxWidth: 760, gap: 16 }}>
        <Panel title="Calls">
          <Pressable accessibilityRole="switch" accessibilityState={{ checked: only }} accessibilityLabel="Only trusted workers" onPress={toggle}
            style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 16, minHeight: 56 }}>
            <View style={{ flex: 1, gap: 2 }}>
              <T weight={500}>Only trusted workers</T>
              <T size={13} tone="secondary">Your calls go only to workers with 10 or more present-verified jobs</T>
            </View>
            <View style={{ width: 40, height: 24, borderRadius: 12, backgroundColor: only ? colors.ink : colors.hairlineStrong, padding: 2, alignItems: only ? 'flex-end' : 'flex-start' }}>
              <View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: only ? colors.accent : colors.white }} />
            </View>
          </Pressable>
          <ErrorNote message={err} />
        </Panel>
        <Panel title="Privacy">
          {[
            ['lock', 'Neighbours see your handle and a distance band. Never a phone number or an address'],
            ['pin', 'Your exact spot is shared with a worker only after they accept your call'],
            ['shield', 'The demand map shows only blocks with 3 or more finished jobs, so nobody can be singled out'],
          ].map(([icon, text]) => (
            <View key={icon} style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
              <View style={{ paddingTop: 2 }}><Icon name={icon as 'lock'} color={colors.muted} /></View>
              <T size={14} tone="secondary" style={{ flex: 1 }}>{text}</T>
            </View>
          ))}
        </Panel>
        <Panel title="Platform">
          <T size={14} tone="secondary">Hearby runs in the browser on any phone or laptop and finds your channel from your location. RadioPrint (matching nearby Wi-Fi and Bluetooth to confirm neighbours indoors) is designed for Android and not part of this web build</T>
        </Panel>
      </View>
    </Page>
  );
}
