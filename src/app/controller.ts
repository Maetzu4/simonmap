// Test-console controller: the only place that calls core/ routing and search for the UI.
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
import { strings as t } from '../ui/strings.es';
import type { ConsoleController, ConsoleState, OriginOption, PlanView } from '../ui/types';

export function createController(
  dataset: Dataset,
  state: ConsoleState,
  basemap: unknown = null,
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

  return {
    index,
    basemap,
    origins,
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
    },
    poiResult(poiId) {
      const p = index.pois.get(poiId);
      if (!p) return null;
      return (
        search(index, p.code ?? p.name, { limit: 50 }).results.find((r) => r.id === poiId) ?? null
      );
    },
  };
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
