// Urban scene (ARQUITECTURA §7.3, layer 1): the basemap of assets/urban/basemap.json (sites,
// carriageways, sidewalks, plazas, green areas) plus the street crossings of the exterior
// graph, precomputed once in SITE metres as flat typed arrays. The basemap arrives as `unknown`
// (the app imports the JSON) and is parsed defensively: invalid features are skipped, so a bad
// asset degrades to "no basemap" instead of breaking the map. `pnpm validate` checks it.
import type { CrossingKind, DatasetIndex } from '../../core/index';
import type { Bounds } from '../camera/ops';
import { centroid, insidePolygon } from './polygon';
import { makeLabel, type SceneLabel } from './scene-label';

export type UrbanKind = 'site' | 'street' | 'sidewalk' | 'green' | 'plaza';

export interface BasemapFeature {
  kind: UrbanKind;
  id: string | null;
  name: string | null;
  /** Closed ring without the repeated last point: x0, y0, x1, y1, … (SITE metres). */
  ring: Float64Array;
}

/** Crossing band width (metres): the painted strip across the carriageway. */
export const CROSSING_WIDTH_M = 4;
/** Zebra bars: 0.5 m of paint every 1 m along the walking direction. */
const BAR_M = 0.5;
const BAR_STEP_M = 1;

export interface UrbanCrossing {
  kind: CrossingKind;
  /** true = ramps at both ends, false = no ramps, null = not verified (ESQUEMA §5.3). */
  curbRamps: boolean | null;
  nodeA: string;
  nodeB: string;
  /** Ends of the graph edge (on the sidewalks), where the ramp warnings go. */
  ends: Float64Array;
  /** Painted band over the carriageway: 4 corners (x, y). */
  band: Float64Array;
  /** Zebra bars, 4 corners each (empty for the other kinds). */
  bars: Float64Array;
  bounds: Bounds;
}

export interface StreetLabel {
  label: SceneLabel;
  /** Axis of the carriageway; the label slides along it to stay in view. */
  axis: Float64Array;
}

export interface UrbanScene {
  sites: Float64Array[];
  streets: Float64Array[];
  sidewalks: Float64Array[];
  greens: Float64Array[];
  plazas: Float64Array[];
  crossings: UrbanCrossing[];
  siteLabels: SceneLabel[];
  streetLabels: StreetLabel[];
}

/** Site labels sit this far inside the southern edge of the site outline. */
const SITE_LABEL_INSET_M = 14;

const KINDS: readonly UrbanKind[] = ['site', 'street', 'sidewalk', 'green', 'plaza'];

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Reads the basemap JSON (a GeoJSON-like FeatureCollection in SITE metres). */
export function parseBasemap(json: unknown): BasemapFeature[] {
  if (!isRecord(json) || !Array.isArray(json.features)) return [];
  const out: BasemapFeature[] = [];
  for (const f of json.features) {
    if (!isRecord(f)) continue;
    const props = f.properties;
    const geom = f.geometry;
    if (!isRecord(props) || !isRecord(geom)) continue;
    const kind = KINDS.find((k) => k === props.kind);
    const coords = geom.coordinates;
    if (!kind || geom.type !== 'Polygon' || !Array.isArray(coords)) continue;
    const ring: unknown = coords[0];
    if (!Array.isArray(ring)) continue;
    const pts: number[] = [];
    for (const p of ring) {
      if (Array.isArray(p) && isNum(p[0]) && isNum(p[1])) pts.push(p[0], p[1]);
    }
    const n = pts.length;
    if (n >= 4 && pts[0] === pts[n - 2] && pts[1] === pts[n - 1]) pts.length = n - 2;
    if (pts.length < 6) continue;
    const id = typeof props.id === 'string' ? props.id : null;
    const name = typeof props.name === 'string' ? props.name : null;
    out.push({ kind, id, name, ring: Float64Array.from(pts) });
  }
  return out;
}

export function buildUrban(index: DatasetIndex, features: BasemapFeature[]): UrbanScene {
  const of = (k: UrbanKind): Float64Array[] =>
    features.filter((f) => f.kind === k).map((f) => f.ring);
  const streets = of('street');
  const siteLabels: SceneLabel[] = [];
  const streetLabels: StreetLabel[] = [];
  for (const f of features) {
    if (f.kind === 'site' && f.id) {
      // Near the south edge, not at the centroid: the blocks' own labels sit in the middle.
      const site = index.sites.get(f.id);
      const [x] = centroid(f.ring);
      const y = ringMinY(f.ring) + SITE_LABEL_INSET_M;
      if (site) siteLabels.push(makeLabel(site.shortName, site.name, x, y, 0, 0, null));
    }
    if (f.kind === 'street' && f.name) {
      const axis = streetAxis(f.ring);
      const label = makeLabel(f.name, f.name, axis[0] ?? 0, axis[1] ?? 0, 0, 4, null);
      streetLabels.push({ label, axis });
    }
  }
  return {
    sites: of('site'),
    streets,
    sidewalks: of('sidewalk'),
    greens: of('green'),
    plazas: of('plaza'),
    crossings: buildCrossings(index, streets),
    siteLabels,
    streetLabels,
  };
}

function ringMinY(ring: Float64Array): number {
  let m = Infinity;
  for (let i = 1; i < ring.length; i += 2) m = Math.min(m, ring[i] ?? Infinity);
  return m;
}

/** Long axis of a carriageway ring (its bounding box), as x0, y0, x1, y1. */
function streetAxis(ring: Float64Array): Float64Array {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < ring.length; i += 2) {
    const x = ring[i] ?? 0;
    const y = ring[i + 1] ?? 0;
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  }
  const my = (minY + maxY) / 2;
  const mx = (minX + maxX) / 2;
  return maxX - minX >= maxY - minY
    ? Float64Array.of(minX, my, maxX, my)
    : Float64Array.of(mx, minY, mx, maxY);
}

function buildCrossings(index: DatasetIndex, streets: Float64Array[]): UrbanCrossing[] {
  const seen = new Set<string>();
  const out: UrbanCrossing[] = [];
  for (const e of index.dataset.edges) {
    if (e.kind !== 'crossing' || !e.crossing) continue;
    const key = e.a < e.b ? `${e.a}|${e.b}` : `${e.b}|${e.a}`;
    const a = index.nodes.get(e.a);
    const b = index.nodes.get(e.b);
    if (seen.has(key) || !a || !b) continue;
    seen.add(key);
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len < 0.5) continue;
    const dx = (b.x - a.x) / len;
    const dy = (b.y - a.y) / len;
    const [t0, t1] = clipToStreets(a.x, a.y, dx, dy, len, streets);
    const h = CROSSING_WIDTH_M / 2;
    const nx = -dy * h;
    const ny = dx * h;
    const p0x = a.x + dx * t0;
    const p0y = a.y + dy * t0;
    const p1x = a.x + dx * t1;
    const p1y = a.y + dy * t1;
    const band = Float64Array.of(
      p0x + nx,
      p0y + ny,
      p1x + nx,
      p1y + ny,
      p1x - nx,
      p1y - ny,
      p0x - nx,
      p0y - ny,
    );
    const bars: number[] = [];
    if (e.crossing === 'zebra') {
      for (let s = t0 + 0.25; s + BAR_M <= t1; s += BAR_STEP_M) {
        const sx = a.x + dx * s;
        const sy = a.y + dy * s;
        const ex = sx + dx * BAR_M;
        const ey = sy + dy * BAR_M;
        bars.push(sx + nx, sy + ny, ex + nx, ey + ny, ex - nx, ey - ny, sx - nx, sy - ny);
      }
    }
    out.push({
      kind: e.crossing,
      curbRamps: e.curbRamps ?? null,
      nodeA: e.a,
      nodeB: e.b,
      ends: Float64Array.of(a.x, a.y, b.x, b.y),
      band,
      bars: Float64Array.from(bars),
      bounds: {
        minX: Math.min(a.x, b.x) - h,
        minY: Math.min(a.y, b.y) - h,
        maxX: Math.max(a.x, b.x) + h,
        maxY: Math.max(a.y, b.y) + h,
      },
    });
  }
  return out;
}

/** Part of the segment (metres from its start) that lies on a carriageway; all if none. */
function clipToStreets(
  x: number,
  y: number,
  dx: number,
  dy: number,
  len: number,
  streets: Float64Array[],
): [number, number] {
  let t0 = -1;
  let t1 = -1;
  for (let s = 0; s <= len; s += 0.25) {
    const px = x + dx * s;
    const py = y + dy * s;
    if (!streets.some((r) => insidePolygon(r, px, py))) continue;
    if (t0 < 0) t0 = s;
    t1 = s;
  }
  return t0 < 0 || t1 - t0 < 1 ? [0, len] : [t0, t1];
}
