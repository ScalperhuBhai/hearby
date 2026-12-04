import React, { useState } from 'react';
import { Pressable, View, type ViewStyle } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { PRICE_BANDS, type Trade } from '@hearby/shared';
import { Avatar, Badge, Button, Empty, ErrorNote, Field, Grid, Page, Panel, PrimaryButton, Segmented, T, TradeTile } from '../src/components/ui';
import { Icon } from '../src/components/Icon';
import { Calling } from '../src/components/Calling';
import { Art, TRADE_ART } from '../src/components/Art';
import { api } from '../src/lib/api';
import { bandTile, etaMinutes, isInRange, rupees, trustLabel } from '../src/lib/format';
import { useAwaitBooking } from '../src/lib/useAwaitBooking';
import { useSession } from '../src/state/session';
import { colors, ease, radius } from '../src/theme';

const TRADES: { t: Trade; name: string; what: string }[] = [
  { t: 'plumber', name: 'Plumber', what: 'Leaks, taps, drains, toilets' },
  { t: 'electrician', name: 'Electrician', what: 'Switches, wiring, fans, lights' },
  { t: 'carpenter', name: 'Carpenter', what: 'Doors, hinges, furniture, shelves' },
];

export default function Call() {
  const params = useLocalSearchParams<{ trade?: string }>();
  const { session, channel } = useSession();
  const router = useRouter();
  const [trade, setTrade] = useState<Trade>(TRADES.some((x) => x.t === params.trade) ? (params.trade as Trade) : 'plumber');
  const [problem, setProblem] = useState('');
  const [when, setWhen] = useState<'now' | 'later'>('now');
  const [later, setLater] = useState<'60' | '180' | '720'>('60');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const wait = useAwaitBooking();

  const band = PRICE_BANDS[trade];
  const workers = (channel?.people ?? []).filter((p) => p.trade === trade && (p.role === 'worker' || p.role === 'both'));
  const inRange = workers.filter((p) => isInRange(p.distanceBand)).sort((a, b) => etaMinutes(a.distanceBand) - etaMinutes(b.distanceBand));

  const send = async () => {
    if (!session) return;
    setErr(null);
    if (inRange.length === 0) { router.push({ pathname: '/range', params: { trade, problem } } as never); return; }
    setBusy(true);
    try {
      await wait.start();
      await api('/v1/jobs', { method: 'POST', token: session.token, body: {
        trade, description: problem.trim(),
        ...(when === 'later' ? { schedule: new Date(Date.now() + Number(later) * 60000).toISOString() } : {}),
      } });
      setSent(true);
    } catch (e) { wait.stop(); setErr((e as Error).message); } finally { setBusy(false); }
  };

  if (sent && (wait.waiting || wait.expired)) {
    const cancel = () => { wait.stop(); setSent(false); };
    return (
      <Page key="calling" title="Calling the channel" context={`${trade} · “${problem.trim()}”`}>
        <Grid cols={[3, 2]}>
          <Calling state={wait.expired ? 'quiet' : 'ringing'} people={inRange} onCancel={cancel}
            title={wait.expired ? 'No answer yet' : `Calling ${inRange.length} ${trade}${inRange.length === 1 ? '' : 's'} near you`}
            sub={wait.expired ? 'Nobody accepted in time. Try workers who did this job nearby' : 'Nearest first. The first to accept is on the way, and you see them here'} />
          <View style={{ gap: 16 }}>
            <Panel title="Who hears your call" meta={`${inRange.length} within 50 m`}>
              {inRange.map((w, i) => (
                <View key={w.handle} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, borderBottomWidth: i === inRange.length - 1 ? 0 : 1, borderBottomColor: colors.hairline }}>
                  <Avatar handle={w.handle} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <T weight={500}>@{w.handle}</T>
                    <T size={12} tone="muted" numberOfLines={1}>{trustLabel(w.jobs, w.verifiedJobs, w.trustLevel)}</T>
                  </View>
                  <Badge tone={wait.expired ? 'neutral' : 'accent'}>{wait.expired ? 'No reply' : 'Ringing'}</Badge>
                </View>
              ))}
            </Panel>
            <Panel title="Your call">
              <Row k="Trade" v={trade} />
              <Row k="Problem" v={problem.trim()} />
              <Row k="Price band" v={`${rupees(band.minPaise)}–${rupees(band.maxPaise)}`} mono />
              {(wait.slow || wait.expired) && <Button title="Jobs done nearby" icon="pin" full onPress={() => router.push({ pathname: '/range', params: { trade, problem } } as never)} />}
            </Panel>
          </View>
        </Grid>
      </Page>
    );
  }

  return (
    <Page title="Call the channel" context="Tell the workers around you what broke. The nearest one who accepts is on the way">
      <Grid cols={[3, 2]}>
        <Panel title="What broke?">
          <View accessibilityRole="radiogroup" accessibilityLabel="Trade" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
            {TRADES.map((x) => {
              const on = trade === x.t;
              const n = (channel?.people ?? []).filter((p) => p.trade === x.t && isInRange(p.distanceBand)).length;
              return (
                <Pressable key={x.t} accessibilityRole="radio" accessibilityState={{ selected: on, checked: on }} accessibilityLabel={`${x.name}. ${n} in range`} onPress={() => setTrade(x.t)}
                  style={(st) => [{ flexGrow: 1, flexBasis: 180, padding: 16, gap: 12, borderRadius: radius.card, borderWidth: 1,
                    borderColor: on ? colors.ink : colors.hairlineStrong, backgroundColor: on ? colors.accentTint : (st as { hovered?: boolean }).hovered ? colors.raised : colors.card,
                  } as ViewStyle, { transitionProperty: 'background-color, border-color', transitionDuration: '160ms', transitionTimingFunction: ease } as unknown as ViewStyle]}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Art name={TRADE_ART[x.t]!} size={64} rotate={-6} fallback={<TradeTile trade={x.t} />} />
                    {on && <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' }}><Icon name="check" size={14} color={colors.accent} /></View>}
                  </View>
                  <View style={{ gap: 2 }}>
                    <T weight={500}>{x.name}</T>
                    <T size={12} tone="muted">{x.what}</T>
                  </View>
                  <T mono size={12} tone={n ? 'positive' : 'muted'}>{n} in range</T>
                </Pressable>
              );
            })}
          </View>
          <Field label="Problem" value={problem} onChangeText={(v) => setProblem(v.slice(0, 120))} maxLength={120}
            placeholder="One line: e.g. tap leaking under the sink" accessibilityLabel="Describe the problem in one line" hint={`${problem.length}/120 · shown to workers on your channel`} />
          <View style={{ gap: 8 }}>
            <T size={13} weight={500} tone="secondary">When</T>
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              <Segmented label="When" value={when} onChange={setWhen} options={[{ value: 'now', label: 'Now', icon: 'clock' }, { value: 'later', label: 'Later' }]} />
              {when === 'later' && <Segmented label="How much later" value={later} onChange={setLater} options={[{ value: '60', label: 'In 1 h' }, { value: '180', label: 'In 3 h' }, { value: '720', label: 'In 12 h' }]} />}
            </View>
          </View>
          <ErrorNote message={err} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <PrimaryButton title={inRange.length ? 'Send' : 'See jobs done nearby'} icon="send" size="lg" label="Send your call to the channel" busy={busy} disabled={problem.trim().length < 1} onPress={send} />
            <T size={13} tone="muted">{inRange.length ? `Goes to ${inRange.length} ${trade}${inRange.length === 1 ? '' : 's'} within 50 m` : `No ${trade} in range right now`}</T>
          </View>
        </Panel>

        <View style={{ gap: 16 }}>
          <Panel title="Price" meta="upfront estimate">
            <T mono size={32} weight={500} label={`Price band ${rupees(band.minPaise)} to ${rupees(band.maxPaise)}`}>{rupees(band.minPaise)}–{rupees(band.maxPaise)}</T>
            <T size={13} tone="secondary">The worker confirms the price when they accept. Pay them cash or UPI when the job is done. Hearby keeps 10 % for jobs in range and never charges workers for leads.</T>
          </Panel>
          <Panel title="Who will hear it" meta={`${inRange.length} in range`}>
            {inRange.length === 0 ? (
              <Empty icon="pin" title={`No ${trade} within 50 m`}>Send anyway to see who has done {trade} jobs near you</Empty>
            ) : inRange.slice(0, 5).map((w, i, arr) => (
              <View key={w.handle} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, borderBottomWidth: i === arr.length - 1 ? 0 : 1, borderBottomColor: colors.hairline }}>
                <Avatar handle={w.handle} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <T weight={500} numberOfLines={1}>@{w.handle}</T>
                  <T size={12} tone="muted" numberOfLines={1}>{trustLabel(w.jobs, w.verifiedJobs, w.trustLevel)}</T>
                </View>
                <T mono size={13}>{bandTile(w.distanceBand)}</T>
              </View>
            ))}
          </Panel>
        </View>
      </Grid>
    </Page>
  );
}

function Row({ k, v, mono }: { k: string; v: string; mono?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 16, minHeight: 28, alignItems: 'center' }}>
      <T size={13} tone="muted">{k}</T>
      <T size={13} mono={mono} style={{ flexShrink: 1, textAlign: 'right' }}>{v}</T>
    </View>
  );
}
