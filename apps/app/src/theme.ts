/** Design tokens — .kiro/steering/design.md */
export const colors = {
  canvas: '#ebebe9',
  ink: '#0f0f0f',
  dark: '#0b0b0b',
  orange: '#ff4a1c',
  blue: '#1f4bff',
  mint: '#8fe3c0',
  burgundy: '#5a1a2b',
  white: '#ffffff',
  muted: '#6b6b68',
  card: '#f7f7f5',
} as const;

export const radius = { card: 28, photo: 32, pill: 999, small: 14 } as const;

export const shadow = {
  boxShadow: '0 30px 60px -20px rgba(0,0,0,0.25)',
} as const;

export const font = {
  display: { fontWeight: '800' as const, letterSpacing: -2 },
  label: { fontSize: 12, letterSpacing: 0.6, fontWeight: '600' as const },
};

export const PERSPECTIVE = 1200;
