import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../lib/api';
import { getLocation, locationPermission, requestLiveFix, type LiveFix } from '../lib/location';
import { RtClient } from '../lib/rt';
import { useRadioPrintPublisher } from '../lib/radioprint/useRadioPrint';
import { getItem, removeItem, setItem } from '../lib/storage';
import type { ChannelInfo, Session, SessionUser } from '../lib/types';

interface DemoPair { resident?: Session; worker?: Session }

interface Ctx {
  session: Session | null;
  /** True once the stored session (if any) has been restored; pages must not redirect before this. */
  booted: boolean;
  demo: DemoPair;
  ready: boolean;
  rt: RtClient | null;
  channel: ChannelInfo | null;
  error: string | null;
  /** Active role for UI purposes: 'worker' or 'resident'. */
  role: 'resident' | 'worker' | null;
  signInDemo: (as: 'resident' | 'worker') => Promise<void>;
  signIn: (handle: string, password: string) => Promise<void>;
  resetDemo: () => Promise<void>;
  signUp: (handle: string, password: string, role: 'resident' | 'worker', trade: SessionUser['trade']) => Promise<void>;
  switchRole: () => void;
  signOut: () => void;
  refreshChannel: () => Promise<ChannelInfo | null>;
  /** The user's own live GPS fix (spec UI-29), or null when location is off. Never sent to other clients. */
  liveFix: LiveFix | null;
  setLiveFix: (f: LiveFix | null) => void;
  /** Open the centre-screen "Tune in" location prompt. */
  askLocation: boolean;
  setAskLocation: (v: boolean) => void;
}

const SessionCtx = createContext<Ctx | null>(null);
const K_ACTIVE = 'hearby.active';
const K_DEMO = 'hearby.demo';

function readDemo(): DemoPair {
  try { return JSON.parse(getItem('local', K_DEMO) ?? '{}') as DemoPair; } catch { return {}; }
}

async function loginSession(handle: string, password: string): Promise<Session> {
  const d = await api<{ token: string; user: SessionUser }>('/v1/auth/login', { method: 'POST', body: { handle, password } });
  return { token: d.token, user: d.user };
}

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [demo, setDemo] = useState<DemoPair>({});
  const [ready, setReady] = useState(false);
  const [channel, setChannel] = useState<ChannelInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [rt, setRt] = useState<RtClient | null>(null);
  const [booted, setBooted] = useState(false);
  const [liveFix, setLiveFix] = useState<LiveFix | null>(null);
  const [askLocation, setAskLocation] = useState(false);
  const rtRef = useRef<RtClient | null>(null);
  useRadioPrintPublisher(session?.token, session?.demo, session?.user.id);

  // Restore on mount (per-tab active session; shared demo sessions; ?as=worker opens the other side).
  useEffect(() => {
    const pair = readDemo();
    setDemo(pair);
    let active: Session | null = null;
    try { active = JSON.parse(getItem('session', K_ACTIVE) ?? 'null') as Session | null; } catch { /* ignore */ }
    const search = (globalThis as unknown as { location?: { search?: string } }).location?.search ?? '';
    const as = /[?&]as=(worker|resident)/.exec(search)?.[1] as 'worker' | 'resident' | undefined;
    if (as && pair[as]) active = pair[as]!;
    if (active) setSession(active);
    setBooted(true);
  }, []);

  // Whenever the active session changes: persist, post presence, connect /rt.
  useEffect(() => {
    if (!booted) return;
    rtRef.current?.close();
    rtRef.current = null;
    setRt(null); setChannel(null); setReady(false);
    if (!session) { removeItem('session', K_ACTIVE); return; }
    setItem('session', K_ACTIVE, JSON.stringify(session));
    let cancelled = false;
    (async () => {
      try {
        const fix = session.lat != null && session.lng != null
          ? { lat: session.lat, lng: session.lng }
          : await getLocation();
        await api('/v1/presence', { method: 'POST', token: session.token, body: { lat: fix.lat, lng: fix.lng } });
        if (cancelled) return;
        const client = new RtClient(session.token);
        client.connect();
        rtRef.current = client;
        setRt(client);
        setError(null);
        setReady(true);
        const ch = await api<ChannelInfo>('/v1/channel', { token: session.token });
        if (!cancelled) setChannel(ch);
      } catch (e) {
        if (cancelled) return;
        if (session.demo && (e as { status?: number }).status !== 0) {
          // Private demo neighbourhoods are deleted after a day: start over cleanly instead of a broken screen.
          removeItem('local', K_DEMO); setDemo({}); setSession(null);
          setError('Your demo neighbourhood has expired. Press Demo neighbourhood to get a fresh one.');
          setReady(true);
          return;
        }
        setError((e as Error).message); setReady(true);
      }
    })();
    return () => { cancelled = true; };
  }, [session, booted]);

  useEffect(() => () => { rtRef.current?.close(); }, []);

  // Location already allowed: read a live fix quietly, no prompt (spec UI-29).
  useEffect(() => {
    if (!session) return;
    let off = false;
    void locationPermission().then((st) => {
      if (st === 'granted' && !off) requestLiveFix(8000).then((f) => { if (!off) setLiveFix(f); }).catch(() => {});
    });
    return () => { off = true; };
  }, [session]);

  // A real (non-demo) account follows the live fix: presence moves to the real spot and the channel is re-tuned.
  // Demo streets keep their own private location so visitors never share a channel (spec UI-29).
  useEffect(() => {
    if (!session || session.demo || !liveFix || !ready) return;
    void api('/v1/presence', { method: 'POST', token: session.token, body: { lat: liveFix.lat, lng: liveFix.lng } })
      .then(() => api<ChannelInfo>('/v1/channel', { token: session.token })).then(setChannel).catch(() => {});
  }, [session, liveFix, ready]);

  // Live presence count from the radio.
  useEffect(() => {
    if (!rt) return;
    return rt.on((m) => {
      if (m.type === 'PRESENCE_UPDATED') {
        setChannel((c) => {
          if (!c) return c;
          // Live sockets only add to the people already on the channel list (seen in the last 5 minutes).
          const live = Number(m['memberCount']);
          if (live <= c.memberCount) return c;
          return { ...c, memberCount: live, signalLevel: m['signalLevel'] as ChannelInfo['signalLevel'] };
        });
      }
    });
  }, [rt]);

  const signInDemo = useCallback(async (as: 'resident' | 'worker') => {
    setError(null);
    // A private demo neighbourhood for this visitor only: its own street, neighbours, workers and history.
    const d = await api<{ resident: Session & { lat: number; lng: number }; worker: Session & { lat: number; lng: number } }>(
      '/v1/demo/sandbox', { method: 'POST' });
    const pair: DemoPair = {
      resident: { token: d.resident.token, user: d.resident.user, lat: d.resident.lat, lng: d.resident.lng, demo: true },
      worker: { token: d.worker.token, user: d.worker.user, lat: d.worker.lat, lng: d.worker.lng, demo: true },
    };
    setItem('local', K_DEMO, JSON.stringify(pair));
    setDemo(pair);
    setSession(pair[as]!);
  }, []);

  const signUp: Ctx['signUp'] = useCallback(async (handle, password, role, trade) => {
    const d = await api<{ token: string; user: SessionUser }>('/v1/auth/register', {
      method: 'POST', body: { handle, password, role, ...(trade ? { trade } : {}) },
    });
    setSession({ token: d.token, user: d.user });
  }, []);

  const signIn = useCallback(async (handle: string, password: string) => {
    setSession(await loginSession(handle, password));
  }, []);

  // "Reset demo data" = a brand-new private neighbourhood (never touches anyone else's).
  const resetDemo = useCallback(async () => {
    const as = session?.user.role === 'worker' ? 'worker' : 'resident';
    await signInDemo(as);
  }, [session, signInDemo]);

  const switchRole = useCallback(() => {
    setSession((s) => {
      if (!s) return s;
      const other = s.user.role === 'worker' ? demo.resident : demo.worker;
      return other ?? s;
    });
  }, [demo]);

  const signOut = useCallback(() => { setSession(null); }, []);

  const refreshChannel = useCallback(async () => {
    if (!session) return null;
    const ch = await api<ChannelInfo>('/v1/channel', { token: session.token });
    setChannel(ch);
    return ch;
  }, [session]);

  const role = session ? (session.user.role === 'worker' ? 'worker' : 'resident') : null;

  const value = useMemo<Ctx>(() => ({
    session, booted, demo, ready, rt, channel, error, role, signInDemo, signIn, resetDemo, signUp, switchRole, signOut, refreshChannel,
    liveFix, setLiveFix, askLocation, setAskLocation,
  }), [session, booted, demo, ready, rt, channel, error, role, signInDemo, signIn, resetDemo, signUp, switchRole, signOut, refreshChannel, liveFix, askLocation]);

  return <SessionCtx.Provider value={value}>{children}</SessionCtx.Provider>;
}

export function useSession(): Ctx {
  const v = useContext(SessionCtx);
  if (!v) throw new Error('SessionProvider missing');
  return v;
}
