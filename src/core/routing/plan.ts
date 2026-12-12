// Route planning with the accessible fallback of ARQUITECTURA.md §8.3:
//  1. destination reachable → normal route;
//  2. else the destination building's assistance.node is reachable → route there + assist;
//  3. else the nearest reachable entrance of that building → route there + assist;
//  4. else the reachable node closest to the destination → route there + general alert;
//  5. origin trapped (e.g. a roof with stairs only) → warn and start at the nearest assistance point.
import type { Clock } from '../clock';
import type { DatasetIndex } from '../dataset/indexes';
import { RouteNotFound, UnknownId } from '../errors';
import type { RouteMode } from '../graph/build';
import { reachableIn } from '../graph/reach';
import type { RouteGraph } from '../graph/route-graph';
import { aStar, type CostedArc } from './astar';
import type { CostContext } from './cost';
import { isPeak } from './peak';

export interface RouteGraphs {
  standard: RouteGraph;
  accessible: RouteGraph;
}

export type FallbackKind = 'assistance' | 'entrance' | 'nearest';

export interface DestinationFallback {
  kind: FallbackKind;
  /** Node where the accessible route ends instead of the destination. */
  supportNodeId: string;
  supportLabel: string;
}

export interface OriginFallback {
  originalFromId: string;
  assistNodeId: string;
  label: string;
}

export interface Route {
  mode: RouteMode;
  peak: boolean;
  /** Requested origin and destination nodes. */
  fromId: string;
  toId: string;
  /** Requested POI, when the destination came from one. */
  poiId?: string;
  /** Node where the computed path actually starts and ends. */
  startId: string;
  endId: string;
  arcs: CostedArc[];
  totalSec: number;
  fallback?: DestinationFallback;
  originFallback?: OriginFallback;
}

export interface RouteRequest {
  from: string;
  to: string;
  mode: RouteMode;
  clock: Clock;
}

/** Accepts a node ID, a POI ID, a room code ("A204") or "site:s1" (its defaultOrigin). */
export function resolveTarget(
  index: DatasetIndex,
  ref: string,
): { nodeId: string; poiId?: string } {
  if (index.nodes.has(ref)) return { nodeId: ref };
  const poi = index.pois.get(ref) ?? index.poisByCode.get(ref.toUpperCase());
  if (poi) return { nodeId: poi.node, poiId: poi.id };
  if (ref.startsWith('site:')) {
    const site = index.sites.get(ref.slice(5));
    if (site) return { nodeId: site.defaultOrigin };
  }
  throw new UnknownId(ref);
}

const dist = (
  a: { x: number; y: number; z: number },
  b: { x: number; y: number; z: number },
): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

function nodeLabel(index: DatasetIndex, id: string): string {
  return index.nodes.get(id)?.landmark ?? id;
}

export function planRoute(index: DatasetIndex, graphs: RouteGraphs, req: RouteRequest): Route {
  const from = resolveTarget(index, req.from);
  const to = resolveTarget(index, req.to);
  const peak = isPeak(index.dataset.config.peak, req.clock);
  const ctx: CostContext = { config: index.dataset.config, mode: req.mode, peak };
  const graph = graphs[req.mode];
  const base = {
    mode: req.mode,
    peak,
    fromId: from.nodeId,
    toId: to.nodeId,
    ...(to.poiId ? { poiId: to.poiId } : {}),
  };

  if (req.mode === 'standard') {
    const path = aStar(graph, from.nodeId, to.nodeId, ctx);
    if (!path) throw new RouteNotFound(from.nodeId, to.nodeId, req.mode);
    return { ...base, startId: from.nodeId, endId: to.nodeId, ...path };
  }

  let startId = from.nodeId;
  let originFallback: OriginFallback | undefined;
  let reach = reachableIn(graph, [startId]);

  if (!reach.has(to.nodeId) && isTrapped(index, reach)) {
    const assist = nearestAssistance(index, graph, startId);
    if (assist) {
      originFallback = { originalFromId: startId, assistNodeId: assist.node, label: assist.label };
      startId = assist.node;
      reach = reachableIn(graph, [startId]);
    }
  }
  const withOrigin = originFallback ? { originFallback } : {};

  if (reach.has(to.nodeId)) {
    const path = aStar(graph, startId, to.nodeId, ctx);
    if (path) return { ...base, startId, endId: to.nodeId, ...path, ...withOrigin };
  }

  const fallback = destinationFallback(index, graph, reach, startId, to.nodeId, ctx);
  if (!fallback) throw new RouteNotFound(from.nodeId, to.nodeId, req.mode);
  const path = aStar(graph, startId, fallback.supportNodeId, ctx);
  if (!path) throw new RouteNotFound(from.nodeId, to.nodeId, req.mode);
  return { ...base, startId, endId: fallback.supportNodeId, ...path, fallback, ...withOrigin };
}

/** No entrance and no site entrance is reachable: the user cannot get out without help. */
function isTrapped(index: DatasetIndex, reach: Set<string>): boolean {
  for (const id of reach) {
    const n = index.nodes.get(id);
    if (n && (n.kind === 'entrance' || n.kind === 'exterior')) return false;
  }
  return true;
}

function nearestAssistance(
  index: DatasetIndex,
  graph: RouteGraph,
  fromId: string,
): { node: string; label: string } | null {
  const origin = index.nodes.get(fromId);
  if (!origin) return null;
  const own = origin.buildingId ? index.buildings.get(origin.buildingId)?.assistance : undefined;
  if (own && graph.nodes.has(own.node)) return own;
  let best: { node: string; label: string } | null = null;
  let bestD = Infinity;
  for (const b of index.dataset.buildings) {
    const n = b.assistance ? index.nodes.get(b.assistance.node) : undefined;
    if (!b.assistance || !n) continue;
    const d = dist(origin, n);
    if (d < bestD) {
      bestD = d;
      best = b.assistance;
    }
  }
  return best;
}

function destinationFallback(
  index: DatasetIndex,
  graph: RouteGraph,
  reach: Set<string>,
  startId: string,
  toId: string,
  ctx: CostContext,
): DestinationFallback | null {
  const target = index.nodes.get(toId);
  if (!target) return null;
  const building = target.buildingId ? index.buildings.get(target.buildingId) : undefined;

  if (building?.assistance && reach.has(building.assistance.node)) {
    return {
      kind: 'assistance',
      supportNodeId: building.assistance.node,
      supportLabel: building.assistance.label,
    };
  }

  if (building) {
    let best: { id: string; cost: number } | null = null;
    for (const n of index.dataset.nodes) {
      if (n.kind !== 'entrance' || n.buildingId !== building.id || !reach.has(n.id)) continue;
      const p = aStar(graph, startId, n.id, ctx);
      if (p && (!best || p.totalSec < best.cost)) best = { id: n.id, cost: p.totalSec };
    }
    if (best)
      return { kind: 'entrance', supportNodeId: best.id, supportLabel: nodeLabel(index, best.id) };
  }

  let nearest: string | null = null;
  let nearestD = Infinity;
  for (const id of reach) {
    const n = index.nodes.get(id);
    if (!n) continue;
    const d = dist(n, target);
    if (d < nearestD) {
      nearestD = d;
      nearest = id;
    }
  }
  if (!nearest) return null;
  return { kind: 'nearest', supportNodeId: nearest, supportLabel: nodeLabel(index, nearest) };
}
