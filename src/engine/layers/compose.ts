// Paint order of ARQUITECTURA §7.3, in one place. The renderer calls drawBase() and then either
// the editor tool (mapping mode) or drawOverlay(). With `f.trace` set (tests), every layer
// records its name so the order can be checked without a real canvas.
import { drawInactiveBuildings } from './draw-buildings';
import { drawMarkers, drawRoute } from './draw-route';
import { drawBuildingStack, SEMI_ACTIVE } from './draw-stack';
import { drawUrban } from './draw-urban';
import { drawConnectors, drawLinks } from './draw-vertical';
import type { FrameState } from './frame';
import { drawLabels } from './labels';
import type { RouteGeometry } from './route-geometry';
import type { Scene } from './scene';

export const LAYER_ORDER = [
  'urban',
  'inactive',
  'stack',
  'links',
  'connectors',
  'route',
  'markers',
  'labels',
] as const;

export type LayerName = (typeof LAYER_ORDER)[number];

/**
 * Layers 1–4: urban basemap and crossings; inactive prisms interleaved with the idle links; the
 * floor stack(s), faded by `f.indoor` while entering or leaving a block; the hot links.
 */
export function drawBase(f: FrameState, scene: Scene): void {
  f.trace?.push('urban');
  drawUrban(f, scene);
  f.trace?.push('inactive');
  drawInactiveBuildings(f, scene);
  f.trace?.push('stack');
  const semi = f.semiBuilding && f.semiFloor && !f.bare;
  if (semi && f.semiBuilding && f.semiFloor)
    drawBuildingStack(f, f.semiBuilding, f.semiFloor, SEMI_ACTIVE, scene.floors);
  if (f.building && f.floor && f.indoor > 0)
    drawBuildingStack(f, f.building, f.floor, (semi ? SEMI_ACTIVE : 1) * f.indoor, scene.floors);
  if (f.bare) return;
  f.trace?.push('links');
  drawLinks(f, scene);
}

/** Layers 5–7: connectors, the route, the markers and the screen-space labels. */
export function drawOverlay(
  f: FrameState,
  scene: Scene,
  route: RouteGeometry | null,
  activeLeg: number,
): void {
  f.trace?.push('connectors');
  drawConnectors(f, scene);
  f.trace?.push('route');
  drawRoute(f, route, activeLeg);
  f.trace?.push('markers');
  drawMarkers(f, route);
  f.trace?.push('labels');
  drawLabels(f, scene, null);
}
