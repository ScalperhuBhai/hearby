import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { Empty, Page, Segmented, SignalMeter, T, useWide } from '../src/components/ui';
import { UnderlineTabs, WorkerListCard, WorkerTile } from '../src/components/WorkerCards';
import { Icon } from '../src/components/Icon';
import { api } from '../src/lib/api';
import { bandTile, channelLabel, etaMinutes, isInRange } from '../src/lib/format';
import { useSaved } from '../src/lib/saved';
import type { ChannelPerson } from '../src/lib/types';
import { useSession } from '../src/state/session';
import { colors, radius } from '../src/theme';

/**
 * Workers near you (reference screen 2: tabbed list with actions) and My workers (reference screen 3: tabbed grid).
 * Spec: .kiro/specs/ui-dashboard UI-18..UI-20.
 */
type View_ = 'near' | 'mine';
type Sort = 'nearest' | 'trusted' | 'rated';
type Trade = 'all' | 'plumber' | 'electrician' | 'carpenter';
type Mine = 'worked' | 'saved' | 'now';
interface BookingRow { id: string; state: string; trade: string; workerHandle: string; acceptedAt: string | null }

function ago(iso: string | null): string {
  if (!iso) return '';
  const d = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  return d <= 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`;
}

export default function Workers() {
  const { session, channel, role, ready } = useSession();
  const router = useRouter();
  const wide = useWide();
  const { saved, toggle, isSaved } = useSaved(session?.user.id);
  const [view, setView] = useState<View_>('near');
  const [sort, setSort] = useState<Sort>('nearest');
  const [trade, setTrade] = useState<Trade>('all');
  const [mine, setMine] = useState<Mine>('worked');
  const [bookings, setBookings] = useState<BookingRow[]>([]);

  useEffect(() => {
    if (!session) router.replace('/onboarding' as never);
    else if (role === 'worker') router.replace('/offers' as never);
  }, [session, role, router]);
  useEffect(() => {
    if (!session || !ready) return;
    api<BookingRow[]>('/v1/bookings', { token: session.token }).then(setBookings).catch(() => {});
  }, [session, ready]);

  const lbl = channel ? channelLabel(channel.geohash7) : { ch: 'CH --', sector: 'your sector' };
  const workers = (channel?.people ?? []).filter((p) => p.role === 'worker' || p.role === 'both');
  const inRange = workers.filter((p) => isInRange(p.distanceBand)).length;
  const byHandle = new Map(workers.map((p) => [p.handle, p]));

  const list = workers
    .filter((p) => trade === 'all' || p.trade === trade)
    .sort((a, b) => sort === 'nearest' ? etaMinutes(a.distanceBand) - etaMinutes(b.distanceBand)
      : sort === 'trusted' ? b.verifiedJobs - a.verifiedJobs : (b.rating ?? 0) - (a.rating ?? 0));

  // My workers: people who did a job for you, people you saved, and everyone on the channel now
  const worked = new Map<string, { n: number; trade: string; last: string | null }>();
  for (const b of bookings) {
    if (!['done', 'rated'].includes(b.state)) continue;
    const w = worked.get(b.workerHandle);
    worked.set(b.workerHandle, { n: (w?.n ?? 0) + 1, trade: b.trade, last: w?.last ?? b.acceptedAt });
  }
  const asPerson = (handle: string, t: string | null): ChannelPerson => byHandle.get(handle)
    ?? { handle, role: 'worker', trade: (t as ChannelPerson['trade']) ?? null, distanceBand: '~150 m', jobs: 0, verifiedJobs: 0, trustLevel: 'new' };
  const tiles: { p: ChannelPerson; sub: string }[] = mine === 'worked'
    ? [...worked.entries()].map(([h, w]) => ({ p: asPerson(h, w.trade), sub: `${w.n} job${w.n === 1 ? '' : 's'} for you · ${ago(w.last)}` }))
    : mine === 'saved'
      ? saved.map((h) => ({ p: asPerson(h, null), sub: byHandle.has(h) ? `${bandTile(byHandle.get(h)!.distanceBand)} away now` : 'Not on the channel now' }))
      : workers.map((p) => ({ p, sub: `${p.trade ?? 'worker'} · ${bandTile(p.distanceBand)} away` }));
  const tileCols = wide ? 4 : 2;

  return (
    <Page title="Workers" context="Plumbers, electricians and carpenters around you, and the ones who already worked for you"
      actions={<Segmented label="View" value={view} onChange={setView} options={[{ value: 'near', label: 'Near you', icon: 'pin' }, { value: 'mine', label: 'My workers', icon: 'heart' }]} />}>
      {/* Channel strip (the reference's "complete your profile" bar): how much of the channel can come now */}
      <View accessible accessibilityLabel={`${inRange} of ${workers.length} workers on ${lbl.ch} are within 50 metres`}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.card, borderRadius: radius.card, borderWidth: 1, borderColor: colors.hairline, padding: 12 }}>
        <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: colors.accentTint, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="radio" size={18} color={colors.accent} />
        </View>
        <View style={{ flex: 1, gap: 6 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
            <T size={13} weight={500}>{lbl.ch} · {inRange} of {workers.length} workers can be at your door in minutes</T>
            <SignalMeter level={channel?.signalLevel ?? 'none'} size="sm" />
          </View>
          <View style={{ height: 6, borderRadius: 3, backgroundColor: colors.raised, overflow: 'hidden' }}>
            <View style={{ width: `${workers.length ? (inRange / workers.length) * 100 : 0}%`, height: 6, borderRadius: 3, backgroundColor: colors.accent }} />
          </View>
        </View>
      </View>

      {view === 'near' ? (
        <View style={{ gap: 16 }}>
          <UnderlineTabs label="Sort workers" value={sort} onChange={setSort}
            tabs={[{ value: 'nearest', label: 'Nearest' }, { value: 'trusted', label: 'Most trusted' }, { value: 'rated', label: 'Top rated' }]} />
          <Segmented label="Trade" value={trade} onChange={setTrade}
            options={[{ value: 'all', label: 'All' }, { value: 'plumber', label: 'Plumber', icon: 'plumber' }, { value: 'electrician', label: 'Electrician', icon: 'electrician' }, { value: 'carpenter', label: 'Carpenter', icon: 'carpenter' }]} />
          {list.length === 0 ? <Empty icon="users" title="No workers on your channel right now">Call the channel anyway, or see who did this job nearby</Empty> : (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
              {list.map((p) => (
                <View key={p.handle} style={{ width: wide ? '49.4%' : '100%' } as never}>
                  <WorkerListCard p={p} sector={lbl.sector} saved={isSaved(p.handle)}
                    onCall={() => router.push({ pathname: '/call', params: { trade: p.trade ?? 'plumber' } } as never)}
                    onChat={() => router.push('/chat' as never)}
                    onSave={() => toggle(p.handle)} />
                </View>
              ))}
            </View>
          )}
          <T size={12} tone="muted">Call sends your job to every {trade === 'all' ? 'worker of that trade' : trade} within 50 m, nearest first. Nobody sees your number or address</T>
        </View>
      ) : (
        <View style={{ gap: 16 }}>
          <UnderlineTabs label="My workers" value={mine} onChange={setMine}
            tabs={[{ value: 'worked', label: 'Worked for you', count: worked.size }, { value: 'saved', label: 'Saved', count: saved.length }, { value: 'now', label: 'On the channel now', count: workers.length }]} />
          {tiles.length === 0 ? (
            <Empty icon={mine === 'saved' ? 'heart' : 'users'} title={mine === 'saved' ? 'Nobody saved yet' : mine === 'worked' ? 'No finished jobs yet' : 'Nobody on the channel'}>
              {mine === 'saved' ? 'Tap the heart on a worker in Near you to keep them here' : 'Workers who finish a job for you show up here'}
            </Empty>
          ) : (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
              {tiles.map(({ p, sub }) => (
                <View key={p.handle} style={{ width: `${100 / tileCols - (tileCols === 4 ? 1 : 2)}%` } as never}>
                  <WorkerTile p={p} sub={sub} online={byHandle.has(p.handle)}
                    onPress={() => router.push({ pathname: '/call', params: { trade: p.trade ?? 'plumber' } } as never)} />
                </View>
              ))}
            </View>
          )}
        </View>
      )}
    </Page>
  );
}
