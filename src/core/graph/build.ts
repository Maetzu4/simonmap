// Graph per mode (ARQUITECTURA.md §8.1). Edges not allowed in a mode are excluded at build time.
import type { GraphEdge } from '../dataset/compiled-types';

export type RouteMode = 'standard' | 'accessible';

export interface Adjacency {
  mode: RouteMode;
  out: Map<string, { to: string; edge: GraphEdge }[]>;
}

export function buildAdjacency(edges: readonly GraphEdge[], mode: RouteMode): Adjacency {
  const out = new Map<string, { to: string; edge: GraphEdge }[]>();
  const push = (from: string, to: string, edge: GraphEdge): void => {
    let list = out.get(from);
    if (!list) out.set(from, (list = []));
    list.push({ to, edge });
  };
  for (const e of edges) {
    if (mode === 'accessible' && !e.accessible) continue;
    push(e.a, e.b, e);
    if (!e.oneway) push(e.b, e.a, e);
  }
  return { mode, out };
}

/** Breadth-first reachable set from several sources (directed, honours oneway). */
export function reachableFrom(adj: Adjacency, sources: Iterable<string>): Set<string> {
  const seen = new Set<string>();
  const queue: string[] = [];
  for (const s of sources) {
    if (!seen.has(s)) {
      seen.add(s);
      queue.push(s);
    }
  }
  for (let i = 0; i < queue.length; i++) {
    const cur = queue[i] as string;
    for (const { to } of adj.out.get(cur) ?? []) {
      if (!seen.has(to)) {
        seen.add(to);
        queue.push(to);
      }
    }
  }
  return seen;
}

/** Nodes that can reach `target` (reverse BFS). */
export function nodesReaching(
  edges: readonly GraphEdge[],
  mode: RouteMode,
  target: string,
): Set<string> {
  const reversed = edges
    .filter((e) => mode === 'standard' || e.accessible)
    .flatMap((e) => (e.oneway ? [{ ...e, a: e.b, b: e.a }] : [e]));
  return reachableFrom(buildAdjacency(reversed, 'standard'), [target]);
}
