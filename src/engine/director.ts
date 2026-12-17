// Camera director: what the camera shows and how it gets there (ARQUITECTURA §7.5–§7.6).
// Owns the camera, its target, the animator and the vertical floor transition; the renderer
// only wires it to the canvas, the input and the frame loop. No DOM here.
import { CameraAnimator, type AnimateOptions } from './camera/animator';
import { frameBounds, type Viewport } from './camera/ops';
import { copyCamera, createCamera, TILT_2D, TILT_ISO, ZOOM_MAX } from './camera/state';
import { FloorTransition, planLeg } from './choreo';
import type { FrameState } from './layers/frame';
import type { RouteLeg } from './layers/route-geometry';
import type { Scene } from './layers/scene';
import type { TiltMode } from './renderer-api';
import { ViewModel } from './view';

export interface DirectorHost {
  now(): number;
  reducedMotion(): boolean;
  /** The viewport has a real size (before that, moves are applied without animation). */
  sized(): boolean;
  invalidate(): void;
  /** The active floor or the default-view state may have changed. */
  viewChanged(force: boolean): void;
}

export class Director {
  readonly view: ViewModel;
  readonly cam = createCamera();
  readonly target = createCamera();
  readonly animator = new CameraAnimator();
  readonly trans = new FloorTransition();
  tiltPref: TiltMode = 'iso';

  constructor(
    private readonly scene: Scene,
    private readonly f: FrameState,
    private readonly vp: Viewport,
    private readonly host: DirectorHost,
  ) {
    this.view = new ViewModel(scene);
  }

  private tilt(): number {
    return this.tiltPref === '2d' ? TILT_2D : TILT_ISO;
  }

  /** Per frame, after the animator step: slide the reference plane, switch floors at mid. */
  stepTransition(): void {
    const { trans, view, animator } = this;
    if (!trans.active) return;
    const t = animator.progress;
    if (trans.shouldSwitch(t)) {
      view.setFloor(trans.toFloorId);
      view.update(this.vp);
      this.host.viewChanged(true);
    }
    view.zOverride = trans.zRef(t);
    if (!animator.active) {
      trans.end();
      view.zOverride = null;
      this.cam.floorSpread = this.target.floorSpread;
    }
  }

  flyTo(animate: boolean, opts: AnimateOptions = {}): void {
    if (!this.host.sized() || !animate) {
      copyCamera(this.target, this.cam);
      this.animator.cancel();
    } else {
      this.animator.animate(this.cam, this.target, this.host.now(), this.host.reducedMotion(), {
        viewportWidth: this.vp.width,
        ...opts,
      });
    }
    this.host.invalidate();
  }

  /** Drops the leg-specific state: transition, semi-active block, x-ray, hot connector/link. */
  clearLegState(): void {
    this.trans.end();
    this.view.zOverride = null;
    this.view.setSemi(null);
    this.f.xray = false;
    this.f.activeConnector = null;
    this.f.activeLink = -1;
  }

  showFloor(floorId: string | null, animate = true): void {
    this.clearLegState();
    this.view.setFloor(floorId);
    this.view.update(this.vp);
    copyCamera(this.view.defaultCam, this.target);
    this.target.tilt = this.tilt();
    this.flyTo(animate);
    this.host.viewChanged(true);
  }

  resetView(): void {
    this.tiltPref = this.view.mapping ? '2d' : 'iso';
    this.view.update(this.vp);
    copyCamera(this.view.defaultCam, this.target);
    this.flyTo(true);
  }

  setTiltMode(mode: TiltMode): void {
    if (this.view.mapping) return;
    this.tiltPref = mode;
    copyCamera(this.cam, this.target);
    this.target.tilt = this.tilt();
    this.flyTo(true);
  }

  setMappingMode(on: boolean): void {
    const { view, target } = this;
    this.clearLegState();
    view.mapping = on;
    this.tiltPref = on ? '2d' : 'iso';
    view.update(this.vp);
    copyCamera(this.cam, target);
    target.tilt = this.tilt();
    target.azimuth = on ? 0 : (view.building?.defaultAzimuth ?? 0);
    this.flyTo(true);
    this.host.viewChanged(true);
  }

  /** Leg → preset (§7.5): walk frames the leg; vertical pulses floorSpread; link frames both. */
  showLeg(leg: RouteLeg): void {
    const { view, target, f, trans } = this;
    const plan = planLeg(leg, this.scene);
    const prevBuilding = view.building;
    this.clearLegState();
    const changed = view.setFloor(plan.floorId);
    view.setSemi(plan.semiFloorId);
    view.update(this.vp);
    f.xray = plan.xray;
    f.activeConnector = plan.connectorId;
    f.activeLink = plan.link;
    copyCamera(this.cam, target);
    target.tilt = this.tilt();
    target.floorSpread = 1;
    if (!view.floor || view.mapping) target.azimuth = 0;
    else if (view.building !== prevBuilding) target.azimuth = view.building?.defaultAzimuth ?? 0;
    frameBounds(target, this.vp, plan.frame, 56, ZOOM_MAX - 2);
    const to = plan.switchToFloorId ? this.scene.floors.get(plan.switchToFloorId) : undefined;
    if (to && view.floor && to !== view.floor)
      trans.start(view.floor.elevation, to.elevation, to.id);
    this.flyTo(true, {
      spreadPeak: plan.spreadPeak,
      durationMs: plan.durationMs,
      vanWijk: plan.spreadPeak === 0,
    });
    // Not animated (no size yet, or reduced motion): finish the switch right away.
    if (trans.active && !this.animator.active) this.stepTransition();
    if (changed) this.host.viewChanged(true);
  }
}
