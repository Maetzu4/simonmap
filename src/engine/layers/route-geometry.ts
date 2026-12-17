// Route geometry: the itinerary legs as flat arrays of SITE points (x, y, z) plus the dense
// floor index of each point (−1 outdoors), built once per route (not per frame). Each leg also
// knows what the camera choreography needs (§7.5): its floors, its connector or link, and
// whether it goes through a sunken sector (the tunnel under Bloque A, §8.3.1).
import type { DatasetIndex, Itinerary, LegKind } from '../../core/index';
import type { Bounds } from '../camera/ops';
import type { Scene } from './scene';

export interface RouteLeg {
  kind: LegKind;
  /** x, y, z per point. */
  pts: Float64Array;
  /** Floor index per point (Scene.floorIndex), −1 outdoors. */
  floors: Int32Array;
  /** Floor the camera should show for this leg (null = outdoor overview). */
  viewFloorId: string | null;
  /** Floor where the leg starts and, for vertical and link legs, the floor where it ends. */
  fromFloorId: string | null;
  toFloorId: string | null;
  /** Vertical legs: the connector used (null if not found). */
  connectorId: string | null;
  /** Link legs: index in Scene.links (−1 otherwise). */
  link: number;
  /** Cross legs: index in Scene.urban.crossings (−1 otherwise). */
  crossing: number;
  /** Some point is in a sunken sector (dz < 0): the block is drawn translucent. */
  sunken: boolean;
  /** Building of the first point (null outdoors). */
  buildingId: string | null;
  bbox: Bounds;
}

export interface RouteGeometry {
  legs: RouteLeg[];
  /** Origin and destination points (x, y, z) and their floor index. */
  from: Float64Array;
  to: Float64Array;
  fromFloor: number;
  toFloor: number;
  destPoiId: string | null;
}

export function buildRouteGeometry(
  index: DatasetIndex,
  scene: Scene,
  it: Itinerary,
  destPoiId: string | null,
): RouteGeometry {
  const legs: RouteLeg[] = [];
  for (const l of it.legs) {
    const nodes = l.nodeIds.map((id) => index.nodes.get(id)).filter((n) => n !== undefined);
    const pts = new Float64Array(nodes.length * 3);
    const floors = new Int32Array(nodes.length);
    nodes.forEach((n, i) => {
      pts[3 * i] = n.x;
      pts[3 * i + 1] = n.y;
      pts[3 * i + 2] = n.z;
      floors[i] = n.floorId === null ? -1 : (scene.floorIndex.get(n.floorId) ?? -1);
    });
    const first = nodes[0];
    const last = nodes[nodes.length - 1];
    const viewFloorId =
      l.kind === 'vertical'
        ? (l.toFloorId ?? l.floorId)
        : l.kind === 'outdoor' || l.kind === 'cross'
          ? null
          : l.floorId;
    const [minX, minY, maxX, maxY] = l.bbox;
    const bbox = { minX, minY, maxX, maxY };
    let connectorId: string | null = null;
    let link = -1;
    if (l.kind === 'vertical' && first && last) {
      const c = (scene.connectorsByBuilding.get(first.buildingId ?? '') ?? []).find(
        (k) => k.stops.includes(first.id) && k.stops.includes(last.id),
      );
      connectorId = c?.id ?? null;
    }
    if (l.kind === 'link' && first && last) {
      link = scene.links.findIndex(
        (k) =>
          (k.nodeA === first.id && k.nodeB === last.id) ||
          (k.nodeA === last.id && k.nodeB === first.id),
      );
      const lb = scene.links[link]?.bounds;
      if (lb) {
        bbox.minX = Math.min(bbox.minX, lb.minX);
        bbox.minY = Math.min(bbox.minY, lb.minY);
        bbox.maxX = Math.max(bbox.maxX, lb.maxX);
        bbox.maxY = Math.max(bbox.maxY, lb.maxY);
      }
    }
    let crossing = -1;
    if (l.kind === 'cross' && nodes.length >= 2) {
      // The crossing edge is the one whose two ends the leg visits one after the other.
      crossing = scene.urban.crossings.findIndex((c) =>
        nodes.some((n, i) => {
          const m = nodes[i + 1];
          return (
            m !== undefined &&
            ((n.id === c.nodeA && m.id === c.nodeB) || (n.id === c.nodeB && m.id === c.nodeA))
          );
        }),
      );
    }
    legs.push({
      kind: l.kind,
      pts,
      floors,
      viewFloorId,
      fromFloorId: first?.floorId ?? l.floorId,
      toFloorId: last?.floorId ?? l.toFloorId ?? l.floorId,
      connectorId,
      link,
      crossing,
      sunken: nodes.some((n) => n.dz < 0),
      buildingId: first?.buildingId ?? l.buildingId,
      bbox,
    });
  }
  const first = legs[0];
  const last = legs[legs.length - 1];
  const point = (leg: RouteLeg | undefined, end: boolean): Float64Array => {
    if (!leg || leg.pts.length === 0) return new Float64Array(3);
    const i = end ? leg.pts.length - 3 : 0;
    return leg.pts.slice(i, i + 3);
  };
  return {
    legs,
    from: point(first, false),
    to: point(last, true),
    fromFloor: first?.floors[0] ?? -1,
    toFloor: last ? (last.floors[last.floors.length - 1] ?? -1) : -1,
    destPoiId,
  };
}
