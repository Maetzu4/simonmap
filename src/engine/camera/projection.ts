// 2D affine projection (ARQUITECTURA.md §7.2). For a point p (SITE metres) at elevation z:
//
//   screen = Viewport · Scale(2^zoom) · FlattenY(sin tilt) · Rot(azimuth) · (p − center)
//            + [0, −(z − zRef) · floorSpread · 2^zoom · cos tilt]
//
// zRef is the elevation of the active floor, so the active floor stays centred and the inverse
// maps screen → metres of the active floor. Screen y grows downwards; SITE y (North) grows up.
// The object is mutable and reused: update() once per frame, then read numbers (no allocation).
import type { CameraState } from './state';

const DEG = Math.PI / 180;

export class Projection {
  /** CSS pixels of the viewport. */
  width = 1;
  height = 1;
  /** Pixels per metre on the ground plane (2^zoom). */
  scale = 1;
  /** Affine terms for the plane z = zRef: sx = a·x + c·y + e ; sy = b·x + d·y + f. */
  a = 1;
  b = 0;
  c = 0;
  d = -1;
  e = 0;
  f = 0;
  /** Screen-y pixels per metre of elevation above zRef (negative: higher is further up). */
  zk = 0;
  zRef = 0;

  update(cam: CameraState, width: number, height: number, zRef = 0): this {
    const s = Math.pow(2, cam.zoom);
    const ca = Math.cos(cam.azimuth * DEG);
    const sa = Math.sin(cam.azimuth * DEG);
    const st = Math.sin(cam.tilt * DEG);
    const ct = Math.abs(Math.cos(cam.tilt * DEG)) < 1e-9 ? 0 : Math.cos(cam.tilt * DEG);
    this.width = width;
    this.height = height;
    this.scale = s;
    this.a = s * ca;
    this.c = -s * sa;
    this.b = -s * st * sa;
    this.d = -s * st * ca;
    this.e = width / 2 - this.a * cam.cx - this.c * cam.cy;
    this.f = height / 2 - this.b * cam.cx - this.d * cam.cy;
    this.zk = -s * ct * cam.floorSpread;
    this.zRef = zRef;
    return this;
  }

  /** Screen x (CSS px) of a SITE point. */
  sx(x: number, y: number): number {
    return this.a * x + this.c * y + this.e;
  }

  /** Screen y (CSS px) of a SITE point at elevation z. */
  sy(x: number, y: number, z = this.zRef): number {
    return this.b * x + this.d * y + this.f + (z - this.zRef) * this.zk;
  }

  /** Vertical screen offset of the plane at elevation z (to use with setTransform). */
  offsetOf(z: number): number {
    return (z - this.zRef) * this.zk;
  }

  /**
   * Inverse: screen (CSS px) → SITE metres on the plane at elevation z (default: active floor).
   * Writes [x, y] into `out` and returns it.
   */
  unproject<T extends { 0: number; 1: number }>(px: number, py: number, out: T, z = this.zRef): T {
    const det = this.a * this.d - this.b * this.c;
    const u = px - this.e;
    const v = py - this.f - (z - this.zRef) * this.zk;
    out[0] = (this.d * u - this.c * v) / det;
    out[1] = (-this.b * u + this.a * v) / det;
    return out;
  }
}
