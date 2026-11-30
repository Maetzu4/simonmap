// pnpm validate — checks data/ against schemas/ and ESQUEMA_DATOS.md §9.
// Errors (E) exit with code 1; warnings (W) are printed but do not block.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { IssueList, RULE_TITLES, type Issue } from './lib/issues';
import { loadSourceBundle } from './lib/load';
import { renderAccessibilityReport } from './lib/report';
import { validateBundle } from './lib/validate-bundle';

const root = fileURLToPath(new URL('..', import.meta.url));
const issues = new IssueList();
const { bundle, fileCount } = loadSourceBundle(root, issues);

const print = (i: Issue): void => console.log(`  ${i.code} ${i.file}\n       ${i.message}`);

if (!bundle || issues.errors.length > 0) {
  console.log(`✗ ${issues.errors.length} error(es) de carga o esquema en ${fileCount} archivos:`);
  issues.errors.forEach(print);
  console.log('  (Las reglas semánticas se ejecutan cuando no hay errores E001.)');
  process.exit(1);
}

const { reach } = validateBundle(bundle, issues);
const outDir = join(root, 'dist-data');
mkdirSync(outDir, { recursive: true });
const report = renderAccessibilityReport(reach, {
  datasetVersion: bundle.config.data.datasetVersion,
  generatedAt: new Date().toISOString(),
  issues: issues.items,
});
writeFileSync(join(outDir, 'reporte-accesibilidad.md'), report, 'utf8');
writeFileSync(
  join(outDir, 'validation.json'),
  JSON.stringify(
    {
      datasetVersion: bundle.config.data.datasetVersion,
      files: fileCount,
      errors: issues.errors.length,
      warnings: issues.warnings.length,
      byCode: Object.fromEntries(
        Object.keys(RULE_TITLES).map((c) => [c, issues.items.filter((i) => i.code === c).length]),
      ),
      poisTotal: reach.pois.length,
      poisAccessible: reach.pois.filter((p) => p.status === 'accessible').length,
      poisAssistance: reach.pois.filter((p) => p.status !== 'accessible').length,
      assistance: reach.pois
        .filter((p) => p.status !== 'accessible')
        .map((p) => ({
          name: p.code ? `${p.name} (${p.code})` : p.name,
          path: `${p.site} · ${p.building} · ${p.floor}`,
          support: p.fallbackLabel ?? null,
          reasons: p.reasons,
        })),
      warningList: issues.warnings.map((w) => ({ code: w.code, message: w.message })),
    },
    null,
    2,
  ),
  'utf8',
);

const { errors, warnings } = issues;
console.log(`Datos ${bundle.config.data.datasetVersion} · ${fileCount} archivos`);
if (warnings.length) {
  console.log(`⚠ ${warnings.length} advertencia(s):`);
  warnings.forEach(print);
}
const assist = reach.pois.filter((p) => p.status !== 'accessible').length;
console.log(
  `Reporte: dist-data/reporte-accesibilidad.md (${reach.pois.length} destinos, ${assist} requieren asistencia)`,
);
if (errors.length) {
  console.log(`✗ ${errors.length} error(es):`);
  errors.forEach(print);
  process.exit(1);
}
console.log('✓ pnpm validate: 0 errores');
