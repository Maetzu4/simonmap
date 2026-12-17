// Global app state (REGLAS §1.3): signals only, created once by app/main.
import { signal } from '@preact/signals';
import type { SearchResult, RouteMode } from '../core/index';
import type { ShellModel } from '../ui/app-shell';
import type {
  ConsoleState,
  LocateView,
  PlanView,
  SheetSnap,
  ThemePref,
  TrackView,
  ZoneNotice,
} from '../ui/types';

export type AppState = ShellModel;

/** Null until the dataset is loaded and checked. */
export const appState = signal<AppState | null>(null);

export const consoleState: ConsoleState = {
  query: signal(''),
  destination: signal<SearchResult | null>(null),
  origin: signal('site:s1'),
  mode: signal<RouteMode>('standard'),
  when: signal('now'),
  plan: signal<PlanView | null>(null),
  activeLeg: signal(0),
  sheet: signal<SheetSnap>('peek'),
  theme: signal<ThemePref>('auto'),
  announce: signal(''),
  locate: signal<LocateView>({ status: 'idle' }),
  track: signal<TrackView>({ status: 'off' }),
  zoneNotice: signal<ZoneNotice | null>(null),
  insetTop: signal(0),
  insetBottom: signal(0),
};
