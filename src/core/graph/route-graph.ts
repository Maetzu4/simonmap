// Route graph per mode (ARQUITECTURA.md §8.1). Edges not allowed in a mode are excluded here,
// at build time, not while searching. Vertical connectors are expanded into one arc between
// EVERY pair of stops, so a ride from floor 1 to 4 is one boarding (wait charged once, §6.3).
import { connectorAccessible } from '../dataset/derive';
import type { Dataset, GraphEdge, GraphNode } from '../dataset/compiled-types';
import type { CrossingKind } from '../dataset/source-types';
import type { RouteMode } from './build';

export type ArcKind =
  'walk' | 'stairs' | 'elevator' | 'ramp' | 'link' | 'sidewalk' | 'crossing' | 'path';

export interface ConnectorRef {
  id: string;
  name: string;
  kind: 'elevator' | 'stairs' | 'ramp';
  waitSec?: number;
  waitPeakSec?: number;
  perFloorSec?: number;
}

/** A directed, traversable step of the graph. */
export interface Arc {
  from: string;
  to: string;
  kind: ArcKind;
  lengthM: number;
  steps: number;
  slopePct: number;
  outdoor: boolean;
  /** Set on connector arcs: floors climbed (positive) or descended (negative). */
  deltaLevel?: number;
  connector?: ConnectorRef;
  /** Set on link arcs. */
  linkId?: string;
  crossing?: CrossingKind;
  curbRamps?: boolean | null;
}

export interface RouteGraph {
  mode: RouteMode;
  nodes: Map<string, GraphNode>;
  out: Map<string, Arc[]>;
}

const VERTICAL = new Set(['stairs', 'elevator', 'ramp']);

function arcFromEdge(e: GraphEdge, from: string, to: string): Arc {
  return {
    from,
    to,
    kind: e.kind,
    lengthM: e.lengthM,
    steps: e.steps,
    slopePct: e.slopePct,
    outdoor: e.outdoor,
    ...(e.kind === 'link' && e.sourceId ? { linkId: e.sourceId } : {}),
    ...(e.crossing ? { crossing: e.crossing } : {}),
    ...(e.curbRamps !== undefined ? { curbRamps: e.curbRamps } : {}),
  };
}

export function buildRouteGraph(dataset: Dataset, mode: RouteMode): RouteGraph {
  const nodes = new Map(dataset.nodes.map((n) => [n.id, n]));
  const out = new Map<string, Arc[]>();
  const push = (a: Arc): void => {
    const list = out.get(a.from);
    if (list) list.push(a);
    else out.set(a.from, [a]);
  };

  for (const e of dataset.edges) {
    if (VERTICAL.has(e.kind)) continue; // re-expanded below from the connectors
    if (mode === 'accessible' && !e.accessible) continue;
    if (!nodes.has(e.a) || !nodes.has(e.b)) continue;
    push(arcFromEdge(e, e.a, e.b));
    if (!e.oneway) push(arcFromEdge(e, e.b, e.a));
  }

  for (const b of dataset.buildings) {
    for (const c of b.connectors) {
      if (c.outOfService) continue; // unusable in every mode
      if (mode === 'accessible' && !connectorAccessible(c)) continue;
      const ref: ConnectorRef = {
        id: c.id,
        name: c.name,
        kind: c.kind,
        ...(c.waitSec !== undefined ? { waitSec: c.waitSec } : {}),
        ...(c.waitPeakSec !== undefined ? { waitPeakSec: c.waitPeakSec } : {}),
        ...(c.perFloorSec !== undefined ? { perFloorSec: c.perFloorSec } : {}),
      };
      const stops = c.stops.map((id) => nodes.get(id)).filter((n): n is GraphNode => !!n);
      for (let i = 0; i < stops.length; i++) {
        for (let j = 0; j < stops.length; j++) {
          if (i === j) continue;
          const a = stops[i] as GraphNode;
          const z = stops[j] as GraphNode;
          push({
            from: a.id,
            to: z.id,
            kind: c.kind,
            lengthM: Math.round(Math.hypot(a.x - z.x, a.y - z.y, a.z - z.z) * 100) / 100,
            steps: 0,
            slopePct: 0,
            outdoor: false,
            deltaLevel: (z.level ?? 0) - (a.level ?? 0),
            connector: ref,
          });
        }
      }
    }
  }
  return { mode, nodes, out };
}
