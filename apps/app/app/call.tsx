import React, { useState } from 'react';
import { Pressable, Text, TextInput, View, type ViewStyle } from 'react-native';
import { useRouter } from 'expo-router';
import { PRICE_BANDS, type Trade } from '@hearby/shared';
import { Big, Body, Card, Chip, ErrorNote, GhostButton, Label, PrimaryButton, Screen } from '../src/components/ui';
import { Ripple } from '../src/components/radio';
import { useReducedMotion } from '../src/components/motion';
import { api } from '../src/lib/api';
import { rupees, isInRange } from '../src/lib/format';
import { useAwaitBooking } from '../src/lib/useAwaitBooking';
import { useSession } from '../src/state/session';
import { colors, radius } from '../src/theme';

const TRADES: { t: Trade; name: string; glyph: string; color: string; ink?: string }[] = [
  { t: 'plumber', name: 'Plumber', glyph: 'PL', color: colors.blue, ink: colors.white },
  { t: 'electrician', name: 'Electrician', glyph: 'EL', color: '#ffd84a' },
  { t: 'carpenter', name: 'Carpenter', glyph: 'CA', color: colors.mint },
];

export default function Call() {
  const { session, channel } = useSession();
  const router = useRouter();
  const reduced = useReducedMotion();
  const [trade, setTrade] = useState<Trade>('plumber');
  const [problem, setProblem] = useState('');
  const [when, setWhen] = useState<'now' | 'later'>('now');
  const [later, setLater] = useState(60);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const wait = useAwaitBooking();

  const band = PRICE_BANDS[trade];
  const nearby = (channel?.people ?? []).filter((p) => p.trade === trade && (p.role === 'worker' || p.role === 'both'));
  const inRange = nearby.filter((p) => isInRange(p.distanceBand));

  const send = async () => {
    if (!session) return;
    setErr(null);
    if (inRange.length === 0) {
      router.push({ pathname: '/range', params: { trade, problem } } as never);
      return;
    }
    setBusy(true);
    try {
      await wait.start();
      await api('/v1/jobs', { method: 'POST', token: session.token, body: {
        trade, description: problem.trim(),
        ...(when === 'later' ? { schedule: new Date(Date.now() + later * 60000).toISOString() } : {}),
      } });
      setSent(true);
    } catch (e) { wait.stop(); setErr((e as Error).message); } finally { setBusy(false); }
  };

  if (sent && (wait.waiting || wait.expired)) {
    return (
      <Screen>
        <Label>Call sent</Label>
        <Ripple active={wait.waiting} />
        <Big size={56}>{wait.expired ? 'No answer' : 'On air'}</Big>
        <Body>{wait.expired ? 'Nobody accepted in time.' : `Calling ${inRange.length} ${trade}${inRange.length === 1 ? '' : 's'} within 50 m. First to accept wins.`}</Body>
        {(wait.slow || wait.expired) && (
          <Card>
            <Body>Still quiet on the channel. You can keep waiting, or look at jobs done nearby.</Body>
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
              <GhostButton title="Jobs done nearby" tone="blue" onPress={() => router.push({ pathname: '/range', params: { trade, problem } } as never)} />
              <GhostButton title="Cancel" tone="danger" onPress={() => { wait.stop(); setSent(false); }} />
            </View>
          </Card>
        )}
        {!wait.slow && !wait.expired && <GhostButton title="Cancel" tone="danger" onPress={() => { wait.stop(); setSent(false); }} />}
      </Screen>
    );
  }

  return (
    <Screen>
      <Label>Call the channel</Label>
      <Big size={44}>What broke?</Big>
      <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: 10, paddingVertical: 14, ...(reduced ? {} : { transform: [{ perspective: 1200 }, { rotateX: '8deg' }, { rotateZ: '-2deg' }] }) } as ViewStyle}>
        {TRADES.map((x, i) => (
          <Pressable key={x.t} accessibilityRole="radio" accessibilityState={{ selected: trade === x.t }} accessibilityLabel={x.name} onPress={() => setTrade(x.t)}
            style={{ flex: 1, minHeight: 150, borderRadius: radius.card, padding: 14, justifyContent: 'space-between', backgroundColor: x.color,
              opacity: trade === x.t ? 1 : 0.55, boxShadow: '0 24px 40px -18px rgba(0,0,0,0.3)',
              ...(reduced ? {} : { transform: [{ translateY: i === 1 ? -6 : 0 }, { scale: trade === x.t ? 1.04 : 0.97 }] }) } as ViewStyle}>
            <Text style={{ fontSize: 40, fontWeight: '900', letterSpacing: -2, color: x.ink ?? colors.ink }}>{x.glyph}</Text>
            <Text style={{ fontSize: 14, fontWeight: '800', color: x.ink ?? colors.ink }}>{x.name}</Text>
          </Pressable>
        ))}
      </View>
      <Card>
        <TextInput value={problem} onChangeText={(v) => setProblem(v.slice(0, 120))} maxLength={120} placeholder="One line: e.g. tap leaking under the sink"
          accessibilityLabel="Describe the problem in one line" style={{ fontSize: 17, minHeight: 44 }} />
        <Text style={{ color: colors.muted, fontSize: 12, textAlign: 'right' }}>{problem.length}/120</Text>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 10, flexWrap: 'wrap' }} accessibilityRole="radiogroup">
          <Chip title="Now" selected={when === 'now'} onPress={() => setWhen('now')} />
          <Chip title="Later" selected={when === 'later'} onPress={() => setWhen('later')} />
          {when === 'later' && [60, 180, 720].map((m) => <Chip key={m} title={m < 120 ? 'In 1 h' : m < 300 ? 'In 3 h' : 'In 12 h'} selected={later === m} onPress={() => setLater(m)} />)}
        </View>
        <View style={{ marginTop: 16 }}>
          <Label>Price band</Label>
          <Text style={{ fontSize: 34, fontWeight: '900', letterSpacing: -1 }} accessibilityLabel={`Price band ${rupees(band.minPaise)} to ${rupees(band.maxPaise)}`}>{rupees(band.minPaise)}–{rupees(band.maxPaise)}</Text>
          <Body color={colors.muted} style={{ fontSize: 13 }}>Upfront estimate. {inRange.length} {trade}{inRange.length === 1 ? '' : 's'} within 50 m right now.</Body>
        </View>
      </Card>
      <ErrorNote message={err} />
      <PrimaryButton title="Send" label="Send your call to the channel" busy={busy} disabled={problem.trim().length < 1} onPress={send} />
      {inRange.length === 0 && <Body color={colors.muted} style={{ fontSize: 13 }}>No {trade} in range at the moment. Sending will show jobs done nearby instead.</Body>}
    </Screen>
  );
}
