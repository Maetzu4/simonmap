// Scene: geometry precomputed once per dataset, in SITE metres, in flat typed arrays so the
// render loop only reads numbers (REGLAS §4.1). Floors without a plan draw their placeholder
// from `areas` (ARQUITECTURA §7.4).
import { buildingToSite, type DatasetIndex } from '../../core/index';
import type { Bounds } from '../camera/ops';
import { centroid, signedArea } from './polygon';
import { makeLabel, type SceneLabel } from './scene-label';
import {
  areaDz,
  buildConnectors,
  byBuilding,
  buildLinks,
  cutLink,
  type SceneConnector,
  type SceneLink,
} from './scene-vertical';
import { buildUrban, type BasemapFeature, type UrbanScene } from './urban';

export { centroid, insidePolygon } from './polygon';
export type { SceneLabel } from './scene-label';
export type { ConnectorKind, SceneConnector, SceneLink } from './scene-vertical';

export type AreaKind =
  'room' | 'corridor' | 'void' | 'stairwell' | 'restroom' | 'green' | 'terrace';

export interface SceneArea {
  id: string;
  kind: AreaKind;
  /** x0, y0, x1, y1, … in SITE metres. */
  pts: Float64Array;
  poiId: string | null;
  /** Sunken sector (§8.3.1): metres below the floor (< 0), 0 on the main level. */
  dz: number;
  /** Label anchor (area centroid). */
  ax: number;
  ay: number;
}

export interface SceneFloor {
  id: string;
  index: number;
  buildingId: string;
  siteId: string;
  label: string;
  elevation: number;
  areas: SceneArea[];
  /** Some area is sunken (dz < 0): the floor has a tunnel or a lowered sector. */
  sunken: boolean;
  /** Graph nodes on this floor: x, y, z triples; `nodeKinds` in parallel. */
  nodes: Float64Array;
  nodeKinds: string[];
  labels: SceneLabel[];
}

export interface SceneBuilding {
  id: string;
  siteId: string;
  name: string;
  footprint: Float64Array;
  /** The footprint winds counter-clockwise (SITE axes): its outward normals are known. */
  ccw: boolean;
  defaultAzimuth: number;
  groundZ: number;
  topZ: number;
  /** Floors sorted bottom-up by elevation (the paint order of the stack, §7.3). */
  floorIds: string[];
  /** Some floor has a sunken sector (tunnel under the block). */
  tunnel: boolean;
  bounds: Bounds;
  label: SceneLabel;
}

export interface Scene {
  floors: Map<string, SceneFloor>;
  /** Dense floor index (for typed-array comparisons in the route layer). */
  floorIndex: Map<string, number>;
  buildings: SceneBuilding[];
  buildingById: Map<string, SceneBuilding>;
  connectors: SceneConnector[];
  connectorsByBuilding: Map<string, SceneConnector[]>;
  links: SceneLink[];
  /** Exterior walkway segments (paths and sidewalks, not crossings): x0, y0, x1, y1, z = 0. */
  streets: Float64Array;
  /** Basemap and street crossings (layer 1). */
  urban: UrbanScene;
  /** Everything (all sites and the street graph). */
  bounds: Bounds;
}

const emptyBounds = (): Bounds => ({
  minX: Infinity,
  minY: Infinity,
  maxX: -Infinity,
  maxY: -Infinity,
});

function grow(b: Bounds, x: number, y: number): void {
  if (x < b.minX) b.minX = x;
  if (y < b.minY) b.minY = y;
  if (x > b.maxX) b.maxX = x;
  if (y > b.maxY) b.maxY = y;
}

export function buildScene(index: DatasetIndex, basemap: BasemapFeature[] = []): Scene {
  const floors = new Map<string, SceneFloor>();
  const floorIndex = new Map<string, number>();
  const buildings: SceneBuilding[] = [];
  const all = emptyBounds();

  for (const b of index.dataset.buildings) {
    const t = b.transform;
    const toSite = (pts: [number, number][]): Float64Array => {
      const out = new Float64Array(pts.length * 2);
      pts.forEach((p, i) => {
        const q = buildingToSite(p, t);
        out[2 * i] = q[0];
        out[2 * i + 1] = q[1];
      });
      return out;
    };
    const footprint = toSite(b.footprint);
    const bounds = emptyBounds();
    for (let i = 0; i < footprint.length; i += 2)
      grow(bounds, footprint[i] ?? 0, footprint[i + 1] ?? 0);
    const fl = [...(index.floorsByBuilding.get(b.id) ?? [])].sort(
      (p, q) => p.elevation - q.elevation,
    );
    const groundZ = Math.min(...fl.map((f) => f.elevation));
    const topZ = Math.max(...fl.map((f) => f.elevation));
    const [bx, by] = centroid(footprint);
    const name = b.letter ? `Bloque ${b.letter}` : b.name;
    const sb: SceneBuilding = {
      id: b.id,
      siteId: b.siteId,
      name: b.name,
      footprint,
      ccw: signedArea(footprint) > 0,
      defaultAzimuth: b.defaultAzimuth,
      groundZ,
      topZ,
      floorIds: fl.map((f) => f.id),
      tunnel: false,
      bounds,
      label: makeLabel(name, b.name, bx, by, groundZ, 1, null),
    };
    buildings.push(sb);
    grow(all, bounds.minX, bounds.minY);
    grow(all, bounds.maxX, bounds.maxY);

    for (const f of fl) {
      const poiOf = new Map((index.poisByFloor.get(f.id) ?? []).map((p) => [p.id, p]));
      const ns = index.nodesByFloor.get(f.id) ?? [];
      const nodes = new Float64Array(ns.length * 3);
      ns.forEach((n, i) => {
        nodes[3 * i] = n.x;
        nodes[3 * i + 1] = n.y;
        nodes[3 * i + 2] = n.z;
      });
      const nodeDz = ns.map((n) => n.dz);
      const areas: SceneArea[] = f.areas.map((a) => {
        const pts = toSite(a.polygon);
        const [ax, ay] = centroid(pts);
        const dz = areaDz(pts, nodes, nodeDz);
        return { id: a.id, kind: a.kind, pts, poiId: a.poi ?? null, dz, ax, ay };
      });
      // Sunken areas first: the floor's main level paints over them (§8.3.1).
      areas.sort((p, q) => p.dz - q.dz);
      const sunken = areas.some((a) => a.dz < 0);
      if (sunken) sb.tunnel = true;
      const labels: SceneLabel[] = [];
      for (const a of areas) {
        const poi = a.poiId ? poiOf.get(a.poiId) : undefined;
        if (!poi) continue;
        const full =
          poi.code && !poi.name.includes(poi.code) ? `${poi.name} · ${poi.code}` : poi.name;
        labels.push(
          makeLabel(poi.code ?? poi.name, full, a.ax, a.ay, f.elevation, poi.code ? 2 : 3, poi.id),
        );
      }
      // POIs without an area: label at their node.
      for (const p of poiOf.values()) {
        if (areas.some((a) => a.poiId === p.id)) continue;
        const n = index.nodes.get(p.node);
        if (n) labels.push(makeLabel(p.code ?? p.name, p.name, n.x, n.y, f.elevation, 3, p.id));
      }
      labels.sort((x, y) => x.priority - y.priority);
      floorIndex.set(f.id, floorIndex.size);
      floors.set(f.id, {
        id: f.id,
        index: floorIndex.get(f.id) ?? 0,
        buildingId: b.id,
        siteId: b.siteId,
        label: f.label,
        elevation: f.elevation,
        areas,
        sunken,
        nodes,
        nodeKinds: ns.map((n) => n.kind),
        labels,
      });
    }
  }

  const ext = index.dataset.edges.filter((e) => {
    const a = index.nodes.get(e.a);
    const b = index.nodes.get(e.b);
    return a && b && a.floorId === null && b.floorId === null && e.kind !== 'crossing';
  });
  const streets = new Float64Array(ext.length * 4);
  ext.forEach((e, i) => {
    const a = index.nodes.get(e.a);
    const b = index.nodes.get(e.b);
    if (!a || !b) return;
    streets.set([a.x, a.y, b.x, b.y], i * 4);
    grow(all, a.x, a.y);
    grow(all, b.x, b.y);
  });

  const connectors = buildConnectors(index, floorIndex);
  const links = buildLinks(index, floorIndex);
  const byId = new Map(buildings.map((b) => [b.id, b]));
  for (const l of links) {
    const a = byId.get(l.buildingA);
    const b = byId.get(l.buildingB);
    if (a && b) cutLink(l, a.footprint, b.footprint);
  }
  return {
    floors,
    floorIndex,
    buildings,
    buildingById: byId,
    connectors,
    connectorsByBuilding: byBuilding(connectors),
    links,
    streets,
    urban: buildUrban(index, basemap),
    bounds: all,
  };
}
