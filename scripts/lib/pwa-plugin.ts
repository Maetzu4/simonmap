// Vite plugin for the `pwa` target only (ARQUITECTURA §13, destino A): emits the web app
// manifest, the SimónMap icons and sw.js with the precache list of every emitted file, and
// links the manifest from index.html. The `single` target never loads this plugin (D-37).
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { Plugin } from 'vite';
import { buildManifest, buildServiceWorker } from '../../src/pwa/sw-source.ts';

const ICONS_DIR = new URL('../../src/pwa/icons/', import.meta.url);
const ICONS = ['icon.svg', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png'];
const THEME = '#c8001f';

export function pwaPlugin(appVersion: string): Plugin {
  return {
    name: 'simonmap-pwa',
    apply: 'build',
    transformIndexHtml() {
      return [
        {
          tag: 'link',
          attrs: { rel: 'manifest', href: './manifest.webmanifest' },
          injectTo: 'head',
        },
        {
          tag: 'link',
          attrs: { rel: 'icon', href: './icon.svg', type: 'image/svg+xml' },
          injectTo: 'head',
        },
        {
          tag: 'link',
          attrs: { rel: 'apple-touch-icon', href: './icon-192.png' },
          injectTo: 'head',
        },
        { tag: 'meta', attrs: { name: 'theme-color', content: THEME }, injectTo: 'head' },
      ];
    },
    generateBundle(_opts, bundle) {
      for (const name of ICONS) {
        this.emitFile({
          type: 'asset',
          fileName: name,
          source: readFileSync(new URL(name, ICONS_DIR)),
        });
      }
      const manifest = buildManifest({
        name: 'SimónMap · Universidad Simón Bolívar',
        shortName: 'SimónMap',
        description:
          'Navegación peatonal entre la Sede 1 y la Sede 2 de la Universidad Simón Bolívar, sin conexión.',
        themeColor: THEME,
        backgroundColor: '#ffffff',
      });
      this.emitFile({
        type: 'asset',
        fileName: 'manifest.webmanifest',
        source: `${JSON.stringify(manifest, null, 2)}\n`,
      });
      const files = [...Object.keys(bundle), ...ICONS, 'manifest.webmanifest']
        .filter((f) => !f.endsWith('.map'))
        .map((f) => `./${f}`);
      const hash = createHash('sha256');
      for (const f of Object.keys(bundle).sort()) {
        const out = bundle[f];
        if (!out) continue;
        hash.update(f);
        hash.update(out.type === 'chunk' ? out.code : out.source);
      }
      const version = `${appVersion}-${hash.digest('hex').slice(0, 10)}`;
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: buildServiceWorker({ version, files }),
      });
    },
  };
}
