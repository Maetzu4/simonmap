// Cuts a route into raw segments (ARQUITECTURA.md §8.4). A new segment starts on: floor change
// (vertical), building change (link), exit/entry, street crossing, short steps (dz change),
// a turn > 45° at a junction, or after passing a node with a landmark.
import type { GraphNode } from '../dataset/compiled-types';
import type { RouteGraph } from '../graph/route-graph';
import type { CostedArc } from '../routing/astar';
import { BREAK_TURN_DEG, headingOf, turnAngle } from './geometry';

export type SegmentKind =
  'walk' | 'steps' | 'vertical' | 'link' | 'exit' | 'enter' | 'outdoor' | 'cross';

export interface Segment {
  kind: SegmentKind;
  arcs: CostedArc[];
}

const GROUPABLE = new Set<SegmentKind>(['walk', 'outdoor']);

export function classifyArc(step: CostedArc, nodes: Map<string, GraphNode>): SegmentKind {
  const { arc } = step;
  const a = nodes.get(arc.from);
  const b = nodes.get(arc.to);
  if (arc.kind === 'elevator' || arc.kind === 'stairs' || arc.kind === 'ramp') return 'vertical';
  if (arc.kind === 'link') return 'link';
  if (a?.buildingId && !b?.buildingId) return 'exit';
  if (!a?.buildingId && b?.buildingId) return 'enter';
  if (arc.kind === 'crossing') return 'cross';
  if (!a?.buildingId && !b?.buildingId) return 'outdoor';
  if (arc.steps > 0) return 'steps';
  return 'walk';
}

export function segmentRoute(arcs: CostedArc[], graph: RouteGraph): Segment[] {
  const out: Segment[] = [];
  let cur: Segment | null = null;
  const flush = (): void => {
    if (cur) out.push(cur);
    cur = null;
  };

  for (const step of arcs) {
    const kind = classifyArc(step, graph.nodes);
    if (!GROUPABLE.has(kind)) {
      flush();
      out.push({ kind, arcs: [step] });
      continue;
    }
    if (cur && (cur as Segment).kind === kind) {
      const seg = cur as Segment;
      const last = seg.arcs[seg.arcs.length - 1] as CostedArc;
      if (isBreakingTurn(last, step, graph)) flush();
    } else {
      flush();
    }
    if (!cur) cur = { kind, arcs: [] };
    (cur as Segment).arcs.push(step);
    const reached = graph.nodes.get(step.arc.to);
    if (reached?.landmark) flush();
  }
  flush();
  return out;
}

/** True when the route turns more than 45° at a junction (≥ 3 ways) between two arcs. */
function isBreakingTurn(prev: CostedArc, next: CostedArc, graph: RouteGraph): boolean {
  const junction = prev.arc.to;
  if ((graph.out.get(junction)?.length ?? 0) < 3) return false;
  const n = graph.nodes;
  const a = n.get(prev.arc.from);
  const b = n.get(junction);
  const c = n.get(next.arc.to);
  if (!a || !b || !c) return false;
  const h1 = headingOf(a, b);
  const h2 = headingOf(b, c);
  return !!h1 && !!h2 && Math.abs(turnAngle(h1, h2)) > BREAK_TURN_DEG;
}
