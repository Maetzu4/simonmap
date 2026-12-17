// Layer 2 of ARQUITECTURA §7.3: the blocks that are not active, as simplified prisms (ground
// footprint, the walls that face the viewer, roof), interleaved with the idle links
// (pasarelas) and sorted back to front by projected depth, so a prism in front covers a link or
// a prism behind it and never the other way round. The active block's stack is draw-stack.ts.
import { setScreen, setWorld, tracePolygon, type FrameState } from './frame';
import type { Scene, SceneBuilding } from './scene';
import {
  drawLink,
  isHotLink,
  LINK_OVERVIEW,
  VERTICAL_DIM,
  visibleFrom,
  visibleTo,
} from './draw-vertical';

/** Capacity of the depth sort (buildings + links); fixed so nothing is allocated per frame. */
const CAP = 128;
const ORDER = new Int32Array(CAP);
const DEPTH = new Float64Array(CAP);
/** Prism opacity while a floor is active (outdoors they are opaque). */
export const PRISM_ALPHA_INDOOR = 0.55;
/** The roof of a prism sits this far above its top floor. */
export const ROOF_ABOVE_TOP_M = 3;

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/**
 * Paint order of the inactive pass for the current projection: indices < buildings.length are
 * buildings, the rest are links (index − buildings.length). Writes into `out`; returns count.
 */
export function inactiveOrder(f: FrameState, scene: Scene, out: Int32Array = ORDER): number {
  const bs = scene.buildings;
  const ls = scene.links;
  const nb = Math.min(bs.length, out.length);
  const n = Math.min(nb + ls.length, out.length);
  const p = f.proj;
  for (let i = 0; i < n; i++) {
    const box = i < nb ? bs[i]?.bounds : ls[i - nb]?.bounds;
    out[i] = i;
    DEPTH[i] = box ? p.sy((box.minX + box.maxX) / 2, (box.minY + box.maxY) / 2, 0) : 0;
  }
  // Insertion sort by screen y of the ground centre (far = smaller y first); no allocation.
  for (let i = 1; i < n; i++) {
    const o = out[i] ?? 0;
    const d = DEPTH[o] ?? 0;
    let j = i - 1;
    while (j >= 0 && (DEPTH[out[j] ?? 0] ?? 0) > d) {
      out[j + 1] = out[j] ?? 0;
      j--;
    }
    out[j + 1] = o;
  }
  return n;
}

/** Every building except the active (and semi-active) one, plus the idle links, back to front. */
export function drawInactiveBuildings(f: FrameState, scene: Scene): void {
  const bs = scene.buildings;
  const nb = Math.min(bs.length, CAP);
  const n = inactiveOrder(f, scene);
  const act = f.floor ? f.floor.index : -2;
  const others = lerp(1, PRISM_ALPHA_INDOOR, f.indoor);
  const linkA = lerp(LINK_OVERVIEW, VERTICAL_DIM, f.indoor);
  for (let k = 0; k < n; k++) {
    const i = ORDER[k] ?? 0;
    if (i < nb) {
      const b = bs[i];
      if (!b || b === f.semiBuilding) continue;
      // The active block cross-fades with its own prism while entering or leaving it (§7.5).
      if (b === f.building) {
        if (f.indoor < 1) drawPrism(f, b, b.topZ + ROOF_ABOVE_TOP_M, 1 - f.indoor);
        continue;
      }
      if (!f.bare) drawLinkEnds(f, scene, b.id, act, linkA);
      drawPrism(f, b, b.topZ + ROOF_ABOVE_TOP_M, others);
    } else if (!f.bare) {
      const l = scene.links[i - nb];
      if (l && !isHotLink(f, l, i - nb, act))
        drawLink(f, l, linkA, visibleFrom(f, l), visibleTo(f, l));
    }
  }
}

/** The pieces of links that run inside block `id`, right before its prism hides them. */
function drawLinkEnds(f: FrameState, scene: Scene, id: string, act: number, idle: number): void {
  for (let i = 0; i < scene.links.length; i++) {
    const l = scene.links[i];
    if (!l) continue;
    const a = isHotLink(f, l, i, act) ? 1 : idle;
    if (l.buildingA === id) drawLink(f, l, a, 0, l.cutA);
    if (l.buildingB === id) drawLink(f, l, a, l.cutB, l.len);
  }
}

/** Footprint at the ground, the walls facing the viewer and the roof at `roofZ`. */
function drawPrism(f: FrameState, b: SceneBuilding, roofZ: number, alpha: number): void {
  const { ctx, pal, proj: p } = f;
  const pts = b.footprint;
  const n = pts.length / 2;
  ctx.globalAlpha = alpha;
  setWorld(f, b.groundZ);
  ctx.beginPath();
  tracePolygon(ctx, pts);
  setScreen(f);
  ctx.fillStyle = pal.ground;
  ctx.fill();
  if (p.zk !== 0) {
    const s = b.ccw ? 1 : -1;
    ctx.beginPath();
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const xj = pts[2 * j] ?? 0;
      const yj = pts[2 * j + 1] ?? 0;
      const xi = pts[2 * i] ?? 0;
      const yi = pts[2 * i + 1] ?? 0;
      // Outward normal of edge j → i, and its screen-y component: > 0 faces the viewer.
      const nx = s * (yi - yj);
      const ny = s * (xj - xi);
      if (p.b * nx + p.d * ny <= 0) continue;
      ctx.moveTo(p.sx(xj, yj), p.sy(xj, yj, b.groundZ));
      ctx.lineTo(p.sx(xi, yi), p.sy(xi, yi, b.groundZ));
      ctx.lineTo(p.sx(xi, yi), p.sy(xi, yi, roofZ));
      ctx.lineTo(p.sx(xj, yj), p.sy(xj, yj, roofZ));
      ctx.closePath();
    }
    ctx.fillStyle = pal.wall;
    ctx.fill();
    ctx.strokeStyle = pal.buildingLine;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  setWorld(f, roofZ);
  ctx.beginPath();
  tracePolygon(ctx, pts);
  setScreen(f);
  ctx.fillStyle = pal.building;
  ctx.fill();
  ctx.strokeStyle = pal.buildingLine;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.globalAlpha = 1;
}
