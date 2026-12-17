// Leg → camera preset (ARQUITECTURA §7.5) for the floor-stack phase. Pure: planLeg() decides
// floors, framing and the floorSpread pulse; FloorTransition keeps the camera plane continuous
// while the active floor changes halfway through a vertical leg.
import type { Bounds } from './camera/ops';
import { lerp } from './camera/interpolate';
import type { RouteLeg } from './layers/route-geometry';
import type { Scene } from './layers/scene';

/** floorSpread at the middle of a vertical transition (1.0 → 1.8 → 1.0). */
export const SPREAD_PEAK = 1.8;
/** Duration of a vertical transition, so the pulse can be followed. */
export const VERTICAL_MS = 1200;
/** Minimum box framed around a leg, and the tighter one around a connector. */
export const LEG_MIN_SIZE_M = 18;
export const CONNECTOR_MIN_SIZE_M = 12;
/** Floor switch point of a vertical transition, in eased progress. */
export const SWITCH_AT = 0.5;

export interface LegPlan {
  /** Floor shown when the animation starts. */
  floorId: string | null;
  /** Floor switched to at mid-animation (vertical legs), else null. */
  switchToFloorId: string | null;
  /** Other end of a link leg, drawn semi-active. */
  semiFloorId: string | null;
  frame: Bounds;
  spreadPeak: number;
  durationMs: number | undefined;
  /** The active block turns translucent (leg through the tunnel). */
  xray: boolean;
  connectorId: string | null;
  link: number;
}

export function planLeg(leg: RouteLeg, scene: Scene): LegPlan {
  const vertical = leg.kind === 'vertical' && leg.fromFloorId !== leg.toFloorId;
  const isLink = leg.kind === 'link';
  const min = vertical ? CONNECTOR_MIN_SIZE_M : LEG_MIN_SIZE_M;
  const b = leg.bbox;
  const cx = (b.minX + b.maxX) / 2;
  const cy = (b.minY + b.maxY) / 2;
  const hw = Math.max(min, b.maxX - b.minX) / 2;
  const hh = Math.max(min, b.maxY - b.minY) / 2;
  let semiFloorId: string | null = null;
  if (isLink) {
    const l = scene.links[leg.link];
    const from = leg.fromFloorId;
    semiFloorId = l ? (l.floorIdA === from ? l.floorIdB : l.floorIdA) : leg.toFloorId;
    if (semiFloorId === from) semiFloorId = null;
  }
  return {
    floorId: vertical || isLink ? leg.fromFloorId : leg.viewFloorId,
    switchToFloorId: vertical ? leg.toFloorId : null,
    semiFloorId,
    frame: { minX: cx - hw, minY: cy - hh, maxX: cx + hw, maxY: cy + hh },
    spreadPeak: vertical ? SPREAD_PEAK : 0,
    durationMs: vertical ? VERTICAL_MS : undefined,
    xray: leg.sunken,
    connectorId: leg.connectorId,
    link: leg.link,
  };
}

/**
 * Keeps the reference plane of the projection continuous during a vertical transition: zRef
 * slides from the start floor to the end floor with the camera, and the active floor switches
 * once at SWITCH_AT. Without it the picture would jump by (Δz · zk) pixels at the switch.
 */
export class FloorTransition {
  active = false;
  switched = false;
  toFloorId: string | null = null;
  private z0 = 0;
  private z1 = 0;

  start(z0: number, z1: number, toFloorId: string): void {
    this.active = true;
    this.switched = false;
    this.toFloorId = toFloorId;
    this.z0 = z0;
    this.z1 = z1;
  }

  /** zRef at eased progress t. */
  zRef(t: number): number {
    return lerp(this.z0, this.z1, t < 0 ? 0 : t > 1 ? 1 : t);
  }

  /** True once, the first time progress reaches the switch point. */
  shouldSwitch(t: number): boolean {
    if (!this.active || this.switched || t < SWITCH_AT) return false;
    this.switched = true;
    return true;
  }

  end(): void {
    this.active = false;
  }
}
