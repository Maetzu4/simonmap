// Screen-space label of the scene (ARQUITECTURA §7.3, layer 7): text, anchor and priority.

export interface SceneLabel {
  /** Short text at low zoom (room code) and full text at high zoom. */
  short: string;
  full: string;
  x: number;
  y: number;
  z: number;
  /** Lower draws first and wins collisions. */
  priority: number;
  poiId: string | null;
  /** Text widths in CSS px, measured once by the renderer (−1 until measured). */
  shortW: number;
  fullW: number;
}

export function makeLabel(
  short: string,
  full: string,
  x: number,
  y: number,
  z: number,
  priority: number,
  poiId: string | null,
): SceneLabel {
  return { short, full, x, y, z, priority, poiId, shortW: -1, fullW: -1 };
}
