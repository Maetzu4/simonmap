// Least-squares affine calibration (image uv → BUILDING metres). Used by the validator
// (E008, W004) and later by the ?dev=1 tool.
import type { Vec2 } from '../dataset/source-types';

/** [a, b, c, d, e, f] so that x = a·u + b·v + c and y = d·u + e·v + f. */
export type Affine = [number, number, number, number, number, number];

export interface AffineFit {
  affine: Affine;
  /** Largest distance in metres between a calibration point and its fitted position. */
  maxResidualM: number;
  rmsResidualM: number;
}

/** Twice the signed area of the triangle; ~0 means collinear. */
function cross(o: Vec2, a: Vec2, b: Vec2): number {
  return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
}

/** True when every point lies (almost) on one line. Tolerance is relative to the spread. */
export function areCollinear(points: Vec2[], eps = 1e-9): boolean {
  if (points.length < 3) return true;
  const p0 = points[0] as Vec2;
  let far: Vec2 | null = null;
  let farD = 0;
  for (const p of points) {
    const d = Math.hypot(p[0] - p0[0], p[1] - p0[1]);
    if (d > farD) {
      farD = d;
      far = p;
    }
  }
  if (!far || farD === 0) return true;
  for (const p of points) {
    if (Math.abs(cross(p0, far, p)) / farD > Math.max(eps, farD * 1e-6)) return false;
  }
  return true;
}

function solve3(m: number[][], r: number[]): [number, number, number] | null {
  // Cramer's rule on a 3×3 system.
  const det = (a: number[][]): number =>
    a[0]![0]! * (a[1]![1]! * a[2]![2]! - a[1]![2]! * a[2]![1]!) -
    a[0]![1]! * (a[1]![0]! * a[2]![2]! - a[1]![2]! * a[2]![0]!) +
    a[0]![2]! * (a[1]![0]! * a[2]![1]! - a[1]![1]! * a[2]![0]!);
  const d = det(m);
  if (Math.abs(d) < 1e-15) return null;
  const col = (i: number): number[][] =>
    m.map((row, k) => row.map((v, j) => (j === i ? r[k]! : v)));
  return [det(col(0)) / d, det(col(1)) / d, det(col(2)) / d];
}

/** Fits an affine transform by least squares. Returns null with < 3 or collinear points. */
export function fitAffine(points: { uv: Vec2; m: Vec2 }[]): AffineFit | null {
  if (points.length < 3 || areCollinear(points.map((p) => p.uv))) return null;
  let suu = 0,
    suv = 0,
    svv = 0,
    su = 0,
    sv = 0;
  let sxu = 0,
    sxv = 0,
    sx = 0,
    syu = 0,
    syv = 0,
    sy = 0;
  for (const {
    uv: [u, v],
    m: [x, y],
  } of points) {
    suu += u * u;
    suv += u * v;
    svv += v * v;
    su += u;
    sv += v;
    sxu += x * u;
    sxv += x * v;
    sx += x;
    syu += y * u;
    syv += y * v;
    sy += y;
  }
  const n = points.length;
  const normal = [
    [suu, suv, su],
    [suv, svv, sv],
    [su, sv, n],
  ];
  const px = solve3(normal, [sxu, sxv, sx]);
  const py = solve3(normal, [syu, syv, sy]);
  if (!px || !py) return null;
  const affine: Affine = [px[0], px[1], px[2], py[0], py[1], py[2]];
  let max = 0;
  let sq = 0;
  for (const p of points) {
    const q = applyAffine(affine, p.uv);
    const d = Math.hypot(q[0] - p.m[0], q[1] - p.m[1]);
    max = Math.max(max, d);
    sq += d * d;
  }
  return { affine, maxResidualM: max, rmsResidualM: Math.sqrt(sq / n) };
}

export function applyAffine(t: Affine, p: Vec2): Vec2 {
  return [t[0] * p[0] + t[1] * p[1] + t[2], t[3] * p[0] + t[4] * p[1] + t[5]];
}

/** Inverse of an affine transform, or null when it is singular. */
export function invertAffine(t: Affine): Affine | null {
  const [a, b, c, d, e, f] = t;
  const det = a * e - b * d;
  if (Math.abs(det) < 1e-15) return null;
  const ia = e / det;
  const ib = -b / det;
  const id = -d / det;
  const ie = a / det;
  return [ia, ib, -(ia * c + ib * f), id, ie, -(id * c + ie * f)];
}

export interface Calibration {
  /** IMAGE (u,v) → BUILDING metres. */
  toBuilding: Affine;
  /** BUILDING metres → IMAGE (u,v). */
  toImage: Affine;
  maxResidualM: number;
  rmsResidualM: number;
}

/** Calibrates a floor plan from ≥ 3 non-collinear points; null when it cannot. */
export function calibratePlan(points: { uv: Vec2; m: Vec2 }[]): Calibration | null {
  const fit = fitAffine(points);
  if (!fit) return null;
  const inverse = invertAffine(fit.affine);
  if (!inverse) return null;
  return {
    toBuilding: fit.affine,
    toImage: inverse,
    maxResidualM: fit.maxResidualM,
    rmsResidualM: fit.rmsResidualM,
  };
}
