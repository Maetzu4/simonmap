// Cost model in seconds (ARQUITECTURA.md §8.2). Parameters come from config.json; the peak flag
// is decided once per route request from the injected clock, so costs are deterministic.
import type { ConfigFile } from '../dataset/source-types';
import type { RouteMode } from '../graph/build';
import type { Arc } from '../graph/route-graph';

/** Extra seconds per short step on an in-floor edge (standard mode only; accessible excludes them). */
export const STEP_SEC = 0.5;

export interface CostContext {
  config: ConfigFile;
  mode: RouteMode;
  /** Inside a peak window (D-12): elevators use waitPeakSec. They are never blocked (D-9). */
  peak: boolean;
}

export const speedOf = (ctx: CostContext): number =>
  ctx.mode === 'accessible' ? ctx.config.speeds.accessibleMps : ctx.config.speeds.standardMps;

export function arcCost(arc: Arc, ctx: CostContext): number {
  const c = ctx.config.costs;
  const walk = arc.lengthM / speedOf(ctx);
  const floors = Math.abs(arc.deltaLevel ?? 0);
  switch (arc.kind) {
    case 'elevator': {
      const k = arc.connector;
      const wait = ctx.peak
        ? (k?.waitPeakSec ?? c.elevatorWaitPeakSec)
        : (k?.waitSec ?? c.elevatorWaitSec);
      return wait + (k?.perFloorSec ?? c.elevatorPerFloorSec) * floors;
    }
    case 'stairs':
      return (arc.connector?.perFloorSec ?? c.stairsPerFloorSec) * floors;
    case 'ramp':
      // A ramp between floors is a long walk: twice the stairs time per floor.
      return (arc.connector?.perFloorSec ?? c.stairsPerFloorSec * 2) * floors;
    case 'crossing':
      // Signalized: average wait for green. Zebra/uncontrolled: safety penalty, so a short detour
      // to a signalized crossing wins.
      return (
        walk + (arc.crossing === 'signalized' ? c.signalizedWaitSec : c.uncontrolledPenaltySec)
      );
    default:
      return walk + arc.steps * STEP_SEC;
  }
}

/** Admissible A* heuristic: straight 3D distance at the mode's walking speed. */
export function heuristic(
  a: { x: number; y: number; z: number },
  b: { x: number; y: number; z: number },
  ctx: CostContext,
): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) / speedOf(ctx);
}
