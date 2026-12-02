import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Ribbon } from '../src/components/Ribbon';
import { SignalMeter } from '../src/components/radio';
import { PrimaryButton } from '../src/components/ui';
import { colors } from '../src/theme';

describe('key components', () => {
  it('ribbon shows trust line and distance band only', () => {
    const html = renderToStaticMarkup(
      <Ribbon people={[{ handle: 'rajan_plumber', role: 'worker', trade: 'plumber', distanceBand: '~40 m', jobs: 15, verifiedJobs: 12, trustLevel: 'trusted' }]} />,
    );
    expect(html).toContain('15 jobs · 12 present-verified · trusted');
    expect(html).toContain('40 m');
    expect(html).not.toMatch(/phone|lng|\brisk\b|address/i);
  });
  it('empty ribbon explains the static', () => {
    expect(renderToStaticMarkup(<Ribbon people={[]} />)).toContain('Nobody else is tuned in');
  });
  it('signal meter is labelled', () => {
    expect(renderToStaticMarkup(<SignalMeter level="strong" />)).toContain('Signal strong');
  });
  it('primary button is accessible and orange', () => {
    const html = renderToStaticMarkup(<PrimaryButton title="Call the channel" onPress={() => {}} />);
    expect(html).toContain('aria-label="Call the channel"');
    expect(colors.orange).toBe('#ff4a1c');
  });
});
