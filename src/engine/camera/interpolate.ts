// Camera interpolation (ARQUITECTURA.md §7.1): zoom in log space, azimuth along the shortest
// arc, tilt and floorSpread linearly. Writes into `out` (no allocation).
import { normalizeDeg, shortestDeltaDeg, type CameraState } from './state';

export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Zoom is already log2, so a linear blend is a geometric blend of the scale. */
export const lerpZoom = lerp;

/** Interpolates an angle along the shortest arc; the result is in [0, 360). */
export function lerpAngleDeg(a: number, b: number, t: number): number {
  return normalizeDeg(a + shortestDeltaDeg(a, b) * t);
}

export function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

export function interpolateCamera(
  from: CameraState,
  to: CameraState,
  t: number,
  out: CameraState,
): CameraState {
  out.cx = lerp(from.cx, to.cx, t);
  out.cy = lerp(from.cy, to.cy, t);
  out.zoom = lerpZoom(from.zoom, to.zoom, t);
  out.azimuth = lerpAngleDeg(from.azimuth, to.azimuth, t);
  out.tilt = lerp(from.tilt, to.tilt, t);
  out.floorSpread = lerp(from.floorSpread, to.floorSpread, t);
  return out;
}
