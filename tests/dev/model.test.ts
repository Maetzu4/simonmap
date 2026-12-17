// Pure helpers of the mapping tool (dev/model): draft edits, magnet and validation overlay,
// calibration with residuals, and the wfPatch export against schemas/patch.schema.json.
import { describe, expect, it } from 'vitest';
import { applyFloorPatch, type FloorFile } from '../../src/core/index';
import {
  calibrationStatus,
  fitImageToBox,
  MAX_RESIDUAL_M,
  planSrc,
  uvOf,
} from '../../src/dev/model/calibration';
import * as d from '../../src/dev/model/draft';
import {
  buildPatch,
  externallyLinked,
  externalRefsOf,
  patchJson,
} from '../../src/dev/model/export';
import { checkDraft, segmentInside, snapPoint } from '../../src/dev/model/geometry';
import { IssueList } from '../../scripts/lib/issues';
import { checkSchema } from '../../scripts/lib/schema-check';
import { building, floor, realBundle } from '../helpers/bundle';
import { runtimeOf } from '../helpers/runtime';

const P2 = 's1.a.p2';
const base = (): FloorFile => floor(realBundle(), P2);
/** Corridor node in front of the north stair (the stair landing is n002). */
const stairFoot = (): string => base().edges.find((e) => e.b === 's1.a.p2.n002')?.a ?? '?';
const footprintA = (): [number, number][] => building(realBundle(), 's1.a').footprint;

describe('dev/model · borrador', () => {
  it('los IDs nuevos nunca reciclan uno publicado ni uno del borrador', () => {
    const b = base(); // n001…n004, n010…n012 and the demo map's n100…n114
    expect(d.nextNodeId(P2, b.nodes)).toBe('s1.a.p2.n115');
    const w = d.removeNode(b, 's1.a.p2.n114');
    expect(d.nextNodeId(P2, b.nodes, w.nodes)).toBe('s1.a.p2.n115');
  });

  it('eliminar un nodo quita sus aristas; las aristas no se duplican ni se cierran en sí', () => {
    const b = base();
    const w = d.removeNode(b, 's1.a.p2.n001');
    expect(w.edges.some((e) => e.a === 's1.a.p2.n001' || e.b === 's1.a.p2.n001')).toBe(false);
    expect(b.nodes).toHaveLength(base().nodes.length); // input untouched
    expect(w.nodes).toHaveLength(base().nodes.length - 1);
    expect(d.addEdge(b, 's1.a.p2.n002', stairFoot())).toBe(b);
    expect(d.addEdge(b, 's1.a.p2.n002', 's1.a.p2.n002')).toBe(b);
    expect(d.addEdge(b, 's1.a.p2.n002', 's1.a.p2.n999')).toBe(b);
  });

  it('limpia campos vacíos y redondea a centímetros', () => {
    expect(
      d.cleanNode({ id: 'x.n1', kind: 'path', at: [1.234, 5.678], dz: 0, zone: ' ', landmark: '' }),
    ).toEqual({ id: 'x.n1', kind: 'path', at: [1.23, 5.68] });
    expect(d.cleanEdge({ a: 'x', b: 'y', steps: 0, slopePct: 0, oneway: false })).toEqual({
      a: 'x',
      b: 'y',
    });
  });
});

describe('dev/model · imán y superposición de validación', () => {
  it('cae sobre un nodo cercano o se alinea en x/y por separado', () => {
    const c: [number, number][] = [
      [10, 10],
      [20, 30],
    ];
    expect(snapPoint([10.3, 10.2], c, 0.5)).toMatchObject({ at: [10, 10], onto: true });
    const r = snapPoint([10.4, 29.7], c, 0.5);
    expect(r).toMatchObject({ at: [10, 30], onto: false, guideX: 10, guideY: 30 });
    expect(snapPoint([15, 15], c, 0.5).at).toEqual([15, 15]);
  });

  it('una arista que cruza el entrante del contorno en L sale del footprint (W007)', () => {
    const fp = footprintA(); // L: [0,0] [50,0] [50,20] [30,20] [30,45] [0,45]
    expect(segmentInside([10, 10], [40, 10], fp)).toBe(true);
    expect(segmentInside([25, 40], [45, 18], fp)).toBe(false);
  });

  it('marca huérfanos (sin contar conectores ni pasarelas), fuera de contorno y W008/W009', () => {
    const rt = runtimeOf();
    const linked = externallyLinked(rt.index.dataset, P2);
    expect(linked.has('s1.a.p2.n001')).toBe(true); // ascensor
    expect(linked.has('s1.a.p2.n004')).toBe(true); // pasarela
    let w = d.removeNode(base(), 's1.a.p2.n003');
    w = d.addNode(w, { id: 's1.a.p2.n020', kind: 'path', at: [45, 40] }); // in the L notch
    w = d.addNode(w, { id: 's1.a.p2.n021', kind: 'path', at: [20, 30], dz: 0.6 });
    w = d.addEdge(w, 's1.a.p2.n002', 's1.a.p2.n021');
    w = d.updateEdge(w, stairFoot(), 's1.a.p2.n002', { steps: 3 });
    const c = checkDraft(w, footprintA(), linked);
    // Without the corridor junction n003, the doors of A203 and A206 hang loose.
    const door = (slug: string): string =>
      base().pois.find((p) => p.id === `${P2}.poi-${slug}`)?.node ?? '?';
    expect(c.orphans.sort()).toEqual([door('a203'), door('a206'), 's1.a.p2.n020'].sort());
    expect(c.outsideNodes).toEqual(['s1.a.p2.n020']);
    expect(c.outsideEdges).toEqual(['s1.a.p2.n002|s1.a.p2.n021']);
    expect(c.stepsFlat).toEqual([`s1.a.p2.n002|${stairFoot()}`]); // sorted key
    expect(c.levelNoWay).toEqual(['s1.a.p2.n002|s1.a.p2.n021']);
    expect(checkDraft(base(), footprintA(), linked).orphans).toEqual([]);
  });

  it('lista quién más usa un nodo antes de borrarlo', () => {
    const refs = externalRefsOf(runtimeOf().index.dataset, 's1.a.p2.n001');
    expect(refs).toContain('conector s1.a.elv1');
  });
});

describe('dev/model · calibración', () => {
  const truth = (u: number, v: number): [number, number] => [5 + 40 * u, 45 - 30 * v];

  it('encaja la imagen en el contorno con su proporción y el norte arriba', () => {
    const t = fitImageToBox(200, 100, { minX: 0, minY: 0, maxX: 50, maxY: 45 });
    expect(uvOf(t, [0, 34.99])).toEqual([0, 0.0004]);
    expect(uvOf(t, [50, 10])).toEqual([1, 1]);
    expect(uvOf(t, [25, 44])).toBeNull(); // above the image band
  });

  it('error residual en vivo: exacto con 3 puntos, aviso si supera 0,5 m', () => {
    const pts = [
      [0.1, 0.1],
      [0.9, 0.2],
      [0.5, 0.9],
      [0.2, 0.7],
    ].map(([u, v]) => ({ uv: [u!, v!] as [number, number], m: truth(u!, v!) }));
    expect(calibrationStatus(pts.slice(0, 2)).reason).toBe('few');
    const ok = calibrationStatus(pts);
    expect(ok.maxResidualM).toBeLessThan(1e-9);
    expect(ok.warn).toBe(false);
    const noisy = pts.map((p, i) =>
      i === 3 ? { ...p, m: [p.m[0] + 2, p.m[1]] as [number, number] } : p,
    );
    const st = calibrationStatus(noisy);
    expect(st.maxResidualM).toBeGreaterThan(MAX_RESIDUAL_M);
    expect(st.warn).toBe(true);
    expect(st.residuals.indexOf(Math.max(...st.residuals))).toBe(3);
    const line = [0.1, 0.2, 0.3].map((u) => ({ uv: [u, u] as [number, number], m: truth(u, u) }));
    expect(calibrationStatus(line).reason).toBe('collinear');
  });

  it('el plano se guarda en assets/plans/{sede}/{bloque}/{piso}', () => {
    expect(planSrc(P2, 'Plano A2 final.SVG')).toBe('assets/plans/s1/a/p2.svg');
    expect(planSrc(P2, 'foto.jpeg')).toBe('assets/plans/s1/a/p2.jpg');
  });
});

describe('dev/model · exportación wfPatch', () => {
  it('genera un paquete mínimo que cumple el esquema y se integra', () => {
    const b = base();
    let w = d.updateNode(b, 's1.a.p2.n003', { at: [26.5, 10] });
    w = d.addNode(w, { id: 's1.a.p2.n013', kind: 'anchor', at: [40, 4] });
    w = d.addEdge(w, 's1.a.p2.n013', 's1.a.p2.n001');
    w = d.addArea(w, {
      id: 's1.a.p2.ar-bano',
      kind: 'restroom',
      polygon: [
        [36, 1],
        [42, 1],
        [42, 6],
        [36, 6],
      ],
    });
    const p = buildPatch({
      floorId: P2,
      base: b,
      work: w,
      baseDatasetVersion: '0.1.1',
      note: ' x ',
    });
    expect(p.file).toBe('data/sites/s1/buildings/a/floors/p2.json');
    expect(p.note).toBe('x');
    expect(p.author).toBeUndefined();
    expect(p.ops.upsertNodes?.map((n) => n.id)).toEqual(['s1.a.p2.n003', 's1.a.p2.n013']);
    expect(p.ops.removeNodes).toBeUndefined();
    const issues = new IssueList();
    expect(checkSchema('patch', JSON.parse(patchJson(p)), 'wfPatch', issues)).toBe(true);
    expect(applyFloorPatch(b, p.ops).floor.areas.at(-1)?.id).toBe('s1.a.p2.ar-bano');
  });
});
