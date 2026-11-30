// Each validator rule fires on a minimal mutation of the real dataset (ESQUEMA_DATOS.md §9).
import { describe, expect, it } from 'vitest';
import type { SourceBundle } from '../../src/core/dataset/index';
import { IssueList, type IssueCode } from '../../scripts/lib/issues';
import { checkSchema } from '../../scripts/lib/schema-check';
import { building, codesOf, floor, realBundle } from '../helpers/bundle';

type Mutation = (b: SourceBundle) => void;

const cases: [IssueCode, string, Mutation][] = [
  [
    'E002',
    'ID duplicado',
    (b) => {
      floor(b, 's1.a.p2').nodes.push({ id: 's1.a.p1.n001', kind: 'path', at: [1, 1] });
    },
  ],
  [
    'E003',
    'nodo con prefijo de otro piso',
    (b) => {
      floor(b, 's1.a.p2').nodes.push({ id: 's1.a.p3.n099', kind: 'path', at: [1, 1] });
    },
  ],
  [
    'E003',
    'piso que no sigue p{level}',
    (b) => {
      const ref = building(b, 's1.c').floors[2];
      if (ref) ref.level = 5;
    },
  ],
  [
    'E004',
    'arista a nodo inexistente',
    (b) => {
      floor(b, 's1.a.p2').edges.push({ a: 's1.a.p2.n001', b: 's1.a.p2.n999' });
    },
  ],
  [
    'E004',
    'categoría inexistente',
    (b) => {
      const poi = floor(b, 's1.a.p2').pois[0];
      if (poi) poi.category = 'gimnasio';
    },
  ],
  [
    'E005',
    'arista entre pisos',
    (b) => {
      floor(b, 's1.a.p2').edges.push({ a: 's1.a.p2.n001', b: 's1.a.p1.n004' });
    },
  ],
  [
    'E006',
    'conector con orden descendente',
    (b) => {
      building(b, 's2.b').connectors[0]?.stops.reverse();
    },
  ],
  [
    'E007',
    'pasarela dentro del mismo bloque',
    (b) => {
      const link = b.sites[0]?.data.links[0];
      if (link) link.b = 's1.a.p3.n003';
    },
  ],
  [
    'E008',
    'calibración con 2 puntos',
    (b) => {
      floor(b, 's1.c.p1').plan = {
        src: 'assets/plans/s1/c/p1.svg',
        calibration: {
          points: [
            { uv: [0, 0], m: [0, 0] },
            { uv: [1, 0], m: [30, 0] },
          ],
        },
      };
    },
  ],
  [
    'E009',
    'piso inaccesible sin assistance',
    (b) => {
      delete building(b, 's1.c').assistance;
    },
  ],
  [
    'E010',
    'assistance en un piso inaccesible',
    (b) => {
      const bd = building(b, 's1.c');
      if (bd.assistance) bd.assistance.node = 's1.c.p3.n003';
    },
  ],
  [
    'E011',
    'POI desconectado',
    (b) => {
      const f = floor(b, 's2.b.p4');
      f.edges = f.edges.filter((e) => e.b !== 's2.b.p4.n011');
    },
  ],
  [
    'E012',
    'dos salas de profesores en la misma sede',
    (b) => {
      const p = floor(b, 's2.b.p1').pois.find((x) => x.code === 'B101');
      if (p) p.category = 'sala-profesores';
    },
  ],
  [
    'E013',
    'pisos fuera de orden',
    (b) => {
      const bd = building(b, 's2.b');
      bd.floors = [bd.floors[1], bd.floors[0], ...bd.floors.slice(2)].filter(
        (f) => f !== undefined,
      );
    },
  ],
  [
    'E014',
    'cruce sin tipo',
    (b) => {
      const e = b.exterior.data.edges.find((x) => x.kind === 'crossing');
      if (e) delete e.crossing;
    },
  ],
  [
    'E015',
    'letra repetida',
    (b) => {
      building(b, 's1.c').letter = 'B';
    },
  ],
  [
    'E016',
    'código con sufijo',
    (b) => {
      const p = floor(b, 's1.a.p2').pois[0];
      if (p) p.code = 'A204B';
    },
  ],
  [
    'E017',
    'código de otro piso',
    (b) => {
      const p = floor(b, 's1.a.p2').pois[0];
      if (p) p.code = 'A399';
    },
  ],
  [
    'E018',
    'código repetido',
    (b) => {
      const pois = floor(b, 's1.a.p2').pois;
      if (pois[0] && pois[1]) pois[1].code = pois[0].code;
    },
  ],
  [
    'E019',
    'nombre propio repetido en la sede',
    (b) => {
      const p = floor(b, 's1.c.p1').pois.find((x) => x.code === null);
      if (p) p.name = 'Teatro';
    },
  ],
  [
    'E020',
    'código en bloque sin letra',
    (b) => {
      const p = floor(b, 's2.coliseo.p1').pois[0];
      if (p) p.code = 'K101';
    },
  ],
  [
    'W001',
    'nodo huérfano',
    (b) => {
      floor(b, 's1.a.p2').nodes.push({ id: 's1.a.p2.n099', kind: 'path', at: [5, 5] });
    },
  ],
  [
    'W003',
    'cruce no verificado',
    (b) => {
      for (const e of b.exterior.data.edges) if (e.kind === 'crossing') e.curbRamps = null;
    },
  ],
  [
    'W004',
    'calibración con residuo alto',
    (b) => {
      floor(b, 's1.c.p1').plan = {
        src: 'assets/plans/s1/c/p1.svg',
        calibration: {
          points: [
            { uv: [0, 0], m: [0, 0] },
            { uv: [1, 0], m: [30, 0] },
            { uv: [0, 1], m: [0, 22] },
            { uv: [1, 1], m: [33, 25] },
          ],
        },
      };
    },
  ],
  [
    'W005',
    'pendiente alta marcada accesible',
    (b) => {
      floor(b, 's1.a.p2').edges.push({
        a: 's1.a.p2.n001',
        b: 's1.a.p2.n012',
        slopePct: 14,
        accessible: true,
      });
    },
  ],
  [
    'W006',
    'piso sin plano ni áreas',
    (b) => {
      floor(b, 's1.c.p3').areas = [];
    },
  ],
  [
    'W007',
    'nodo fuera del footprint',
    (b) => {
      const n = floor(b, 's1.c.p3').nodes[0];
      if (n) n.at = [80, 80];
    },
  ],
  [
    'W008',
    'escalones sin desnivel',
    (b) => {
      const e = floor(b, 's1.a.p2').edges[0];
      if (e) e.steps = 3;
    },
  ],
  [
    'W009',
    'desnivel sin escalones',
    (b) => {
      const e = floor(b, 's1.a.p1').edges.find((x) => x.steps === 6);
      if (e) delete e.steps;
    },
  ],
];

describe('validador: cada regla se dispara', () => {
  it('el dataset base solo tiene la advertencia W003 esperada', () => {
    expect(codesOf(realBundle())).toEqual(['W003']);
  });

  it.each(cases)('%s — %s', (code, _label, mutate) => {
    const b = realBundle();
    mutate(b);
    expect(codesOf(b)).toContain(code);
  });

  it('E001 — el archivo no cumple su JSON Schema', () => {
    const issues = new IssueList();
    const b = realBundle();
    const bad = { ...building(b, 's1.a'), letter: 'AB', extra: true };
    expect(checkSchema('building', bad, 'x.json', issues)).toBe(false);
    expect(issues.items.every((i) => i.code === 'E001')).toBe(true);
    expect(issues.items.length).toBeGreaterThanOrEqual(2);
  });

  it('E001 — todos los archivos reales cumplen su esquema', () => {
    const issues = new IssueList();
    const b = realBundle();
    expect(checkSchema('config', b.config.data, 'c', issues)).toBe(true);
    expect(checkSchema('campus', b.campus.data, 'c', issues)).toBe(true);
    expect(checkSchema('exterior', b.exterior.data, 'e', issues)).toBe(true);
    for (const s of b.sites) {
      expect(checkSchema('site', s.data, s.path, issues)).toBe(true);
      for (const bb of s.buildings) {
        expect(checkSchema('building', bb.data, bb.path, issues)).toBe(true);
        for (const f of bb.floors) expect(checkSchema('floor', f.data, f.path, issues)).toBe(true);
      }
    }
  });

  it('el esquema wfPatch acepta el ejemplo de ESQUEMA_DATOS §8', () => {
    const issues = new IssueList();
    const patch = {
      wfPatch: 1,
      file: 'data/sites/s1/buildings/a/floors/p2.json',
      baseDatasetVersion: '0.3.0',
      author: 'nombre',
      ops: {
        setPlan: {
          src: 'assets/plans/s1/a/p2.svg',
          calibration: { points: [{ uv: [0.08, 0.91], m: [0, 0] }] },
        },
        upsertNodes: [{ id: 's1.a.p2.n014', kind: 'path', at: [12.4, 7.85] }],
        removeNodes: [],
        upsertEdges: [{ a: 's1.a.p2.n014', b: 's1.a.p2.n015' }],
        removeEdges: [],
        upsertPois: [],
        upsertAreas: [],
      },
    };
    expect(checkSchema('patch', patch, 'patch.json', issues)).toBe(true);
  });
});
