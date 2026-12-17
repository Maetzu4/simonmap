// Drawing of the mapping overlay: plan image, footprint, draft areas, edges and nodes, the
// validation highlights (W001 orphans, W007 outside, W008/W009 level changes), calibration
// points with their residuals and the magnet guides. Dev only: clarity over micro-speed.
import { edgeKey } from '../core/index';
import type { NodeKind, Vec2 } from '../core/index';
import type { ToolView } from '../engine/index';
import { drawCalibration, drawGuides, label, square } from './draw-marks';
import { C } from './draw-palette';
import type { MappingSession } from './session';

const KIND_COLOR: Record<NodeKind, string> = {
  path: '#475569',
  door: '#0d9488',
  entrance: '#16a34a',
  reception: '#ca8a04',
  landing: '#7c3aed',
  anchor: '#2563eb',
};

const KIND_LETTER: Record<NodeKind, string> = {
  path: '',
  door: 'P',
  entrance: 'E',
  reception: 'R',
  landing: 'C',
  anchor: 'A',
};

export function drawMapping(v: ToolView, s: MappingSession): void {
  const w = s.work.value;
  if (!w) return;
  const ctx = v.ctx;
  const sx = (p: Vec2): number => {
    const q = s.toSite(p);
    return v.sx(q[0], q[1]);
  };
  const sy = (p: Vec2): number => {
    const q = s.toSite(p);
    return v.sy(q[0], q[1]);
  };
  const path = (pts: Vec2[], close: boolean): void => {
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(sx(p), sy(p)) : ctx.moveTo(sx(p), sy(p))));
    if (close) ctx.closePath();
  };
  const check = s.check.value;
  const sel = s.selection.value;

  drawPlanImage(v, s);

  // Footprint.
  ctx.setLineDash([6, 4]);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = C.ink;
  path(s.footprint, true);
  ctx.stroke();
  ctx.setLineDash([]);

  // Areas.
  const outsideAreas = new Set(check?.outsideAreas);
  for (const a of w.areas) {
    path(a.polygon, true);
    ctx.fillStyle = C.area;
    ctx.fill();
    const isSel = sel?.kind === 'area' && sel.id === a.id;
    ctx.lineWidth = isSel ? 3 : 1.5;
    ctx.strokeStyle = isSel ? C.sel : outsideAreas.has(a.id) ? C.outside : C.areaLine;
    ctx.stroke();
    if (isSel) for (const p of a.polygon) square(ctx, sx(p), sy(p), 5, C.sel);
  }
  // Area being drawn.
  const draft = s.areaPts.value;
  if (draft.length) {
    path(draft, false);
    ctx.setLineDash([4, 3]);
    ctx.lineWidth = 2;
    ctx.strokeStyle = C.sel;
    ctx.stroke();
    ctx.setLineDash([]);
    draft.forEach((p, i) => square(ctx, sx(p), sy(p), i === 0 ? 7 : 4, C.sel));
  }

  // Edges.
  const at = new Map(w.nodes.map((n) => [n.id, n.at]));
  const outE = new Set(check?.outsideEdges);
  const levelE = new Set([...(check?.stepsFlat ?? []), ...(check?.levelNoWay ?? [])]);
  for (const e of w.edges) {
    const a = at.get(e.a);
    const b = at.get(e.b);
    if (!a || !b) continue;
    const k = edgeKey(e.a, e.b);
    const isSel = sel?.kind === 'edge' && edgeKey(sel.a, sel.b) === k;
    ctx.beginPath();
    ctx.moveTo(sx(a), sy(a));
    ctx.lineTo(sx(b), sy(b));
    ctx.lineWidth = isSel ? 5 : 2.5;
    ctx.strokeStyle = isSel ? C.sel : outE.has(k) ? C.outside : levelE.has(k) ? C.level : C.edge;
    if (outE.has(k) || levelE.has(k)) ctx.setLineDash([6, 4]);
    ctx.stroke();
    ctx.setLineDash([]);
    if (e.steps) label(ctx, `${e.steps} esc.`, (sx(a) + sx(b)) / 2, (sy(a) + sy(b)) / 2 - 8);
  }

  // Nodes.
  const orphans = new Set(check?.orphans);
  const outN = new Set(check?.outsideNodes);
  const showIds = v.pxPerM >= 14;
  for (const n of w.nodes) {
    const x = sx(n.at);
    const y = sy(n.at);
    const isSel = (sel?.kind === 'node' && sel.id === n.id) || s.edgeFrom.value === n.id;
    if (orphans.has(n.id) || outN.has(n.id)) {
      ctx.beginPath();
      ctx.arc(x, y, 11, 0, Math.PI * 2);
      ctx.lineWidth = 3;
      ctx.strokeStyle = orphans.has(n.id) ? C.orphan : C.outside;
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(x, y, isSel ? 8 : 6, 0, Math.PI * 2);
    ctx.fillStyle = KIND_COLOR[n.kind];
    ctx.fill();
    ctx.lineWidth = isSel ? 3 : 1.5;
    ctx.strokeStyle = isSel ? C.sel : C.halo;
    ctx.stroke();
    const letter = KIND_LETTER[n.kind];
    if (letter) {
      ctx.fillStyle = C.halo;
      ctx.font = 'bold 9px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(letter, x, y + 0.5);
    }
    if (showIds || isSel) label(ctx, n.id.slice(n.id.lastIndexOf('.') + 1), x + 9, y - 10);
  }

  drawCalibration(v, s, sx, sy);
  drawGuides(v, s);
}

function drawPlanImage(v: ToolView, s: MappingSession): void {
  const img = s.image.value;
  const disp = s.display.value;
  const b = s.building;
  if (!img || !disp || !b) return;
  const r = (b.transform.rotationDeg * Math.PI) / 180;
  const c = Math.cos(r);
  const sn = Math.sin(r);
  const [ox, oy] = b.transform.origin;
  // image px → uv → BUILDING (display) → SITE (block transform); world transform applied first.
  const [a1, b1, c1, d1, e1, f1] = disp;
  const ax = a1 / img.width;
  const bx = b1 / img.height;
  const dx = d1 / img.width;
  const ex = e1 / img.height;
  v.applyWorld();
  v.ctx.transform(
    c * ax - sn * dx,
    sn * ax + c * dx,
    c * bx - sn * ex,
    sn * bx + c * ex,
    ox + c * c1 - sn * f1,
    oy + sn * c1 + c * f1,
  );
  v.ctx.globalAlpha = s.planOpacity.value;
  v.ctx.drawImage(img.source, 0, 0, img.width, img.height);
  v.ctx.globalAlpha = 1;
  v.applyScreen();
}
