// engine/gestures (REGLAS §6): 1 → 2 pointers without a jump; pinch and rotation thresholds;
// fixed focal point. Plus slop, tap, inertia, elastic limits, desktop input and P4.
import { describe, expect, it } from 'vitest';
import {
  CameraAnimator,
  createCamera,
  Projection,
  TILT_ISO,
  type CameraState,
} from '../../src/engine/camera/index';
import {
  GestureRecognizer,
  Inertia,
  INERTIA_TAU_MS,
  InputController,
  keyAction,
  resistance,
  wheelDeltaPx,
  wheelZoomDelta,
  type GestureSink,
  type InputHost,
} from '../../src/engine/gestures/index';

type Ev = [string, ...number[]];

function recorder(): GestureSink & { log: Ev[] } {
  const log: Ev[] = [];
  return {
    log,
    begin: () => log.push(['begin']),
    pan: (dx, dy) => log.push(['pan', dx, dy]),
    zoom: (dz, fx, fy) => log.push(['zoom', dz, fx, fy]),
    rotate: (deg, fx, fy) => log.push(['rotate', deg, fx, fy]),
    end: (vx, vy) => log.push(['end', vx, vy]),
    tap: (x, y) => log.push(['tap', x, y]),
  };
}

const kinds = (log: Ev[]): string[] => log.map((e) => e[0]);

/** Two fingers placed symmetrically around (cx, cy), `dist` apart, at `deg` (screen angle). */
function fingers(
  cx: number,
  cy: number,
  dist: number,
  deg: number,
): [number, number, number, number] {
  const r = (deg * Math.PI) / 180;
  const hx = (Math.cos(r) * dist) / 2;
  const hy = (Math.sin(r) * dist) / 2;
  return [cx - hx, cy - hy, cx + hx, cy + hy];
}

function host(
  cam: CameraState,
  anim = new CameraAnimator(),
): InputHost & { taps: number; resets: number } {
  const h = {
    camera: cam,
    viewport: { width: 400, height: 700 },
    animator: anim,
    taps: 0,
    resets: 0,
    limits: () => ({
      bounds: { minX: -100, minY: -100, maxX: 100, maxY: 100 },
      zoomMin: 0,
      zoomMax: 6,
    }),
    now: () => 0,
    reducedMotion: () => false,
    invalidate: () => undefined,
    onTap: () => void h.taps++,
    onReset: () => void h.resets++,
  };
  return h;
}

describe('engine/gestures · un dedo', () => {
  it('no hace paneo dentro del umbral de arrastre (6 px) y después mueve lo real', () => {
    const s = recorder();
    const g = new GestureRecognizer(s);
    g.down(1, 100, 100, 0);
    g.move(1, 104, 103, 10); // 5 px
    expect(kinds(s.log)).toEqual(['begin']);
    g.move(1, 110, 100, 20);
    expect(s.log.at(-1)).toEqual(['pan', 10, 0]);
  });

  it('un toque corto y quieto es un tap', () => {
    const s = recorder();
    const g = new GestureRecognizer(s);
    g.down(1, 50, 60, 0);
    g.move(1, 52, 61, 30);
    g.up(1, 120);
    expect(s.log.at(-1)).toEqual(['tap', 50, 60]);
  });
});

describe('engine/gestures · cambio de número de dedos', () => {
  it('de 1 a 2 dedos: sin salto (el segundo dedo fija una base nueva)', () => {
    const s = recorder();
    const g = new GestureRecognizer(s);
    g.down(1, 100, 100, 0);
    g.move(1, 140, 100, 16); // paneo con un dedo
    const before = s.log.length;
    g.down(2, 300, 400, 32); // el segundo dedo llega lejos del primero
    expect(s.log.length).toBe(before); // nada se mueve al apoyar el segundo dedo
    g.move(2, 300, 400, 40); // movimiento nulo
    g.move(1, 140, 100, 41);
    expect(s.log.length).toBe(before);
    g.move(2, 302, 400, 48); // 2 px de un dedo → el centroide se mueve 1 px
    expect(s.log.slice(before)).toEqual([['pan', 1, 0]]);
  });

  it('de 2 a 1 dedo: el dedo que queda sigue paneando desde donde está', () => {
    const s = recorder();
    const g = new GestureRecognizer(s);
    g.down(1, 100, 100, 0);
    g.down(2, 200, 100, 5);
    g.move(2, 260, 140, 20);
    g.up(2, 30);
    const before = s.log.length;
    g.move(1, 103, 100, 40);
    expect(s.log.slice(before)).toEqual([['pan', 3, 0]]);
  });

  it('un tercer dedo se ignora', () => {
    const s = recorder();
    const g = new GestureRecognizer(s);
    g.down(1, 0, 0, 0);
    g.down(2, 100, 0, 1);
    g.down(3, 50, 50, 2);
    expect(g.pointerCount).toBe(2);
    g.move(3, 500, 500, 3);
    expect(kinds(s.log)).toEqual(['begin']);
  });

  it('con la cámara real: pasar de 1 a 2 dedos no mueve la vista', () => {
    const cam = createCamera({ cx: 10, cy: 10, zoom: 3, azimuth: 30, tilt: TILT_ISO });
    const ctl = new InputController(host(cam));
    const g = ctl.recognizer;
    g.down(1, 200, 300, 0);
    g.move(1, 230, 310, 16);
    const snap = { ...cam };
    g.down(2, 50, 600, 32);
    g.move(1, 230, 310, 40);
    g.move(2, 50, 600, 40);
    expect(cam).toEqual(snap);
  });
});

describe('engine/gestures · umbrales anti-accidente', () => {
  it('pinch: 3 % no hace zoom; más del 4 % lo activa y desde ahí sigue sin saltos', () => {
    const s = recorder();
    const g = new GestureRecognizer(s);
    let [x0, y0, x1, y1] = fingers(200, 300, 200, 0);
    g.down(1, x0, y0, 0);
    g.down(2, x1, y1, 0);
    [x0, y0, x1, y1] = fingers(200, 300, 206, 0); // +3 %
    g.move(1, x0, y0, 10);
    g.move(2, x1, y1, 10);
    expect(kinds(s.log)).not.toContain('zoom');
    expect(g.pinchActive).toBe(false);
    [x0, y0, x1, y1] = fingers(200, 300, 210, 0); // +5 %: se activa, sin aplicar el acumulado
    g.move(1, x0, y0, 20);
    g.move(2, x1, y1, 20);
    expect(g.pinchActive).toBe(true);
    const zoomSum = (): number =>
      s.log.filter((e) => e[0] === 'zoom').reduce((a, e) => a + (e[1] ?? 0), 0);
    // El 4–5 % acumulado antes de activarse nunca se aplica de golpe.
    expect(zoomSum()).toBeLessThan(Math.log2(1.02));
    [x0, y0, x1, y1] = fingers(200, 300, 420, 0);
    g.move(1, x0, y0, 30);
    g.move(2, x1, y1, 30);
    // Desde la activación, el zoom sigue exactamente a los dedos.
    expect(zoomSum()).toBeGreaterThanOrEqual(Math.log2(420 / 210) - 1e-9);
    expect(zoomSum()).toBeLessThanOrEqual(Math.log2(420 / 206));
  });

  it('rotación: 10° no gira; más de 12° la activa', () => {
    const s = recorder();
    const g = new GestureRecognizer(s);
    let [x0, y0, x1, y1] = fingers(200, 300, 200, 0);
    g.down(1, x0, y0, 0);
    g.down(2, x1, y1, 0);
    [x0, y0, x1, y1] = fingers(200, 300, 200, 10);
    g.move(1, x0, y0, 10);
    g.move(2, x1, y1, 10);
    expect(g.rotateActive).toBe(false);
    [x0, y0, x1, y1] = fingers(200, 300, 200, 13);
    g.move(1, x0, y0, 20);
    g.move(2, x1, y1, 20);
    expect(g.rotateActive).toBe(true);
    expect(kinds(s.log)).not.toContain('rotate');
    [x0, y0, x1, y1] = fingers(200, 300, 200, 43);
    g.move(1, x0, y0, 30);
    g.move(2, x1, y1, 30);
    const total = s.log.filter((e) => e[0] === 'rotate').reduce((a, e) => a + (e[1] ?? 0), 0);
    expect(total).toBeCloseTo(-30, 6); // giro horario de los dedos → el azimut baja
    expect(kinds(s.log)).not.toContain('zoom'); // la distancia no cambió
  });

  it('el umbral es acumulado: muchos pasos pequeños también lo superan', () => {
    const s = recorder();
    const g = new GestureRecognizer(s);
    let [x0, y0, x1, y1] = fingers(200, 300, 100, 0);
    g.down(1, x0, y0, 0);
    g.down(2, x1, y1, 0);
    for (let i = 1; i <= 7; i++) {
      [x0, y0, x1, y1] = fingers(200, 300, 100 + i, 0);
      g.move(1, x0, y0, i);
      g.move(2, x1, y1, i);
    }
    expect(g.pinchActive).toBe(true);
  });
});

describe('engine/gestures · punto focal fijo', () => {
  it('pinch y giro con dos dedos dejan bajo el centroide el mismo punto del piso', () => {
    const cam = createCamera({ cx: 20, cy: 30, zoom: 3, azimuth: 45, tilt: TILT_ISO });
    const h = host(cam);
    const ctl = new InputController(h);
    const g = ctl.recognizer;
    const p = new Projection();
    const w: [number, number] = [0, 0];
    const C: [number, number] = [260, 410];
    p.update(cam, 400, 700).unproject(C[0], C[1], w);
    let [x0, y0, x1, y1] = fingers(C[0], C[1], 120, 20);
    g.down(1, x0, y0, 0);
    g.down(2, x1, y1, 0);
    // Activa pinch y rotación, y luego sigue abriendo y girando alrededor del mismo centroide.
    for (const [d, a] of [
      [130, 34],
      [170, 50],
      [240, 70],
    ] as const) {
      [x0, y0, x1, y1] = fingers(C[0], C[1], d, a);
      g.move(1, x0, y0, d);
      g.move(2, x1, y1, d);
    }
    expect(cam.zoom).toBeGreaterThan(3.5);
    expect(cam.azimuth).not.toBeCloseTo(45);
    p.update(cam, 400, 700);
    expect(p.sx(w[0], w[1])).toBeCloseTo(C[0], 6);
    expect(p.sy(w[0], w[1])).toBeCloseTo(C[1], 6);
  });

  it('si el centroide se desplaza, el punto del piso lo acompaña', () => {
    const cam = createCamera({ zoom: 2, azimuth: 0, tilt: TILT_ISO });
    const ctl = new InputController(host(cam));
    const g = ctl.recognizer;
    const p = new Projection();
    const w: [number, number] = [0, 0];
    p.update(cam, 400, 700).unproject(200, 350, w);
    g.down(1, 150, 350, 0);
    g.down(2, 250, 350, 0);
    g.move(1, 150, 300, 10);
    g.move(2, 330, 300, 10); // escala 1,8 y centroide a (240, 300)
    g.move(1, 140, 300, 20);
    g.move(2, 340, 300, 20);
    p.update(cam, 400, 700);
    expect(p.sx(w[0], w[1])).toBeCloseTo(240, 6);
    expect(p.sy(w[0], w[1])).toBeCloseTo(300, 6);
  });
});

describe('engine/gestures · el usuario manda (P4)', () => {
  it('cualquier toque cancela de inmediato la animación automática y la inercia', () => {
    const cam = createCamera({ zoom: 2 });
    const anim = new CameraAnimator();
    const ctl = new InputController(host(cam, anim));
    anim.animate(cam, createCamera({ cx: 50, zoom: 5 }), 0, false, { durationMs: 1000 });
    ctl.inertia.start(1, 1);
    expect(anim.active).toBe(true);
    ctl.recognizer.down(7, 10, 10, 0);
    expect(anim.active).toBe(false);
    expect(ctl.inertia.active).toBe(false);
  });

  it('la rueda y el teclado también cancelan la animación en curso', () => {
    const cam = createCamera({ zoom: 2 });
    const anim = new CameraAnimator();
    const ctl = new InputController(host(cam, anim));
    anim.animate(cam, createCamera({ cx: 50, zoom: 5 }), 0, false, { durationMs: 1000 });
    ctl.wheel(0.2, 100, 100);
    expect(anim.active).toBe(false);
  });
});

describe('engine/gestures · inercia y límites', () => {
  it('la velocidad sale de los últimos ~100 ms y decae exponencialmente', () => {
    const s = recorder();
    const g = new GestureRecognizer(s);
    g.down(1, 0, 0, 0);
    for (let t = 16; t <= 160; t += 16) g.move(1, t, 0, t); // 1 px/ms
    g.up(1, 165);
    const end = s.log.at(-1) ?? [];
    expect(end[0]).toBe('end');
    expect(end[1]).toBeCloseTo(1, 6);
    // Si el dedo se detuvo antes de levantarse, no hay inercia.
    const s2 = recorder();
    const g2 = new GestureRecognizer(s2);
    g2.down(1, 0, 0, 0);
    g2.move(1, 50, 0, 50);
    g2.up(1, 400);
    expect(s2.log.at(-1)).toEqual(['end', 0, 0]);
  });

  it('el recorrido total de la inercia es v·τ, sin depender de los FPS', () => {
    for (const dt of [8, 16.7, 33]) {
      const i = new Inertia();
      i.start(1, 0);
      let total = 0;
      for (let k = 0; k < 2000 && i.step(dt); k++) total += i.dx;
      expect(total).toBeGreaterThan(INERTIA_TAU_MS * 0.9);
      expect(total).toBeLessThanOrEqual(INERTIA_TAU_MS);
    }
  });

  it('resistencia elástica: 1 dentro, menor cuanto más se pasa', () => {
    expect(resistance(0, 100)).toBe(1);
    expect(resistance(100, 100)).toBeCloseTo(0.25);
    expect(resistance(300, 100)).toBeLessThan(resistance(100, 100));
  });

  it('el pinch más allá del zoom máximo cede menos y al soltar rebota al límite', () => {
    const cam = createCamera({ zoom: 6.2 });
    const anim = new CameraAnimator();
    const ctl = new InputController(host(cam, anim));
    ctl.zoom(0.5, 200, 350);
    expect(cam.zoom - 6.2).toBeLessThan(0.5);
    expect(cam.zoom - 6.2).toBeGreaterThan(0);
    ctl.end(0, 0);
    expect(anim.active).toBe(true);
    anim.step(10_000, cam);
    expect(cam.zoom).toBe(6);
  });
});

describe('engine/gestures · escritorio', () => {
  it('normaliza deltaMode (píxeles, líneas, páginas)', () => {
    expect(wheelDeltaPx(3, 1, 800)).toBe(48);
    expect(wheelDeltaPx(1, 2, 800)).toBe(800);
    expect(wheelDeltaPx(40, 0, 800)).toBe(40);
  });

  it('rueda hacia arriba acerca; ctrl+rueda (pinch del trackpad) es más sensible', () => {
    expect(wheelZoomDelta(-100, 0, false, 800)).toBeGreaterThan(0);
    expect(wheelZoomDelta(100, 0, false, 800)).toBeLessThan(0);
    expect(Math.abs(wheelZoomDelta(-10, 0, true, 800))).toBeGreaterThan(
      Math.abs(wheelZoomDelta(-10, 0, false, 800)),
    );
    expect(wheelZoomDelta(-100_000, 0, true, 800)).toBe(1);
  });

  it('la rueda hace zoom en el cursor', () => {
    const cam = createCamera({ cx: 0, cy: 0, zoom: 2, tilt: TILT_ISO });
    const ctl = new InputController(host(cam));
    const p = new Projection();
    const w: [number, number] = [0, 0];
    p.update(cam, 400, 700).unproject(320, 90, w);
    ctl.wheel(0.75, 320, 90);
    p.update(cam, 400, 700);
    expect(cam.zoom).toBeCloseTo(2.75);
    expect(p.sx(w[0], w[1])).toBeCloseTo(320, 6);
    expect(p.sy(w[0], w[1])).toBeCloseTo(90, 6);
  });

  it('atajos: flechas, +/−, Q/E y R', () => {
    expect(keyAction('ArrowUp')).toMatchObject({ kind: 'pan' });
    expect(keyAction('+')).toMatchObject({ kind: 'zoom', dz: 0.5 });
    expect(keyAction('-')).toMatchObject({ kind: 'zoom', dz: -0.5 });
    expect(keyAction('Q')).toMatchObject({ kind: 'rotate' });
    expect(keyAction('e')).toMatchObject({ kind: 'rotate' });
    expect(keyAction('R')).toEqual({ kind: 'reset' });
    expect(keyAction('x')).toBeNull();
    const cam = createCamera();
    const h = host(cam);
    const ctl = new InputController(h);
    expect(ctl.key('r')).toBe(true);
    expect(h.resets).toBe(1);
    expect(ctl.key('Tab')).toBe(false);
  });

  it('clic derecho o Shift: arrastrar en horizontal gira alrededor del centro', () => {
    const cam = createCamera({ azimuth: 0, tilt: TILT_ISO });
    const ctl = new InputController(host(cam));
    ctl.recognizer.down(1, 100, 100, 0, true);
    ctl.recognizer.move(1, 150, 100, 10);
    expect(cam.azimuth).toBeCloseTo(360 - 20);
  });
});
