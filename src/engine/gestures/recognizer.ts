// Pointer gesture recognizer (ARQUITECTURA.md §7.6). Pure: it receives pointer positions in
// CSS px and emits screen-space operations to a sink. No DOM, so it is unit-tested in Node.
//
// - One pointer: pan once it moves more than the touch slop; a short still press is a tap.
// - Two pointers: pan with the centroid; pinch after > 4 % accumulated scale; rotation after
//   > 12° accumulated turn; both pivot on the centroid (focal point stays fixed).
// - Whenever the number of pointers changes, a new gesture base is taken: nothing jumps.
// - Mouse with the right button or Shift: horizontal drag rotates around the viewport center.
import { shortestDeltaDeg } from '../camera/state';
import { VelocityTracker } from './velocity';

export const TOUCH_SLOP_PX = 6;
export const PINCH_THRESHOLD = 0.04;
export const ROTATE_THRESHOLD_DEG = 12;
/** Mouse rotate-drag: degrees per horizontal pixel. */
export const DRAG_ROTATE_DEG_PER_PX = 0.4;
const TAP_MAX_MS = 500;

export interface GestureSink {
  /** First pointer down: automatic camera motion must stop right now (P4). */
  begin(): void;
  pan(dx: number, dy: number): void;
  /** Zoom delta in log2 units around the screen point (fx, fy). */
  zoom(dz: number, fx: number, fy: number): void;
  /** Azimuth delta (degrees, positive = map turns counter-clockwise) around (fx, fy). */
  rotate(deg: number, fx: number, fy: number): void;
  /** Last pointer up; release velocity in px/ms (0 if the finger rested). */
  end(vx: number, vy: number): void;
  tap(x: number, y: number): void;
}

type Mode = 'idle' | 'pending' | 'pan' | 'rotate-drag' | 'multi';

export class GestureRecognizer {
  private mode: Mode = 'idle';
  private readonly ids = [-1, -1];
  private readonly px = [0, 0];
  private readonly py = [0, 0];
  private count = 0;
  private startX = 0;
  private startY = 0;
  private startT = 0;
  private lastX = 0;
  private lastY = 0;
  // Two-pointer base, refreshed on every move (increments) and on every pointer change.
  private prevCx = 0;
  private prevCy = 0;
  private prevDist = 1;
  private prevAngle = 0;
  private baseDist = 1;
  private accRot = 0;
  private pinching = false;
  private rotating = false;
  private readonly vel = new VelocityTracker();
  private readonly v: [number, number] = [0, 0];
  private width = 1;
  private height = 1;

  constructor(private readonly sink: GestureSink) {}

  setViewport(width: number, height: number): void {
    this.width = width;
    this.height = height;
  }

  get pointerCount(): number {
    return this.count;
  }

  get state(): Mode {
    return this.mode;
  }

  /** Whether the two-finger pinch / rotation has passed its threshold. */
  get pinchActive(): boolean {
    return this.pinching;
  }

  get rotateActive(): boolean {
    return this.rotating;
  }

  down(id: number, x: number, y: number, t: number, rotateDrag = false): void {
    if (this.count >= 2 || this.slotOf(id) >= 0) return; // a third finger is ignored
    const slot = this.ids[0] === -1 ? 0 : 1;
    this.ids[slot] = id;
    this.px[slot] = x;
    this.py[slot] = y;
    this.count++;
    if (this.count === 1) {
      this.sink.begin();
      this.startX = this.lastX = x;
      this.startY = this.lastY = y;
      this.startT = t;
      this.vel.reset();
      this.vel.push(t, x, y);
      this.mode = rotateDrag ? 'rotate-drag' : 'pending';
    } else {
      this.mode = 'multi';
      this.rebaseMulti();
    }
  }

  move(id: number, x: number, y: number, t: number): void {
    const slot = this.slotOf(id);
    if (slot < 0) return;
    this.px[slot] = x;
    this.py[slot] = y;
    switch (this.mode) {
      case 'pending':
        if (Math.hypot(x - this.startX, y - this.startY) <= TOUCH_SLOP_PX) return;
        this.mode = 'pan';
        // Start from the slop boundary position: the first pan step is the real movement.
        this.lastX = this.startX;
        this.lastY = this.startY;
        this.panTo(x, y, t);
        return;
      case 'pan':
        this.panTo(x, y, t);
        return;
      case 'rotate-drag':
        this.sink.rotate(
          -(x - this.lastX) * DRAG_ROTATE_DEG_PER_PX,
          this.width / 2,
          this.height / 2,
        );
        this.lastX = x;
        this.lastY = y;
        return;
      case 'multi':
        this.moveMulti(t);
        return;
      default:
        return;
    }
  }

  up(id: number, t: number): void {
    const slot = this.slotOf(id);
    if (slot < 0) return;
    this.ids[slot] = -1;
    this.count--;
    if (this.count === 1) {
      // 2 → 1: continue panning with the remaining finger from where it is now (new base).
      const other = slot === 0 ? 1 : 0;
      this.lastX = this.px[other] ?? 0;
      this.lastY = this.py[other] ?? 0;
      this.vel.reset();
      this.vel.push(t, this.lastX, this.lastY);
      this.mode = 'pan';
      this.pinching = this.rotating = false;
      return;
    }
    const prev = this.mode;
    this.mode = 'idle';
    this.pinching = this.rotating = false;
    if (prev === 'pending' && t - this.startT <= TAP_MAX_MS) {
      this.sink.end(0, 0);
      this.sink.tap(this.startX, this.startY);
      return;
    }
    if (prev === 'pan') {
      this.vel.velocity(t, this.v);
      this.sink.end(this.v[0], this.v[1]);
      return;
    }
    this.sink.end(0, 0);
  }

  /** pointercancel / lost capture: end without inertia or tap. */
  cancel(id: number): void {
    const slot = this.slotOf(id);
    if (slot < 0) return;
    this.ids[slot] = -1;
    this.count--;
    if (this.count === 0) {
      this.mode = 'idle';
      this.pinching = this.rotating = false;
      this.sink.end(0, 0);
    } else {
      const other = slot === 0 ? 1 : 0;
      this.lastX = this.px[other] ?? 0;
      this.lastY = this.py[other] ?? 0;
      this.mode = 'pan';
      this.pinching = this.rotating = false;
    }
  }

  private slotOf(id: number): number {
    return this.ids[0] === id ? 0 : this.ids[1] === id ? 1 : -1;
  }

  private panTo(x: number, y: number, t: number): void {
    const dx = x - this.lastX;
    const dy = y - this.lastY;
    this.lastX = x;
    this.lastY = y;
    this.vel.push(t, x, y);
    if (dx !== 0 || dy !== 0) this.sink.pan(dx, dy);
  }

  private rebaseMulti(): void {
    const x0 = this.px[0] ?? 0;
    const y0 = this.py[0] ?? 0;
    const x1 = this.px[1] ?? 0;
    const y1 = this.py[1] ?? 0;
    this.prevCx = (x0 + x1) / 2;
    this.prevCy = (y0 + y1) / 2;
    this.prevDist = this.baseDist = Math.max(1, Math.hypot(x1 - x0, y1 - y0));
    this.prevAngle = (Math.atan2(y1 - y0, x1 - x0) * 180) / Math.PI;
    this.accRot = 0;
    this.pinching = this.rotating = false;
  }

  private moveMulti(t: number): void {
    const x0 = this.px[0] ?? 0;
    const y0 = this.py[0] ?? 0;
    const x1 = this.px[1] ?? 0;
    const y1 = this.py[1] ?? 0;
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2;
    const dist = Math.max(1, Math.hypot(x1 - x0, y1 - y0));
    const angle = (Math.atan2(y1 - y0, x1 - x0) * 180) / Math.PI;

    if (cx !== this.prevCx || cy !== this.prevCy) this.sink.pan(cx - this.prevCx, cy - this.prevCy);
    this.vel.push(t, cx, cy);

    if (this.pinching) this.sink.zoom(Math.log2(dist / this.prevDist), cx, cy);
    else if (Math.abs(dist / this.baseDist - 1) > PINCH_THRESHOLD) this.pinching = true;

    const dAngle = shortestDeltaDeg(this.prevAngle, angle);
    this.accRot += dAngle;
    // Screen angles grow clockwise (y down); a clockwise twist turns the map clockwise.
    if (this.rotating) this.sink.rotate(-dAngle, cx, cy);
    else if (Math.abs(this.accRot) > ROTATE_THRESHOLD_DEG) this.rotating = true;

    this.prevCx = cx;
    this.prevCy = cy;
    this.prevDist = dist;
    this.prevAngle = angle;
  }
}
