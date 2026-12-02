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
