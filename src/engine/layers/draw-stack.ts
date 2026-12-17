// Layer 3 of ARQUITECTURA §7.3: the floor stack of the active block, painted bottom-up by
// elevation. Floors below the active one are dimmed (α 0.35), the active floor is opaque and
// floors above are only an outline (α 0.12). When the active leg goes through a sunken sector
// (tunnel under Bloque A, §8.3.1) the active floor turns translucent and the sector is drawn
// below it, shifted by its dz, so the route through the tunnel stays readable.
import { setScreen, setWorld, tracePolygon, type FrameState } from './frame';
import type { Palette } from './palette';
import type { AreaKind, SceneBuilding, SceneFloor } from './scene';

export const ALPHA_BELOW = 0.35;
export const ALPHA_ABOVE = 0.12;
/** Opacity of the active floor's main level while the tunnel is shown through it. */
export const ALPHA_XRAY = 0.3;
/** Opacity factor of both blocks during a link leg (they are "semi-active", §7.5). */
export const SEMI_ACTIVE = 0.75;
/** Tunnel walls and outline are drawn with this dash. */
const TUNNEL_DASH = [6, 4];
const SOLID: number[] = [];

export type StackMode = 'below' | 'active' | 'above';

/** Role of a floor in the stack, by elevation relative to the active floor. */
export function stackMode(floor: SceneFloor, active: SceneFloor): StackMode {
  if (floor === active) return 'active';
  return floor.elevation < active.elevation ? 'below' : 'above';
}

export function stackAlpha(mode: StackMode): number {
  return mode === 'active' ? 1 : mode === 'below' ? ALPHA_BELOW : ALPHA_ABOVE;
}

export function areaFill(pal: Palette, kind: AreaKind): string {
  switch (kind) {
    case 'room':
      return pal.room;
    case 'corridor':
      return pal.corridor;
    case 'stairwell':
      return pal.stairwell;
    case 'restroom':
      return pal.restroom;
    case 'green':
      return pal.green;
    case 'terrace':
      return pal.terrace;
    default:
      return pal.ground;
  }
}

/**
 * Paints every floor of `b` bottom-up around `active`. `factor` scales all opacities (1 for
 * the active block, SEMI_ACTIVE for both blocks of a link leg). `floors` resolves floor IDs.
 */
export function drawBuildingStack(
  f: FrameState,
  b: SceneBuilding,
  active: SceneFloor,
  factor: number,
  floors: Map<string, SceneFloor>,
): void {
  const { ctx, pal, proj } = f;
  const pts = b.footprint;
  const top = b.topZ;

  // Ground shadow and the corner edges: solid up to the active floor, faint above it.
  if (proj.zk !== 0) {
    ctx.globalAlpha = factor;
    setWorld(f, b.groundZ);
    ctx.beginPath();
    tracePolygon(ctx, pts);
    setScreen(f);
    ctx.fillStyle = pal.ground;
    ctx.fill();
    cornerEdges(f, pts, b.groundZ, active.elevation, pal.buildingLine, factor);
    if (top > active.elevation)
      cornerEdges(f, pts, active.elevation, top, pal.buildingLine, ALPHA_ABOVE * factor);
  }

  if (f.bare) {
    // Mapping mode: only the active slab; the editor tool draws the rest.
    f.trace?.push(`stack:${active.id}:active`);
    slab(f, pts, active.elevation, pal.floor, factor);
    ctx.globalAlpha = 1;
    return;
  }

  for (let i = 0; i < b.floorIds.length; i++) {
    const fl = floors.get(b.floorIds[i] ?? '');
    if (!fl) continue;
    const mode = stackMode(fl, active);
    f.trace?.push(`stack:${fl.id}:${mode}`);
    const alpha = stackAlpha(mode) * factor;
    if (mode === 'above') {
      outline(f, pts, fl.elevation, pal.outline, 1, alpha);
    } else if (mode === 'below') {
      slab(f, pts, fl.elevation, pal.floor, alpha);
      if (!f.low) drawAreas(f, fl, alpha, false);
      outline(f, pts, fl.elevation, pal.buildingLine, 1, alpha);
    } else {
      drawActive(f, fl, pts, factor);
    }
  }
  ctx.globalAlpha = 1;
}

/** The active floor: opaque, or translucent over its sunken sector when `f.xray` is on. */
function drawActive(f: FrameState, fl: SceneFloor, pts: Float64Array, factor: number): void {
  const xray = f.xray && fl.sunken;
  if (xray) {
    f.trace?.push(`xray:${fl.id}`);
    drawSunken(f, fl, factor);
  }
  const main = (xray ? ALPHA_XRAY : 1) * factor;
  slab(f, pts, fl.elevation, f.pal.floor, main);
  drawAreas(f, fl, main, xray);
  if (xray) drawSunkenOutline(f, fl, factor);
  outline(f, pts, fl.elevation, f.pal.outline, 2, factor);
}

function slab(f: FrameState, pts: Float64Array, z: number, color: string, alpha: number): void {
  const { ctx } = f;
  ctx.globalAlpha = alpha;
  setWorld(f, z);
  ctx.beginPath();
  tracePolygon(ctx, pts);
  setScreen(f);
  ctx.fillStyle = color;
  ctx.fill();
}

function outline(
  f: FrameState,
  pts: Float64Array,
  z: number,
  color: string,
  width: number,
  alpha: number,
): void {
  const { ctx } = f;
  ctx.globalAlpha = alpha;
  setWorld(f, z);
  ctx.beginPath();
  tracePolygon(ctx, pts);
  setScreen(f);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineJoin = 'round';
  ctx.stroke();
}

function cornerEdges(
  f: FrameState,
  pts: Float64Array,
  z0: number,
  z1: number,
  color: string,
  alpha: number,
): void {
  if (z1 <= z0) return;
  const { ctx, proj } = f;
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  for (let i = 0; i < pts.length; i += 2) {
    const x = pts[i] ?? 0;
    const y = pts[i + 1] ?? 0;
    ctx.moveTo(proj.sx(x, y), proj.sy(x, y, z0));
    ctx.lineTo(proj.sx(x, y), proj.sy(x, y, z1));
  }
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  ctx.stroke();
}

/**
 * Areas of a floor (placeholder plan). Sunken areas are shifted down by their dz (§8.3.1);
 * with `skipSunken` they are left out because drawSunken already painted them.
 */
function drawAreas(f: FrameState, fl: SceneFloor, alpha: number, skipSunken: boolean): void {
  const { ctx, pal } = f;
  const z = fl.elevation;
  const areas = fl.areas;
  ctx.globalAlpha = alpha;
  ctx.lineWidth = 1;
  ctx.strokeStyle = pal.buildingLine;
  for (let i = 0; i < areas.length; i++) {
    const a = areas[i];
    if (!a || (skipSunken && a.dz < 0)) continue;
    setWorld(f, z + a.dz);
    ctx.beginPath();
    tracePolygon(ctx, a.pts);
    setScreen(f);
    const hl = (a.poiId !== null && a.poiId === f.highlightPoi) || a.id === f.selectedArea;
    ctx.fillStyle = hl ? pal.highlight : areaFill(pal, a.kind);
    ctx.fill();
    ctx.stroke();
  }
}

/** Sunken sector, opaque, below the main level: floor at z + dz and its walls up to z. */
function drawSunken(f: FrameState, fl: SceneFloor, factor: number): void {
  const { ctx, pal, proj } = f;
  const z = fl.elevation;
  for (let i = 0; i < fl.areas.length; i++) {
    const a = fl.areas[i];
    if (!a || a.dz >= 0) continue;
    ctx.globalAlpha = factor;
    setWorld(f, z + a.dz);
    ctx.beginPath();
    tracePolygon(ctx, a.pts);
    setScreen(f);
    ctx.fillStyle = areaFill(pal, a.kind);
    ctx.fill();
    if (proj.zk !== 0) cornerEdges(f, a.pts, z + a.dz, z, pal.outline, 0.6 * factor);
  }
}

/** Dashed outline of the sunken sector over the translucent main level. */
function drawSunkenOutline(f: FrameState, fl: SceneFloor, factor: number): void {
  const { ctx, pal } = f;
  ctx.setLineDash(TUNNEL_DASH);
  for (let i = 0; i < fl.areas.length; i++) {
    const a = fl.areas[i];
    if (!a || a.dz >= 0) continue;
    outline(f, a.pts, fl.elevation + a.dz, pal.outline, 1.5, factor);
  }
  ctx.setLineDash(SOLID);
}
