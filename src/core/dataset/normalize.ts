// SourceBundle → normalized graph (SITE metres + elevation). Tolerant: broken references
// are skipped here and reported by the validator.
import { buildingToSiteRounded, distance3 } from '../geo/frames';
import type { GraphEdge, GraphNode } from './compiled-types';
import {
  connectorAccessible,
  exteriorEdgeAccessible,
  floorEdgeAccessible,
  linkAccessible,
} from './derive';
import type { SourceBundle } from './source-types';

export interface NormalizedGraph {
  nodes: Map<string, GraphNode>;
  edges: GraphEdge[];
}

const r2 = (v: number): number => Math.round(v * 100) / 100;

function len(a: GraphNode, b: GraphNode): number {
  return r2(distance3([a.x, a.y, a.z], [b.x, b.y, b.z]));
}

export function normalizeGraph(src: SourceBundle): NormalizedGraph {
  const maxSlope = src.config.data.accessibility.maxSlopePct;
  const nodes = new Map<string, GraphNode>();
  const edges: GraphEdge[] = [];

  for (const n of src.exterior.data.nodes) {
    nodes.set(n.id, {
      id: n.id,
      kind: 'exterior',
      x: n.at[0],
      y: n.at[1],
      z: 0,
      dz: 0,
      siteId: null,
      buildingId: null,
      floorId: null,
      level: null,
      ...(n.landmark ? { landmark: n.landmark } : {}),
    });
  }

  for (const site of src.sites) {
    for (const b of site.buildings) {
      const bf = b.data;
      for (const f of b.floors) {
        const ref = bf.floors.find((x) => x.id === f.data.id);
        const elevation = ref?.elevation ?? 0;
        for (const n of f.data.nodes) {
          const [x, y] = buildingToSiteRounded(n.at, bf.transform);
          const dz = n.dz ?? 0;
          nodes.set(n.id, {
            id: n.id,
            kind: n.kind,
            x,
            y,
            z: r2(elevation + dz),
            dz,
            siteId: site.data.id,
            buildingId: bf.id,
            floorId: f.data.id,
            level: ref?.level ?? null,
            ...(n.landmark ? { landmark: n.landmark } : {}),
            ...(n.zone ? { zone: n.zone } : {}),
          });
        }
        const roof = ref?.kind === 'roof';
        for (const e of f.data.edges) {
          const na = nodes.get(e.a);
          const nb = nodes.get(e.b);
          if (!na || !nb) continue;
          edges.push({
            a: e.a,
            b: e.b,
            kind: 'walk',
            lengthM: len(na, nb),
            steps: e.steps ?? 0,
            slopePct: e.slopePct ?? 0,
            accessible: floorEdgeAccessible(e, maxSlope),
            oneway: e.oneway ?? false,
            outdoor: e.outdoor ?? roof,
            covered: e.covered ?? !roof,
          });
        }
      }
    }
  }

  // Vertical connectors: one edge per pair of consecutive stops.
  for (const site of src.sites) {
    for (const b of site.buildings) {
      for (const c of b.data.connectors) {
        const acc = connectorAccessible(c);
        for (let i = 0; i + 1 < c.stops.length; i++) {
          const na = nodes.get(c.stops[i] as string);
          const nb = nodes.get(c.stops[i + 1] as string);
          if (!na || !nb) continue;
          edges.push({
            a: na.id,
            b: nb.id,
            kind: c.kind,
            lengthM: len(na, nb),
            steps: 0,
            slopePct: 0,
            accessible: acc,
            oneway: false,
            outdoor: false,
            covered: true,
            sourceId: c.id,
            deltaLevel: (nb.level ?? 0) - (na.level ?? 0),
          });
        }
      }
    }
    for (const l of site.data.links) {
      const na = nodes.get(l.a);
      const nb = nodes.get(l.b);
      if (!na || !nb) continue;
      edges.push({
        a: l.a,
        b: l.b,
        kind: 'link',
        lengthM: len(na, nb),
        steps: l.steps ?? 0,
        slopePct: l.slopePct ?? 0,
        accessible: linkAccessible(l, maxSlope),
        oneway: false,
        outdoor: l.kind === 'bridge',
        covered: l.covered ?? true,
        sourceId: l.id,
      });
    }
  }

  for (const e of src.exterior.data.edges) {
    const na = nodes.get(e.a);
    const nb = nodes.get(e.b);
    if (!na || !nb) continue;
    const kind = e.kind ?? 'sidewalk';
    edges.push({
      a: e.a,
      b: e.b,
      kind,
      lengthM: len(na, nb),
      steps: e.steps ?? 0,
      slopePct: e.slopePct ?? 0,
      accessible: exteriorEdgeAccessible(e, maxSlope),
      oneway: e.oneway ?? false,
      outdoor: true,
      covered: e.covered ?? false,
      ...(kind === 'crossing' && e.crossing ? { crossing: e.crossing } : {}),
      ...(kind === 'crossing' ? { curbRamps: e.curbRamps ?? null } : {}),
    });
  }

  return { nodes, edges };
}
