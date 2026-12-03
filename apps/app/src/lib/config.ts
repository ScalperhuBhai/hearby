/**
 * API base URL.
 * - empty: same origin (the single-origin build: the server also serves this app at /app/)
 * - a path such as "/hearby": same origin under a sub-path (e.g. https://vixitai.com/hearby/)
 * - a full URL: a separate API host
 * Unset falls back to the local dev server.
 */
export const API_URL: string = (process.env['EXPO_PUBLIC_API_URL'] ?? 'http://127.0.0.1:47100').replace(/\/+$/, '');

export function wsUrl(token: string): string {
  let base = API_URL;
  if (!/^https?:/.test(base)) {
    const loc = (globalThis as { location?: { origin: string } }).location;
    base = (loc ? loc.origin : 'http://127.0.0.1:47100') + base;
  }
  return `${base.replace(/^http/, 'ws')}/rt?token=${encodeURIComponent(token)}`;
}

/** Demo neighbourhood centre — a generic point, not anyone's address. */
export const DEMO_CENTRE = { lat: 19.076, lng: 72.8777 };
export const DEMO_RESIDENT = { handle: 'ananya_r', password: 'demo1234', lat: DEMO_CENTRE.lat + 0.00009, lng: DEMO_CENTRE.lng + 0.000135 };
export const DEMO_WORKER = { handle: 'rajan_plumber', password: 'demo1234', lat: DEMO_CENTRE.lat + 0.000108, lng: DEMO_CENTRE.lng + 0.000072 };

export const HELPLINE = '112';
