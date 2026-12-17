// Plans the integration of a wfPatch (ESQUEMA_DATOS.md §8, REGLAS §7.4) over an in-memory
// SourceBundle: schema, target file, foreign IDs, base version, application, references and
// the full validator on the result. No file system access (the CLI and the tests share it).
import {
  applyFloorPatch,
  danglingInFloor,
  findExternalRefs,
  floorIdOfPath,
  foreignIds,
  isEmptyPatch,
  removedIds,
  type FloorFile,
  type IdReference,
  type PatchResult,
  type SourceBundle,
  type WfPatch,
} from '../../src/core/dataset/index';
import { IssueList } from './issues';
import { checkSchema } from './schema-check';
import { validateBundle } from './validate-bundle';

export interface PatchPlan {
  /** False when the package cannot be integrated (nothing must be written). */
  ok: boolean;
  errors: string[];
  notes: string[];
  /** baseDatasetVersion differs from config.datasetVersion (REGLAS §7.4: confirm first). */
  versionMismatch: boolean;
  patch: WfPatch | null;
  result: PatchResult | null;
  /** Bundle with the patched floor in place (to validate or write). */
  bundle: SourceBundle | null;
  /** References from other files to removed IDs: reported, never deleted. */
  externalRefs: IdReference[];
  /** References inside the patched file that no longer resolve. */
  dangling: IdReference[];
  /** Validator issues on the patched bundle (null when it was not reached). */
  issues: IssueList | null;
}

function emptyPlan(errors: string[]): PatchPlan {
  return {
    ok: false,
    errors,
    notes: [],
    versionMismatch: false,
    patch: null,
    result: null,
    bundle: null,
    externalRefs: [],
    dangling: [],
    issues: null,
  };
}

function findFloor(bundle: SourceBundle, file: string): { data: FloorFile } | null {
  for (const s of bundle.sites)
    for (const b of s.buildings) for (const f of b.floors) if (f.path === file) return f;
  return null;
}

export function planPatch(source: SourceBundle, json: unknown): PatchPlan {
  const schemaIssues = new IssueList();
  if (!checkSchema('patch', json, 'wfPatch', schemaIssues)) {
    return emptyPlan(schemaIssues.errors.map((i) => `Esquema: ${i.message}`));
  }
  const patch = json as WfPatch;
  const floorId = floorIdOfPath(patch.file);
  const bundle = structuredClone(source);
  const target = findFloor(bundle, patch.file);
  if (!floorId || !target) return emptyPlan([`El archivo destino ${patch.file} no existe.`]);
  if (target.data.id !== floorId) {
    return emptyPlan([`${patch.file} contiene el piso ${target.data.id}, no ${floorId}.`]);
  }
  const foreign = foreignIds(floorId, patch.ops);
  if (foreign.length) {
    return emptyPlan([
      `Un paquete toca un solo archivo: estos IDs no son de ${floorId}: ${foreign.join(', ')}.`,
    ]);
  }

  const plan = emptyPlan([]);
  plan.patch = patch;
  plan.versionMismatch = patch.baseDatasetVersion !== bundle.config.data.datasetVersion;
  if (plan.versionMismatch) {
    plan.notes.push(
      `El parche parte de los datos ${patch.baseDatasetVersion} y la versión actual es ` +
        `${bundle.config.data.datasetVersion}: confirma antes de integrar (--force).`,
    );
  }
  if (isEmptyPatch(patch.ops)) plan.notes.push('El paquete no contiene operaciones.');

  const result = applyFloorPatch(target.data, patch.ops);
  const floorIssues = new IssueList();
  if (!checkSchema('floor', result.floor, patch.file, floorIssues)) {
    plan.errors.push(...floorIssues.errors.map((i) => `Resultado: ${i.message}`));
    return plan;
  }
  target.data = result.floor;
  plan.result = result;
  plan.bundle = bundle;
  plan.externalRefs = findExternalRefs(bundle, patch.file, removedIds(patch.ops));
  plan.dangling = danglingInFloor(result.floor, patch.file);
  plan.issues = validateBundle(bundle).issues;
  if (result.cascadedEdges.length) {
    plan.notes.push(
      `Aristas eliminadas con sus nodos: ${result.cascadedEdges.map((e) => `${e.a}–${e.b}`).join(', ')}.`,
    );
  }
  plan.ok = true;
  return plan;
}
