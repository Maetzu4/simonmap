// Leg → camera preset (ARQUITECTURA §7.5). Pure: planLeg() decides the floor, the framing, the
// azimuth, the path (van Wijk or not), the plane/floor transition and the marks of each leg.
//
// | walk     | frames the leg; floor of the leg; keeps the azimuth                          |
// | vertical | zoom to the connector; floorSpread 1 → 1.8 → 1; floor switches at mid-way    |
// | link     | frames both ends; both blocks semi-active                                    |
// | exit     | van Wijk out to the site view; azimuth → North; stack fades into its prism   |
// | outdoor  | urban view, North up; frames the leg                                         |
// | cross    | urban view, North up; frames the crossing and highlights it                  |
// | enter    | van Wijk in to the block; azimuth → its defaultAzimuth; the stack is revealed |
// | arrive / assist | zoom to the POI or the assistance point; the marker pulses             |
import type { Bounds } from '../camera/ops';
import { ZOOM_MAX } from '../camera/state';
import type { RouteLeg } from '../layers/route-geometry';
import type { Scene } from '../layers/scene';
import { FADE_ANY, FADE_IN, FADE_OUT, SWITCH_AT } from './transition';

/** floorSpread at the middle of a vertical transition (1.0 → 1.8 → 1.0). */
export const SPREAD_PEAK = 1.8;
/** Smaller pulse while entering a block: its floors open up as it is revealed. */
export const ENTER_SPREAD_PEAK = 1.4;
/** Duration of a vertical transition, so the pulse can be followed. */
export const VERTICAL_MS = 1200;
/** Exit and enter legs last at least this long, so the cross-fade can be followed. */
export const EXIT_ENTER_MIN_MS = 1000;
/** Minimum box (metres) framed around each kind of leg. */
export const LEG_MIN_SIZE_M = 18;
export const CONNECTOR_MIN_SIZE_M = 12;
export const EXIT_MIN_SIZE_M = 80;
export const OUTDOOR_MIN_SIZE_M = 45;
export const CROSS_MIN_SIZE_M = 55;
export const ENTER_MIN_SIZE_M = 32;
export const ARRIVE_SIZE_M = 10;
/** Closest zoom of each preset (log2 px/m). */
export const ZOOM_MAX_LEG = ZOOM_MAX - 2;
export const ZOOM_MAX_ARRIVE = ZOOM_MAX - 1.5;
export const NORTH = 0;

export type PathMode = 'auto' | 'force' | 'off';

export interface LegPlan {
  /** Floor shown when the animation starts (null = outdoor view). */
  floorId: string | null;
  /** Floor switched to at mid-animation (vertical legs), else null. */
  switchToFloorId: string | null;
  /** Exit legs: the view switches to outdoors when the animation ends. */
  switchOutdoors: boolean;
  switchAt: number;
  /** Indoor weight at the end of the leg (0 = outdoors) and its cross-fade window. */
  indoorEnd: number;
  fade: readonly [number, number];
  /** Other end of a link leg, drawn semi-active. */
  semiFloorId: string | null;
  frame: Bounds;
  zoomMax: number;
  /** Target azimuth; null = keep (or the block's default when the block changes). */
  azimuth: number | null;
  path: PathMode;
  spreadPeak: number;
  durationMs: number | undefined;
  minDurationMs: number | undefined;
  /** The active block turns translucent (leg through the tunnel). */
  xray: boolean;
  connectorId: string | null;
  link: number;
  /** Street crossing highlighted (index in scene.urban.crossings, −1 = none). */
  crossing: number;
  /** Arrive/assist: the marker that pulses (x, y, z), or null. */
  pulse: { x: number; y: number; z: number; assist: boolean } | null;
}

/** Square-ish box around `b` with sides of at least `min` metres. */
export function grow(b: Bounds, min: number): Bounds {
  const cx = (b.minX + b.maxX) / 2;
  const cy = (b.minY + b.maxY) / 2;
  const hw = Math.max(min, b.maxX - b.minX) / 2;
  const hh = Math.max(min, b.maxY - b.minY) / 2;
  return { minX: cx - hw, minY: cy - hh, maxX: cx + hw, maxY: cy + hh };
}

export function union(a: Bounds, b: Bounds | undefined): Bounds {
  if (!b) return { ...a };
  return {
    minX: Math.min(a.minX, b.minX),
    minY: Math.min(a.minY, b.minY),
    maxX: Math.max(a.maxX, b.maxX),
    maxY: Math.max(a.maxY, b.maxY),
  };
}

function base(leg: RouteLeg): LegPlan {
  return {
    floorId: leg.viewFloorId,
    switchToFloorId: null,
    switchOutdoors: false,
    switchAt: SWITCH_AT,
    indoorEnd: leg.viewFloorId ? 1 : 0,
    fade: FADE_ANY,
    semiFloorId: null,
    frame: grow(leg.bbox, LEG_MIN_SIZE_M),
    zoomMax: ZOOM_MAX_LEG,
    azimuth: null,
    path: 'auto',
    spreadPeak: 0,
    durationMs: undefined,
    minDurationMs: undefined,
    xray: leg.sunken,
    connectorId: leg.connectorId,
    link: leg.link,
    crossing: -1,
    pulse: null,
  };
}

/** Building that holds a floor (for the exit and enter framings). */
function blockOf(scene: Scene, floorId: string | null) {
  const fl = floorId ? scene.floors.get(floorId) : undefined;
  return fl ? scene.buildingById.get(fl.buildingId) : undefined;
}

export function planLeg(leg: RouteLeg, scene: Scene): LegPlan {
  const p = base(leg);
  switch (leg.kind) {
    case 'vertical': {
      if (leg.fromFloorId === leg.toFloorId) break;
      p.floorId = leg.fromFloorId;
      p.switchToFloorId = leg.toFloorId;
      p.frame = grow(leg.bbox, CONNECTOR_MIN_SIZE_M);
      p.spreadPeak = SPREAD_PEAK;
      p.durationMs = VERTICAL_MS;
      p.path = 'off';
      break;
    }
    case 'link': {
      const l = scene.links[leg.link];
      const from = leg.fromFloorId;
      let semi = l ? (l.floorIdA === from ? l.floorIdB : l.floorIdA) : leg.toFloorId;
      if (semi === from) semi = null;
      p.floorId = from;
      p.semiFloorId = semi;
      break;
    }
    case 'exit': {
      p.floorId = leg.fromFloorId;
      p.switchOutdoors = true;
      p.switchAt = 1;
      p.indoorEnd = 0;
      p.fade = FADE_OUT;
      p.frame = grow(union(leg.bbox, blockOf(scene, leg.fromFloorId)?.bounds), EXIT_MIN_SIZE_M);
      p.azimuth = NORTH;
      p.path = 'force';
      p.minDurationMs = EXIT_ENTER_MIN_MS;
      p.xray = false;
      break;
    }
    case 'outdoor':
    case 'cross': {
      p.floorId = null;
      p.indoorEnd = 0;
      p.azimuth = NORTH;
      p.xray = false;
      p.frame = grow(leg.bbox, OUTDOOR_MIN_SIZE_M);
      if (leg.kind === 'cross') {
        p.crossing = leg.crossing;
        const c = scene.urban.crossings[leg.crossing];
        p.frame = grow(union(leg.bbox, c?.bounds), CROSS_MIN_SIZE_M);
      }
      break;
    }
    case 'enter': {
      const floorId = leg.viewFloorId ?? leg.toFloorId;
      const b = blockOf(scene, floorId);
      p.floorId = floorId;
      p.indoorEnd = 1;
      p.fade = FADE_IN;
      p.frame = grow(union(leg.bbox, b?.bounds), ENTER_MIN_SIZE_M);
      p.azimuth = b?.defaultAzimuth ?? null;
      p.path = 'force';
      p.spreadPeak = ENTER_SPREAD_PEAK;
      p.minDurationMs = EXIT_ENTER_MIN_MS;
      break;
    }
    case 'arrive':
    case 'assist': {
      const n = leg.pts.length;
      const x = leg.pts[n - 3] ?? (leg.bbox.minX + leg.bbox.maxX) / 2;
      const y = leg.pts[n - 2] ?? (leg.bbox.minY + leg.bbox.maxY) / 2;
      const z = leg.pts[n - 1] ?? 0;
      p.frame = grow({ minX: x, minY: y, maxX: x, maxY: y }, ARRIVE_SIZE_M);
      p.zoomMax = ZOOM_MAX_ARRIVE;
      p.pulse = { x, y, z, assist: leg.kind === 'assist' };
      break;
    }
    default:
      break;
  }
  return p;
}
