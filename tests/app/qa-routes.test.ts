// QA funcional de F7 sobre las rutas estrella del mapa demostrativo, de punta a punta como las
// usa la app: búsqueda por texto, origen y hora en el estado, controlador, checklist, anuncio y,
// para «Ver recorrido», la geometría del motor y el RouteTour paso a paso.
import { describe, expect, it } from 'vitest';
import { createController } from '../../src/app/controller';
import { RouteTour } from '../../src/engine/choreo';
import { buildRouteGeometry, buildScene } from '../../src/engine/layers/index';
import type { RouteMode } from '../../src/core/index';
import { runtimeOf } from '../helpers/runtime';
import { freshState } from '../helpers/state';

const { index } = runtimeOf();
const PEAK = '2026-11-30T07:55'; // lunes, franja pico (preset «Lun 07:55»)
const CALM = '2026-11-30T15:00';

/** Same steps as a person: pick the destination by text, the origin, the mode and the time. */
function plan(from: string, query: string, mode: RouteMode, when: string) {
  const state = freshState();
  const ctl = createController(index.dataset, state, null, { location: null, now: () => 0 });
  state.destination.value = ctl.search(query).results[0] ?? null;
  state.origin.value = from.startsWith('site:') ? from : (ctl.search(from).results[0]?.id ?? from);
  state.mode.value = mode;
  state.when.value = when;
  ctl.planCurrent();
  const view = state.plan.value;
  if (!view?.ok) throw new Error(`sin ruta: ${JSON.stringify(view)}`);
  return { view, state, legs: view.itinerary.legs, kinds: view.itinerary.legs.map((l) => l.kind) };
}

describe('QA F7 · rutas estrella', () => {
  it('A204 → B204 en hora pico, accesible: cruza por el semáforo y sube por la rampa', () => {
    const { view, state, legs, kinds } = plan('A204', 'B204', 'accessible', PEAK);
    expect(state.destination.value?.id).toBe('s2.b.p2.poi-b204');
    expect(view.peak).toBe(true);
    expect(view.fromLabel).toBe('Desde: Salón A204 · Bloque A · Piso 2');
    expect(kinds.indexOf('exit')).toBeLessThan(kinds.indexOf('cross'));
    expect(kinds.indexOf('cross')).toBeLessThan(kinds.indexOf('enter'));
    const verticals = legs.filter((l) => l.kind === 'vertical').map((l) => l.text);
    expect(verticals.at(-1)).toMatch(/rampa \(Rampa del Bloque B\)/);
    expect(verticals.join(' ')).not.toMatch(/Escalera/);
    expect(legs.find((l) => l.kind === 'cross')?.text).toMatch(/semáforo/);
    expect(legs.at(-1)?.text).toBe(
      'Llegaste a tu destino: Sede 2 · Bloque B · Piso 2 · Salón B204.',
    );
    expect(state.announce.value).toMatch(/Hora pico: el ascensor suele estar ocupado\./);
  });

  it('C301 accesible → asistencia en la Portería del Bloque C, con el destino completo', () => {
    const { legs, state } = plan('site:s1', 'C301', 'accessible', CALM);
    const last = legs.at(-1);
    expect(last?.kind).toBe('assist');
    expect(last?.text).toMatch(/^Llegaste a Portería Bloque C\. Solicita apoyo/);
    expect(last?.alert?.destination).toBe('Sede 1 · Bloque C · Piso 3 · Salón C301');
    expect(state.announce.value).toMatch(/Requiere asistencia: Sede 1 · Bloque C · Piso 3/);
  });

  it('«teatro» lleva al Teatro (no a sus camerinos); el estándar pasa por el túnel del Bloque A', () => {
    const { state, legs } = plan('site:s1', 'teatro', 'standard', CALM);
    expect(state.destination.value?.id).toBe('s1.a.p1.poi-teatro');
    const texts = legs.map((l) => l.text).join(' ');
    expect(texts).toMatch(/Baja 6 escalones hacia «Túnel Bloque A»/);
    expect(texts).toMatch(/Sube 6 escalones/);
    expect(legs.at(-1)?.kind).toBe('arrive');
  });

  it('túnel del Bloque A en accesible: no lo atraviesa, asistencia hacia el Teatro', () => {
    const { legs } = plan('A101', 'teatro', 'accessible', CALM);
    expect(legs.map((l) => l.text).join(' ')).not.toMatch(/escalones/);
    expect(legs.at(-1)).toMatchObject({ kind: 'assist' });
    expect(legs.at(-1)?.alert?.destination).toBe('Sede 1 · Bloque A · Piso 1 · Teatro');
  });

  it('Sede 1 → Sede 2 con «Ver recorrido»: todos los tramos en orden y fin por sí solo', () => {
    const { view, kinds } = plan('site:s1', 'B301', 'standard', CALM);
    expect(kinds.slice(0, 4)).toEqual(['exit', 'outdoor', 'outdoor', 'cross']);
    expect(kinds).toContain('enter');
    const geom = buildRouteGeometry(index, buildScene(index), view.itinerary, 's2.b.p3.poi-b301');
    expect(geom.legs.map((l) => l.kind)).toEqual(kinds);
    // The renderer ticks the tour every frame; the camera "moves" for 30 frames after each step.
    const tour = new RouteTour();
    tour.start(0, kinds);
    const seen = [0];
    let moving = 30;
    for (let t = 0; t < 120_000 && tour.playing; t += 16) {
      const next = tour.tick(t, moving-- > 0);
      if (next >= 0) {
        seen.push(next);
        moving = 30;
      }
    }
    expect(seen).toEqual(kinds.map((_, i) => i));
    expect(tour.consumeEnded()).toBe(true);
  });
});
