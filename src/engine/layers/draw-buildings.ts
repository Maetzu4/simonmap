// Layers 1–2 of ARQUITECTURA §7.3: street graph and inactive blocks as simplified prisms
// (sorted by projected depth). The active block's floor stack is in draw-stack.ts.
import { setScreen, setWorld, tracePolygon, type FrameState } from './frame';
import type { Scene, SceneBuilding } from './scene';

const ORDER = new Int32Array(64);
const DEPTH = new Float64Array(64);

export function drawStreets(f: FrameState, scene: Scene): void {
  const s = scene.streets;
  if (s.length === 0) return;
  const { ctx } = f;
  setWorld(f, 0);
  ctx.beginPath();
  for (let i = 0; i < s.length; i += 4) {
    ctx.moveTo(s[i] ?? 0, s[i + 1] ?? 0);
    ctx.lineTo(s[i + 2] ?? 0, s[i + 3] ?? 0);
  }
  setScreen(f);
  ctx.strokeStyle = f.pal.street;
  ctx.lineWidth = Math.max(2, Math.min(10, f.proj.scale * 2.5));
  ctx.lineCap = 'round';
  ctx.stroke();
}

/** Every building except the active (and semi-active) one, back to front. */
export function drawInactiveBuildings(f: FrameState, scene: Scene): void {
  const list = scene.buildings;
  const n = Math.min(list.length, ORDER.length);
  const p = f.proj;
  for (let i = 0; i < n; i++) {
    const b = list[i];
    ORDER[i] = i;
    DEPTH[i] = b
      ? p.sy((b.bounds.minX + b.bounds.maxX) / 2, (b.bounds.minY + b.bounds.maxY) / 2)
      : 0;
  }
  // Insertion sort by screen y (far = smaller y first); no allocation.
  for (let i = 1; i < n; i++) {
    const o = ORDER[i] ?? 0;
    const d = DEPTH[o] ?? 0;
    let j = i - 1;
    while (j >= 0 && (DEPTH[ORDER[j] ?? 0] ?? 0) > d) {
      ORDER[j + 1] = ORDER[j] ?? 0;
      j--;
    }
    ORDER[j + 1] = o;
  }
  for (let i = 0; i < n; i++) {
    const b = list[ORDER[i] ?? 0];
    if (!b || b === f.building || b === f.semiBuilding) continue;
    drawPrism(f, b, b.topZ + 3, f.floor ? 0.55 : 1);
  }
}

/** Footprint at the ground, roof at `roofZ` and the vertical corner edges. */
function drawPrism(f: FrameState, b: SceneBuilding, roofZ: number, alpha: number): void {
  const { ctx, pal } = f;
  const pts = b.footprint;
  ctx.globalAlpha = alpha;
  setWorld(f, b.groundZ);
  ctx.beginPath();
  tracePolygon(ctx, pts);
  setScreen(f);
  ctx.fillStyle = pal.ground;
  ctx.fill();
  if (f.proj.zk !== 0) {
    ctx.beginPath();
    const p = f.proj;
    for (let i = 0; i < pts.length; i += 2) {
      const x = pts[i] ?? 0;
      const y = pts[i + 1] ?? 0;
      ctx.moveTo(p.sx(x, y), p.sy(x, y, b.groundZ));
      ctx.lineTo(p.sx(x, y), p.sy(x, y, roofZ));
    }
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
