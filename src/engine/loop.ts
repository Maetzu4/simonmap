// On-demand render loop (ARQUITECTURA §7.7, REGLAS §4.2): a frame is requested only when
// something is dirty or still moving. Idle decorations (the dashes of the active leg) are
// throttled to ~30 fps. Also measures FPS and render time for the dev overlay (§14).

export interface RenderStats {
  /** Frames per second during the last interactive burst (gesture or camera animation). */
  fps: number;
  /** Mean and worst render time (ms) of the frames in that burst. */
  frameMs: number;
  worstMs: number;
  /** True if an interactive frame was drawn in the last 300 ms. */
  interacting: boolean;
  frames: number;
  dpr: number;
}

/** Result flags of a draw call. */
export const FRAME_AGAIN = 1; // the camera still moves: next frame as soon as possible
export const FRAME_INTERACTIVE = 2; // count this frame in the FPS stats (gesture or animation)
export const FRAME_IDLE_ANIM = 4; // only decorations move: next frame throttled to ~30 fps

/** Result flags of one frame from what is moving in it. */
export function frameFlags(moving: boolean, touching: boolean, decorating: boolean): number {
  let flags = 0;
  if (moving) flags |= FRAME_AGAIN;
  if (moving || touching) flags |= FRAME_INTERACTIVE;
  if (decorating) flags |= FRAME_IDLE_ANIM;
  return flags;
}

export type DrawFn = (now: number, dt: number) => number;

const IDLE_ANIM_MS = 33;
const RING = 64;

export class FrameLoop {
  readonly stats: RenderStats = {
    fps: 0,
    frameMs: 0,
    worstMs: 0,
    interacting: false,
    frames: 0,
    dpr: 1,
  };
  private dirty = false;
  private pending = 0;
  private last = 0;
  private lastDraw = -Infinity;
  private lastResult = 0;
  // Interactive frame timestamps and costs (ring buffers).
  private readonly times = new Float64Array(RING);
  private readonly costs = new Float64Array(RING);
  private head = 0;
  private filled = 0;
  private readonly tick = (now: number): void => this.frame(now);

  constructor(
    private readonly draw: DrawFn,
    private readonly clock: () => number = () => performance.now(),
  ) {}

  invalidate(): void {
    this.dirty = true;
    this.schedule();
  }

  stop(): void {
    if (this.pending) cancelAnimationFrame(this.pending);
    this.pending = 0;
  }

  private schedule(): void {
    if (!this.pending) this.pending = requestAnimationFrame(this.tick);
  }

  private frame(now: number): void {
    this.pending = 0;
    const idleOnly =
      !this.dirty && (this.lastResult & (FRAME_AGAIN | FRAME_IDLE_ANIM)) === FRAME_IDLE_ANIM;
    if (idleOnly && now - this.lastDraw < IDLE_ANIM_MS) {
      this.schedule();
      return;
    }
    const dt = this.last ? Math.min(100, now - this.last) : 16;
    this.last = now;
    this.dirty = false;
    const t0 = this.clock();
    const result = this.draw(now, dt);
    const cost = this.clock() - t0;
    this.lastDraw = now;
    this.lastResult = result;
    this.stats.frames++;
    if (result & FRAME_INTERACTIVE) this.record(now, cost);
    if (result & (FRAME_AGAIN | FRAME_IDLE_ANIM) || this.dirty) this.schedule();
    else this.last = 0;
  }

  private record(now: number, cost: number): void {
    this.times[this.head] = now;
    this.costs[this.head] = cost;
    this.head = (this.head + 1) % RING;
    if (this.filled < RING) this.filled++;
  }

  /** Recomputes `stats` from the last interactive burst (call a few times per second). */
  refreshStats(now: number): RenderStats {
    const s = this.stats;
    const lastI = (this.head - 1 + RING) % RING;
    const lastT = this.filled ? (this.times[lastI] ?? 0) : -Infinity;
    s.interacting = now - lastT < 300;
    if (this.filled < 2) return s;
    // Walk back through the burst: frames closer than 100 ms to the next one, within 1 s.
    let n = 1;
    let sum = this.costs[lastI] ?? 0;
    let worst = sum;
    let first = lastT;
    for (let k = 1; k < this.filled; k++) {
      const i = (lastI - k + RING) % RING;
      const t = this.times[i] ?? 0;
      if (first - t > 100 || lastT - t > 1000) break;
      first = t;
      const c = this.costs[i] ?? 0;
      sum += c;
      if (c > worst) worst = c;
      n++;
    }
    if (n >= 2 && lastT > first) s.fps = ((n - 1) * 1000) / (lastT - first);
    s.frameMs = sum / n;
    s.worstMs = worst;
    return s;
  }
}
