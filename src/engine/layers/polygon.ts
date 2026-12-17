// Polygon helpers on flat [x0, y0, x1, y1, …] arrays (no allocation in the hot paths).

/** Area-weighted centroid of a closed polygon (falls back to the vertex mean). */
export function centroid(pts: Float64Array): [number, number] {
  const n = pts.length / 2;
  let a = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = pts[2 * i] ?? 0;
    const yi = pts[2 * i + 1] ?? 0;
    const xj = pts[2 * j] ?? 0;
    const yj = pts[2 * j + 1] ?? 0;
    const f = xj * yi - xi * yj;
    a += f;
    cx += (xj + xi) * f;
    cy += (yj + yi) * f;
  }
  if (Math.abs(a) < 1e-9) {
    let sx = 0;
    let sy = 0;
    for (let i = 0; i < n; i++) {
      sx += pts[2 * i] ?? 0;
      sy += pts[2 * i + 1] ?? 0;
    }
    return [sx / n, sy / n];
  }
  return [cx / (3 * a), cy / (3 * a)];
}

/** Even-odd point-in-polygon on a flat array (no allocation). */
export function insidePolygon(pts: Float64Array, x: number, y: number): boolean {
  const n = pts.length / 2;
  let inside = false;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = pts[2 * i] ?? 0;
    const yi = pts[2 * i + 1] ?? 0;
    const xj = pts[2 * j] ?? 0;
    const yj = pts[2 * j + 1] ?? 0;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Signed area (shoelace): positive when the ring winds counter-clockwise (x East, y North). */
export function signedArea(pts: Float64Array): number {
  const n = pts.length / 2;
  let a = 0;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    a += (pts[2 * j] ?? 0) * (pts[2 * i + 1] ?? 0) - (pts[2 * i] ?? 0) * (pts[2 * j + 1] ?? 0);
  }
  return a / 2;
}
