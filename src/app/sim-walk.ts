// Desktop simulator `gps=sim` (ARQUITECTURA §10.2, D-39): a walk from the main entrance of the
// first site to the main entrance of the last one, along the standard route, replayed in real
// time as if it came from the GPS. Works with any dataset (planos oficiales incluidos).
import {
  buildRouteGraph,
  fixedClock,
  indexDataset,
  planRoute,
  type Dataset,
  type Vec2,
} from '../core/index';
import { trajectorySource, type LocationSource } from '../location/index';

/** SITE-metre polyline of the walk between the first and the last site, or [] if none. */
export function simWalkPath(dataset: Dataset): Vec2[] {
  const first = dataset.sites[0];
  const last = dataset.sites[dataset.sites.length - 1];
  if (!first || !last || first === last) return [];
  const index = indexDataset(dataset);
  const graph = buildRouteGraph(dataset, 'standard');
  try {
    const route = planRoute(
      index,
      { standard: graph, accessible: graph },
      {
        from: `site:${first.id}`,
        to: last.defaultOrigin,
        mode: 'standard',
        clock: fixedClock(Date.parse('2026-11-30T15:00:00-05:00')),
      },
    );
    const ids = [route.startId, ...route.arcs.map((a) => a.arc.to)];
    return ids.flatMap((id) => {
      const n = index.nodes.get(id);
      return n ? [[n.x, n.y] as Vec2] : [];
    });
  } catch {
    return [];
  }
}

/** The simulated GPS of `gps=sim` (null if the dataset has no walk between sites). */
export function simulatedGps(dataset: Dataset, now: () => number): LocationSource | null {
  const path = simWalkPath(dataset);
  if (path.length < 2) return null;
  return trajectorySource(dataset.campus.origin, path, {
    now,
    schedule: (fn, ms) => {
      const id = window.setTimeout(fn, ms);
      return () => window.clearTimeout(id);
    },
    speedMps: 1.4,
    everyMs: 1000,
    accuracyM: 6,
  });
}
