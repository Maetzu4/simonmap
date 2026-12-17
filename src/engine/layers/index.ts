// engine/layers: scene geometry and the drawing layers of ARQUITECTURA §7.3.
export { buildScene, centroid, insidePolygon } from './scene';
export type {
  Scene,
  SceneArea,
  SceneBuilding,
  SceneFloor,
  SceneLabel,
  AreaKind,
  ConnectorKind,
  SceneConnector,
  SceneLink,
} from './scene';
export { areaDz } from './scene-vertical';
export { buildRouteGeometry } from './route-geometry';
export type { RouteGeometry, RouteLeg } from './route-geometry';
export { RectSet, measureLabels, drawLabels } from './labels';
export { drawStreets, drawInactiveBuildings } from './draw-buildings';
export {
  drawBuildingStack,
  stackMode,
  stackAlpha,
  ALPHA_BELOW,
  ALPHA_ABOVE,
  ALPHA_XRAY,
  SEMI_ACTIVE,
} from './draw-stack';
export type { StackMode } from './draw-stack';
export { drawLinks, drawConnectors, linkAlpha, VERTICAL_DIM } from './draw-vertical';
export { drawBase, drawOverlay, LAYER_ORDER } from './compose';
export type { LayerName } from './compose';
export { createFrameState } from './frame';
export type { FrameState } from './frame';
export { drawRoute, drawMarkers } from './draw-route';
export { LIGHT_PALETTE, DARK_PALETTE } from './palette';
export type { Palette } from './palette';
