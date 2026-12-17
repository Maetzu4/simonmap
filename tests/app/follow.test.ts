// F7 (D-39): "Seguir mi ubicación" wired through the controller — state.track for the marker,
// the "Mi ubicación" origin, zone announcements, the recalculation suggestion and a clean stop.
import { describe, expect, it } from 'vitest';
import { createController } from '../../src/app/controller';
import { simWalkPath } from '../../src/app/sim-walk';
import { readUrlParams } from '../../src/app/url-params';
import { siteToGeo, type Vec2 } from '../../src/core/index';
import {
  classifyZone,
  campusFences,
  manualTrack,
  simulatedLocationSource,
  walkReadings,
  type GeoReading,
} from '../../src/location/index';
import { runtimeOf } from '../helpers/runtime';
import { freshState } from '../helpers/state';

const { index } = runtimeOf();
const origin = index.dataset.campus.origin;
const T0 = Date.parse('2026-12-17T15:00:00-05:00');

const at = (x: number, y: number, accuracyM = 8, timestamp = T0): GeoReading => {
  const [lat, lon] = siteToGeo([x, y], origin);
  return { lat, lon, accuracyM, timestamp };
};

const WALK: Vec2[] = [
  [65, 30],
  [198, 30],
  [232, 30],
  [240, 30],
  [330, 62],
];

function setup() {
  const state = freshState();
  const src = manualTrack();
  let clock = T0;
  const ctl = createController(index.dataset, state, null, { location: src, now: () => clock });
  /** Replays a walk, advancing the injected clock with each reading. */
  const walk = (path: Vec2[]): void => {
    for (const r of walkReadings(origin, path, { startMs: clock })) {
      clock = r.timestamp;
      src.emit(r);
    }
  };
  return { state, src, ctl, walk, tick: (ms: number) => (clock += ms) };
}

describe('controlador · Seguir mi ubicación', () => {
  it('esperando señal → posición con zona; «Mi ubicación» pasa a ser el origen', () => {
    const { state, src, ctl } = setup();
    ctl.follow();
    expect(state.track.value).toEqual({ status: 'waiting' });
    expect(state.announce.value).toMatch(/Siguiendo tu ubicación/);
    expect(src.active).toBe(1);
    src.emit(at(65, 30));
    expect(state.track.value).toMatchObject({
      status: 'on',
      zone: 's1',
      zoneLabel: 'Sede 1',
      accuracyM: 8,
      stale: false,
    });
    expect(state.origin.value).toBe('ext.n001');
    expect(state.locate.value).toMatchObject({ status: 'ok', nodeId: 'ext.n001' });
    ctl.follow(); // a second tap while on does not open another watch
    expect(src.active).toBe(1);
  });

  it('sin ruta: el origen sigue a la persona y el cambio de sede se anuncia', () => {
    const { state, ctl, walk } = setup();
    ctl.follow();
    walk(WALK);
    expect(state.track.value).toMatchObject({ status: 'on', zone: 's2' });
    expect(state.origin.value).toBe('ext.n016');
    expect(state.announce.value).toBe('Entraste a Sede 2.');
    expect(state.zoneNotice.value).toBeNull();
  });

  it('con ruta hacia la Sede 2: sugiere recalcular, nunca lo hace solo', () => {
    const { state, ctl, walk } = setup();
    state.destination.value = ctl.search('B301').results[0] ?? null;
    ctl.follow();
    walk(WALK.slice(0, 1));
    ctl.planCurrent();
    const before = state.plan.value;
    expect(before?.ok).toBe(true);
    walk(WALK);
    expect(state.plan.value).toBe(before); // untouched
    expect(state.zoneNotice.value).toEqual({ text: 'Llegaste a Sede 2.', canReplan: true });
    expect(state.announce.value).toMatch(/Llegaste a Sede 2\. ¿Recalcular la ruta desde aquí\?/);
    ctl.replanFromHere();
    const after = state.plan.value;
    expect(after).not.toBe(before);
    expect(after?.ok && after.fromLabel).toMatch(/Mi ubicación \(cerca de Frente al Coliseo\)/);
    expect(state.origin.value).toBe('ext.n016');
    expect(state.zoneNotice.value).toBeNull();
  });

  it('salir a la calle con ruta abierta también avisa (y «Ahora no» lo cierra)', () => {
    const { state, ctl, walk } = setup();
    state.destination.value = ctl.search('B301').results[0] ?? null;
    ctl.follow();
    walk([[150, 80]]);
    ctl.planCurrent();
    walk([
      [150, 80],
      [222, 80],
    ]);
    expect(state.zoneNotice.value?.text).toBe('Ahora estás en la calle, entre las sedes.');
    ctl.dismissZoneNotice();
    expect(state.zoneNotice.value).toBeNull();
    expect(state.track.value).toMatchObject({ zone: 'street', zoneLabel: 'En la calle' });
  });

  it('señal débil: una lectura imprecisa o un timeout ponen el marcador en gris', () => {
    const { state, src, ctl } = setup();
    ctl.follow();
    src.emit(at(65, 30));
    src.emit(at(66, 30, 90));
    expect(state.track.value).toMatchObject({ status: 'on', stale: true });
    const tr = state.track.value;
    expect(tr.status === 'on' && tr.x).toBeCloseTo(65, 3);
    src.emit(at(66, 30));
    expect(state.track.value).toMatchObject({ stale: false });
    src.fail('timeout');
    expect(state.track.value).toMatchObject({ status: 'on', stale: true });
  });

  it('«Detener» libera watchPosition, quita el marcador y no recibe nada más', () => {
    const { state, src, ctl } = setup();
    ctl.follow();
    src.emit(at(65, 30));
    ctl.stopFollow();
    expect(src.active).toBe(0);
    expect(src.stops).toBe(1);
    expect(state.track.value).toEqual({ status: 'off' });
    expect(state.announce.value).toBe('Seguimiento de ubicación detenido.');
    src.emit(at(330, 62));
    expect(state.track.value).toEqual({ status: 'off' });
    ctl.stopFollow();
    expect(src.stops).toBe(1);
  });

  it('sin permiso (como dentro de un artefacto): error en español y el botón se retira', () => {
    const state = freshState();
    const ctl = createController(index.dataset, state, null, {
      location: simulatedLocationSource([], 'denied'),
      now: () => T0,
    });
    ctl.follow();
    expect(state.track.value).toEqual({ status: 'error', reason: 'denied' });
    expect(state.locate.value).toEqual({ status: 'error', reason: 'denied' });
    expect(state.announce.value).toMatch(/artefacto de Claude/);
    expect(state.origin.value).toBe('site:s1');
    ctl.stopFollow();
    expect(state.track.value).toEqual({ status: 'off' });
  });

  it('con gps=0 (sin fuente) las acciones no hacen nada', () => {
    const state = freshState();
    const ctl = createController(index.dataset, state, null, { location: null, now: () => T0 });
    ctl.follow();
    ctl.replanFromHere();
    expect(state.track.value).toEqual({ status: 'off' });
  });
});

describe('simulador de escritorio gps=sim', () => {
  it('el parámetro activa el simulador sin apagar la ubicación', () => {
    expect(readUrlParams('?gps=sim', '')).toMatchObject({ gps: true, gpsSim: true });
    expect(readUrlParams('', '')).toMatchObject({ gps: true, gpsSim: false });
    expect(readUrlParams('?gps=0', '')).toMatchObject({ gps: false, gpsSim: false });
  });

  it('el trayecto va por la ruta estándar de la Sede 1 a la Sede 2', () => {
    const path = simWalkPath(index.dataset);
    const fences = campusFences(index);
    expect(path.length).toBeGreaterThan(3);
    expect(classifyZone(fences, path[0] as Vec2, 1)).toBe('s1');
    expect(classifyZone(fences, path[path.length - 1] as Vec2, 1)).toBe('s2');
  });
});
