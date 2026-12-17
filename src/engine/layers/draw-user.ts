// "You are here" (D-39): the user's position on the ground plane with its accuracy halo. The
// halo is a circle of `accuracyM` metres traced in world space (so it tilts and scales with the
// plan) and filled in screen space; the dot keeps a fixed size. A fix older than the freshness
// limit is drawn grey (signal lost). Nothing is allocated per frame.
import { setScreen, setWorld, type FrameState } from './frame';

/** Dot radius and casing, CSS pixels. */
export const USER_DOT_PX = 7;
const CASING_PX = 2.5;
/** The halo is never drawn smaller than the dot (a 3 m fix zoomed out). */
const MIN_HALO_PX = USER_DOT_PX + 4;

/** Stores the user mark (or none) in the frame state; nothing is allocated. */
export function setUserMark(
  f: FrameState,
  m: { x: number; y: number; accuracyM: number; stale: boolean } | null,
): void {
  f.userOn = m !== null;
  if (!m) return;
  f.userX = m.x;
  f.userY = m.y;
  f.userAccuracyM = m.accuracyM;
  f.userStale = m.stale;
}

export function drawUser(f: FrameState): void {
  if (!f.userOn) return;
  const { ctx, pal, proj } = f;
  const color = f.userStale ? pal.userStale : pal.user;
  const x = proj.sx(f.userX, f.userY);
  const y = proj.sy(f.userX, f.userY, 0);

  // Halo: world-space circle on the ground (an ellipse once projected).
  setWorld(f, 0);
  ctx.beginPath();
  ctx.arc(f.userX, f.userY, Math.max(f.userAccuracyM, MIN_HALO_PX / proj.scale), 0, Math.PI * 2);
  setScreen(f);
  ctx.globalAlpha = 0.18;
  ctx.fillStyle = color;
  ctx.fill();
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = color;
  ctx.stroke();

  // Dot with a casing so it reads on any floor colour.
  ctx.globalAlpha = 1;
  ctx.beginPath();
  ctx.arc(x, y, USER_DOT_PX, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.lineWidth = CASING_PX;
  ctx.strokeStyle = pal.routeCasing;
  ctx.stroke();
}
