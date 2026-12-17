// F7 (D-39): continuous location — watchPosition, noise filter, campus geofences and clean stop.
import { describe, expect, it } from 'vitest';
import { siteToGeo, type Vec2 } from '../../src/core/index';
import {
  browserLocationSource,
  campusFences,
  CampusTracker,
  classifyZone,
  GeofenceTracker,
  manualTrack,
  OFF_CAMPUS,
  ReadingFilter,
  samplePath,
  simulatedLocationSource,
  startTracking,
  STREET,
  trajectorySource,
  walkReadings,
  type GeoReading,
  type GeolocationLike,
  type TrackUpdate,
} from '../../src/location/index';
import { runtimeOf } from '../helpers/runtime';

const { index } = runtimeOf();
const origin = index.dataset.campus.origin;
const T0 = Date.parse('2026-12-17T15:00:00-05:00');
const fences = campusFences(index);

const at = (x: number, y: number, accuracyM = 8, timestamp = T0): GeoReading => {
  const [lat, lon] = siteToGeo([x, y], origin);
  return { lat, lon, accuracyM, timestamp };
};

/** Sede 1 plazoleta → Calle Principal (semáforo sur) → Portería de la Sede 2 → Coliseo. */
const WALK: Vec2[] = [
  [65, 30],
  [198, 30],
  [232, 30],
  [240, 30],
  [330, 62],
];

describe('watchPosition del navegador', () => {
  function fakeGeo(opts: { throws?: boolean } = {}) {
    const calls = { watch: 0, clear: [] as number[] };
    let ok:
      ((p: Parameters<Parameters<GeolocationLike['getCurrentPosition']>[0]>[0]) => void) | null =
      null;
    let fail: ((e: { code: number }) => void) | null = null;
    const geo: GeolocationLike = {
      getCurrentPosition: () => undefined,
      watchPosition(a, b) {
        if (opts.throws) throw new Error('permissions policy');
        calls.watch++;
        ok = a;
        fail = b;
        return 41;
      },
      clearWatch: (id) => calls.clear.push(id),
    };
    const push = (lat: number) =>
      ok?.({ coords: { latitude: lat, longitude: 2, accuracy: 5 }, timestamp: 9 });
    return { geo, calls, push, fail: (code: number) => fail?.({ code }) };
  }

  it('entrega lecturas, traduce errores y se detiene con clearWatch una sola vez', () => {
    const g = fakeGeo();
    const got: unknown[] = [];
    const stop = browserLocationSource(g.geo).watch(
      { reading: (r) => got.push(r.lat), failure: (f) => got.push(f) },
      5000,
    );
    g.push(10);
    g.fail(3);
    g.push(11);
    stop();
    stop();
    g.push(12); // a late callback after the stop is ignored
    expect(got).toEqual([10, 'timeout', 11]);
    expect(g.calls).toEqual({ watch: 1, clear: [41] });
  });

  it('sin watchPosition → unsupported; si el host lo bloquea → denied', () => {
    const reasons: string[] = [];
    const h = { reading: () => undefined, failure: (f: string) => reasons.push(f) };
    browserLocationSource(undefined).watch(h, 1000);
    browserLocationSource({ getCurrentPosition: () => undefined }).watch(h, 1000);
    browserLocationSource(fakeGeo({ throws: true }).geo).watch(h, 1000);
    expect(reasons).toEqual(['unsupported', 'unsupported', 'denied']);
  });
});

describe('filtro de ruido y precisión', () => {
  const fix = (x: number, acc: number, t: number) => ({
    at: [x, 0] as Vec2,
    accuracyM: acc,
    timestamp: t,
  });

  it('descarta lecturas antiguas, desordenadas o imprecisas', () => {
    const f = new ReadingFilter();
    expect(f.check(fix(0, 8, T0 - 60_000), T0)).toEqual({ ok: false, reason: 'stale' });
    expect(f.check(fix(0, 80, T0), T0)).toEqual({ ok: false, reason: 'imprecise' });
    expect(f.check(fix(0, 8, T0), T0)).toEqual({ ok: true, reset: false });
    expect(f.check(fix(1, 8, T0 - 1000), T0)).toEqual({ ok: false, reason: 'stale' });
  });

  it('descarta saltos irreales y acepta caminar o correr', () => {
    const f = new ReadingFilter();
    f.check(fix(0, 5, T0), T0);
    // 2 s después, 300 m más allá: imposible a pie.
    expect(f.check(fix(300, 5, T0 + 2000), T0 + 2000)).toEqual({ ok: false, reason: 'jump' });
    // Caminar 3 m en 2 s, o correr 20 m en 3 s, sí.
    expect(f.check(fix(3, 5, T0 + 2000), T0 + 2000).ok).toBe(true);
    expect(f.check(fix(23, 5, T0 + 5000), T0 + 5000).ok).toBe(true);
    // La imprecisión de ambas lecturas cuenta a favor: 27 m en 1 s con ±20 m pasa.
    expect(f.check(fix(50, 20, T0 + 6000), T0 + 6000).ok).toBe(true);
  });

  it('tras varios saltos seguidos re-ancla (un primer fix malo no congela el marcador)', () => {
    const f = new ReadingFilter();
    f.check(fix(900, 5, T0), T0); // ancla equivocada
    const v = [1, 2, 3, 4].map((k) => f.check(fix(k, 5, T0 + k * 1000), T0 + k * 1000));
    expect(v.slice(0, 3)).toEqual(Array(3).fill({ ok: false, reason: 'jump' }));
    expect(v[3]).toEqual({ ok: true, reset: true });
    expect(f.anchor?.at[0]).toBe(4);
  });
});

describe('geocercas del campus', () => {
  it('clasifica Sede 1, Sede 2, la calle entre sedes y fuera del campus', () => {
    expect(classifyZone(fences, [65, 30], 8)).toBe('s1');
    expect(classifyZone(fences, [330, 62], 8)).toBe('s2');
    expect(classifyZone(fences, [215, 60], 8)).toBe(STREET);
    expect(classifyZone(fences, [600, 60], 8)).toBe(OFF_CAMPUS);
    expect(classifyZone(fences, [-200, -200], 8)).toBe(OFF_CAMPUS);
  });

  it('dentro pero cerca del borde (o con mala precisión) no decide (§10.2)', () => {
    expect(classifyZone(fences, [190, 60], 8)).toBeNull();
    expect(classifyZone(fences, [65, 30], 20)).toBeNull();
  });

  it('la primera lectura decide de inmediato; entrar a otra sede exige 10 s', () => {
    const g = new GeofenceTracker(fences);
    expect(g.update([65, 30], 8, T0)).toEqual({ from: null, to: 's1', at: T0 });
    expect(g.update([225, 60], 8, T0 + 1000)).toEqual({ from: 's1', to: STREET, at: T0 + 1000 });
    expect(g.update([300, 60], 8, T0 + 2000)).toBeNull();
    expect(g.update([300, 61], 8, T0 + 9000)).toBeNull();
    expect(g.update([300, 62], 8, T0 + 12_000)).toEqual({
      from: STREET,
      to: 's2',
      at: T0 + 12_000,
    });
  });

  it('volver a salir antes de los 10 s reinicia la permanencia', () => {
    const g = new GeofenceTracker(fences);
    g.update([215, 60], 8, T0);
    g.update([300, 60], 8, T0 + 1000);
    g.update([215, 60], 8, T0 + 6000); // de vuelta en la calle
    expect(g.update([300, 60], 8, T0 + 12_000)).toBeNull();
    expect(g.update([300, 60], 8, T0 + 22_000)?.to).toBe('s2');
  });

  it('histéresis de 20 m al salir: asomarse a la calle no cambia la zona', () => {
    const g = new GeofenceTracker(fences);
    g.update([150, 80], 8, T0);
    expect(g.update([210, 80], 8, T0 + 5000)).toBeNull(); // 10 m fuera
    expect(g.zone).toBe('s1');
    expect(g.update([150, 80], 8, T0 + 9000)).toBeNull();
    expect(g.update([400 + 100, 80], 8, T0 + 99_000)?.to).toBe(OFF_CAMPUS);
  });

  it('calle ↔ fuera del campus con la misma banda', () => {
    const g = new GeofenceTracker(fences);
    g.update([215, 170], 8, T0); // 10 m al norte de las sedes
    expect(g.zone).toBe(STREET);
    expect(g.update([215, 230], 8, T0 + 1000)).toBeNull(); // 70 m: dentro de la banda
    expect(g.update([215, 260], 8, T0 + 2000)?.to).toBe(OFF_CAMPUS); // 100 m
    expect(g.update([215, 210], 8, T0 + 3000)).toBeNull(); // 50 m: banda
    expect(g.update([215, 180], 8, T0 + 4000)?.to).toBe(STREET);
  });
});

describe('seguimiento continuo con trayectos simulados', () => {
  it('Sede 1 → calle → Sede 2: zonas en orden y nodo exterior en cada fix', () => {
    const tr = new CampusTracker(index);
    const changes: string[] = [];
    let firstInS2: number | null = null;
    for (const r of walkReadings(origin, WALK, { startMs: T0 })) {
      const u = tr.push(r, r.timestamp);
      expect(u.kind).toBe('fix');
      if (u.kind !== 'fix') continue;
      if (u.change) changes.push(u.change.to);
      if (firstInS2 === null && classifyZone(fences, u.position.at, 8) === 's2')
        firstInS2 = r.timestamp;
      if (u.change?.to === 's2')
        expect(r.timestamp - (firstInS2 ?? 0)).toBeGreaterThanOrEqual(10_000);
      expect(u.position.nodeId).toMatch(/^ext\./);
    }
    expect(changes).toEqual(['s1', STREET, 's2']);
    expect(tr.zone).toBe('s2');
  });

  it('una lectura saltada en medio del trayecto se descarta sin mover la zona', () => {
    const tr = new CampusTracker(index);
    tr.push(at(65, 30, 8, T0), T0);
    const jump = tr.push(at(330, 62, 8, T0 + 1000), T0 + 1000);
    expect(jump).toEqual({ kind: 'rejected', reason: 'jump' });
    expect(tr.zone).toBe('s1');
    const ok = tr.push(at(66, 30, 8, T0 + 2000), T0 + 2000);
    expect(ok.kind === 'fix' && ok.position.nodeId).toBe('ext.n001');
  });

  it('si el GPS reaparece lejos (re-anclaje tras varios saltos) informa el cambio de zona', () => {
    const tr = new CampusTracker(index);
    tr.push(at(65, 30, 8, T0), T0);
    const u = [1, 2, 3, 4].map((k) => tr.push(at(330, 62, 8, T0 + k * 1000), T0 + k * 1000));
    expect(u.slice(0, 3).map((x) => x.kind)).toEqual(['rejected', 'rejected', 'rejected']);
    expect(u[3]).toMatchObject({ kind: 'fix', reset: true, change: { from: 's1', to: 's2' } });
  });

  it('startTracking: entrega fixes, ignora todo tras stop y libera el watch una vez', () => {
    const src = manualTrack();
    const got: TrackUpdate[] = [];
    const t = startTracking(
      src,
      index,
      () => T0,
      (u) => got.push(u),
    );
    expect(src.active).toBe(1);
    src.emit(at(65, 30));
    src.emit(at(65, 30, 500));
    t.stop();
    t.stop();
    src.emit(at(66, 30));
    expect(got.map((u) => u.kind)).toEqual(['fix', 'rejected']);
    expect(got[0]).toMatchObject({ change: { to: 's1' }, position: { zone: 's1' } });
    expect([src.active, src.stops, t.active]).toEqual([0, 1, false]);
  });

  it('timeout o señal perdida no detienen; sin permiso detiene solo', () => {
    const src = manualTrack();
    const got: TrackUpdate[] = [];
    const t = startTracking(
      src,
      index,
      () => T0,
      (u) => got.push(u),
    );
    src.fail('timeout');
    src.fail('unavailable');
    expect(t.active).toBe(true);
    src.fail('denied');
    expect(t.active).toBe(false);
    expect(src.stops).toBe(1);
    expect(got).toEqual([
      { kind: 'error', reason: 'timeout', final: false },
      { kind: 'error', reason: 'unavailable', final: false },
      { kind: 'error', reason: 'denied', final: true },
    ]);
  });

  it('un rechazo síncrono dentro de watch() (como en un artefacto) también se limpia', () => {
    const src = simulatedLocationSource([], 'denied');
    const got: TrackUpdate[] = [];
    const t = startTracking(
      src,
      index,
      () => T0,
      (u) => got.push(u),
    );
    expect(t.active).toBe(false);
    expect(src.watchers).toBe(0);
    expect(got).toEqual([{ kind: 'error', reason: 'denied', final: true }]);
  });

  it('simulador en tiempo real: recorre el trayecto y se cancela al detener', () => {
    const queue: { fn: () => void; cancelled: boolean }[] = [];
    let clock = T0;
    const src = trajectorySource(origin, WALK, {
      now: () => clock,
      schedule: (fn) => {
        const job = { fn, cancelled: false };
        queue.push(job);
        return () => (job.cancelled = true);
      },
    });
    const zones: (string | null)[] = [];
    const t = startTracking(
      src,
      index,
      () => clock,
      (u) => {
        if (u.kind === 'fix') zones.push(u.position.zone);
      },
    );
    for (let k = 0; k < 40; k++) {
      const job = queue.shift();
      if (!job || job.cancelled) break;
      clock += 1000;
      job.fn();
    }
    expect(zones.length).toBe(40);
    expect(zones[0]).toBe('s1');
    t.stop();
    expect(queue.every((j) => j.cancelled)).toBe(true);
    expect(samplePath(WALK, 1.2).length).toBeGreaterThan(200);
  });
});
