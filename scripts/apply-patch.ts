// pnpm apply-patch <wfPatch.json> [--dry-run] [--force]
// Integrates a wfPatch exported by ?dev=1 into the floor file named by "file"
// (ESQUEMA_DATOS.md §8, REGLAS §7.4), reports cross references and then runs pnpm validate.
//   --dry-run  shows what would change, writes nothing
//   --force    integrates even if baseDatasetVersion differs from the current datasetVersion
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as prettier from 'prettier';
import { IssueList } from './lib/issues';
import { loadSourceBundle } from './lib/load';
import { planPatch } from './lib/patch-plan';

const root = fileURLToPath(new URL('..', import.meta.url));
const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const force = args.includes('--force');
const input = args.find((a) => !a.startsWith('--'));

if (!input) {
  console.log('Uso: pnpm apply-patch <archivo.json> [--dry-run] [--force]');
  process.exit(1);
}

let json: unknown;
try {
  json = JSON.parse(readFileSync(resolve(process.cwd(), input), 'utf8'));
} catch (e) {
  console.log(`✗ No se pudo leer ${input}: ${(e as Error).message}`);
  process.exit(1);
}

const loadIssues = new IssueList();
const { bundle } = loadSourceBundle(root, loadIssues);
if (!bundle || loadIssues.errors.length) {
  console.log('✗ data/ no carga; corrige primero los errores de pnpm validate.');
  process.exit(1);
}

const plan = planPatch(bundle, json);
if (!plan.ok || !plan.patch || !plan.result) {
  console.log('✗ Parche rechazado:');
  plan.errors.forEach((e) => console.log(`  - ${e}`));
  process.exit(1);
}

const { patch, result } = plan;
console.log(`wfPatch → ${patch.file}`);
if (patch.note) console.log(`  Nota: ${patch.note}`);
console.log(
  `  ${result.added} agregado(s) · ${result.replaced} reemplazado(s) · ${result.removed} eliminado(s)`,
);
plan.notes.forEach((n) => console.log(`  · ${n}`));

const refs = [...plan.externalRefs, ...plan.dangling];
if (refs.length) {
  console.log('⚠ Referencias por corregir explícitamente (no se borran solas, §8):');
  refs.forEach((r) => console.log(`  - ${r.id} ← ${r.where} (${r.file})`));
}
const errors = plan.issues?.errors ?? [];
if (errors.length) {
  console.log(`⚠ El resultado tendría ${errors.length} error(es) del validador:`);
  errors.forEach((i) => console.log(`  ${i.code} ${i.file}: ${i.message}`));
}

if (plan.versionMismatch && !force) {
  console.log('✗ No se escribió nada: vuelve a ejecutar con --force si confirmas la integración.');
  process.exit(2);
}
if (dryRun) {
  console.log('(--dry-run: no se escribió nada)');
  process.exit(errors.length ? 1 : 0);
}

const target = join(root, patch.file);
const text = JSON.stringify(result.floor, null, 2);
const options = (await prettier.resolveConfig(target)) ?? {};
writeFileSync(target, await prettier.format(text, { ...options, filepath: target }), 'utf8');
console.log(`✓ Escrito ${patch.file}. Ejecutando pnpm validate…\n`);

const run = spawnSync('pnpm', ['validate'], {
  cwd: root,
  stdio: 'inherit',
  shell: process.platform === 'win32',
});
process.exit(run.status ?? 1);
