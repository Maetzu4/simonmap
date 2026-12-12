// Breadth-first reachable set over a RouteGraph (used by the accessible fallback, §8.3).
import type { RouteGraph } from './route-graph';

export function reachableIn(graph: RouteGraph, sources: Iterable<string>): Set<string> {
  const seen = new Set<string>();
  const queue: string[] = [];
  for (const s of sources) {
    if (graph.nodes.has(s) && !seen.has(s)) {
      seen.add(s);
      queue.push(s);
    }
  }
  for (let i = 0; i < queue.length; i++) {
    for (const arc of graph.out.get(queue[i] as string) ?? []) {
      if (!seen.has(arc.to)) {
        seen.add(arc.to);
        queue.push(arc.to);
      }
    }
  }
  return seen;
}
