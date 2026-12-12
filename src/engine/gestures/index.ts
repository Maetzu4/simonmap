// engine/gestures public API (ARQUITECTURA.md §7.6).
export {
  GestureRecognizer,
  TOUCH_SLOP_PX,
  PINCH_THRESHOLD,
  ROTATE_THRESHOLD_DEG,
  DRAG_ROTATE_DEG_PER_PX,
} from './recognizer';
export type { GestureSink } from './recognizer';
export { VelocityTracker } from './velocity';
export { Inertia, resistance, INERTIA_TAU_MS, INERTIA_MAX_SPEED } from './physics';
export {
  wheelDeltaPx,
  wheelZoomDelta,
  keyAction,
  KEY_PAN_PX,
  KEY_ZOOM,
  KEY_ROTATE_DEG,
} from './desktop';
export type { KeyAction } from './desktop';
export { InputController } from './controller';
export type { CameraLimits, InputHost } from './controller';
export { bindDom } from './bind-dom';
export type { DomBinding } from './bind-dom';
