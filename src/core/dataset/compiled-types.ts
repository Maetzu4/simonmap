// Types of dist-data/dataset.json (ESQUEMA_DATOS.md §7). Generated, never edited by hand.
import type {
  AreaSource,
  BuildingFile,
  CampusFile,
  ConfigFile,
  CrossingKind,
  NodeKind,
  Vec2,
} from './source-types';

export interface DatasetMeta {
  schemaVersion: 1;
  datasetVersion: string;
  contentHash: string;
  builtAt: string;
}

/** Graph node with coordinates already in SITE metres. `z` = floor elevation + dz. */
export interface GraphNode {
  id: string;
  kind: NodeKind | 'exterior';
  x: number;
  y: number;
  z: number;
  dz: number;
  siteId: string | null;
  buildingId: string | null;
  floorId: string | null;
  level: number | null;
  landmark?: string;
  zone?: string;
}

export type GraphEdgeKind =
  'walk' | 'stairs' | 'elevator' | 'ramp' | 'link' | 'sidewalk' | 'crossing' | 'path';

/** Derived edge. Lengths and accessibility are derived, never written by hand (ESQUEMA §6). */
export interface GraphEdge {
  a: string;
  b: string;
  kind: GraphEdgeKind;
  lengthM: number;
  steps: number;
  slopePct: number;
  accessible: boolean;
  oneway: boolean;
  outdoor: boolean;
  covered: boolean;
  /** Connector or link that produced the edge. */
  sourceId?: string;
  deltaLevel?: number;
  crossing?: CrossingKind;
  curbRamps?: boolean | null;
}

export interface CompiledPoi {
  id: string;
  code: string | null;
  name: string;
  aliases: string[];
  category: string;
  node: string;
  area?: string;
  tags: string[];
  siteId: string;
  buildingId: string;
  floorId: string;
  /** "Sede 1 · Bloque A · Piso 2" */
  path: string;
}

export interface CompiledFloor {
  id: string;
  buildingId: string;
  level: number;
  kind: 'standard' | 'roof';
  label: string;
  elevation: number;
  height: number;
  plan: { src: string; calibration: { points: { uv: Vec2; m: Vec2 }[] } } | null;
  areas: AreaSource[];
}

export interface CompiledBuilding extends Omit<BuildingFile, 'floors'> {
  siteId: string;
  floorIds: string[];
}

export interface CompiledSite {
  id: string;
  name: string;
  shortName: string;
  geofence: Vec2[];
  buildings: string[];
  defaultOrigin: string;
  links: {
    id: string;
    name: string;
    kind: 'bridge' | 'walkway';
    a: string;
    b: string;
    via?: Vec2[];
  }[];
}

export interface SearchEntry {
  poiId: string;
  code: string | null;
  /** Normalized keys: name, aliases, category label and tags. */
  keys: string[];
}

export interface Dataset {
  meta: DatasetMeta;
  config: ConfigFile;
  campus: CampusFile;
  sites: CompiledSite[];
  buildings: CompiledBuilding[];
  floors: CompiledFloor[];
  nodes: GraphNode[];
  edges: GraphEdge[];
  pois: CompiledPoi[];
  search: SearchEntry[];
}
