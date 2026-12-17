// Layer 4 of ARQUITECTURA §7.3 and the connector marks of layer 6: links (pasarelas) at their
// elevation, opaque when they touch the active floor, and the vertical connectors of the
// active block (elevator, stairs, ramp) joining their stops through the floor stack.
import { setScreen, type FrameState } from './frame';
import type { Palette } from './palette';
import type { ConnectorKind, Scene, SceneConnector, SceneLink } from './scene';

/** Opacity of links and connector segments that do not touch the active floor. */
export const VERTICAL_DIM = 0.35;
/** Opacity of links in the outdoor overview (no active floor). */
export const LINK_OVERVIEW = 0.8;

/** Link opacity for the active floor index (−2 = no active floor). */
export function linkAlpha(link: SceneLink, act: number): number {
  if (act === -2) return LINK_OVERVIEW;
  return link.floorA === act || link.floorB === act ? 1 : VERTICAL_DIM;
}

/**
 * Links in two passes so they never paint over the wrong thing (D-31, F5): the *hot* links
 * (they touch the active floor, or belong to the active link leg) are drawn opaque here, after
 * the stack; every other link is *idle* and is drawn by the inactive pass (draw-buildings.ts),
 * interleaved with the prisms by projected depth.
 */
export function drawLinks(f: FrameState, scene: Scene): void {
  const links = scene.links;
  const act = f.floor ? f.floor.index : -2;
  for (let i = 0; i < links.length; i++) {
    const l = links[i];
    if (l && isHotLink(f, l, i, act)) drawLink(f, l, 1, visibleFrom(f, l), visibleTo(f, l));
  }
  f.ctx.globalAlpha = 1;
}

/** The link touches the active floor or is the active link leg. */
export function isHotLink(f: FrameState, l: SceneLink, i: number, act: number): boolean {
  return i === f.activeLink || (act !== -2 && (l.floorA === act || l.floorB === act));
}

/** Block `id` is painted as a prism in this frame (not the active or semi-active stack). */
export function asPrism(f: FrameState, id: string): boolean {
  return id !== f.building?.id && id !== f.semiBuilding?.id;
}

/** Start / end of the part of a link drawn with the link (the rest goes under the prisms). */
export const visibleFrom = (f: FrameState, l: SceneLink): number =>
  asPrism(f, l.buildingA) ? l.cutA : 0;
export const visibleTo = (f: FrameState, l: SceneLink): number =>
  asPrism(f, l.buildingB) ? l.cutB : l.len;

/** Part [d0, d1] (metres along it) of a link: casing + deck, at opacity `alpha`. */
export function drawLink(f: FrameState, l: SceneLink, alpha: number, d0 = 0, d1 = l.len): void {
  if (d1 - d0 < 0.05) return;
  const { ctx, pal, proj } = f;
  const w = Math.max(3, Math.min(48, proj.scale * 2.4));
  setScreen(f);
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'round';
  ctx.globalAlpha = alpha;
  traceLink(f, l, d0, d1);
  ctx.strokeStyle = pal.buildingLine;
  ctx.lineWidth = w + 2;
  ctx.stroke();
  ctx.strokeStyle = pal.link;
  ctx.lineWidth = w;
  ctx.stroke();
  ctx.globalAlpha = 1;
}

/** Traces the part [d0, d1] of a link's polyline in screen space (no allocation). */
function traceLink(f: FrameState, l: SceneLink, d0: number, d1: number): void {
  const { ctx, proj } = f;
  const p = l.pts;
  const c = l.cum;
  ctx.beginPath();
  let started = false;
  for (let i = 0; i + 1 < c.length; i++) {
    const a = c[i] ?? 0;
    const b = c[i + 1] ?? 0;
    if (b < d0 || a > d1) continue;
    const span = b - a || 1;
    for (let k = started ? 1 : 0; k < 2; k++) {
      const u = ((k === 0 ? Math.max(d0, a) : Math.min(d1, b)) - a) / span;
      const x = (p[3 * i] ?? 0) + ((p[3 * i + 3] ?? 0) - (p[3 * i] ?? 0)) * u;
      const y = (p[3 * i + 1] ?? 0) + ((p[3 * i + 4] ?? 0) - (p[3 * i + 1] ?? 0)) * u;
      const z = (p[3 * i + 2] ?? 0) + ((p[3 * i + 5] ?? 0) - (p[3 * i + 2] ?? 0)) * u;
      if (started) ctx.lineTo(proj.sx(x, y), proj.sy(x, y, z));
      else ctx.moveTo(proj.sx(x, y), proj.sy(x, y, z));
      started = true;
    }
  }
}

export function connectorColor(pal: Palette, kind: ConnectorKind): string {
  return kind === 'elevator' ? pal.elevator : kind === 'stairs' ? pal.stairs : pal.ramp;
}

/** Connectors of the active block (and of the semi-active one during a link leg). */
export function drawConnectors(f: FrameState, scene: Scene): void {
  if (!f.floor || !f.building || f.bare) return;
  drawBuildingConnectors(f, scene.connectorsByBuilding.get(f.building.id), f.floor.index);
  if (f.semiBuilding && f.semiFloor)
    drawBuildingConnectors(f, scene.connectorsByBuilding.get(f.semiBuilding.id), f.semiFloor.index);
}

function drawBuildingConnectors(
  f: FrameState,
  list: SceneConnector[] | undefined,
  act: number,
): void {
  if (!list) return;
  const { ctx, proj } = f;
  setScreen(f);
  ctx.lineCap = 'round';
  for (let c = 0; c < list.length; c++) {
    const k = list[c];
    if (!k) continue;
    const color = connectorColor(f.pal, k.kind);
    const hot = k.id === f.activeConnector;
    const p = k.pts;
    const n = k.floors.length;
    // Shaft: one segment per pair of consecutive stops.
    if (proj.zk !== 0) {
      ctx.strokeStyle = color;
      ctx.lineWidth = hot ? 5 : 3;
      for (let i = 0; i + 1 < n; i++) {
        const on = hot || k.floors[i] === act || k.floors[i + 1] === act;
        ctx.globalAlpha = on ? 0.9 : VERTICAL_DIM;
        ctx.beginPath();
        ctx.moveTo(proj.sx(p[3 * i] ?? 0, p[3 * i + 1] ?? 0), sy(f, p, i));
        ctx.lineTo(proj.sx(p[3 * i + 3] ?? 0, p[3 * i + 4] ?? 0), sy(f, p, i + 1));
        ctx.stroke();
      }
    }
    // Stops: a filled dot on the active floor, a small hollow one on the others.
    if (proj.scale < 1.5 && !hot) continue;
    for (let i = 0; i < n; i++) {
      const on = k.floors[i] === act;
      if (!on && !hot && proj.zk === 0) continue;
      const x = proj.sx(p[3 * i] ?? 0, p[3 * i + 1] ?? 0);
      const y = sy(f, p, i);
      const r = on ? (hot ? 8 : 6) : 3.5;
      ctx.globalAlpha = on || hot ? 1 : VERTICAL_DIM;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = on ? color : f.pal.routeCasing;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = on ? f.pal.routeCasing : color;
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}

const sy = (f: FrameState, p: Float64Array, i: number): number =>
  f.proj.sy(p[3 * i] ?? 0, p[3 * i + 1] ?? 0, p[3 * i + 2] ?? 0);
