// Verifies what each build target must (and must not) contain (ARQUITECTURA §13, D-37):
// - `single` (dist/index.html, the Claude artifact): no service worker registration and no
//   manifest link (a sandboxed frame cannot use them, and the WebView must not depend on them);
// - `pwa` (dist-pwa/): manifest with 192/512 icons, sw.js precaching index.html and every JS
//   chunk, and index.html linking the manifest.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const target = process.argv[2];
const fail = (msg: string): never => {
  console.log(`✗ ${msg}`);
  process.exit(1);
};

if (target === 'single') {
  const html = readFileSync(`${root}dist/index.html`, 'utf8');
  const executable = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)]
    .filter(([, attrs]) => !/type="text\/plain"/.test(attrs ?? ''))
    .map(([, , body]) => body ?? '')
    .join('');
  if (/serviceWorker/.test(executable))
    fail('El destino single contiene código de service worker.');
  if (/rel="manifest"/.test(html)) fail('El destino single enlaza un manifest.');
  console.log('✓ single sin service worker ni manifest');
} else if (target === 'pwa') {
  const dir = `${root}dist-pwa/`;
  for (const f of ['index.html', 'sw.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png']) {
    if (!existsSync(dir + f)) fail(`Falta dist-pwa/${f}`);
  }
  const html = readFileSync(`${dir}index.html`, 'utf8');
  if (!html.includes('rel="manifest"')) fail('index.html no enlaza el manifest.');
  const manifest = JSON.parse(readFileSync(`${dir}manifest.webmanifest`, 'utf8')) as {
    icons: { sizes: string }[];
    start_url: string;
    display: string;
  };
  const sizes = manifest.icons.map((i) => i.sizes);
  if (!sizes.includes('192x192') || !sizes.includes('512x512')) fail('Faltan íconos 192/512.');
  if (manifest.display !== 'standalone') fail('El manifest no es standalone.');
  const sw = readFileSync(`${dir}sw.js`, 'utf8');
  const chunks = readdirSync(`${dir}assets`).filter((f) => f.endsWith('.js'));
  const missing = ['./index.html', ...chunks.map((c) => `./assets/${c}`)].filter(
    (u) => !sw.includes(JSON.stringify(u)),
  );
  if (missing.length) fail(`sw.js no precarga: ${missing.join(', ')}`);
  console.log(`✓ pwa: manifest, íconos y sw.js (${chunks.length} chunks JS precargados)`);
} else {
  fail('Uso: tsx scripts/check-targets.ts single|pwa');
}
