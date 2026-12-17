// From a GPS reading to a route origin (ARQUITECTURA §10): the reading is projected to SITE
// metres, checked (age, accuracy, distance to the campus) and snapped to the nearest node of
// the outdoor graph. The site is decided only with margin to spare (§10.2). Pure: no DOM.
import { geoToSite, pointInPolygon, type DatasetIndex, type Vec2 } from '../core/index';
import {
  LocationReadError,
  type GeoReading,
  type LocationSource,
  type ReadFailure,
} from './source';

export interface LocateRules {
  /** Readings older than this are discarded (a cached fix taken elsewhere). */
  maxAgeMs: number;
  /** Readings less precise than this are not used to pick a node. */
  maxAccuracyM: number;
  /** Farther than this from every outdoor node = not on campus. */
  maxSnapM: number;
  /** A site is decided only if accuracy < distance to its edge − margin. */
  edgeMarginM: number;
  timeoutMs: number;
}

export const DEFAULT_RULES: LocateRules = {
  maxAgeMs: 30_000,
  maxAccuracyM: 120,
  maxSnapM: 200,
  edgeMarginM: 15,
  timeoutMs: 12_000,
};

export type LocateFailure = ReadFailure | 'stale' | 'imprecise' | 'far';

export interface Located {
  ok: true;
  /** Outdoor node to use as the origin. */
  nodeId: string;
  /** Metres from the reading to that node. */
  distanceM: number;
  /** Site the reading falls in, when it is decided with margin (§10.2); else null. */
  siteId: string | null;
  landmark: string | null;
  at: Vec2;
  accuracyM: number;
}

export type LocateResult = Located | { ok: false; reason: LocateFailure };

/** Distance from `p` to the closest edge of `poly`. */
function distanceToEdge(p: Vec2, poly: Vec2[]): number {
  let best = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[j] as Vec2;
    const b = poly[i] as Vec2;
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len2 = dx * dx + dy * dy;
    const t =
      len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2));
    best = Math.min(best, Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy)));
  }
  return best;
}

/** Site containing the point with margin to spare, or null (outside or ambiguous, §10.2). */
export function siteOf(index: DatasetIndex, p: Vec2, accuracyM: number, marginM: number) {
  const origin = index.dataset.campus.origin;
  const hits: string[] = [];
  for (const s of index.dataset.sites) {
    const fence = s.geofence.map(([lat, lon]) => geoToSite(lat, lon, origin));
    if (!pointInPolygon(p, fence)) continue;
    if (accuracyM < distanceToEdge(p, fence) - marginM) hits.push(s.id);
    else return null; // too close to the edge to decide
  }
  return hits.length === 1 ? (hits[0] ?? null) : null;
}

/** Checks a reading and snaps it to the nearest outdoor node. */
export function snapReading(
  index: DatasetIndex,
  r: GeoReading,
  nowMs: number,
  rules: LocateRules = DEFAULT_RULES,
): LocateResult {
  if (nowMs - r.timestamp > rules.maxAgeMs) return { ok: false, reason: 'stale' };
  if (!(r.accuracyM <= rules.maxAccuracyM)) return { ok: false, reason: 'imprecise' };
  const p = geoToSite(r.lat, r.lon, index.dataset.campus.origin);
  let best: { id: string; d: number; landmark: string | null } | null = null;
  for (const n of index.dataset.nodes) {
    if (n.kind !== 'exterior') continue;
    const d = Math.hypot(n.x - p[0], n.y - p[1]);
    if (!best || d < best.d) best = { id: n.id, d, landmark: n.landmark ?? null };
  }
  if (!best || best.d > rules.maxSnapM) return { ok: false, reason: 'far' };
  return {
    ok: true,
    nodeId: best.id,
    distanceM: best.d,
    siteId: siteOf(index, p, r.accuracyM, rules.edgeMarginM),
    landmark: best.landmark,
    at: p,
    accuracyM: r.accuracyM,
  };
}

/** One explicit "Usar mi ubicación": read once, then snap. Never throws. */
export async function locateOnCampus(
  source: LocationSource,
  index: DatasetIndex,
  now: () => number,
  rules: LocateRules = DEFAULT_RULES,
): Promise<LocateResult> {
  try {
    const r = await source.read(rules.timeoutMs);
    return snapReading(index, r, now(), rules);
  } catch (e) {
    return { ok: false, reason: e instanceof LocationReadError ? e.reason : 'unavailable' };
  }
}
