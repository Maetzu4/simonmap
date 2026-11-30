// Derived rules (ESQUEMA_DATOS.md §6): accessibility and lengths are computed, never stored.
import type { ExteriorEdge, FloorEdge, LinkSource } from './source-types';

export interface AccessibilityInput {
  steps?: number | undefined;
  slopePct?: number | undefined;
  accessible?: boolean | undefined;
  kind?: string | undefined;
  curbRamps?: boolean | null | undefined;
}

/**
 * Edge accessible ⇔ steps == 0 and slope ≤ max and (crossing ⇒ curbRamps != false),
 * unless an explicit override is present (D-07).
 */
export function deriveEdgeAccessible(e: AccessibilityInput, maxSlopePct: number): boolean {
  if (typeof e.accessible === 'boolean') return e.accessible;
  if ((e.steps ?? 0) > 0) return false;
  if ((e.slopePct ?? 0) > maxSlopePct) return false;
  if (e.kind === 'crossing' && e.curbRamps === false) return false;
  return true;
}

export function floorEdgeAccessible(e: FloorEdge, maxSlopePct: number): boolean {
  return deriveEdgeAccessible(e, maxSlopePct);
}

export function exteriorEdgeAccessible(e: ExteriorEdge, maxSlopePct: number): boolean {
  return deriveEdgeAccessible({ ...e, kind: e.kind ?? 'sidewalk' }, maxSlopePct);
}

export function linkAccessible(l: LinkSource, maxSlopePct: number): boolean {
  return deriveEdgeAccessible(l, maxSlopePct);
}

/** Connector accessibility: elevator/ramp = true, stairs = false, unless overridden. */
export function connectorAccessible(c: {
  kind: 'elevator' | 'stairs' | 'ramp';
  accessible?: boolean | undefined;
  outOfService?: boolean | undefined;
}): boolean {
  if (c.outOfService) return false;
  if (typeof c.accessible === 'boolean') return c.accessible;
  return c.kind !== 'stairs';
}
