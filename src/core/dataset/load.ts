// Loads a compiled dataset.json (already parsed) into a typed Dataset. ARQUITECTURA.md §6.
// The full contract is enforced at build time by scripts/validate.ts; here we only check the
// shape the runtime relies on, so a broken or foreign file fails loudly instead of half-working.
import { DatasetLoadError } from '../errors';
import type { Dataset } from './compiled-types';

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const ARRAYS = ['sites', 'buildings', 'floors', 'nodes', 'edges', 'pois', 'search'] as const;

export function loadDataset(json: unknown): Dataset {
  if (!isObject(json)) throw new DatasetLoadError('El dataset no es un objeto JSON.');
  const meta = json.meta;
  if (!isObject(meta)) throw new DatasetLoadError('Falta "meta" en el dataset.');
  if (meta.schemaVersion !== 1) {
    throw new DatasetLoadError(`schemaVersion ${String(meta.schemaVersion)} no soportada.`);
  }
  if (typeof meta.datasetVersion !== 'string' || typeof meta.contentHash !== 'string') {
    throw new DatasetLoadError('"meta" incompleto: faltan datasetVersion o contentHash.');
  }
  if (!isObject(json.config) || !isObject(json.campus)) {
    throw new DatasetLoadError('Faltan "config" o "campus" en el dataset.');
  }
  for (const key of ARRAYS) {
    if (!Array.isArray(json[key])) throw new DatasetLoadError(`"${key}" debe ser una lista.`);
  }
  for (const n of json.nodes as unknown[]) {
    if (!isObject(n) || typeof n.id !== 'string' || typeof n.x !== 'number') {
      throw new DatasetLoadError('Nodo con forma inválida.');
    }
  }
  return json as unknown as Dataset;
}
