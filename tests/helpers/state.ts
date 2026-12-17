// A fresh ConsoleState, as app/store creates it, for controller tests (the clock is fixed on a
// Monday afternoon, outside the peaks, unless a test changes `when`).
import { signal } from '@preact/signals';
import type { RouteMode, SearchResult } from '../../src/core/index';
import type {
  ConsoleState,
  LocateView,
  PlanView,
  SheetSnap,
  ThemePref,
  TrackView,
  ZoneNotice,
} from '../../src/ui/types';

export function freshState(): ConsoleState {
  return {
    query: signal(''),
    destination: signal<SearchResult | null>(null),
    origin: signal('site:s1'),
    mode: signal<RouteMode>('standard'),
    when: signal('2026-11-30T15:00'),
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
}
