/** Tiny key/value store: sessionStorage (per tab) / localStorage (shared) on web, memory elsewhere. */
const mem = { local: new Map<string, string>(), session: new Map<string, string>() };

function web(kind: 'local' | 'session'): Storage | null {
  try {
    const g = globalThis as unknown as { localStorage?: Storage; sessionStorage?: Storage };
    return (kind === 'local' ? g.localStorage : g.sessionStorage) ?? null;
  } catch { return null; }
}

export function getItem(kind: 'local' | 'session', key: string): string | null {
  const s = web(kind);
  try { if (s) return s.getItem(key); } catch { /* fall through */ }
  return mem[kind].get(key) ?? null;
}
export function setItem(kind: 'local' | 'session', key: string, value: string): void {
  const s = web(kind);
  try { if (s) { s.setItem(key, value); return; } } catch { /* fall through */ }
  mem[kind].set(key, value);
}
export function removeItem(kind: 'local' | 'session', key: string): void {
  const s = web(kind);
  try { if (s) s.removeItem(key); } catch { /* ignore */ }
  mem[kind].delete(key);
}
