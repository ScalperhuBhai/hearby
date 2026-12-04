import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { Badge, Button, ErrorNote, Grid, ListRow, Page, Panel, PrimaryButton, StatCard, StatRow, T, TradeTile } from '../src/components/ui';
import { Radar } from '../src/components/Radar';
import { PeopleTable } from '../src/components/PeopleTable';
import { Icon } from '../src/components/Icon';
import { useSession } from '../src/state/session';
import { api } from '../src/lib/api';
import { bandTile, channelLabel, etaMinutes, isInRange, rupees } from '../src/lib/format';
import { colors } from '../src/theme';

interface BookingRow { id: string; state: string; trade: string; description: string; pricePaise: number; acceptedAt: string | null; workerHandle: string }
const LIVE = ['accepted', 'on_the_way', 'arrived', 'done'];
const STATE: Record<string, string> = { accepted: 'Accepted', on_the_way: 'On the way', arrived: 'Arrived', done: 'Done, rate it', rated: 'Rated', cancelled: 'Cancelled', expired: 'Expired' };

export default function Overview() {
  const { session, channel, ready, error, role, refreshChannel } = useSession();
  const router = useRouter();
  const [bookings, setBookings] = useState<BookingRow[] | null>(null);

  useEffect(() => {
    if (!session) router.replace('/onboarding' as never);
    else if (role === 'worker') router.replace('/offers' as never);
  }, [session, role, router]);
  useEffect(() => {
    if (!session || !ready) return;
    const load = () => api<BookingRow[]>('/v1/bookings', { token: session.token }).then(setBookings).catch(() => setBookings([]));
    void load();
    const t = setInterval(() => { void refreshChannel().catch(() => {}); void load(); }, 8000);
    return () => clearInterval(t);
  }, [session, ready, refreshChannel]);

  const lbl = channel ? channelLabel(channel.geohash7) : { ch: 'CH --', sector: 'Tuning' };
  const people = channel?.people ?? [];
  const workers = people.filter((p) => p.role === 'worker' || p.role === 'both');
  const inRange = workers.filter((p) => isInRange(p.distanceBand));
  const nearest = [...workers].sort((a, b) => etaMinutes(a.distanceBand) - etaMinutes(b.distanceBand))[0];
  const active = bookings?.find((b) => LIVE.includes(b.state)) ?? null;
  const trades = (['plumber', 'electrician', 'carpenter'] as const).map((t) => ({ t, n: inRange.filter((w) => w.trade === t).length }));

  return (
    <Page
      title={`${lbl.ch} · ${lbl.sector}`}
      context={ready ? `Your channel: everyone within about 50 m of your door. ${channel?.memberCount ?? 0} on the channel right now` : 'Finding your channel…'}
      actions={<>
        <Button title="Jobs done nearby" icon="pin" onPress={() => router.push('/range' as never)} />
        <PrimaryButton title="Call the channel" icon="megaphone" label="Call the channel: post a quick job to everyone nearby" onPress={() => router.push('/call' as never)} />
      </>}>
      <ErrorNote message={error} />
      <StatRow>
        <StatCard icon="users" label="On the channel" value={String(channel?.memberCount ?? 0)} context={`${people.length - workers.length} neighbours, ${workers.length} workers`} />
        <StatCard icon="shield" label="Workers within 50 m" value={String(inRange.length)} context={trades.map((x) => `${x.n} ${x.t}${x.n === 1 ? '' : 's'}`).join(' · ')} />
        <StatCard icon="clock" label="Nearest worker" value={nearest ? `~${etaMinutes(nearest.distanceBand)} min` : '—'} context={nearest ? `@${nearest.handle} · ${bandTile(nearest.distanceBand)}` : 'Nobody in range'} />
        <StatCard icon="inbox" label="Your booking" mono={false} value={active ? STATE[active.state] ?? active.state : 'None open'}
          context={active ? `${active.trade} · @${active.workerHandle}` : `${bookings?.filter((b) => b.state === 'rated').length ?? 0} finished`} />
      </StatRow>

      <Grid cols={[3, 2]}>
        <Panel title="Your channel" meta="live" action={<Badge dot={colors.positive}>{channel?.signalLevel === 'strong' ? 'Strong signal' : channel?.signalLevel === 'medium' ? 'Good signal' : channel?.signalLevel === 'low' ? 'Weak signal' : 'No signal'}</Badge>}>
          <Radar people={people} />
        </Panel>
        <View style={{ gap: 16 }}>
          {active && (
            <Panel title="In progress" label="Resume your booking" action={<Badge tone="accent">{STATE[active.state] ?? active.state}</Badge>}>
              <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
                <TradeTile trade={active.trade} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <T weight={500} numberOfLines={1}>{active.description}</T>
                  <T size={13} tone="muted">@{active.workerHandle} · <T mono size={13} tone="muted">{rupees(active.pricePaise)}</T></T>
                </View>
              </View>
              <Button title="Open booking" icon="chevron" full onPress={() => router.push(`/booking/${active.id}` as never)} />
            </Panel>
          )}
          <Panel title="Who can come now" meta="within 50 m" action={<Button size="sm" variant="ghost" title="All workers" icon="users" onPress={() => router.push('/workers' as never)} />}>
            <View>
              {trades.map((x, i) => (
                <ListRow key={x.t} last={i === trades.length - 1} label={`Call a ${x.t}. ${x.n} in range`}
                  onPress={() => router.push({ pathname: '/call', params: { trade: x.t } } as never)}>
                  <TradeTile trade={x.t} size={32} />
                  <View style={{ flex: 1 }}>
                    <T weight={500}>{x.t[0]!.toUpperCase() + x.t.slice(1)}</T>
                    <T size={12} tone="muted">{x.n ? `${x.n} in range` : 'None in range, see jobs done nearby'}</T>
                  </View>
                  <Icon name="chevron" color={colors.muted} />
                </ListRow>
              ))}
            </View>
          </Panel>
          <Panel title="Your bookings" meta={bookings ? String(bookings.length) : undefined}>
            {!bookings || bookings.length === 0 ? <T size={13} tone="muted">No bookings yet. Call the channel when something breaks</T> : (
              <View>
                {bookings.slice(0, 4).map((b, i, arr) => (
                  <ListRow key={b.id} last={i === arr.length - 1} label={`${b.trade}: ${b.description}, ${STATE[b.state] ?? b.state}`} onPress={() => router.push(`/booking/${b.id}` as never)}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <T size={13} weight={500} numberOfLines={1}>{b.description}</T>
                      <T size={12} tone="muted">{b.trade} · @{b.workerHandle}</T>
                    </View>
                    <T mono size={13}>{rupees(b.pricePaise)}</T>
                    <Badge tone={b.state === 'rated' ? 'positive' : LIVE.includes(b.state) ? 'accent' : 'neutral'}>{STATE[b.state] ?? b.state}</Badge>
                  </ListRow>
                ))}
              </View>
            )}
          </Panel>
        </View>
      </Grid>

      <Panel title="On the channel" meta={`${people.length} people · distance bands only`}>
        <PeopleTable people={people} />
      </Panel>
    </Page>
  );
}
