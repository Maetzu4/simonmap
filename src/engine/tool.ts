// Map tools (ARQUITECTURA §12): a small hook that lets an editor (the ?dev=1 mapping tool)
// take pointers before the gestures and draw on top of the plan, without the engine knowing
// anything about it. Coordinates are SITE metres on the plane of the active floor.
import type { Projection } from './camera/projection';

export interface ToolPointer {
  /** CSS pixels relative to the canvas. */
  x: number;
  y: number;
  /** SITE metres on the active floor. */
  wx: number;
  wy: number;
  shift: boolean;
}

/** What a tool sees of the current frame while drawing (valid only during draw()). */
export interface ToolView {
  readonly ctx: CanvasRenderingContext2D;
  readonly dpr: number;
  /** CSS pixels per metre. */
  readonly pxPerM: number;
  sx(wx: number, wy: number): number;
  sy(wx: number, wy: number): number;
  /** Sets the context transform so that drawing units are SITE metres of the active floor. */
  applyWorld(): void;
  /** Sets the context transform back to CSS pixels. */
  applyScreen(): void;
}

export interface MapTool {
  /** A pointer went down. Return true to own it (no pan or pinch while it is down). */
  pointerDown?(p: ToolPointer): boolean;
  pointerMove?(p: ToolPointer): void;
  pointerUp?(p: ToolPointer): void;
  /** Short still press that no pointerDown claimed. Return true to consume it. */
  tap?(p: ToolPointer): boolean;
  /** Called after the base layers, in CSS pixels. */
  draw(view: ToolView): void;
}

/** DOM-side hook used by bind-dom: pointers the tool owns never reach the recognizer. */
export interface PointerInterceptor {
  down(id: number, x: number, y: number, shift: boolean): boolean;
  move(id: number, x: number, y: number, shift: boolean): boolean;
  up(id: number, x: number, y: number, shift: boolean): boolean;
}

/** Adapts a MapTool to screen pointers and frames. One instance per renderer. */
export class ToolHost implements PointerInterceptor, ToolView {
  tool: MapTool | null = null;
  ctx!: CanvasRenderingContext2D;
  dpr = 1;
  private proj: Projection | null = null;
  private readonly owned = new Set<number>();
  private readonly w: [number, number] = [0, 0];

  constructor(
    /** Up-to-date projection of the current camera (also outside draw). */
    private readonly project: () => Projection,
    /** True while other pointers drive a gesture: tools only start on a first finger. */
    private readonly busy: () => boolean,
    private readonly invalidate: () => void,
  ) {}

  get pxPerM(): number {
    return this.proj?.scale ?? 1;
  }

  pointer(x: number, y: number, shift: boolean): ToolPointer {
    this.project().unproject(x, y, this.w);
    return { x, y, wx: this.w[0], wy: this.w[1], shift };
  }

  down(id: number, x: number, y: number, shift: boolean): boolean {
    if (!this.tool?.pointerDown || this.busy() || this.owned.size > 0) return false;
    if (!this.tool.pointerDown(this.pointer(x, y, shift))) return false;
    this.owned.add(id);
    this.invalidate();
    return true;
  }

  move(id: number, x: number, y: number, shift: boolean): boolean {
    if (!this.owned.has(id)) return false;
    this.tool?.pointerMove?.(this.pointer(x, y, shift));
    this.invalidate();
    return true;
  }

  up(id: number, x: number, y: number, shift: boolean): boolean {
    if (!this.owned.delete(id)) return false;
    this.tool?.pointerUp?.(this.pointer(x, y, shift));
    this.invalidate();
    return true;
  }

  tap(x: number, y: number): boolean {
    if (!this.tool?.tap?.(this.pointer(x, y, false))) return false;
    this.invalidate();
    return true;
  }

  draw(ctx: CanvasRenderingContext2D, proj: Projection, dpr: number): void {
    if (!this.tool) return;
    this.ctx = ctx;
    this.proj = proj;
    this.dpr = dpr;
    this.applyScreen();
    this.tool.draw(this);
    this.applyScreen();
  }

  sx(wx: number, wy: number): number {
    return this.proj ? this.proj.sx(wx, wy) : 0;
  }

  sy(wx: number, wy: number): number {
    return this.proj ? this.proj.sy(wx, wy) : 0;
  }

  applyWorld(): void {
    const p = this.proj;
    if (!p) return;
    const k = this.dpr;
    this.ctx.setTransform(p.a * k, p.b * k, p.c * k, p.d * k, p.e * k, p.f * k);
  }

  applyScreen(): void {
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }
}
