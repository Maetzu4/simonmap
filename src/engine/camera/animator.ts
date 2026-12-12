// Automatic camera animation. Time is injected (the frame loop passes its timestamp), so the
// animator is deterministic and testable. Any touch cancels it at once (P4, REGLAS §5.7).
// With prefers-reduced-motion the camera jumps and the scene fades in for 150 ms (§7.5).
import { easeInOutCubic, interpolateCamera, lerp, lerpAngleDeg } from './interpolate';
import { copyCamera, createCamera, shortestDeltaDeg, type CameraState } from './state';
import { vanWijk, type VanWijkPath, type ViewSample } from './van-wijk';

export const REDUCED_MOTION_FADE_MS = 150;

export interface AnimateOptions {
  /** Fixed duration in ms; by default it depends on the distance travelled. */
  durationMs?: number;
  /** Use the van Wijk zoom-out/zoom-in path when the center moves far (default true). */
  vanWijk?: boolean;
  /** Viewport width in CSS px (needed to convert zoom ↔ visible width for van Wijk). */
  viewportWidth?: number;
  easing?: (t: number) => number;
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

  /** True while the camera is being moved automatically. */
  get active(): boolean {
    return this.running;
  }

  /** Starts an animation from `cam` to `target`; with `reduced`, jumps and fades instead. */
  animate(
    cam: CameraState,
    target: CameraState,
    now: number,
    reduced: boolean,
    opts: AnimateOptions = {},
  ): void {
    if (reduced) {
      copyCamera(target, cam);
      this.running = false;
      this.fadeStart = now;
      return;
    }
    copyCamera(cam, this.from);
    copyCamera(target, this.to);
    this.easing = opts.easing ?? easeInOutCubic;
    this.vw = Math.max(1, opts.viewportWidth ?? 360);
    this.start = now;
    this.path = null;
    const w0 = this.vw / Math.pow(2, cam.zoom);
    const w1 = this.vw / Math.pow(2, target.zoom);
    const far = Math.hypot(target.cx - cam.cx, target.cy - cam.cy) > 0.75 * Math.max(w0, w1);
    if (opts.vanWijk !== false && far) {
      this.path = vanWijk(cam.cx, cam.cy, w0, target.cx, target.cy, w1);
    }
    const turn = Math.abs(shortestDeltaDeg(cam.azimuth, target.azimuth));
    const auto = this.path
      ? 350 * this.path.length
      : 220 + 120 * Math.abs(target.zoom - cam.zoom) + 2 * turn;
    this.duration = opts.durationMs ?? Math.min(1400, Math.max(260, auto));
    this.running = true;
  }

  /** Advances to `now`, writing into `cam`. Returns true while something still moves. */
  step(now: number, cam: CameraState): boolean {
    if (!this.running) return this.fading(now);
    const raw = this.duration <= 0 ? 1 : (now - this.start) / this.duration;
    const t = raw >= 1 ? 1 : this.easing(raw < 0 ? 0 : raw);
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
    if (raw >= 1) {
      copyCamera(this.to, cam);
      this.running = false;
    }
    return true;
  }

  /** Stops immediately where the camera is (touch, wheel or key). */
  cancel(): void {
    this.running = false;
    this.path = null;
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
