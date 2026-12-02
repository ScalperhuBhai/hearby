import { describe, expect, it } from 'vitest';
import { bandTile, channelLabel, etaMinutes, isInRange, meterBars, presenceCode, rupees, trustLabel } from '../src/lib/format';

describe('format helpers', () => {
  it('formats paise as rupees', () => {
    expect(rupees(50000)).toBe('₹500');
    expect(rupees(12550)).toBe('₹125.50');
  });
  it('signal bars follow the signal level', () => {
    expect([meterBars('none'), meterBars('low'), meterBars('medium'), meterBars('strong')]).toEqual([0, 1, 3, 5]);
  });
  it('distance bands drive tiles, ETA and range', () => {
    expect(bandTile('~40 m')).toBe('40 m');
    expect(etaMinutes('~40 m')).toBe(2);
    expect(isInRange('~40 m')).toBe(true);
    expect(isInRange('~80 m')).toBe(false);
  });
  it('channel label is stable and well formed', () => {
    const a = channelLabel('te7ut4q');
    expect(a).toEqual(channelLabel('te7ut4q'));
    expect(a.ch).toMatch(/^CH \d{2}$/);
  });
  it('presence code is 4 digits and deterministic', () => {
    const c = presenceCode('b1c2d3e4-0000-4000-8000-123456789abc');
    expect(c).toMatch(/^\d{4}$/);
    expect(c).toBe(presenceCode('b1c2d3e4-0000-4000-8000-123456789abc'));
  });
  it('trust label shows jobs, present-verified and level', () => {
    expect(trustLabel(15, 12, 'trusted')).toBe('15 jobs · 12 present-verified · trusted');
  });
});
