// Layer 7 of ARQUITECTURA §7.3: labels in screen space, always upright, placed by priority and
// discarded on collision. Short text (room code) at low zoom, full name when there is room.
// What goes first depends on the zoom: far out, the sites ("Sede 1") win; closer, the active
// floor's rooms, then the blocks, then the street names.
import { ROOF_ABOVE_TOP_M } from './draw-buildings';
import { setScreen, type FrameState } from './frame';
import type { Scene, SceneLabel } from './scene';

export const LABEL_FONT = '600 12px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
export const TITLE_FONT = '700 13px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const LABEL_H = 16;
const PAD = 3;
/** Above this scale (px per metre) labels try their full text. */
const FULL_TEXT_SCALE = 11;
/** Site labels only below this scale; block labels above the first, street names above the second. */
export const SITE_LABEL_MAX_SCALE = 3;
export const BLOCK_LABEL_MIN_SCALE = 0.6;
export const STREET_LABEL_MIN_SCALE = 2.5;
/** Block labels show the building's full name above this scale. */
const BLOCK_FULL_SCALE = 6;
const center: [number, number] = [0, 0];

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
  for (const s of scene.urban.streetLabels) {
    s.label.shortW = ctx.measureText(s.label.short).width;
    s.label.fullW = s.label.shortW;
  }
  ctx.font = TITLE_FONT;
  for (const l of [...scene.buildings.map((b) => b.label), ...scene.urban.siteLabels]) {
    l.shortW = ctx.measureText(l.short).width;
    l.fullW = ctx.measureText(l.full).width;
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
  const scale = f.proj.scale;
  const full = scale >= FULL_TEXT_SCALE;
  ctx.font = TITLE_FONT;
  if (scale < SITE_LABEL_MAX_SCALE && f.indoor < 0.5) {
    const ss = scene.urban.siteLabels;
    for (let i = 0; i < ss.length; i++) {
      const l = ss[i];
      if (l) place(f, l, true, l.z, f.pal.label, true);
    }
  }
  if (f.floor && f.indoor > 0.5) {
    ctx.font = LABEL_FONT;
    const ls = f.floor.labels;
    for (let i = 0; i < ls.length; i++) {
      const l = ls[i];
      if (l) place(f, l, full);
    }
  }
  if (scale >= BLOCK_LABEL_MIN_SCALE) {
    ctx.font = TITLE_FONT;
    for (let i = 0; i < scene.buildings.length; i++) {
      const b = scene.buildings[i];
      if (!b || b === f.semiBuilding || (b === f.building && f.indoor >= 0.5)) continue;
      place(f, b.label, scale >= BLOCK_FULL_SCALE, b.topZ + ROOF_ABOVE_TOP_M);
    }
  }
  if (scale >= STREET_LABEL_MIN_SCALE && !f.low) {
    ctx.font = LABEL_FONT;
    f.proj.unproject(f.proj.width / 2, f.proj.height / 2, center, 0);
    // Away from the centre, where the presets frame the active leg.
    const away = (0.3 * Math.min(f.proj.width, f.proj.height)) / scale;
    const st = scene.urban.streetLabels;
    for (let i = 0; i < st.length; i++) {
      const s = st[i];
      if (!s) continue;
      slide(s.label, s.axis, center[0], center[1], away);
      place(f, s.label, false, 0, f.pal.labelMuted, true);
    }
  }
}

/**
 * Moves a street label along its axis to the point closest to (x, y), then `away` metres
 * further along it (back the other way near the end), so it stays in view but off the route.
 */
function slide(l: SceneLabel, axis: Float64Array, x: number, y: number, away: number): void {
  const x0 = axis[0] ?? 0;
  const y0 = axis[1] ?? 0;
  const dx = (axis[2] ?? 0) - x0;
  const dy = (axis[3] ?? 0) - y0;
  const len2 = dx * dx + dy * dy || 1;
  const off = away / Math.sqrt(len2);
  let t = ((x - x0) * dx + (y - y0) * dy) / len2 + off;
  if (t > 1) t -= 2 * off;
  t = Math.min(1, Math.max(0, t));
  l.x = x0 + dx * t;
  l.y = y0 + dy * t;
}

/** Places a label; `inside` (context labels: sites, streets) requires the whole box in view. */
function place(
  f: FrameState,
  l: SceneLabel,
  full: boolean,
  z = l.z,
  color?: string,
  inside = false,
): void {
  const { proj } = f;
  const x = proj.sx(l.x, l.y);
  const y = proj.sy(l.x, l.y, z);
  if (x < -40 || y < -20 || x > proj.width + 40 || y > proj.height + 20) return;
  if (inside) {
    const hw = (full && l.fullW > 0 ? l.fullW : Math.max(0, l.shortW)) / 2 + PAD;
    if (x - hw < 0 || x + hw > proj.width || y < LABEL_H || y > proj.height - LABEL_H) return;
  }
  const strong = l.poiId !== null && l.poiId === f.highlightPoi;
  // Prefer the full text when zoomed in; fall back to the short one if it collides.
  if (full && l.fullW > 0 && fits(x, y, l.fullW)) {
    paint(f, l.full, x, y, strong, color);
    return;
  }
  const w = l.shortW >= 0 ? l.shortW : l.short.length * 7;
  if (fits(x, y, w)) paint(f, l.short, x, y, strong, color);
}

function fits(x: number, y: number, w: number): boolean {
  return rects.tryPlace(x - w / 2 - PAD, y - LABEL_H / 2, w + 2 * PAD, LABEL_H);
}

function paint(
  f: FrameState,
  text: string,
  x: number,
  y: number,
  strong: boolean,
  color?: string,
): void {
  const { ctx, pal } = f;
  if (!f.low) {
    ctx.strokeStyle = pal.labelHalo;
    ctx.lineWidth = 3;
    ctx.strokeText(text, x, y);
  }
  ctx.fillStyle = strong ? pal.routeActive : (color ?? pal.label);
  ctx.fillText(text, x, y);
}
