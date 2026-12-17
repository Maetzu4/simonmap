// core/steps — REGLAS_DESARROLLO.md §6.
import { describe, expect, it } from 'vitest';
import { classifyTurn, turnAngle, type Leg } from '../../src/core/index';
import { at, route, runtimeOf } from '../helpers/runtime';

const rt = runtimeOf();
const legKinds = (legs: Leg[]): string[] => legs.map((l) => l.kind);

describe('cortes de tramo por evento', () => {
  it('salida, exterior, cruce, entrada, cambio de piso y llegada', () => {
    const { itinerary } = route(rt, 'site:s1', 'B404', 'accessible');
    const k = legKinds(itinerary.legs);
    expect(k[0]).toBe('exit');
    expect(k).toContain('outdoor');
    expect(k).toContain('cross');
    expect(k).toContain('enter');
    expect(k).toContain('vertical');
    expect(k.at(-1)).toBe('arrive');
    expect(k.indexOf('exit')).toBeLessThan(k.indexOf('cross'));
    expect(k.indexOf('cross')).toBeLessThan(k.indexOf('enter'));
  });

  it('pasarela entre bloques', () => {
    const { itinerary } = route(rt, 'site:s1', 'C201', 'accessible');
    const link = itinerary.legs.find((l) => l.kind === 'link');
    expect(link?.text).toBe('Atraviesa la pasarela hacia el Bloque C (11 m).');
  });

  it('corte al pasar por un nodo con landmark', () => {
    const { itinerary } = route(rt, 'site:s1', 'A204', 'accessible');
    expect(itinerary.legs[0]?.text).toBe('Camina 6 m hasta Vestíbulo del Bloque A.');
  });

  it('corte por giro > 45° en un cruce de pasillos', () => {
    const { itinerary } = route(rt, 'site:s1', 'A204', 'accessible');
    // Vestíbulo → pasillo principal (derecha, hacia el ascensor) and, on Piso 2, into A204.
    expect(itinerary.legs[2]?.turn).toBe('right');
    expect(itinerary.legs[5]?.turn).toBe('left');
  });
});

describe('izquierda / derecha', () => {
  it('respecto al rumbo del tramo anterior (x = Este, y = Norte)', () => {
    const north: [number, number] = [0, 1];
    expect(classifyTurn(turnAngle(north, [-1, 0]))).toBe('left');
    expect(classifyTurn(turnAngle(north, [1, 0]))).toBe('right');
    expect(classifyTurn(turnAngle(north, [0.2, 0.98]))).toBe('straight');
    expect(classifyTurn(turnAngle(north, [0, -1]))).toBe('back');
  });
});

describe('escalones según dz', () => {
  it('baja 6 escalones hacia el túnel y sube 6 hacia el Teatro', () => {
    const { itinerary } = route(rt, 'site:s1', 's1.a.p1.poi-teatro', 'standard');
    const steps = itinerary.legs.filter((l) => l.steps);
    expect(steps.map((l) => l.steps)).toEqual([
      { count: 6, direction: 'down' },
      { count: 6, direction: 'up' },
    ]);
    expect(steps[0]?.text).toBe('Baja 6 escalones hacia «Túnel Bloque A».');
    expect(steps[1]?.text).toBe('Sube 6 escalones hacia «Sector Teatro y parqueadero».');
  });

  it('el camino de vuelta invierte el sentido', () => {
    const { itinerary } = route(rt, 's1.a.p1.n024', 'site:s1', 'standard');
    expect(itinerary.legs.filter((l) => l.steps).map((l) => l.steps?.direction)).toEqual([
      'down',
      'up',
    ]);
  });
});

describe('aviso de ascensor en hora pico', () => {
  const vertical = (iso: string) =>
    route(rt, 'site:s1', 'A204', 'accessible', at(iso)).itinerary.legs.find(
      (l) => l.kind === 'vertical',
    );

  it('aparece dentro de la franja y no fuera de ella', () => {
    expect(vertical('2026-11-30T07:55')?.notices).toContain(
      'A esta hora el ascensor suele estar ocupado.',
    );
    expect(vertical('2026-11-30T07:54')?.notices).toEqual([]);
  });
});

describe('textos en español', () => {
  it('ruta accesible al Salón A204', () => {
    const { itinerary } = route(rt, 'site:s1', 'A204', 'accessible');
    expect(itinerary.legs.map((l) => l.text)).toEqual([
      'Camina 6 m hasta Vestíbulo del Bloque A.',
      'Sigue derecho 4 m.',
      'Gira a la derecha y camina 15 m hasta Frente al ascensor.',
      'Toma el Ascensor del Bloque A y sube al Piso 2.',
      'Camina 5 m.',
      'Gira a la izquierda y camina 2 m hasta Salón A204.',
      'Llegaste a tu destino: Sede 1 · Bloque A · Piso 2 · Salón A204.',
    ]);
  });

  it('escalera, salida, entrada y cruce semaforizado', () => {
    const std = route(rt, 'site:s1', 'A204', 'standard').itinerary.legs.map((l) => l.text);
    expect(std).toContain('Sube por la Escalera norte hasta el Piso 2.');
    const out = route(rt, 'site:s1', 'B404', 'accessible').itinerary.legs.map((l) => l.text);
    expect(out).toContain('Sal del Bloque A (Entrada principal del Bloque A).');
    expect(out).toContain('Entra al Bloque B (Entrada principal del Bloque B).');
    expect(out).toContain('Cruza la calle por el cruce con semáforo (34 m). Espera la luz verde.');
  });

  it('la alerta de asistencia muestra el destino completo y queda en el tramo', () => {
    const { itinerary } = route(rt, 'site:s1', 's1.a.p1.poi-sala-profesores', 'accessible');
    const last = itinerary.legs.at(-1);
    expect(last?.kind).toBe('assist');
    expect(last?.alert?.destination).toBe('Sede 1 · Bloque A · Piso 1 · Sala de Profesores');
    expect(last?.text).toContain('Solicita apoyo al personal con equipo de movilidad');
    expect(itinerary.reachedDestination).toBe(false);
  });

  it('cada tramo tiene encuadre y duraciones que suman el total', () => {
    const { route: r, itinerary } = route(rt, 'site:s1', 'B404', 'standard');
    expect(itinerary.totalSec).toBeCloseTo(r.totalSec, 0);
    for (const l of itinerary.legs) {
      expect(l.bbox[0]).toBeLessThanOrEqual(l.bbox[2]);
      expect(l.bbox[1]).toBeLessThanOrEqual(l.bbox[3]);
    }
  });
});
