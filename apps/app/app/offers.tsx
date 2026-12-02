import React, { useCallback, useEffect, useState } from 'react';
import { Text, View, type ViewStyle } from 'react-native';
import { useRouter } from 'expo-router';
import { Big, Body, Card, ErrorNote, GhostButton, Label, PrimaryButton, Screen } from '../src/components/ui';
import { SignalMeter } from '../src/components/radio';
import { DemoPanel } from '../src/components/DemoPanel';
import { tilt, useReducedMotion } from '../src/components/motion';
import { api } from '../src/lib/api';
import { channelLabel, etaMinutes, rupees } from '../src/lib/format';
import { findActiveBooking } from '../src/lib/useAwaitBooking';
import type { Offer } from '../src/lib/types';
import { useSession } from '../src/state/session';
import { colors, radius } from '../src/theme';

export default function Offers() {
  const { session, rt, ready, channel, role } = useSession();
  const router = useRouter();
  const reduced = useReducedMotion();
  const [offers, setOffers] = useState<Offer[]>([]);
  const [active, setActive] = useState<{ id: string; state: string; trade: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!session) return;
    try { setOffers(await api<Offer[]>('/v1/offers', { token: session.token })); } catch (e) { setErr((e as Error).message); }
  }, [session]);

  useEffect(() => { if (!session) router.replace('/onboarding' as never); else if (role === 'resident') router.replace('/tune' as never); }, [session, role, router]);
  useEffect(() => {
    if (!ready) return;
    void load();
    if (session) findActiveBooking(session.token).then(setActive);
    const t = setInterval(() => { void load(); }, 4000);
    return () => clearInterval(t);
  }, [ready, load, session]);
  useEffect(() => rt?.on((m) => { if (m.type === 'JOB_OFFERED') void load(); }), [rt, load]);

  const accept = async (o: Offer) => {
    if (!session) return;
    setBusy(o.id); setErr(null);
    try {
      const d = await api<{ bookingId: string }>(`/v1/offers/${o.id}/accept`, { method: 'POST', token: session.token });
      router.replace({ pathname: '/booking/[id]', params: { id: d.bookingId, eta: String(etaMinutes(o.distanceBand)) } } as never);
    } catch (e) { setErr((e as Error).message); void load(); } finally { setBusy(null); }
  };

  const lbl = channel ? channelLabel(channel.geohash7) : { ch: 'CH --', sector: '' };
  return (
    <Screen dark>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <View>
          <Label color={colors.mint}>You are on air</Label>
          <Text style={{ color: colors.white, fontSize: 28, fontWeight: '900', letterSpacing: -1 }}>{lbl.ch} · {lbl.sector}</Text>
        </View>
        <SignalMeter level={channel?.signalLevel ?? 'none'} dark />
      </View>
      <ErrorNote message={err} />
      {active && (
        <Card dark label="Resume your booking">
          <Label color={colors.mint}>In progress</Label>
          <Text style={{ color: colors.white, fontSize: 22, fontWeight: '800', marginVertical: 6 }}>{active.trade} · {active.state.replace(/_/g, ' ')}</Text>
          <GhostButton title="Open booking" tone="light" onPress={() => router.push(`/booking/${active.id}` as never)} />
        </Card>
      )}
      {offers.length === 0 ? (
        <Card dark label="No offers right now">
          <Big size={56} color={colors.mint}>Quiet</Big>
          <Body color="#bbb">No jobs on your channel yet. Offers appear here the moment a neighbour calls, nearest worker first.</Body>
        </Card>
      ) : (
        <View style={{ gap: 14, paddingVertical: 10 }} accessibilityLabel={`${offers.length} incoming job offers`}>
          {offers.map((o, i) => (
            <View key={o.id} accessible={false}
              style={[{ marginLeft: reduced ? 0 : i * 10, backgroundColor: '#1a1a1a', borderRadius: radius.card, padding: 20, borderWidth: 1, borderColor: i === 0 ? colors.mint : '#2a2a2a', boxShadow: '0 30px 60px -20px rgba(0,0,0,0.6)' } as ViewStyle,
                tilt(6, -8, reduced, -1 * (i % 2))]}>
              <Label color={colors.mint}>{o.trade} · {o.distanceBand} away</Label>
              <Text style={{ color: colors.white, fontSize: 22, fontWeight: '800', marginVertical: 8 }}>{o.description}</Text>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}>
                <Big size={56} color={colors.white}>{o.distanceBand.replace('~', '')}</Big>
                <Text style={{ color: '#bbb', fontSize: 14 }}>{rupees(o.priceMinPaise)}–{rupees(o.priceMaxPaise)}</Text>
              </View>
              <View style={{ marginTop: 14 }}>
                {i === 0
                  ? <PrimaryButton title="Accept" label={`Accept ${o.trade} job: ${o.description}`} busy={busy === o.id} onPress={() => accept(o)} />
                  : <GhostButton title="Accept" tone="light" label={`Accept ${o.trade} job: ${o.description}`} disabled={busy !== null} onPress={() => accept(o)} />}
              </View>
            </View>
          ))}
        </View>
      )}
      <DemoPanel dark />
    </Screen>
  );
}
