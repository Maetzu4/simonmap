// Routing module public API (ARQUITECTURA.md §8): cost model, A*, peak windows and the
// accessible fallback planner.
export { isPeak, localTime } from './peak';
export { arcCost, heuristic, speedOf, STEP_SEC } from './cost';
export type { CostContext } from './cost';
export { aStar } from './astar';
export type { CostedArc, PathResult } from './astar';
export { planRoute, resolveTarget } from './plan';
export type {
  DestinationFallback,
  FallbackKind,
  OriginFallback,
  Route,
  RouteGraphs,
  RouteRequest,
} from './plan';
