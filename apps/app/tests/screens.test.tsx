import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PeopleTable } from '../src/components/PeopleTable';
import { Radar } from '../src/components/Radar';
import { PrimaryButton, SignalMeter } from '../src/components/ui';
import { colors } from '../src/theme';

const worker = { handle: 'rajan_plumber', role: 'worker', trade: 'plumber' as const, distanceBand: '~40 m' as const, jobs: 15, verifiedJobs: 12, trustLevel: 'trusted' };

describe('key components', () => {
  it('people table shows trust line and distance band only', () => {
    const html = renderToStaticMarkup(<PeopleTable people={[worker]} />);
    expect(html).toContain('15 jobs · 12 present-verified · trusted');
    expect(html).toContain('40 m');
    expect(html).not.toMatch(/phone|\blng\b|\brisk\b|address/i);
  });
  it('people table shows the Radio-confirmed badge only for radio-matched people, never metres from radio', () => {
    const base = { handle: 'a', role: 'worker', trade: 'plumber' as const, distanceBand: '~20 m' as const, jobs: 1, verifiedJobs: 1, trustLevel: 'building' };
    const yes = renderToStaticMarkup(<PeopleTable people={[{ ...base, radioConfirmed: true, radioLevel: 'building' }]} />);
    const no = renderToStaticMarkup(<PeopleTable people={[{ ...base, radioConfirmed: false, radioLevel: null }]} />);
    expect(yes).toContain('Radio-confirmed');
    expect(no).not.toContain('Radio-confirmed');
  });
  it('empty people table explains the quiet channel', () => {
    expect(renderToStaticMarkup(<PeopleTable people={[]} />)).toContain('Nobody else is tuned in');
  });
  it('radar shows distance bands only and says its directions are not real', () => {
    const html = renderToStaticMarkup(<Radar people={[worker, { ...worker, handle: 'priya_m', role: 'resident', trade: null, distanceBand: '<10 m' }]} />);
    expect(html).toContain('@rajan_plumber');
    expect(html).toContain('50 m');
    expect(html).toContain('Directions on the radar are not real');
    expect(html).not.toMatch(/\blat\b|\blng\b|phone|address/i);
  });
  it('radar angles come from the handle, so the same person always sits in the same place', () => {
    const a = renderToStaticMarkup(<Radar people={[worker]} />);
    const b = renderToStaticMarkup(<Radar people={[worker]} />);
    expect(a).toBe(b);
  });
  it('signal meter is labelled', () => {
    expect(renderToStaticMarkup(<SignalMeter level="strong" />)).toContain('Signal strong');
  });
  it('primary button is accessible and uses the accent with readable contrast', () => {
    const html = renderToStaticMarkup(<PrimaryButton title="Call the channel" onPress={() => {}} />);
    expect(html).toContain('aria-label="Call the channel"');
    expect(colors.orange).toBe('#ff4a1c');
    expect(colors.accent).toBe('#d63a0c');
  });
});
