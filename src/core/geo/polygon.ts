// Polygon helpers in metric frames.
import type { Vec2 } from '../dataset/source-types';

function distToSegment(p: Vec2, a: Vec2, b: Vec2): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy;
  const t =
    len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

/** Ray-casting point in polygon. Points within `tolerance` metres of an edge count as inside. */
export function pointInPolygon(p: Vec2, poly: Vec2[], tolerance = 0.01): boolean {
  const n = poly.length;
  if (n < 3) return false;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    if (distToSegment(p, poly[j] as Vec2, poly[i] as Vec2) <= tolerance) return true;
  }
  let inside = false;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const [xi, yi] = poly[i] as Vec2;
    const [xj, yj] = poly[j] as Vec2;
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

/** Signed area (positive when counter-clockwise). */
export function polygonArea(poly: Vec2[]): number {
  let s = 0;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i] as Vec2;
    const [xj, yj] = poly[j] as Vec2;
    s += (xj + xi) * (yj - yi);
  }
  return -s / 2;
}
