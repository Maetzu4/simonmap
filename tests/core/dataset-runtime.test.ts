// core/dataset at runtime (load + indexes) and the geo frame chain.
import { describe, expect, it } from 'vitest';
import {
  DatasetLoadError,
  buildingToGeo,
  buildingToImage,
  calibratePlan,
  geoToBuilding,
  imageToBuilding,
  loadDataset,
  nodePath,
  type Vec2,
} from '../../src/core/index';
import { runtimeOf } from '../helpers/runtime';

const { index } = runtimeOf();

describe('loadDataset', () => {
  it('rechaza formas inválidas con DatasetLoadError', () => {
    expect(() => loadDataset(null)).toThrow(DatasetLoadError);
    expect(() => loadDataset({ meta: { schemaVersion: 2 } })).toThrow(/schemaVersion 2/);
    const ok = JSON.parse(JSON.stringify(index.dataset)) as Record<string, unknown>;
    expect(() => loadDataset({ ...ok, nodes: 'x' })).toThrow(/"nodes" debe ser una lista/);
    expect(loadDataset(ok).meta.datasetVersion).toBe('0.1.0');
  });
});

describe('índices', () => {
  it('por ID, bloque, piso, categoría y letra', () => {
    expect(index.buildingsByLetter.get('B')?.id).toBe('s2.b');
    expect(index.poisByCode.get('A204')?.id).toBe('s1.a.p2.poi-a204');
    expect(index.poisByCategory.get('sala-profesores')).toHaveLength(2);
    expect(index.poisByFloor.get('s1.a.p1')?.map((p) => p.name)).toContain('Teatro');
    expect(index.floorsByBuilding.get('s1.a')?.map((f) => f.label)).toEqual([
      'Piso 1',
      'Piso 2',
      'Piso 3',
      'Azotea',
    ]);
    expect(index.floorByLevel.get('s2.b#4')?.id).toBe('s2.b.p4');
    expect(index.connectors.get('s1.a.elv1')?.buildingId).toBe('s1.a');
    expect(nodePath(index, 's1.a.p1.n021')).toBe('Sede 1 · Bloque A · Piso 1');
    expect(nodePath(index, 'ext.n001')).toBe('Exterior');
  });
});

describe('cadena de marcos GEO → SITE → BUILDING → IMAGEN', () => {
  const origin = { lat: 10.9935, lon: -74.7905 };
  const t = { origin: [100, 40] as Vec2, rotationDeg: -8 };
  const truth = (uv: Vec2): Vec2 => [uv[0] * 30, (1 - uv[1]) * 22];
  const cal = calibratePlan(
    [
      [0.1, 0.1],
      [0.9, 0.15],
      [0.5, 0.9],
      [0.2, 0.7],
    ].map((uv) => ({ uv: uv as Vec2, m: truth(uv as Vec2) })),
  );

  it('ida y vuelta GEO ↔ BUILDING', () => {
    const [lat, lon] = buildingToGeo([12.5, 7.25], origin, t);
    const back = geoToBuilding(lat, lon, origin, t);
    expect(back[0]).toBeCloseTo(12.5, 5);
    expect(back[1]).toBeCloseTo(7.25, 5);
  });

  it('ida y vuelta BUILDING ↔ IMAGEN con residuo ~0', () => {
    expect(cal).not.toBeNull();
    expect(cal!.maxResidualM).toBeLessThan(1e-9);
    const uv = buildingToImage([15, 11], cal!);
    const m = imageToBuilding(uv, cal!);
    expect(m[0]).toBeCloseTo(15, 9);
    expect(m[1]).toBeCloseTo(11, 9);
  });
});
