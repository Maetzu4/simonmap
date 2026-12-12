// engine/layers and the on-demand loop: scene geometry from the real dataset, label collision,
// route geometry per leg, and "draw only when dirty".
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildingToSite } from '../../src/core/index';
import {
  buildRouteGeometry,
  buildScene,
  centroid,
  insidePolygon,
  RectSet,
} from '../../src/engine/layers/index';
import { Projection } from '../../src/engine/camera/index';
import { ViewModel } from '../../src/engine/view';
import { FRAME_AGAIN, FRAME_IDLE_ANIM, FRAME_INTERACTIVE, FrameLoop } from '../../src/engine/loop';
import { route, runtimeOf } from '../helpers/runtime';

const rt = runtimeOf();
const scene = buildScene(rt.index);

describe('engine/layers · escena', () => {
  it('tiene todos los pisos y bloques, con las áreas pasadas a metros SITE', () => {
    expect(scene.floors.size).toBe(rt.index.dataset.floors.length);
    expect(scene.buildings).toHaveLength(rt.index.dataset.buildings.length);
    const b = rt.index.buildings.get('s1.c');
    const fl = scene.floors.get('s1.c.p1');
    const src = rt.index.floors.get('s1.c.p1')?.areas[0];
    expect(b && fl && src).toBeTruthy();
    const [x, y] = buildingToSite(src!.polygon[0]!, b!.transform); // bloque C rotado −8°
    expect(fl!.areas[0]!.pts[0]).toBeCloseTo(x, 9);
    expect(fl!.areas[0]!.pts[1]).toBeCloseTo(y, 9);
  });

  it('las elevaciones y el rango de pisos del bloque salen del dataset', () => {
    const a = scene.buildingById.get('s1.a');
    expect(a?.groundZ).toBe(0);
    expect(a?.topZ).toBe(10.5); // azotea
    expect(scene.floors.get('s2.b.p4')?.elevation).toBe(10.5);
  });

  it('cada salón con código tiene etiqueta, ordenadas por prioridad', () => {
    const fl = scene.floors.get('s2.b.p4');
    const shorts = fl?.labels.map((l) => l.short) ?? [];
    expect(shorts).toEqual(expect.arrayContaining(['B401', 'B404']));
    const pr = fl?.labels.map((l) => l.priority) ?? [];
    expect([...pr].sort((p, q) => p - q)).toEqual(pr);
  });

  it('centroide y punto en polígono sobre arreglos planos', () => {
    const sq = new Float64Array([0, 0, 10, 0, 10, 10, 0, 10]);
    expect(centroid(sq)).toEqual([5, 5]);
    expect(insidePolygon(sq, 5, 5)).toBe(true);
    expect(insidePolygon(sq, 11, 5)).toBe(false);
    const ell = scene.buildingById.get('s1.a')!.footprint; // contorno en L del Bloque A
    expect(insidePolygon(ell, 40 + 45, 40 + 40)).toBe(false); // el hueco de la L
    expect(insidePolygon(ell, 40 + 10, 40 + 40)).toBe(true);
  });

  it('las calles exteriores son segmentos a nivel del suelo dentro de los límites', () => {
    expect(scene.streets.length % 4).toBe(0);
    expect(scene.streets.length).toBeGreaterThan(0);
    for (let i = 0; i < scene.streets.length; i += 2) {
      expect(scene.streets[i]).toBeGreaterThanOrEqual(scene.bounds.minX);
      expect(scene.streets[i]).toBeLessThanOrEqual(scene.bounds.maxX);
    }
  });
});

describe('engine/view · vista por defecto y toques', () => {
  const vp = { width: 390, height: 520 };

  it('el toque se resuelve con la proyección inversa sobre el piso activo (elevado)', () => {
    const view = new ViewModel(scene);
    view.setFloor('s2.b.p4');
    view.update(vp);
    const p = new Projection().update(view.defaultCam, vp.width, vp.height, view.zRef);
    const area = scene.floors.get('s2.b.p4')?.areas.find((a) => a.poiId === 's2.b.p4.poi-b404');
    const hit = view.hitArea(p, p.sx(area!.ax, area!.ay), p.sy(area!.ax, area!.ay, 10.5));
    expect(hit?.poiId).toBe('s2.b.p4.poi-b404');
    expect(view.hitArea(p, 2, 2)).toBeNull();
  });

  it('la vista por defecto usa el defaultAzimuth del bloque; la general mira al norte', () => {
    const view = new ViewModel(scene);
    view.setFloor('s1.c.p2');
    view.update(vp);
    expect(view.defaultCam.azimuth).toBe(37);
    expect(view.isDefault(view.defaultCam, vp)).toBe(true);
    expect(view.isDefault({ ...view.defaultCam, azimuth: 80 }, vp)).toBe(false);
    view.setFloor(null);
    view.update(vp);
    expect(view.defaultCam.azimuth).toBe(0);
  });
});

describe('engine/layers · etiquetas', () => {
  it('descarta por colisión y respeta el orden de llegada (prioridad)', () => {
    const r = new RectSet(8);
    expect(r.tryPlace(0, 0, 40, 16)).toBe(true);
    expect(r.tryPlace(30, 8, 40, 16)).toBe(false); // se solapa con la primera
    expect(r.tryPlace(40, 0, 40, 16)).toBe(true); // borde con borde: no se solapa
    expect(r.tryPlace(0, 16, 40, 16)).toBe(true);
    expect(r.count).toBe(3);
    r.clear();
    expect(r.tryPlace(30, 8, 40, 16)).toBe(true);
  });

  it('no crece: con la capacidad llena descarta', () => {
    const r = new RectSet(2);
    r.tryPlace(0, 0, 1, 1);
    r.tryPlace(10, 0, 1, 1);
    expect(r.tryPlace(20, 0, 1, 1)).toBe(false);
  });
});

describe('engine/layers · geometría de la ruta', () => {
  const { itinerary } = route(rt, 'site:s1', 'B404', 'standard');
  const geo = buildRouteGeometry(rt.index, scene, itinerary, 's2.b.p4.poi-b404');

  it('un tramo por paso, con piso por punto (−1 en exterior)', () => {
    expect(geo.legs).toHaveLength(itinerary.legs.length);
    const outdoor = geo.legs.find((l) => l.kind === 'outdoor');
    expect(outdoor?.viewFloorId).toBeNull();
    expect([...(outdoor?.floors ?? [])].every((f) => f === -1)).toBe(true);
  });

  it('el tramo vertical muestra el piso de llegada y el destino queda en el Piso 4', () => {
    const v = geo.legs.find((l) => l.kind === 'vertical');
    expect(v?.viewFloorId).toBe('s2.b.p4');
    expect(geo.toFloor).toBe(scene.floorIndex.get('s2.b.p4'));
    expect(geo.to[2]).toBeCloseTo(10.5);
  });
});

describe('engine/loop · render bajo demanda', () => {
  let queue: FrameRequestCallback[] = [];
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => queue.push(cb));
  vi.stubGlobal('cancelAnimationFrame', () => {
    queue = [];
  });
  afterEach(() => {
    queue = [];
  });
  const flush = (t: number): void => {
    const q = queue;
    queue = [];
    q.forEach((cb) => cb(t));
  };

  it('sin cambios no pide frames; invalidar varias veces pide uno solo', () => {
    let draws = 0;
    const loop = new FrameLoop(
      () => (draws++, 0),
      () => 0,
    );
    expect(queue).toHaveLength(0);
    loop.invalidate();
    loop.invalidate();
    expect(queue).toHaveLength(1);
    flush(16);
    expect(draws).toBe(1);
    expect(queue).toHaveLength(0); // en reposo: el bucle se detiene
  });

  it('mientras la cámara se mueve sigue pidiendo frames y los cuenta para los FPS', () => {
    let n = 0;
    const loop = new FrameLoop(
      () => (++n < 5 ? FRAME_AGAIN | FRAME_INTERACTIVE : 0),
      () => 0,
    );
    loop.invalidate();
    for (let t = 16; queue.length; t += 16) flush(t);
    expect(n).toBe(5);
    const s = loop.refreshStats(16 * 5);
    expect(s.fps).toBeCloseTo(62.5, 0);
  });

  it('una decoración en reposo (guiones de la ruta) se limita a ~30 fps', () => {
    let draws = 0;
    const loop = new FrameLoop(
      () => (draws++, FRAME_IDLE_ANIM),
      () => 0,
    );
    loop.invalidate();
    for (let t = 8; t <= 1000; t += 8) flush(t); // pantalla de 120 Hz
    expect(draws).toBeGreaterThan(24);
    expect(draws).toBeLessThan(34);
    loop.stop();
  });
});
