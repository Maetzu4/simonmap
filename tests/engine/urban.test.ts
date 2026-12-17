// F5 (ARQUITECTURA §7.3, layers 1–2 and 7): the urban basemap, the three kinds of street
// crossing with their ramp warnings, the inactive prisms sorted by depth together with the idle
// links, and the site / block / street labels by zoom. Drawing runs against a recording fake
// 2D context; the real assets/urban/basemap.json is used.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createCamera } from '../../src/engine/camera/index';
import {
  buildRouteGeometry,
  buildScene,
  createFrameState,
  drawBase,
  drawLabels,
  drawUrban,
  GLYPH_MIN_SCALE,
  inactiveOrder,
  insidePolygon,
  LIGHT_PALETTE,
  measureLabels,
  parseBasemap,
  type FrameState,
} from '../../src/engine/layers/index';
import { ROOT } from '../helpers/bundle';
import { route, runtimeOf } from '../helpers/runtime';

const basemapJson: unknown = JSON.parse(
  readFileSync(join(ROOT, 'assets/urban/basemap.json'), 'utf8'),
);
const rt = runtimeOf();
const features = parseBasemap(basemapJson);
const scene = buildScene(rt.index, features);
const u = scene.urban;
measureLabels(fakeCtx([]), scene);

interface Op {
  op: string;
  style: string;
  text?: string;
}

/** Records fills (with their colour), strokes and text. */
function fakeCtx(ops: Op[]): CanvasRenderingContext2D {
  const st: Record<string | symbol, unknown> = { globalAlpha: 1, fillStyle: '', strokeStyle: '' };
  return new Proxy(st, {
    get(t, k) {
      if (k in t) return t[k];
      if (k === 'fill') return () => ops.push({ op: 'fill', style: String(t.fillStyle) });
      if (k === 'stroke') return () => ops.push({ op: 'stroke', style: String(t.strokeStyle) });
      if (k === 'fillText')
        return (text: string) => ops.push({ op: 'text', style: String(t.fillStyle), text });
      if (k === 'measureText') return (s: string) => ({ width: s.length * 7 });
      return () => undefined;
    },
    set(t, k, v) {
      t[k] = v;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
}

function frame(zoom: number, cx: number, cy: number, floorId: string | null = null, az = 0) {
  const ops: Op[] = [];
  const f: FrameState = createFrameState(fakeCtx(ops));
  const fl = floorId ? scene.floors.get(floorId)! : null;
  f.proj.update(createCamera({ zoom, cx, cy, azimuth: az }), 393, 600, fl?.elevation ?? 0);
  f.floor = fl;
  f.building = fl ? scene.buildingById.get(fl.buildingId)! : null;
  f.indoor = fl ? 1 : 0;
  f.trace = [];
  return { f, ops };
}

describe('engine/layers · mapa base urbano', () => {
  it('lee el mapa base real: sedes, calzadas, andenes, plazoletas y zonas verdes', () => {
    expect(u.sites).toHaveLength(2);
    expect(u.streets.length).toBeGreaterThanOrEqual(3);
    expect(u.sidewalks.length).toBeGreaterThanOrEqual(4);
    expect(u.greens.length).toBeGreaterThan(0);
    expect(u.plazas.length).toBeGreaterThan(0);
    // The closing point of the GeoJSON ring is dropped.
    const s1 = features.find((f) => f.id === 's1')!;
    expect(s1.ring.length).toBe(8);
    expect(u.siteLabels.map((l) => l.full)).toEqual(['Sede 1', 'Sede 2']);
    expect(u.streetLabels.map((s) => s.label.full)).toContain('Vía entre sedes');
  });

  it('un mapa base inválido se degrada a «sin mapa base» sin romper la escena', () => {
    expect(parseBasemap(null)).toEqual([]);
    expect(parseBasemap({ features: 'x' })).toEqual([]);
    const bad = {
      features: [
        { properties: { kind: 'lake' }, geometry: { type: 'Polygon', coordinates: [[[0, 0]]] } },
        { properties: { kind: 'green' }, geometry: { type: 'Point', coordinates: [0, 0] } },
        { properties: { kind: 'green' }, geometry: { type: 'Polygon', coordinates: [[[0, 0]]] } },
        {
          properties: { kind: 'green' },
          geometry: {
            type: 'Polygon',
            coordinates: [
              [
                [0, 0],
                [5, 0],
                [5, 5],
                [0, 0],
              ],
            ],
          },
        },
      ],
    };
    expect(parseBasemap(bad).map((f) => f.kind)).toEqual(['green']);
    const bare = buildScene(rt.index);
    expect(bare.urban.sites).toHaveLength(0);
    expect(bare.urban.crossings).toHaveLength(3); // the crossings come from the graph
  });

  it('las sedes contienen sus bloques y el grafo exterior no cae sobre las calzadas', () => {
    for (const b of scene.buildings) {
      const ring = features.find((f) => f.kind === 'site' && f.id === b.siteId)!.ring;
      for (let i = 0; i < b.footprint.length; i += 2)
        expect(insidePolygon(ring, b.footprint[i]!, b.footprint[i + 1]!)).toBe(true);
    }
    // Paths and sidewalks (not crossings) never run inside a carriageway.
    const s = scene.streets;
    for (let i = 0; i < s.length; i += 4) {
      const mx = (s[i]! + s[i + 2]!) / 2;
      const my = (s[i + 1]! + s[i + 3]!) / 2;
      expect(u.streets.some((r) => insidePolygon(r, mx, my))).toBe(false);
    }
  });
});

describe('engine/layers · cruces peatonales', () => {
  const byKind = (k: string) => u.crossings.find((c) => c.kind === k)!;

  it('distingue semaforizado, cebra y no controlado con sus rampas', () => {
    expect(u.crossings.map((c) => [c.kind, c.curbRamps])).toEqual(
      expect.arrayContaining([
        ['signalized', true],
        ['zebra', false],
        ['uncontrolled', null],
      ]),
    );
    expect(byKind('zebra').bars.length).toBeGreaterThan(8 * 10); // > 10 bars across 28 m
    expect(byKind('signalized').bars.length).toBe(0);
    expect(byKind('uncontrolled').bars.length).toBe(0);
  });

  it('la franja pintada se recorta a la calzada (no invade los andenes)', () => {
    for (const c of u.crossings) {
      for (let i = 0; i < 8; i += 2) {
        expect(c.band[i]).toBeGreaterThanOrEqual(200.9);
        expect(c.band[i]).toBeLessThanOrEqual(229.1);
      }
    }
  });

  it('el tramo «cross» de la ruta Sede 1 → Sede 2 conoce su cruce', () => {
    const it = route(rt, 's1.a.p2.poi-a204', 's2.b.p3.poi-b301', 'standard').itinerary;
    const g = buildRouteGeometry(rt.index, scene, it, null);
    const cross = g.legs.find((l) => l.kind === 'cross')!;
    expect(u.crossings[cross.crossing]?.kind).toBe('signalized');
    expect(g.legs.filter((l) => l.kind !== 'cross').every((l) => l.crossing === -1)).toBe(true);
  });

  it('avisos de rampas: «!» sin rampas y «?» sin verificar; semáforos en ambos extremos', () => {
    const { f, ops } = frame(2, 215, 75);
    drawUrban(f, scene);
    const texts = ops.filter((o) => o.op === 'text').map((o) => o.text);
    expect(texts.filter((t) => t === '!')).toHaveLength(2); // zebra, both ends
    expect(texts.filter((t) => t === '?')).toHaveLength(2); // uncontrolled, both ends
    expect(ops.filter((o) => o.style === LIGHT_PALETTE.danger)).toHaveLength(2);
    expect(ops.filter((o) => o.style === LIGHT_PALETTE.warn)).toHaveLength(2);
    expect(ops.filter((o) => o.style === LIGHT_PALETTE.signal)).toHaveLength(0); // fillRect
  });

  it('lejos solo se marcan los avisos del cruce activo, resaltado con el color de la ruta', () => {
    const far = Math.log2(GLYPH_MIN_SCALE) - 1;
    const { f, ops } = frame(far, 215, 75);
    drawUrban(f, scene);
    expect(ops.some((o) => o.op === 'text')).toBe(false);
    const zebra = u.crossings.findIndex((c) => c.kind === 'zebra');
    const b = frame(far, 215, 75);
    b.f.activeCrossing = zebra;
    drawUrban(b.f, scene);
    expect(b.ops.filter((o) => o.op === 'text').map((o) => o.text)).toEqual(['!', '!']);
    expect(b.ops.some((o) => o.style === LIGHT_PALETTE.routeActive)).toBe(true);
  });
});

describe('engine/layers · prismas y profundidad', () => {
  it('en la vista urbana todos los bloques son prismas con muros y techo', () => {
    const { f, ops } = frame(1, 200, 60);
    drawBase(f, scene);
    expect(ops.filter((o) => o.op === 'fill' && o.style === LIGHT_PALETTE.wall)).toHaveLength(
      scene.buildings.length,
    );
    expect(ops.filter((o) => o.op === 'fill' && o.style === LIGHT_PALETTE.building)).toHaveLength(
      scene.buildings.length,
    );
  });

  it('con un piso activo, el resto de bloques sigue siendo prisma (y el activo no)', () => {
    const { f, ops } = frame(3, 280, 35, 's2.b.p2');
    drawBase(f, scene);
    const walls = ops.filter((o) => o.op === 'fill' && o.style === LIGHT_PALETTE.wall);
    expect(walls).toHaveLength(scene.buildings.length - 1);
  });

  it('bloques y pasarelas inactivas se ordenan de atrás hacia delante por profundidad', () => {
    const order = new Int32Array(16);
    const nb = scene.buildings.length;
    const depth = (f: FrameState, i: number) => {
      const b = i < nb ? scene.buildings[i]!.bounds : scene.links[i - nb]!.bounds;
      return f.proj.sy((b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2, 0);
    };
    for (const az of [0, 90, 180, 270, 45]) {
      const { f } = frame(1, 200, 60, null, az);
      const n = inactiveOrder(f, scene, order);
      expect(n).toBe(nb + scene.links.length);
      for (let k = 1; k < n; k++)
        expect(depth(f, order[k]!)).toBeGreaterThanOrEqual(depth(f, order[k - 1]!));
    }
  });

  it('las pasarelas se cortan en el contorno de los bloques que unen', () => {
    for (const l of scene.links) {
      const a = scene.buildingById.get(l.buildingA)!;
      expect(l.cutA).toBeGreaterThanOrEqual(0);
      expect(l.cutB).toBeLessThanOrEqual(l.len);
      expect(l.cutA).toBeLessThanOrEqual(l.cutB);
      expect(insidePolygon(a.footprint, l.pts[0]!, l.pts[1]!)).toBe(l.cutA > 0);
    }
    // The covered walkway B – Coliseo ends inside the Coliseo: that piece goes under its prism.
    const w = scene.links.find((l) => l.id === 's2.lk-b-coliseo')!;
    expect(w.cutB).toBeLessThan(w.len);
  });
});

describe('engine/layers · etiquetas por zoom', () => {
  const texts = (f: FrameState, ops: Op[]) => {
    drawLabels(f, scene, null);
    return ops.filter((o) => o.op === 'text').map((o) => o.text ?? '');
  };

  it('lejos: las sedes ganan; los bloques entran si no chocan', () => {
    const { f, ops } = frame(0, 200, 60);
    const t = texts(f, ops);
    expect(t).toEqual(expect.arrayContaining(['Sede 1', 'Sede 2']));
    expect(t.indexOf('Sede 1')).toBeLessThan(t.findIndex((x) => x.startsWith('Bloque')));
  });

  it('cerca de un piso: sin sedes; salones, bloques y calles visibles', () => {
    const { f, ops } = frame(3.2, 215, 40, 's1.c.p1');
    const t = texts(f, ops);
    expect(t.some((x) => x.startsWith('Sede'))).toBe(false);
    expect(t).toContain('Vía entre sedes');
    const near = frame(3.2, 120, 50, 's1.c.p1');
    expect(texts(near.f, near.ops).some((x) => x.startsWith('C1'))).toBe(true);
  });

  it('ninguna etiqueta colocada se solapa con otra', () => {
    const { f } = frame(0.6, 200, 60);
    const boxes: number[][] = [];
    const ctx = f.ctx as unknown as Record<string, unknown>;
    ctx.fillText = (s: string, x: number, y: number) =>
      boxes.push([x - s.length * 3.5, y, s.length * 7]);
    drawLabels(f, scene, null);
    expect(boxes.length).toBeGreaterThan(2);
    for (let i = 0; i < boxes.length; i++)
      for (let j = i + 1; j < boxes.length; j++) {
        const [x1, y1, w1] = boxes[i]!;
        const [x2, y2, w2] = boxes[j]!;
        const overlap = x1! < x2! + w2! && x2! < x1! + w1! && Math.abs(y1! - y2!) < 16;
        expect(overlap).toBe(false);
      }
  });
});
