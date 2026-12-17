// Contract between ui/ and app/: ui/ renders state and forwards actions; app/ implements them
// with core/ and location/ (REGLAS §1.6: no route logic in the UI).
import type { Signal } from '@preact/signals';
import type { DatasetIndex, Itinerary, RouteMode, SearchResult } from '../core/index';
import type { LocateFailure } from '../location/index';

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

/** Bottom sheet height: just the header, half the screen, or almost all of it. */
export type SheetSnap = 'peek' | 'half' | 'full';

/** Colour scheme: follow the system (`prefers-color-scheme`) or forced. */
export type ThemePref = 'auto' | 'light' | 'dark';

export type LocateView =
  | { status: 'idle' }
  | { status: 'busy' }
  | { status: 'ok'; nodeId: string; label: string; distanceM: number }
  | { status: 'error'; reason: LocateFailure };

/** Continuous mode "Seguir mi ubicación" (D-39). */
export type TrackView =
  | { status: 'off' }
  /** Started, no usable fix yet. */
  | { status: 'waiting' }
  | {
      status: 'on';
      /** SITE metres and accuracy radius of the last accepted fix. */
      x: number;
      y: number;
      accuracyM: number;
      /** Confirmed zone (site id, `street`, `off`) and its Spanish label; null = undecided. */
      zone: string | null;
      zoneLabel: string | null;
      /** Weak or lost signal since that fix: the marker turns grey. */
      stale: boolean;
    }
  | { status: 'error'; reason: LocateFailure };

/** "Cambiaste de zona": suggests planning again from the current position (never automatic). */
export interface ZoneNotice {
  text: string;
  canReplan: boolean;
}

export interface ConsoleState {
  query: Signal<string>;
  destination: Signal<SearchResult | null>;
  origin: Signal<string>;
  mode: Signal<RouteMode>;
  /** "now", or a Bogotá local datetime "YYYY-MM-DDTHH:MM". */
  when: Signal<string>;
  plan: Signal<PlanView | null>;
  activeLeg: Signal<number>;
  // F6 mobile shell
  sheet: Signal<SheetSnap>;
  theme: Signal<ThemePref>;
  /** Polite announcement for screen readers (route ready, step, peak, location). */
  announce: Signal<string>;
  locate: Signal<LocateView>;
  track: Signal<TrackView>;
  zoneNotice: Signal<ZoneNotice | null>;
  /** Pixels covered by the floating search bar and by the sheet (map framing, D-36). */
  insetTop: Signal<number>;
  insetBottom: Signal<number>;
}

export interface ConsoleController {
  /** Read-only dataset index, for the map (F2). */
  index: DatasetIndex;
  /** Urban basemap (assets/urban/basemap.json) as imported; the engine parses it (F5). */
  basemap: unknown;
  origins: OriginOption[];
  /** False when location is switched off (`gps=0`) or the browser has no Geolocation. */
  canLocate: boolean;
  search(query: string): SearchView;
  /** Plans from the current state and stores the result in `state.plan`. */
  planCurrent(): void;
  /** Search result for a POI tapped on the map (same shape as the search box). */
  poiResult(poiId: string): SearchResult | null;
  /** Explicit "Usar mi ubicación": one reading, snapped to the outdoor graph (§10). */
  locate(): Promise<void>;
  /** "Seguir mi ubicación": starts watchPosition (explicit action only, D-39). */
  follow(): void;
  /** "Detener": stops the watch and hides the marker. */
  stopFollow(): void;
  /** Zone notice → plan again from the last position. */
  replanFromHere(): void;
  dismissZoneNotice(): void;
}
