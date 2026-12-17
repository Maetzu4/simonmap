// What the camera looks at: the active floor (or the outdoor overview), its default view for
// "Restablecer vista" (§7.6) and the camera limits used by the elastic bounds.
import { frameBounds, type Bounds, type Viewport } from './camera/ops';
import {
  createCamera,
  shortestDeltaDeg,
  TILT_2D,
  TILT_ISO,
  ZOOM_MAX,
  type CameraState,
} from './camera/state';
import type { CameraLimits } from './gestures/controller';
import type { Projection } from './camera/projection';
import { insidePolygon } from './layers/polygon';
import type { Scene, SceneArea, SceneBuilding, SceneFloor } from './layers/scene';

const DEFAULT_PADDING = 28;

export class ViewModel {
  floor: SceneFloor | null = null;
  building: SceneBuilding | null = null;
  readonly defaultCam = createCamera();
  readonly limits: CameraLimits = {
    bounds: { minX: 0, minY: 0, maxX: 0, maxY: 0 },
    zoomMin: 0,
    zoomMax: ZOOM_MAX,
  };

  /** Mapping mode (§12): the default view is top-down 2D with North up, rotation locked. */
  mapping = false;

  /** Link leg (§7.5): the other block's floor, drawn semi-active. */
  semiFloor: SceneFloor | null = null;
  semiBuilding: SceneBuilding | null = null;

  /** Reference plane while a vertical transition slides between floors (null = active floor). */
  zOverride: number | null = null;

  constructor(private readonly scene: Scene) {}

  get floorId(): string | null {
    return this.floor?.id ?? null;
  }

  /** Elevation of the plane the camera is centred on (active floor, or the ground). */
  get zRef(): number {
    return this.zOverride ?? this.floor?.elevation ?? 0;
  }

  /** Sets the semi-active floor of a link leg (ignored if it is in the active block). */
  setSemi(floorId: string | null): void {
    const fl = floorId ? (this.scene.floors.get(floorId) ?? null) : null;
    const ok = fl !== null && fl.buildingId !== this.floor?.buildingId;
    this.semiFloor = ok ? fl : null;
    this.semiBuilding = ok && fl ? (this.scene.buildingById.get(fl.buildingId) ?? null) : null;
  }

  setFloor(floorId: string | null): boolean {
    const next = floorId ? (this.scene.floors.get(floorId) ?? null) : null;
    if (next === this.floor) return false;
    this.floor = next;
    this.building = next ? (this.scene.buildingById.get(next.buildingId) ?? null) : null;
    return true;
  }

  /** Box the default view frames: the active block, or every site and street. */
  get focusBounds(): Bounds {
    return this.building?.bounds ?? this.scene.bounds;
  }

  /** Recomputes the default camera (azimuth, isometric tilt, framing) and the limits. */
  update(vp: Viewport): void {
    const d = this.defaultCam;
    d.azimuth = this.mapping ? 0 : (this.building?.defaultAzimuth ?? 0);
    d.tilt = this.mapping ? TILT_2D : TILT_ISO;
    d.floorSpread = 1;
    frameBounds(d, vp, this.focusBounds, DEFAULT_PADDING, ZOOM_MAX - 1.5);
    const b = this.focusBounds;
    const mx = Math.max(25, (b.maxX - b.minX) * 0.6);
    const my = Math.max(25, (b.maxY - b.minY) * 0.6);
    const box = this.building ? b : this.scene.bounds;
    const l = this.limits;
    l.bounds.minX = box.minX - mx;
    l.bounds.minY = box.minY - my;
    l.bounds.maxX = box.maxX + mx;
    l.bounds.maxY = box.maxY + my;
    l.zoomMin = d.zoom - 1.5;
    l.zoomMax = ZOOM_MAX;
    l.rotationLocked = this.mapping;
  }

  /** True when the camera is (close to) the default view: the reset button can hide. */
  isDefault(cam: CameraState, vp: Viewport): boolean {
    const d = this.defaultCam;
    const visibleW = vp.width / Math.pow(2, d.zoom);
    return (
      Math.abs(shortestDeltaDeg(cam.azimuth, d.azimuth)) < 3 &&
      Math.abs(cam.zoom - d.zoom) < 0.25 &&
      Math.abs(cam.tilt - d.tilt) < 1 &&
      Math.hypot(cam.cx - d.cx, cam.cy - d.cy) < visibleW * 0.12
    );
  }

  /** Area of the active floor under the screen point (topmost first), or null. */
  hitArea(proj: Projection, x: number, y: number): SceneArea | null {
    const fl = this.floor;
    if (!fl) return null;
    const w: [number, number] = [0, 0];
    proj.unproject(x, y, w, fl.elevation);
    for (let i = fl.areas.length - 1; i >= 0; i--) {
      const a = fl.areas[i];
      if (a && insidePolygon(a.pts, w[0], w[1])) return a;
    }
    return null;
  }
}
