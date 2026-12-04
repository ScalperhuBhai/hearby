import { Platform } from 'react-native';
import { DEMO_CENTRE } from './config';

export interface Fix { lat: number; lng: number; source: 'gps' | 'demo' }

/**
 * Web: navigator.geolocation with fallback to the demo location.
 * Android: expo-location (GPS now; BLE radio discovery arrives in P7 via the same hook point).
 */
export async function getLocation(): Promise<Fix> {
  try {
    if (Platform.OS === 'web') {
      const nav = (globalThis as unknown as { navigator?: Navigator }).navigator;
      if (!nav?.geolocation) throw new Error('no geolocation');
      const pos = await new Promise<GeolocationPosition>((resolve, reject) =>
        nav.geolocation.getCurrentPosition(resolve, reject, { timeout: 4000, maximumAge: 60000 }));
      return { lat: pos.coords.latitude, lng: pos.coords.longitude, source: 'gps' };
    }
    const Location = await import('expo-location');
    const perm = await Location.requestForegroundPermissionsAsync();
    if (perm.status !== 'granted') throw new Error('denied');
    const pos = await Location.getCurrentPositionAsync({});
    return { lat: pos.coords.latitude, lng: pos.coords.longitude, source: 'gps' };
  } catch {
    return { ...DEMO_CENTRE, source: 'demo' };
  }
}

/** A live GPS fix from the device (spec UI-29): the user's own position, shown only on their own screen. */
export interface LiveFix { lat: number; lng: number; accuracy: number; at: number }
export type PermState = 'granted' | 'prompt' | 'denied' | 'unsupported';

/** Browser permission state for location, without triggering the browser prompt. */
export async function locationPermission(): Promise<PermState> {
  if (Platform.OS !== 'web') return 'unsupported';
  try {
    const nav = (globalThis as unknown as { navigator?: Navigator }).navigator;
    if (!nav?.geolocation) return 'unsupported';
    if (!nav.permissions?.query) return 'unsupported';
    const st = await nav.permissions.query({ name: 'geolocation' as PermissionName });
    return st.state as PermState;
  } catch { return 'unsupported'; }
}

/** Ask the browser for a precise fix (this is what shows the browser's own permission prompt). */
export function requestLiveFix(timeoutMs = 12000): Promise<LiveFix> {
  return new Promise((resolve, reject) => {
    const nav = (globalThis as unknown as { navigator?: Navigator }).navigator;
    if (!nav?.geolocation) { reject(Object.assign(new Error('unsupported'), { code: 0 })); return; }
    nav.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: Math.round(p.coords.accuracy), at: Date.now() }),
      (e) => reject(Object.assign(new Error(e.message), { code: e.code })),
      { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 30000 });
  });
}

/** "19.1204° N · 72.8461° E" (4 decimals, about 10 m). */
export function formatCoords(lat: number, lng: number): string {
  const f = (v: number, p: string, n: string) => `${Math.abs(v).toFixed(4)}° ${v >= 0 ? p : n}`;
  return `${f(lat, 'N', 'S')} · ${f(lng, 'E', 'W')}`;
}
