// wfPatch export (ESQUEMA_DATOS §8) and the references a draft would leave dangling. The
// compiled dataset tells which nodes other files use (connectors, links, exterior, assistance).
import { diffFloor, floorFilePath, isEmptyPatch } from '../../core/index';
import type { Dataset, FloorFile, FloorPatchOps, WfPatch } from '../../core/index';

export const PATCH_SCHEMA_REF = '../schemas/patch.schema.json';

export interface PatchInput {
  floorId: string;
  base: FloorFile;
  work: FloorFile;
  baseDatasetVersion: string;
  author?: string;
  note?: string;
}

export function buildPatch(i: PatchInput): WfPatch {
  const ops: FloorPatchOps = diffFloor(i.base, i.work);
  const patch: WfPatch = {
    $schema: PATCH_SCHEMA_REF,
    wfPatch: 1,
    file: floorFilePath(i.floorId),
    baseDatasetVersion: i.baseDatasetVersion,
    ops,
  };
  if (i.author?.trim()) patch.author = i.author.trim();
  if (i.note?.trim()) patch.note = i.note.trim();
  return patch;
}

export const patchJson = (p: WfPatch): string => `${JSON.stringify(p, null, 2)}\n`;

export const patchIsEmpty = (p: WfPatch): boolean => isEmptyPatch(p.ops);

export function patchFileName(floorId: string): string {
  return `wfpatch-${floorId}.json`;
}

export interface PatchSummary {
  nodes: number;
  edges: number;
  areas: number;
  removed: number;
  plan: boolean;
}

export function summarize(ops: FloorPatchOps): PatchSummary {
  return {
    nodes: ops.upsertNodes?.length ?? 0,
    edges: ops.upsertEdges?.length ?? 0,
    areas: ops.upsertAreas?.length ?? 0,
    removed:
      (ops.removeNodes?.length ?? 0) +
      (ops.removeEdges?.length ?? 0) +
      (ops.removeAreas?.length ?? 0) +
      (ops.removePois?.length ?? 0),
    plan: ops.setPlan !== undefined,
  };
}

/** Nodes of a floor joined to the graph from other files (they are not W001 orphans). */
export function externallyLinked(ds: Dataset, floorId: string): Set<string> {
  const prefix = `${floorId}.`;
  const out = new Set<string>();
  for (const e of ds.edges) {
    if (e.kind === 'walk') continue;
    if (e.a.startsWith(prefix)) out.add(e.a);
    if (e.b.startsWith(prefix)) out.add(e.b);
  }
  return out;
}

/** Who else points to a node (Spanish descriptions): shown before deleting it. */
export function externalRefsOf(ds: Dataset, nodeId: string): string[] {
  const out = new Set<string>();
  for (const e of ds.edges) {
    if (e.kind === 'walk' || (e.a !== nodeId && e.b !== nodeId)) continue;
    if (e.sourceId) out.add(`${e.kind === 'link' ? 'pasarela' : 'conector'} ${e.sourceId}`);
    else out.add(`arista exterior ${e.a}–${e.b}`);
  }
  for (const b of ds.buildings) {
    if (b.assistance?.node === nodeId) out.add(`asistencia de ${b.id}`);
  }
  for (const s of ds.sites)
    if (s.defaultOrigin === nodeId) out.add(`origen por defecto de ${s.id}`);
  for (const p of ds.pois) if (p.node === nodeId) out.add(`POI ${p.id}`);
  return [...out];
}
