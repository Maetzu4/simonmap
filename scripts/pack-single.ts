// pnpm pack:qwestar — wraps dist/index.html into dist-pack/wayfinder.packed.html: one HTML that
// carries the build gzip-compressed (base64) and expands it in the browser with
// DecompressionStream. No network requests. Used only when the upload to Qwestar has to go
// through the MCP channel (D-22); the content is byte-for-byte the single build.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const root = fileURLToPath(new URL('..', import.meta.url));
const html = readFileSync(`${root}dist/index.html`);
const payload = gzipSync(html, { level: 9 }).toString('base64');
const sha = createHash('sha256').update(html).digest('hex');

const packed = `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>WayFinder Unisimón</title>
</head>
<body>
<p id="wf-boot" style="font:16px system-ui;padding:24px">Cargando WayFinder Unisimón…</p>
<script>
(async function () {
  var P = "${payload}";
  try {
    var bin = atob(P), bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    var stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
    var page = await new Response(stream).text();
    document.open();
    document.write(page);
    document.close();
  } catch (e) {
    document.getElementById("wf-boot").textContent =
      "No se pudo abrir WayFinder Unisimón en este navegador (" + e + ").";
  }
})();
</script>
</body>
</html>
`;

mkdirSync(`${root}dist-pack`, { recursive: true });
writeFileSync(`${root}dist-pack/wayfinder.packed.html`, packed);
console.log(
  `✓ dist-pack/wayfinder.packed.html · ${(packed.length / 1024).toFixed(1)} KB · ` +
    `contiene dist/index.html (${(html.length / 1024).toFixed(1)} KB, sha256 ${sha.slice(0, 12)})`,
);
