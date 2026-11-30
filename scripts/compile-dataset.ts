// pnpm compile — merges data/ into dist-data/dataset.json (+ content hash). ESQUEMA_DATOS.md §7.
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compileDataset } from '../src/core/dataset/index';
import { IssueList } from './lib/issues';
import { loadSourceBundle } from './lib/load';
import { validateBundle } from './lib/validate-bundle';

const root = fileURLToPath(new URL('..', import.meta.url));
const issues = new IssueList();
const { bundle } = loadSourceBundle(root, issues);
if (bundle) validateBundle(bundle, issues);
if (!bundle || issues.errors.length > 0) {
  console.error(`✗ No se compila: ${issues.errors.length} error(es). Ejecuta pnpm validate.`);
  process.exit(1);
}

const sha256 = (s: string): string => createHash('sha256').update(s).digest('hex');
const builtAt = process.env.SOURCE_DATE_EPOCH
  ? new Date(Number(process.env.SOURCE_DATE_EPOCH) * 1000).toISOString()
  : new Date().toISOString();
const dataset = compileDataset(bundle, { builtAt, hash: sha256 });

const outDir = join(root, 'dist-data');
mkdirSync(outDir, { recursive: true });
const json = JSON.stringify(dataset);
writeFileSync(join(outDir, 'dataset.json'), json, 'utf8');
writeFileSync(
  join(outDir, 'dataset.meta.json'),
  JSON.stringify({ ...dataset.meta, bytes: Buffer.byteLength(json) }, null, 2),
  'utf8',
);
console.log(
  `✓ dist-data/dataset.json · datos ${dataset.meta.datasetVersion} · ${dataset.nodes.length} nodos · ` +
    `${dataset.edges.length} aristas · ${dataset.pois.length} POIs · ` +
    `${(Buffer.byteLength(json) / 1024).toFixed(1)} KB · hash ${dataset.meta.contentHash.slice(0, 12)}`,
);
