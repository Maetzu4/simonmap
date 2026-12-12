// Turn detection relative to the previous heading (ARQUITECTURA.md §8.4). SITE frame:
// x = East, y = North, so a positive cross product is a left (counter-clockwise) turn.
import type { GraphNode } from '../dataset/compiled-types';
import type { Turn } from './types';

export type Heading = [number, number];

export const STRAIGHT_DEG = 30;
export const BREAK_TURN_DEG = 45;
export const BACK_DEG = 150;

export function headingOf(a: GraphNode, b: GraphNode): Heading | null {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  return len < 0.01 ? null : [dx / len, dy / len];
}

/** Signed angle in degrees from `prev` to `next` (positive = left). */
export function turnAngle(prev: Heading, next: Heading): number {
  const cross = prev[0] * next[1] - prev[1] * next[0];
  const dot = prev[0] * next[0] + prev[1] * next[1];
  return (Math.atan2(cross, dot) * 180) / Math.PI;
}

export function classifyTurn(angleDeg: number): Turn {
  const a = Math.abs(angleDeg);
  if (a <= STRAIGHT_DEG) return 'straight';
  if (a >= BACK_DEG) return 'back';
  return angleDeg > 0 ? 'left' : 'right';
}

export function bboxOf(nodes: GraphNode[]): [number, number, number, number] {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const n of nodes) {
    minX = Math.min(minX, n.x);
    minY = Math.min(minY, n.y);
    maxX = Math.max(maxX, n.x);
    maxY = Math.max(maxY, n.y);
  }
  return [minX, minY, maxX, maxY];
}
