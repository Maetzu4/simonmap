// Integration plan of a wfPatch (scripts/lib/patch-plan.ts): schema, target file, base
// version, cross references and the validator on the result. No disk writes.
import { describe, expect, it } from 'vitest';
import { planPatch } from '../../scripts/lib/patch-plan';
import { realBundle } from '../helpers/bundle';

const P2 = 'data/sites/s1/buildings/a/floors/p2.json';
const version = (): string => realBundle().config.data.datasetVersion;
const patch = (ops: object, extra: object = {}): object => ({
  wfPatch: 1,
  file: P2,
  baseDatasetVersion: version(),
  ops,
  ...extra,
});

describe('planPatch', () => {
  it('integra un parche válido y el resultado pasa el validador', () => {
    const plan = planPatch(
      realBundle(),
      patch({
        upsertNodes: [
          { id: 's1.a.p2.n003', kind: 'path', at: [26, 10] },
          { id: 's1.a.p2.n020', kind: 'path', at: [32, 10] },
        ],
        upsertEdges: [
          { a: 's1.a.p2.n003', b: 's1.a.p2.n020' },
          { a: 's1.a.p2.n020', b: 's1.a.p2.n001' },
        ],
      }),
    );
    expect(plan.ok).toBe(true);
    expect(plan.versionMismatch).toBe(false);
    expect(plan.issues?.errors).toEqual([]);
    expect(plan.result?.added).toBe(3);
    expect(plan.externalRefs).toEqual([]);
  });

  it('rechaza lo que no cumple schemas/patch.schema.json', () => {
    const cases: object[] = [
      { ...patch({}), wfPatch: 2 },
      patch({}, { file: 'data/config.json' }),
      patch({ upsertNodes: [{ id: 's1.a.p2.n050', kind: 'hall', at: [1, 1] }] }),
      patch({ moveNodes: [] }),
      { wfPatch: 1, file: P2, ops: {} },
    ];
    for (const c of cases) {
      const plan = planPatch(realBundle(), c);
      expect(plan.ok).toBe(false);
      expect(plan.errors[0]).toMatch(/^Esquema/);
    }
  });

  it('rechaza un archivo inexistente o IDs de otro piso', () => {
    const missing = planPatch(
      realBundle(),
      patch({}, { file: 'data/sites/s1/buildings/a/floors/p9.json' }),
    );
    expect(missing.ok).toBe(false);
    const foreign = planPatch(
      realBundle(),
      patch({ upsertNodes: [{ id: 's1.a.p3.n050', kind: 'path', at: [1, 1] }] }),
    );
    expect(foreign.ok).toBe(false);
    expect(foreign.errors[0]).toContain('s1.a.p3.n050');
  });

  it('señala una versión base distinta (REGLAS §7.4)', () => {
    const plan = planPatch(realBundle(), patch({}, { baseDatasetVersion: '0.0.1' }));
    expect(plan.ok).toBe(true);
    expect(plan.versionMismatch).toBe(true);
    expect(plan.notes.join(' ')).toContain('--force');
  });

  it('borrar un nodo referenciado desde otros archivos: se reporta y el validador da E004', () => {
    const plan = planPatch(realBundle(), patch({ removeNodes: ['s1.a.p2.n001'] }));
    expect(plan.ok).toBe(true);
    expect(plan.result?.cascadedEdges.length).toBeGreaterThan(0);
    expect(plan.externalRefs.map((r) => r.where)).toContain('parada del conector s1.a.elv1');
    expect(plan.issues?.errors.some((i) => i.code === 'E004')).toBe(true);
    // The connector is still there: nothing was deleted silently.
    const a = plan.bundle?.sites[0]?.buildings.find((b) => b.data.id === 's1.a');
    expect(a?.data.connectors[0]?.stops).toContain('s1.a.p2.n001');
  });

  it('borrar el nodo de un POI deja la referencia interna a la vista', () => {
    const plan = planPatch(realBundle(), patch({ removeNodes: ['s1.a.p2.n010'] }));
    expect(plan.dangling.map((r) => r.where)).toContain('nodo del POI s1.a.p2.poi-a201');
  });
});
