// wfPatch core (ESQUEMA_DATOS.md §8): apply, diff, cascade and reference checks.
import { describe, expect, it } from 'vitest';
import {
  applyFloorPatch,
  danglingInFloor,
  diffFloor,
  edgeKey,
  findExternalRefs,
  floorFilePath,
  floorIdOfPath,
  foreignIds,
  isEmptyPatch,
  removedIds,
  type FloorFile,
} from '../../src/core/dataset/index';
import { floor, realBundle } from '../helpers/bundle';

const P2 = 'data/sites/s1/buildings/a/floors/p2.json';
const base = (): FloorFile => floor(realBundle(), 's1.a.p2');

describe('rutas de archivo', () => {
  it('convierte piso ↔ archivo', () => {
    expect(floorFilePath('s1.a.p2')).toBe(P2);
    expect(floorIdOfPath(P2)).toBe('s1.a.p2');
    expect(floorIdOfPath('data/config.json')).toBeNull();
  });
  it('identifica la arista sin importar el orden', () => {
    expect(edgeKey('x.b', 'x.a')).toBe(edgeKey('x.a', 'x.b'));
  });
});

describe('applyFloorPatch', () => {
  it('upsert por ID: reemplaza el objeto completo o lo agrega, sin mutar la entrada', () => {
    const f = base();
    const before = JSON.stringify(f);
    const r = applyFloorPatch(f, {
      upsertNodes: [
        { id: 's1.a.p2.n003', kind: 'door', at: [26, 11] },
        { id: 's1.a.p2.n020', kind: 'path', at: [30, 10], zone: 'Sector salones' },
      ],
    });
    expect(JSON.stringify(f)).toBe(before);
    const n3 = r.floor.nodes.find((n) => n.id === 's1.a.p2.n003');
    expect(n3).toEqual({ id: 's1.a.p2.n003', kind: 'door', at: [26, 11] });
    expect(r.floor.nodes.at(-1)?.id).toBe('s1.a.p2.n020');
    expect(r.added).toBe(1);
    expect(r.replaced).toBe(1);
  });

  it('aristas por par {a,b} en cualquier orden', () => {
    const r = applyFloorPatch(base(), {
      upsertEdges: [{ a: 's1.a.p2.n002', b: 's1.a.p2.n001', steps: 2 }],
      removeEdges: [{ a: 's1.a.p2.n011', b: 's1.a.p2.n003' }],
    });
    const keys = r.floor.edges.map((e) => edgeKey(e.a, e.b));
    expect(keys.filter((k) => k === edgeKey('s1.a.p2.n001', 's1.a.p2.n002'))).toHaveLength(1);
    expect(r.floor.edges.find((e) => e.steps === 2)).toBeDefined();
    expect(keys).not.toContain(edgeKey('s1.a.p2.n003', 's1.a.p2.n011'));
  });

  it('eliminar un nodo elimina sus aristas en ese archivo y nada más', () => {
    const r = applyFloorPatch(base(), { removeNodes: ['s1.a.p2.n003'] });
    expect(r.floor.nodes.some((n) => n.id === 's1.a.p2.n003')).toBe(false);
    // n003 is a corridor junction: two corridor neighbours plus the doors of A203 and A206.
    expect(r.cascadedEdges).toHaveLength(4);
    expect(r.floor.edges.every((e) => e.a !== 's1.a.p2.n003' && e.b !== 's1.a.p2.n003')).toBe(true);
    // The POIs that hang from the removed node stay: the validator reports them.
    expect(r.floor.pois).toHaveLength(base().pois.length);
    expect(danglingInFloor(r.floor, P2)).toEqual([]);
  });

  it('setPlan acepta null y un plano calibrado', () => {
    const plan = {
      src: 'assets/plans/s1/a/p2.svg',
      calibration: {
        points: [
          { uv: [0, 0] as [number, number], m: [0, 45] as [number, number] },
          { uv: [1, 0] as [number, number], m: [50, 45] as [number, number] },
          { uv: [0, 1] as [number, number], m: [0, 0] as [number, number] },
        ],
      },
    };
    expect(applyFloorPatch(base(), { setPlan: plan }).floor.plan).toEqual(plan);
    expect(applyFloorPatch(base(), { setPlan: null }).floor.plan).toBeNull();
  });
});

describe('diffFloor', () => {
  it('sin cambios → paquete vacío', () => {
    expect(isEmptyPatch(diffFloor(base(), base()))).toBe(true);
  });

  it('ida y vuelta: apply(base, diff(base, work)) ≡ work', () => {
    const b = base();
    const w = base();
    w.nodes[0] = { ...w.nodes[0]!, at: [41.5, 10.25] };
    w.nodes = w.nodes.filter((n) => n.id !== 's1.a.p2.n012');
    const toDoor = b.edges.find((e) => e.b === 's1.a.p2.n004')!;
    w.edges = w.edges.filter((e) => e.b !== 's1.a.p2.n012' && e.b !== 's1.a.p2.n004');
    w.nodes.push({ id: 's1.a.p2.n013', kind: 'anchor', at: [44, 5] });
    w.edges.push({ a: 's1.a.p2.n013', b: 's1.a.p2.n001' });
    w.areas.push({
      id: 's1.a.p2.ar-bano',
      kind: 'restroom',
      polygon: [
        [1, 1],
        [4, 1],
        [4, 3],
      ],
    });
    const ops = diffFloor(b, w);
    expect(ops.removeNodes).toEqual(['s1.a.p2.n012']);
    // The edge to n012 is implicit (cascade); the one to n004 is explicit.
    expect(ops.removeEdges).toEqual([{ a: toDoor.a, b: 's1.a.p2.n004' }]);
    expect(ops.upsertNodes?.map((n) => n.id)).toEqual(['s1.a.p2.n001', 's1.a.p2.n013']);
    const got = applyFloorPatch(b, ops).floor;
    const sortById = <T extends { id: string }>(l: T[]): string[] => l.map((x) => x.id).sort();
    expect(sortById(got.nodes)).toEqual(sortById(w.nodes));
    expect(got.edges.map((e) => edgeKey(e.a, e.b)).sort()).toEqual(
      w.edges.map((e) => edgeKey(e.a, e.b)).sort(),
    );
    expect(got.areas).toEqual(w.areas);
  });

  it('una arista con los extremos invertidos y las mismas propiedades no cambia', () => {
    const w = base();
    w.edges = w.edges.map((e) => ({ ...e, a: e.b, b: e.a }));
    expect(isEmptyPatch(diffFloor(base(), w))).toBe(true);
  });
});

describe('referencias cruzadas', () => {
  it('detecta IDs ajenos al piso del paquete', () => {
    expect(
      foreignIds('s1.a.p2', {
        upsertNodes: [{ id: 's1.a.p3.n001', kind: 'path', at: [0, 0] }],
        upsertEdges: [{ a: 's1.a.p2.n001', b: 's1.c.p2.n001' }],
      }),
    ).toEqual(['s1.a.p3.n001', 's1.c.p2.n001']);
  });

  it('reporta (sin borrar) conectores, pasarelas y otros pisos que apuntan al nodo', () => {
    const b = realBundle();
    const refs = findExternalRefs(
      b,
      P2,
      removedIds({ removeNodes: ['s1.a.p2.n001', 's1.a.p2.n004'] }),
    );
    const where = refs.map((r) => r.where);
    expect(where).toContain('parada del conector s1.a.elv1');
    expect(where).toContain('pasarela s1.lk-a-c-p2');
    // Nothing inside the patched file itself is listed as external.
    expect(refs.every((r) => r.file !== P2)).toBe(true);
  });

  it('referencias internas colgantes tras quitar un POI o un área', () => {
    const r = applyFloorPatch(base(), { removeAreas: ['s1.a.p2.ar-a201'] });
    expect(danglingInFloor(r.floor, P2)).toEqual([
      { id: 's1.a.p2.ar-a201', file: P2, where: 'área del POI s1.a.p2.poi-a201' },
    ]);
  });
});
