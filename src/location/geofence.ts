// Campus geofences of the continuous mode (ARQUITECTURA §10.2, D-39). Zones: each site (its
// `geofence` polygon), `street` (outside every site but within `campusM` of one: the Calle
// Principal and the sidewalks between the sites) and `off` (farther: not on campus).
// - A site is decided only with margin: accuracy < distance to its edge − `edgeMarginM`.
// - Entering a site is confirmed after `dwellMs` inside it; the first fix decides at once.
// - Leaving a site needs `exitHysteresisM` outside its edge; street ↔ off uses the same band.
// Pure and DOM-free: SITE metres in, zone changes out.
import { geoToSite, pointInPolygon, type DatasetIndex, type Vec2 } from '../core/index';

export const STREET = 'street';
export const OFF_CAMPUS = 'off';

/** A site id, `street` or `off`. */
export type ZoneId = string;

export interface FenceRules {
  edgeMarginM: number;
  exitHysteresisM: number;
  dwellMs: number;
  /** Up to this distance outside every site the person is on the street, not off campus. */
  campusM: number;
}

export const FENCE_RULES: FenceRules = {
  edgeMarginM: 15,
  exitHysteresisM: 20,
  dwellMs: 10_000,
  campusM: 60,
};

export interface Fence {
  siteId: string;
  poly: Vec2[];
}

export interface ZoneChange {
  from: ZoneId | null;
  to: ZoneId;
  /** Timestamp of the reading that confirmed it. */
  at: number;
}

/** The sites' geofences in SITE metres. */
export function campusFences(index: DatasetIndex): Fence[] {
  const origin = index.dataset.campus.origin;
  return index.dataset.sites.map((s) => ({
    siteId: s.id,
    poly: s.geofence.map(([lat, lon]) => geoToSite(lat, lon, origin)),
  }));
}

export const isSiteZone = (z: ZoneId | null): boolean =>
  z !== null && z !== STREET && z !== OFF_CAMPUS;

/** Distance from `p` to the closest edge of `poly`. */
export function distanceToEdge(p: Vec2, poly: Vec2[]): number {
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

/** How far outside the polygon the point is (0 inside). */
const outsideBy = (p: Vec2, poly: Vec2[]): number =>
  pointInPolygon(p, poly) ? 0 : distanceToEdge(p, poly);

/**
 * Zone of one fix with no memory: a site (with margin), `street`, `off`, or null when it is
 * inside a site but too close to its edge to decide (§10.2).
 */
export function classifyZone(
  fences: Fence[],
  p: Vec2,
  accuracyM: number,
  rules: FenceRules = FENCE_RULES,
): ZoneId | null {
  let nearest = Infinity;
  for (const f of fences) {
    const out = outsideBy(p, f.poly);
    if (out === 0)
      return accuracyM < distanceToEdge(p, f.poly) - rules.edgeMarginM ? f.siteId : null;
    nearest = Math.min(nearest, out);
  }
  return nearest > rules.campusM ? OFF_CAMPUS : STREET;
}

/** Zone with memory: dwell, hysteresis and change events (one tracker per watch). */
export class GeofenceTracker {
  private current: ZoneId | null = null;
  private candidate: { zone: ZoneId; since: number } | null = null;

  constructor(
    private readonly fences: Fence[],
    private readonly rules: FenceRules = FENCE_RULES,
  ) {}

  get zone(): ZoneId | null {
    return this.current;
  }

  reset(): void {
    this.current = null;
    this.candidate = null;
  }

  /** Feeds one accepted fix (SITE metres, its accuracy and timestamp). */
  update(p: Vec2, accuracyM: number, t: number): ZoneChange | null {
    const r = this.rules;
    const raw = classifyZone(this.fences, p, accuracyM, r);
    const cur = this.current;
    if (cur === null) {
      if (raw === null) return null;
      return this.change(raw, t);
    }
    if (isSiteZone(cur)) {
      const fence = this.fences.find((f) => f.siteId === cur);
      // Still inside, or within the hysteresis band: stay.
      if (!fence || outsideBy(p, fence.poly) < r.exitHysteresisM) return this.stay(raw, cur);
      // Exit confirmed. Another site needs its dwell first: meanwhile, the street.
      if (raw !== null && !isSiteZone(raw)) return this.change(raw, t);
      this.track(raw, t);
      return this.change(STREET, t, false);
    }
    // street ↔ off with the same band around `campusM`.
    if ((cur === STREET && raw === OFF_CAMPUS) || (cur === OFF_CAMPUS && raw === STREET)) {
      const nearest = Math.min(...this.fences.map((f) => outsideBy(p, f.poly)));
      if (Math.abs(nearest - r.campusM) < r.exitHysteresisM) return null;
      return this.change(raw, t);
    }
    if (raw === null || raw === cur) return this.stay(raw, cur);
    // Entering a site: confirmed after the dwell.
    if (this.track(raw, t)) return this.change(raw, t);
    return null;
  }

  private stay(raw: ZoneId | null, cur: ZoneId): null {
    if (raw === null || raw === cur) this.candidate = null;
    return null;
  }

  /** Starts or continues the dwell of `zone`; true once it has lasted `dwellMs`. */
  private track(zone: ZoneId | null, t: number): boolean {
    if (zone === null || !isSiteZone(zone)) {
      this.candidate = null;
      return false;
    }
    if (this.candidate?.zone !== zone) this.candidate = { zone, since: t };
    return t - this.candidate.since >= this.rules.dwellMs;
  }

  private change(to: ZoneId, t: number, clear = true): ZoneChange {
    const from = this.current;
    this.current = to;
    if (clear) this.candidate = null;
    return { from, to, at: t };
  }
}
