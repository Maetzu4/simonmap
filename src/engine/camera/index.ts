// engine/camera public API (ARQUITECTURA.md §7.1–§7.2).
export {
  createCamera,
  copyCamera,
  normalizeDeg,
  shortestDeltaDeg,
  TILT_ISO,
  TILT_2D,
  ZOOM_MIN,
  ZOOM_MAX,
} from './state';
export type { CameraState } from './state';
export { Projection } from './projection';
export {
  panBy,
  zoomAbout,
  rotateAbout,
  pinWorldToScreen,
  frameBounds,
  clampCamera,
  isOutOfBounds,
  overshoot,
} from './ops';
export type { Bounds, Insets, Viewport } from './ops';
export {
  lerp,
  lerpZoom,
  lerpAngleDeg,
  interpolateCamera,
  easeInOutCubic,
  easeOutCubic,
} from './interpolate';
export { vanWijk, VAN_WIJK_RHO } from './van-wijk';
export type { VanWijkPath, ViewSample } from './van-wijk';
export { CameraAnimator, REDUCED_MOTION_FADE_MS, spreadPulse } from './animator';
export type { AnimateOptions } from './animator';
