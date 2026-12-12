// A* over a RouteGraph with the cost model of §8.2 (ARQUITECTURA.md §8.2).
import type { Arc, RouteGraph } from '../graph/route-graph';
import { arcCost, heuristic, type CostContext } from './cost';
import { MinHeap } from './heap';

export interface CostedArc {
  arc: Arc;
  costSec: number;
}

export interface PathResult {
  arcs: CostedArc[];
  totalSec: number;
}

/** Cheapest path from `from` to `to`, or null when `to` is unreachable in this graph. */
export function aStar(
  graph: RouteGraph,
  from: string,
  to: string,
  ctx: CostContext,
): PathResult | null {
  const start = graph.nodes.get(from);
  const goal = graph.nodes.get(to);
  if (!start || !goal) return null;
  if (from === to) return { arcs: [], totalSec: 0 };

  const g = new Map<string, number>([[from, 0]]);
  const prev = new Map<string, CostedArc>();
  const closed = new Set<string>();
  const open = new MinHeap<string>();
  open.push(from, heuristic(start, goal, ctx));

  while (open.size > 0) {
    const cur = open.pop() as string;
    if (cur === to) break;
    if (closed.has(cur)) continue;
    closed.add(cur);
    const base = g.get(cur) as number;
    for (const arc of graph.out.get(cur) ?? []) {
      if (closed.has(arc.to)) continue;
      const cost = arcCost(arc, ctx);
      const tentative = base + cost;
      if (tentative < (g.get(arc.to) ?? Infinity)) {
        g.set(arc.to, tentative);
        prev.set(arc.to, { arc, costSec: cost });
        const node = graph.nodes.get(arc.to);
        open.push(arc.to, tentative + (node ? heuristic(node, goal, ctx) : 0));
      }
    }
  }

  if (!prev.has(to)) return null;
  const arcs: CostedArc[] = [];
  for (let n = to; n !== from;) {
    const step = prev.get(n) as CostedArc;
    arcs.unshift(step);
    n = step.arc.from;
  }
  return { arcs, totalSec: g.get(to) as number };
}
