import React, { useEffect, useState } from 'react';
import { Text, View, useWindowDimensions, type ViewStyle } from 'react-native';
import { useRouter } from 'expo-router';
import { Big, Body, Card, Chip, ErrorNote, Label, PagerDots, Screen } from '../src/components/ui';
import { api } from '../src/lib/api';
import { rupees, trustLabel } from '../src/lib/format';
import type { Earnings } from '../src/lib/types';
import { useSession } from '../src/state/session';
import { colors, radius } from '../src/theme';

export default function EarningsScreen() {
  const { session, role } = useSession();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const [e, setE] = useState<Earnings | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [view, setView] = useState<0 | 1>(0);

  useEffect(() => {
    if (!session) { router.replace('/onboarding' as never); return; }
    if (role !== 'worker') { router.replace('/tune' as never); return; }
    api<Earnings>('/v1/earnings', { token: session.token }).then(setE).catch((x: Error) => setErr(x.message));
  }, [session, role, router]);

  const p = e ? (view === 0 ? e.today : e.allTime) : null;
  const wide = width >= 560;
  return (
    <Screen>
      <Label>Earnings</Label>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Chip title="Today" selected={view === 0} onPress={() => setView(0)} />
        <Chip title="All time" selected={view === 1} onPress={() => setView(1)} />
      </View>
      <ErrorNote message={err} />
      <View style={{ flexDirection: wide ? 'row' : 'column', gap: 14 }}>
        <View style={{ flex: 1, backgroundColor: colors.ink, borderRadius: radius.card, padding: 22, minHeight: 200, justifyContent: 'space-between', boxShadow: '0 30px 60px -20px rgba(0,0,0,0.35)' } as ViewStyle}
          accessible accessibilityLabel={`Payout ${p ? rupees(p.payoutPaise) : 'loading'}`}>
          <Label color={colors.mint}>Your payout</Label>
          <Big size={64} color={colors.mint}>{p ? rupees(p.payoutPaise) : '—'}</Big>
          <Text style={{ color: '#bbb' }}>{p ? `${p.jobCount} job${p.jobCount === 1 ? '' : 's'}` : ''}</Text>
        </View>
        <Card style={{ flex: 1, minHeight: 200, justifyContent: 'space-between' }} label={`Hearby commission ${p ? rupees(p.commissionPaise) : 'loading'}`}>
          <Label>Hearby commission</Label>
          <Big size={64} color={colors.orange}>{p ? rupees(p.commissionPaise) : '—'}</Big>
          <Body color={colors.muted} style={{ fontSize: 13 }}>10% in range, 15% out of range. No lead fees.</Body>
        </Card>
      </View>
      <PagerDots count={2} index={view} />
      {e && (
        <Card tint={colors.mint} label="Your trust level">
          <Label color={colors.ink}>Your trust level</Label>
          <Text style={{ fontSize: 26, fontWeight: '900', marginVertical: 6 }}>{e.trustLevel}</Text>
          <Body>{trustLabel(e.allTime.jobCount, e.verifiedJobs, e.trustLevel)}{e.averageRating ? ` · ★ ${e.averageRating}` : ''}</Body>
        </Card>
      )}
      <Body color={colors.muted} style={{ fontSize: 12 }}>Demo numbers. Real UPI payouts are planned, not built.</Body>
    </Screen>
  );
}
