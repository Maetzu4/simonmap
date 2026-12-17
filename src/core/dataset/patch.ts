// wfPatch (ESQUEMA_DATOS.md §8): the change package exported by ?dev=1. Pure functions shared
// by the dev tool (diff → export), scripts/apply-patch.ts (apply) and the tests.
//
// Rules: one package = one floor file; upsert by ID (whole object replaced or appended); an
// edge is identified by the unordered pair {a, b}; removing a node removes its edges in that
// file; references from OTHER files are never deleted here — they are reported.
import { stableStringify } from './compile';
import type { AreaSource, FloorEdge, FloorFile, NodeSource, PoiSource } from './source-types';

export type FloorPlan = FloorFile['plan'];

export interface FloorPatchOps {
  setPlan?: FloorPlan;
  upsertNodes?: NodeSource[];
  removeNodes?: string[];
  upsertEdges?: FloorEdge[];
  removeEdges?: { a: string; b: string }[];
  upsertPois?: PoiSource[];
  removePois?: string[];
  upsertAreas?: AreaSource[];
  removeAreas?: string[];
}

export interface WfPatch {
  $schema?: string;
  wfPatch: 1;
  file: string;
  baseDatasetVersion: string;
  author?: string;
  note?: string;
  ops: FloorPatchOps;
}

export interface PatchResult {
  floor: FloorFile;
  /** Edges dropped because one of their nodes was removed. */
  cascadedEdges: FloorEdge[];
  added: number;
  replaced: number;
  removed: number;
}

/** Order-independent key of an edge. */
export function edgeKey(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

/** data/ path of a floor file: "s1.a.p2" → "data/sites/s1/buildings/a/floors/p2.json". */
export function floorFilePath(floorId: string): string {
  const [site, building, floor] = floorId.split('.');
  return `data/sites/${site ?? ''}/buildings/${building ?? ''}/floors/${floor ?? ''}.json`;
}

/** Floor ID of a floor file path, or null when the path is not a floor file. */
export function floorIdOfPath(file: string): string | null {
  const m = /^data\/sites\/([a-z0-9-]+)\/buildings\/([a-z0-9-]+)\/floors\/([a-z0-9-]+)\.json$/.exec(
    file,
  );
  return m ? `${m[1]}.${m[2]}.${m[3]}` : null;
}

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

function upsertById<T extends { id: string }>(list: T[], items: T[], r: PatchResult): void {
  for (const it of items) {
    const i = list.findIndex((x) => x.id === it.id);
    if (i >= 0) {
      list[i] = clone(it);
      r.replaced++;
    } else {
      list.push(clone(it));
      r.added++;
    }
  }
}

function removeById<T extends { id: string }>(list: T[], ids: string[], r: PatchResult): T[] {
  const drop = new Set(ids);
  const kept = list.filter((x) => !drop.has(x.id));
  r.removed += list.length - kept.length;
  return kept;
}

/** Applies the operations to a copy of `floor`. The input is never mutated. */
export function applyFloorPatch(floor: FloorFile, ops: FloorPatchOps): PatchResult {
  const out = clone(floor);
  const r: PatchResult = { floor: out, cascadedEdges: [], added: 0, replaced: 0, removed: 0 };
  if (ops.setPlan !== undefined) out.plan = clone(ops.setPlan);

  if (ops.removeNodes?.length) {
    const gone = new Set(ops.removeNodes);
    out.nodes = removeById(out.nodes, ops.removeNodes, r);
    out.edges = out.edges.filter((e) => {
      const hit = gone.has(e.a) || gone.has(e.b);
      if (hit) r.cascadedEdges.push(e);
      return !hit;
    });
  }
  if (ops.upsertNodes) upsertById(out.nodes, ops.upsertNodes, r);

  if (ops.removeEdges?.length) {
    const drop = new Set(ops.removeEdges.map((e) => edgeKey(e.a, e.b)));
    const kept = out.edges.filter((e) => !drop.has(edgeKey(e.a, e.b)));
    r.removed += out.edges.length - kept.length;
    out.edges = kept;
  }
  for (const e of ops.upsertEdges ?? []) {
    const k = edgeKey(e.a, e.b);
    const i = out.edges.findIndex((x) => edgeKey(x.a, x.b) === k);
    if (i >= 0) {
      out.edges[i] = clone(e);
      r.replaced++;
    } else {
      out.edges.push(clone(e));
      r.added++;
    }
  }

  if (ops.removePois?.length) out.pois = removeById(out.pois, ops.removePois, r);
  if (ops.upsertPois) upsertById(out.pois, ops.upsertPois, r);
  if (ops.removeAreas?.length) out.areas = removeById(out.areas, ops.removeAreas, r);
  if (ops.upsertAreas) upsertById(out.areas, ops.upsertAreas, r);
  return r;
}

const same = (a: unknown, b: unknown): boolean => stableStringify(a) === stableStringify(b);

function diffById<T extends { id: string }>(base: T[], work: T[]): { up: T[]; rm: string[] } {
  const baseMap = new Map(base.map((x) => [x.id, x]));
  const workIds = new Set(work.map((x) => x.id));
  const up = work.filter((x) => {
    const b = baseMap.get(x.id);
    return !b || !same(b, x);
  });
  const rm = base.filter((x) => !workIds.has(x.id)).map((x) => x.id);
  return { up: clone(up), rm };
}

const normEdge = (e: FloorEdge): FloorEdge => (e.a < e.b ? e : { ...e, a: e.b, b: e.a });

/**
 * Smallest set of operations that turns `base` into `work` (modulo array order). Edges that
 * disappear only because one of their nodes was removed are left implicit (§8 cascade).
 */
export function diffFloor(base: FloorFile, work: FloorFile): FloorPatchOps {
  const ops: FloorPatchOps = {};
  if (!same(base.plan, work.plan)) ops.setPlan = clone(work.plan);

  const nodes = diffById(base.nodes, work.nodes);
  if (nodes.up.length) ops.upsertNodes = nodes.up;
  if (nodes.rm.length) ops.removeNodes = nodes.rm;

  const gone = new Set(nodes.rm);
  const baseEdges = new Map(base.edges.map((e) => [edgeKey(e.a, e.b), e]));
  const workKeys = new Set(work.edges.map((e) => edgeKey(e.a, e.b)));
  const upEdges = work.edges.filter((e) => {
    const b = baseEdges.get(edgeKey(e.a, e.b));
    return !b || !same(normEdge(b), normEdge(e));
  });
  const rmEdges = base.edges
    .filter((e) => !workKeys.has(edgeKey(e.a, e.b)) && !gone.has(e.a) && !gone.has(e.b))
    .map((e) => ({ a: e.a, b: e.b }));
  if (upEdges.length) ops.upsertEdges = clone(upEdges);
  if (rmEdges.length) ops.removeEdges = rmEdges;

  const pois = diffById(base.pois, work.pois);
  if (pois.up.length) ops.upsertPois = pois.up;
  if (pois.rm.length) ops.removePois = pois.rm;
  const areas = diffById(base.areas, work.areas);
  if (areas.up.length) ops.upsertAreas = areas.up;
  if (areas.rm.length) ops.removeAreas = areas.rm;
  return ops;
}

/** True when the package changes nothing. */
export function isEmptyPatch(ops: FloorPatchOps): boolean {
  return Object.values(ops).every((v) => v === undefined || (Array.isArray(v) && !v.length));
}

/** IDs in the operations that do not belong to `floorId` (one package = one floor file). */
export function foreignIds(floorId: string, ops: FloorPatchOps): string[] {
  const prefix = `${floorId}.`;
  const ids = [
    ...(ops.upsertNodes ?? []).map((n) => n.id),
    ...(ops.removeNodes ?? []),
    ...(ops.upsertEdges ?? []).flatMap((e) => [e.a, e.b]),
    ...(ops.removeEdges ?? []).flatMap((e) => [e.a, e.b]),
    ...(ops.upsertPois ?? []).flatMap((p) => [p.id, p.node, ...(p.area ? [p.area] : [])]),
    ...(ops.removePois ?? []),
    ...(ops.upsertAreas ?? []).flatMap((a) => [a.id, ...(a.poi ? [a.poi] : [])]),
    ...(ops.removeAreas ?? []),
  ];
  return [...new Set(ids.filter((id) => !id.startsWith(prefix)))];
}

/** IDs the package deletes (nodes, POIs and areas). */
export function removedIds(ops: FloorPatchOps): Set<string> {
  return new Set([
    ...(ops.removeNodes ?? []),
    ...(ops.removePois ?? []),
    ...(ops.removeAreas ?? []),
  ]);
}
