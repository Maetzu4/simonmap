// engine/camera (REGLAS §6): projection and inverse; shortest-arc azimuth; van Wijk.
import { describe, expect, it } from 'vitest';
import {
  CameraAnimator,
  clampCamera,
  createCamera,
  frameBounds,
  interpolateCamera,
  lerpAngleDeg,
  panBy,
  Projection,
  REDUCED_MOTION_FADE_MS,
  rotateAbout,
  shortestDeltaDeg,
  TILT_2D,
  TILT_ISO,
  vanWijk,
  zoomAbout,
  type ViewSample,
} from '../../src/engine/camera/index';

const VP = { width: 400, height: 700 };
const out: [number, number] = [0, 0];

describe('engine/camera · proyección', () => {
  it('2D cenital con azimut 0: Norte arriba, Este a la derecha, centro en el medio', () => {
    const cam = createCamera({ cx: 10, cy: 20, zoom: 3, azimuth: 0, tilt: TILT_2D });
    const p = new Projection().update(cam, VP.width, VP.height);
    expect(p.sx(10, 20)).toBeCloseTo(200);
    expect(p.sy(10, 20)).toBeCloseTo(350);
    expect(p.sx(11, 20) - p.sx(10, 20)).toBeCloseTo(8); // 2^3 px por metro hacia el Este
    expect(p.sy(10, 21) - p.sy(10, 20)).toBeCloseTo(-8); // el Norte sube en pantalla
  });

  it('isométrico: el suelo se achata a sin(tilt) y la elevación sube en pantalla', () => {
    const cam = createCamera({ zoom: 2, azimuth: 0, tilt: TILT_ISO });
    const p = new Projection().update(cam, VP.width, VP.height, 0);
    expect(p.sy(0, 1) - p.sy(0, 0)).toBeCloseTo(-4 * 0.5);
    expect(p.sy(0, 0, 3) - p.sy(0, 0, 0)).toBeCloseTo(-3 * 4 * Math.cos(Math.PI / 6));
    const flat = new Projection().update({ ...cam, tilt: TILT_2D }, VP.width, VP.height);
    expect(flat.sy(0, 0, 3)).toBeCloseTo(flat.sy(0, 0, 0)); // en 2D los pisos no se separan
  });

  it('azimut 90: el Este queda arriba y el Norte a la izquierda', () => {
    const cam = createCamera({ zoom: 0, azimuth: 90, tilt: TILT_2D });
    const p = new Projection().update(cam, VP.width, VP.height);
    expect(p.sy(1, 0) - p.sy(0, 0)).toBeCloseTo(-1);
    expect(p.sx(0, 1) - p.sx(0, 0)).toBeCloseTo(-1);
  });

  it('ida y vuelta pantalla ↔ metros del piso activo, con rotación, inclinación y elevación', () => {
    for (const azimuth of [0, 37, 145, 290]) {
      for (const tilt of [TILT_ISO, 55, TILT_2D]) {
        const cam = createCamera({ cx: 40, cy: 55, zoom: 2.7, azimuth, tilt, floorSpread: 1.4 });
        const p = new Projection().update(cam, VP.width, VP.height, 7.5);
        for (const [x, y] of [
          [40, 55],
          [12.3, 80.1],
          [-30, 4],
        ] as const) {
          p.unproject(p.sx(x, y), p.sy(x, y), out);
          expect(out[0]).toBeCloseTo(x, 9);
          expect(out[1]).toBeCloseTo(y, 9);
          // Otro plano (piso 3,5 m más arriba).
          p.unproject(p.sx(x, y), p.sy(x, y, 11), out, 11);
          expect(out[0]).toBeCloseTo(x, 9);
          expect(out[1]).toBeCloseTo(y, 9);
        }
      }
    }
  });

  it('el piso activo (zRef) queda centrado aunque esté elevado', () => {
    const cam = createCamera({ cx: 5, cy: 5, zoom: 3, tilt: TILT_ISO });
    const p = new Projection().update(cam, VP.width, VP.height, 10.5);
    expect(p.sx(5, 5)).toBeCloseTo(200);
    expect(p.sy(5, 5, 10.5)).toBeCloseTo(350);
  });
});

describe('engine/camera · operaciones con punto focal', () => {
  it('zoomAbout mantiene fijo el punto bajo el foco', () => {
    const cam = createCamera({ cx: 30, cy: 40, zoom: 2, azimuth: 33, tilt: TILT_ISO });
    const p = new Projection();
    p.update(cam, VP.width, VP.height).unproject(310, 120, out);
    const [wx, wy] = out;
    zoomAbout(cam, VP, 1.3, 310, 120);
    p.update(cam, VP.width, VP.height);
    expect(p.sx(wx, wy)).toBeCloseTo(310, 6);
    expect(p.sy(wx, wy)).toBeCloseTo(120, 6);
    expect(cam.zoom).toBeCloseTo(3.3);
  });

  it('rotateAbout mantiene fijo el pivote', () => {
    const cam = createCamera({ cx: 0, cy: 0, zoom: 3, azimuth: 350, tilt: 50 });
    const p = new Projection();
    p.update(cam, VP.width, VP.height).unproject(90, 500, out);
    const [wx, wy] = out;
    rotateAbout(cam, VP, 25, 90, 500);
    expect(cam.azimuth).toBeCloseTo(15);
    p.update(cam, VP.width, VP.height);
    expect(p.sx(wx, wy)).toBeCloseTo(90, 6);
    expect(p.sy(wx, wy)).toBeCloseTo(500, 6);
  });

  it('panBy mueve el contenido exactamente lo que se mueve el dedo', () => {
    const cam = createCamera({ cx: 3, cy: 4, zoom: 2.5, azimuth: 120, tilt: TILT_ISO });
    const p = new Projection().update(cam, VP.width, VP.height);
    const x0 = p.sx(10, 10);
    const y0 = p.sy(10, 10);
    panBy(cam, VP, 37, -21);
    p.update(cam, VP.width, VP.height);
    expect(p.sx(10, 10) - x0).toBeCloseTo(37, 6);
    expect(p.sy(10, 10) - y0).toBeCloseTo(-21, 6);
  });

  it('frameBounds encuadra la caja dentro del viewport con el azimut actual', () => {
    const cam = createCamera({ azimuth: 45, tilt: TILT_ISO });
    const box = { minX: 0, minY: 0, maxX: 50, maxY: 30 };
    frameBounds(cam, VP, box, 20);
    const p = new Projection().update(cam, VP.width, VP.height);
    for (const [x, y] of [
      [0, 0],
      [50, 0],
      [0, 30],
      [50, 30],
    ] as const) {
      expect(p.sx(x, y)).toBeGreaterThanOrEqual(20 - 1e-6);
      expect(p.sx(x, y)).toBeLessThanOrEqual(380 + 1e-6);
      expect(p.sy(x, y)).toBeGreaterThanOrEqual(20 - 1e-6);
      expect(p.sy(x, y)).toBeLessThanOrEqual(680 + 1e-6);
    }
    expect(cam.cx).toBe(25);
    expect(cam.cy).toBe(15);
  });

  it('clampCamera devuelve el destino del rebote dentro de los límites', () => {
    const cam = createCamera({ cx: -50, cy: 500, zoom: 9 });
    const t = clampCamera(cam, { minX: 0, minY: 0, maxX: 100, maxY: 100 }, 0, 7, createCamera());
    expect([t.cx, t.cy, t.zoom]).toEqual([0, 100, 7]);
  });
});

describe('engine/camera · interpolación', () => {
  it('el azimut va por el camino corto', () => {
    expect(shortestDeltaDeg(350, 10)).toBeCloseTo(20);
    expect(shortestDeltaDeg(10, 350)).toBeCloseTo(-20);
    expect(lerpAngleDeg(350, 10, 0.5)).toBeCloseTo(0);
    expect(lerpAngleDeg(10, 350, 0.25)).toBeCloseTo(5);
    expect(lerpAngleDeg(170, 200, 0.5)).toBeCloseTo(185);
    expect(lerpAngleDeg(0, 270, 0.5)).toBeCloseTo(315); // −90° y no +270°
  });

  it('el zoom se interpola en espacio logarítmico (la escala es geométrica)', () => {
    const a = createCamera({ zoom: 1 });
    const b = createCamera({ zoom: 5 });
    const m = interpolateCamera(a, b, 0.5, createCamera());
    expect(m.zoom).toBe(3);
    expect(Math.pow(2, m.zoom)).toBeCloseTo(Math.sqrt(2 * 32));
  });
});

describe('engine/camera · van Wijk', () => {
  const s: ViewSample = { x: 0, y: 0, w: 0 };

  it('empieza y termina exactamente en las vistas pedidas', () => {
    const path = vanWijk(0, 0, 50, 300, 40, 80);
    path.sample(0, s);
    expect([s.x, s.y, s.w]).toEqual([0, 0, 50].map((v) => expect.closeTo(v, 9)));
    path.sample(1, s);
    expect([s.x, s.y, s.w]).toEqual([300, 40, 80]);
    expect(path.length).toBeGreaterThan(0);
  });

  it('entre puntos lejanos se aleja a mitad de camino (ancho mayor que en los extremos)', () => {
    const path = vanWijk(0, 0, 40, 600, 0, 40);
    path.sample(0.5, s);
    expect(s.w).toBeGreaterThan(40 * 3);
    expect(s.x).toBeCloseTo(300, 6); // simétrico
  });

  it('el centro avanza de forma monótona hacia el destino', () => {
    const path = vanWijk(10, 10, 30, 410, 310, 120);
    let prev = -Infinity;
    for (let i = 0; i <= 20; i++) {
      path.sample(i / 20, s);
      const d = Math.hypot(s.x - 10, s.y - 10);
      expect(d).toBeGreaterThanOrEqual(prev - 1e-9);
      prev = d;
    }
  });

  it('mismo centro: zoom puro y exponencial', () => {
    const path = vanWijk(5, 5, 100, 5, 5, 25);
    path.sample(0.5, s);
    expect(s.w).toBeCloseTo(50, 6);
    expect([s.x, s.y]).toEqual([5, 5]);
    expect(path.length).toBeCloseTo(Math.log(4) / Math.SQRT2, 9);
  });
});

describe('engine/camera · animador', () => {
  it('llega al destino, termina y se puede cancelar', () => {
    const cam = createCamera({ zoom: 2, azimuth: 350 });
    const target = createCamera({ cx: 4, zoom: 3, azimuth: 20 });
    const anim = new CameraAnimator();
    anim.animate(cam, target, 0, false, { durationMs: 400 });
    expect(anim.active).toBe(true);
    anim.step(200, cam);
    expect(cam.azimuth).toBeCloseTo(5);
    anim.step(400, cam);
    expect(anim.active).toBe(false);
    expect([cam.cx, cam.zoom, cam.azimuth]).toEqual([4, 3, 20]);

    anim.animate(cam, createCamera({ zoom: 6 }), 1000, false, { durationMs: 400 });
    anim.step(1100, cam);
    anim.cancel();
    const z = cam.zoom;
    expect(anim.step(1300, cam)).toBe(false);
    expect(cam.zoom).toBe(z);
  });

  it('prefers-reduced-motion: salta al destino y hace un fundido de 150 ms', () => {
    const cam = createCamera({ zoom: 1 });
    const anim = new CameraAnimator();
    anim.animate(cam, createCamera({ zoom: 4, cx: 9 }), 500, true);
    expect([cam.zoom, cam.cx]).toEqual([4, 9]);
    expect(anim.active).toBe(false);
    expect(anim.fadeAlpha(500)).toBe(0);
    expect(anim.fadeAlpha(500 + REDUCED_MOTION_FADE_MS / 2)).toBeCloseTo(0.5);
    expect(anim.step(560, cam)).toBe(true);
    expect(anim.step(500 + REDUCED_MOTION_FADE_MS, cam)).toBe(false);
  });

  it('usa la trayectoria van Wijk cuando el destino está lejos', () => {
    const cam = createCamera({ cx: 0, zoom: 3 });
    const anim = new CameraAnimator();
    anim.animate(cam, createCamera({ cx: 400, zoom: 3 }), 0, false, {
      durationMs: 1000,
      viewportWidth: 400,
      easing: (t) => t,
    });
    anim.step(500, cam);
    expect(cam.zoom).toBeLessThan(2); // se alejó a mitad de camino
    anim.step(1000, cam);
    expect([cam.cx, cam.zoom]).toEqual([400, 3]);
  });
});
