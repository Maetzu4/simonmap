// Layers 5–6 of ARQUITECTURA §7.3: the route (active leg highlighted with moving dashes, legs on
// other floors dimmed) and the markers (origin, destination, nodes).
import { setScreen, type FrameState } from './frame';
import type { RouteGeometry, RouteLeg } from './route-geometry';

/** Preallocated dash patterns (setLineDash copies them; nothing is created per frame). */
const DASH = [2, 10];
const SOLID: number[] = [];
const OTHER_FLOOR_ALPHA = 0.28;
/** Arrive/assist marker pulse (§7.5): total length and period of each expanding ring. */
export const PULSE_MS = 2400;
export const PULSE_PERIOD_MS = 800;

export function drawRoute(f: FrameState, route: RouteGeometry | null, active: number): void {
  if (!route) return;
  const { ctx, pal } = f;
  const act = f.floor ? f.floor.index : -2;
  setScreen(f);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.setLineDash(SOLID);
  for (let i = 0; i < route.legs.length; i++) {
    const leg = route.legs[i];
    if (!leg || i === active) continue;
    strokeLeg(f, leg, act, pal.routeCasing, 7);
    strokeLeg(f, leg, act, pal.route, 4);
  }
  const leg = route.legs[active];
  if (leg) {
    strokeLeg(f, leg, act, pal.routeCasing, 11);
    strokeLeg(f, leg, act, pal.routeActive, 7);
    ctx.setLineDash(DASH);
    ctx.lineDashOffset = f.animateDash ? -(f.now / 45) % 12 : 0;
    strokeLeg(f, leg, act, pal.routeCasing, 3);
    ctx.setLineDash(SOLID);
  }
  ctx.globalAlpha = 1;
}

/** Strokes a leg segment by segment, dimming the parts that are not on the active floor. */
function strokeLeg(f: FrameState, leg: RouteLeg, act: number, color: string, width: number): void {
  const { ctx, proj } = f;
  const pts = leg.pts;
  const n = pts.length / 3;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  let alpha = -1;
  for (let j = 0; j + 1 < n; j++) {
    const fa = leg.floors[j] ?? -1;
    const fb = leg.floors[j + 1] ?? -1;
    const on = act === -2 || fa === act || fb === act;
    const a = on ? 1 : OTHER_FLOOR_ALPHA;
    if (a !== alpha) {
      if (alpha >= 0) ctx.stroke();
      ctx.globalAlpha = a;
      alpha = a;
      ctx.beginPath();
    }
    const x0 = pts[3 * j] ?? 0;
    const y0 = pts[3 * j + 1] ?? 0;
    const x1 = pts[3 * j + 3] ?? 0;
    const y1 = pts[3 * j + 4] ?? 0;
    ctx.moveTo(proj.sx(x0, y0), proj.sy(x0, y0, pts[3 * j + 2] ?? 0));
    ctx.lineTo(proj.sx(x1, y1), proj.sy(x1, y1, pts[3 * j + 5] ?? 0));
  }
  if (alpha >= 0) ctx.stroke();
}

export function drawMarkers(f: FrameState, route: RouteGeometry | null): void {
  const { ctx, pal, proj } = f;
  setScreen(f);
  const fl = f.floor;
  if (fl && (f.showNodes || (!f.low && proj.scale >= 9))) {
    const ns = fl.nodes;
    ctx.fillStyle = pal.node;
    ctx.beginPath();
    for (let i = 0; i < ns.length; i += 3) {
      const x = proj.sx(ns[i] ?? 0, ns[i + 1] ?? 0);
      const y = proj.sy(ns[i] ?? 0, ns[i + 1] ?? 0, ns[i + 2] ?? 0);
      ctx.moveTo(x + 2.5, y);
      ctx.arc(x, y, 2.5, 0, Math.PI * 2);
    }
    ctx.fill();
  }
  if (!route) return;
  const act = fl ? fl.index : -2;
  // Origin: hollow ring.
  ctx.globalAlpha =
    act === -2 || route.fromFloor === act || route.fromFloor === -1 ? 1 : OTHER_FLOOR_ALPHA;
  const o = route.from;
  const ox = proj.sx(o[0] ?? 0, o[1] ?? 0);
  const oy = proj.sy(o[0] ?? 0, o[1] ?? 0, o[2] ?? 0);
  ctx.beginPath();
  ctx.arc(ox, oy, 8, 0, Math.PI * 2);
  ctx.fillStyle = pal.routeCasing;
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = pal.label;
  ctx.stroke();
  // Destination: pin.
  ctx.globalAlpha =
    act === -2 || route.toFloor === act || route.toFloor === -1 ? 1 : OTHER_FLOOR_ALPHA;
  const d = route.to;
  const dx = proj.sx(d[0] ?? 0, d[1] ?? 0);
  const dy = proj.sy(d[0] ?? 0, d[1] ?? 0, d[2] ?? 0);
  ctx.beginPath();
  ctx.moveTo(dx, dy);
  ctx.lineTo(dx - 8, dy - 14);
  ctx.arc(dx, dy - 20, 10, Math.PI * 0.8, Math.PI * 0.2);
  ctx.closePath();
  ctx.fillStyle = pal.routeActive;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = pal.routeCasing;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(dx, dy - 20, 4, 0, Math.PI * 2);
  ctx.fillStyle = pal.routeCasing;
  ctx.fill();
  ctx.globalAlpha = 1;
  drawPulse(f);
}

/** True while the marker pulse still animates (the renderer keeps requesting frames). */
export function pulsing(f: FrameState): boolean {
  return f.animateDash && f.now - f.pulseStart < PULSE_MS;
}

/**
 * Pulse on the destination or the assistance point: two expanding rings for PULSE_MS, then a
 * steady ring. With prefers-reduced-motion only the steady ring is drawn.
 */
function drawPulse(f: FrameState): void {
  if (f.pulseStart === -Infinity) return;
  const { ctx, pal, proj } = f;
  const x = proj.sx(f.pulseX, f.pulseY);
  const y = proj.sy(f.pulseX, f.pulseY, f.pulseZ);
  const color = f.pulseAssist ? pal.assist : pal.routeActive;
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  if (f.pulseAssist) {
    ctx.beginPath();
    ctx.arc(x, y, 7, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = pal.routeCasing;
    ctx.stroke();
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
  }
  const age = f.now - f.pulseStart;
  if (age >= 0 && pulsing(f)) {
    for (let k = 0; k < 2; k++) {
      const phase = (age / PULSE_PERIOD_MS + k * 0.5) % 1;
      ctx.globalAlpha = 0.85 * (1 - phase);
      ctx.beginPath();
      ctx.arc(x, y, 10 + 28 * phase, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else {
    ctx.globalAlpha = 0.8;
    ctx.beginPath();
    ctx.arc(x, y, 16, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}
