import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Body, Card, ErrorNote, GhostButton, Label, PrimaryButton, Screen } from '../src/components/ui';
import { ChannelDial, CardCylinder } from '../src/components/radio';
import { Ribbon } from '../src/components/Ribbon';
import { RadioPrintCard } from '../src/components/RadioPrintCard';
import { DemoPanel } from '../src/components/DemoPanel';
import { useSession } from '../src/state/session';
import { findActiveBooking } from '../src/lib/useAwaitBooking';
import { channelLabel, bandTile } from '../src/lib/format';
import { colors } from '../src/theme';

export default function Tune() {
  const { session, channel, ready, error, role, refreshChannel } = useSession();
  const router = useRouter();
  const [active, setActive] = useState<{ id: string; state: string; trade: string } | null>(null);

  useEffect(() => { if (session && ready) findActiveBooking(session.token).then(setActive); }, [session, ready]);
  useEffect(() => {
    if (!session) router.replace('/onboarding' as never);
    else if (role === 'worker') router.replace('/offers' as never);
  }, [session, role, router]);
  useEffect(() => {
    const t = setInterval(() => { void refreshChannel().catch(() => {}); }, 8000);
    return () => clearInterval(t);
  }, [refreshChannel]);

  const lbl = channel ? channelLabel(channel.geohash7) : { ch: 'CH --', sector: 'Tuning…' };
  const people = channel?.people ?? [];
  return (
    <Screen>
      <Label>Tune in</Label>
      <ChannelDial ch={lbl.ch} sector={lbl.sector} level={channel?.signalLevel ?? 'none'} count={channel?.memberCount ?? 0} />
      <ErrorNote message={error} />
      {!ready && !error && <Text accessibilityLiveRegion="polite" style={{ fontSize: 15, color: colors.muted }}>Finding your channel…</Text>}
      {ready && !error && people.length === 0 && (
        <Card label="Quiet channel">
          <Label>Quiet channel</Label>
          <Body>Nobody is on your channel right now. You can still call it, or see jobs done nearby.</Body>
        </Card>
      )}
      {people.length > 0 && (
        <CardCylinder items={people.slice(0, 8).map((p, i) => ({
          title: bandTile(p.distanceBand), sub: `@${p.handle}`, color: [colors.mint, colors.card, '#ffd84a', '#f2b8a2'][i % 4]!,
        }))} />
      )}
      <Ribbon people={people} />
      {active && (
        <Card label="Resume your booking" tint={colors.mint}>
          <Label color={colors.ink}>In progress</Label>
          <Text style={{ fontSize: 22, fontWeight: '800', marginVertical: 6 }}>{active.trade} · {active.state.replace(/_/g, ' ')}</Text>
          <GhostButton title="Open booking" onPress={() => router.push(`/booking/${active.id}` as never)} />
        </Card>
      )}
      <PrimaryButton title="Call the channel" label="Call the channel: post a quick job to everyone nearby" onPress={() => router.push('/call' as never)} />
      <View style={{ alignItems: 'center' }}>
        <GhostButton title="Nobody near? Jobs done nearby" tone="blue" onPress={() => router.push('/range' as never)} />
      </View>
      <RadioPrintCard />
      <DemoPanel />
    </Screen>
  );
}
