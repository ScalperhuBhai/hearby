/**
 * RadioPrint JS wrapper. Pure logic, no native import: the native binding is injected,
 * so this file is unit-tested with mocks. Hashing happens here, before anything is sent.
 *
 * Spec: .kiro/specs/radioprint/design.md §2.2, §2.7
 */
import { buildPrint, type PrintEntry } from '@hearby/shared';
import type { NativeRadioPrint, RawHit } from './src-types';

export type { NativeRadioPrint, RawHit } from './src-types';

/** Android allows 4 Wi-Fi scans per 2 minutes in the foreground. */
export class ScanGate {
  private stamps: number[] = [];
  constructor(private max = 4, private windowMs = 120_000, private now: () => number = Date.now) {}

  tryAcquire(): boolean {
    const t = this.now();
    this.stamps = this.stamps.filter((s) => t - s < this.windowMs);
    if (this.stamps.length >= this.max) return false;
    this.stamps.push(t);
    return true;
  }
  msUntilFree(): number {
    const t = this.now();
    const live = this.stamps.filter((s) => t - s < this.windowMs);
    if (live.length < this.max) return 0;
    return live[0]! + this.windowMs - t;
  }
}

export interface RadioPrintDeps {
  native: NativeRadioPrint | null;
  platform: string;
  /** Feature flag (EXPO_PUBLIC_RADIOPRINT). */
  enabled: boolean;
  gate?: ScanGate;
  bleMs?: number;
}

export interface CollectResult { entries: PrintEntry[]; wifiThrottled: boolean; sources: { wifi: number; cell: number; ble: number } }

export function createRadioPrint(deps: RadioPrintDeps) {
  const gate = deps.gate ?? new ScanGate();
  const native = deps.platform === 'android' && deps.enabled ? deps.native : null;
  const available = !!native && safe(() => native.isSupported(), false);

  async function settle(p: Promise<RawHit[]> | undefined): Promise<RawHit[]> {
    if (!p) return [];
    try { return await p; } catch { return []; }
  }

  return {
    available,

    /** Listen, then hash with the epoch key. Raw ids never leave this function. */
    async collect(epochKey: string, opts: { selfId?: string } = {}): Promise<CollectResult> {
      if (!native || !available) return { entries: [], wifiThrottled: false, sources: { wifi: 0, cell: 0, ble: 0 } };
      const allowWifi = gate.tryAcquire();
      const [wifi, cell, ble] = await Promise.all([
        settle(allowWifi ? native.scanWifi() : undefined),
        settle(native.getCells()),
        settle(native.scanBle(deps.bleMs ?? 3000)),
      ]);
      const entries = buildPrint(epochKey, [
        ...wifi.map((h) => ({ kind: 'wifi' as const, id: h.id, rssi: h.rssi })),
        ...cell.map((h) => ({ kind: 'cell' as const, id: h.id, rssi: h.rssi })),
        ...ble.map((h) => ({ kind: 'ble' as const, id: h.id, rssi: h.rssi })),
        // Our own advertised id counts in our print, so a phone that hears us shares a token with us.
        ...(opts.selfId ? [{ kind: 'ble' as const, id: opts.selfId, rssi: -40 }] : []),
      ]);
      return { entries, wifiThrottled: !allowWifi, sources: { wifi: wifi.length, cell: cell.length, ble: ble.length } };
    },

    async advertise(tokenHex: string): Promise<boolean> {
      if (!native || !available) return false;
      try { return await native.startAdvertising(tokenHex); } catch { return false; }
    },
    stopAdvertising(): void { if (native) safe(() => native.stopAdvertising(), undefined); },
  };
}

function safe<T>(fn: () => T, fallback: T): T {
  try { return fn(); } catch { return fallback; }
}
