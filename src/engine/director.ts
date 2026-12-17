// Camera director: what the camera shows and how it gets there (ARQUITECTURA §7.5–§7.6).
// Owns the camera, its target, the animator and the stage transition (plane, floor switch and
// stack ↔ prism cross-fade); the renderer only wires it to the canvas, the input and the frame
// loop. No DOM here.
import { CameraAnimator, type AnimateOptions } from './camera/animator';
import { frameBounds, panBy, type Viewport } from './camera/ops';
import { copyCamera, createCamera, TILT_2D, TILT_ISO } from './camera/state';
import { planLeg, type LegPlan } from './choreography/presets';
import { FloorTransition, FADE_ANY, OUTDOORS } from './choreography/transition';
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
  /** Plan of the leg on screen (null outside a route). */
  plan: LegPlan | null = null;
  private pendingPulse = false;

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

  /** Indoor weight now: ramps during exit/enter transitions, else 1 with a floor, 0 without. */
  get indoor(): number {
    if (this.trans.active) return this.trans.indoor(this.animator.timeProgress);
    return this.view.floor ? 1 : 0;
  }

  /**
   * Per frame, after the animator step: slide the reference plane, switch floors at the switch
   * point, start the marker pulse when the camera arrives. If a touch cut the animation short,
   * the camera is shifted so the ground under the finger does not jump when the plane settles.
   */
  stepTransition(): void {
    const { trans, view, animator, f } = this;
    if (this.pendingPulse && !animator.active) {
      this.pendingPulse = false;
      f.pulseStart = this.host.now();
    }
    if (!trans.active) return;
    const before = view.zRef;
    const t = animator.progress;
    if (trans.shouldSwitch(t)) {
      view.setFloor(trans.toFloorId === OUTDOORS ? null : trans.toFloorId);
      view.update(this.vp);
      this.host.viewChanged(true);
    }
    view.zOverride = trans.zRef(t);
    if (!animator.active) {
      const end = trans.zEnd;
      trans.end();
      view.zOverride = null;
      if (animator.interrupted && end !== before) {
        // zk of the current camera; panBy moves the content by (dx, dy) pixels.
        const zk = -Math.pow(2, this.cam.zoom) * Math.cos((this.cam.tilt * Math.PI) / 180);
        panBy(this.cam, this.vp, 0, (end - before) * zk * this.cam.floorSpread);
      }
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

  /** Drops the leg-specific state: transition, semi-active block, x-ray, hot marks, pulse. */
  clearLegState(): void {
    this.trans.end();
    this.plan = null;
    this.pendingPulse = false;
    this.view.zOverride = null;
    this.view.setSemi(null);
    const f = this.f;
    f.xray = false;
    f.activeConnector = null;
    f.activeLink = -1;
    f.activeCrossing = -1;
    f.pulseStart = -Infinity;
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

  /**
   * Brings a ground point into the free part of the screen (the user's first fix, D-39): frames
   * a box of `radiusM` around it, never zooming in past the current zoom. Floor and tilt stay.
   */
  reveal(x: number, y: number, radiusM: number): void {
    const { target } = this;
    copyCamera(this.cam, target);
    const box = { minX: x - radiusM, minY: y - radiusM, maxX: x + radiusM, maxY: y + radiusM };
    frameBounds(target, this.vp, box, 24, this.cam.zoom);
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

  /** Leg → preset (§7.5), started from wherever the camera, the plane and the fade are now. */
  showLeg(leg: RouteLeg): void {
    const { view, target, f, trans, scene } = this;
    const plan = planLeg(leg, scene);
    const prevBuilding = view.building;
    const z0 = view.zRef;
    const indoor0 = this.indoor;
    this.clearLegState();
    this.plan = plan;
    const changed = view.setFloor(plan.floorId);
    view.setSemi(plan.semiFloorId);
    view.update(this.vp);
    f.xray = plan.xray;
    f.activeConnector = plan.connectorId;
    f.activeLink = plan.link;
    f.activeCrossing = plan.crossing;
    if (plan.pulse) {
      f.pulseX = plan.pulse.x;
      f.pulseY = plan.pulse.y;
      f.pulseZ = plan.pulse.z;
      f.pulseAssist = plan.pulse.assist;
      this.pendingPulse = true;
    }
    copyCamera(this.cam, target);
    target.tilt = this.tilt();
    target.floorSpread = 1;
    if (view.mapping) target.azimuth = 0;
    else if (plan.azimuth !== null) target.azimuth = plan.azimuth;
    else if (!view.floor) target.azimuth = 0;
    else if (view.building !== prevBuilding) target.azimuth = view.building?.defaultAzimuth ?? 0;
    frameBounds(target, this.vp, plan.frame, 56, plan.zoomMax);

    // Stage transition: where the plane, the floor and the fade must end up.
    const to = plan.switchToFloorId ? scene.floors.get(plan.switchToFloorId) : undefined;
    const switchTo = to && to !== view.floor ? to.id : plan.switchOutdoors ? OUTDOORS : null;
    const z1 = to ? to.elevation : plan.switchOutdoors ? 0 : (view.floor?.elevation ?? 0);
    const indoor1 = plan.indoorEnd;
    if (switchTo !== null || z1 !== z0 || indoor1 !== indoor0) {
      trans.begin({
        z0,
        z1,
        switchTo,
        switchAt: plan.switchAt,
        indoor0,
        indoor1,
        fade: indoor1 !== indoor0 ? plan.fade : FADE_ANY,
      });
      view.zOverride = z0;
    }
    this.flyTo(true, {
      spreadPeak: plan.spreadPeak,
      durationMs: plan.durationMs,
      minDurationMs: plan.minDurationMs,
      vanWijk: plan.path === 'force' ? 'force' : plan.path === 'auto',
    });
    // Not animated (no size yet, or reduced motion): finish the transition right away.
    if (!this.animator.active) this.stepTransition();
    if (changed) this.host.viewChanged(true);
  }
}
