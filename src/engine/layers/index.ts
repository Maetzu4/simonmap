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
export {
  drawInactiveBuildings,
  inactiveOrder,
  PRISM_ALPHA_INDOOR,
  ROOF_ABOVE_TOP_M,
} from './draw-buildings';
export { drawUrban, GLYPH_MIN_SCALE } from './draw-urban';
export { parseBasemap, buildUrban, CROSSING_WIDTH_M } from './urban';
export type { BasemapFeature, UrbanCrossing, UrbanKind, UrbanScene, StreetLabel } from './urban';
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
export {
  drawLinks,
  drawLink,
  drawConnectors,
  isHotLink,
  linkAlpha,
  LINK_OVERVIEW,
  VERTICAL_DIM,
} from './draw-vertical';
export { drawBase, drawOverlay, LAYER_ORDER, paintFrame } from './compose';
export { drawUser, USER_DOT_PX } from './draw-user';
export type { LayerName } from './compose';
export { createFrameState } from './frame';
export type { FrameState } from './frame';
export { drawRoute, drawMarkers, pulsing, PULSE_MS, PULSE_PERIOD_MS } from './draw-route';
export { LIGHT_PALETTE, DARK_PALETTE } from './palette';
export type { Palette } from './palette';
