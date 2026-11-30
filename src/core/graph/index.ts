// Graph module public API. F0: per-mode adjacency and reachability. A* arrives in F1 (routing/).
export { buildAdjacency, reachableFrom, nodesReaching } from './build';
export type { Adjacency, RouteMode } from './build';
