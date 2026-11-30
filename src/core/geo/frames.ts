// Reference frames (ESQUEMA_DATOS.md §2). Pure math, no DOM.
import type { Vec2 } from '../dataset/source-types';

export interface BuildingTransform {
  origin: Vec2;
  rotationDeg: number; // counter-clockwise from +x (East)
}

const round2 = (v: number): number => Math.round(v * 100) / 100;

/** BUILDING metres → SITE metres. */
export function buildingToSite(p: Vec2, t: BuildingTransform): Vec2 {
  const r = (t.rotationDeg * Math.PI) / 180;
  const c = Math.cos(r);
  const s = Math.sin(r);
  return [t.origin[0] + p[0] * c - p[1] * s, t.origin[1] + p[0] * s + p[1] * c];
}

/** SITE metres → BUILDING metres (inverse of buildingToSite). */
export function siteToBuilding(p: Vec2, t: BuildingTransform): Vec2 {
  const r = (t.rotationDeg * Math.PI) / 180;
  const c = Math.cos(r);
  const s = Math.sin(r);
  const dx = p[0] - t.origin[0];
  const dy = p[1] - t.origin[1];
  return [dx * c + dy * s, -dx * s + dy * c];
}

/** Same as buildingToSite, rounded to centimetres (data convention). */
export function buildingToSiteRounded(p: Vec2, t: BuildingTransform): Vec2 {
  const q = buildingToSite(p, t);
  return [round2(q[0]), round2(q[1])];
}

const M_PER_DEG_LAT = 110574;
const M_PER_DEG_LON_EQ = 111320;

/** Local equirectangular projection GEO → SITE, around the campus origin. */
export function geoToSite(lat: number, lon: number, origin: { lat: number; lon: number }): Vec2 {
  const k = Math.cos((origin.lat * Math.PI) / 180);
  return [(lon - origin.lon) * M_PER_DEG_LON_EQ * k, (lat - origin.lat) * M_PER_DEG_LAT];
}

/** Inverse of geoToSite. Returns [lat, lon]. */
export function siteToGeo(p: Vec2, origin: { lat: number; lon: number }): Vec2 {
  const k = Math.cos((origin.lat * Math.PI) / 180);
  return [origin.lat + p[1] / M_PER_DEG_LAT, origin.lon + p[0] / (M_PER_DEG_LON_EQ * k)];
}

export function distance3(a: [number, number, number], b: [number, number, number]): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}
