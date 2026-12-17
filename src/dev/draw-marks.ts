// Overlay marks: calibration points with their residuals, magnet guides, squares and labels.
import { applyAffine } from '../core/index';
import type { Vec2 } from '../core/index';
import type { ToolView } from '../engine/index';
import { C } from './draw-palette';
import type { MappingSession } from './session';

export function drawCalibration(
  v: ToolView,
  s: MappingSession,
  sx: (p: Vec2) => number,
  sy: (p: Vec2) => number,
): void {
  const ctx = v.ctx;
  const disp = s.display.value;
  const sel = s.selection.value;
  const res = s.calib.value.residuals;
  s.calibPoints.value.forEach((p, i) => {
    const onImage = disp ? applyAffine(disp, p.uv) : p.m;
    const x = sx(onImage);
    const y = sy(onImage);
    const mx = sx(p.m);
    const my = sy(p.m);
    ctx.strokeStyle = C.calib;
    ctx.lineWidth = sel?.kind === 'calib' && sel.index === i ? 3 : 2;
    ctx.beginPath();
    ctx.moveTo(x - 7, y);
    ctx.lineTo(x + 7, y);
    ctx.moveTo(x, y - 7);
    ctx.lineTo(x, y + 7);
    ctx.stroke();
    if (Math.hypot(mx - x, my - y) > 1) {
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(mx, my);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(mx, my, 4, 0, Math.PI * 2);
      ctx.stroke();
    }
    const r = res[i] ?? 0;
    label(
      ctx,
      `${i + 1}${r > 0.005 ? ` · ${r.toFixed(2).replace('.', ',')} m` : ''}`,
      x + 9,
      y + 12,
    );
  });
}

export function drawGuides(v: ToolView, s: MappingSession): void {
  const g = s.guides.value;
  if (g.x === null && g.y === null) return;
  const ctx = v.ctx;
  const far = 2000;
  ctx.setLineDash([5, 4]);
  ctx.lineWidth = 1;
  ctx.strokeStyle = C.guide;
  ctx.beginPath();
  if (g.x !== null) {
    const [a, b] = [s.toSite([g.x, -far]), s.toSite([g.x, far])];
    ctx.moveTo(v.sx(a[0], a[1]), v.sy(a[0], a[1]));
    ctx.lineTo(v.sx(b[0], b[1]), v.sy(b[0], b[1]));
  }
  if (g.y !== null) {
    const [a, b] = [s.toSite([-far, g.y]), s.toSite([far, g.y])];
    ctx.moveTo(v.sx(a[0], a[1]), v.sy(a[0], a[1]));
    ctx.lineTo(v.sx(b[0], b[1]), v.sy(b[0], b[1]));
  }
  ctx.stroke();
  ctx.setLineDash([]);
}

export function square(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  h: number,
  color: string,
): void {
  ctx.fillStyle = C.halo;
  ctx.fillRect(x - h - 1, y - h - 1, 2 * h + 2, 2 * h + 2);
  ctx.fillStyle = color;
  ctx.fillRect(x - h, y - h, 2 * h, 2 * h);
}

export function label(ctx: CanvasRenderingContext2D, text: string, x: number, y: number): void {
  ctx.font = '600 11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 3;
  ctx.strokeStyle = C.halo;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = C.ink;
  ctx.fillText(text, x, y);
}
