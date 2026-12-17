// Contract between ui/ and app/: ui/ renders state and forwards actions; app/ implements them
// with core/ (REGLAS §1.6: no route logic in the UI).
import type { Signal } from '@preact/signals';
import type { DatasetIndex, Itinerary, RouteMode, SearchResult } from '../core/index';

export interface OriginOption {
  id: string;
  label: string;
  group: string;
}

export interface SearchView {
  results: SearchResult[];
  message?: string;
}

export type PlanView =
  | {
      ok: true;
      itinerary: Itinerary;
      mode: RouteMode;
      peak: boolean;
      fromLabel: string;
    }
  | { ok: false; error: string };

export interface ConsoleState {
  query: Signal<string>;
  destination: Signal<SearchResult | null>;
  origin: Signal<string>;
  mode: Signal<RouteMode>;
  /** "now", or a Bogotá local datetime "YYYY-MM-DDTHH:MM". */
  when: Signal<string>;
  plan: Signal<PlanView | null>;
  activeLeg: Signal<number>;
}

export interface ConsoleController {
  /** Read-only dataset index, for the map (F2). */
  index: DatasetIndex;
  /** Urban basemap (assets/urban/basemap.json) as imported; the engine parses it (F5). */
  basemap: unknown;
  origins: OriginOption[];
  search(query: string): SearchView;
  /** Plans from the current state and stores the result in `state.plan`. */
  planCurrent(): void;
  /** Search result for a POI tapped on the map (same shape as the search box). */
  poiResult(poiId: string): SearchResult | null;
}
