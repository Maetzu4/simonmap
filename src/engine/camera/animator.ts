// Automatic camera animation. Time is injected (the frame loop passes its timestamp), so the
// animator is deterministic and testable. Any touch cancels it at once (P4, REGLAS §5.7).
// With prefers-reduced-motion the camera jumps and the scene fades in for 150 ms (§7.5).
import { easeInOutCubic, interpolateCamera, lerp, lerpAngleDeg } from './interpolate';
import { copyCamera, createCamera, shortestDeltaDeg, type CameraState } from './state';
import { vanWijk, type VanWijkPath, type ViewSample } from './van-wijk';

export const REDUCED_MOTION_FADE_MS = 150;
/**
 * Automatic duration per log2 level of zoom (direct path): slow enough that a leg change never
 * reads as a jump (F5: ≤ ~0.1 zoom levels per 16 ms frame with ease-in-out).
 */
export const ZOOM_MS_PER_LEVEL = 200;

export interface AnimateOptions {
  /** Fixed duration in ms; by default it depends on the distance travelled. */
  durationMs?: number;
  /**
   * Use the van Wijk zoom-out/zoom-in path when the center moves far (default true); 'force'
   * uses it whatever the distance (exit and enter legs, §7.5).
   */
  vanWijk?: boolean | 'force';
  /** Lower bound of the automatic duration (ms). */
  minDurationMs?: number;
  /** Viewport width in CSS px (needed to convert zoom ↔ visible width for van Wijk). */
  viewportWidth?: number;
  easing?: (t: number) => number;
  /**
   * Vertical transition (§7.5): floorSpread rises to this peak at mid-animation and comes back
   * (1.0 → 1.8 → 1.0), on top of the from → to blend.
   */
  spreadPeak?: number;
}

/** floorSpread at eased progress t of a pulse from `base` up to `peak` and back. */
export function spreadPulse(base: number, peak: number, t: number): number {
  return base + (peak - base) * Math.sin(Math.PI * (t < 0 ? 0 : t > 1 ? 1 : t));
}

export class CameraAnimator {
  private readonly from = createCamera();
  private readonly to = createCamera();
  private readonly view: ViewSample = { x: 0, y: 0, w: 1 };
  private path: VanWijkPath | null = null;
  private easing: (t: number) => number = easeInOutCubic;
  private vw = 1;
  private start = 0;
  private duration = 0;
  private fadeStart = -Infinity;
  private running = false;
  private peak = 0;
  private t = 1;
  private raw = 1;
  private cut = false;

  /** True while the camera is being moved automatically. */
  get active(): boolean {
    return this.running;
  }

  /** Eased progress of the current (or last) animation, in [0, 1]; 1 when idle or jumped. */
  get progress(): number {
    return this.t;
  }

  /** Linear (un-eased) time progress, in [0, 1]: for fades that must not follow the easing. */
  get timeProgress(): number {
    return this.raw;
  }

  /** The last animation was cut short by cancel() (a touch, P4) instead of finishing. */
  get interrupted(): boolean {
    return this.cut;
  }

  /** Starts an animation from `cam` to `target`; with `reduced`, jumps and fades instead. */
  animate(
    cam: CameraState,
    target: CameraState,
    now: number,
    reduced: boolean,
    opts: AnimateOptions = {},
  ): void {
    this.peak = opts.spreadPeak ?? 0;
    this.cut = false;
    if (reduced) {
      copyCamera(target, cam);
      this.running = false;
      this.t = 1;
      this.raw = 1;
      this.fadeStart = now;
      return;
    }
    this.t = 0;
    this.raw = 0;
    copyCamera(cam, this.from);
    copyCamera(target, this.to);
    this.easing = opts.easing ?? easeInOutCubic;
    this.vw = Math.max(1, opts.viewportWidth ?? 360);
    this.start = now;
    this.path = null;
    const w0 = this.vw / Math.pow(2, cam.zoom);
    const w1 = this.vw / Math.pow(2, target.zoom);
    const far = Math.hypot(target.cx - cam.cx, target.cy - cam.cy) > 0.75 * Math.max(w0, w1);
    if (opts.vanWijk === 'force' || (opts.vanWijk !== false && far)) {
      this.path = vanWijk(cam.cx, cam.cy, w0, target.cx, target.cy, w1);
    }
    const turn = Math.abs(shortestDeltaDeg(cam.azimuth, target.azimuth));
    const auto = this.path
      ? 350 * this.path.length
      : 240 + ZOOM_MS_PER_LEVEL * Math.abs(target.zoom - cam.zoom) + 2 * turn;
    const min = Math.max(260, opts.minDurationMs ?? 0);
    this.duration = opts.durationMs ?? Math.min(Math.max(1400, min), Math.max(min, auto));
    this.running = true;
  }

  /** Advances to `now`, writing into `cam`. Returns true while something still moves. */
  step(now: number, cam: CameraState): boolean {
    if (!this.running) return this.fading(now);
    const raw = this.duration <= 0 ? 1 : (now - this.start) / this.duration;
    const t = raw >= 1 ? 1 : this.easing(raw < 0 ? 0 : raw);
    this.t = t;
    this.raw = raw >= 1 ? 1 : raw < 0 ? 0 : raw;
    if (this.path) {
      this.path.sample(t, this.view);
      cam.cx = this.view.x;
      cam.cy = this.view.y;
      cam.zoom = Math.log2(this.vw / this.view.w);
      cam.azimuth = lerpAngleDeg(this.from.azimuth, this.to.azimuth, t);
      cam.tilt = lerp(this.from.tilt, this.to.tilt, t);
      cam.floorSpread = lerp(this.from.floorSpread, this.to.floorSpread, t);
    } else {
      interpolateCamera(this.from, this.to, t, cam);
    }
    if (this.peak > 0) {
      const base = lerp(this.from.floorSpread, this.to.floorSpread, t);
      cam.floorSpread = spreadPulse(base, Math.max(base, this.peak), t);
    }
    if (raw >= 1) {
      copyCamera(this.to, cam);
      this.running = false;
    }
    return true;
  }

  /** Stops immediately where the camera is (touch, wheel or key). */
  cancel(): void {
    if (this.running) this.cut = true;
    this.running = false;
    this.path = null;
    this.t = 1;
    this.raw = 1;
  }

  /** Opacity of the scene during the reduced-motion fade (1 when not fading). */
  fadeAlpha(now: number): number {
    const t = (now - this.fadeStart) / REDUCED_MOTION_FADE_MS;
    return t >= 1 ? 1 : t <= 0 ? 0 : t;
  }

  private fading(now: number): boolean {
    return now - this.fadeStart < REDUCED_MOTION_FADE_MS;
  }
}
