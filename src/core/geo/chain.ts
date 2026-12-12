// Full chain of reference frames (ESQUEMA_DATOS.md §2):
// GEO ──► SITE ──► BUILDING ──► IMAGE, and back.
import type { Vec2 } from '../dataset/source-types';
import { applyAffine, type Calibration } from './affine';
import {
  buildingToSite,
  geoToSite,
  siteToBuilding,
  siteToGeo,
  type BuildingTransform,
} from './frames';

type Origin = { lat: number; lon: number };

export function geoToBuilding(
  lat: number,
  lon: number,
  origin: Origin,
  t: BuildingTransform,
): Vec2 {
  return siteToBuilding(geoToSite(lat, lon, origin), t);
}

export function buildingToGeo(p: Vec2, origin: Origin, t: BuildingTransform): Vec2 {
  return siteToGeo(buildingToSite(p, t), origin);
}

export function buildingToImage(p: Vec2, cal: Calibration): Vec2 {
  return applyAffine(cal.toImage, p);
}

export function imageToBuilding(uv: Vec2, cal: Calibration): Vec2 {
  return applyAffine(cal.toBuilding, uv);
}

/** GEO → IMAGE in one step (used by "Me perdí" and the dev tool to place a GPS fix on a plan). */
export function geoToImage(
  lat: number,
  lon: number,
  origin: Origin,
  t: BuildingTransform,
  cal: Calibration,
): Vec2 {
  return buildingToImage(geoToBuilding(lat, lon, origin, t), cal);
}
