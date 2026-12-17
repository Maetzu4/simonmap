// App controller: the only place that calls core/ routing and search and location/ for the UI.
// The clock is real time ("now") or a fixed Bogotá time chosen in the form (to test peaks).
import {
  buildItinerary,
  buildRouteGraph,
  clockFrom,
  fixedClock,
  indexDataset,
  planRoute,
  search,
  type Clock,
  type Dataset,
  type DatasetIndex,
  type RouteGraphs,
} from '../core/index';
import { locateOnCampus, type LocationSource } from '../location/index';
import { strings as t } from '../ui/strings.es';
import { createFollow } from './follow';
import type { ConsoleController, ConsoleState, OriginOption, PlanView } from '../ui/types';

export interface ControllerDeps {
  /** GPS (or a simulated source); null when location is off (`gps=0`) or unsupported. */
  location: LocationSource | null;
  now: () => number;
}

export function createController(
  dataset: Dataset,
  state: ConsoleState,
  basemap: unknown = null,
  deps: ControllerDeps = { location: null, now: () => Date.now() },
): ConsoleController {
  const index: DatasetIndex = indexDataset(dataset);
  const graphs: RouteGraphs = {
    standard: buildRouteGraph(dataset, 'standard'),
    accessible: buildRouteGraph(dataset, 'accessible'),
  };
  const origins = originOptions(index);
  const labelOf = new Map(origins.map((o) => [o.id, o.label]));

  const originSite = (): string | undefined => {
    const o = state.origin.value;
    if (o.startsWith('site:')) return o.slice(5);
    return index.pois.get(o)?.siteId;
  };

  const clockOf = (when: string): Clock =>
    when === 'now' ? clockFrom(() => Date.now()) : fixedClock(Date.parse(`${when}:00-05:00`));

  const follow = deps.location
    ? createFollow({
        index,
        state,
        location: deps.location,
        now: deps.now,
        labelOf,
        replan: () => ctl.planCurrent(),
      })
    : null;

  const ctl: ConsoleController = {
    index,
    basemap,
    origins,
    canLocate: deps.location !== null,
    follow: () => follow?.start(),
    stopFollow: () => follow?.stop(),
    replanFromHere: () => follow?.replanFromHere(),
    dismissZoneNotice: () => follow?.dismiss(),
    async locate() {
      if (!deps.location || state.locate.value.status === 'busy') return;
      state.locate.value = { status: 'busy' };
      const r = await locateOnCampus(deps.location, index, deps.now);
      if (!r.ok) {
        state.locate.value = { status: 'error', reason: r.reason };
        state.announce.value = t.locateError[r.reason];
        return;
      }
      const label = t.myLocationLabel(r.landmark ?? r.nodeId);
      labelOf.set(r.nodeId, label);
      state.locate.value = { status: 'ok', nodeId: r.nodeId, label, distanceM: r.distanceM };
      state.origin.value = r.nodeId;
      const ok = t.locateOk(r.landmark ?? r.nodeId, Math.round(r.distanceM));
      if (state.plan.value) {
        ctl.planCurrent();
        state.announce.value = `${ok} ${state.announce.value}`;
      } else state.announce.value = ok;
    },
    search(query) {
      if (!query.trim()) return { results: [] };
      const site = originSite();
      const r = search(index, query, site ? { originSiteId: site, limit: 12 } : { limit: 12 });
      return { results: r.results, ...(r.message ? { message: r.message } : {}) };
    },
    planCurrent() {
      const dest = state.destination.value;
      if (!dest || dest.kind !== 'poi') return;
      const mode = state.mode.value;
      let view: PlanView;
      try {
        const route = planRoute(index, graphs, {
          from: state.origin.value,
          to: dest.id,
          mode,
          clock: clockOf(state.when.value),
        });
        view = {
          ok: true,
          itinerary: buildItinerary(index, route, graphs[mode]),
          mode,
          peak: route.peak,
          fromLabel: `${t.fromPrefix} ${labelOf.get(state.origin.value) ?? state.origin.value}`,
        };
      } catch (e) {
        view = { ok: false, error: e instanceof Error ? e.message : String(e) };
      }
      state.plan.value = view;
      state.activeLeg.value = 0;
      state.zoneNotice.value = null;
      state.announce.value = view.ok ? routeAnnouncement(view) : `${t.routeError}. ${view.error}`;
    },
    poiResult(poiId) {
      const p = index.pois.get(poiId);
      if (!p) return null;
      return (
        search(index, p.code ?? p.name, { limit: 50 }).results.find((r) => r.id === poiId) ?? null
      );
    },
  };
  return ctl;
}

function routeAnnouncement(v: Extract<PlanView, { ok: true }>): string {
  const it = v.itinerary;
  const parts = [
    t.routeReady(it.destination, Math.max(1, Math.round(it.totalSec / 60)), it.legs.length),
  ];
  if (v.peak && it.legs.some((l) => l.notices.length > 0)) parts.push(t.peakAnnounce);
  const assist = it.legs.find((l) => l.alert);
  if (assist?.alert) parts.push(`${assist.alert.title}: ${assist.alert.destination}.`);
  return parts.join(' ');
}

function originOptions(index: DatasetIndex): OriginOption[] {
  const out: OriginOption[] = [];
  for (const s of index.dataset.sites) {
    out.push({
      id: `site:${s.id}`,
      label: `${s.name} · entrada principal`,
      group: t.originSiteGroup,
    });
  }
  for (const s of index.dataset.sites) {
    const pois = index.dataset.pois
      .filter((p) => p.siteId === s.id)
      .sort((a, b) => a.path.localeCompare(b.path, 'es') || a.name.localeCompare(b.name, 'es'));
    for (const p of pois) {
      const where = p.path.split(' · ').slice(1).join(' · ');
      out.push({ id: p.id, label: `${p.name} · ${where}`, group: t.originPlaceGroup(s.name) });
    }
  }
  return out;
}
