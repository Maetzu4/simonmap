// Camera operations in screen space. Zoom and rotation keep a focal point fixed: the SITE point
// under the finger (or cursor) before the change stays under it afterwards (ARQUITECTURA §7.6).
// All functions mutate `cam` in place and use module scratch objects (no per-call allocation).
import { Projection } from './projection';
import { normalizeDeg, ZOOM_MAX, ZOOM_MIN, type CameraState } from './state';

const DEG = Math.PI / 180;
const scratch = new Projection();
const w0: [number, number] = [0, 0];

/** Same four margins (a or b may be missing). */
export const sameInsets = (a: Insets | undefined, b: Insets | undefined): boolean =>
  !!a &&
  !!b &&
  a.top === b.top &&
  a.right === b.right &&
  a.bottom === b.bottom &&
  a.left === b.left;

/** Screen margins covered by floating UI (search bar, bottom sheet), in CSS px. */
export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface Viewport {
  width: number;
  height: number;
  /** Framing keeps boxes inside the uncovered area (D-36). Absent = no overlays. */
  inset?: Insets;
}

/** Moves the content by (dx, dy) screen pixels (finger drag). */
export function panBy(cam: CameraState, vp: Viewport, dx: number, dy: number): void {
  const p = scratch.update(cam, vp.width, vp.height);
  const det = p.a * p.d - p.b * p.c;
  // Linear inverse of the screen delta: the world moves with the finger, so the center goes back.
  cam.cx -= (p.d * dx - p.c * dy) / det;
  cam.cy -= (-p.b * dx + p.a * dy) / det;
}

/** Re-centres so the SITE point (wx, wy) on the active plane projects onto screen (fx, fy). */
export function pinWorldToScreen(
  cam: CameraState,
  vp: Viewport,
  wx: number,
  wy: number,
  fx: number,
  fy: number,
): void {
  const p = scratch.update(cam, vp.width, vp.height);
  const dx = fx - p.sx(wx, wy);
  const dy = fy - p.sy(wx, wy);
  if (dx !== 0 || dy !== 0) panBy(cam, vp, dx, dy);
}

/** Adds `dz` (log2 units) to the zoom, keeping the screen point (fx, fy) fixed. */
export function zoomAbout(cam: CameraState, vp: Viewport, dz: number, fx: number, fy: number) {
  scratch.update(cam, vp.width, vp.height).unproject(fx, fy, w0);
  const wx = w0[0];
  const wy = w0[1];
  cam.zoom += dz;
  pinWorldToScreen(cam, vp, wx, wy, fx, fy);
}

/** Adds `deg` to the azimuth (positive = the map turns counter-clockwise), pivot (fx, fy). */
export function rotateAbout(cam: CameraState, vp: Viewport, deg: number, fx: number, fy: number) {
  scratch.update(cam, vp.width, vp.height).unproject(fx, fy, w0);
  const wx = w0[0];
  const wy = w0[1];
  cam.azimuth = normalizeDeg(cam.azimuth + deg);
  pinWorldToScreen(cam, vp, wx, wy, fx, fy);
}

export interface Bounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/**
 * Sets center and zoom so the SITE box fits the viewport with `padding` CSS px, keeping the
 * current azimuth and tilt. `height` above the box (metres × floorSpread) is reserved too.
 */
export function frameBounds(
  cam: CameraState,
  vp: Viewport,
  box: Bounds,
  padding = 24,
  zoomMax = ZOOM_MAX - 1,
): void {
  const ca = Math.cos(cam.azimuth * DEG);
  const sa = Math.sin(cam.azimuth * DEG);
  const st = Math.sin(cam.tilt * DEG);
  let minR = Infinity;
  let maxR = -Infinity;
  let minU = Infinity;
  let maxU = -Infinity;
  for (let i = 0; i < 4; i++) {
    const x = i & 1 ? box.maxX : box.minX;
    const y = i & 2 ? box.maxY : box.minY;
    const r = x * ca - y * sa;
    const u = (x * sa + y * ca) * st;
    if (r < minR) minR = r;
    if (r > maxR) maxR = r;
    if (u < minU) minU = u;
    if (u > maxU) maxU = u;
  }
  const w = Math.max(1, maxR - minR);
  const h = Math.max(1, maxU - minU);
  const ins = vp.inset;
  const l = ins?.left ?? 0;
  const r = ins?.right ?? 0;
  const t = ins?.top ?? 0;
  const b = ins?.bottom ?? 0;
  const availW = Math.max(40, vp.width - 2 * padding - l - r);
  const availH = Math.max(40, vp.height - 2 * padding - t - b);
  const s = Math.min(availW / w, availH / h);
  cam.zoom = Math.min(zoomMax, Math.max(ZOOM_MIN, Math.log2(s)));
  cam.cx = (box.minX + box.maxX) / 2;
  cam.cy = (box.minY + box.maxY) / 2;
  // The box centre goes to the centre of the uncovered area, not of the canvas.
  if (l !== r || t !== b) {
    pinWorldToScreen(cam, vp, cam.cx, cam.cy, (vp.width + l - r) / 2, (vp.height + t - b) / 2);
  }
}

/** Distance from `v` to the interval [min, max] (0 inside). Signed: negative below min. */
export function overshoot(v: number, min: number, max: number): number {
  if (v < min) return v - min;
  if (v > max) return v - max;
  return 0;
}

/** Copies `cam` into `out` with center and zoom clamped to the limits (the spring-back target). */
export function clampCamera(
  cam: CameraState,
  bounds: Bounds,
  zoomMin: number,
  zoomMax: number,
  out: CameraState,
): CameraState {
  out.cx = Math.min(bounds.maxX, Math.max(bounds.minX, cam.cx));
  out.cy = Math.min(bounds.maxY, Math.max(bounds.minY, cam.cy));
  out.zoom = Math.min(zoomMax, Math.max(zoomMin, cam.zoom));
  out.azimuth = cam.azimuth;
  out.tilt = cam.tilt;
  out.floorSpread = cam.floorSpread;
  return out;
}

export function isOutOfBounds(
  cam: CameraState,
  bounds: Bounds,
  zoomMin: number,
  zoomMax: number,
): boolean {
  return (
    overshoot(cam.cx, bounds.minX, bounds.maxX) !== 0 ||
    overshoot(cam.cy, bounds.minY, bounds.maxY) !== 0 ||
    overshoot(cam.zoom, zoomMin, zoomMax) !== 0
  );
}
