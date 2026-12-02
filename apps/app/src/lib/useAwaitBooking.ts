import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'expo-router';
import { api } from './api';
import { useSession } from '../state/session';

interface Row { id: string; state: string }
const TERMINAL = ['rated', 'cancelled', 'expired'];

/** After a job is posted, watch for the booking that a worker accepts, then open it. */
export function useAwaitBooking() {
  const { session, rt } = useSession();
  const router = useRouter();
  const [waiting, setWaiting] = useState(false);
  const [slow, setSlow] = useState(false);
  const [expired, setExpired] = useState(false);
  const known = useRef<Set<string>>(new Set());

  const start = useCallback(async () => {
    if (!session) return;
    const rows = await api<Row[]>('/v1/bookings', { token: session.token }).catch(() => [] as Row[]);
    known.current = new Set(rows.map((r) => r.id));
    setSlow(false); setExpired(false); setWaiting(true);
  }, [session]);

  const stop = useCallback(() => setWaiting(false), []);

  useEffect(() => {
    if (!waiting || !session) return;
    let alive = true;
    const check = async () => {
      const rows = await api<Row[]>('/v1/bookings', { token: session.token }).catch(() => [] as Row[]);
      const fresh = rows.find((r) => !known.current.has(r.id) && !TERMINAL.includes(r.state));
      if (alive && fresh) { setWaiting(false); router.replace(`/booking/${fresh.id}` as never); }
    };
    const poll = setInterval(check, 2500);
    const slowT = setTimeout(() => setSlow(true), 45000);
    const off = rt?.on((m) => {
      if (m.type === 'BOOKING_UPDATED' && m['state'] === 'accepted') void check();
      if (m.type === 'BOOKING_EXPIRED') { setExpired(true); setWaiting(false); }
    });
    return () => { alive = false; clearInterval(poll); clearTimeout(slowT); off?.(); };
  }, [waiting, session, rt, router]);

  return { waiting, slow, expired, start, stop };
}

/** An in-flight booking for this user (for resume cards). */
export async function findActiveBooking(token: string): Promise<{ id: string; state: string; trade: string; description: string } | null> {
  const rows = await api<{ id: string; state: string; trade: string; description: string }[]>('/v1/bookings', { token }).catch(() => []);
  return rows.find((r) => !TERMINAL.includes(r.state)) ?? null;
}
