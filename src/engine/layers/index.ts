// engine/layers: scene geometry and the drawing layers of ARQUITECTURA §7.3.
export { buildScene, centroid, insidePolygon } from './scene';
export type { Scene, SceneArea, SceneBuilding, SceneFloor, SceneLabel, AreaKind } from './scene';
export { buildRouteGeometry } from './route-geometry';
export type { RouteGeometry, RouteLeg } from './route-geometry';
export { RectSet, measureLabels, drawLabels } from './labels';
export { drawStreets, drawInactiveBuildings, drawActiveFloor } from './draw-buildings';
export { drawRoute, drawMarkers } from './draw-route';
export { LIGHT_PALETTE, DARK_PALETTE } from './palette';
export type { Palette } from './palette';
