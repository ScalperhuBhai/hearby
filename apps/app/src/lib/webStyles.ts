import { Platform } from 'react-native';
import { API_URL } from './config';

/**
 * Global web CSS, injected once: the self-hosted Geist fonts (public/fonts, OFL — no third-party
 * font requests), page background, a visible keyboard focus ring, and reduced motion.
 */
export function installWebStyles(): void {
  if (Platform.OS !== 'web') return;
  const doc = (globalThis as unknown as { document?: Document }).document;
  if (!doc || doc.getElementById('hearby-web-styles')) return;
  const base = `${API_URL}/app/fonts`;
  const css = `
@font-face { font-family: 'Geist'; src: url('${base}/Geist-Variable.woff2') format('woff2'); font-weight: 100 900; font-display: swap; }
@font-face { font-family: 'Geist Mono'; src: url('${base}/GeistMono-Variable.woff2') format('woff2'); font-weight: 100 900; font-display: swap; }
html, body { background: #F2F4EE; -webkit-font-smoothing: antialiased; -moz-osx-font-smoothing: grayscale; }
body { font-family: Geist, ui-sans-serif, system-ui, sans-serif; color: #0F0E0E; }
:focus { outline: none; }
:focus-visible { outline: 2px solid #0F0E0E; box-shadow: 0 0 0 4px #B2FA0A; outline-offset: 2px; border-radius: 8px; }
input::placeholder, textarea::placeholder { color: #8a8a8a; }
@media (prefers-reduced-motion: reduce) { * { transition-duration: 0ms !important; animation-duration: 0ms !important; } }
`;
  const el = doc.createElement('style');
  el.id = 'hearby-web-styles';
  el.textContent = css;
  doc.head.appendChild(el);
  if (doc.title === '' || /hearby/i.test(doc.title) === false) doc.title = 'Hearby';
}
