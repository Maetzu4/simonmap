// Continuous route preview: plays the legs one after the other, each with its own preset, so
// leaving a block, crossing the street and entering the next one read as one movement (F5 exit
// criterion). Pure and clock-driven: the renderer ticks it every frame with the frame time and
// whether the camera still moves. Any touch, wheel or key stops it (P4, REGLAS §5.7).
import type { LegKind } from '../../core/index';

/** Pause after a leg before the next one starts, indoors and along the street. */
export const TOUR_DWELL_MS = 700;
export const TOUR_DWELL_OUTDOOR_MS = 250;

/** Legs that chain with the short pause (the "salir → cruzar → entrar" sequence). */
const OUTDOOR_FLOW: ReadonlySet<LegKind> = new Set(['exit', 'outdoor', 'cross']);

export class RouteTour {
  playing = false;
  index = 0;
  private kinds: readonly LegKind[] = [];
  private waitUntil = -1;
  private ended = false;

  start(from: number, kinds: readonly LegKind[]): void {
    this.kinds = kinds;
    this.index = Math.max(0, Math.min(from, kinds.length - 1));
    this.playing = kinds.length > 0;
    this.waitUntil = -1;
    this.ended = false;
  }

  /** True once after the tour finished by itself (not stopped). */
  consumeEnded(): boolean {
    const e = this.ended;
    this.ended = false;
    return e;
  }

  stop(): boolean {
    const was = this.playing;
    this.playing = false;
    this.waitUntil = -1;
    return was;
  }

  dwellAfter(i: number): number {
    const k = this.kinds[i];
    return k && OUTDOOR_FLOW.has(k) ? TOUR_DWELL_OUTDOOR_MS : TOUR_DWELL_MS;
  }

  /**
   * Per frame: returns the index of the leg to show now, or −1. When the camera has been still
   * for the dwell time after a leg, it advances; after the last leg the tour ends by itself.
   */
  tick(now: number, moving: boolean): number {
    if (!this.playing) return -1;
    if (moving) {
      this.waitUntil = -1;
      return -1;
    }
    if (this.waitUntil < 0) {
      this.waitUntil = now + this.dwellAfter(this.index);
      return -1;
    }
    if (now < this.waitUntil) return -1;
    this.waitUntil = -1;
    if (this.index + 1 >= this.kinds.length) {
      this.playing = false;
      this.ended = true;
      return -1;
    }
    this.index++;
    return this.index;
  }
}
