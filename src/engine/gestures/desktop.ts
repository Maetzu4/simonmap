// Desktop input mapping (ARQUITECTURA §7.6): wheel zoom at the cursor, ctrl+wheel (trackpad
// pinch) with deltaMode normalised, and the keyboard shortcuts. Pure functions.

const LINE_PX = 16;
/** log2 zoom per wheel pixel: a 100 px notch ≈ +19 %. */
export const WHEEL_ZOOM_PER_PX = 0.0025;
/** ctrl+wheel is how browsers report a trackpad pinch: finer deltas, higher gain. */
export const PINCH_WHEEL_ZOOM_PER_PX = 0.012;

/** WheelEvent.deltaMode: 0 = pixels, 1 = lines, 2 = pages. Returns pixels. */
export function wheelDeltaPx(delta: number, deltaMode: number, pageHeight: number): number {
  if (deltaMode === 1) return delta * LINE_PX;
  if (deltaMode === 2) return delta * pageHeight;
  return delta;
}

/** Zoom change (log2 units) of one wheel event. Scrolling up / pinching out zooms in. */
export function wheelZoomDelta(
  deltaY: number,
  deltaMode: number,
  ctrlKey: boolean,
  pageHeight: number,
): number {
  const px = wheelDeltaPx(deltaY, deltaMode, pageHeight);
  const dz = -px * (ctrlKey ? PINCH_WHEEL_ZOOM_PER_PX : WHEEL_ZOOM_PER_PX);
  return Math.max(-1, Math.min(1, dz));
}

export type KeyAction =
  | { kind: 'pan'; dx: number; dy: number }
  | { kind: 'zoom'; dz: number }
  | { kind: 'rotate'; deg: number }
  | { kind: 'reset' };

export const KEY_PAN_PX = 80;
export const KEY_ZOOM = 0.5;
export const KEY_ROTATE_DEG = 15;

const ACTIONS: Record<string, KeyAction> = {
  ArrowUp: { kind: 'pan', dx: 0, dy: KEY_PAN_PX },
  ArrowDown: { kind: 'pan', dx: 0, dy: -KEY_PAN_PX },
  ArrowLeft: { kind: 'pan', dx: KEY_PAN_PX, dy: 0 },
  ArrowRight: { kind: 'pan', dx: -KEY_PAN_PX, dy: 0 },
  '+': { kind: 'zoom', dz: KEY_ZOOM },
  '=': { kind: 'zoom', dz: KEY_ZOOM },
  '-': { kind: 'zoom', dz: -KEY_ZOOM },
  _: { kind: 'zoom', dz: -KEY_ZOOM },
  '−': { kind: 'zoom', dz: -KEY_ZOOM },
  q: { kind: 'rotate', deg: KEY_ROTATE_DEG },
  e: { kind: 'rotate', deg: -KEY_ROTATE_DEG },
  r: { kind: 'reset' },
};

/**
 * Keyboard shortcut for a KeyboardEvent.key. Arrows move the view (the map slides the other
 * way), +/− zoom, Q/E rotate, R resets. Returns null for any other key.
 */
export function keyAction(key: string): KeyAction | null {
  return ACTIONS[key.length === 1 ? key.toLowerCase() : key] ?? null;
}
