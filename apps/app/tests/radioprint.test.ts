import { describe, expect, it, vi } from 'vitest';
import { ScanGate, createRadioPrint, type NativeRadioPrint } from '../modules/radioprint';
import { publishPrint, radioPrintSupported, PERMISSION_EXPLAINERS } from '../src/lib/radioprint';
import { containsRawId, isRadioToken } from '@hearby/shared';
import plugin from '../plugins/withRadioPrint.js';
import app from '../app.json';

const RAW_WIFI = 'a4:2b:b0:11:22:33';
const RAW_CELL = 'lte-404-10-5521-90210';

function mockNative(over: Partial<NativeRadioPrint> = {}): NativeRadioPrint & { scanWifi: ReturnType<typeof vi.fn> } {
  return {
    isSupported: () => true,
    scanWifi: vi.fn(async () => [{ id: RAW_WIFI, rssi: -50 }, { id: 'de:ad:be:ef:00:01', rssi: -70 }]),
    getCells: vi.fn(async () => [{ id: RAW_CELL, rssi: -85 }]),
    scanBle: vi.fn(async () => [{ id: '0123456789abcdef', rssi: -60, hearby: true }]),
    startAdvertising: vi.fn(async () => true),
    stopAdvertising: vi.fn(),
    ...over,
  } as NativeRadioPrint & { scanWifi: ReturnType<typeof vi.fn> };
}

describe('ScanGate', () => {
  it('allows 4 scans per 2 minutes, then frees up', () => {
    let t = 0;
    const g = new ScanGate(4, 120_000, () => t);
    expect([1, 2, 3, 4].map(() => g.tryAcquire())).toEqual([true, true, true, true]);
    expect(g.tryAcquire()).toBe(false);
    expect(g.msUntilFree()).toBe(120_000);
    t = 120_001;
    expect(g.tryAcquire()).toBe(true);
  });
});

describe('createRadioPrint', () => {
  it('hashes everything before returning: no raw id survives', async () => {
    const r = createRadioPrint({ native: mockNative(), platform: 'android', enabled: true });
    expect(r.available).toBe(true);
    const out = await r.collect('epochKey', { selfId: 'feedfacefeedface' });
    expect(out.entries.length).toBe(5);
    expect(out.entries.every((e) => isRadioToken(e.h))).toBe(true);
    const dump = JSON.stringify(out);
    expect(dump).not.toContain(RAW_WIFI);
    expect(dump).not.toContain('90210');
    expect(containsRawId(out.entries)).toBe(false);
  });

  it('respects the 4-scans-per-2-min limit (no wifi scan on the 5th call)', async () => {
    const n = mockNative();
    const r = createRadioPrint({ native: n, platform: 'android', enabled: true, gate: new ScanGate(4, 120_000, () => 0) });
    for (let i = 0; i < 4; i++) expect((await r.collect('k')).wifiThrottled).toBe(false);
    const fifth = await r.collect('k');
    expect(fifth.wifiThrottled).toBe(true);
    expect(n.scanWifi).toHaveBeenCalledTimes(4);
    expect(fifth.entries.length).toBeGreaterThan(0);  // cell + BLE still count
  });

  it.each([['web'], ['ios']])('does nothing on %s (GPS only)', async (platform) => {
    const n = mockNative();
    const r = createRadioPrint({ native: n, platform, enabled: true });
    expect(r.available).toBe(false);
    expect((await r.collect('k')).entries).toEqual([]);
    expect(await r.advertise('aa')).toBe(false);
    expect(n.scanWifi).not.toHaveBeenCalled();
  });

  it('does nothing when the feature flag is off', async () => {
    const r = createRadioPrint({ native: mockNative(), platform: 'android', enabled: false });
    expect(r.available).toBe(false);
  });

  it('survives a failing scan source and a missing module', async () => {
    const r = createRadioPrint({ native: mockNative({ scanBle: async () => { throw new Error('perm'); } }), platform: 'android', enabled: true });
    expect((await r.collect('k')).sources.ble).toBe(0);
    const none = createRadioPrint({ native: null, platform: 'android', enabled: true });
    expect(none.available).toBe(false);
  });

  it('advertises through the native module', async () => {
    const n = mockNative();
    const r = createRadioPrint({ native: n, platform: 'android', enabled: true });
    expect(await r.advertise('0011223344556677')).toBe(true);
    expect(n.startAdvertising).toHaveBeenCalledWith('0011223344556677');
  });
});

describe('publishPrint', () => {
  it('uploads hashed tokens only', async () => {
    const sent: unknown[] = [];
    const call = vi.fn(async (path: string, opts?: { body?: unknown }) => {
      if (path === '/v1/radio/epoch') return { epoch: 7, epochKey: 'k'.repeat(64) };
      sent.push(opts?.body);
      return {};
    }) as never;
    const radio = createRadioPrint({ native: mockNative(), platform: 'android', enabled: true });
    const res = await publishPrint('tok', { radio, call }, 'user-1');
    expect(res.ok).toBe(true);
    const body = JSON.stringify(sent[0]);
    expect(body).not.toMatch(/a4:2b|90210|user-1/);
    expect(containsRawId(sent[0])).toBe(false);
    expect((sent[0] as { epoch: number }).epoch).toBe(7);
  });

  it('retries once when the epoch rolled over', async () => {
    let posts = 0;
    const call = vi.fn(async (path: string) => {
      if (path === '/v1/radio/epoch') return { epoch: 1, epochKey: 'k' };
      posts++;
      if (posts === 1) throw Object.assign(new Error('stale'), { code: 'EPOCH_STALE' });
      return {};
    }) as never;
    const radio = createRadioPrint({ native: mockNative(), platform: 'android', enabled: true });
    expect((await publishPrint('t', { radio, call })).ok).toBe(true);
    expect(posts).toBe(2);
  });

  it('is unavailable off Android', async () => {
    const call = vi.fn() as never;
    const radio = createRadioPrint({ native: null, platform: 'web', enabled: true });
    expect(await publishPrint('t', { radio, call })).toEqual({ ok: false, reason: 'unavailable' });
    expect(call).not.toHaveBeenCalled();
  });
});

describe('guards and config', () => {
  it('radioPrintSupported is Android + flag', () => {
    expect(radioPrintSupported('android', true)).toBe(true);
    expect(radioPrintSupported('android', false)).toBe(false);
    expect(radioPrintSupported('web', true)).toBe(false);
    expect(radioPrintSupported('ios', true)).toBe(false);
  });
  it('every required permission is declared and explained', () => {
    const need = ['ACCESS_FINE_LOCATION', 'NEARBY_WIFI_DEVICES', 'BLUETOOTH_SCAN', 'BLUETOOTH_ADVERTISE', 'BLUETOOTH_CONNECT'];
    for (const p of need) {
      expect(app.expo.android.permissions).toContain(p);
      expect(plugin.PERMISSIONS).toContain(`android.permission.${p}`);
      expect(PERMISSION_EXPLAINERS.find((x) => x.permission === p)?.why.length).toBeGreaterThan(20);
    }
    expect(app.expo.plugins).toContain('./plugins/withRadioPrint');
  });
});
