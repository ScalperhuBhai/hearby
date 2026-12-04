import React, { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { Badge, Button, Empty, ErrorNote, Grid, ListRow, Page, Panel, PrimaryButton, StatCard, StatRow, T, TradeTile, useWide } from '../src/components/ui';
import { api } from '../src/lib/api';
import { bandTile, channelLabel, etaMinutes, rupees } from '../src/lib/format';
import type { Earnings, Offer } from '../src/lib/types';
import { useSession } from '../src/state/session';
import { colors } from '../src/theme';

interface BookingRow { id: string; state: string; trade: string; description: string; pricePaise: number; acceptedAt: string | null }
const LIVE = ['accepted', 'on_the_way', 'arrived', 'done'];
const STATE: Record<string, string> = { accepted: 'Accepted', on_the_way: 'On the way', arrived: 'Arrived', done: 'Waiting for rating', rated: 'Paid', cancelled: 'Cancelled', expired: 'Expired' };

function left(iso: string, now: number): string {
  const s = Math.max(0, Math.floor((new Date(iso).getTime() - now) / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export default function Offers() {
  const { session, rt, ready, channel, role } = useSession();
  const router = useRouter();
  const wide = useWide();
  const [offers, setOffers] = useState<Offer[] | null>(null);
  const [bookings, setBookings] = useState<BookingRow[]>([]);
  const [earn, setEarn] = useState<Earnings | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());

  const load = useCallback(async () => {
    if (!session) return;
    try { setOffers(await api<Offer[]>('/v1/offers', { token: session.token })); } catch (e) { setErr((e as Error).message); }
  }, [session]);

  useEffect(() => { if (!session) router.replace('/onboarding' as never); else if (role === 'resident') router.replace('/tune' as never); }, [session, role, router]);
  useEffect(() => {
    if (!ready || !session) return;
    const side = () => {
      api<BookingRow[]>('/v1/bookings', { token: session.token }).then(setBookings).catch(() => {});
      api<Earnings>('/v1/earnings', { token: session.token }).then(setEarn).catch(() => {});
    };
    void load(); side();
    const t = setInterval(() => { void load(); }, 4000);
    const s = setInterval(side, 15000);
    const c = setInterval(() => setNow(Date.now()), 1000);
    return () => { clearInterval(t); clearInterval(s); clearInterval(c); };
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
  const list = [...(offers ?? [])].sort((a, b) => etaMinutes(a.distanceBand) - etaMinutes(b.distanceBand));
  const active = bookings.find((b) => LIVE.includes(b.state));
  const verified = earn?.verifiedJobs ?? 0;

  return (
    <Page title="Offers" context={`On air on ${lbl.ch}${lbl.sector ? ` · ${lbl.sector}` : ''}. Calls from neighbours appear here, nearest first`}>
      <StatRow>
        <StatCard icon="inbox" label="Offers waiting" value={offers ? String(list.length) : '…'} context={list[0] ? `Nearest ${bandTile(list[0].distanceBand)}` : 'Quiet right now'} tone={list.length ? 'accent' : 'primary'} />
        <StatCard icon="wallet" label="Paid today" value={earn ? rupees(earn.today.payoutPaise) : '…'} context={earn ? `${earn.today.jobCount} job${earn.today.jobCount === 1 ? '' : 's'} · after commission` : ''} />
        <StatCard icon="shield" label="Present-verified jobs" value={String(verified)} context={verified >= 10 ? 'Trusted' : `${10 - verified} more to reach trusted`} />
        <StatCard icon="star" label="Rating" value={earn?.averageRating ?? '—'} context={earn ? `${earn.allTime.jobCount} jobs all time` : ''} />
      </StatRow>
      <ErrorNote message={err} />
      <Grid cols={[3, 2]}>
        <Panel title="Incoming calls" meta={offers ? `${list.length}` : undefined} action={list.length ? <Badge tone="accent" dot={colors.orange}>Live</Badge> : undefined}>
          {offers === null ? <T size={13} tone="muted">Listening…</T> : list.length === 0 ? (
            <Empty icon="radio" title="Quiet on the channel">Offers appear here the moment a neighbour calls. The nearest worker hears it first</Empty>
          ) : (
            <View accessibilityLabel={`${list.length} incoming job offers`}>
              {list.map((o, i) => (
                <ListRow key={o.id} last={i === list.length - 1}>
                  <TradeTile trade={o.trade} />
                  <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                    <T weight={500} numberOfLines={2}>{o.description}</T>
                    <T size={12} tone="muted">{o.trade} · <T mono size={12} tone="muted">{bandTile(o.distanceBand)}</T> away · ~{etaMinutes(o.distanceBand)} min walk</T>
                  </View>
                  {wide && (
                    <View style={{ alignItems: 'flex-end', minWidth: 120 }}>
                      <T mono size={13} weight={500}>{rupees(o.priceMinPaise)}–{rupees(o.priceMaxPaise)}</T>
                      <T mono size={12} tone="muted">expires {left(o.expiresAt, now)}</T>
                    </View>
                  )}
                  {i === 0
                    ? <PrimaryButton title="Accept" label={`Accept ${o.trade} job: ${o.description}`} busy={busy === o.id} onPress={() => accept(o)} />
                    : <Button title="Accept" label={`Accept ${o.trade} job: ${o.description}`} disabled={busy !== null} onPress={() => accept(o)} />}
                </ListRow>
              ))}
            </View>
          )}
        </Panel>
        <View style={{ gap: 16 }}>
          {active && (
            <Panel title="Current job" label="Resume your booking" action={<Badge tone="accent">{STATE[active.state] ?? active.state}</Badge>}>
              <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
                <TradeTile trade={active.trade} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <T weight={500} numberOfLines={1}>{active.description}</T>
                  <T mono size={13} tone="muted">{rupees(active.pricePaise)}</T>
                </View>
              </View>
              <Button title="Open booking" icon="chevron" full onPress={() => router.push(`/booking/${active.id}` as never)} />
            </Panel>
          )}
          <Panel title="Recent jobs" meta={`${bookings.length}`}>
            {bookings.length === 0 ? <T size={13} tone="muted">Your finished jobs show here</T> : bookings.slice(0, 5).map((b, i, arr) => (
              <ListRow key={b.id} last={i === arr.length - 1} label={`${b.description}, ${STATE[b.state] ?? b.state}`} onPress={() => router.push(`/booking/${b.id}` as never)}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <T size={13} weight={500} numberOfLines={1}>{b.description}</T>
                  <T size={12} tone="muted">{b.trade}</T>
                </View>
                <T mono size={13}>{rupees(b.pricePaise)}</T>
                <Badge tone={b.state === 'rated' ? 'positive' : LIVE.includes(b.state) ? 'accent' : 'neutral'}>{STATE[b.state] ?? b.state}</Badge>
              </ListRow>
            ))}
          </Panel>
        </View>
      </Grid>
    </Page>
  );
}
