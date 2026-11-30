// Reachability rules (E009, E010, E011) and the data of the accessibility report.
import { normalizeGraph } from '../../src/core/dataset/index';
import type { GraphEdge, GraphNode } from '../../src/core/dataset/index';
import { buildAdjacency, reachableFrom } from '../../src/core/graph/index';
import type { Adjacency } from '../../src/core/graph/index';
import type { Context } from './context';
import type { IssueList } from './issues';

export type AccessStatus = 'accessible' | 'assistance' | 'entrance' | 'nearest' | 'unreachable';

export interface PoiAccess {
  poiId: string;
  name: string;
  code: string | null;
  site: string;
  building: string;
  floor: string;
  status: AccessStatus;
  /** Where the accessible route ends when the POI itself is not reachable. */
  fallbackLabel?: string;
  reasons: string[];
}

export interface ReachReport {
  pois: PoiAccess[];
  unverifiedCrossings: string[];
}

export function checkReachability(ctx: Context, issues: IssueList): ReachReport {
  const { bundle } = ctx;
  const { nodes, edges } = normalizeGraph(bundle);
  const std = buildAdjacency(edges, 'standard');
  const acc = buildAdjacency(edges, 'accessible');
  const origins = bundle.sites.map((s) => s.data.defaultOrigin).filter((id) => nodes.has(id));
  const stdReach = reachableFrom(std, origins);
  const accReach = reachableFrom(acc, origins);
  const entrances = [...nodes.values()].filter((n) => n.kind === 'entrance').map((n) => n.id);
  const accFromEntrances = reachableFrom(acc, [...entrances, ...origins]);
  const maxSlope = bundle.config.data.accessibility.maxSlopePct;
  const connectorNames = new Map<string, string>();
  for (const { building } of ctx.buildings.values()) {
    for (const c of building.data.connectors) connectorNames.set(c.id, c.name);
  }
  const describe = (e: GraphEdge, to: GraphNode | undefined): string => {
    const zone = to?.zone ? ` hacia «${to.zone}»` : '';
    if (e.kind === 'stairs')
      return `solo escalera («${connectorNames.get(e.sourceId ?? '') ?? e.sourceId}»)`;
    if (e.kind === 'elevator')
      return `ascensor fuera de servicio o no accesible («${connectorNames.get(e.sourceId ?? '') ?? e.sourceId}»)`;
    if (e.kind === 'crossing' && e.curbRamps === false) return 'cruce sin rampas de andén';
    if (e.steps > 0) return `${e.steps} escalones sin rampa${zone}`;
    if (e.slopePct > maxSlope) return `pendiente de ${e.slopePct} % (máximo ${maxSlope} %)${zone}`;
    return `tramo marcado como no accesible${zone}`;
  };

  const result: PoiAccess[] = [];
  const blockedFloors = new Map<string, Set<string>>(); // buildingId → floors with blocked POIs

  for (const { poi, file, site, building, floor } of ctx.pois) {
    if (!nodes.has(poi.node)) continue;
    if (!stdReach.has(poi.node)) {
      issues.add(
        'E011',
        file,
        `El POI ${poi.id} no es alcanzable en modo estándar desde ninguna sede.`,
      );
    }
    const base = {
      poiId: poi.id,
      name: poi.name,
      code: poi.code,
      site: site.data.name,
      building: building.data.name,
      floor: floor?.label ?? '?',
    };
    if (accReach.has(poi.node)) {
      result.push({ ...base, status: 'accessible', reasons: [] });
      continue;
    }
    const set = blockedFloors.get(building.data.id) ?? new Set<string>();
    set.add(floor?.id ?? '?');
    blockedFloors.set(building.data.id, set);

    // Barriers: non-accessible edges on the shortest standard path from the accessible region.
    const reasons = new Set<string>();
    for (const e of barrierPath(std, accReach, poi.node)) {
      if (!e.edge.accessible) reasons.add(describe(e.edge, nodes.get(e.to)));
    }

    const assist = building.data.assistance;
    let status: AccessStatus;
    let fallbackLabel: string | undefined;
    if (assist && accReach.has(assist.node)) {
      status = 'assistance';
      fallbackLabel = assist.label;
    } else {
      const entrance = [...nodes.values()].find(
        (n) => n.kind === 'entrance' && n.buildingId === building.data.id && accReach.has(n.id),
      );
      if (entrance) {
        status = 'entrance';
        fallbackLabel = entrance.landmark ?? entrance.id;
      } else {
        status = accReach.size > 0 ? 'nearest' : 'unreachable';
        fallbackLabel = 'Punto accesible más cercano';
      }
    }
    result.push({
      ...base,
      status,
      ...(fallbackLabel ? { fallbackLabel } : {}),
      reasons: [...reasons],
    });
  }

  for (const { building } of ctx.buildings.values()) {
    const bd = building.data;
    // Floors with nodes but none reachable also count as blocked.
    for (const f of building.floors) {
      if (f.data.nodes.length > 0 && !f.data.nodes.some((n) => accReach.has(n.id))) {
        const set = blockedFloors.get(bd.id) ?? new Set<string>();
        set.add(f.data.id);
        blockedFloors.set(bd.id, set);
      }
    }
    const blocked = blockedFloors.get(bd.id);
    if (blocked && blocked.size > 0 && !bd.assistance) {
      issues.add(
        'E009',
        building.path,
        `Pisos sin acceso accesible (${[...blocked].join(', ')}) y ${bd.id} no tiene "assistance".`,
      );
    }
    if (
      bd.assistance &&
      nodes.has(bd.assistance.node) &&
      !accFromEntrances.has(bd.assistance.node)
    ) {
      issues.add(
        'E010',
        building.path,
        `assistance.node ${bd.assistance.node} no es alcanzable en modo accesible desde ninguna entrada.`,
      );
    }
  }

  const unverifiedCrossings = bundle.exterior.data.edges
    .filter((e) => e.kind === 'crossing' && (e.curbRamps === null || e.curbRamps === undefined))
    .map((e) => e.name ?? `${e.a}–${e.b}`);

  return { pois: result, unverifiedCrossings };
}

/** Dijkstra (by length) from every node of `sources` to `target`; returns the path steps. */
function barrierPath(
  adj: Adjacency,
  sources: Set<string>,
  target: string,
): { to: string; edge: GraphEdge }[] {
  const dist = new Map<string, number>();
  const prev = new Map<string, { from: string; to: string; edge: GraphEdge }>();
  const open = new Set<string>();
  for (const s of sources) {
    dist.set(s, 0);
    open.add(s);
  }
  while (open.size > 0) {
    let cur = '';
    let best = Infinity;
    for (const n of open) {
      const d = dist.get(n) ?? Infinity;
      if (d < best) {
        best = d;
        cur = n;
      }
    }
    open.delete(cur);
    if (cur === target) break;
    for (const { to, edge } of adj.out.get(cur) ?? []) {
      const nd = best + edge.lengthM + 1;
      if (nd < (dist.get(to) ?? Infinity)) {
        dist.set(to, nd);
        prev.set(to, { from: cur, to, edge });
        open.add(to);
      }
    }
  }
  const path: { to: string; edge: GraphEdge }[] = [];
  for (let n = target; prev.has(n); n = prev.get(n)!.from) path.unshift(prev.get(n)!);
  return path;
}
