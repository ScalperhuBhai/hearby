/** Design tokens — .kiro/steering/design.md (dashboard system, 4 Dec 2026) */
export const colors = {
  page: '#F2F4EE',          // Mist
  card: '#FFFFFF',
  raised: '#F2F4EE',
  sidebar: '#FFFFFF',
  hairline: 'rgba(15,14,14,0.09)',
  hairlineStrong: 'rgba(15,14,14,0.16)',
  text: '#0F0E0E',          // Ink
  secondary: '#5E605C',     // Stone
  muted: '#6E706B',
  /** Lime: fills only (buttons, selection, live marks). Text on it is always Ink. Never lime text on white. */
  accent: '#B2FA0A',
  accentHover: '#C6FF3A',
  onAccent: '#0F0E0E',
  /** Deep Lime: the accent as text or a line on white (5.1:1). */
  accentInk: '#4F7A00',
  /** Selected surfaces are solid lime (no pale tints). */
  accentTint: '#B2FA0A',
  /** Electric blue: bold panels (intro, calling). White or lime on it. */
  blue: '#1F4BFF',
  blueDeep: '#1236D6',
  orange: '#B2FA0A',
  positive: '#4F7A00',
  positiveTint: '#B2FA0A',
  negative: '#DC2626',
  negativeTint: '#FEF2F2',
  white: '#FFFFFF',
  ink: '#0F0E0E',
  canvas: '#F2F4EE',
  mint: '#B2FA0A',
} as const;

export const trade = {
  plumber: '#3b63f5',
  electrician: '#d99a00',
  carpenter: '#A0522D',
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
