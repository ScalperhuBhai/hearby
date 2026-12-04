/** Design tokens — .kiro/steering/design.md (dashboard system, 4 Dec 2026) */
export const colors = {
  page: '#fafafa',
  card: '#ffffff',
  raised: '#f4f4f5',
  sidebar: '#f6f6f6',
  hairline: 'rgba(23,23,23,0.08)',
  hairlineStrong: 'rgba(23,23,23,0.14)',
  text: '#171717',
  secondary: '#525252',
  muted: '#737373',
  /** Brand signal orange: marks only (radar centre, selection bar). */
  orange: '#ff4a1c',
  /** Signal orange as a fill under white text (4.7:1). */
  accent: '#d63a0c',
  accentHover: '#c2360b',
  accentTint: '#fff1ec',
  positive: '#16a34a',
  positiveTint: '#ecfdf3',
  negative: '#dc2626',
  negativeTint: '#fef2f2',
  white: '#ffffff',
  // Legacy names kept for older imports
  canvas: '#fafafa',
  ink: '#171717',
  blue: '#3b63f5',
  mint: '#8fe3c0',
} as const;

export const trade = {
  plumber: '#3b63f5',
  electrician: '#d99a00',
  carpenter: '#1f8a5c',
} as const;

export const radius = { control: 8, card: 12, panel: 16, pill: 999 } as const;

export const space = { 1: 4, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24, 8: 32, 10: 40, 12: 48 } as const;

export const font = {
  sans: 'Geist, ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
  mono: '"Geist Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
} as const;

export const ease = 'cubic-bezier(0.22, 1, 0.36, 1)';

/** Breakpoint for the sidebar layout. */
export const WIDE = 1024;
