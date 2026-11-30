// Test helpers: load the real data/ once and hand out deep copies to mutate.
import { fileURLToPath } from 'node:url';
import type { FloorFile, SourceBundle, BuildingFile } from '../../src/core/dataset/index';
import { IssueList, type IssueCode } from '../../scripts/lib/issues';
import { loadSourceBundle } from '../../scripts/lib/load';
import { validateBundle } from '../../scripts/lib/validate-bundle';

export const ROOT = fileURLToPath(new URL('../..', import.meta.url));

let cached: SourceBundle | null = null;

export function realBundle(): SourceBundle {
  if (!cached) {
    const issues = new IssueList();
    const { bundle } = loadSourceBundle(ROOT, issues);
    if (!bundle || issues.errors.length) {
      throw new Error(`data/ no carga: ${JSON.stringify(issues.errors)}`);
    }
    cached = bundle;
  }
  return structuredClone(cached);
}

export function codesOf(bundle: SourceBundle): IssueCode[] {
  return validateBundle(bundle).issues.items.map((i) => i.code);
}

export function building(b: SourceBundle, id: string): BuildingFile {
  for (const s of b.sites) for (const x of s.buildings) if (x.data.id === id) return x.data;
  throw new Error(`Bloque ${id} no encontrado`);
}

export function floor(b: SourceBundle, id: string): FloorFile {
  for (const s of b.sites)
    for (const x of s.buildings) for (const f of x.floors) if (f.data.id === id) return f.data;
  throw new Error(`Piso ${id} no encontrado`);
}

/**
 * Variant of the tunnel case WITH an alternate step-free access to the Teatro/parking
 * sector of Sede 1 (vehicular entrance from the street). The real data/ keeps the case
 * WITHOUT it until S2 is confirmed (D-20).
 */
export function withAlternateTunnelAccess(b: SourceBundle): SourceBundle {
  const p1 = floor(b, 's1.a.p1');
  p1.nodes.push({
    id: 's1.a.p1.n030',
    kind: 'entrance',
    at: [28, 44],
    zone: 'Sector Teatro y parqueadero',
    landmark: 'Entrada vehicular del parqueadero',
  });
  p1.edges.push({ a: 's1.a.p1.n030', b: 's1.a.p1.n026' });
  b.exterior.data.nodes.push({ id: 'ext.n007', at: [68, 92], landmark: 'Acceso vehicular Sede 1' });
  b.exterior.data.edges.push(
    { a: 'ext.n003', b: 'ext.n007', kind: 'sidewalk' },
    { a: 'ext.n007', b: 's1.a.p1.n030', kind: 'path' },
  );
  return b;
}
