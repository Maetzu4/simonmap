// Camera state (ARQUITECTURA.md §7.1). Plain numbers only: the render loop reads and mutates
// these fields in place, so nothing is allocated per frame (REGLAS §4.1).

export interface CameraState {
  /** Center, in SITE metres (x = East, y = North), on the plane of the active floor. */
  cx: number;
  cy: number;
  /** log2 of the scale: 2^zoom CSS pixels per metre. */
  zoom: number;
  /** Compass bearing (degrees, clockwise from North) that points to the top of the screen. */
  azimuth: number;
  /** Viewing angle above the ground: 90 = top-down 2D, TILT_ISO = isometric. */
  tilt: number;
  /** Visual separation between floors (1 = true height). */
  floorSpread: number;
}

/** Isometric tilt: the ground is flattened to sin(30°) = 0.5 (classic 2:1 isometry). */
export const TILT_ISO = 30;
export const TILT_2D = 90;

/** Zoom limits in log2 px/m: 2^-1 = 0.5 px/m (campus overview) … 2^7 = 128 px/m (a door). */
export const ZOOM_MIN = -1;
export const ZOOM_MAX = 7;

export function createCamera(init: Partial<CameraState> = {}): CameraState {
  return {
    cx: 0,
    cy: 0,
    zoom: 2,
    azimuth: 0,
    tilt: TILT_ISO,
    floorSpread: 1,
    ...init,
  };
}

export function copyCamera(from: CameraState, to: CameraState): CameraState {
  to.cx = from.cx;
  to.cy = from.cy;
  to.zoom = from.zoom;
  to.azimuth = from.azimuth;
  to.tilt = from.tilt;
  to.floorSpread = from.floorSpread;
  return to;
}

/** Wraps an angle into [0, 360). */
export function normalizeDeg(deg: number): number {
  const r = deg % 360;
  return r < 0 ? r + 360 : r;
}

/** Signed difference b − a along the shortest arc, in (−180, 180]. */
export function shortestDeltaDeg(a: number, b: number): number {
  let d = normalizeDeg(b - a);
  if (d > 180) d -= 360;
  return d;
}
