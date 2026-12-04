import React, { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import type { Trade } from '@hearby/shared';
import { Button, Divider, ErrorNote, Field, Panel, PrimaryButton, Segmented, T, useWide } from '../src/components/ui';
import { Icon, type IconName } from '../src/components/Icon';
import { Radar } from '../src/components/Radar';
import { useSession } from '../src/state/session';
import type { ChannelPerson } from '../src/lib/types';
import { colors } from '../src/theme';

const TRADES: Trade[] = ['plumber', 'electrician', 'carpenter'];

/** Example people for the preview radar (clearly labelled as an example; not real users). */
const EXAMPLE: ChannelPerson[] = [
  { handle: 'rajan_plumber', role: 'worker', trade: 'plumber', distanceBand: '~40 m', jobs: 15, verifiedJobs: 15, trustLevel: 'trusted' },
  { handle: 'sunil_electric', role: 'worker', trade: 'electrician', distanceBand: '~20 m', jobs: 23, verifiedJobs: 23, trustLevel: 'trusted' },
  { handle: 'babu_carpenter', role: 'worker', trade: 'carpenter', distanceBand: '~80 m', jobs: 9, verifiedJobs: 9, trustLevel: 'building' },
  ...['priya_m', 'suresh_b', 'deepa_n', 'arjun_d', 'lakshmi_v', 'mohan_t'].map((h, i) => ({
    handle: h, role: 'resident', trade: null, distanceBand: (['<10 m', '~20 m', '~40 m', '~40 m', '~80 m', '~150 m'] as const)[i]!, jobs: 0, verifiedJobs: 0, trustLevel: 'new',
  })),
];

const POINTS: [IconName, string, string][] = [
  ['megaphone', 'Call the channel', 'Say what broke in one line. Every plumber, electrician or carpenter within 50 m hears it, nearest first'],
  ['shield', 'Trust you can check', 'Each worker shows jobs done and how many were present-verified at the door with a code or a sound handshake'],
  ['lock', 'No numbers, no addresses', 'Neighbours see a handle and a distance band. Your exact spot goes to a worker only after they accept'],
];

export default function Onboarding() {
  const { session, role, signUp, signIn, signInDemo, error: sessionError } = useSession();
  const router = useRouter();
  const { note } = useLocalSearchParams<{ note?: string }>();
  // Already signed in (e.g. a reload on /app/onboarding): go to your home page instead.
  useEffect(() => { if (session) router.replace((role === 'worker' ? '/offers' : '/tune') as never); }, [session, role, router]);
  const wide = useWide();
  const [pick, setPick] = useState<'resident' | 'worker'>('resident');
  const [mode, setMode] = useState<'join' | 'login'>('join');
  const [trade, setTrade] = useState<Trade>('plumber');
  const [handle, setHandle] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const run = async (fn: () => Promise<void>, to: string) => {
    setBusy(true); setErr(null);
    try { await fn(); router.replace(to as never); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  const dest = pick === 'worker' ? '/offers' : '/tune';

  const intro = (
    <View style={{ gap: wide ? 32 : 16 }}>
      <T size={18} weight={800} label="Hearby" style={{ letterSpacing: -0.4 }}>hear<T size={18} weight={800} style={{ backgroundColor: colors.accent, color: colors.onAccent, paddingHorizontal: 3, borderRadius: 4 }}>by</T></T>
      <View style={{ gap: 12, maxWidth: 560 }}>
        <T size={wide ? 40 : 30} weight={500}>The nearest trusted plumber, electrician or carpenter, within 50 m of your door</T>
        <T size={16} tone="secondary">Hearby brings back the neighbourhood radio channel. Call it when something breaks and the worker who fixed the flat upstairs answers in minutes</T>
      </View>
    </View>
  );
  const points = (
    <View style={{ gap: 32 }}>
      <View style={{ gap: 16, maxWidth: 560 }}>
        {POINTS.map(([icon, title, text]) => (
          <View key={title} style={{ flexDirection: 'row', gap: 12 }}>
            <View style={{ width: 32, height: 32, borderRadius: 8, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.hairline, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name={icon} color={colors.secondary} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <T weight={500}>{title}</T>
              <T size={13} tone="secondary">{text}</T>
            </View>
          </View>
        ))}
      </View>
      {wide && (
        <Panel title="A channel, for example" meta="9 people within 150 m" style={{ maxWidth: 560 }}>
          <Radar people={EXAMPLE} size={360} />
        </Panel>
      )}
    </View>
  );

  const form = (
    <View style={{ gap: 16, width: '100%', maxWidth: 440 }}>
      <Panel label="Demo neighbourhood">
        <View style={{ gap: 4 }}>
          <T size={16} weight={500}>Demo neighbourhood</T>
          <T size={13} tone="secondary">Your own private street with 12 neighbours, 6 workers and their job history. Play the resident and the worker side by side in two tabs. Nothing is shared with other visitors</T>
        </View>
        <View style={{ gap: 8 }}>
          <T size={13} weight={500} tone="secondary">Start as</T>
          <Segmented label="Role" value={pick} onChange={setPick} options={[{ value: 'resident', label: 'Resident', icon: 'pin' }, { value: 'worker', label: 'Worker', icon: 'plumber' }]} />
          <T size={12} tone="muted">{pick === 'resident' ? 'I need a hand: something broke at home' : 'I fix things: plumber @rajan_plumber'}</T>
        </View>
        <PrimaryButton title={busy ? 'Setting up…' : `Enter as demo ${pick}`} label={`Enter as demo ${pick}`} size="lg" full icon="radio" disabled={busy} onPress={() => run(() => signInDemo(pick), dest)} />
      </Panel>

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1 }}><Divider /></View>
        <T size={12} tone="muted">or with your own handle</T>
        <View style={{ flex: 1 }}><Divider /></View>
      </View>

      <Panel>
        <Segmented label="Join or log in" value={mode} onChange={setMode} options={[{ value: 'join', label: 'Join' }, { value: 'login', label: 'Log in' }]} />
        <Field label="Handle" value={handle} onChangeText={setHandle} autoCapitalize="none" placeholder="e.g. rubber_duck" accessibilityLabel="Handle" />
        <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry placeholder="8 or more characters" accessibilityLabel="Password" />
        {mode === 'join' && pick === 'worker' && (
          <View style={{ gap: 6 }}>
            <T size={13} weight={500} tone="secondary">Your trade</T>
            <Segmented label="Trade" value={trade} onChange={setTrade} options={TRADES.map((t) => ({ value: t, label: t[0]!.toUpperCase() + t.slice(1) }))} />
          </View>
        )}
        <ErrorNote message={err ?? sessionError ?? note ?? null} />
        <Button title={mode === 'join' ? `Join as ${pick}` : 'Log in'} busy={busy} full disabled={handle.length < 2 || password.length < 8}
          onPress={() => run(() => mode === 'join' ? signUp(handle.trim(), password, pick, pick === 'worker' ? trade : null) : signIn(handle.trim(), password), dest)} />
        <T size={12} tone="muted">You are only ever shown as a handle and a distance band</T>
      </Panel>
    </View>
  );

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.page }} contentContainerStyle={{ flexGrow: 1 }}>
      <View style={{ flex: 1, width: '100%', maxWidth: 1280, alignSelf: 'center', padding: wide ? 48 : 16, paddingTop: wide ? 40 : 24,
        flexDirection: wide ? 'row' : 'column', gap: wide ? 64 : 32, alignItems: wide ? 'flex-start' : 'stretch' }}>
        {wide ? <View style={{ flex: 1, gap: 32 }}>{intro}{points}</View> : <>{intro}{form}{points}</>}
        {wide && <View style={{ width: 440, paddingTop: 56 }}>{form}</View>}
      </View>
    </ScrollView>
  );
}
