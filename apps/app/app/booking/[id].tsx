import React, { useCallback, useEffect, useState } from 'react';
import { Linking, Pressable, Text, TextInput, View, type ViewStyle } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Big, Body, Card, ErrorNote, GhostButton, Label, PrimaryButton, Screen } from '../../src/components/ui';
import { ChatView } from '../../src/components/Chat';
import { tilt, useReducedMotion } from '../../src/components/motion';
import { api } from '../../src/lib/api';
import { API_URL, HELPLINE } from '../../src/lib/config';
import { rupees, trustLabel } from '../../src/lib/format';
import { hearSupported, listenForChirp, playChirp } from '../../src/lib/hear/webAudio';
import { publishPrint, radioConsent, radioPrintSupported } from '../../src/lib/radioprint';
import { sharedRadio } from '../../src/lib/radioprint/shared';
import type { BookingDetail } from '../../src/lib/types';
import { useSession } from '../../src/state/session';
import { colors, radius } from '../../src/theme';

const ORDER = ['accepted', 'on_the_way', 'arrived', 'done', 'rated'] as const;
const NAMES: Record<string, string> = { accepted: 'Accepted', on_the_way: 'On the way', arrived: 'Arrived', done: 'Done', rated: 'Rate' };

export default function BookingScreen() {
  const { id, eta } = useLocalSearchParams<{ id: string; eta?: string }>();
  const { session, rt, role } = useSession();
  const router = useRouter();
  const reduced = useReducedMotion();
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

  useEffect(() => { if (!session) router.replace('/onboarding' as never); }, [session, router]);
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

  if (!b) return <Screen><Label>Booking</Label><Body>{err ?? 'Loading…'}</Body></Screen>;

  const isWorker = role === 'worker';
  const other = isWorker ? b.residentHandle : b.workerHandle;
  const reached = ORDER.indexOf(b.state as typeof ORDER[number]);
  const cancelled = b.state === 'cancelled';
  const etaMin = Number(eta ?? 2);
  const acceptedMs = b.acceptedAt ? new Date(b.acceptedAt).getTime() : now;
  const remaining = Math.max(0, etaMin * 60 - Math.floor((now - acceptedMs) / 1000));
  const etaBig = reached >= 2 ? '00' : String(Math.ceil(remaining / 60)).padStart(2, '0');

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

  /** Android: try RadioPrint first. Resolves true when the server accepted a radio match. */
  const tryRadio = async (): Promise<boolean> => {
    if (!radioPrintSupported() || !radioConsent()) return false;
    const radio = sharedRadio();
    const pub = await publishPrint(session!.token, { radio, call: api }, session!.user.id);
    if (!pub.ok) return false;
    try {
      await api(`/v1/bookings/${b.id}/arrive-proof`, { method: 'POST', token: session!.token, body: { method: 'radio' } });
      return true;
    } catch { return false; }
  };

  const arrivedTap = () => act(async () => {
    if (await tryRadio()) { await event('arrived'); setInfo('Present-verified by RadioPrint.'); return; }
    setAskCode(true);
  });

  // Worker: play the sound handshake (browser only).
  const playHandshake = () => act(async () => {
    const hc = await api<{ code: string }>(`/v1/bookings/${b.id}/hear-code`, { token: session!.token });
    setInfo('Playing the sound handshake. Hold your phone near the resident.');
    await playChirp(hc.code);
    setInfo('Sound sent. Waiting for the resident to confirm.');
  });

  // Resident: listen for it.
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
    try {
      if (nav?.share) await nav.share({ url, title: 'My Hearby booking' });
      else if (nav?.clipboard) { await nav.clipboard.writeText(url); }
    } catch { /* user dismissed */ }
    setInfo(`Live booking link: ${url}`);
  });

  const triggerSos = () => act(async () => {
    await api(`/v1/bookings/${b.id}/sos`, { method: 'POST', token: session!.token });
    setSos(true);
  });

  const report = () => act(async () => {
    await api('/v1/reports', { method: 'POST', token: session!.token, body: { reportedHandle: other, bookingId: b.id, reason: reason.trim() } });
    setReporting(false); setReason(''); setInfo(`Report sent about @${other}. Their trusted badge is on hold while it is reviewed.`);
  });

  const rate = () => act(async () => {
    await api(`/v1/bookings/${b.id}/rate`, { method: 'POST', token: session!.token, body: { rating: stars } });
  });

  const cardStyle = (i: number): ViewStyle => ({
    opacity: reached >= i ? 1 : 0.35,
    ...tilt(i % 2 ? 5 : -5, i % 2 ? -7 : 7, reduced, i % 2 ? 1.2 : -1.2),
    marginLeft: reduced ? 0 : (i % 2) * 24,
    marginRight: reduced ? 0 : ((i + 1) % 2) * 24,
    boxShadow: '0 30px 60px -20px rgba(0,0,0,0.25)',
    transitionProperty: 'transform, opacity', transitionDuration: '700ms',
  } as unknown as ViewStyle);

  return (
    <Screen>
      <Label>{isWorker ? 'Your job' : 'Your booking'}{b.isOutOfRange ? ' · out of range' : ''}</Label>
      <Text style={{ fontSize: 26, fontWeight: '900', letterSpacing: -1 }}>{b.trade} · {b.description}</Text>
      {sosAlert && <Card tint="#ffd1cc" label="SOS alert"><Text style={{ fontWeight: '800', fontSize: 16 }}>{sosAlert}</Text></Card>}

      {/* Trust: the other party */}
      <Card label={`Trust card for ${other}`}>
        <Label>{isWorker ? 'Resident' : `Your ${b.workerTrade}`}</Label>
        <Text style={{ fontSize: 22, fontWeight: '800' }}>@{other}</Text>
        {!isWorker && <Body color={colors.muted}>{trustLabel(b.workerJobs, b.workerVerifiedJobs, b.workerTrustLevel)}</Body>}
        {!isWorker && b.workerRating != null && (
          <Text accessibilityLabel={`Average rating ${b.workerRating.toFixed(1)}, present-verified reviews`} style={{ marginTop: 6, fontSize: 14 }}>
            ★ {b.workerRating.toFixed(1)}  <Text style={{ color: '#0a7a4f', fontWeight: '800' }}>✓ Present-verified</Text>
          </Text>
        )}
      </Card>

      {cancelled ? (
        <Card tint="#dcdcd9"><Big size={48}>Cancelled</Big><Body>This booking was cancelled{b.state === 'cancelled' ? '.' : ''}</Body></Card>
      ) : (
        <View style={{ gap: 14, paddingVertical: 8 }} accessibilityLabel="Booking progress">
          {ORDER.map((st, i) => {
            const on = reached >= i;
            const current = reached === i;
            let big = '', sub = '';
            if (st === 'accepted') { big = rupees(b.pricePaise); sub = isWorker ? `You get ${b.workerPayoutPaise != null ? rupees(b.workerPayoutPaise) : '…'} after Hearby's ${b.isOutOfRange ? '15' : '10'}% commission` : 'Upfront price'; }
            if (st === 'on_the_way') { big = `${etaBig} min`; sub = reached >= 2 ? 'Reached your door' : 'ETA'; }
            if (st === 'arrived') { big = isWorker ? (reached >= 2 ? '✓' : '4 digits') : (reached >= 2 ? '✓' : (secret ?? '····')); sub = isWorker ? 'Sound handshake, or the code from the resident' : 'Your presence code. Read it to the worker at your door.'; }
            if (st === 'done') { big = b.commissionPaise != null ? rupees(b.commissionPaise) : '—'; sub = 'Hearby commission'; }
            if (st === 'rated') { big = b.rating ? `${b.rating}★` : '★'; sub = b.rating ? 'Rated · present-verified' : 'Rate the job'; }
            return (
              <View key={st} accessible accessibilityLabel={`${NAMES[st]}: ${on ? 'reached' : 'not yet'}. ${big}. ${sub}`}
                style={[{ backgroundColor: current ? (st === 'arrived' ? colors.mint : colors.white) : colors.card, borderRadius: radius.card, padding: 18 }, cardStyle(i)]}>
                <Label>{NAMES[st]}</Label>
                <Big size={52} color={on ? colors.ink : colors.muted}>{big}</Big>
                <Body color={colors.muted} style={{ fontSize: 13 }}>{sub}</Body>
              </View>
            );
          })}
        </View>
      )}

      <ErrorNote message={err} />
      {info && <Body color="#0a7a4f" style={{ fontWeight: '600' }}>{info}</Body>}

      {/* The single primary action */}
      {isWorker && !cancelled && b.state === 'accepted' && <PrimaryButton title="On my way" busy={busy} onPress={() => act(() => event('on_the_way'))} />}
      {isWorker && !cancelled && b.state === 'on_the_way' && b.proofMethod && (
        <PrimaryButton title="Confirm arrival" busy={busy} label={`Confirm arrival. Presence proven by ${b.proofMethod === 'radio' ? 'RadioPrint' : b.proofMethod === 'sound' ? 'the sound handshake' : 'the code'}`} onPress={() => act(() => event('arrived'))} />
      )}
      {isWorker && !cancelled && b.state === 'on_the_way' && !b.proofMethod && !askCode && <PrimaryButton title="I've arrived" busy={busy} onPress={arrivedTap} />}
      {isWorker && b.state === 'on_the_way' && askCode && !b.proofMethod && (
        <Card label="Prove you are at the door">
          <Label>Prove you are at the door</Label>
          {hearSupported().play && (
            <View style={{ marginVertical: 8 }}>
              <GhostButton title="Play sound handshake" tone="blue" onPress={playHandshake} disabled={busy} label="Play the sound handshake so the resident's phone can hear you" />
              <Body color={colors.muted} style={{ fontSize: 12, marginTop: 6 }}>A short high-pitched chirp, about the same room. This is sound, not radio.</Body>
            </View>
          )}
          <Label>Or ask for the 4-digit code</Label>
          <TextInput value={code} onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 4))} keyboardType="number-pad" maxLength={4} placeholder="0000"
            accessibilityLabel="4-digit presence code" style={{ fontSize: 48, fontWeight: '900', letterSpacing: 10, paddingVertical: 8 }} />
          <PrimaryButton title="Confirm arrival" busy={busy} disabled={code.length !== 4} onPress={confirmArrival} />
        </Card>
      )}
      {!isWorker && b.state === 'on_the_way' && !b.proofMethod && hearSupported().listen && (
        <Card label="Hear handshake">
          <Label>Hear handshake</Label>
          <Body color={colors.muted}>When your worker is at the door, listen for their chirp. It proves they are really there.</Body>
          <View style={{ marginTop: 8 }}><GhostButton title={hearing ? 'Listening…' : 'Listen for my worker'} tone="blue" onPress={listen} disabled={!!hearing} /></View>
          {hearing && <Body style={{ marginTop: 6, fontWeight: '600' }}>{hearing}</Body>}
        </Card>
      )}
      {isWorker && b.state === 'arrived' && <PrimaryButton title="Mark done" busy={busy} onPress={() => act(() => event('done'))} />}
      {isWorker && b.state === 'done' && <Body color={colors.muted}>Waiting for @{b.residentHandle} to confirm and rate.</Body>}
      {!isWorker && b.state === 'done' && (
        <Card label="Rate the job">
          <Label>Rate @{b.workerHandle}</Label>
          <View style={{ flexDirection: 'row', gap: 6, marginVertical: 10 }} accessibilityRole="radiogroup">
            {[1, 2, 3, 4, 5].map((n) => (
              <Pressable key={n} accessibilityRole="radio" accessibilityLabel={`${n} star${n > 1 ? 's' : ''}`} accessibilityState={{ selected: stars === n }} onPress={() => setStars(n)}
                style={{ width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', backgroundColor: stars >= n ? colors.orange : '#dcdcd9' }}>
                <Text style={{ fontSize: 24, color: colors.white }}>★</Text>
              </Pressable>
            ))}
          </View>
          <PrimaryButton title="Confirm done and rate" busy={busy} onPress={rate} />
        </Card>
      )}
      {b.state === 'rated' && (
        <View style={{ gap: 10 }}>
          <Body style={{ fontWeight: '700' }}>All done. Thanks for keeping the channel honest.</Body>
          <GhostButton title={isWorker ? 'Back to offers' : 'Back to the channel'} onPress={() => router.replace((isWorker ? '/offers' : '/tune') as never)} />
        </View>
      )}

      {/* Trust and safety */}
      {!cancelled && b.state !== 'rated' && (
        <Card label="Safety tools">
          <Label>Stay safe</Label>
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
            <GhostButton title="Share live booking" tone="blue" onPress={share} disabled={busy} />
            <GhostButton title={`SOS · ${HELPLINE}`} tone="danger" label={`SOS. Alerts the other party and shows the ${HELPLINE} helpline`} onPress={triggerSos} disabled={busy} />
            <GhostButton title="Report" onPress={() => setReporting((v) => !v)} label={`Report ${other}`} />
            {!isWorker && b.state === 'accepted' && <GhostButton title="Cancel booking" tone="danger" disabled={busy} onPress={() => act(() => event('cancel'))} />}
          </View>
          {sos && (
            <View style={{ marginTop: 12, gap: 8 }} accessibilityRole="alert">
              <Text style={{ fontWeight: '800', fontSize: 16 }}>SOS recorded. The other party has been alerted.</Text>
              <GhostButton title={`Call ${HELPLINE} now`} tone="danger" onPress={() => { void Linking.openURL(`tel:${HELPLINE}`); }} label={`Call emergency helpline ${HELPLINE}`} />
            </View>
          )}
          {reporting && (
            <View style={{ marginTop: 12, gap: 8 }}>
              <TextInput value={reason} onChangeText={setReason} maxLength={500} multiline placeholder="What happened?" accessibilityLabel="Report reason"
                style={{ backgroundColor: colors.canvas, borderRadius: radius.small, padding: 12, minHeight: 70 }} />
              <GhostButton title="Send report" tone="danger" disabled={busy || reason.trim().length === 0} onPress={report} />
            </View>
          )}
        </Card>
      )}

      {!cancelled && <ChatView bookingId={b.id} />}
    </Screen>
  );
}
