import { describe, expect, it } from 'vitest';
import { bandTile, channelLabel, etaMinutes, isInRange, meterBars, rupees, trustLabel } from '../src/lib/format';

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
  it('trust label shows jobs, present-verified and level', () => {
    expect(trustLabel(15, 12, 'trusted')).toBe('15 jobs · 12 present-verified · trusted');
  });
});

import { formatCoords } from '../src/lib/location';
describe('live GPS coordinates (UI-29)', () => {
  it('formats the user\'s own position to 4 decimals with hemispheres', () => {
    expect(formatCoords(19.12044, 72.84613)).toBe('19.1204° N · 72.8461° E');
    expect(formatCoords(-33.8688, -151.2093)).toBe('33.8688° S · 151.2093° W');
  });
});
