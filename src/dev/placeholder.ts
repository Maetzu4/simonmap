// Placeholder "plan" (ARQUITECTURA §12 · 2): the floor's areas and a 1 m grid rendered into an
// offscreen canvas, to practise the calibration before the real plans arrive. North up.
import type { FloorFile, Vec2 } from '../core/index';
import { boxOf } from './model/calibration';
import type { PlanImage } from './session';

const PX_PER_M = 16;
const MAX_PX = 1024;

export function placeholderImage(floor: FloorFile, footprint: Vec2[]): PlanImage | null {
  const box = boxOf(footprint.length ? footprint : floor.areas.flatMap((a) => a.polygon));
  const wM = box.maxX - box.minX;
  const hM = box.maxY - box.minY;
  if (!(wM > 0 && hM > 0)) return null;
  const k = Math.min(PX_PER_M, MAX_PX / Math.max(wM, hM));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(wM * k));
  canvas.height = Math.max(1, Math.round(hM * k));
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const px = (p: Vec2): [number, number] => [(p[0] - box.minX) * k, (box.maxY - p[1]) * k];
  ctx.fillStyle = '#fdfaf3';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = '#e7dfcf';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = Math.ceil(box.minX); x <= box.maxX; x++) {
    ctx.moveTo((x - box.minX) * k, 0);
    ctx.lineTo((x - box.minX) * k, canvas.height);
  }
  for (let y = Math.ceil(box.minY); y <= box.maxY; y++) {
    ctx.moveTo(0, (box.maxY - y) * k);
    ctx.lineTo(canvas.width, (box.maxY - y) * k);
  }
  ctx.stroke();
  const poly = (pts: Vec2[]): void => {
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(...px(p)) : ctx.moveTo(...px(p))));
    ctx.closePath();
  };
  ctx.strokeStyle = '#3f3a33';
  ctx.lineWidth = 3;
  poly(footprint);
  ctx.stroke();
  ctx.lineWidth = 1.5;
  for (const a of floor.areas) {
    poly(a.polygon);
    ctx.fillStyle = a.kind === 'corridor' ? '#efe7d6' : '#f7f1e4';
    ctx.fill();
    ctx.stroke();
  }
  return {
    source: canvas,
    width: canvas.width,
    height: canvas.height,
    name: 'placeholder',
    placeholder: true,
  };
}

/** Decodes a user-chosen plan file (SVG, PNG, WebP, JPEG). */
export async function imageFromFile(file: Blob, name: string): Promise<PlanImage> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    const width = img.naturalWidth || 1024;
    const height = img.naturalHeight || 1024;
    return { source: img, width, height, name, placeholder: false, blob: file };
  } finally {
    // The decoded <img> keeps its pixels; the URL is released a bit later (SVG redraws).
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }
}
