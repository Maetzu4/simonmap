// core/routing — REGLAS_DESARROLLO.md §6.
import { describe, expect, it } from 'vitest';
import { RouteNotFound, UnknownId, arcCost, type Arc } from '../../src/core/index';
import { building, floor, realBundle, withAlternateTunnelAccess } from '../helpers/bundle';
import { OFF_PEAK, at, route, runtimeOf, visited } from '../helpers/runtime';

const rt = runtimeOf();
const kinds = (r: ReturnType<typeof route>['route']): string[] => r.arcs.map((a) => a.arc.kind);

describe('rutas conocidas (dataset real)', () => {
  it('Sede 1 → A204 en estándar usa la escalera (más barata que esperar el ascensor)', () => {
    const { route: r } = route(rt, 'site:s1', 'A204', 'standard');
    expect(r.startId).toBe('s1.a.p1.n001');
    expect(r.endId).toBe('s1.a.p2.n012');
    expect(kinds(r)).toContain('stairs');
    expect(kinds(r)).not.toContain('elevator');
    expect(r.fallback).toBeUndefined();
  });

  it('Sede 1 → A204 en accesible usa el ascensor y nunca escaleras', () => {
    const { route: r } = route(rt, 'site:s1', 'A204', 'accessible');
    expect(kinds(r)).toContain('elevator');
    expect(kinds(r)).not.toContain('stairs');
    expect(r.arcs.every((a) => a.arc.steps === 0)).toBe(true);
  });

  it('el modo accesible camina a 0,8 m/s y el estándar a 1,2 m/s', () => {
    const walk: Arc = {
      from: 'a',
      to: 'b',
      kind: 'walk',
      lengthM: 12,
      steps: 0,
      slopePct: 0,
      outdoor: false,
    };
    const config = rt.index.dataset.config;
    expect(arcCost(walk, { config, mode: 'standard', peak: false })).toBeCloseTo(10);
    expect(arcCost(walk, { config, mode: 'accessible', peak: false })).toBeCloseTo(15);
  });

  it('el ascensor cobra la espera una sola vez por abordaje (piso 1 → 4 del Bloque B)', () => {
    const { route: r } = route(rt, 's2.b.p1.n003', 's2.b.p4.n003', 'accessible');
    const c = rt.index.dataset.config.costs;
    expect(r.arcs).toHaveLength(1);
    expect(r.totalSec).toBeCloseTo(c.elevatorWaitSec + 3 * c.elevatorPerFloorSec);
  });

  it('de una sede a otra: sale, cruza la calle por el semáforo y entra', () => {
    const { route: r } = route(rt, 'site:s1', 'B404', 'standard');
    const crossings = r.arcs.filter((a) => a.arc.kind === 'crossing');
    expect(crossings).toHaveLength(1);
    expect(crossings[0]?.arc.crossing).toBe('signalized');
    expect(r.endId).toBe('s2.b.p4.n011');
  });

  it('errores explícitos: ID desconocido y sin ruta', () => {
    expect(() => route(rt, 'site:s1', 'Z999', 'standard')).toThrow(UnknownId);
    const b = realBundle();
    const p4 = floor(b, 's2.b.p4');
    p4.edges = p4.edges.filter((e) => e.b !== 's2.b.p4.n011');
    expect(() => route(runtimeOf(b), 'site:s1', 'B404', 'standard')).toThrow(RouteNotFound);
  });
});

describe('preferencia por cruce semaforizado', () => {
  it('ante un cruce sin semáforo apenas más corto, elige el semaforizado', () => {
    const b = realBundle();
    b.exterior.data.nodes.push({ id: 'ext.n020', at: [232, 26] });
    b.exterior.data.edges.push(
      { a: 'ext.n004', b: 'ext.n020', kind: 'crossing', crossing: 'uncontrolled', curbRamps: true },
      { a: 'ext.n020', b: 'ext.n015', kind: 'sidewalk' },
    );
    const { route: r } = route(runtimeOf(b), 'site:s1', 'B404', 'standard');
    expect(visited(r)).not.toContain('ext.n020');
    expect(r.arcs.find((a) => a.arc.kind === 'crossing')?.arc.crossing).toBe('signalized');
  });

  it('el modo accesible excluye el cruce de cebra sin rampas (curbRamps: false)', () => {
    const { route: r } = route(rt, 'site:s1', 'B404', 'accessible');
    expect(r.arcs.some((a) => a.arc.crossing === 'zebra')).toBe(false);
  });
});

describe('franjas pico con reloj fijo (D-12)', () => {
  const accessibleA204 = (iso: string) => route(rt, 'site:s1', 'A204', 'accessible', at(iso)).route;
  it.each([
    ['lunes 07:54', '2026-11-30T07:54', false],
    ['lunes 07:55', '2026-11-30T07:55', true],
    ['lunes 08:10', '2026-11-30T08:10', true],
    ['lunes 08:11', '2026-11-30T08:11', false],
    ['sábado 12:05', '2026-12-05T12:05', true],
    ['sábado 14:00', '2026-12-05T14:00', false],
    ['domingo 10:00', '2026-12-06T10:00', false],
  ])('%s → pico = %s', (_l, iso, peak) => {
    expect(accessibleA204(iso).peak).toBe(peak);
  });

  it('en pico el ascensor se encarece (espera de pico) pero nunca se bloquea', () => {
    const off = accessibleA204('2026-11-30T07:54');
    const on = accessibleA204('2026-11-30T07:55');
    const c = rt.index.dataset.config.costs;
    expect(on.totalSec - off.totalSec).toBeCloseTo(c.elevatorWaitPeakSec - c.elevatorWaitSec);
    expect(on.arcs.some((a) => a.arc.kind === 'elevator')).toBe(true);
  });
});

describe('modo accesible y respaldo de asistencia (§8.3)', () => {
  it('caso 1 — destino alcanzable: ruta normal sin respaldo', () => {
    const { route: r } = route(rt, 'site:s1', 'C201', 'accessible');
    expect(r.fallback).toBeUndefined();
    expect(kinds(r)).toContain('link'); // Bloque A → pasarela → Bloque C, piso 2
  });

  it('caso 2 — túnel del Bloque A excluido: Teatro → Portería Bloque A', () => {
    const { route: r } = route(rt, 'site:s1', 's1.a.p1.poi-teatro', 'accessible');
    expect(r.fallback).toMatchObject({
      kind: 'assistance',
      supportNodeId: 's1.a.p1.n003',
      supportLabel: 'Portería Bloque A',
    });
    expect(visited(r).some((id) => ['s1.a.p1.n021', 's1.a.p1.n022'].includes(id))).toBe(false);
  });

  it('piso con sub-niveles sin rampa → asistencia; con acceso alterno el A* lo encuentra solo', () => {
    for (const id of ['teatro', 'sala-profesores', 'parqueadero']) {
      expect(route(rt, 'site:s1', `s1.a.p1.poi-${id}`, 'accessible').route.fallback?.kind).toBe(
        'assistance',
      );
    }
    const alt = runtimeOf(withAlternateTunnelAccess(realBundle()));
    const { route: r } = route(alt, 'site:s1', 's1.a.p1.poi-teatro', 'accessible');
    expect(r.fallback).toBeUndefined();
    expect(visited(r)).toContain('s1.a.p1.n030');
  });

  it('azotea y Bloque C sin ascensor caen en el respaldo', () => {
    expect(route(rt, 'site:s1', 's1.a.az.poi-terraza', 'accessible').route.fallback?.kind).toBe(
      'assistance',
    );
    expect(route(rt, 'site:s1', 'C301', 'accessible').route.fallback?.supportLabel).toBe(
      'Portería Bloque C',
    );
  });

  it('caso 3 — asistencia inalcanzable: ruta a la entrada alcanzable del bloque', () => {
    const b = realBundle();
    const c = building(b, 's1.c');
    if (c.assistance) c.assistance.node = 's1.c.p3.n003';
    const { route: r } = route(runtimeOf(b), 'site:s1', 'C301', 'accessible');
    expect(r.fallback).toMatchObject({ kind: 'entrance', supportNodeId: 's1.c.p1.n001' });
  });

  it('caso 4 — ni asistencia ni entrada: punto accesible más cercano', () => {
    const b = realBundle();
    for (const e of b.exterior.data.edges) if (e.kind === 'crossing') e.curbRamps = false;
    const { route: r, itinerary } = route(runtimeOf(b), 'site:s1', 'B404', 'accessible');
    expect(r.fallback?.kind).toBe('nearest');
    expect(rt.index.nodes.get(r.endId)?.siteId).toBeNull(); // queda en el andén de la Sede 1
    expect(itinerary.legs.at(-1)?.text).toMatch(/No hay una ruta accesible/);
  });

  it('caso 5 — origen inaccesible (azotea): se avisa y la ruta empieza en la asistencia', () => {
    const { route: r, itinerary } = route(rt, 's1.a.az.n010', 'A204', 'accessible');
    expect(r.originFallback).toMatchObject({
      assistNodeId: 's1.a.p1.n003',
      label: 'Portería Bloque A',
    });
    expect(r.startId).toBe('s1.a.p1.n003');
    expect(itinerary.legs[0]?.kind).toBe('assist');
    expect(r.fallback).toBeUndefined();
  });

  it('el estándar sí atraviesa el túnel', () => {
    const { route: r } = route(rt, 'site:s1', 's1.a.p1.poi-teatro', 'standard', OFF_PEAK);
    expect(visited(r)).toContain('s1.a.p1.n021');
  });
});
