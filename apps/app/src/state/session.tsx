import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../lib/api';
import { DEMO_RESIDENT, DEMO_WORKER } from '../lib/config';
import { getLocation } from '../lib/location';
import { RtClient } from '../lib/rt';
import { useRadioPrintPublisher } from '../lib/radioprint/useRadioPrint';
import { getItem, removeItem, setItem } from '../lib/storage';
import type { ChannelInfo, Session, SessionUser } from '../lib/types';

interface DemoPair { resident?: Session; worker?: Session }

interface Ctx {
  session: Session | null;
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
        if (!cancelled) { setError((e as Error).message); setReady(true); }
      }
    })();
    return () => { cancelled = true; };
  }, [session, booted]);

  useEffect(() => () => { rtRef.current?.close(); }, []);

  // Live presence count from the radio.
  useEffect(() => {
    if (!rt) return;
    return rt.on((m) => {
      if (m.type === 'PRESENCE_UPDATED') {
        setChannel((c) => c ? { ...c, memberCount: Number(m['memberCount']), signalLevel: m['signalLevel'] as ChannelInfo['signalLevel'] } : c);
      }
    });
  }, [rt]);

  const signInDemo = useCallback(async (as: 'resident' | 'worker') => {
    setError(null);
    const loginBoth = () => Promise.all([
      loginSession(DEMO_RESIDENT.handle, DEMO_RESIDENT.password),
      loginSession(DEMO_WORKER.handle, DEMO_WORKER.password),
    ]);
    let r: Session, w: Session;
    try { [r, w] = await loginBoth(); } catch {
      // Fresh server with no seeded neighbourhood yet: seed it, then retry once.
      await api('/v1/demo/reset', { method: 'POST' });
      [r, w] = await loginBoth();
    }
    const pair: DemoPair = {
      resident: { ...r, lat: DEMO_RESIDENT.lat, lng: DEMO_RESIDENT.lng, demo: true },
      worker: { ...w, lat: DEMO_WORKER.lat, lng: DEMO_WORKER.lng, demo: true },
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

  const resetDemo = useCallback(async () => {
    const as = session?.user.role === 'worker' ? 'worker' : 'resident';
    await api('/v1/demo/reset', { method: 'POST' });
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
    session, demo, ready, rt, channel, error, role, signInDemo, signIn, resetDemo, signUp, switchRole, signOut, refreshChannel,
  }), [session, demo, ready, rt, channel, error, role, signInDemo, signIn, resetDemo, signUp, switchRole, signOut, refreshChannel]);

  return <SessionCtx.Provider value={value}>{children}</SessionCtx.Provider>;
}

export function useSession(): Ctx {
  const v = useContext(SessionCtx);
  if (!v) throw new Error('SessionProvider missing');
  return v;
}
