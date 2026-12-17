// Types of the editable source files under data/ (ESQUEMA_DATOS.md §5).
// They mirror schemas/*.schema.json; a schema change updates both (REGLAS §3.7).

export type Vec2 = [number, number];

export interface PeakGroup {
  days: number[]; // 1 = Monday … 7 = Sunday
  times: string[]; // "HH:MM"
}

export interface Category {
  id: string;
  label: string;
  uniquePerSite?: boolean;
  icon?: string;
}

export interface ConfigFile {
  schemaVersion: 1;
  datasetVersion: string;
  speeds: { standardMps: number; accessibleMps: number };
  costs: {
    stairsPerFloorSec: number;
    elevatorWaitSec: number;
    elevatorWaitPeakSec: number;
    elevatorPerFloorSec: number;
    signalizedWaitSec: number;
    uncontrolledPenaltySec: number;
  };
  accessibility: { maxSlopePct: number };
  peak: {
    schedule: PeakGroup[];
    beforeMin: number;
    afterMin: number;
    showNotice: boolean;
    timezone: string;
  };
  categories: Category[];
  embed: { allowedOrigins: string[] };
}

export interface CampusFile {
  id: string;
  name: string;
  origin: { lat: number; lon: number };
  sites: string[];
  basemap: string;
  attribution?: string;
  /** Present while the data is a fictional demo map: the UI shows a discreet badge (D-35). */
  demo?: { label: string; note?: string };
}

export type CrossingKind = 'signalized' | 'zebra' | 'uncontrolled';

export interface ExteriorEdge {
  a: string;
  b: string;
  kind?: 'sidewalk' | 'crossing' | 'path';
  crossing?: CrossingKind;
  curbRamps?: boolean | null;
  steps?: number;
  slopePct?: number;
  covered?: boolean;
  riskOnRain?: boolean;
  oneway?: boolean;
  accessible?: boolean;
  name?: string;
}

export interface ExteriorFile {
  nodes: { id: string; at: Vec2; landmark?: string }[];
  edges: ExteriorEdge[];
}

export interface LinkSource {
  id: string;
  name: string;
  kind: 'bridge' | 'walkway';
  a: string;
  b: string;
  via?: Vec2[];
  steps?: number;
  slopePct?: number;
  covered?: boolean;
  accessible?: boolean;
}

export interface SiteFile {
  id: string;
  name: string;
  shortName: string;
  geofence: Vec2[];
  buildings: string[];
  defaultOrigin: string;
  links: LinkSource[];
}

export interface FloorRef {
  id: string;
  level: number;
  kind: 'standard' | 'roof';
  label: string;
  elevation: number;
  height: number;
}

export interface ConnectorSource {
  id: string;
  name: string;
  kind: 'elevator' | 'stairs' | 'ramp';
  stops: string[];
  waitSec?: number;
  waitPeakSec?: number;
  perFloorSec?: number;
  accessible?: boolean;
  outOfService?: boolean;
  note?: string;
}

export interface BuildingFile {
  id: string;
  name: string;
  letter: string | null;
  transform: { origin: Vec2; rotationDeg: number };
  footprint: Vec2[];
  defaultAzimuth: number;
  floors: FloorRef[];
  connectors: ConnectorSource[];
  assistance?: { node: string; label: string; phone?: string };
}

export type NodeKind = 'path' | 'door' | 'entrance' | 'reception' | 'landing' | 'anchor';

export interface NodeSource {
  id: string;
  kind: NodeKind;
  at: Vec2;
  landmark?: string;
  dz?: number;
  zone?: string;
}

export interface FloorEdge {
  a: string;
  b: string;
  steps?: number;
  slopePct?: number;
  outdoor?: boolean;
  covered?: boolean;
  oneway?: boolean;
  accessible?: boolean;
}

export interface PoiSource {
  id: string;
  code: string | null;
  name: string;
  aliases?: string[];
  category: string;
  node: string;
  area?: string;
  tags?: string[];
}

export interface AreaSource {
  id: string;
  kind: 'room' | 'corridor' | 'void' | 'stairwell' | 'restroom' | 'green' | 'terrace';
  polygon: Vec2[];
  poi?: string;
}

export interface CalibrationPoint {
  uv: Vec2;
  m: Vec2;
}

export interface FloorFile {
  id: string;
  plan: { src: string; calibration: { points: CalibrationPoint[] } } | null;
  nodes: NodeSource[];
  edges: FloorEdge[];
  pois: PoiSource[];
  areas: AreaSource[];
}

/** A building with its floor files, as loaded from disk. */
export interface BuildingBundle {
  path: string;
  data: BuildingFile;
  floors: { path: string; data: FloorFile }[];
}

export interface SiteBundle {
  path: string;
  data: SiteFile;
  buildings: BuildingBundle[];
}

/** Every source file of data/, already parsed. Pure data: no file system access. */
export interface SourceBundle {
  config: { path: string; data: ConfigFile };
  campus: { path: string; data: CampusFile };
  exterior: { path: string; data: ExteriorFile };
  sites: SiteBundle[];
}
