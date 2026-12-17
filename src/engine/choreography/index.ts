// engine/choreography public API (ARQUITECTURA §7.5): leg presets, stage transition, preview.
export {
  planLeg,
  grow,
  union,
  SPREAD_PEAK,
  ENTER_SPREAD_PEAK,
  VERTICAL_MS,
  EXIT_ENTER_MIN_MS,
  LEG_MIN_SIZE_M,
  CONNECTOR_MIN_SIZE_M,
  EXIT_MIN_SIZE_M,
  OUTDOOR_MIN_SIZE_M,
  CROSS_MIN_SIZE_M,
  ENTER_MIN_SIZE_M,
  ARRIVE_SIZE_M,
  ZOOM_MAX_LEG,
  ZOOM_MAX_ARRIVE,
  NORTH,
} from './presets';
export type { LegPlan, PathMode } from './presets';
export {
  FloorTransition,
  SWITCH_AT,
  FADE_IN,
  FADE_OUT,
  FADE_ANY,
  OUTDOORS,
  smoothstep,
} from './transition';
export type { TransitionSpec } from './transition';
export { RouteTour, TOUR_DWELL_MS, TOUR_DWELL_OUTDOOR_MS } from './tour';
