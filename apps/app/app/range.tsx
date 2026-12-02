import React, { useEffect, useState } from 'react';
import { ScrollView, Text, TextInput, View, Pressable, type ViewStyle } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { PRICE_BANDS, calcCommission, toPaise, type Trade } from '@hearby/shared';
import { Big, Body, Card, Chip, ErrorNote, GhostButton, Label, PrimaryButton, Screen } from '../src/components/ui';
import { Ripple } from '../src/components/radio';
import { useReducedMotion } from '../src/components/motion';
import { api } from '../src/lib/api';
import { getLocation } from '../src/lib/location';
import { rupees } from '../src/lib/format';
import { useAwaitBooking } from '../src/lib/useAwaitBooking';
import type { DemandCellDto } from '../src/lib/types';
import { useSession } from '../src/state/session';
import { colors, radius } from '../src/theme';

const TRADES: Trade[] = ['plumber', 'electrician', 'carpenter'];

export default function OutOfRange() {
  const params = useLocalSearchParams<{ trade?: string; problem?: string }>();
  const { session, channel } = useSession();
  const router = useRouter();
  const reduced = useReducedMotion();
  const [trade, setTrade] = useState<Trade>((TRADES as string[]).includes(params.trade ?? '') ? (params.trade as Trade) : 'plumber');
  const [problem, setProblem] = useState(params.problem ?? '');
  const [cells, setCells] = useState<DemandCellDto[] | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const wait = useAwaitBooking();

  useEffect(() => {
    if (!session) { router.replace('/onboarding' as never); return; }
    let alive = true;
    (async () => {
      try {
        const fix = session.lat != null && session.lng != null ? { lat: session.lat, lng: session.lng } : await getLocation();
        const d = await api<DemandCellDto[]>(`/v1/demand?lat=${fix.lat}&lng=${fix.lng}&trade=${trade}`, { token: session.token });
        if (alive) setCells(d);
      } catch (e) { if (alive) { setErr((e as Error).message); setCells([]); } }
    })();
    return () => { alive = false; };
  }, [session, trade, router]);

  const workers = (channel?.people ?? []).filter((p) => p.role === 'worker' || p.role === 'both');
  const band = PRICE_BANDS[trade];
  const price = toPaise(Math.floor((band.minPaise + band.maxPaise) / 2));
  const commission = calcCommission(price, true);

  const book = async () => {
    if (!session) return;
    setBusy(true); setErr(null);
    try {
      await wait.start();
      await api('/v1/jobs', { method: 'POST', token: session.token, body: { trade, description: problem.trim(), is_out_of_range: true } });
      setSent(true);
    } catch (e) { wait.stop(); setErr((e as Error).message); } finally { setBusy(false); }
  };

  if (sent && wait.waiting) {
    return (
      <Screen>
        <Label>Out-of-range call sent</Label>
        <Ripple active label="150 m" />
        <Big size={48}>On air</Big>
        <Body>Reaching workers who have worked nearby. The first to accept gets the job at {rupees(price)}.</Body>
        <GhostButton title="Cancel" tone="danger" onPress={() => { wait.stop(); setSent(false); }} />
      </Screen>
    );
  }

  return (
    <Screen>
      <Label>Out of range</Label>
      <Big size={48}>Fading out…</Big>
      <Body color={colors.muted}>Nobody on the channel can reach you in 50 m for this trade. Here is who is nearest, and what neighbours got done.</Body>

      {/* Corridor: nearest workers recede into the distance */}
      <View accessible accessibilityLabel={`Nearest workers fading into the distance: ${workers.length} found`}
        style={{ height: 230, alignItems: 'center', justifyContent: 'flex-end', overflow: 'hidden', ...(reduced ? {} : { perspective: 600 }) } as unknown as ViewStyle}>
        {(workers.length ? workers.slice(0, 5) : [null, null, null]).map((w, i, arr) => {
          const depth = i / Math.max(arr.length - 1, 1);
          return (
            <View key={i} style={{
              position: reduced ? 'relative' : 'absolute', bottom: reduced ? 0 : 10 + i * 36, width: reduced ? '100%' : `${100 - i * 15}%`, height: 64, marginTop: reduced ? 6 : 0,
              borderRadius: radius.card, backgroundColor: w ? colors.mint : '#dcdcd9', opacity: 1 - depth * 0.75,
              paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
              ...(reduced ? {} : { transform: [{ translateZ: -i * 60 } as never] }),
            } as ViewStyle}>
              <Text style={{ fontWeight: '800', fontSize: 18 }}>{w ? `@${w.handle}` : 'No signal'}</Text>
              <Text style={{ fontWeight: '900', fontSize: 28, letterSpacing: -1 }}>{w ? w.distanceBand.replace('~', '') : '—'}</Text>
            </View>
          );
        })}
      </View>

      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }} accessibilityRole="radiogroup">
        {TRADES.map((t) => <Chip key={t} title={t} selected={trade === t} onPress={() => { setTrade(t); setPicked(null); setCells(null); }} />)}
      </View>

      <Label>Jobs done nearby</Label>
      <ErrorNote message={err} />
      {cells === null ? <Body color={colors.muted}>Reading the demand map…</Body> : cells.length === 0 ? (
        <Card><Body>No {trade} jobs recorded nearby yet. The demand map only shows places with 3 or more finished jobs, so nobody can be singled out.</Body></Card>
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingVertical: 8 }} accessibilityLabel="Jobs done nearby">
          {cells.map((c) => {
            const sel = picked === c.geohash7;
            return (
              <Pressable key={c.geohash7 + c.trade} accessibilityRole="button" accessibilityState={{ selected: sel }}
                accessibilityLabel={`${c.jobCount} ${c.trade} jobs done nearby. Out-of-range price ${rupees(price)}, Hearby commission ${rupees(commission)}`}
                onPress={() => setPicked(c.geohash7)}
                style={{ width: 180, height: 270, borderRadius: radius.card, padding: 16, justifyContent: 'space-between', backgroundColor: colors.burgundy,
                  borderWidth: sel ? 3 : 0, borderColor: colors.orange, boxShadow: '0 30px 60px -20px rgba(0,0,0,0.35)' } as ViewStyle}>
                <Label color="#e7b9c4">{c.trade}</Label>
                <View>
                  <Big size={64} color={colors.white}>{c.jobCount}</Big>
                  <Text style={{ color: '#f3d6dd', fontSize: 14, fontWeight: '600' }}>jobs done nearby</Text>
                </View>
                <View>
                  <Text style={{ color: colors.white, fontSize: 22, fontWeight: '900' }}>{rupees(price)}</Text>
                  <Text style={{ color: '#f3d6dd', fontSize: 12 }}>out-of-range price · Hearby 15% = {rupees(commission)}</Text>
                </View>
              </Pressable>
            );
          })}
        </ScrollView>
      )}

      <Card>
        <Label>Book out of range</Label>
        <TextInput value={problem} onChangeText={(v) => setProblem(v.slice(0, 120))} maxLength={120} placeholder="One line: what needs fixing?" accessibilityLabel="Describe the problem in one line"
          style={{ fontSize: 17, minHeight: 44 }} />
        <Body color={colors.muted} style={{ fontSize: 13, marginTop: 6 }}>Price {rupees(price)} · Hearby commission 15% ({rupees(commission)}), higher than the 10% in-range rate.</Body>
      </Card>
      <PrimaryButton title="Book out of range" busy={busy} disabled={problem.trim().length < 1} onPress={book} />
    </Screen>
  );
}
