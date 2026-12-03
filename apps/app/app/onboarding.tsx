import React, { useState } from 'react';
import { Pressable, Text, TextInput, View, useWindowDimensions, type ViewStyle } from 'react-native';
import { useRouter } from 'expo-router';
import type { Trade } from '@hearby/shared';
import { Big, Body, Card, Chip, ErrorNote, GhostButton, Label, PagerDots, PrimaryButton, Screen } from '../src/components/ui';
import { CardCylinder } from '../src/components/radio';
import { useReducedMotion } from '../src/components/motion';
import { useSession } from '../src/state/session';
import { colors, radius } from '../src/theme';

const TRADES: Trade[] = ['plumber', 'electrician', 'carpenter'];

export default function Onboarding() {
  const { signUp, signIn, signInDemo, error: sessionError } = useSession();
  const router = useRouter();
  const reduced = useReducedMotion();
  const { width } = useWindowDimensions();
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

  const card = (role: 'resident' | 'worker', title: string, sub: string, tint: string, big: string) => {
    const selected = pick === role;
    const style = {
      flex: 1, minHeight: width < 520 ? 220 : 280, borderRadius: radius.card, padding: 20, justifyContent: 'space-between', backgroundColor: tint,
      boxShadow: selected ? '0 30px 60px -20px rgba(0,0,0,0.35)' : '0 10px 20px -14px rgba(0,0,0,0.2)',
      opacity: selected ? 1 : 0.7,
      ...(reduced ? {} : { transform: [{ perspective: 1200 }, { rotateY: `${role === 'resident' ? 6 : -6}deg` }, { scale: selected ? 1 : 0.94 }] }),
      ...(selected || reduced ? {} : { filter: 'blur(1.5px)' }),
    } as unknown as ViewStyle;
    return (
      <Pressable key={role} accessibilityRole="radio" accessibilityState={{ selected }} accessibilityLabel={`${title}. ${sub}`} onPress={() => setPick(role)} style={style}>
        <Label color={colors.ink}>{role}</Label>
        <Big size={width < 520 ? 44 : 60}>{big}</Big>
        <View><Text style={{ fontSize: 22, fontWeight: '800' }}>{title}</Text><Body style={{ marginTop: 4 }}>{sub}</Body></View>
      </Pressable>
    );
  };

  return (
    <Screen>
      <Label>Breaker breaker</Label>
      <Big size={width < 520 ? 52 : 76}>Anyone near?</Big>
      <Body color={colors.muted}>The neighbourhood radio, back on air. Find a trusted plumber, electrician or carpenter within 50 metres.</Body>
      <CardCylinder items={[
        { title: 'CH 09', sub: 'Sector 9', color: colors.blue, ink: colors.white },
        { title: '40 m', sub: 'a plumber', color: colors.mint },
        { title: '2 min', sub: 'to your door', color: colors.orange, ink: colors.white },
        { title: '7', sub: 'neighbours', color: '#f2b8a2' },
        { title: '10%', sub: 'no lead fees', color: '#ffd84a' },
        { title: '112', sub: 'SOS built in', color: colors.card },
      ]} />
      <View style={{ flexDirection: 'row', gap: 12 }} accessibilityRole="radiogroup">
        {card('resident', 'I need a hand', 'Something broke. Call the channel.', '#ffc9b8', 'Resident')}
        {card('worker', 'I fix things', 'Get jobs within walking distance.', colors.mint, 'Worker')}
      </View>
      <PagerDots count={2} index={pick === 'resident' ? 0 : 1} />

      <Card>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Chip title="Join" selected={mode === 'join'} onPress={() => setMode('join')} />
          <Chip title="Log in" selected={mode === 'login'} onPress={() => setMode('login')} />
        </View>
        <TextInput value={handle} onChangeText={setHandle} autoCapitalize="none" placeholder="Handle (e.g. rubber_duck)" accessibilityLabel="Handle"
          style={{ backgroundColor: '#ebebe9', borderRadius: radius.small, padding: 14, marginTop: 12, fontSize: 16 }} />
        <TextInput value={password} onChangeText={setPassword} secureTextEntry placeholder="Password (8+ characters)" accessibilityLabel="Password"
          style={{ backgroundColor: '#ebebe9', borderRadius: radius.small, padding: 14, marginTop: 8, fontSize: 16 }} />
        {mode === 'join' && pick === 'worker' && (
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 12, flexWrap: 'wrap' }} accessibilityRole="radiogroup">
            {TRADES.map((t) => <Chip key={t} title={t} selected={trade === t} onPress={() => setTrade(t)} />)}
          </View>
        )}
        <ErrorNote message={err ?? sessionError} />
        <View style={{ marginTop: 14 }}>
          <PrimaryButton title={mode === 'join' ? `Join as ${pick}` : 'Log in'} busy={busy} disabled={handle.length < 2 || password.length < 8}
            onPress={() => run(() => mode === 'join' ? signUp(handle.trim(), password, pick, pick === 'worker' ? trade : null) : signIn(handle.trim(), password), dest)} />
        </View>
      </Card>

      <Card tint="#dcdcd9" label="Demo neighbourhood">
        <Label>Judge mode</Label>
        <Text style={{ fontSize: 22, fontWeight: '800', marginVertical: 6 }}>Demo neighbourhood</Text>
        <Body color={colors.muted}>A private street just for you, with 12 neighbours, 6 workers and their job history. Logs in a demo resident and a demo worker so you can play both sides: open a second tab with ?as=worker, or use the role switch in the header.</Body>
        <View style={{ marginTop: 12 }}>
          <GhostButton title={busy ? '…' : `Enter as demo ${pick}`} label={`Demo neighbourhood: enter as demo ${pick}`} disabled={busy} onPress={() => run(() => signInDemo(pick), dest)} />
        </View>
      </Card>
      <Body color={colors.muted} style={{ fontSize: 12 }}>You will only ever be shown as a handle and a distance band. No phone numbers, no street addresses until a booking is accepted.</Body>
    </Screen>
  );
}
