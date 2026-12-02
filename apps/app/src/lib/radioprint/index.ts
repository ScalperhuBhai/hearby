/**
 * RadioPrint orchestrator for the app. Android + feature flag only; web and iOS keep GPS.
 * Spec: .kiro/specs/radioprint/design.md §2.7
 */
import { Platform, PermissionsAndroid, type Permission } from 'react-native';
import { api } from '../api';
import { getItem, setItem } from '../storage';
import { createRadioPrint } from '../../../modules/radioprint';
import { hmacHex, type PrintEntry } from '@hearby/shared';

export const RADIOPRINT_FLAG = (process.env['EXPO_PUBLIC_RADIOPRINT'] ?? '1') !== '0';
const K_CONSENT = 'hearby.radioprint.consent';

export function radioPrintSupported(platform: string = Platform.OS, flag: boolean = RADIOPRINT_FLAG): boolean {
  return platform === 'android' && flag;
}

/** What each Android permission is for, shown before the system prompt. */
export const PERMISSION_EXPLAINERS: ReadonlyArray<{ permission: string; title: string; why: string }> = [
  { permission: 'ACCESS_FINE_LOCATION', title: 'Location', why: 'Android requires it to read nearby Wi-Fi and cell signals. Hearby does not send your location for RadioPrint.' },
  { permission: 'NEARBY_WIFI_DEVICES', title: 'Nearby Wi-Fi', why: 'To notice which routers your phone hears. The router names are scrambled on your phone before anything is sent.' },
  { permission: 'BLUETOOTH_SCAN', title: 'Nearby devices (scan)', why: 'To hear other Hearby phones and Bluetooth devices close by.' },
  { permission: 'BLUETOOTH_ADVERTISE', title: 'Nearby devices (be heard)', why: 'So other Hearby phones can hear yours, using an ID that changes every 15 minutes.' },
  { permission: 'BLUETOOTH_CONNECT', title: 'Bluetooth', why: 'Needed by Android 12+ to use Bluetooth at all. Hearby does not connect to your devices.' },
];

export function radioConsent(): boolean { return getItem('local', K_CONSENT) === '1'; }
export function setRadioConsent(on: boolean): void { setItem('local', K_CONSENT, on ? '1' : '0'); }

export async function requestRadioPermissions(): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  const names = PERMISSION_EXPLAINERS.map((p) => `android.permission.${p.permission}`) as Permission[];
  const res = await PermissionsAndroid.requestMultiple(names);
  // Permissions that do not exist on this Android version report 'never_ask_again' or are skipped;
  // location is the one that must be granted.
  return res['android.permission.ACCESS_FINE_LOCATION' as Permission] === 'granted';
}

export interface PublishDeps {
  radio: ReturnType<typeof createRadioPrint>;
  call: typeof api;
}

export type PublishResult = { ok: true; entries: number } | { ok: false; reason: 'unavailable' | 'empty' | 'error' };

/** Fetch the epoch key, listen, hash, upload. Retries once if the epoch rolled over. */
export async function publishPrint(token: string, deps: PublishDeps, userId?: string): Promise<PublishResult> {
  if (!deps.radio.available) return { ok: false, reason: 'unavailable' };
  try {
    for (let attempt = 0; attempt < 2; attempt++) {
      const ep = await deps.call<{ epoch: number; epochKey: string }>('/v1/radio/epoch', { token });
      // Hearby rotating id: changes with every epoch, so nobody can follow a phone across epochs.
      const selfId = userId ? hmacHex(ep.epochKey, `hearby-ble-self:${userId}`).slice(0, 16) : undefined;
      if (selfId) await deps.radio.advertise(selfId);
      const { entries } = await deps.radio.collect(ep.epochKey, selfId ? { selfId } : {});
      if (entries.length === 0) return { ok: false, reason: 'empty' };
      try {
        await deps.call('/v1/radio/print', { method: 'POST', token, body: { epoch: ep.epoch, entries: entries satisfies PrintEntry[] } });
        return { ok: true, entries: entries.length };
      } catch (e) {
        if ((e as { code?: string }).code !== 'EPOCH_STALE' || attempt === 1) throw e;
      }
    }
    return { ok: false, reason: 'error' };
  } catch {
    return { ok: false, reason: 'error' };
  }
}
