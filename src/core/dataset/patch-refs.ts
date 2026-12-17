// Reference checks around a wfPatch (ESQUEMA_DATOS.md §8): who still points to a removed ID.
// References from other files are reported, never deleted.
import type { FloorFile, SourceBundle } from './source-types';

/** A reference to an ID, found somewhere in data/. */
export interface IdReference {
  id: string;
  file: string;
  /** Human description, in Spanish: «parada del conector s1.a.elv1». */
  where: string;
}

/**
 * References to `ids` from files OTHER than `file`: connector stops, assistance, default
 * origins, links, exterior edges and other floors. They are reported, never deleted (§8).
 */
export function findExternalRefs(
  bundle: SourceBundle,
  file: string,
  ids: ReadonlySet<string>,
): IdReference[] {
  const out: IdReference[] = [];
  const hit = (id: string, f: string, where: string): void => {
    if (ids.has(id)) out.push({ id, file: f, where });
  };
  for (const e of bundle.exterior.data.edges) {
    hit(e.a, bundle.exterior.path, `arista exterior ${e.a}–${e.b}`);
    hit(e.b, bundle.exterior.path, `arista exterior ${e.a}–${e.b}`);
  }
  for (const s of bundle.sites) {
    hit(s.data.defaultOrigin, s.path, `origen por defecto de ${s.data.id}`);
    for (const l of s.data.links) {
      hit(l.a, s.path, `pasarela ${l.id}`);
      hit(l.b, s.path, `pasarela ${l.id}`);
    }
    for (const b of s.buildings) {
      for (const c of b.data.connectors) {
        for (const st of c.stops) hit(st, b.path, `parada del conector ${c.id}`);
      }
      if (b.data.assistance) hit(b.data.assistance.node, b.path, `asistencia de ${b.data.id}`);
      for (const f of b.floors) {
        if (f.path === file) continue;
        for (const e of f.data.edges) {
          hit(e.a, f.path, `arista ${e.a}–${e.b}`);
          hit(e.b, f.path, `arista ${e.a}–${e.b}`);
        }
        for (const p of f.data.pois) hit(p.node, f.path, `nodo del POI ${p.id}`);
      }
    }
  }
  return out;
}

/** References inside one floor file that point to IDs that are not in it. */
export function danglingInFloor(floor: FloorFile, file: string): IdReference[] {
  const nodes = new Set(floor.nodes.map((n) => n.id));
  const pois = new Set(floor.pois.map((p) => p.id));
  const areas = new Set(floor.areas.map((a) => a.id));
  const out: IdReference[] = [];
  for (const e of floor.edges) {
    for (const id of [e.a, e.b])
      if (!nodes.has(id)) out.push({ id, file, where: `arista ${e.a}–${e.b}` });
  }
  for (const p of floor.pois) {
    if (!nodes.has(p.node)) out.push({ id: p.node, file, where: `nodo del POI ${p.id}` });
    if (p.area && !areas.has(p.area)) out.push({ id: p.area, file, where: `área del POI ${p.id}` });
  }
  for (const a of floor.areas) {
    if (a.poi && !pois.has(a.poi)) out.push({ id: a.poi, file, where: `POI del área ${a.id}` });
  }
  return out;
}
