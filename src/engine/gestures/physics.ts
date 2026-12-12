// Inertia with exponential decay and elastic resistance at the limits (ARQUITECTURA §7.6).

/** Decay time constant of the inertia (ms): v(t) = v0 · e^(−t/τ). */
export const INERTIA_TAU_MS = 325;
/** Below this speed (px/ms) the inertia stops. */
export const INERTIA_MIN_SPEED = 0.02;
/** Release speeds are capped (px/ms) so a flick never throws the map away. */
export const INERTIA_MAX_SPEED = 4;

export class Inertia {
  vx = 0;
  vy = 0;
  /** Displacement of the last step, in px. */
  dx = 0;
  dy = 0;

  get active(): boolean {
    return this.vx !== 0 || this.vy !== 0;
  }

  start(vx: number, vy: number): void {
    const sp = Math.hypot(vx, vy);
    const k = sp > INERTIA_MAX_SPEED ? INERTIA_MAX_SPEED / sp : 1;
    this.vx = vx * k;
    this.vy = vy * k;
    if (sp * k < INERTIA_MIN_SPEED) this.stop();
  }

  stop(): void {
    this.vx = 0;
    this.vy = 0;
    this.dx = 0;
    this.dy = 0;
  }

  /**
   * Advances `dt` ms. The displacement is the exact integral of the decaying velocity, so the
   * total travel does not depend on the frame rate: Σ = v0·τ.
   */
  step(dt: number): boolean {
    if (!this.active) return false;
    const decay = Math.exp(-dt / INERTIA_TAU_MS);
    const k = INERTIA_TAU_MS * (1 - decay);
    this.dx = this.vx * k;
    this.dy = this.vy * k;
    this.vx *= decay;
    this.vy *= decay;
    if (Math.hypot(this.vx, this.vy) < INERTIA_MIN_SPEED) {
      this.vx = 0;
      this.vy = 0;
    }
    return true;
  }
}

/**
 * Elastic resistance: the factor applied to a delta that pushes further beyond a limit.
 * 1 inside the limits, falling quadratically with the overshoot (≈ 0,25 at one `range`).
 */
export function resistance(overshootAbs: number, range: number): number {
  if (overshootAbs <= 0) return 1;
  const r = 1 + overshootAbs / range;
  return 1 / (r * r);
}
