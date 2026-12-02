import type { DistanceBand } from '@hearby/shared';

export function rupees(paise: number): string {
  const r = paise / 100;
  return `₹${Number.isInteger(r) ? r : r.toFixed(2)}`;
}

/** "~40 m" → "40 m" for the big typographic tile. */
export function bandTile(band: DistanceBand): string {
  return band.replace('~', '').replace('<', '< ');
}

export function etaMinutes(band: DistanceBand): number {
  switch (band) {
    case '<10 m': return 1;
    case '~20 m': return 1;
    case '~40 m': return 2;
    case '~80 m': return 3;
    case '~150 m': return 5;
    default: return 8;
  }
}

/** Deterministic channel number + sector name from a geohash-7 cell. */
export function channelLabel(geohash7: string): { ch: string; sector: string } {
  let sum = 0;
  for (const c of geohash7) sum = (sum * 31 + c.charCodeAt(0)) % 997;
  const n = (sum % 40) + 1;
  return { ch: `CH ${String(n).padStart(2, '0')}`, sector: `Sector ${(sum % 12) + 1}` };
}

export function meterBars(level: 'none' | 'low' | 'medium' | 'strong'): number {
  return { none: 0, low: 1, medium: 3, strong: 5 }[level];
}

export function trustLabel(jobs: number, verified: number, trust: string): string {
  return `${jobs} jobs · ${verified} present-verified · ${trust}`;
}

/** In-range = within the ~40 m band (≤ 50 m). */
export function isInRange(band: DistanceBand): boolean {
  return band === '<10 m' || band === '~20 m' || band === '~40 m';
}

/** 4-digit presence code shown to the resident, typed in by the worker on arrival. */
export function presenceCode(bookingId: string): string {
  let h = 2166136261;
  for (const c of bookingId) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
  return String(h % 10000).padStart(4, '0');
}
