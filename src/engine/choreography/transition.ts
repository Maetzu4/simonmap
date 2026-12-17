// Stage transition of a leg (ARQUITECTURA §7.5, D-32, D-33): everything that changes *with* the
// camera animation instead of at its start, so consecutive legs never jump:
//  - the reference plane zRef slides from where the previous leg left it to the new plane;
//  - the active floor switches once, at `switchAt` (mid-way for vertical legs, at the very end
//    when leaving a block: the stack must stay visible while it fades);
//  - the "indoor" weight (floor stack ↔ prism cross-fade) ramps inside a window of progress.
// Pure: progress in, numbers out. The Director applies them every frame.
import { lerp } from '../camera/interpolate';

/** Floor switch point of a vertical transition, in eased progress. */
export const SWITCH_AT = 0.5;
/**
 * Windows of the stack ↔ prism cross-fade when leaving and entering a block, in linear time
 * progress (the camera's easing would make the middle of the fade too abrupt).
 */
export const FADE_OUT: readonly [number, number] = [0.1, 0.7];
export const FADE_IN: readonly [number, number] = [0.35, 0.9];
/** Any other change of the indoor weight (e.g. jumping to a step inside a block). */
export const FADE_ANY: readonly [number, number] = [0.15, 0.75];

/** Sentinel for "switch to the outdoor view" (no active floor). */
export const OUTDOORS = '';

export interface TransitionSpec {
  /** zRef at the start (the plane the previous leg left) and at the end. */
  z0: number;
  z1: number;
  /** Floor to switch to (OUTDOORS = none), or null when the floor does not change. */
  switchTo: string | null;
  switchAt: number;
  /** Indoor weight at the start and at the end, and the progress window of the ramp. */
  indoor0: number;
  indoor1: number;
  fade: readonly [number, number];
}

export function smoothstep(a: number, b: number, t: number): number {
  if (b <= a) return t >= b ? 1 : 0;
  const x = t <= a ? 0 : t >= b ? 1 : (t - a) / (b - a);
  return x * x * (3 - 2 * x);
}

export class FloorTransition {
  active = false;
  switched = false;
  /** Floor to switch to; OUTDOORS for the outdoor view; null = no switch. */
  toFloorId: string | null = null;
  switchAt = SWITCH_AT;
  private z0 = 0;
  private z1 = 0;
  private i0 = 1;
  private i1 = 1;
  private fade: readonly [number, number] = FADE_ANY;

  /** Vertical-leg form kept from F4: slide z0 → z1 and switch to `toFloorId` at mid-way. */
  start(z0: number, z1: number, toFloorId: string): void {
    this.begin({
      z0,
      z1,
      switchTo: toFloorId,
      switchAt: SWITCH_AT,
      indoor0: 1,
      indoor1: 1,
      fade: FADE_ANY,
    });
  }

  begin(s: TransitionSpec): void {
    this.active = true;
    this.switched = false;
    this.toFloorId = s.switchTo;
    this.switchAt = s.switchAt;
    this.z0 = s.z0;
    this.z1 = s.z1;
    this.i0 = s.indoor0;
    this.i1 = s.indoor1;
    this.fade = s.fade;
  }

  /** zRef at eased progress t. */
  zRef(t: number): number {
    return lerp(this.z0, this.z1, t < 0 ? 0 : t > 1 ? 1 : t);
  }

  /** Final plane of the transition. */
  get zEnd(): number {
    return this.z1;
  }

  /** Indoor weight (1 = floor stack, 0 = prism) at linear time progress t. */
  indoor(t: number): number {
    return lerp(this.i0, this.i1, smoothstep(this.fade[0], this.fade[1], t));
  }

  /** True once, the first time progress reaches the switch point. */
  shouldSwitch(t: number): boolean {
    if (!this.active || this.switched || this.toFloorId === null || t < this.switchAt) return false;
    this.switched = true;
    return true;
  }

  end(): void {
    this.active = false;
  }
}
