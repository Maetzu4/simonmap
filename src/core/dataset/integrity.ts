// Runtime integrity check of a compiled dataset (cheap; runs on startup).
import type { Dataset } from './compiled-types';

export interface IntegrityResult {
  ok: boolean;
  problems: string[];
}

export function checkIntegrity(d: Dataset): IntegrityResult {
  const problems: string[] = [];
  const nodes = new Set(d.nodes.map((n) => n.id));
  for (const e of d.edges) {
    if (!nodes.has(e.a) || !nodes.has(e.b))
      problems.push(`Arista ${e.a}–${e.b} con extremos inexistentes`);
  }
  for (const p of d.pois) {
    if (!nodes.has(p.node)) problems.push(`POI ${p.id} sin nodo`);
  }
  for (const s of d.sites) {
    if (!nodes.has(s.defaultOrigin)) problems.push(`Sede ${s.id} sin origen por defecto`);
  }
  if (d.meta.schemaVersion !== 1)
    problems.push(`schemaVersion ${String(d.meta.schemaVersion)} no soportada`);
  return { ok: problems.length === 0, problems };
}
