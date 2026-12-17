// F5 (ARQUITECTURA §7.5, REGLAS §5.7): the outdoor presets (exit, outdoor, cross, enter, arrive,
// assist) with van Wijk, North-up outdoors, the stack ↔ prism cross-fade, cancellation by any
// touch, prefers-reduced-motion, and the continuous Sede 1 → street → Sede 2 preview without
// jumps of zoom, azimuth or reference plane. Time is simulated (16 ms frames).
import { describe, expect, it } from 'vitest';
import {
  CameraAnimator,
  createCamera,
  Projection,
  shortestDeltaDeg,
} from '../../src/engine/camera/index';
import {
  ARRIVE_SIZE_M,
  ENTER_SPREAD_PEAK,
  EXIT_ENTER_MIN_MS,
  EXIT_MIN_SIZE_M,
  FloorTransition,
  NORTH,
  OUTDOORS,
  planLeg,
  RouteTour,
  smoothstep,
  TOUR_DWELL_MS,
  TOUR_DWELL_OUTDOOR_MS,
} from '../../src/engine/choreo';
import { Director } from '../../src/engine/director';
import { InputController } from '../../src/engine/gestures/controller';
import {
  buildRouteGeometry,
  buildScene,
  createFrameState,
  parseBasemap,
  pulsing,
  type RouteGeometry,
} from '../../src/engine/layers/index';
import { route, runtimeOf } from '../helpers/runtime';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from '../helpers/bundle';

const rt = runtimeOf();
const scene = buildScene(
  rt.index,
  parseBasemap(JSON.parse(readFileSync(join(ROOT, 'assets/urban/basemap.json'), 'utf8'))),
);
const VP = { width: 393, height: 600 };
const geom = (from: string, to: string, mode: 'standard' | 'accessible' = 'standard') =>
  buildRouteGeometry(rt.index, scene, route(rt, from, to, mode).itinerary, null);
/** A204 (Sede 1, Bloque A, Piso 2) → B301 (Sede 2, Bloque B, Piso 3): exit, cross, enter. */
const S1_S2 = geom('s1.a.p2.poi-a204', 's2.b.p3.poi-b301');
const legOf = (r: RouteGeometry, kind: string) => r.legs.find((l) => l.kind === kind)!;
const noop = () => undefined;
const ctx = new Proxy({}, { get: () => noop }) as unknown as CanvasRenderingContext2D;

function director(reduced = false) {
  let now = 0;
  const f = createFrameState(ctx);
  const d = new Director(scene, f, VP, {
    now: () => now,
    reducedMotion: () => reduced,
    sized: () => true,
    invalidate: noop,
    viewChanged: noop,
  });
  /** Advances the simulated clock by one frame, like the renderer's draw(). */
  const frame = (dt = 16): boolean => {
    now += dt;
    const moving = d.animator.step(now, d.cam);
    d.stepTransition();
    f.now = now;
    return moving;
  };
  const settle = () => {
    for (let i = 0; i < 400 && (d.animator.active || i === 0); i++) frame();
  };
  return { d, f, frame, settle, now: () => now };
}

describe('engine/choreography · presets de §7.5', () => {
  it('la ruta Sede 1 → Sede 2 tiene salir, exterior, cruzar, entrar y llegar', () => {
    const kinds = S1_S2.legs.map((l) => l.kind);
    for (const k of ['exit', 'outdoor', 'cross', 'enter', 'arrive']) expect(kinds).toContain(k);
    expect(kinds.indexOf('exit')).toBeLessThan(kinds.indexOf('cross'));
    expect(kinds.indexOf('cross')).toBeLessThan(kinds.indexOf('enter'));
  });

  it('exit: van Wijk hacia la vista de sede, azimut al norte, la pila se funde en su prisma', () => {
    const leg = legOf(S1_S2, 'exit');
    const p = planLeg(leg, scene);
    expect(p).toMatchObject({ azimuth: NORTH, path: 'force', switchOutdoors: true, indoorEnd: 0 });
    expect(p.floorId).toBe(leg.fromFloorId); // the stack stays until the end of the fade
    expect(p.switchAt).toBe(1);
    const b = scene.buildingById.get(scene.floors.get(leg.fromFloorId!)!.buildingId)!.bounds;
    expect(p.frame.minX).toBeLessThanOrEqual(b.minX);
    expect(p.frame.maxX).toBeGreaterThanOrEqual(b.maxX);
    expect(p.frame.maxX - p.frame.minX).toBeGreaterThanOrEqual(EXIT_MIN_SIZE_M);
    expect(p.minDurationMs).toBe(EXIT_ENTER_MIN_MS);
  });

  it('outdoor y cross: vista urbana al norte; el cruce queda encuadrado y resaltado', () => {
    const out = planLeg(legOf(S1_S2, 'outdoor'), scene);
    expect(out).toMatchObject({ floorId: null, azimuth: NORTH, indoorEnd: 0, crossing: -1 });
    const leg = legOf(S1_S2, 'cross');
    const p = planLeg(leg, scene);
    expect(p).toMatchObject({ floorId: null, azimuth: NORTH, crossing: leg.crossing });
    const c = scene.urban.crossings[p.crossing]!;
    expect(p.frame.minX).toBeLessThanOrEqual(c.bounds.minX);
    expect(p.frame.maxX).toBeGreaterThanOrEqual(c.bounds.maxX);
  });

  it('enter: van Wijk hacia el bloque destino, su defaultAzimuth y la pila revelada', () => {
    const leg = legOf(S1_S2, 'enter');
    const p = planLeg(leg, scene);
    const b = scene.buildingById.get('s2.b')!;
    expect(p).toMatchObject({
      floorId: 's2.b.p1',
      azimuth: b.defaultAzimuth,
      path: 'force',
      indoorEnd: 1,
      spreadPeak: ENTER_SPREAD_PEAK,
    });
    expect(p.frame.minX).toBeLessThanOrEqual(b.bounds.minX);
    expect(p.frame.maxY).toBeGreaterThanOrEqual(b.bounds.maxY);
  });

  it('arrive y assist: zoom al punto con pulso (de asistencia en assist)', () => {
    const leg = legOf(S1_S2, 'arrive');
    const p = planLeg(leg, scene);
    expect(p.pulse).toMatchObject({ assist: false, x: leg.pts.at(-3), y: leg.pts.at(-2) });
    expect(p.frame.maxX - p.frame.minX).toBeCloseTo(ARRIVE_SIZE_M, 9);
    const help = geom('s1.a.p1.poi-a101', 's1.a.p1.poi-teatro', 'accessible');
    const a = planLeg(legOf(help, 'assist'), scene);
    expect(a.pulse?.assist).toBe(true);
    expect(a.zoomMax).toBeGreaterThan(p.zoomMax - 1e-9);
  });
});

describe('engine/choreography · director', () => {
  it('exteriores siempre al norte, aunque el usuario haya girado el mapa', () => {
    for (const kind of ['exit', 'outdoor', 'cross']) {
      const { d, settle } = director();
      d.cam.azimuth = 123;
      d.showLeg(legOf(S1_S2, kind));
      settle();
      expect(Math.abs(shortestDeltaDeg(d.cam.azimuth, 0))).toBeLessThan(1e-6);
      expect(d.view.floorId).toBeNull();
      expect(d.indoor).toBe(0);
    }
  });

  it('exit: el fundido va de 1 a 0 sin saltos y el piso se suelta al final', () => {
    const { d, frame } = director();
    d.showLeg(legOf(S1_S2, 'walk'));
    for (let i = 0; i < 200 && frame(); i++);
    d.showLeg(legOf(S1_S2, 'exit'));
    expect(d.view.floorId).not.toBeNull();
    let prev = d.indoor;
    let switchedWhile = 1;
    while (frame()) {
      expect(d.indoor).toBeLessThanOrEqual(prev + 1e-9);
      expect(prev - d.indoor).toBeLessThan(0.15);
      if (d.view.floorId === null) switchedWhile = Math.min(switchedWhile, d.indoor);
      prev = d.indoor;
    }
    expect(switchedWhile).toBe(0); // the floor is released only once fully faded
    expect(d.view.floorId).toBeNull();
  });

  it('enter: el piso se activa al inicio, la pila aparece y floorSpread late hasta 1,4', () => {
    const { d, frame } = director();
    d.showLeg(legOf(S1_S2, 'cross'));
    for (let i = 0; i < 300 && frame(); i++);
    d.showLeg(legOf(S1_S2, 'enter'));
    expect(d.view.floorId).toBe('s2.b.p1');
    expect(d.indoor).toBe(0);
    let peak = 1;
    while (frame()) peak = Math.max(peak, d.cam.floorSpread);
    expect(peak).toBeGreaterThan(ENTER_SPREAD_PEAK - 0.05);
    expect(d.indoor).toBe(1);
    expect(d.cam.floorSpread).toBe(1);
    expect(d.cam.azimuth).toBeCloseTo(scene.buildingById.get('s2.b')!.defaultAzimuth, 6);
  });

  it('arrive: el marcador late cuando la cámara llega, no antes', () => {
    const { d, f, frame, now } = director();
    d.showLeg(legOf(S1_S2, 'arrive'));
    frame();
    expect(f.pulseStart).toBe(-Infinity);
    while (frame());
    frame();
    expect(f.pulseStart).toBeGreaterThan(0);
    expect(f.pulseStart).toBeLessThanOrEqual(now());
    expect(pulsing(f)).toBe(true);
  });

  it('cualquier toque cancela al instante, detiene la vista previa y el suelo no salta', () => {
    const { d, f, frame } = director();
    d.showLeg(legOf(S1_S2, 'walk')); // Bloque A, Piso 2 (z = 3.5)
    while (frame());
    let interrupted = 0;
    const input = new InputController({
      camera: d.cam,
      viewport: VP,
      animator: d.animator,
      limits: () => d.view.limits,
      now: () => 0,
      reducedMotion: () => false,
      invalidate: noop,
      onTap: noop,
      onReset: noop,
      onInterrupt: () => interrupted++,
    });
    d.showLeg(legOf(S1_S2, 'exit')); // from Piso 2 (z 3.5): the plane slides down to 0
    for (let i = 0; i < 20; i++) frame();
    expect(d.animator.active).toBe(true);
    const p = new Projection();
    const probe = () => {
      p.update(d.cam, VP.width, VP.height, d.view.zRef);
      return [p.sx(100, 40), p.sy(100, 40, 0)];
    };
    const before = probe();
    input.recognizer.down(1, 200, 300, 0);
    expect(d.animator.active).toBe(false);
    expect(interrupted).toBe(1);
    frame();
    const after = probe();
    expect(Math.abs(after[0]! - before[0]!)).toBeLessThan(1e-6);
    expect(Math.abs(after[1]! - before[1]!)).toBeLessThan(1e-6);
    expect(d.view.zOverride).toBeNull();
    expect(d.indoor).toBe(d.view.floor ? 1 : 0); // the fade completes with the cut
    expect(f.pulseStart).toBe(-Infinity);
  });

  it('prefers-reduced-motion: cada preset salta a su vista final (fundido de 150 ms)', () => {
    const { d } = director(true);
    d.showLeg(legOf(S1_S2, 'exit'));
    expect(d.view.floorId).toBeNull();
    expect(d.cam.azimuth).toBe(0);
    expect(d.trans.active).toBe(false);
    expect(d.animator.fadeAlpha(0)).toBe(0);
    expect(d.animator.fadeAlpha(150)).toBe(1);
    d.showLeg(legOf(S1_S2, 'enter'));
    expect(d.view.floorId).toBe('s2.b.p1');
    expect(d.indoor).toBe(1);
    expect(d.cam.floorSpread).toBe(1);
  });
});

describe('engine/choreography · encadenamiento salir → cruzar → entrar', () => {
  /** Plays the whole route like the renderer: animator, transition and the preview tour. */
  function play(r: RouteGeometry, from = 0) {
    const { d, frame, now } = director();
    const tour = new RouteTour();
    // Start framed on the first leg (not from an arbitrary camera), then play.
    d.showLeg(r.legs[from]!);
    while (frame());
    tour.start(
      from,
      r.legs.map((l) => l.kind),
    );
    d.showLeg(r.legs[from]!);
    const p = new Projection();
    const s: { t: number; leg: number; zoom: number; az: number; z: number; indoor: number }[] = [];
    for (let i = 0; i < 20000 && tour.playing; i++) {
      const moving = frame();
      const next = tour.tick(now(), moving);
      if (next >= 0) d.showLeg(r.legs[next]!);
      p.update(d.cam, VP.width, VP.height, d.view.zRef);
      s.push({
        t: now(),
        leg: tour.playing ? tour.index : r.legs.length - 1,
        zoom: d.cam.zoom,
        az: d.cam.azimuth,
        z: d.view.zRef,
        indoor: d.indoor,
      });
    }
    return { s, tour };
  }

  it('recorre todos los tramos en orden y termina sola', () => {
    const { s, tour } = play(S1_S2);
    const order = [...new Set(s.map((x) => x.leg))];
    expect(order).toEqual(S1_S2.legs.map((_, i) => i));
    expect(tour.playing).toBe(false);
    expect(tour.consumeEnded()).toBe(true);
  });

  it('sin saltos de zoom, azimut, plano ni fundido entre fotogramas de 16 ms', () => {
    const { s } = play(S1_S2);
    let maxZoom = 0;
    let maxAz = 0;
    let maxZ = 0;
    let maxIn = 0;
    for (let i = 1; i < s.length; i++) {
      const a = s[i - 1]!;
      const b = s[i]!;
      for (const v of [b.zoom, b.az, b.z, b.indoor]) expect(Number.isFinite(v)).toBe(true);
      maxZoom = Math.max(maxZoom, Math.abs(b.zoom - a.zoom));
      maxAz = Math.max(maxAz, Math.abs(shortestDeltaDeg(a.az, b.az)));
      maxZ = Math.max(maxZ, Math.abs(b.z - a.z));
      maxIn = Math.max(maxIn, Math.abs(b.indoor - a.indoor));
    }
    expect(maxZoom).toBeLessThan(0.12); // log2 units per frame
    expect(maxAz).toBeLessThan(6); // degrees per frame
    // The plane slides (a jump would be a whole floor, ≥ 3.5 m, in one frame); the fastest
    // slide is the elevator of Bloque B, 7 m in 1.2 s.
    expect(maxZ).toBeLessThan(0.5);
    expect(maxIn).toBeLessThan(0.1);
  });

  it('el tramo salir → cruzar → entrar fluye: pausas cortas y norte durante toda la calle', () => {
    const exitAt = S1_S2.legs.findIndex((l) => l.kind === 'exit');
    const enterAt = S1_S2.legs.findIndex((l) => l.kind === 'enter');
    const { s } = play(S1_S2, exitAt);
    const street = s.filter((x) => x.leg > exitAt && x.leg < enterAt);
    for (const x of street) expect(Math.abs(shortestDeltaDeg(x.az, 0))).toBeLessThan(1e-6);
    const t0 = s[0]!.t;
    const t1 = s.find((x) => x.leg === enterAt + 1)!.t;
    // exit + outdoor + cross + outdoor×2 + enter, with only the short outdoor pauses between them.
    expect(t1 - t0).toBeLessThan(9000);
  });
});

describe('engine/choreography · piezas puras', () => {
  it('RouteTour: espera tras cada tramo (más corta en la calle) y se detiene con stop()', () => {
    const t = new RouteTour();
    t.start(0, ['walk', 'exit', 'cross']);
    expect(t.tick(0, true)).toBe(-1);
    expect(t.tick(10, false)).toBe(-1); // starts the dwell
    expect(t.tick(10 + TOUR_DWELL_MS - 1, false)).toBe(-1);
    expect(t.tick(10 + TOUR_DWELL_MS, false)).toBe(1);
    expect(t.dwellAfter(1)).toBe(TOUR_DWELL_OUTDOOR_MS);
    expect(t.stop()).toBe(true);
    expect(t.tick(99999, false)).toBe(-1);
    expect(t.consumeEnded()).toBe(false);
  });

  it('FloorTransition: rampa de fundido suave y cambio a exteriores en el punto pedido', () => {
    expect(smoothstep(0.2, 0.8, 0.1)).toBe(0);
    expect(smoothstep(0.2, 0.8, 0.5)).toBeCloseTo(0.5, 9);
    expect(smoothstep(0.2, 0.8, 0.9)).toBe(1);
    const tr = new FloorTransition();
    tr.begin({ z0: 3.5, z1: 0, switchTo: OUTDOORS, switchAt: 1, indoor0: 1, indoor1: 0, fade: [0.1, 0.7] }); // prettier-ignore
    expect(tr.indoor(0)).toBe(1);
    expect(tr.indoor(0.7)).toBe(0);
    expect(tr.shouldSwitch(0.99)).toBe(false);
    expect(tr.shouldSwitch(1)).toBe(true);
    expect(tr.toFloorId).toBe(OUTDOORS);
  });

  it("animador: 'force' usa van Wijk aunque el destino esté cerca, y respeta la duración mínima", () => {
    const mid = (force: boolean) => {
      const an = new CameraAnimator();
      const cam = createCamera({ zoom: 3, cx: 0, cy: 0 });
      const to = createCamera({ zoom: 3, cx: 20, cy: 0 });
      an.animate(cam, to, 0, false, {
        viewportWidth: 393,
        vanWijk: force ? 'force' : true,
        minDurationMs: 1000,
        easing: (t) => t,
      });
      an.step(500, cam);
      return { zoom: cam.zoom, active: an.active };
    };
    expect(mid(false).zoom).toBeCloseTo(3, 9); // too close for the automatic path: a pan
    expect(mid(true).zoom).toBeLessThan(2.95); // van Wijk zooms out a little on the way
    expect(mid(true).active).toBe(true); // 500 ms < 1000 ms minimum
  });
});
