import { readFileSync } from 'node:fs';
import { defineConfig } from 'vitest/config';
import preact from '@preact/preset-vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { pwaPlugin } from './scripts/lib/pwa-plugin.ts';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version: string;
};
const target = process.env.BUILD_TARGET === 'pwa' ? 'pwa' : 'single';

export default defineConfig({
  plugins: [preact(), ...(target === 'single' ? [viteSingleFile()] : [pwaPlugin(pkg.version)])],
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __BUILD_TARGET__: JSON.stringify(target),
  },
  build: {
    // pwa goes to its own folder so `pnpm build && pnpm build:single` keeps both (D-37).
    outDir: target === 'pwa' ? 'dist-pwa' : 'dist',
    emptyOutDir: true,
    target: 'es2020',
  },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
});
