// Test helpers for core/ at runtime: compile a (possibly mutated) source bundle in memory and
// build the index and both route graphs, exactly as the app does from dataset.json.
import { createHash } from 'node:crypto';
import {
  buildItinerary,
  buildRouteGraph,
  compileDataset,
  fixedClock,
  indexDataset,
  loadDataset,
  planRoute,
  type DatasetIndex,
  type Itinerary,
  type Route,
  type RouteGraphs,
  type SourceBundle,
} from '../../src/core/index';
import { realBundle } from './bundle';

export interface Runtime {
  index: DatasetIndex;
  graphs: RouteGraphs;
}

const sha = (s: string): string => createHash('sha256').update(s).digest('hex');

export function runtimeOf(bundle: SourceBundle = realBundle()): Runtime {
  const compiled = compileDataset(bundle, { builtAt: '2026-12-12T00:00:00Z', hash: sha });
  const dataset = loadDataset(JSON.parse(JSON.stringify(compiled)));
  return {
    index: indexDataset(dataset),
    graphs: {
      standard: buildRouteGraph(dataset, 'standard'),
      accessible: buildRouteGraph(dataset, 'accessible'),
    },
  };
}

/** Bogotá local time ("2026-11-30T07:55") → fixed clock. Bogotá is UTC−5 all year. */
export const at = (isoLocal: string) => fixedClock(Date.parse(`${isoLocal}:00-05:00`));

/** Monday 2026-11-30 at 15:00, outside any peak window. */
export const OFF_PEAK = at('2026-11-30T15:00');

export function route(
  rt: Runtime,
  from: string,
  to: string,
  mode: 'standard' | 'accessible',
  clock = OFF_PEAK,
): { route: Route; itinerary: Itinerary } {
  const r = planRoute(rt.index, rt.graphs, { from, to, mode, clock });
  return { route: r, itinerary: buildItinerary(rt.index, r, rt.graphs[mode]) };
}

/** Node IDs visited by a route, start included. */
export const visited = (r: Route): string[] => [r.startId, ...r.arcs.map((a) => a.arc.to)];
