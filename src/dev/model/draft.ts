// Pure editing operations over a floor file (BUILDING metres). Every function returns a new
// FloorFile and never mutates its input, so the tool can keep an undo stack of snapshots.
import { edgeKey } from '../../core/index';
import type {
  AreaSource,
  FloorEdge,
  FloorFile,
  FloorPlan,
  NodeSource,
  Vec2,
} from '../../core/index';

/** Data convention: coordinates with at most 2 decimals (ESQUEMA_DATOS §2). */
export const round2 = (v: number): number => Math.round(v * 100) / 100 || 0;
export const roundVec = (p: Vec2): Vec2 => [round2(p[0]), round2(p[1])];

export const SLUG_RE = /^[a-z0-9-]+$/;

/**
 * Next free node ID `{floorId}.n###`. IDs are never recycled (ESQUEMA §3): every list given
 * (the published base and the draft) counts.
 */
export function nextNodeId(floorId: string, ...lists: NodeSource[][]): string {
  let max = 0;
  const re = new RegExp(`^${floorId.replace(/\./g, '\\.')}\\.n(\\d+)$`);
  for (const list of lists)
    for (const n of list) {
      const m = re.exec(n.id);
      if (m) max = Math.max(max, Number(m[1]));
    }
  return `${floorId}.n${String(max + 1).padStart(3, '0')}`;
}

export const areaId = (floorId: string, slug: string): string => `${floorId}.ar-${slug}`;

/** Next free automatic area slug on the floor: zona-1, zona-2… */
export function autoAreaSlug(floorId: string, areas: AreaSource[]): string {
  const taken = new Set(areas.map((a) => a.id));
  let i = 1;
  while (taken.has(areaId(floorId, `zona-${i}`))) i++;
  return `zona-${i}`;
}

/** Drops empty optional fields so the exported JSON stays minimal (dz 0, empty zone…). */
export function cleanNode(n: NodeSource): NodeSource {
  const out: NodeSource = { id: n.id, kind: n.kind, at: roundVec(n.at) };
  if (n.landmark?.trim()) out.landmark = n.landmark.trim();
  if (n.dz !== undefined && round2(n.dz) !== 0) out.dz = round2(n.dz);
  if (n.zone?.trim()) out.zone = n.zone.trim();
  return out;
}

export function cleanEdge(e: FloorEdge): FloorEdge {
  const out: FloorEdge = { a: e.a, b: e.b };
  if (e.steps) out.steps = Math.max(0, Math.round(e.steps));
  if (e.slopePct) out.slopePct = Math.max(0, round2(e.slopePct));
  if (e.outdoor !== undefined) out.outdoor = e.outdoor;
  if (e.covered !== undefined) out.covered = e.covered;
  if (e.oneway) out.oneway = true;
  if (e.accessible !== undefined) out.accessible = e.accessible;
  return out;
}

export function addNode(f: FloorFile, n: NodeSource): FloorFile {
  if (f.nodes.some((x) => x.id === n.id)) return f;
  return { ...f, nodes: [...f.nodes, cleanNode(n)] };
}

export function updateNode(f: FloorFile, id: string, patch: Partial<NodeSource>): FloorFile {
  return {
    ...f,
    nodes: f.nodes.map((n) => (n.id === id ? cleanNode({ ...n, ...patch, id }) : n)),
  };
}

/** Removes a node and its edges in this file (the same cascade as ESQUEMA §8). */
export function removeNode(f: FloorFile, id: string): FloorFile {
  return {
    ...f,
    nodes: f.nodes.filter((n) => n.id !== id),
    edges: f.edges.filter((e) => e.a !== id && e.b !== id),
  };
}

export function findEdge(f: FloorFile, a: string, b: string): FloorEdge | undefined {
  const k = edgeKey(a, b);
  return f.edges.find((e) => edgeKey(e.a, e.b) === k);
}

export function addEdge(f: FloorFile, a: string, b: string): FloorFile {
  if (a === b || findEdge(f, a, b)) return f;
  const ids = new Set(f.nodes.map((n) => n.id));
  if (!ids.has(a) || !ids.has(b)) return f;
  return { ...f, edges: [...f.edges, { a, b }] };
}

export function updateEdge(
  f: FloorFile,
  a: string,
  b: string,
  patch: Partial<FloorEdge>,
): FloorFile {
  const k = edgeKey(a, b);
  return {
    ...f,
    edges: f.edges.map((e) =>
      edgeKey(e.a, e.b) === k ? cleanEdge({ ...e, ...patch, a: e.a, b: e.b }) : e,
    ),
  };
}

export function removeEdge(f: FloorFile, a: string, b: string): FloorFile {
  const k = edgeKey(a, b);
  return { ...f, edges: f.edges.filter((e) => edgeKey(e.a, e.b) !== k) };
}

export function addArea(f: FloorFile, area: AreaSource): FloorFile {
  if (area.polygon.length < 3 || f.areas.some((a) => a.id === area.id)) return f;
  return { ...f, areas: [...f.areas, { ...area, polygon: area.polygon.map(roundVec) }] };
}

export function updateArea(f: FloorFile, id: string, patch: Partial<AreaSource>): FloorFile {
  return {
    ...f,
    areas: f.areas.map((a) => {
      if (a.id !== id) return a;
      const next: AreaSource = {
        ...a,
        ...patch,
        id,
        polygon: (patch.polygon ?? a.polygon).map(roundVec),
      };
      if (!next.poi) delete next.poi;
      return next;
    }),
  };
}

export function removeArea(f: FloorFile, id: string): FloorFile {
  return { ...f, areas: f.areas.filter((a) => a.id !== id) };
}

export function setPlan(f: FloorFile, plan: FloorPlan): FloorFile {
  return { ...f, plan };
}
