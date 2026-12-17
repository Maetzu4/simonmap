// Pure geometry for the mapping tool, in BUILDING metres: hit tests, the magnet ("imán") and
// the validation overlay (W001 orphans, W007 outside the footprint, W008/W009 level changes).
import { edgeKey, pointInPolygon } from '../../core/index';
import type { FloorEdge, FloorFile, NodeSource, Vec2 } from '../../core/index';

const dist = (a: Vec2, b: Vec2): number => Math.hypot(a[0] - b[0], a[1] - b[1]);

export function distToSegment(p: Vec2, a: Vec2, b: Vec2): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy;
  const t = len2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2)) : 0;
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

export function nearestNode(nodes: NodeSource[], p: Vec2, maxM: number): NodeSource | null {
  let best: NodeSource | null = null;
  let bestD = maxM;
  for (const n of nodes) {
    const d = dist(n.at, p);
    if (d <= bestD) {
      bestD = d;
      best = n;
    }
  }
  return best;
}

export function nearestEdge(f: FloorFile, p: Vec2, maxM: number): FloorEdge | null {
  const at = new Map(f.nodes.map((n) => [n.id, n.at]));
  let best: FloorEdge | null = null;
  let bestD = maxM;
  for (const e of f.edges) {
    const a = at.get(e.a);
    const b = at.get(e.b);
    if (!a || !b) continue;
    const d = distToSegment(p, a, b);
    if (d <= bestD) {
      bestD = d;
      best = e;
    }
  }
  return best;
}

/** Index of the closest point within maxM, or −1. */
export function nearestVertex(points: Vec2[], p: Vec2, maxM: number): number {
  let best = -1;
  let bestD = maxM;
  points.forEach((q, i) => {
    const d = dist(q, p);
    if (d <= bestD) {
      bestD = d;
      best = i;
    }
  });
  return best;
}

export interface Snap {
  at: Vec2;
  /** The point landed exactly on a candidate. */
  onto: boolean;
  /** Alignment guides used: vertical line x = value, horizontal line y = value. */
  guideX: number | null;
  guideY: number | null;
}

/**
 * Magnet: within `tolM` of a candidate the point lands on it; otherwise x and y align
 * independently with the closest candidate coordinate (straight corridors in one stroke).
 */
export function snapPoint(p: Vec2, candidates: Vec2[], tolM: number): Snap {
  const i = nearestVertex(candidates, p, tolM);
  if (i >= 0) {
    const c = candidates[i] as Vec2;
    return { at: [c[0], c[1]], onto: true, guideX: null, guideY: null };
  }
  let gx: number | null = null;
  let gy: number | null = null;
  let bx = tolM;
  let by = tolM;
  for (const c of candidates) {
    const dx = Math.abs(c[0] - p[0]);
    const dy = Math.abs(c[1] - p[1]);
    if (dx <= bx) {
      bx = dx;
      gx = c[0];
    }
    if (dy <= by) {
      by = dy;
      gy = c[1];
    }
  }
  return { at: [gx ?? p[0], gy ?? p[1]], onto: false, guideX: gx, guideY: gy };
}

/** True when the whole segment stays inside the polygon (sampled every ~0.5 m, max 64). */
export function segmentInside(a: Vec2, b: Vec2, poly: Vec2[]): boolean {
  const n = Math.min(64, Math.max(2, Math.ceil(dist(a, b) / 0.5)));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    if (!pointInPolygon([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], poly)) return false;
  }
  return true;
}

export interface DraftCheck {
  /** W001: nodes with no edge here and no connector, link or exterior edge elsewhere. */
  orphans: string[];
  /** W007: nodes, edges (edgeKey) and areas that leave the footprint. */
  outsideNodes: string[];
  outsideEdges: string[];
  outsideAreas: string[];
  /** W008: steps > 0 with equal dz. W009: dz changes without steps or slope. */
  stepsFlat: string[];
  levelNoWay: string[];
}

export function checkDraft(
  f: FloorFile,
  footprint: Vec2[],
  externallyLinked: ReadonlySet<string>,
): DraftCheck {
  const at = new Map(f.nodes.map((n) => [n.id, n]));
  const degree = new Set<string>();
  const out: DraftCheck = {
    orphans: [],
    outsideNodes: [],
    outsideEdges: [],
    outsideAreas: [],
    stepsFlat: [],
    levelNoWay: [],
  };
  for (const e of f.edges) {
    const a = at.get(e.a);
    const b = at.get(e.b);
    if (!a || !b) continue;
    degree.add(e.a);
    degree.add(e.b);
    const k = edgeKey(e.a, e.b);
    if (!segmentInside(a.at, b.at, footprint)) out.outsideEdges.push(k);
    const ddz = Math.abs((a.dz ?? 0) - (b.dz ?? 0));
    if ((e.steps ?? 0) > 0 && ddz === 0) out.stepsFlat.push(k);
    if (ddz > 0 && !(e.steps ?? 0) && !(e.slopePct ?? 0)) out.levelNoWay.push(k);
  }
  for (const n of f.nodes) {
    if (!degree.has(n.id) && !externallyLinked.has(n.id)) out.orphans.push(n.id);
    if (!pointInPolygon(n.at, footprint)) out.outsideNodes.push(n.id);
  }
  for (const a of f.areas) {
    if (a.polygon.some((p) => !pointInPolygon(p, footprint))) out.outsideAreas.push(a.id);
  }
  return out;
}

export function issueCount(c: DraftCheck): number {
  return (
    c.orphans.length +
    c.outsideNodes.length +
    c.outsideEdges.length +
    c.outsideAreas.length +
    c.stepsFlat.length +
    c.levelNoWay.length
  );
}
