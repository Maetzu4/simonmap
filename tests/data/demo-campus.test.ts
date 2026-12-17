// tests/data — the fictional demo campus of v0.7.0 (data 0.2.0): every case of the engine is
// present and reachable, and the demo label can be removed from the data alone (D-35).
import { describe, expect, it } from 'vitest';
import { search } from '../../src/core/index';
import { validateBundle } from '../../scripts/lib/validate-bundle';
import basemap from '../../assets/urban/basemap.json';
import { building, realBundle } from '../helpers/bundle';
import { at, OFF_PEAK, route, runtimeOf } from '../helpers/runtime';

const rt = runtimeOf();
const first = (q: string): string | undefined => search(rt.index, q, { limit: 5 }).results[0]?.id;

describe('mapa demostrativo · datos completos', () => {
  const { issues } = validateBundle(realBundle());

  it('sin errores y sin advertencias salvo el cruce con rampas no verificadas (W003)', () => {
    expect(issues.errors).toEqual([]);
    expect(new Set(issues.items.map((i) => i.code))).toEqual(new Set(['W003']));
  });

  it('cada piso tiene una distribución completa: pasillos, salones y áreas con su POI', () => {
    for (const f of rt.index.dataset.floors) {
      const areas = f.areas;
      expect(areas.length, f.id).toBeGreaterThanOrEqual(f.kind === 'roof' ? 3 : 4);
      for (const a of areas) if (a.poi) expect(rt.index.pois.get(a.poi)?.area, a.id).toBe(a.id);
    }
    const kinds = new Set(rt.index.dataset.floors.flatMap((f) => f.areas.map((a) => a.kind)));
    for (const k of ['room', 'corridor', 'restroom', 'stairwell', 'void', 'green', 'terrace']) {
      expect(kinds, k).toContain(k);
    }
  });

  it('servicios en cada sede: baños, cafetería, recepción, laboratorios, teatro y coliseo', () => {
    const cats = (site: string): Set<string> =>
      new Set(rt.index.dataset.pois.filter((p) => p.siteId === site).map((p) => p.category));
    for (const c of ['bano', 'cafeteria', 'recepcion', 'laboratorio', 'teatro', 'salon']) {
      expect(cats('s1'), c).toContain(c);
      expect(cats('s2'), c).toContain(c);
    }
    expect(cats('s1')).toContain('sala-profesores');
    expect(cats('s2')).toContain('coliseo');
  });

  it('Bloque B: 4 pisos con ascensor, escalera y rampa; Bloque C sin ascensor', () => {
    const b = building(realBundle(), 's2.b');
    expect(b.floors).toHaveLength(4);
    expect(new Set(b.connectors.map((c) => c.kind))).toEqual(
      new Set(['elevator', 'stairs', 'ramp']),
    );
    expect(building(realBundle(), 's1.c').connectors.map((c) => c.kind)).toEqual(['stairs']);
  });

  it('el sello «Mapa demostrativo» vive en campus.json y se quita borrando campus.demo', () => {
    expect(rt.index.dataset.campus.demo?.label).toBe('Mapa demostrativo');
    const b = realBundle();
    delete b.campus.data.demo;
    expect(validateBundle(b).issues.errors).toEqual([]);
    expect(runtimeOf(b).index.dataset.campus.demo).toBeUndefined();
  });

  it('mapa base: Calle Principal entre sedes, andenes, plazoletas y zonas verdes', () => {
    const kinds = basemap.features.map((f) => f.properties.kind);
    for (const k of ['site', 'street', 'sidewalk', 'green', 'plaza']) expect(kinds).toContain(k);
    const names = basemap.features.map((f) => (f.properties as { name?: string }).name);
    expect(names).toContain('Calle Principal');
    expect(names).toContain('Parqueadero de la Sede 1');
  });

  it('cruces de los 3 tipos y al menos uno con curbRamps false y otro null', () => {
    const xs = realBundle().exterior.data.edges.filter((e) => e.kind === 'crossing');
    expect(new Set(xs.map((e) => e.crossing))).toEqual(
      new Set(['signalized', 'zebra', 'uncontrolled']),
    );
    expect(xs.some((e) => e.curbRamps === false)).toBe(true);
    expect(xs.some((e) => e.curbRamps === null || e.curbRamps === undefined)).toBe(true);
  });
});

describe('mapa demostrativo · búsqueda', () => {
  it('códigos probables', () => {
    for (const code of ['A101', 'A204', 'A301', 'B101', 'B204', 'B301', 'B404', 'C201', 'C301']) {
      expect(rt.index.pois.get(first(code) ?? '')?.code, code).toBe(code);
    }
  });

  it('alias en español sin tildes', () => {
    expect(first('quimica')).toBe('s2.b.p3.poi-b301');
    expect(first('enfermeria')).toBe('s1.c.p1.poi-enfermeria');
    expect(first('porteria')).toBe('s1.a.p1.poi-porteria');
    expect(first('biblio')).toBe('s2.b.p1.poi-biblioteca');
    const cafe = search(rt.index, 'cafeteria', { limit: 10 }).results.map((r) => r.id);
    expect(cafe).toEqual(
      expect.arrayContaining(['s1.a.p1.poi-cafeteria', 's2.b.p1.poi-cafeteria']),
    );
    expect(search(rt.index, 'banos', { limit: 30 }).results.length).toBeGreaterThanOrEqual(10);
  });
});

describe('mapa demostrativo · rutas', () => {
  it('recorrido continuo Sede 1 → calle → Sede 2', () => {
    const kinds = route(rt, 'site:s1', 'B301', 'standard').itinerary.legs.map((l) => l.kind);
    const exit = kinds.indexOf('exit');
    const cross = kinds.indexOf('cross');
    const enter = kinds.indexOf('enter');
    expect(exit).toBeGreaterThanOrEqual(0);
    expect(cross).toBeGreaterThan(exit);
    expect(enter).toBeGreaterThan(cross);
    expect(kinds.at(-1)).toBe('arrive');
  });

  it('destino de asistencia: C301 en modo accesible termina en la Portería del Bloque C', () => {
    const last = route(rt, 'site:s1', 'C301', 'accessible').itinerary.legs.at(-1);
    expect(last?.kind).toBe('assist');
    expect(last?.alert?.destination).toBe('Sede 1 · Bloque C · Piso 3 · Salón C301');
  });

  it('rampa del Bloque B: en hora pico la ruta accesible la prefiere al ascensor', () => {
    const vertical = (when: ReturnType<typeof at>): string | undefined =>
      route(rt, 'site:s2', 'B204', 'accessible', when).itinerary.legs.find(
        (l) => l.kind === 'vertical',
      )?.text;
    expect(vertical(OFF_PEAK)).toMatch(/Ascensor del Bloque B/);
    expect(vertical(at('2026-11-30T07:55'))).toMatch(/rampa/);
  });
});
