// F4 (ARQUITECTURA §7.3, §7.5, §8.3.1): floor stack and its translucency by elevation, paint
// order of the layers, connectors, links (pasarelas), the tunnel under Bloque A and the
// floorSpread pulse of vertical legs. Drawing runs against a recording fake 2D context.
import { describe, expect, it } from 'vitest';
import {
  CameraAnimator,
  createCamera,
  Projection,
  spreadPulse,
} from '../../src/engine/camera/index';
import {
  FloorTransition,
  planLeg,
  SPREAD_PEAK,
  SWITCH_AT,
  VERTICAL_MS,
} from '../../src/engine/choreo';
import { Director } from '../../src/engine/director';
import {
  ALPHA_ABOVE,
  ALPHA_BELOW,
  ALPHA_XRAY,
  areaDz,
  buildRouteGeometry,
  buildScene,
  createFrameState,
  drawBase,
  drawOverlay,
  LAYER_ORDER,
  linkAlpha,
  stackAlpha,
  stackMode,
  VERTICAL_DIM,
  type FrameState,
  type RouteGeometry,
} from '../../src/engine/layers/index';
import { route, runtimeOf } from '../helpers/runtime';

const rt = runtimeOf();
const scene = buildScene(rt.index);
const floor = (id: string) => scene.floors.get(id)!;
const building = (id: string) => scene.buildingById.get(id)!;

interface Op {
  op: 'fill' | 'stroke' | 'mark';
  alpha: number;
  name?: string;
}

/** A 2D context that records the opacity of every fill and stroke. */
function fakeCtx(ops: Op[]): CanvasRenderingContext2D {
  const state: Record<string | symbol, unknown> = { globalAlpha: 1 };
  return new Proxy(state, {
    get(t, k) {
      if (k in t) return t[k];
      if (k === 'fill' || k === 'stroke')
        return () => ops.push({ op: k, alpha: t.globalAlpha as number });
      if (k === 'measureText') return () => ({ width: 10 });
      return () => undefined;
    },
    set(t, k, v) {
      t[k] = v;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
}

function frame(floorId: string | null, ops: Op[] = []): FrameState {
  const f = createFrameState(fakeCtx(ops));
  const cam = createCamera({ zoom: 3 });
  const fl = floorId ? floor(floorId) : null;
  if (fl) {
    const b = building(fl.buildingId).bounds;
    cam.cx = (b.minX + b.maxX) / 2;
    cam.cy = (b.minY + b.maxY) / 2;
  }
  f.proj.update(cam, 400, 700, fl?.elevation ?? 0);
  f.floor = fl;
  f.building = fl ? building(fl.buildingId) : null;
  f.indoor = fl ? 1 : 0; // the renderer sets it every frame (Director.indoor)
  f.trace = [];
  return f;
}

const geom = (from: string, to: string, mode: 'standard' | 'accessible' = 'standard') =>
  buildRouteGeometry(rt.index, scene, route(rt, from, to, mode).itinerary, null);

describe('engine/layers · pila de pisos', () => {
  it('los pisos del bloque se ordenan de abajo hacia arriba por elevación', () => {
    const b = building('s2.b');
    expect(b.floorIds).toEqual(['s2.b.p1', 's2.b.p2', 's2.b.p3', 's2.b.p4']);
    const z = b.floorIds.map((id) => floor(id).elevation);
    expect([...z].sort((p, q) => p - q)).toEqual(z);
    expect(building('s1.a').floorIds.at(-1)).toBe('s1.a.az'); // azotea arriba
  });

  it('inferiores atenuados (0,35), activo opaco y superiores solo contorno (0,12)', () => {
    const act = floor('s2.b.p2');
    expect(stackMode(floor('s2.b.p1'), act)).toBe('below');
    expect(stackMode(act, act)).toBe('active');
    expect(stackMode(floor('s2.b.p4'), act)).toBe('above');
    expect(stackAlpha('below')).toBe(0.35);
    expect(stackAlpha('active')).toBe(1);
    expect(stackAlpha('above')).toBe(0.12);
  });

  it('pinta la pila en orden y con la translucidez de cada nivel', () => {
    const ops: Op[] = [];
    const f = frame('s2.b.p2', ops);
    drawBase(f, scene);
    expect(f.trace?.filter((s) => s.startsWith('stack:'))).toEqual([
      'stack:s2.b.p1:below',
      'stack:s2.b.p2:active',
      'stack:s2.b.p3:above',
      'stack:s2.b.p4:above',
    ]);
    const alphas = new Set(ops.map((o) => `${o.op}@${o.alpha}`));
    expect(alphas.has(`fill@${ALPHA_BELOW}`)).toBe(true);
    expect(alphas.has(`stroke@${ALPHA_ABOVE}`)).toBe(true);
    expect(alphas.has('fill@1')).toBe(true);
    // Los superiores nunca se rellenan: solo contorno.
    expect(alphas.has(`fill@${ALPHA_ABOVE}`)).toBe(false);
  });

  it('azotea del Bloque A activa: los tres pisos de abajo quedan atenuados', () => {
    const f = frame('s1.a.az');
    drawBase(f, scene);
    expect(f.trace?.filter((s) => s.startsWith('stack:'))).toEqual([
      'stack:s1.a.p1:below',
      'stack:s1.a.p2:below',
      'stack:s1.a.p3:below',
      'stack:s1.a.az:active',
    ]);
  });

  it('orden de capas de §7.3: mapa urbano, prismas, pila, pasarelas, conectores, ruta, marcadores, etiquetas', () => {
    const f = frame('s2.b.p2');
    const r = geom('s2.b.p1.poi-b101', 's2.b.p4.poi-b404');
    drawBase(f, scene);
    drawOverlay(f, scene, r, 0);
    const layers = f.trace?.filter((s) => !s.includes(':s')) ?? [];
    expect(layers).toEqual([...LAYER_ORDER]);
  });

  it('modo mapeo (bare): solo la losa del piso activo, sin pasarelas', () => {
    const f = frame('s2.b.p2');
    f.bare = true;
    drawBase(f, scene);
    expect(f.trace).toEqual(['urban', 'inactive', 'stack', 'stack:s2.b.p2:active']);
  });

  it('la proyección separa los pisos según floorSpread', () => {
    const p = new Projection();
    const a = p.update(createCamera({ floorSpread: 1 }), 400, 700, 0).offsetOf(3.5);
    const b = p.update(createCamera({ floorSpread: 1.8 }), 400, 700, 0).offsetOf(3.5);
    expect(b / a).toBeCloseTo(1.8, 9);
  });
});

describe('engine/layers · túnel del Bloque A (§8.3.1)', () => {
  it('el área del túnel queda rebajada con el dz de sus nodos y el bloque se marca', () => {
    const p1 = floor('s1.a.p1');
    expect(p1.areas.find((a) => a.id === 's1.a.p1.ar-tunel')?.dz).toBeCloseTo(-1.2, 9);
    expect(p1.areas.filter((a) => a.dz < 0).map((a) => a.id)).toEqual(['s1.a.p1.ar-tunel']);
    expect(p1.sunken).toBe(true);
    expect(floor('s1.a.p2').sunken).toBe(false);
    expect(building('s1.a').tunnel).toBe(true);
    expect(building('s2.b').tunnel).toBe(false);
    // Las áreas rebajadas se pintan primero (el nivel principal pasa por encima).
    expect(p1.areas[0]?.dz).toBeLessThan(0);
  });

  it('areaDz: solo si todos los nodos dentro están por debajo del piso', () => {
    const sq = new Float64Array([0, 0, 10, 0, 10, 10, 0, 10]);
    const nodes = new Float64Array([5, 5, 0, 6, 6, 0, 50, 50, 0]);
    expect(areaDz(sq, nodes, [-1.2, -0.8, 0])).toBe(-1.2);
    expect(areaDz(sq, nodes, [-1.2, 0, -3])).toBe(0);
    expect(areaDz(sq, new Float64Array(), [])).toBe(0);
  });

  it('el tramo por el túnel vuelve translúcido el bloque; los demás no', () => {
    const r = geom('s1.a.p1.poi-teatro', 's1.a.p1.poi-a101');
    const sunken = r.legs.map((l) => planLeg(l, scene).xray);
    expect(sunken.some(Boolean)).toBe(true);
    expect(sunken[sunken.length - 1]).toBe(false); // llegada, en el nivel principal
    const tunnelLeg = r.legs.find((l) => l.sunken)!;
    expect(tunnelLeg.buildingId).toBe('s1.a');
  });

  it('con xray el túnel va debajo, opaco, y el nivel principal translúcido encima', () => {
    const ops: Op[] = [];
    const f = frame('s1.a.p1', ops);
    f.xray = true;
    drawBase(f, scene);
    const t = f.trace ?? [];
    expect(t.indexOf('xray:s1.a.p1')).toBe(t.indexOf('stack:s1.a.p1:active') + 1);
    expect(ops.some((o) => o.op === 'fill' && o.alpha === ALPHA_XRAY)).toBe(true);
    // El primer relleno tras el piso activo es el túnel, opaco.
    const plain = frame('s1.a.p1');
    drawBase(plain, scene);
    expect(plain.trace).not.toContain('xray:s1.a.p1');
  });

  it('xray sin sector rebajado en el piso activo no cambia nada', () => {
    const f = frame('s1.a.p2');
    f.xray = true;
    drawBase(f, scene);
    expect(f.trace?.some((s) => s.startsWith('xray'))).toBe(false);
  });
});

describe('engine/layers · conectores y pasarelas', () => {
  it('los conectores unen sus paradas de abajo hacia arriba', () => {
    const elv = scene.connectors.find((c) => c.id === 's1.a.elv1')!;
    expect(elv.kind).toBe('elevator');
    expect(elv.floors.length).toBe(3);
    const z = [elv.pts[2], elv.pts[5], elv.pts[8]];
    expect(z).toEqual([0, 3.5, 7]);
    const stx = scene.connectorsByBuilding.get('s1.a')!.find((c) => c.id === 's1.a.stx1')!;
    expect(stx.pts[stx.pts.length - 1]).toBe(10.5); // llega a la azotea
  });

  it('la pasarela va a su elevación, con sus puntos via', () => {
    const lk = scene.links.find((l) => l.id === 's1.lk-a-c-p2')!;
    expect(lk.pts.length).toBe(4 * 3);
    for (let i = 2; i < lk.pts.length; i += 3) expect(lk.pts[i]).toBe(3.5);
    expect(lk.floorIdA).toBe('s1.a.p2');
    expect(lk.floorIdB).toBe('s1.c.p2');
  });

  it('opaca si toca el piso activo; atenuada si no; casi opaca en la vista general', () => {
    const lk = scene.links.find((l) => l.id === 's1.lk-a-c-p2')!;
    expect(linkAlpha(lk, floor('s1.a.p2').index)).toBe(1);
    expect(linkAlpha(lk, floor('s1.c.p2').index)).toBe(1);
    expect(linkAlpha(lk, floor('s1.a.p1').index)).toBe(VERTICAL_DIM);
    expect(linkAlpha(lk, -2)).toBe(0.8);
  });

  it('una pasarela de planta baja se pinta debajo de un piso activo superior', () => {
    const ops: Op[] = [];
    const f = frame('s2.b.p2', ops);
    const marks: string[] = [];
    // Each trace entry also drops a marker into the op log, to locate the layers in it.
    marks.push = (...xs: string[]) => {
      for (const x of xs) ops.push({ op: 'mark', alpha: NaN, name: x });
      return Array.prototype.push.apply(marks, xs);
    };
    f.trace = marks;
    drawBase(f, scene);
    const at = (name: string) => ops.findIndex((o) => o.name === name);
    // Idle links go with the prisms (inactive pass, sorted by depth), before the stack.
    const under = ops.slice(at('inactive') + 1, at('stack'));
    expect(under.some((o) => o.op === 'stroke' && o.alpha === VERTICAL_DIM)).toBe(true);
    // B–Coliseo no toca P2: no hay pasarela opaca después de la pila.
    const over = ops.slice(at('links') + 1);
    expect(over.filter((o) => o.op !== 'mark')).toEqual([]);
  });

  it('tramo de pasarela: encuadra ambos extremos y deja los dos bloques semiactivos', () => {
    const r = geom('s1.a.p2.poi-a201', 's1.c.p2.poi-c201');
    const leg = r.legs.find((l) => l.kind === 'link')!;
    expect(scene.links[leg.link]?.id).toBe('s1.lk-a-c-p2');
    const plan = planLeg(leg, scene);
    expect(plan.floorId).toBe('s1.a.p2');
    expect(plan.semiFloorId).toBe('s1.c.p2');
    expect(plan.spreadPeak).toBe(0);
    const lb = scene.links[leg.link]!.bounds;
    expect(plan.frame.minX).toBeLessThanOrEqual(lb.minX);
    expect(plan.frame.maxX).toBeGreaterThanOrEqual(lb.maxX);
    // Dibujo: Bloque C (semiactivo) primero, luego A, y ambos fuera de los prismas.
    const f = frame('s1.a.p2');
    f.semiFloor = floor('s1.c.p2');
    f.semiBuilding = building('s1.c');
    drawBase(f, scene);
    const st = f.trace?.filter((s) => s.startsWith('stack:')) ?? [];
    expect(st[0]?.startsWith('stack:s1.c.')).toBe(true);
    expect(st).toContain('stack:s1.c.p2:active');
    expect(st).toContain('stack:s1.a.p2:active');
  });

  it('tramo vertical: conector identificado y preset con pulso de floorSpread', () => {
    const r: RouteGeometry = geom('s2.b.p1.poi-b101', 's2.b.p4.poi-b404');
    const leg = r.legs.find((l) => l.kind === 'vertical')!;
    expect(leg.connectorId).toBe('s2.b.elv1');
    const plan = planLeg(leg, scene);
    expect(plan.floorId).toBe('s2.b.p1');
    expect(plan.switchToFloorId).toBe('s2.b.p4');
    expect(plan.spreadPeak).toBe(SPREAD_PEAK);
    expect(plan.durationMs).toBe(VERTICAL_MS);
    expect(plan.frame.maxX - plan.frame.minX).toBeLessThan(18); // zoom al conector
  });
});

describe('engine · transición vertical (§7.5)', () => {
  it('floorSpread sube de 1,0 a 1,8 y vuelve a 1,0', () => {
    expect(spreadPulse(1, 1.8, 0)).toBe(1);
    expect(spreadPulse(1, 1.8, 0.5)).toBeCloseTo(1.8, 9);
    expect(spreadPulse(1, 1.8, 1)).toBeCloseTo(1, 9);
    const an = new CameraAnimator();
    const cam = createCamera();
    const target = createCamera({ zoom: 4 });
    an.animate(cam, target, 0, false, { durationMs: 1000, spreadPeak: 1.8, easing: (t) => t });
    const seen: number[] = [];
    for (let t = 0; t <= 1000; t += 125) {
      an.step(t, cam);
      seen.push(cam.floorSpread);
    }
    expect(Math.max(...seen)).toBeCloseTo(1.8, 6);
    expect(seen[4]).toBeCloseTo(1.8, 6); // a mitad
    expect(seen.at(-1)).toBe(1);
    expect(an.active).toBe(false);
    expect(an.progress).toBe(1);
  });

  it('FloorTransition: plano continuo y un solo cambio de piso a mitad', () => {
    const tr = new FloorTransition();
    tr.start(0, 10.5, 's2.b.p4');
    expect(tr.zRef(0)).toBe(0);
    expect(tr.zRef(0.5)).toBeCloseTo(5.25, 9);
    expect(tr.shouldSwitch(SWITCH_AT - 0.01)).toBe(false);
    expect(tr.shouldSwitch(SWITCH_AT)).toBe(true);
    expect(tr.shouldSwitch(0.9)).toBe(false);
  });

  function director(reduced: boolean) {
    let now = 0;
    const f = createFrameState(fakeCtx([]));
    const views: (string | null)[] = [];
    const d = new Director(
      scene,
      f,
      { width: 393, height: 600 },
      {
        now: () => now,
        reducedMotion: () => reduced,
        sized: () => true,
        invalidate: () => undefined,
        viewChanged: () => views.push(d.view.floorId),
      },
    );
    return { d, f, views, setNow: (t: number) => (now = t) };
  }

  it('el piso activo cambia a mitad de la animación y el plano no salta', () => {
    const { d, setNow } = director(false);
    const r = geom('s2.b.p1.poi-b101', 's2.b.p4.poi-b404');
    d.showLeg(r.legs.find((l) => l.kind === 'vertical')!);
    expect(d.view.floorId).toBe('s2.b.p1');
    const samples: { t: number; floor: string | null; z: number; spread: number }[] = [];
    for (let t = 0; t <= VERTICAL_MS + 50; t += 50) {
      setNow(t);
      d.animator.step(t, d.cam);
      d.stepTransition();
      samples.push({ t, floor: d.view.floorId, z: d.view.zRef, spread: d.cam.floorSpread });
    }
    const switchAt = samples.find((s) => s.floor === 's2.b.p4')!.t;
    expect(switchAt).toBeGreaterThan(VERTICAL_MS * 0.3);
    expect(switchAt).toBeLessThan(VERTICAL_MS * 0.7);
    for (let i = 1; i < samples.length; i++)
      expect(Math.abs(samples[i]!.z - samples[i - 1]!.z)).toBeLessThan(1.5); // sin saltos
    expect(Math.max(...samples.map((s) => s.spread))).toBeGreaterThan(1.75);
    const last = samples.at(-1)!;
    expect(last).toMatchObject({ floor: 's2.b.p4', z: 10.5, spread: 1 });
    expect(d.view.zOverride).toBeNull();
  });

  it('prefers-reduced-motion: salto inmediato al piso final con fundido', () => {
    const { d } = director(true);
    const r = geom('s2.b.p1.poi-b101', 's2.b.p4.poi-b404');
    d.showLeg(r.legs.find((l) => l.kind === 'vertical')!);
    expect(d.view.floorId).toBe('s2.b.p4');
    expect(d.cam.floorSpread).toBe(1);
    expect(d.trans.active).toBe(false);
    expect(d.animator.fadeAlpha(0)).toBe(0);
    expect(d.animator.fadeAlpha(150)).toBe(1);
  });

  it('tramos de túnel y de pasarela fijan el estado del marco; mostrar un piso lo limpia', () => {
    const { d, f } = director(false);
    const t = geom('s1.a.p1.poi-teatro', 's1.a.p1.poi-a101');
    d.showLeg(t.legs.find((l) => l.sunken)!);
    expect(f.xray).toBe(true);
    const l = geom('s1.a.p2.poi-a201', 's1.c.p2.poi-c201');
    d.showLeg(l.legs.find((x) => x.kind === 'link')!);
    expect(f.xray).toBe(false);
    expect(d.view.semiFloor?.id).toBe('s1.c.p2');
    expect(f.activeLink).toBeGreaterThanOrEqual(0);
    d.showFloor('s1.a.p3');
    expect(d.view.semiFloor).toBeNull();
    expect(f.activeLink).toBe(-1);
  });
});
