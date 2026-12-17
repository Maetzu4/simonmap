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
 * Links in two passes so they do not paint over the floor stack: `over` = links that touch the
 * active floor (opaque, after the stack) and `under` = the dimmed rest (before the stack, so
 * a ground-level walkway stays below an upper active floor).
 */
export function drawLinks(f: FrameState, scene: Scene, over: boolean): void {
  const links = scene.links;
  if (links.length === 0) return;
  const { ctx, pal, proj } = f;
  const act = f.floor ? f.floor.index : -2;
  const w = Math.max(3, Math.min(48, proj.scale * 2.4));
  setScreen(f);
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'round';
  for (let i = 0; i < links.length; i++) {
    const l = links[i];
    if (!l) continue;
    const a = i === f.activeLink ? 1 : linkAlpha(l, act);
    const under = a === VERTICAL_DIM;
    if (under === over) continue;
    ctx.globalAlpha = a;
    traceLink(f, l);
    ctx.strokeStyle = pal.buildingLine;
    ctx.lineWidth = w + 2;
    ctx.stroke();
    ctx.strokeStyle = pal.link;
    ctx.lineWidth = w;
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function traceLink(f: FrameState, l: SceneLink): void {
  const { ctx, proj } = f;
  const p = l.pts;
  ctx.beginPath();
  for (let j = 0; j < p.length; j += 3) {
    const x = proj.sx(p[j] ?? 0, p[j + 1] ?? 0);
    const y = proj.sy(p[j] ?? 0, p[j + 1] ?? 0, p[j + 2] ?? 0);
    if (j === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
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
