// Runtime indexes by ID over a compiled dataset (ARQUITECTURA.md §6).
import type {
  CompiledBuilding,
  CompiledFloor,
  CompiledPoi,
  CompiledSite,
  Dataset,
  GraphNode,
} from './compiled-types';

export interface DatasetIndex {
  dataset: Dataset;
  sites: Map<string, CompiledSite>;
  buildings: Map<string, CompiledBuilding>;
  floors: Map<string, CompiledFloor>;
  nodes: Map<string, GraphNode>;
  pois: Map<string, CompiledPoi>;
}

const byId = <T extends { id: string }>(list: readonly T[]): Map<string, T> =>
  new Map(list.map((x) => [x.id, x]));

export function indexDataset(dataset: Dataset): DatasetIndex {
  return {
    dataset,
    sites: byId(dataset.sites),
    buildings: byId(dataset.buildings),
    floors: byId(dataset.floors),
    nodes: byId(dataset.nodes),
    pois: byId(dataset.pois),
  };
}
