// Route geometry: the itinerary legs as flat arrays of SITE points (x, y, z) plus the dense
// floor index of each point (−1 outdoors), built once per route (not per frame).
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
    const viewFloorId =
      l.kind === 'vertical'
        ? (l.toFloorId ?? l.floorId)
        : l.kind === 'outdoor' || l.kind === 'cross'
          ? null
          : l.floorId;
    const [minX, minY, maxX, maxY] = l.bbox;
    legs.push({ kind: l.kind, pts, floors, viewFloorId, bbox: { minX, minY, maxX, maxY } });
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
