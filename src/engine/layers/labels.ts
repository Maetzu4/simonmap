// Layer 7 of ARQUITECTURA §7.3: labels in screen space, always upright, placed by priority and
// discarded on collision. Short text (room code) at low zoom, full name when there is room.
import { setScreen, type FrameState } from './frame';
import type { Scene, SceneLabel } from './scene';

export const LABEL_FONT = '600 12px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
export const TITLE_FONT = '700 13px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const LABEL_H = 16;
const PAD = 3;
/** Above this scale (px per metre) labels try their full text. */
const FULL_TEXT_SCALE = 11;

/** Placed label boxes: x, y, w, h. Fixed capacity, reused every frame. */
export class RectSet {
  readonly data: Float32Array;
  count = 0;

  constructor(readonly capacity = 256) {
    this.data = new Float32Array(capacity * 4);
  }

  clear(): void {
    this.count = 0;
  }

  /** True if (x, y, w, h) overlaps a placed box. */
  hits(x: number, y: number, w: number, h: number): boolean {
    const d = this.data;
    for (let i = 0; i < this.count; i++) {
      const k = i * 4;
      if (
        x < (d[k] ?? 0) + (d[k + 2] ?? 0) &&
        x + w > (d[k] ?? 0) &&
        y < (d[k + 1] ?? 0) + (d[k + 3] ?? 0) &&
        y + h > (d[k + 1] ?? 0)
      )
        return true;
    }
    return false;
  }

  /** Places the box if it fits and does not collide; returns whether it was placed. */
  tryPlace(x: number, y: number, w: number, h: number): boolean {
    if (this.count >= this.capacity || this.hits(x, y, w, h)) return false;
    const k = this.count * 4;
    this.data[k] = x;
    this.data[k + 1] = y;
    this.data[k + 2] = w;
    this.data[k + 3] = h;
    this.count++;
    return true;
  }
}

/** Measures every label once per font (outside the render loop). */
export function measureLabels(ctx: CanvasRenderingContext2D, scene: Scene): void {
  ctx.font = LABEL_FONT;
  for (const fl of scene.floors.values()) {
    for (const l of fl.labels) {
      l.shortW = ctx.measureText(l.short).width;
      l.fullW = ctx.measureText(l.full).width;
    }
  }
  ctx.font = TITLE_FONT;
  for (const b of scene.buildings) {
    b.label.shortW = ctx.measureText(b.label.short).width;
    b.label.fullW = ctx.measureText(b.label.full).width;
  }
}

const rects = new RectSet();

export function drawLabels(f: FrameState, scene: Scene, reserved: RectSet | null): void {
  const { ctx } = f;
  setScreen(f);
  rects.clear();
  if (reserved) {
    for (let i = 0; i < reserved.count; i++) {
      const k = i * 4;
      const d = reserved.data;
      rects.tryPlace(d[k] ?? 0, d[k + 1] ?? 0, d[k + 2] ?? 0, d[k + 3] ?? 0);
    }
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  const full = f.proj.scale >= FULL_TEXT_SCALE;
  if (f.floor) {
    ctx.font = LABEL_FONT;
    const ls = f.floor.labels;
    for (let i = 0; i < ls.length; i++) {
      const l = ls[i];
      if (l) place(f, l, full);
    }
  }
  ctx.font = TITLE_FONT;
  for (let i = 0; i < scene.buildings.length; i++) {
    const b = scene.buildings[i];
    if (!b || b === f.building || b === f.semiBuilding) continue;
    place(f, b.label, false, b.topZ + 3);
  }
}

function place(f: FrameState, l: SceneLabel, full: boolean, z = l.z): void {
  const { proj } = f;
  const x = proj.sx(l.x, l.y);
  const y = proj.sy(l.x, l.y, z);
  if (x < -40 || y < -20 || x > proj.width + 40 || y > proj.height + 20) return;
  const strong = l.poiId !== null && l.poiId === f.highlightPoi;
  // Prefer the full text when zoomed in; fall back to the short one if it collides.
  if (full && l.fullW > 0 && fits(x, y, l.fullW)) {
    paint(f, l.full, x, y, strong);
    return;
  }
  const w = l.shortW >= 0 ? l.shortW : l.short.length * 7;
  if (fits(x, y, w)) paint(f, l.short, x, y, strong);
}

function fits(x: number, y: number, w: number): boolean {
  return rects.tryPlace(x - w / 2 - PAD, y - LABEL_H / 2, w + 2 * PAD, LABEL_H);
}

function paint(f: FrameState, text: string, x: number, y: number, strong: boolean): void {
  const { ctx, pal } = f;
  if (!f.low) {
    ctx.strokeStyle = pal.labelHalo;
    ctx.lineWidth = 3;
    ctx.strokeText(text, x, y);
  }
  ctx.fillStyle = strong ? pal.routeActive : pal.label;
  ctx.fillText(text, x, y);
}
