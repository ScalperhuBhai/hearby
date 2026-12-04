import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { Badge, ErrorNote, Grid, Page, Panel, Segmented, StatCard, StatRow, T } from '../src/components/ui';
import { api } from '../src/lib/api';
import { rupees, trustLabel } from '../src/lib/format';
import type { Earnings } from '../src/lib/types';
import { useSession } from '../src/state/session';
import { colors } from '../src/theme';

interface BookingRow { id: string; state: string; trade: string; description: string; pricePaise: number; isOutOfRange: boolean; acceptedAt: string | null }

export default function EarningsScreen() {
  const { session, role } = useSession();
  const router = useRouter();
  const [e, setE] = useState<Earnings | null>(null);
  const [jobs, setJobs] = useState<BookingRow[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [view, setView] = useState<'today' | 'all'>('all');

  useEffect(() => {
    if (!session) { router.replace('/onboarding' as never); return; }
    if (role !== 'worker') { router.replace('/tune' as never); return; }
    api<Earnings>('/v1/earnings', { token: session.token }).then(setE).catch((x: Error) => setErr(x.message));
    api<BookingRow[]>('/v1/bookings', { token: session.token }).then(setJobs).catch(() => {});
  }, [session, role, router]);

  const p = e ? (view === 'today' ? e.today : e.allTime) : null;
  const gross = p ? p.payoutPaise + p.commissionPaise : 0;
  const verified = e?.verifiedJobs ?? 0;
  const pct = Math.min(1, verified / 10);
  const paid = jobs.filter((j) => j.state === 'rated' || j.state === 'done');

  return (
    <Page title="Earnings" context="What you kept, what Hearby kept, and your trust level"
      actions={<Segmented label="Period" value={view} onChange={setView} options={[{ value: 'today', label: 'Today' }, { value: 'all', label: 'All time' }]} />}>
      <ErrorNote message={err} />
      <StatRow>
        <StatCard icon="wallet" label="Your payout" value={p ? rupees(p.payoutPaise) : '…'} tone="positive" context={p ? `${p.jobCount} job${p.jobCount === 1 ? '' : 's'} · ${view === 'today' ? 'today' : 'all time'}` : ''} />
        <StatCard icon="inbox" label="Customers paid" value={p ? rupees(gross) : '…'} context="before commission" />
        <StatCard icon="shield" label="Hearby commission" value={p ? rupees(p.commissionPaise) : '…'} context="10 % in range, 15 % out of range" />
        <StatCard icon="star" label="Rating" value={e?.averageRating ?? '—'} context="present-verified reviews" />
      </StatRow>
      <Grid cols={[3, 2]}>
        <Panel title="Paid jobs" meta={`${paid.length}`}>
          {paid.length === 0 ? <T size={13} tone="muted">Jobs you finish show here with what you kept</T> : (
            <View>
              <View style={{ flexDirection: 'row', paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: colors.hairline }}>
                <T size={12} tone="muted" style={{ flex: 3 }}>Job</T>
                <T size={12} tone="muted" style={{ flex: 1, textAlign: 'right' }}>Price</T>
                <T size={12} tone="muted" style={{ flex: 1, textAlign: 'right' }}>You kept</T>
              </View>
              {paid.slice(0, 8).map((j, i, arr) => {
                const kept = Math.round(j.pricePaise * (j.isOutOfRange ? 0.85 : 0.9));
                return (
                  <View key={j.id} style={{ flexDirection: 'row', alignItems: 'center', minHeight: 48, borderBottomWidth: i === arr.length - 1 ? 0 : 1, borderBottomColor: colors.hairline }}>
                    <View style={{ flex: 3, minWidth: 0 }}>
                      <T size={13} weight={500} numberOfLines={1}>{j.description}</T>
                      <T size={12} tone="muted">{j.trade}{j.isOutOfRange ? ' · out of range' : ''}</T>
                    </View>
                    <T mono size={13} tone="secondary" style={{ flex: 1, textAlign: 'right' }}>{rupees(j.pricePaise)}</T>
                    <T mono size={13} weight={500} style={{ flex: 1, textAlign: 'right' }}>{rupees(kept)}</T>
                  </View>
                );
              })}
            </View>
          )}
          <T size={12} tone="muted">Demo numbers. Customers pay you in cash or UPI; in-app payouts are planned, not built</T>
        </Panel>
        <Panel title="Your trust level" label="Your trust level" action={e ? <Badge tone={e.trustLevel === 'trusted' ? 'positive' : 'neutral'}>{e.trustLevel}</Badge> : undefined}>
          <T mono size={32} weight={500}>{verified}<T mono size={16} tone="muted"> / 10</T></T>
          <View style={{ height: 8, borderRadius: 4, backgroundColor: colors.raised, overflow: 'hidden' }} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 10, now: Math.min(verified, 10) }}>
            <View style={{ width: `${pct * 100}%`, height: 8, borderRadius: 4, backgroundColor: verified >= 10 ? colors.positive : colors.accent }} />
          </View>
          <T size={13} tone="secondary">{e ? `${trustLabel(e.allTime.jobCount, e.verifiedJobs, e.trustLevel)}${e.averageRating ? ` · ★ ${e.averageRating}` : ''}` : ''}</T>
          <T size={12} tone="muted">A job counts as present-verified when your arrival was proven by the code or the sound handshake. 10 of them make you trusted</T>
        </Panel>
      </Grid>
    </Page>
  );
}
