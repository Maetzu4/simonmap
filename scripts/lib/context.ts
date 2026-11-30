// Registry of every entity in a SourceBundle, with where it lives. Shared by all rules.
import type {
  BuildingBundle,
  FloorRef,
  NodeSource,
  PoiSource,
  SiteBundle,
  SourceBundle,
} from '../../src/core/dataset/index';

export interface NodeInfo {
  id: string;
  file: string;
  kind: NodeSource['kind'] | 'exterior';
  dz: number;
  siteId: string | null;
  buildingId: string | null;
  floorId: string | null;
  level: number | null;
  at: [number, number];
}

export interface PoiInfo {
  poi: PoiSource;
  file: string;
  site: SiteBundle;
  building: BuildingBundle;
  floor: FloorRef | undefined;
}

export interface Context {
  bundle: SourceBundle;
  nodes: Map<string, NodeInfo>;
  pois: PoiInfo[];
  /** All ID declarations: id → files where it is declared (for E002). */
  declarations: Map<string, string[]>;
  buildings: Map<string, { site: SiteBundle; building: BuildingBundle }>;
}

export function buildContext(bundle: SourceBundle): Context {
  const nodes = new Map<string, NodeInfo>();
  const pois: PoiInfo[] = [];
  const declarations = new Map<string, string[]>();
  const buildings = new Map<string, { site: SiteBundle; building: BuildingBundle }>();
  const declare = (id: string, file: string): void => {
    const list = declarations.get(id) ?? [];
    list.push(file);
    declarations.set(id, list);
  };

  const ext = bundle.exterior;
  for (const n of ext.data.nodes) {
    declare(n.id, ext.path);
    nodes.set(n.id, {
      id: n.id,
      file: ext.path,
      kind: 'exterior',
      dz: 0,
      siteId: null,
      buildingId: null,
      floorId: null,
      level: null,
      at: n.at,
    });
  }

  for (const site of bundle.sites) {
    declare(site.data.id, site.path);
    for (const l of site.data.links) declare(l.id, site.path);
    for (const b of site.buildings) {
      const bd = b.data;
      declare(bd.id, b.path);
      buildings.set(bd.id, { site, building: b });
      for (const f of bd.floors) declare(f.id, b.path);
      for (const c of bd.connectors) declare(c.id, b.path);
      for (const f of b.floors) {
        const ref = bd.floors.find((x) => x.id === f.data.id);
        for (const n of f.data.nodes) {
          declare(n.id, f.path);
          nodes.set(n.id, {
            id: n.id,
            file: f.path,
            kind: n.kind,
            dz: n.dz ?? 0,
            siteId: site.data.id,
            buildingId: bd.id,
            floorId: f.data.id,
            level: ref?.level ?? null,
            at: n.at,
          });
        }
        for (const p of f.data.pois) {
          declare(p.id, f.path);
          pois.push({ poi: p, file: f.path, site, building: b, floor: ref });
        }
        for (const a of f.data.areas) declare(a.id, f.path);
      }
    }
  }
  return { bundle, nodes, pois, declarations, buildings };
}

/** "s1.a.p2.n014" → "s1.a.p2". */
export const parentOf = (id: string): string => id.split('.').slice(0, -1).join('.');
