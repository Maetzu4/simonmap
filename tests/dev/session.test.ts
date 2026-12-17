// The mapping session end to end, without DOM: map a few nodes, an area and a calibration
// over a real floor, export the wfPatch and integrate it with the same plan as pnpm apply-patch.
import { describe, expect, it } from 'vitest';
import type { FloorFile } from '../../src/core/index';
import { MappingSession, type PlanImage } from '../../src/dev/session';
import { planPatch } from '../../scripts/lib/patch-plan';
import { floor, realBundle } from '../helpers/bundle';
import { runtimeOf } from '../helpers/runtime';

function session(): MappingSession {
  const b = realBundle();
  const sources = new Map<string, FloorFile>();
  for (const s of b.sites)
    for (const x of s.buildings) for (const f of x.floors) sources.set(f.data.id, f.data);
  return new MappingSession(runtimeOf(b).index.dataset, sources);
}

const fakeImage = (placeholder: boolean): PlanImage => ({
  source: {} as CanvasImageSource,
  width: 500,
  height: 450,
  name: placeholder ? 'placeholder' : 'plano-a2.svg',
  placeholder,
});

describe('dev/session', () => {
  it('abre el piso con su fuente exacta y un paquete vacío', () => {
    const s = session();
    s.open('s1.a.p2');
    expect(s.work.value?.nodes).toHaveLength(floor(realBundle(), 's1.a.p2').nodes.length);
    expect(s.patch.value?.ops).toEqual({});
    expect(s.check.value?.orphans).toEqual([]);
    s.open(null);
    expect(s.patch.value).toBeNull();
  });

  it('crea nodos encadenados, une, deshace y elimina con su cascada', () => {
    const s = session();
    s.open('s1.a.p2');
    s.selection.value = { kind: 'node', id: 's1.a.p2.n003' };
    const a = s.createNode([25, 30]);
    const b = s.createNode([15, 30]);
    expect([a, b]).toEqual(['s1.a.p2.n115', 's1.a.p2.n116']);
    expect(s.work.value?.edges.slice(-2)).toEqual([
      { a: 's1.a.p2.n003', b: 's1.a.p2.n115' },
      { a: 's1.a.p2.n115', b: 's1.a.p2.n116' },
    ]);
    s.connect('s1.a.p2.n116', 's1.a.p2.n010');
    expect(s.selection.value).toEqual({ kind: 'edge', a: 's1.a.p2.n116', b: 's1.a.p2.n010' });
    s.undo();
    expect(s.work.value?.edges).toHaveLength(floor(realBundle(), 's1.a.p2').edges.length + 2);
    s.selection.value = { kind: 'node', id: 's1.a.p2.n115' };
    s.deleteSelection();
    expect(s.work.value?.edges.some((e) => e.b === 's1.a.p2.n115' || e.a === 's1.a.p2.n115')).toBe(
      false,
    );
    expect(s.check.value?.orphans).toEqual(['s1.a.p2.n116']);
  });

  it('dibuja un área con ID automático o elegido y rechaza IDs inválidos', () => {
    const s = session();
    s.open('s1.a.p2');
    s.areaPts.value = [
      [2, 30],
      [8, 30],
    ];
    expect(s.closeArea()).toBe('few');
    s.areaPts.value = [...s.areaPts.value, [8, 36]];
    s.areaSlug.value = 'Baño 1';
    expect(s.closeArea()).toBe('slug');
    s.areaSlug.value = '';
    expect(s.closeArea()).toBeNull();
    expect(s.work.value?.areas.at(-1)?.id).toBe('s1.a.p2.ar-zona-1');
    expect(s.autoSlug()).toBe('zona-2');
  });

  it('calibración: el placeholder no se exporta; un plano real con 3 puntos sí (setPlan)', () => {
    const s = session();
    s.open('s1.a.p2');
    s.setImage(fakeImage(true));
    const pts = [
      { uv: [0, 0] as [number, number], m: [0, 45] as [number, number] },
      { uv: [1, 0] as [number, number], m: [50, 45] as [number, number] },
      { uv: [0, 1] as [number, number], m: [0, 0] as [number, number] },
    ];
    s.setCalibPoints(pts);
    expect(s.calib.value.calibration).not.toBeNull();
    expect(s.patch.value?.ops.setPlan).toBeUndefined();
    s.setImage(fakeImage(false));
    expect(s.planSrc.value).toBe('assets/plans/s1/a/p2.svg');
    expect(s.patch.value?.ops.setPlan).toEqual({
      src: 'assets/plans/s1/a/p2.svg',
      calibration: { points: pts },
    });
    s.removeCalibPoint(2);
    expect(s.patch.value?.ops.setPlan).toBeUndefined();
  });

  it('el paquete exportado se integra y valida sin errores (criterio de F3)', () => {
    const s = session();
    s.open('s1.a.p2');
    s.selection.value = { kind: 'node', id: 's1.a.p2.n003' };
    s.newKind.value = 'anchor';
    s.createNode([25, 25]);
    s.edit((f) => ({
      ...f,
      nodes: f.nodes.map((n) => (n.id === 's1.a.p2.n003' ? { ...n, at: [26, 10] } : n)),
    }));
    s.author.value = 'Infraestructura';
    s.note.value = 'Prueba de la herramienta';
    const plan = planPatch(realBundle(), JSON.parse(JSON.stringify(s.patch.value)));
    expect(plan.ok).toBe(true);
    expect(plan.versionMismatch).toBe(false);
    expect(plan.issues?.errors).toEqual([]);
  });
});
