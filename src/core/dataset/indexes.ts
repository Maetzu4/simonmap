// Runtime indexes over a compiled dataset (ARQUITECTURA.md §6): by ID, building, floor,
// category and block letter. Built once per dataset; read-only afterwards.
import type {
  CompiledBuilding,
  CompiledFloor,
  CompiledPoi,
  CompiledSite,
  Dataset,
  GraphNode,
} from './compiled-types';
import type { Category, ConnectorSource } from './source-types';

export interface LinkInfo {
  id: string;
  name: string;
  kind: 'bridge' | 'walkway';
  siteId: string;
}

export interface DatasetIndex {
  dataset: Dataset;
  sites: Map<string, CompiledSite>;
  buildings: Map<string, CompiledBuilding>;
  floors: Map<string, CompiledFloor>;
  nodes: Map<string, GraphNode>;
  pois: Map<string, CompiledPoi>;
  categories: Map<string, Category>;
  connectors: Map<string, ConnectorSource & { buildingId: string }>;
  links: Map<string, LinkInfo>;
  /** Block letter → building (letters are unique campus-wide, D-10). */
  buildingsByLetter: Map<string, CompiledBuilding>;
  /** Code → POI (codes are unique campus-wide). */
  poisByCode: Map<string, CompiledPoi>;
  poisByBuilding: Map<string, CompiledPoi[]>;
  poisByFloor: Map<string, CompiledPoi[]>;
  poisByCategory: Map<string, CompiledPoi[]>;
  floorsByBuilding: Map<string, CompiledFloor[]>;
  nodesByFloor: Map<string, GraphNode[]>;
  /** Floor of a building by level: `${buildingId}#${level}`. */
  floorByLevel: Map<string, CompiledFloor>;
}

const byId = <T extends { id: string }>(list: readonly T[]): Map<string, T> =>
  new Map(list.map((x) => [x.id, x]));

function group<T>(list: readonly T[], key: (x: T) => string | null): Map<string, T[]> {
  const out = new Map<string, T[]>();
  for (const x of list) {
    const k = key(x);
    if (k === null) continue;
    const bucket = out.get(k);
    if (bucket) bucket.push(x);
    else out.set(k, [x]);
  }
  return out;
}

export function indexDataset(dataset: Dataset): DatasetIndex {
  const connectors = new Map<string, ConnectorSource & { buildingId: string }>();
  for (const b of dataset.buildings) {
    for (const c of b.connectors) connectors.set(c.id, { ...c, buildingId: b.id });
  }
  const links = new Map<string, LinkInfo>();
  for (const s of dataset.sites) {
    for (const l of s.links)
      links.set(l.id, { id: l.id, name: l.name, kind: l.kind, siteId: s.id });
  }
  const buildingsByLetter = new Map<string, CompiledBuilding>();
  for (const b of dataset.buildings) if (b.letter) buildingsByLetter.set(b.letter, b);
  const poisByCode = new Map<string, CompiledPoi>();
  for (const p of dataset.pois) if (p.code) poisByCode.set(p.code, p);
  const floorByLevel = new Map<string, CompiledFloor>();
  for (const f of dataset.floors) floorByLevel.set(`${f.buildingId}#${f.level}`, f);

  return {
    dataset,
    sites: byId(dataset.sites),
    buildings: byId(dataset.buildings),
    floors: byId(dataset.floors),
    nodes: byId(dataset.nodes),
    pois: byId(dataset.pois),
    categories: byId(dataset.config.categories),
    connectors,
    links,
    buildingsByLetter,
    poisByCode,
    poisByBuilding: group(dataset.pois, (p) => p.buildingId),
    poisByFloor: group(dataset.pois, (p) => p.floorId),
    poisByCategory: group(dataset.pois, (p) => p.category),
    floorsByBuilding: group(dataset.floors, (f) => f.buildingId),
    nodesByFloor: group(dataset.nodes, (n) => n.floorId),
    floorByLevel,
  };
}

/** "Sede 1 · Bloque A · Piso 2" for a node, or the site/exterior label when outside. */
export function nodePath(index: DatasetIndex, nodeId: string): string {
  const n = index.nodes.get(nodeId);
  if (!n) return nodeId;
  const site = n.siteId ? index.sites.get(n.siteId)?.name : undefined;
  const building = n.buildingId ? index.buildings.get(n.buildingId)?.name : undefined;
  const floor = n.floorId ? index.floors.get(n.floorId)?.label : undefined;
  const parts = [site, building, floor].filter((x): x is string => Boolean(x));
  return parts.length ? parts.join(' · ') : 'Exterior';
}
