// Graph module public API: route graphs per mode plus reachability helpers (ARQUITECTURA.md §8.1).
export { buildAdjacency, reachableFrom, nodesReaching } from './build';
export type { Adjacency, RouteMode } from './build';
export { buildRouteGraph } from './route-graph';
export type { Arc, ArcKind, ConnectorRef, RouteGraph } from './route-graph';
export { reachableIn } from './reach';
