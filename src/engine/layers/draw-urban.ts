// Layer 1 of ARQUITECTURA §7.3: the urban basemap (site grounds and outlines, plazas, green
// areas, sidewalks, carriageways), the exterior walkway graph and the street crossings. All of
// it lies on the ground plane (z = 0); polygons are traced in SITE metres and stroked in CSS
// pixels, so line widths stay readable at every zoom.
import { setScreen, setWorld, tracePolygon, type FrameState } from './frame';
import type { Scene } from './scene';
import type { UrbanCrossing } from './urban';

const SITE_DASH = [7, 5];
const EDGE_DASH = [5, 4];
const SOLID: number[] = [];
/** Below this scale (px per metre) crossing glyphs are only drawn for the active crossing. */
export const GLYPH_MIN_SCALE = 1.2;
/** Traffic-light lamps, top to bottom (fixed colours, not themed). */
const LIGHTS = ['#e03131', '#f59f00', '#2f9e44'];
const GLYPH_FONT = '800 10px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

function fillRings(f: FrameState, rings: Float64Array[], color: string): void {
  if (rings.length === 0) return;
  const { ctx } = f;
  ctx.beginPath();
  for (let i = 0; i < rings.length; i++) {
    const r = rings[i];
    if (r) tracePolygon(ctx, r);
  }
  ctx.fillStyle = color;
  ctx.fill();
}

export function drawUrban(f: FrameState, scene: Scene): void {
  const { ctx, pal, proj } = f;
  const u = scene.urban;
  setWorld(f, 0);
  fillRings(f, u.sites, pal.site);
  fillRings(f, u.plazas, pal.plaza);
  fillRings(f, u.greens, pal.green);
  fillRings(f, u.sidewalks, pal.sidewalk);
  fillRings(f, u.streets, pal.road);
  // Site outlines: dashed, in screen pixels.
  if (u.sites.length > 0) {
    ctx.beginPath();
    for (let i = 0; i < u.sites.length; i++) {
      const r = u.sites[i];
      if (r) tracePolygon(ctx, r);
    }
    setScreen(f);
    ctx.setLineDash(SITE_DASH);
    ctx.strokeStyle = pal.siteLine;
    ctx.lineWidth = 1.25;
    ctx.stroke();
    ctx.setLineDash(SOLID);
  }
  drawWalkways(f, scene);
  for (let i = 0; i < u.crossings.length; i++) {
    const c = u.crossings[i];
    if (c) drawCrossing(f, c, i === f.activeCrossing);
  }
  if (proj.scale >= GLYPH_MIN_SCALE || f.activeCrossing >= 0) {
    for (let i = 0; i < u.crossings.length; i++) {
      const c = u.crossings[i];
      const active = i === f.activeCrossing;
      if (c && (active || proj.scale >= GLYPH_MIN_SCALE)) drawGlyphs(f, c, active);
    }
  }
}

/** Exterior graph (paths and sidewalks) as thin lines: where one can walk outdoors. */
function drawWalkways(f: FrameState, scene: Scene): void {
  const s = scene.streets;
  if (s.length === 0) return;
  const { ctx, pal } = f;
  setWorld(f, 0);
  ctx.beginPath();
  for (let i = 0; i < s.length; i += 4) {
    ctx.moveTo(s[i] ?? 0, s[i + 1] ?? 0);
    ctx.lineTo(s[i + 2] ?? 0, s[i + 3] ?? 0);
  }
  setScreen(f);
  ctx.strokeStyle = pal.street;
  ctx.lineWidth = Math.max(1.5, Math.min(8, f.proj.scale * 1.6));
  ctx.lineCap = 'round';
  ctx.stroke();
}

function drawCrossing(f: FrameState, c: UrbanCrossing, active: boolean): void {
  const { ctx, pal, proj } = f;
  setWorld(f, 0);
  if (active) {
    ctx.beginPath();
    tracePolygon(ctx, c.band);
    ctx.globalAlpha = f.animateDash ? 0.28 + 0.14 * Math.sin(f.now / 220) : 0.35;
    ctx.fillStyle = pal.routeActive;
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  if (c.bars.length > 0) {
    ctx.beginPath();
    const q = c.bars;
    for (let i = 0; i + 8 <= q.length; i += 8) {
      ctx.moveTo(q[i] ?? 0, q[i + 1] ?? 0);
      ctx.lineTo(q[i + 2] ?? 0, q[i + 3] ?? 0);
      ctx.lineTo(q[i + 4] ?? 0, q[i + 5] ?? 0);
      ctx.lineTo(q[i + 6] ?? 0, q[i + 7] ?? 0);
      ctx.closePath();
    }
    ctx.fillStyle = pal.crossing;
    ctx.fill();
  }
  // Band edges: solid for signalized crossings, dashed for uncontrolled ones.
  if (c.kind !== 'zebra' || active) {
    const b = c.band;
    ctx.beginPath();
    ctx.moveTo(b[0] ?? 0, b[1] ?? 0);
    ctx.lineTo(b[2] ?? 0, b[3] ?? 0);
    ctx.moveTo(b[4] ?? 0, b[5] ?? 0);
    ctx.lineTo(b[6] ?? 0, b[7] ?? 0);
    setScreen(f);
    ctx.setLineDash(c.kind === 'uncontrolled' && !active ? EDGE_DASH : SOLID);
    ctx.strokeStyle = active ? pal.routeActive : pal.crossing;
    ctx.lineWidth = active ? 3 : Math.max(1, Math.min(3, proj.scale * 0.3));
    ctx.stroke();
    ctx.setLineDash(SOLID);
  }
}

/** Traffic light at both ends of a signalized crossing; ramp warnings when not verified. */
function drawGlyphs(f: FrameState, c: UrbanCrossing, active: boolean): void {
  const { proj } = f;
  setScreen(f);
  const e = c.ends;
  const size = active ? 16 : 12;
  for (let k = 0; k < 4; k += 2) {
    const x = proj.sx(e[k] ?? 0, e[k + 1] ?? 0);
    const y = proj.sy(e[k] ?? 0, e[k + 1] ?? 0, 0);
    if (x < -30 || y < -30 || x > proj.width + 30 || y > proj.height + 30) continue;
    if (c.kind === 'signalized') signal(f, x + size * 0.8, y - size, size);
    if (c.curbRamps !== true) warning(f, x - size * 0.8, y - size, size, c.curbRamps === false);
  }
}

function signal(f: FrameState, x: number, y: number, size: number): void {
  const { ctx, pal } = f;
  const w = size * 0.5;
  const h = size * 1.1;
  ctx.fillStyle = pal.signal;
  ctx.fillRect(x - w / 2, y - h / 2, w, h);
  const r = w * 0.28;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.arc(x, y - h / 2 + (h * (i + 0.5)) / 3, r, 0, Math.PI * 2);
    ctx.fillStyle = LIGHTS[i] ?? pal.signal;
    ctx.fill();
  }
}

/** Warning triangle: "!" without ramps (danger), "?" when the ramps are not verified (warn). */
function warning(f: FrameState, x: number, y: number, size: number, missing: boolean): void {
  const { ctx, pal } = f;
  const h = size;
  ctx.beginPath();
  ctx.moveTo(x, y - h / 2);
  ctx.lineTo(x + h * 0.6, y + h / 2);
  ctx.lineTo(x - h * 0.6, y + h / 2);
  ctx.closePath();
  ctx.fillStyle = missing ? pal.danger : pal.warn;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = pal.labelHalo;
  ctx.stroke();
  ctx.font = GLYPH_FONT;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#111111';
  ctx.fillText(missing ? '!' : '?', x, y + h * 0.12);
}
