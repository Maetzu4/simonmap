// Verifies the single-file build stays under its budget (ARQUITECTURA.md §13.2: ≤ 4,5 MB), so it
// loads fast on the reference phone when published as a Claude artifact (D-24).
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { readFileSync } from 'node:fs';

const LIMIT_BYTES = 4.5 * 1024 * 1024;
const dist = fileURLToPath(new URL('../dist/', import.meta.url));
const files = readdirSync(dist);
const extra = files.filter((f) => f !== 'index.html');
const html = join(dist, 'index.html');
const size = statSync(html).size;
const gz = gzipSync(readFileSync(html)).length;

console.log(
  `dist/index.html: ${(size / 1024).toFixed(1)} KB (gzip ${(gz / 1024).toFixed(1)} KB) · tope ${(LIMIT_BYTES / 1024 / 1024).toFixed(1)} MB`,
);
if (extra.length) {
  console.error(`✗ El destino single debe producir un único archivo; sobran: ${extra.join(', ')}`);
  process.exit(1);
}
if (size > LIMIT_BYTES) {
  console.error('✗ El build supera el tope de 4,5 MB.');
  process.exit(1);
}
console.log('✓ build:single dentro del tope');
