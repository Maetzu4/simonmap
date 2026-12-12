// Release velocity from the last ~100 ms of movement (ARQUITECTURA §7.6). Fixed ring buffer:
// no allocation per pointer move.

const SLOTS = 12;

export class VelocityTracker {
  private readonly buf = new Float64Array(SLOTS * 3);
  private head = 0;
  private count = 0;

  /** Window used to estimate the velocity, in ms. */
  constructor(private readonly windowMs = 100) {}

  reset(): void {
    this.count = 0;
    this.head = 0;
  }

  push(t: number, x: number, y: number): void {
    const i = this.head * 3;
    this.buf[i] = t;
    this.buf[i + 1] = x;
    this.buf[i + 2] = y;
    this.head = (this.head + 1) % SLOTS;
    if (this.count < SLOTS) this.count++;
  }

  /**
   * Velocity in px/ms at time `now`, written into `out` ([vx, vy]). Zero if the finger rested
   * for longer than half the window before lifting.
   */
  velocity(now: number, out: { 0: number; 1: number }): { 0: number; 1: number } {
    out[0] = 0;
    out[1] = 0;
    if (this.count < 2) return out;
    const last = (this.head - 1 + SLOTS) % SLOTS;
    const tl = this.buf[last * 3] ?? 0;
    if (now - tl > this.windowMs / 2) return out;
    let oldest = last;
    for (let k = 1; k < this.count; k++) {
      const j = (last - k + SLOTS) % SLOTS;
      if (tl - (this.buf[j * 3] ?? 0) > this.windowMs) break;
      oldest = j;
    }
    const dt = tl - (this.buf[oldest * 3] ?? 0);
    if (dt <= 0) return out;
    out[0] = ((this.buf[last * 3 + 1] ?? 0) - (this.buf[oldest * 3 + 1] ?? 0)) / dt;
    out[1] = ((this.buf[last * 3 + 2] ?? 0) - (this.buf[oldest * 3 + 2] ?? 0)) / dt;
    return out;
  }
}
