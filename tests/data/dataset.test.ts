// tests/data — the REAL dataset (REGLAS_DESARROLLO.md §6).
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { compileDataset } from '../../src/core/dataset/index';
import { validateBundle } from '../../scripts/lib/validate-bundle';
import { building, floor, realBundle, withAlternateTunnelAccess } from '../helpers/bundle';

const sha = (s: string): string => createHash('sha256').update(s).digest('hex');

describe('dataset real (data/)', () => {
  const { issues, reach } = validateBundle(realBundle());

  it('pasa validate sin errores', () => {
    expect(issues.errors).toEqual([]);
  });

  it('todo POI es alcanzable en estándar y, en accesible, alcanzable o con respaldo', () => {
    expect(issues.items.filter((i) => i.code === 'E011')).toEqual([]);
    for (const p of reach.pois) {
      expect(['accessible', 'assistance', 'entrance'], p.poiId).toContain(p.status);
    }
  });

  it('el reporte muestra al menos un caso de asistencia (criterio de salida F0)', () => {
    expect(reach.pois.some((p) => p.status !== 'accessible')).toBe(true);
  });

  it('túnel del Bloque A sin acceso alterno: Teatro, Sala de Profesores y parqueadero requieren asistencia', () => {
    for (const id of ['teatro', 'sala-profesores', 'parqueadero']) {
      const p = reach.pois.find((x) => x.poiId === `s1.a.p1.poi-${id}`);
      expect(p?.status).toBe('assistance');
      expect(p?.fallbackLabel).toBe('Portería Bloque A');
      expect(p?.reasons.join(' ')).toMatch(/6 escalones/);
    }
  });

  it('túnel modelado en el mismo piso con dz y steps (D-13)', () => {
    const p1 = floor(realBundle(), 's1.a.p1');
    const tunnel = p1.nodes.filter((n) => n.zone === 'Túnel Bloque A');
    expect(tunnel.length).toBeGreaterThan(0);
    expect(tunnel.every((n) => (n.dz ?? 0) < 0)).toBe(true);
    expect(p1.edges.filter((e) => (e.steps ?? 0) > 0)).toHaveLength(2);
  });

  it('azotea solo por escalera y Bloque C sin ascensor caen en asistencia', () => {
    const statusOf = (id: string): string | undefined =>
      reach.pois.find((p) => p.poiId === id)?.status;
    expect(statusOf('s1.a.az.poi-terraza')).toBe('assistance');
    expect(statusOf('s1.c.p3.poi-c301')).toBe('assistance');
    // Bloque C piso 2 sí es accesible gracias a la pasarela desde el Bloque A.
    expect(statusOf('s1.c.p2.poi-c201')).toBe('accessible');
    expect(building(realBundle(), 's1.c').connectors.every((c) => c.kind !== 'elevator')).toBe(
      true,
    );
  });

  it('la Sede 2 es accesible desde la Sede 1 por el cruce con semáforo', () => {
    expect(reach.pois.find((p) => p.poiId === 's2.b.p4.poi-b404')?.status).toBe('accessible');
    expect(reach.pois.find((p) => p.poiId === 's2.coliseo.p1.poi-coliseo')?.status).toBe(
      'accessible',
    );
  });

  it('casos borde de identidad: bloque sin letra, letras únicas, cruces de los 3 tipos', () => {
    const b = realBundle();
    expect(building(b, 's2.coliseo').letter).toBeNull();
    expect(building(b, 's1.a').letter).toBe('A');
    expect(building(b, 's2.b').letter).toBe('B');
    const kinds = b.exterior.data.edges.filter((e) => e.kind === 'crossing').map((e) => e.crossing);
    expect(new Set(kinds)).toEqual(new Set(['signalized', 'zebra', 'uncontrolled']));
  });

  it('franjas pico configuradas según D-12', () => {
    const peak = realBundle().config.data.peak;
    expect(peak.schedule).toEqual([
      { days: [1, 2, 3, 4, 5], times: ['08:00', '10:00', '12:00', '14:00', '16:00', '18:00'] },
      { days: [6], times: ['08:00', '10:00', '12:00'] },
    ]);
    expect(peak.schedule.some((g) => g.days.includes(7))).toBe(false);
    expect([peak.beforeMin, peak.afterMin]).toEqual([5, 10]);
  });
});

describe('variante con acceso alterno sin escalones al sector Teatro', () => {
  const { issues, reach } = validateBundle(withAlternateTunnelAccess(realBundle()));

  it('valida sin errores y el modo accesible llega solo por el acceso alterno', () => {
    expect(issues.errors).toEqual([]);
    for (const id of ['teatro', 'sala-profesores', 'parqueadero']) {
      expect(reach.pois.find((p) => p.poiId === `s1.a.p1.poi-${id}`)?.status).toBe('accessible');
    }
  });
});

describe('compilador', () => {
  it('produce un hash estable que solo depende del contenido', () => {
    const a = compileDataset(realBundle(), { builtAt: '2026-01-01T00:00:00Z', hash: sha });
    const b = compileDataset(realBundle(), { builtAt: '2030-01-01T00:00:00Z', hash: sha });
    expect(a.meta.contentHash).toBe(b.meta.contentHash);
    expect(a.meta.contentHash).toMatch(/^[0-9a-f]{64}$/);
    const c = compileDataset(withAlternateTunnelAccess(realBundle()), { builtAt: 'x', hash: sha });
    expect(c.meta.contentHash).not.toBe(a.meta.contentHash);
  });

  it('deriva longitudes, accesibilidad y la ruta jerárquica de cada POI', () => {
    const d = compileDataset(realBundle(), { builtAt: 'x', hash: sha });
    expect(d.edges.every((e) => e.lengthM > 0)).toBe(true);
    const tunnelStep = d.edges.find((e) => e.a === 's1.a.p1.n020' && e.b === 's1.a.p1.n021');
    expect(tunnelStep).toMatchObject({ steps: 6, accessible: false });
    expect(d.pois.find((p) => p.code === 'A204')?.path).toBe('Sede 1 · Bloque A · Piso 2');
    expect(d.search.find((s) => s.poiId === 's2.b.p1.poi-biblioteca')?.keys).toContain('biblio');
    const elevator = d.edges.find((e) => e.sourceId === 's2.b.elv1');
    expect(elevator).toMatchObject({ kind: 'elevator', accessible: true, deltaLevel: 1 });
  });
});
