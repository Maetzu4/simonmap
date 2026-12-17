// Per-frame drawing context shared by the layers. One mutable object, reused every frame.
import { Projection } from '../camera/projection';
import { LIGHT_PALETTE, type Palette } from './palette';
import type { SceneBuilding, SceneFloor } from './scene';

export interface FrameState {
  ctx: CanvasRenderingContext2D;
  proj: Projection;
  dpr: number;
  pal: Palette;
  /** Active floor (null = outdoor overview). */
  floor: SceneFloor | null;
  building: SceneBuilding | null;
  /** Reduced quality while gestures or animations run (§7.7). */
  low: boolean;
  /** Frame timestamp (ms). */
  now: number;
  highlightPoi: string | null;
  selectedArea: string | null;
  /** Dash animation enabled (false with prefers-reduced-motion). */
  animateDash: boolean;
  /** Show every graph node (dev mode). */
  showNodes: boolean;
  /** A map tool draws the active floor's content itself: only the slab is painted. */
  bare: boolean;
  /** The active leg goes through a sunken sector (tunnel): the active block turns translucent. */
  xray: boolean;
  /** Link leg (§7.5): the other block and its floor, drawn semi-active with the active one. */
  semiBuilding: SceneBuilding | null;
  semiFloor: SceneFloor | null;
  /** Connector of the active vertical leg and link of the active link leg (−1 = none). */
  activeConnector: string | null;
  activeLink: number;
  /** Street crossing of the active `cross` leg (index in scene.urban.crossings, −1 = none). */
  activeCrossing: number;
  /**
   * How "indoor" the view is, 0 … 1: 1 with an active floor, 0 outdoors. Exit and enter legs
   * ramp it, cross-fading the active block between its floor stack and its prism (§7.5).
   */
  indoor: number;
  /** Marker pulse of arrive/assist legs: start time (−Infinity = none) and point. */
  pulseStart: number;
  pulseX: number;
  pulseY: number;
  pulseZ: number;
  pulseAssist: boolean;
  /** User position (D-39): SITE metres on the ground, accuracy radius, stale = grey. */
  userOn: boolean;
  userX: number;
  userY: number;
  userAccuracyM: number;
  userStale: boolean;
  /** Tests only: when not null, each layer pushes its name here, in paint order. */
  trace: string[] | null;
}

export function createFrameState(ctx: CanvasRenderingContext2D): FrameState {
  return {
    ctx,
    proj: new Projection(),
    dpr: 1,
    pal: LIGHT_PALETTE,
    floor: null,
    building: null,
    low: false,
    now: 0,
    highlightPoi: null,
    selectedArea: null,
    animateDash: true,
    showNodes: false,
    bare: false,
    xray: false,
    semiBuilding: null,
    semiFloor: null,
    activeConnector: null,
    activeLink: -1,
    activeCrossing: -1,
    indoor: 0,
    pulseStart: -Infinity,
    pulseX: 0,
    pulseY: 0,
    pulseZ: 0,
    pulseAssist: false,
    userOn: false,
    userX: 0,
    userY: 0,
    userAccuracyM: 0,
    userStale: false,
    trace: null,
  };
}

/** Maps SITE metres on the plane at elevation z straight to device pixels. */
export function setWorld(f: FrameState, z: number): void {
  const p = f.proj;
  const k = f.dpr;
  f.ctx.setTransform(p.a * k, p.b * k, p.c * k, p.d * k, p.e * k, (p.f + p.offsetOf(z)) * k);
}

/** CSS pixels → device pixels (line widths and text stay upright and crisp). */
export function setScreen(f: FrameState): void {
  f.ctx.setTransform(f.dpr, 0, 0, f.dpr, 0, 0);
}

/** Adds a closed polygon (flat x, y array) to the current path, in the current transform. */
export function tracePolygon(ctx: CanvasRenderingContext2D, pts: Float64Array): void {
  const n = pts.length;
  if (n < 6) return;
  ctx.moveTo(pts[0] ?? 0, pts[1] ?? 0);
  for (let i = 2; i < n; i += 2) ctx.lineTo(pts[i] ?? 0, pts[i + 1] ?? 0);
  ctx.closePath();
}
