// Noise filter of the continuous mode (D-39): a reading is used only if it is recent, precise
// enough and physically reachable from the last accepted one at walking (or running) speed.
// Pure and DOM-free: positions are SITE metres, times come from the readings and the caller.
import type { Vec2 } from '../core/index';

export interface FilterRules {
  /** Older than this (vs. "now") = a cached fix taken elsewhere. */
  maxAgeMs: number;
  /** Less precise than this = not drawn and not used for geofences (indoors, urban canyon). */
  maxAccuracyM: number;
  /** Faster than this between two fixes, after subtracting both accuracies = a jump. */
  maxSpeedMps: number;
  /**
   * After this many jumps in a row the anchor itself was probably wrong: the next reading is
   * accepted as a new anchor (so one bad first fix cannot freeze the marker).
   */
  maxJumpStreak: number;
}

export const TRACK_FILTER: FilterRules = {
  maxAgeMs: 30_000,
  maxAccuracyM: 50,
  maxSpeedMps: 7,
  maxJumpStreak: 3,
};

export type RejectReason = 'stale' | 'imprecise' | 'jump';

export interface Fix {
  at: Vec2;
  accuracyM: number;
  timestamp: number;
}

export type FilterVerdict = { ok: true; reset: boolean } | { ok: false; reason: RejectReason };

export class ReadingFilter {
  private last: Fix | null = null;
  private streak = 0;

  constructor(private readonly rules: FilterRules = TRACK_FILTER) {}

  /** The last accepted fix (null before the first one or after `reset`). */
  get anchor(): Fix | null {
    return this.last;
  }

  reset(): void {
    this.last = null;
    this.streak = 0;
  }

  check(fix: Fix, nowMs: number): FilterVerdict {
    const r = this.rules;
    const prev = this.last;
    // Out of order (an older fix delivered late) counts as stale.
    if (nowMs - fix.timestamp > r.maxAgeMs || (prev && fix.timestamp < prev.timestamp))
      return { ok: false, reason: 'stale' };
    if (!(fix.accuracyM <= r.maxAccuracyM)) return { ok: false, reason: 'imprecise' };
    let reset = false;
    if (prev) {
      const dt = Math.max(0.001, (fix.timestamp - prev.timestamp) / 1000);
      const moved = Math.hypot(fix.at[0] - prev.at[0], fix.at[1] - prev.at[1]);
      const surplus = moved - fix.accuracyM - prev.accuracyM;
      if (surplus > r.maxSpeedMps * dt) {
        this.streak++;
        if (this.streak <= r.maxJumpStreak) return { ok: false, reason: 'jump' };
        reset = true;
      }
    }
    this.streak = 0;
    this.last = fix;
    return { ok: true, reset };
  }
}
