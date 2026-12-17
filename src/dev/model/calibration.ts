// Plan calibration for the mapping tool (ARQUITECTURA §12 · 2): image (u, v) ↔ BUILDING
// metres, reusing the least-squares affine of core/geo, with the residual error per point.
import { applyAffine, areCollinear, calibratePlan, invertAffine } from '../../core/index';
import type { Affine, CalibrationPoint, Calibration, Vec2 } from '../../core/index';
import { round2 } from './draft';

/** Above this the validator raises W004 (ESQUEMA §9). */
export const MAX_RESIDUAL_M = 0.5;

export interface Box {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export function boxOf(points: Vec2[]): Box {
  const b = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  for (const [x, y] of points) {
    b.minX = Math.min(b.minX, x);
    b.minY = Math.min(b.minY, y);
    b.maxX = Math.max(b.maxX, x);
    b.maxY = Math.max(b.maxY, y);
  }
  return b;
}

/**
 * First guess before any calibration: the image (w × h px) fitted inside the box with its
 * aspect ratio, centred, North up (v grows downwards, BUILDING y grows upwards).
 */
export function fitImageToBox(w: number, h: number, box: Box): Affine {
  const bw = box.maxX - box.minX || 1;
  const bh = box.maxY - box.minY || 1;
  const k = Math.min(bw / w, bh / h);
  const iw = w * k;
  const ih = h * k;
  const x0 = box.minX + (bw - iw) / 2;
  const y1 = box.maxY - (bh - ih) / 2;
  return [iw, 0, x0, 0, -ih, y1];
}

/** Image (u, v) of a BUILDING point under the displayed transform; null when off the image. */
export function uvOf(display: Affine, p: Vec2, tolerance = 0.002): Vec2 | null {
  const inv = invertAffine(display);
  if (!inv) return null;
  const [u, v] = applyAffine(inv, p);
  if (u < -tolerance || v < -tolerance || u > 1 + tolerance || v > 1 + tolerance) return null;
  const r4 = (x: number): number => Math.round(Math.min(1, Math.max(0, x)) * 10000) / 10000;
  return [r4(u), r4(v)];
}

export interface CalibrationStatus {
  calibration: Calibration | null;
  /** Distance (m) between each point's metres and its fitted position (same order). */
  residuals: number[];
  maxResidualM: number;
  rmsResidualM: number;
  /** Max residual above 0.5 m (W004). */
  warn: boolean;
  /** Why there is no calibration yet. */
  reason: 'few' | 'collinear' | null;
}

export function calibrationStatus(points: CalibrationPoint[]): CalibrationStatus {
  const none = (reason: 'few' | 'collinear'): CalibrationStatus => ({
    calibration: null,
    residuals: points.map(() => 0),
    maxResidualM: 0,
    rmsResidualM: 0,
    warn: false,
    reason,
  });
  if (points.length < 3) return none('few');
  if (areCollinear(points.map((p) => p.uv))) return none('collinear');
  const cal = calibratePlan(points);
  if (!cal) return none('collinear');
  const residuals = points.map((p) => {
    const q = applyAffine(cal.toBuilding, p.uv);
    return Math.hypot(q[0] - p.m[0], q[1] - p.m[1]);
  });
  return {
    calibration: cal,
    residuals,
    maxResidualM: cal.maxResidualM,
    rmsResidualM: cal.rmsResidualM,
    warn: cal.maxResidualM > MAX_RESIDUAL_M,
    reason: null,
  };
}

/** Where the original plan lives in the repository: assets/plans/{site}/{building}/{floor}.ext */
export function planSrc(floorId: string, fileName: string): string {
  const [site, building, floor] = floorId.split('.');
  const m = /\.([a-z0-9]+)$/i.exec(fileName);
  const raw = (m?.[1] ?? 'png').toLowerCase();
  const ext = raw === 'jpeg' ? 'jpg' : raw;
  return `assets/plans/${site ?? ''}/${building ?? ''}/${floor ?? ''}.${ext}`;
}

/** A calibration point with the data conventions applied (uv in 0..1, metres to 2 decimals). */
export function calibrationPoint(uv: Vec2, m: Vec2): CalibrationPoint {
  return { uv: [uv[0], uv[1]], m: [round2(m[0]), round2(m[1])] };
}
