// Verifies that dev/ is not in the main bundle (REGLAS §1.5, D-29):
// - every executable <script> of dist/index.html is free of dev/ code;
// - dev/ travels only inside the inert <script type="text/plain" id="wf-dev-src">.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const html = readFileSync(`${root}dist/index.html`, 'utf8');

// Strings that only exist in dev/ (panel texts and exported names).
const MARKERS = ['Herramienta de mapeo', 'Calibración del plano', 'wfpatch-', 'simonmap-dev'];

const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
const executable = scripts.filter(([, attrs]) => !/type="text\/plain"/.test(attrs ?? ''));
const payload = scripts.find(([, attrs]) => /id="wf-dev-src"/.test(attrs ?? ''));

const leaks = MARKERS.filter((m) => executable.some(([, , body]) => body?.includes(m)));
let ok = true;
if (leaks.length) {
  console.log(`✗ El bundle principal contiene código de dev/: ${leaks.join(', ')}`);
  ok = false;
}
if (!payload || !MARKERS.every((m) => payload[2]?.includes(m))) {
  console.log('✗ Falta el bloque inerte de dev/ (id="wf-dev-src") o está incompleto.');
  ok = false;
}
if (!ok) process.exit(1);
const kb = (s: string): string => (Buffer.byteLength(s) / 1024).toFixed(1);
const mainJs = executable.map(([, , b]) => b ?? '').join('');
console.log(
  `✓ dev/ fuera del bundle principal (JS principal ${kb(mainJs)} KB · dev/ inerte ${kb(payload?.[2] ?? '')} KB)`,
);
