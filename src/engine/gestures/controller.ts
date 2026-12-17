// Input controller: turns recognized gestures, wheel and keys into camera changes, with
// elastic limits, inertia and the "any touch cancels automatic motion" rule (P4).
// DOM-free: bind-dom.ts feeds it real events; tests feed it synthetic ones.
import type { CameraAnimator } from '../camera/animator';
import { easeOutCubic } from '../camera/interpolate';
import {
  clampCamera,
  isOutOfBounds,
  overshoot,
  panBy,
  rotateAbout,
  zoomAbout,
  type Bounds,
  type Viewport,
} from '../camera/ops';
import { copyCamera, createCamera, type CameraState } from '../camera/state';
import { keyAction } from './desktop';
import { Inertia, resistance } from './physics';
import { GestureRecognizer, type GestureSink } from './recognizer';

/** Elastic ranges: pan resistance per 120 px beyond the limit, zoom per 0.5 log2 units. */
const PAN_RANGE_PX = 120;
const ZOOM_RANGE = 0.5;
const SETTLE_MS = 300;

export interface CameraLimits {
  bounds: Bounds;
  zoomMin: number;
  zoomMax: number;
  /** Mapping mode (§12): top-down view with North up, rotation disabled. */
  rotationLocked?: boolean;
}

export interface InputHost {
  readonly camera: CameraState;
  readonly viewport: Viewport;
  readonly animator: CameraAnimator;
  limits(): CameraLimits;
  now(): number;
  reducedMotion(): boolean;
  /** Something changed: a frame is needed. */
  invalidate(): void;
  /** Short still press at screen (x, y). */
  onTap(x: number, y: number): void;
  /** The R key. */
  onReset(): void;
  /** The user took over (touch, wheel or key): automatic motion such as a preview stops. */
  onInterrupt?(): void;
}

export class InputController implements GestureSink {
  readonly recognizer = new GestureRecognizer(this);
  readonly inertia = new Inertia();
  private readonly target = createCamera();
  private readonly probe = createCamera();

  constructor(private readonly host: InputHost) {}

  /** True while inertia or the spring-back still moves the camera. */
  get moving(): boolean {
    return this.inertia.active;
  }

  // ── GestureSink ────────────────────────────────────────────────────────────
  begin(): void {
    this.host.onInterrupt?.();
    this.host.animator.cancel();
    this.inertia.stop();
    this.host.invalidate();
  }

  pan(dx: number, dy: number): void {
    this.elasticPan(dx, dy);
    this.host.invalidate();
  }

  zoom(dz: number, fx: number, fy: number): void {
    const { zoomMin, zoomMax } = this.host.limits();
    const cam = this.host.camera;
    const over = overshoot(cam.zoom, zoomMin, zoomMax);
    const outward = (over > 0 && dz > 0) || (over < 0 && dz < 0);
    zoomAbout(
      cam,
      this.host.viewport,
      outward ? dz * resistance(Math.abs(over), ZOOM_RANGE) : dz,
      fx,
      fy,
    );
    this.host.invalidate();
  }

  rotate(deg: number, fx: number, fy: number): void {
    if (this.host.limits().rotationLocked) return;
    rotateAbout(this.host.camera, this.host.viewport, deg, fx, fy);
    this.host.invalidate();
  }

  end(vx: number, vy: number): void {
    this.inertia.start(vx, vy);
    if (!this.inertia.active) this.settle();
    this.host.invalidate();
  }

  tap(x: number, y: number): void {
    this.host.onTap(x, y);
  }

  // ── Frame step ─────────────────────────────────────────────────────────────
  /** Advances the inertia by `dt` ms. Returns true while it still moves. */
  tick(dt: number): boolean {
    if (!this.inertia.active) return false;
    this.inertia.step(dt);
    this.elasticPan(this.inertia.dx, this.inertia.dy);
    const lim = this.host.limits();
    if (isOutOfBounds(this.host.camera, lim.bounds, lim.zoomMin, lim.zoomMax)) {
      // Hitting the wall: brake hard, then spring back.
      this.inertia.vx *= 0.5;
      this.inertia.vy *= 0.5;
      if (Math.hypot(this.inertia.vx, this.inertia.vy) < 0.05) this.inertia.stop();
    }
    if (!this.inertia.active) this.settle();
    return true;
  }

  // ── Desktop ────────────────────────────────────────────────────────────────
  wheel(dz: number, x: number, y: number): void {
    this.begin();
    const { zoomMin, zoomMax } = this.host.limits();
    const cam = this.host.camera;
    const z = Math.min(zoomMax, Math.max(zoomMin, cam.zoom + dz));
    if (z !== cam.zoom) zoomAbout(cam, this.host.viewport, z - cam.zoom, x, y);
    this.host.invalidate();
  }

  /** Handles a KeyboardEvent.key; returns true if it was a map shortcut. */
  key(key: string): boolean {
    const action = keyAction(key);
    if (!action) return false;
    this.host.onInterrupt?.();
    if (action.kind === 'rotate' && this.host.limits().rotationLocked) return true;
    if (action.kind === 'reset') {
      this.begin();
      this.host.onReset();
      return true;
    }
    const { width, height } = this.host.viewport;
    // Keys chain: start from the pending target if an animation is running.
    const from = this.host.animator.active ? this.target : this.host.camera;
    copyCamera(from, this.probe);
    if (action.kind === 'pan') panBy(this.probe, this.host.viewport, action.dx, action.dy);
    if (action.kind === 'zoom')
      zoomAbout(this.probe, this.host.viewport, action.dz, width / 2, height / 2);
    if (action.kind === 'rotate')
      rotateAbout(this.probe, this.host.viewport, action.deg, width / 2, height / 2);
    const lim = this.host.limits();
    clampCamera(this.probe, lim.bounds, lim.zoomMin, lim.zoomMax, this.target);
    this.inertia.stop();
    this.host.animator.animate(
      this.host.camera,
      this.target,
      this.host.now(),
      this.host.reducedMotion(),
      {
        durationMs: 180,
        vanWijk: false,
        easing: easeOutCubic,
      },
    );
    this.host.invalidate();
    return true;
  }

  // ── Internals ──────────────────────────────────────────────────────────────
  private elasticPan(dx: number, dy: number): void {
    const cam = this.host.camera;
    const { bounds } = this.host.limits();
    const before = outside(cam, bounds);
    copyCamera(cam, this.probe);
    panBy(cam, this.host.viewport, dx, dy);
    const after = outside(cam, bounds);
    if (after > before && after > 0) {
      // Pushing further out: redo the move with resistance proportional to the overshoot.
      copyCamera(this.probe, cam);
      const k = resistance(after * Math.pow(2, cam.zoom), PAN_RANGE_PX);
      panBy(cam, this.host.viewport, dx * k, dy * k);
    }
  }

  /** Springs back inside the limits, if needed. */
  private settle(): void {
    const cam = this.host.camera;
    const lim = this.host.limits();
    if (!isOutOfBounds(cam, lim.bounds, lim.zoomMin, lim.zoomMax)) return;
    clampCamera(cam, lim.bounds, lim.zoomMin, lim.zoomMax, this.target);
    this.host.animator.animate(cam, this.target, this.host.now(), this.host.reducedMotion(), {
      durationMs: SETTLE_MS,
      vanWijk: false,
      easing: easeOutCubic,
    });
  }
}

/** Distance (metres) from the camera center to the bounds box. */
function outside(cam: CameraState, b: Bounds): number {
  return Math.hypot(overshoot(cam.cx, b.minX, b.maxX), overshoot(cam.cy, b.minY, b.maxY));
}
