import { defineConfig } from 'vitest/config';

export default defineConfig({
  esbuild: { jsx: 'automatic' },
  resolve: { alias: { 'react-native': 'react-native-web' }, dedupe: ['react', 'react-dom'] },
  test: { environment: 'node', include: ['tests/**/*.test.{ts,tsx}'], server: { deps: { inline: [/react-native-web/] } } },
});
