// Continuous mode "Seguir mi ubicación" (D-39): readings → noise filter → snap to the outdoor
// graph → campus geofences. `CampusTracker` is pure (testable fix by fix); `startTracking`
// wires it to a LocationSource's watch and guarantees a clean stop. Nothing is stored.
import { geoToSite, type DatasetIndex, type Vec2 } from '../core/index';
import { ReadingFilter, TRACK_FILTER, type FilterRules, type RejectReason } from './filter';
import {
  campusFences,
  FENCE_RULES,
  GeofenceTracker,
  type FenceRules,
  type ZoneChange,
  type ZoneId,
} from './geofence';
import { nearestOutdoorNode } from './snap';
import type { GeoReading, LocationSource, ReadFailure } from './source';

export interface TrackRules {
  filter: FilterRules;
  fence: FenceRules;
  /** Farther than this from every outdoor node: drawn, but no node to start a route from. */
  maxSnapM: number;
  /** `timeout` of watchPosition (a failure that may recover, not a stop). */
  timeoutMs: number;
}

export const TRACK_RULES: TrackRules = {
  filter: TRACK_FILTER,
  fence: FENCE_RULES,
  maxSnapM: 200,
  timeoutMs: 20_000,
};

export interface TrackPosition {
  /** SITE metres. */
  at: Vec2;
  accuracyM: number;
  timestamp: number;
  /** Nearest outdoor node within `maxSnapM` (a route origin), or null. */
  nodeId: string | null;
  distanceM: number;
  landmark: string | null;
  /** Confirmed zone after this fix (null until one is decided). */
  zone: ZoneId | null;
}

export type TrackUpdate =
  | { kind: 'fix'; position: TrackPosition; change: ZoneChange | null; reset: boolean }
  | { kind: 'rejected'; reason: RejectReason }
  /** `final` errors (denied, unsupported) stop the watch by themselves. */
  | { kind: 'error'; reason: ReadFailure; final: boolean };

export class CampusTracker {
  private readonly filter: ReadingFilter;
  private readonly fences: GeofenceTracker;

  constructor(
    private readonly index: DatasetIndex,
    private readonly rules: TrackRules = TRACK_RULES,
  ) {
    this.filter = new ReadingFilter(rules.filter);
    this.fences = new GeofenceTracker(campusFences(index), rules.fence);
  }

  get zone(): ZoneId | null {
    return this.fences.zone;
  }

  push(r: GeoReading, nowMs: number): Extract<TrackUpdate, { kind: 'fix' | 'rejected' }> {
    const at = geoToSite(r.lat, r.lon, this.index.dataset.campus.origin);
    const v = this.filter.check({ at, accuracyM: r.accuracyM, timestamp: r.timestamp }, nowMs);
    if (!v.ok) return { kind: 'rejected', reason: v.reason };
    // A re-anchored filter (the person really is somewhere else: GPS back after a tunnel or a
    // building) decides the zone again from this fix, but still reports where they came from.
    const before = this.fences.zone;
    if (v.reset) this.fences.reset();
    let change = this.fences.update(at, r.accuracyM, r.timestamp);
    if (v.reset && change?.from === null)
      change = change.to === before ? null : { ...change, from: before };
    const node = nearestOutdoorNode(this.index, at);
    const near = node && node.d <= this.rules.maxSnapM ? node : null;
    return {
      kind: 'fix',
      reset: v.reset,
      change,
      position: {
        at,
        accuracyM: r.accuracyM,
        timestamp: r.timestamp,
        nodeId: near?.id ?? null,
        distanceM: near?.d ?? Infinity,
        landmark: near?.landmark ?? null,
        zone: this.fences.zone,
      },
    };
  }
}

export interface Tracking {
  /** Stops the watch (idempotent). No update is delivered afterwards. */
  stop(): void;
  readonly active: boolean;
}

const FINAL: ReadonlySet<ReadFailure> = new Set(['denied', 'unsupported']);

/** Starts `watchPosition` on an explicit action ("Seguir mi ubicación"). Never throws. */
export function startTracking(
  source: LocationSource,
  index: DatasetIndex,
  now: () => number,
  listener: (u: TrackUpdate) => void,
  rules: TrackRules = TRACK_RULES,
): Tracking {
  const tracker = new CampusTracker(index, rules);
  let active = true;
  let unwatch: (() => void) | null = null;
  let stopEarly = false;
  const stop = (): void => {
    if (!active) return;
    active = false;
    if (unwatch) unwatch();
    else stopEarly = true; // a final failure arrived while watch() was still being set up
  };
  unwatch = source.watch(
    {
      reading(r) {
        if (active) listener(tracker.push(r, now()));
      },
      failure(reason) {
        if (!active) return;
        const final = FINAL.has(reason);
        if (final) stop();
        listener({ kind: 'error', reason, final });
      },
    },
    rules.timeoutMs,
  );
  if (stopEarly) unwatch();
  return {
    stop,
    get active() {
      return active;
    },
  };
}
