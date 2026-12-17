// Embeds dist-dev/dev.js in dist/index.html as <script type="text/plain" id="wf-dev-src"> (D-29).
// The browser never runs it by itself: app/dev-loader.ts turns it into code only when the dev
// tools are enabled (?dev=1, #dev=1 or 7 taps on the version; never in embed mode).
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const htmlPath = `${root}dist/index.html`;
const dev = readFileSync(`${root}dist-dev/dev.js`, 'utf8').trim();

// Script elements end at the first "</script": the payload must not contain it.
if (/<\/script/i.test(dev)) {
  console.log('✗ dist-dev/dev.js contiene "</script": no se puede embeber sin romper el HTML.');
  process.exit(1);
}

const html = readFileSync(htmlPath, 'utf8');
if (html.includes('id="wf-dev-src"')) {
  console.log('✗ dist/index.html ya tiene el bloque de dev/.');
  process.exit(1);
}
const block = `<script type="text/plain" id="wf-dev-src">${dev}</script>`;
const at = html.lastIndexOf('</body>');
const out = at >= 0 ? `${html.slice(0, at)}${block}\n${html.slice(at)}` : `${html}${block}`;
writeFileSync(htmlPath, out, 'utf8');
console.log(`✓ dev/ embebido como texto inerte (${(dev.length / 1024).toFixed(1)} KB)`);
