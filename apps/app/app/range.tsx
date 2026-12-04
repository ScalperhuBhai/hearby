import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { PRICE_BANDS, calcCommission, toPaise, type Trade } from '@hearby/shared';
import { Avatar, Badge, Button, Empty, ErrorNote, Field, Grid, ListRow, Page, Panel, PrimaryButton, Segmented, StatCard, StatRow, T, TradeTile } from '../src/components/ui';
import { api } from '../src/lib/api';
import { getLocation } from '../src/lib/location';
import { bandTile, rupees, trustLabel } from '../src/lib/format';
import { useAwaitBooking } from '../src/lib/useAwaitBooking';
import type { DemandCellDto } from '../src/lib/types';
import { useSession } from '../src/state/session';
import { colors } from '../src/theme';

const TRADES: Trade[] = ['plumber', 'electrician', 'carpenter'];
const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1);

function ago(iso: string): string {
  const d = Math.max(0, Date.now() - new Date(iso).getTime());
  const days = Math.floor(d / 86_400_000);
  if (days >= 1) return `${days} day${days === 1 ? '' : 's'} ago`;
  const h = Math.floor(d / 3_600_000);
  return h >= 1 ? `${h} h ago` : 'today';
}

export default function JobsDoneNearby() {
  const params = useLocalSearchParams<{ trade?: string; problem?: string }>();
  const { session, channel } = useSession();
  const router = useRouter();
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
    setCells(null);
    (async () => {
      try {
        const fix = session.lat != null && session.lng != null ? { lat: session.lat, lng: session.lng } : await getLocation();
        const d = await api<DemandCellDto[]>(`/v1/demand?lat=${fix.lat}&lng=${fix.lng}&trade=${trade}`, { token: session.token });
        if (alive) { setCells(d); setPicked(d[0]?.geohash7 ?? null); }
      } catch (e) { if (alive) { setErr((e as Error).message); setCells([]); } }
    })();
    return () => { alive = false; };
  }, [session, trade, router]);

  const workers = (channel?.people ?? []).filter((p) => (p.role === 'worker' || p.role === 'both') && p.trade === trade);
  const band = PRICE_BANDS[trade];
  const price = toPaise(Math.floor((band.minPaise + band.maxPaise) / 2));
  const commission = calcCommission(price, true);
  const total = (cells ?? []).reduce((s, c) => s + c.jobCount, 0);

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
      <Page title="Calling workers who know your area" context={`${trade} · out of range · ${rupees(price)}`}
        actions={<Button title="Cancel call" variant="danger" icon="x" onPress={() => { wait.stop(); setSent(false); }} />}>
        <Panel title="Waiting for an answer" action={<Badge tone="accent">Ringing</Badge>}>
          <T tone="secondary">Your call goes to {trade}s who have finished jobs near you, up to about 150 m away. The first to accept gets it at {rupees(price)}; you will see them here straight away.</T>
        </Panel>
      </Page>
    );
  }

  return (
    <Page title="Jobs done nearby" context="Nobody in range? Book a worker who has already done this job near you, at the out-of-range price"
      actions={<Segmented label="Trade" value={trade} onChange={(t) => { setTrade(t); setPicked(null); }} options={TRADES.map((t) => ({ value: t, label: cap(t), icon: t }))} />}>
      <StatRow>
        <StatCard icon="pin" label={`${cap(trade)} jobs done nearby`} value={cells ? String(total) : '…'} context={`${cells?.length ?? 0} block${cells?.length === 1 ? '' : 's'} with 3 or more finished jobs`} />
        <StatCard icon="users" label={`${cap(trade)}s on your channel`} value={String(workers.length)} context="any distance" />
        <StatCard icon="wallet" label="Out-of-range price" value={rupees(price)} context={`Hearby 15 % = ${rupees(commission)}`} />
      </StatRow>
      <ErrorNote message={err} />
      <Grid cols={[3, 2]}>
        <View style={{ gap: 16 }}>
          <Panel title="Demand map" meta="blocks near you where neighbours got this done">
            {cells === null ? <T size={13} tone="muted">Reading the demand map…</T> : cells.length === 0 ? (
              <Empty icon="pin" title={`No ${trade} jobs recorded nearby yet`}>The demand map only shows blocks with 3 or more finished jobs, so nobody can be singled out</Empty>
            ) : (
              <View accessibilityLabel="Jobs done nearby">
                {cells.map((c, i) => (
                  <ListRow key={c.geohash7 + c.trade} last={i === cells.length - 1} selected={picked === c.geohash7} onPress={() => setPicked(c.geohash7)}
                    label={`${c.jobCount} ${c.trade} jobs done nearby, last ${ago(c.lastJobAt)}. Out-of-range price ${rupees(price)}, Hearby commission ${rupees(commission)}`}>
                    <TradeTile trade={c.trade} size={32} />
                    <View style={{ flex: 1 }}>
                      <T weight={500}>Block {i + 1}</T>
                      <T size={12} tone="muted">Last job {ago(c.lastJobAt)}</T>
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      <T mono weight={500}>{c.jobCount}</T>
                      <T size={12} tone="muted">jobs done</T>
                    </View>
                  </ListRow>
                ))}
              </View>
            )}
          </Panel>
          <Panel title={`${cap(trade)}s on your channel`} meta="nearest first">
            {workers.length === 0 ? <T size={13} tone="muted">None on the channel right now</T> : workers.map((w, i) => (
              <View key={w.handle} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, borderBottomWidth: i === workers.length - 1 ? 0 : 1, borderBottomColor: colors.hairline }}>
                <Avatar handle={w.handle} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <T weight={500}>@{w.handle}</T>
                  <T size={12} tone="muted" numberOfLines={1}>{trustLabel(w.jobs, w.verifiedJobs, w.trustLevel)}</T>
                </View>
                <T mono size={13}>{bandTile(w.distanceBand)}</T>
              </View>
            ))}
          </Panel>
        </View>
        <Panel title="Book out of range">
          <Field label="Problem" value={problem} onChangeText={(v) => setProblem(v.slice(0, 120))} maxLength={120} placeholder="One line: what needs fixing?" accessibilityLabel="Describe the problem in one line" />
          <View style={{ gap: 8 }}>
            <Line k="Price" v={rupees(price)} />
            <Line k="Hearby commission (15 %)" v={rupees(commission)} />
            <Line k="Worker gets" v={rupees(price - commission)} />
          </View>
          <T size={12} tone="muted">Out of range costs more because the worker walks further. In range, Hearby keeps 10 %</T>
          <PrimaryButton title="Book out of range" icon="send" full size="lg" busy={busy} disabled={problem.trim().length < 1} onPress={book} />
        </Panel>
      </Grid>
    </Page>
  );
}

function Line({ k, v }: { k: string; v: string }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', minHeight: 28, alignItems: 'center', borderBottomWidth: 1, borderBottomColor: colors.hairline }}>
      <T size={13} tone="secondary">{k}</T>
      <T mono size={13} weight={500}>{v}</T>
    </View>
  );
}
