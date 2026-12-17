// location/ public API (ARQUITECTURA §4, §10): optional, explicit, private GPS.
export { browserLocationSource, failureOf, LocationReadError } from './source';
export type {
  GeoReading,
  GeolocationLike,
  LocationSource,
  ReadFailure,
  WatchHandlers,
} from './source';
export { DEFAULT_RULES, locateOnCampus, nearestOutdoorNode, siteOf, snapReading } from './snap';
export type { LocateFailure, LocateResult, LocateRules, Located } from './snap';
export { ReadingFilter, TRACK_FILTER } from './filter';
export type { FilterRules, FilterVerdict, Fix, RejectReason } from './filter';
export {
  campusFences,
  classifyZone,
  distanceToEdge,
  FENCE_RULES,
  GeofenceTracker,
  isSiteZone,
  OFF_CAMPUS,
  STREET,
} from './geofence';
export type { Fence, FenceRules, ZoneChange, ZoneId } from './geofence';
export { CampusTracker, startTracking, TRACK_RULES } from './tracker';
export type { TrackPosition, TrackRules, TrackUpdate, Tracking } from './tracker';
export {
  manualTrack,
  samplePath,
  simulatedLocationSource,
  trajectorySource,
  walkReadings,
} from './simulate';
export type { ManualTrack, TrajectoryDeps, WalkOptions } from './simulate';
