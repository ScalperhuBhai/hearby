export const API_URL: string = (process.env['EXPO_PUBLIC_API_URL'] ?? 'http://127.0.0.1:47101').replace(/\/+$/, '');

export function wsUrl(token: string): string {
  return `${API_URL.replace(/^http/, 'ws')}/rt?token=${encodeURIComponent(token)}`;
}

/** Demo neighbourhood centre — a generic point, not anyone's address. */
export const DEMO_CENTRE = { lat: 19.076, lng: 72.8777 };
export const DEMO_RESIDENT = { handle: 'ananya_r', password: 'demo1234', lat: DEMO_CENTRE.lat + 0.00009, lng: DEMO_CENTRE.lng + 0.000135 };
export const DEMO_WORKER = { handle: 'rajan_plumber', password: 'demo1234', lat: DEMO_CENTRE.lat + 0.000108, lng: DEMO_CENTRE.lng + 0.000072 };

export const HELPLINE = '112';
