// Builds the text of sw.js for the `pwa` target (ARQUITECTURA §13, "Estrategia de caché").
// Pure: the build plugin (scripts/lib/pwa-plugin.ts) passes the emitted files and a version.
// Precache everything (shell, JS, dataset, icons) → cache-first. A new version installs in the
// background and takes over on the next launch (no skipWaiting): a new dataset never activates
// in the middle of a route (§6).

export interface SwBuild {
  /** Cache key suffix: app version + content hash of the build. */
  version: string;
  /** URLs relative to the scope, e.g. "./index.html", "./assets/index-abc.js". */
  files: string[];
}

export const CACHE_PREFIX = 'simonmap-';

export function buildServiceWorker({ version, files }: SwBuild): string {
  const list = JSON.stringify([...new Set(['./', './index.html', ...files])].sort());
  return `// SimónMap service worker — generado en el build (no editar).
const CACHE = ${JSON.stringify(CACHE_PREFIX + version)};
const FILES = ${list};
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((ks) => Promise.all(ks.filter((k) => k.startsWith(${JSON.stringify(CACHE_PREFIX)}) && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});
self.addEventListener('fetch', (e) => {
  const r = e.request;
  if (r.method !== 'GET' || new URL(r.url).origin !== self.location.origin) return;
  if (r.mode === 'navigate') {
    e.respondWith(caches.match('./index.html').then((m) => m || fetch(r)));
    return;
  }
  e.respondWith(caches.match(r, { ignoreSearch: true, ignoreVary: true }).then((m) => m || fetch(r)));
});
`;
}

export interface ManifestInput {
  name: string;
  shortName: string;
  description: string;
  themeColor: string;
  backgroundColor: string;
}

/** Web app manifest (installable: name, start_url, standalone, 192/512 icons). */
export function buildManifest(m: ManifestInput): Record<string, unknown> {
  return {
    name: m.name,
    short_name: m.shortName,
    description: m.description,
    lang: 'es-CO',
    dir: 'ltr',
    start_url: './',
    scope: './',
    display: 'standalone',
    orientation: 'portrait',
    theme_color: m.themeColor,
    background_color: m.backgroundColor,
    categories: ['education', 'navigation'],
    icons: [
      { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
      { src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
