// Global app state (REGLAS §1.3): signals only, created once by app/main.
import { signal } from '@preact/signals';
import type { SearchResult, RouteMode } from '../core/index';
import type { ShellModel } from '../ui/app-shell';
import type { ConsoleState, PlanView } from '../ui/types';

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
};
