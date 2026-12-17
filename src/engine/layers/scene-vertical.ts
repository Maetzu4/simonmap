// Vertical geometry of the scene (ARQUITECTURA §7.3, §8.3.1), precomputed once per dataset:
// connectors (elevator, stairs, ramp) as their stops stacked through the floors, links
// (pasarelas) at their elevation with their `via` points, and the sunken sectors of a floor
// (areas whose nodes all have dz < 0, like the tunnel under Bloque A).
import type { DatasetIndex } from '../../core/index';
import type { Bounds } from '../camera/ops';
import { insidePolygon } from './polygon';

export type ConnectorKind = 'elevator' | 'stairs' | 'ramp';

export interface SceneConnector {
  id: string;
  kind: ConnectorKind;
  buildingId: string;
  /** Node IDs of the stops, ascending. */
  stops: string[];
  /** x, y, z per stop (SITE metres). */
  pts: Float64Array;
  /** Dense floor index (Scene.floorIndex) per stop. */
  floors: Int32Array;
}

export interface SceneLink {
  id: string;
  kind: 'bridge' | 'walkway';
  nodeA: string;
  nodeB: string;
  /** x, y, z per point: end a, the `via` points (z interpolated by length), end b. */
  pts: Float64Array;
  floorA: number;
  floorB: number;
  floorIdA: string;
  floorIdB: string;
  buildingA: string;
  buildingB: string;
  bounds: Bounds;
  /** Cumulative length (metres, plan view) at each point, and the total. */
  cum: Float64Array;
  len: number;
  /**
   * Where the link leaves the footprint of block A and enters that of block B (metres along
   * it): when a block is drawn as a prism, the piece inside it is painted just before the prism
   * so the walls hide it (D-33). 0 and len when the end is outside its block.
   */
  cutA: number;
  cutB: number;
}

export function buildConnectors(
  index: DatasetIndex,
  floorIndex: Map<string, number>,
): SceneConnector[] {
  const out: SceneConnector[] = [];
  for (const c of index.connectors.values()) {
    const nodes = c.stops.map((id) => index.nodes.get(id)).filter((n) => n !== undefined);
    if (nodes.length < 2) continue;
    const pts = new Float64Array(nodes.length * 3);
    const floors = new Int32Array(nodes.length);
    nodes.forEach((n, i) => {
      pts.set([n.x, n.y, n.z], i * 3);
      floors[i] = n.floorId ? (floorIndex.get(n.floorId) ?? -1) : -1;
    });
    out.push({
      id: c.id,
      kind: c.kind,
      buildingId: c.buildingId,
      stops: nodes.map((n) => n.id),
      pts,
      floors,
    });
  }
  return out;
}

export function byBuilding(list: SceneConnector[]): Map<string, SceneConnector[]> {
  const out = new Map<string, SceneConnector[]>();
  for (const c of list) out.set(c.buildingId, [...(out.get(c.buildingId) ?? []), c]);
  return out;
}

export function buildLinks(index: DatasetIndex, floorIndex: Map<string, number>): SceneLink[] {
  const out: SceneLink[] = [];
  for (const s of index.dataset.sites) {
    for (const l of s.links) {
      const a = index.nodes.get(l.a);
      const b = index.nodes.get(l.b);
      if (!a || !b || !a.floorId || !b.floorId || !a.buildingId || !b.buildingId) continue;
      const xy: [number, number][] = [[a.x, a.y], ...(l.via ?? []), [b.x, b.y]];
      const cum = [0];
      for (let i = 1; i < xy.length; i++) {
        const p = xy[i - 1] ?? [0, 0];
        const q = xy[i] ?? [0, 0];
        cum.push((cum[i - 1] ?? 0) + Math.hypot(q[0] - p[0], q[1] - p[1]));
      }
      const total = cum[cum.length - 1] || 1;
      const pts = new Float64Array(xy.length * 3);
      const bounds = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
      xy.forEach(([x, y], i) => {
        const t = (cum[i] ?? 0) / total;
        pts.set([x, y, a.z + (b.z - a.z) * t], i * 3);
        bounds.minX = Math.min(bounds.minX, x);
        bounds.minY = Math.min(bounds.minY, y);
        bounds.maxX = Math.max(bounds.maxX, x);
        bounds.maxY = Math.max(bounds.maxY, y);
      });
      out.push({
        id: l.id,
        kind: l.kind,
        nodeA: a.id,
        nodeB: b.id,
        pts,
        floorA: floorIndex.get(a.floorId) ?? -1,
        floorB: floorIndex.get(b.floorId) ?? -1,
        floorIdA: a.floorId,
        floorIdB: b.floorId,
        buildingA: a.buildingId,
        buildingB: b.buildingId,
        bounds,
        cum: Float64Array.from(cum),
        len: cum[cum.length - 1] ?? 0,
        cutA: 0,
        cutB: cum[cum.length - 1] ?? 0,
      });
    }
  }
  return out;
}

/**
 * Sunken offset of an area: the lowest dz of the graph nodes inside it when every one of them
 * is below the floor (dz < 0), else 0. `nodes` holds x, y, z triples; `dz` runs in parallel.
 */
export function areaDz(pts: Float64Array, nodes: Float64Array, dz: readonly number[]): number {
  let inside = 0;
  let min = 0;
  for (let i = 0; i < dz.length; i++) {
    if (!insidePolygon(pts, nodes[3 * i] ?? 0, nodes[3 * i + 1] ?? 0)) continue;
    const d = dz[i] ?? 0;
    if (d >= 0) return 0;
    inside++;
    if (d < min) min = d;
  }
  return inside > 0 ? min : 0;
}

/** Sets cutA / cutB of a link from the footprints of its two blocks (sampled every 0.2 m). */
export function cutLink(l: SceneLink, footA: Float64Array, footB: Float64Array): void {
  const at = (d: number, out: [number, number]): [number, number] => {
    const c = l.cum;
    let i = 0;
    while (i + 2 < c.length && (c[i + 1] ?? 0) < d) i++;
    const a = c[i] ?? 0;
    const u = Math.min(1, Math.max(0, (d - a) / ((c[i + 1] ?? a) - a || 1)));
    const p = l.pts;
    out[0] = (p[3 * i] ?? 0) + ((p[3 * i + 3] ?? 0) - (p[3 * i] ?? 0)) * u;
    out[1] = (p[3 * i + 1] ?? 0) + ((p[3 * i + 4] ?? 0) - (p[3 * i + 1] ?? 0)) * u;
    return out;
  };
  const q: [number, number] = [0, 0];
  const step = 0.2;
  let d = 0;
  while (d < l.len && insidePolygon(footA, ...at(d, q))) d += step;
  l.cutA = Math.min(d, l.len);
  d = l.len;
  while (d > l.cutA && insidePolygon(footB, ...at(d, q))) d -= step;
  l.cutB = Math.max(d, l.cutA);
}
