// SourceBundle → Dataset (ESQUEMA_DATOS.md §7). Hashing is injected so core/ stays pure.
import { normalizeCode, normalizeText } from '../search/normalize';
import type {
  CompiledBuilding,
  CompiledFloor,
  CompiledPoi,
  CompiledSite,
  Dataset,
  SearchEntry,
} from './compiled-types';
import { normalizeGraph } from './normalize';
import type { SourceBundle } from './source-types';

export interface CompileOptions {
  builtAt: string;
  /** Returns a hex digest of the given string (sha-256 in scripts/). */
  hash: (content: string) => string;
}

/** Stable JSON: object keys sorted, so the hash only depends on content. */
export function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  if (value && typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    const keys = Object.keys(obj)
      .filter((k) => obj[k] !== undefined)
      .sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

/** Drops the editor-only "$schema" key from a source object. */
function stripSchema<T extends object>(obj: T): T {
  const copy = { ...obj } as Record<string, unknown>;
  delete copy.$schema;
  return copy as T;
}

export function compileDataset(src: SourceBundle, opts: CompileOptions): Dataset {
  const { nodes, edges } = normalizeGraph(src);
  const categories = new Map(src.config.data.categories.map((c) => [c.id, c.label]));
  const sites: CompiledSite[] = [];
  const buildings: CompiledBuilding[] = [];
  const floors: CompiledFloor[] = [];
  const pois: CompiledPoi[] = [];

  for (const s of src.sites) {
    const sd = s.data;
    sites.push({
      id: sd.id,
      name: sd.name,
      shortName: sd.shortName,
      geofence: sd.geofence,
      buildings: sd.buildings,
      defaultOrigin: sd.defaultOrigin,
      links: sd.links.map((l) => ({
        id: l.id,
        name: l.name,
        kind: l.kind,
        a: l.a,
        b: l.b,
        ...(l.via ? { via: l.via } : {}),
      })),
    });
    for (const b of s.buildings) {
      const { floors: floorRefs, ...rest } = stripSchema(b.data);
      buildings.push({ ...rest, siteId: sd.id, floorIds: floorRefs.map((f) => f.id) });
      // Ascending order of building.floors[], not file order.
      for (const ref of floorRefs) {
        const f = b.floors.find((x) => x.data.id === ref.id);
        if (!f) continue;
        floors.push({
          id: ref.id,
          buildingId: b.data.id,
          level: ref.level,
          kind: ref.kind,
          label: ref.label,
          elevation: ref.elevation,
          height: ref.height,
          plan: f.data.plan,
          areas: f.data.areas,
        });
        for (const p of f.data.pois) {
          pois.push({
            id: p.id,
            code: p.code,
            name: p.name,
            aliases: p.aliases ?? [],
            category: p.category,
            node: p.node,
            ...(p.area ? { area: p.area } : {}),
            tags: p.tags ?? [],
            siteId: sd.id,
            buildingId: b.data.id,
            floorId: ref.id,
            path: `${sd.name} · ${b.data.name} · ${ref.label}`,
          });
        }
      }
    }
  }

  const search: SearchEntry[] = pois.map((p) => {
    const raw = [p.name, ...p.aliases, categories.get(p.category) ?? p.category, ...p.tags];
    return {
      poiId: p.id,
      code: p.code ? normalizeCode(p.code) : null,
      keys: [...new Set(raw.map(normalizeText).filter(Boolean))],
    };
  });

  const body = {
    config: stripSchema(src.config.data),
    campus: stripSchema(src.campus.data),
    sites,
    buildings,
    floors,
    nodes: [...nodes.values()],
    edges,
    pois,
    search,
  };
  const contentHash = opts.hash(stableStringify(body));
  return {
    meta: {
      schemaVersion: 1,
      datasetVersion: src.config.data.datasetVersion,
      contentHash,
      builtAt: opts.builtAt,
    },
    ...body,
  };
}
