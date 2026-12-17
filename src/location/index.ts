// location/ public API (ARQUITECTURA §4, §10): optional, explicit, private GPS.
export {
  browserLocationSource,
  failureOf,
  LocationReadError,
  simulatedLocationSource,
} from './source';
export type { GeoReading, GeolocationLike, LocationSource, ReadFailure } from './source';
export { DEFAULT_RULES, locateOnCampus, siteOf, snapReading } from './snap';
export type { LocateFailure, LocateResult, LocateRules, Located } from './snap';
