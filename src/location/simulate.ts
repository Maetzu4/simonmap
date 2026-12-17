// Simulated location sources (ARQUITECTURA §10.2: "simulador de trayectos"). They implement the
// same LocationSource as the real GPS, so tests and the desktop (`gps=sim`) exercise the whole
// flow — filter, snap, geofences, marker — without a phone or a permission prompt.
import { siteToGeo, type Vec2 } from '../core/index';

import {
  LocationReadError,
  type GeoReading,
  type LocationSource,
  type ReadFailure,
  type WatchHandlers,
} from './source';

/** `campus.origin` (GEO frame of the dataset). */
type GeoPoint = { lat: number; lon: number };

/**
 * Hands out the given readings in order (the last one repeats on `read`), or always fails with
 * `failure`. `watch` delivers every reading at once (or the failure).
 */
export function simulatedLocationSource(
  readings: GeoReading[],
  failure: ReadFailure | null = null,
): LocationSource & { reads: number; watchers: number } {
  const src = {
    reads: 0,
    watchers: 0,
    read(): Promise<GeoReading> {
      src.reads++;
      if (failure) return Promise.reject(new LocationReadError(failure));
      const r = readings[Math.min(src.reads - 1, readings.length - 1)];
      return r ? Promise.resolve(r) : Promise.reject(new LocationReadError('unavailable'));
    },
    watch(h: WatchHandlers): () => void {
      let live = true;
      src.watchers++;
      const stop = (): void => {
        if (!live) return;
        live = false;
        src.watchers--;
      };
      if (failure) h.failure(failure);
      else for (const r of readings) if (live) h.reading(r);
      return stop;
    },
  };
  return src;
}

/** A source driven by hand, one reading at a time (tests of the continuous mode). */
export interface ManualTrack extends LocationSource {
  emit(r: GeoReading): void;
  fail(reason: ReadFailure): void;
  /** Watches currently open. */
  readonly active: number;
  /** Times a watch was stopped (a second stop of the same watch does not count). */
  readonly stops: number;
}

export function manualTrack(): ManualTrack {
  const live = new Set<WatchHandlers>();
  let last: GeoReading | null = null;
  let stops = 0;
  return {
    get active() {
      return live.size;
    },
    get stops() {
      return stops;
    },
    read: () =>
      last ? Promise.resolve(last) : Promise.reject(new LocationReadError('unavailable')),
    watch(h) {
      const own = { ...h };
      live.add(own);
      return () => {
        if (live.delete(own)) stops++;
      };
    },
    emit(r) {
      last = r;
      for (const h of [...live]) h.reading(r);
    },
    fail(reason) {
      for (const h of [...live]) h.failure(reason);
    },
  };
}

/** Points every `stepM` metres along a polyline in SITE metres (first and last included). */
export function samplePath(points: Vec2[], stepM: number): Vec2[] {
  const out: Vec2[] = [];
  const first = points[0];
  if (!first || stepM <= 0) return out;
  out.push([first[0], first[1]]);
  let carry = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1] as Vec2;
    const b = points[i] as Vec2;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let d = stepM - carry;
    while (d <= len) {
      const t = len === 0 ? 0 : d / len;
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
      d += stepM;
    }
    carry = len - (d - stepM);
  }
  const last = points[points.length - 1] as Vec2;
  const tail = out[out.length - 1] as Vec2;
  if (tail[0] !== last[0] || tail[1] !== last[1]) out.push([last[0], last[1]]);
  return out;
}

export interface WalkOptions {
  startMs: number;
  /** Walking speed (the standard profile is 1.2 m/s, D-25). */
  speedMps?: number;
  /** One reading every this many ms. */
  everyMs?: number;
  accuracyM?: number;
}

/** Readings of someone walking a SITE-metre polyline (deterministic; tests). */
export function walkReadings(origin: GeoPoint, path: Vec2[], o: WalkOptions): GeoReading[] {
  const every = o.everyMs ?? 1000;
  const pts = samplePath(path, ((o.speedMps ?? 1.2) * every) / 1000);
  return pts.map((p, k) => {
    const [lat, lon] = siteToGeo(p, origin);
    return { lat, lon, accuracyM: o.accuracyM ?? 8, timestamp: o.startMs + k * every };
  });
}

export interface TrajectoryDeps {
  now: () => number;
  /** setTimeout-like scheduler; returns a canceller. */
  schedule: (fn: () => void, ms: number) => () => void;
  speedMps?: number;
  everyMs?: number;
  accuracyM?: number;
}

/**
 * Replays a walk in real time (desktop `gps=sim`): one reading every `everyMs`, stamped with
 * the current time, until the end of the path. `read` answers the first point.
 */
export function trajectorySource(origin: GeoPoint, path: Vec2[], deps: TrajectoryDeps) {
  const every = deps.everyMs ?? 1000;
  const pts = samplePath(path, ((deps.speedMps ?? 1.2) * every) / 1000);
  const at = (k: number): GeoReading => {
    const [lat, lon] = siteToGeo(pts[Math.min(k, pts.length - 1)] ?? [0, 0], origin);
    return { lat, lon, accuracyM: deps.accuracyM ?? 6, timestamp: deps.now() };
  };
  const source: LocationSource = {
    read: () => Promise.resolve(at(0)),
    watch(h) {
      let k = 0;
      let cancel: (() => void) | null = null;
      const tick = (): void => {
        h.reading(at(k));
        k++;
        cancel = k < pts.length ? deps.schedule(tick, every) : null;
      };
      cancel = deps.schedule(tick, 0);
      return () => {
        cancel?.();
        cancel = null;
      };
    },
  };
  return source;
}
