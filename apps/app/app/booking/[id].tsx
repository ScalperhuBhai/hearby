import React, { useCallback, useEffect, useState } from 'react';
import { Linking, Pressable, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Avatar, Badge, Button, ErrorNote, Field, Grid, Note, Page, Panel, PrimaryButton, T, useWide } from '../../src/components/ui';
import { Icon, type IconName } from '../../src/components/Icon';
import { ChatView } from '../../src/components/Chat';
import { api } from '../../src/lib/api';
import { API_URL, HELPLINE } from '../../src/lib/config';
import { rupees, trustLabel } from '../../src/lib/format';
import { hearSupported, listenForChirp, playChirp } from '../../src/lib/hear/webAudio';
import { publishPrint, radioConsent, radioPrintSupported } from '../../src/lib/radioprint';
import { sharedRadio } from '../../src/lib/radioprint/shared';
import type { BookingDetail } from '../../src/lib/types';
import { useSession } from '../../src/state/session';
import { colors, font, radius } from '../../src/theme';

const ORDER = ['accepted', 'on_the_way', 'arrived', 'done', 'rated'] as const;
const STEP: Record<string, { name: string; icon: IconName }> = {
  accepted: { name: 'Accepted', icon: 'check' }, on_the_way: { name: 'On the way', icon: 'route' }, arrived: { name: 'Arrived', icon: 'door' },
  done: { name: 'Done', icon: 'shield' }, rated: { name: 'Rated', icon: 'star' },
};
const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1);

export default function BookingScreen() {
  const { id, eta } = useLocalSearchParams<{ id: string; eta?: string }>();
  const { session, rt, role } = useSession();
  const router = useRouter();
  const wide = useWide();
  const [b, setB] = useState<BookingDetail | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState('');
  const [askCode, setAskCode] = useState(false);
  const [stars, setStars] = useState(5);
  const [now, setNow] = useState(Date.now());
  const [info, setInfo] = useState<string | null>(null);
  const [sos, setSos] = useState(false);
  const [sosAlert, setSosAlert] = useState<string | null>(null);
  const [reporting, setReporting] = useState(false);
  const [reason, setReason] = useState('');
  const [secret, setSecret] = useState<string | null>(null);
  const [hearing, setHearing] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!session || !id) return;
    try { setB(await api<BookingDetail>(`/v1/bookings/${id}`, { token: session.token })); } catch (e) { setErr((e as Error).message); }
  }, [session, id]);

  useEffect(() => { if (!session) router.replace('/' as never); }, [session, router]);
  useEffect(() => {
    void load();
    const t = setInterval(() => { void load(); setNow(Date.now()); }, 3000);
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => { clearInterval(t); clearInterval(tick); };
  }, [load]);
  useEffect(() => rt?.on((m) => {
    if (m.type === 'BOOKING_UPDATED') {
      void load();
      if (m['sos']) setSosAlert(`SOS from @${String(m['sosBy'])}. If someone is in danger call ${HELPLINE}.`);
    }
  }), [rt, load]);

  useEffect(() => {
    if (!session || !b || role === 'worker' || !['accepted', 'on_the_way'].includes(b.state)) return;
    api<{ code: string }>(`/v1/bookings/${b.id}/presence-code`, { token: session.token }).then((d) => setSecret(d.code)).catch(() => {});
  }, [session, b?.id, b?.state, role]);

  if (!b) return <Page title="Booking" context={err ?? 'Loading…'}><ErrorNote message={err} /></Page>;

  const isWorker = role === 'worker';
  const other = isWorker ? b.residentHandle : b.workerHandle;
  const reached = ORDER.indexOf(b.state as typeof ORDER[number]);
  const cancelled = b.state === 'cancelled';
  const etaMin = Number(eta ?? 2);
  const acceptedMs = b.acceptedAt ? new Date(b.acceptedAt).getTime() : now;
  const remaining = Math.max(0, etaMin * 60 - Math.floor((now - acceptedMs) / 1000));
  const etaText = `${String(Math.floor(remaining / 60)).padStart(2, '0')}:${String(remaining % 60).padStart(2, '0')}`;

  const act = async (fn: () => Promise<unknown>) => {
    setBusy(true); setErr(null);
    try { await fn(); await load(); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  const event = (action: string) => api(`/v1/bookings/${b.id}/events`, { method: 'POST', token: session!.token, body: { action } });

  const confirmArrival = () => act(async () => {
    await api(`/v1/bookings/${b.id}/arrive-proof`, { method: 'POST', token: session!.token, body: { method: 'code', code } });
    await event('arrived');
    setAskCode(false); setCode('');
  });

  /** RadioPrint first where it exists (Android build only). Resolves true when the server accepted a radio match. */
  const tryRadio = async (): Promise<boolean> => {
    if (!radioPrintSupported() || !radioConsent()) return false;
    const pub = await publishPrint(session!.token, { radio: sharedRadio(), call: api }, session!.user.id);
    if (!pub.ok) return false;
    try { await api(`/v1/bookings/${b.id}/arrive-proof`, { method: 'POST', token: session!.token, body: { method: 'radio' } }); return true; } catch { return false; }
  };
  const arrivedTap = () => act(async () => {
    if (await tryRadio()) { await event('arrived'); setInfo('Present-verified by RadioPrint.'); return; }
    setAskCode(true);
  });
  const playHandshake = () => act(async () => {
    const hc = await api<{ code: string }>(`/v1/bookings/${b.id}/hear-code`, { token: session!.token });
    setInfo('Playing the sound handshake. Hold your phone near the resident.');
    await playChirp(hc.code);
    setInfo('Sound sent. Waiting for the resident to confirm.');
  });
  const listen = () => {
    setErr(null); setHearing('Listening for your worker…');
    void listenForChirp(
      (heard) => {
        api(`/v1/bookings/${b.id}/arrive-proof`, { method: 'POST', token: session!.token, body: { method: 'sound', code: heard } })
          .then(() => { setHearing('Heard your worker. Presence confirmed by the sound handshake.'); return load(); })
          .catch((e: Error) => { setHearing(null); setErr(e.message); });
      },
      (m) => { setHearing(null); setErr(m); },
    );
  };
  const share = () => act(async () => {
    const d = await api<{ shareUrl: string }>(`/v1/bookings/${b.id}/share`, { method: 'POST', token: session!.token });
    const url = `${API_URL}${d.shareUrl}`;
    const nav = (globalThis as unknown as { navigator?: { share?: (d: { url: string; title: string }) => Promise<void>; clipboard?: { writeText: (s: string) => Promise<void> } } }).navigator;
    try { if (nav?.share) await nav.share({ url, title: 'My Hearby booking' }); else if (nav?.clipboard) await nav.clipboard.writeText(url); } catch { /* dismissed */ }
    setInfo(`Live booking link copied: ${url}`);
  });
  const triggerSos = () => act(async () => { await api(`/v1/bookings/${b.id}/sos`, { method: 'POST', token: session!.token }); setSos(true); });
  const report = () => act(async () => {
    await api('/v1/reports', { method: 'POST', token: session!.token, body: { reportedHandle: other, bookingId: b.id, reason: reason.trim() } });
    setReporting(false); setReason(''); setInfo(`Report sent about @${other}. Their trusted badge is on hold while it is reviewed.`);
  });
  const rate = () => act(async () => { await api(`/v1/bookings/${b.id}/rate`, { method: 'POST', token: session!.token, body: { rating: stars } }); });

  // ---- the current step: one figure, one line, one primary action ----
  let current: React.ReactNode = null;
  if (cancelled) current = <Big label="Cancelled" value="—" sub="This booking was cancelled" />;
  else if (b.state === 'accepted') current = isWorker
    ? <><Big label="Head over" value={`~${etaMin} min`} sub={`@${b.residentHandle} is expecting you. Tap when you set off`} />
        <PrimaryButton title="On my way" icon="route" size="lg" busy={busy} onPress={() => act(() => event('on_the_way'))} /></>
    : <><Big label="Your arrival code" value={secret ?? '····'} sub={`@${b.workerHandle} accepted. Read this code to them at your door; it proves they really came`} code />
        <T size={13} tone="muted">They will tap “On my way” when they set off</T></>;
  else if (b.state === 'on_the_way') current = isWorker ? (
    b.proofMethod ? (
      <><Big label="Presence proven" value="✓" sub={`By ${b.proofMethod === 'radio' ? 'RadioPrint' : b.proofMethod === 'sound' ? 'the sound handshake' : 'the code'}`} />
        <PrimaryButton title="Confirm arrival" size="lg" busy={busy} label={`Confirm arrival. Presence proven by ${b.proofMethod === 'radio' ? 'RadioPrint' : b.proofMethod === 'sound' ? 'the sound handshake' : 'the code'}`} onPress={() => act(() => event('arrived'))} /></>
    ) : !askCode ? (
      <><Big label="Time to the door" value={etaText} sub="Tap when you are at the door" />
        <PrimaryButton title="I've arrived" icon="door" size="lg" busy={busy} onPress={arrivedTap} /></>
    ) : (
      <View style={{ gap: 16 }}>
        <T weight={500}>Prove you are at the door</T>
        {hearSupported().play && (
          <View style={{ gap: 6 }}>
            <Button title="Play sound handshake" icon="sound" onPress={playHandshake} disabled={busy} label="Play the sound handshake so the resident's phone can hear you" />
            <T size={12} tone="muted">A short high chirp the resident's phone listens for. Works in the same room</T>
          </View>
        )}
        <View style={{ gap: 6 }}>
          <T size={13} weight={500} tone="secondary">Or type the 4-digit code the resident reads to you</T>
          <TextInput value={code} onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 4))} keyboardType="number-pad" maxLength={4} placeholder="0000"
            placeholderTextColor={colors.hairlineStrong} accessibilityLabel="4-digit presence code"
            style={{ fontFamily: font.mono, fontSize: 32, letterSpacing: 8, color: colors.text, height: 56, width: 180, paddingHorizontal: 12, borderRadius: radius.control, borderWidth: 1, borderColor: colors.hairlineStrong }} />
        </View>
        <PrimaryButton title="Confirm arrival" size="lg" busy={busy} disabled={code.length !== 4} onPress={confirmArrival} />
      </View>
    )
  ) : (
    <><Big label="Your arrival code" value={secret ?? '····'} sub={`@${b.workerHandle} is on the way, about ${etaText} left. Read this code to them at your door`} code />
      {!b.proofMethod && hearSupported().listen && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <Button title={hearing ? 'Listening…' : 'Listen for my worker'} icon="mic" onPress={listen} disabled={!!hearing} />
          <T size={12} tone="muted">Or let your phone hear their chirp at the door</T>
        </View>
      )}
      {hearing && <Note>{hearing}</Note>}</>
  );
  else if (b.state === 'arrived') current = isWorker
    ? <><Big label="At the door" value="✓" sub="Presence verified. Do the job, then mark it done" />
        <PrimaryButton title="Mark done" icon="check" size="lg" busy={busy} onPress={() => act(() => event('done'))} /></>
    : <Big label="At your door" value="✓" sub={`@${b.workerHandle} is there and present-verified`} />;
  else if (b.state === 'done') current = isWorker
    ? <Big label="Done" value={b.workerPayoutPaise != null ? rupees(b.workerPayoutPaise) : '—'} sub={`Your payout. Waiting for @${b.residentHandle} to confirm and rate`} />
    : (
      <View style={{ gap: 12 }}>
        <T weight={500}>How did @{b.workerHandle} do?</T>
        <View style={{ flexDirection: 'row', gap: 8 }} accessibilityRole="radiogroup" accessibilityLabel="Rating">
          {[1, 2, 3, 4, 5].map((n) => (
            <Pressable key={n} accessibilityRole="radio" accessibilityLabel={`${n} star${n > 1 ? 's' : ''}`} accessibilityState={{ selected: stars === n, checked: stars === n }} onPress={() => setStars(n)}
              style={{ width: 44, height: 44, borderRadius: radius.control, alignItems: 'center', justifyContent: 'center', borderWidth: 1,
                borderColor: stars >= n ? colors.ink : colors.hairlineStrong, backgroundColor: stars >= n ? colors.accent : colors.card }}>
              <Icon name="star" size={18} color={stars >= n ? colors.onAccent : colors.muted} />
            </Pressable>
          ))}
        </View>
        <T size={12} tone="muted">Your rating is marked present-verified because the arrival was proven</T>
        <PrimaryButton title="Confirm done and rate" size="lg" busy={busy} onPress={rate} />
      </View>
    );
  else if (b.state === 'rated') current = (
    <><Big label="All done" value={b.rating ? `${b.rating}/5` : '✓'} sub="Thanks for keeping the channel honest" />
      <Button title={isWorker ? 'Back to offers' : 'Back to the channel'} icon="back" onPress={() => router.replace((isWorker ? '/offers' : '/tune') as never)} /></>
  );

  const stateBadge = cancelled ? <Badge tone="negative">Cancelled</Badge> : b.state === 'rated' ? <Badge tone="positive">Complete</Badge> : <Badge tone="accent">{STEP[b.state]?.name ?? b.state}</Badge>;

  return (
    <Page eyebrow={<View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>{stateBadge}{b.isOutOfRange && <Badge>Out of range</Badge>}{b.autopilot && !isWorker && <Badge tone="accent">Demo worker · answers by itself</Badge>}</View>}
      title={`${cap(b.trade)} · ${b.description}`}
      context={`${isWorker ? 'Your job for' : 'Your booking with'} @${other} · ${rupees(b.pricePaise)} upfront`}>
      {sosAlert && <ErrorNote message={sosAlert} />}
      <Grid cols={[3, 2]}>
        <View style={{ gap: 16 }}>
          <Panel label="Booking progress">
            {!cancelled && <Stepper reached={reached} wide={wide} />}
            <View style={{ gap: 16, paddingTop: cancelled ? 0 : 8 }}>{current}</View>
            <ErrorNote message={err} />
            {info && <Note>{info}</Note>}
            {b.autopilot && !isWorker && !['done', 'rated', 'cancelled'].includes(b.state) && <Note icon="radio" tone="neutral">{`@${b.workerHandle} is a demo worker: in this demo street it answers by itself so you can see the whole booking alone. Steps update live; on a real street a real worker does this.`}</Note>}
          </Panel>
          <Panel title="Money" meta={b.isOutOfRange ? 'out of range · 15 %' : 'in range · 10 %'}>
            <Line k="Upfront price" v={rupees(b.pricePaise)} />
            <Line k="Hearby commission" v={b.commissionPaise != null ? rupees(b.commissionPaise) : `${b.isOutOfRange ? 15 : 10} % when done`} />
            <Line k={isWorker ? 'You get' : 'Worker gets'} v={b.workerPayoutPaise != null ? rupees(b.workerPayoutPaise) : 'when done'} last />
            <T size={12} tone="muted">Paid to the worker in cash or UPI. In-app payments are planned, not built</T>
          </Panel>
          {!cancelled && <Panel title="Booking chat" meta="just you two"><ChatView bookingId={b.id} /></Panel>}
        </View>
        <View style={{ gap: 16 }}>
          <Panel title={isWorker ? 'Resident' : `Your ${b.workerTrade}`} label={`Trust card for ${other}`}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Avatar handle={other} size={40} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <T size={16} weight={500}>@{other}</T>
                {!isWorker && <T size={13} tone="secondary">{trustLabel(b.workerJobs, b.workerVerifiedJobs, b.workerTrustLevel)}</T>}
                {isWorker && <T size={13} tone="secondary">Neighbour on your channel</T>}
              </View>
            </View>
            {!isWorker && b.workerRating != null && (
              <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }} accessible accessibilityLabel={`Average rating ${b.workerRating.toFixed(1)}, present-verified reviews`}>
                <Icon name="star" color={colors.accentInk} />
                <T mono weight={500}>{b.workerRating.toFixed(1)}</T>
                <Badge tone="positive">Present-verified</Badge>
              </View>
            )}
          </Panel>
          {!cancelled && b.state !== 'rated' && (
            <Panel title="Stay safe" label="Safety tools">
              <View style={{ gap: 8 }}>
                <Button title="Share live booking" icon="share" full onPress={share} disabled={busy} />
                <Button title={`SOS · ${HELPLINE}`} icon="alert" variant="danger" full label={`SOS. Alerts the other party and shows the ${HELPLINE} helpline`} onPress={triggerSos} disabled={busy} />
                <Button title="Report" icon="flag" variant="ghost" full onPress={() => setReporting((v) => !v)} label={`Report ${other}`} />
                {!isWorker && b.state === 'accepted' && <Button title="Cancel booking" icon="x" variant="ghost" full disabled={busy} onPress={() => act(() => event('cancel'))} />}
              </View>
              {sos && (
                <View style={{ gap: 8 }} accessibilityRole="alert">
                  <T weight={500} tone="negative">SOS recorded. The other party has been alerted</T>
                  <Button title={`Call ${HELPLINE} now`} icon="phone" variant="danger" onPress={() => { void Linking.openURL(`tel:${HELPLINE}`); }} label={`Call emergency helpline ${HELPLINE}`} />
                </View>
              )}
              {reporting && (
                <View style={{ gap: 8 }}>
                  <Field label="What happened?" value={reason} onChangeText={setReason} maxLength={500} multiline accessibilityLabel="Report reason" style={{ minHeight: 80 }} />
                  <Button title="Send report" variant="danger" disabled={busy || reason.trim().length === 0} onPress={report} />
                </View>
              )}
            </Panel>
          )}
        </View>
      </Grid>
    </Page>
  );
}

function Big({ label, value, sub, code }: { label: string; value: string; sub: string; code?: boolean }) {
  return (
    <View style={{ gap: 4 }}>
      <T size={13} tone="secondary">{label}</T>
      <T mono size={code ? 48 : 40} weight={500} style={code ? { letterSpacing: 6 } : undefined}>{value}</T>
      <T size={14} tone="secondary">{sub}</T>
    </View>
  );
}

function Stepper({ reached, wide }: { reached: number; wide: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start' }} accessibilityLabel="Booking steps">
      {ORDER.map((st, i) => {
        const done = reached > i || (reached === i && st === 'rated');
        const cur = reached === i && st !== 'rated';
        const c = done ? colors.onAccent : cur ? colors.accent : colors.muted;
        return (
          <View key={st} style={{ flex: 1, alignItems: 'center', gap: 6 }} accessible accessibilityLabel={`${STEP[st]!.name}: ${done ? 'done' : cur ? 'now' : 'not yet'}`}>
            <View style={{ flexDirection: 'row', alignItems: 'center', width: '100%' }}>
              <View style={{ flex: 1, height: 2, backgroundColor: i === 0 ? 'transparent' : reached >= i ? colors.ink : colors.hairline }} />
              <View style={{ width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5,
                backgroundColor: done ? colors.accent : cur ? colors.ink : colors.card, borderColor: done || cur ? colors.ink : colors.hairlineStrong }}>
                <Icon name={done ? 'check' : STEP[st]!.icon} size={14} color={c} />
              </View>
              <View style={{ flex: 1, height: 2, backgroundColor: i === ORDER.length - 1 ? 'transparent' : reached > i ? colors.ink : colors.hairline }} />
            </View>
            {wide || cur ? <T size={12} weight={cur ? 500 : 400} tone={cur ? 'primary' : 'muted'} style={{ textAlign: 'center' }}>{STEP[st]!.name}</T> : null}
          </View>
        );
      })}
    </View>
  );
}

function Line({ k, v, last }: { k: string; v: string; last?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', minHeight: 32, alignItems: 'center', borderBottomWidth: last ? 0 : 1, borderBottomColor: colors.hairline }}>
      <T size={13} tone="secondary">{k}</T>
      <T mono size={13} weight={500}>{v}</T>
    </View>
  );
}
