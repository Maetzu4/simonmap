// Build of dev/ for the single target (D-29): one IIFE that registers window.__simonmapDev.
// scripts/embed-dev.ts embeds it in dist/index.html as an inert text payload, so the main
// bundle never contains dev/ code. The pwa target keeps a normal import() chunk instead.
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version: string;
};

export default defineConfig({
  plugins: [preact()],
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __BUILD_TARGET__: JSON.stringify('single'),
    'process.env.NODE_ENV': JSON.stringify('production'),
  },
  build: {
    outDir: 'dist-dev',
    emptyOutDir: true,
    target: 'es2020',
    copyPublicDir: false,
    lib: {
      entry: 'src/dev/index.ts',
      formats: ['iife'],
      name: '__simonmapDev',
      fileName: () => 'dev.js',
    },
  },
});
