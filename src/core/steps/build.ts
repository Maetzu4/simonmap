// Route → itinerary of legs with Spanish text, turns, steps direction and notices (§8.4).
import type { GraphNode } from '../dataset/compiled-types';
import { nodePath, type DatasetIndex } from '../dataset/indexes';
import type { RouteGraph } from '../graph/route-graph';
import type { Route } from '../routing/plan';
import { bboxOf, classifyTurn, headingOf, turnAngle, type Heading } from './geometry';
import { segmentRoute, type Segment } from './segment';
import { tpl } from './templates.es';
import type { Itinerary, Leg, Turn } from './types';

const r1 = (v: number): number => Math.round(v * 10) / 10;

/** "Sede 1 · Bloque A · Piso 2 · Salón A204" (or the node path when there is no POI). */
export function destinationLabel(index: DatasetIndex, route: Route): string {
  const poi = route.poiId ? index.pois.get(route.poiId) : undefined;
  if (poi) return `${poi.path} · ${poi.name}`;
  const n = index.nodes.get(route.toId);
  return n?.landmark
    ? `${nodePath(index, route.toId)} · ${n.landmark}`
    : nodePath(index, route.toId);
}

export function buildItinerary(index: DatasetIndex, route: Route, graph: RouteGraph): Itinerary {
  const nodes = graph.nodes;
  const destination = destinationLabel(index, route);
  const legs: Leg[] = [];

  if (route.originFallback) {
    const at = nodes.get(route.originFallback.assistNodeId);
    legs.push(
      pointLeg('assist', tpl.assistOrigin(route.originFallback.label), at, {
        title: tpl.originAssistTitle,
        destination: route.originFallback.label,
      }),
    );
  }

  let heading: Heading | null = null;
  for (const seg of segmentRoute(route.arcs, graph)) {
    const leg = renderSegment(index, route, seg, nodes, heading, legs.length === 0);
    legs.push(leg);
    if (seg.kind === 'vertical') heading = null;
    else {
      const last = seg.arcs[seg.arcs.length - 1];
      const h = last ? headingBetween(nodes, last.arc.from, last.arc.to) : null;
      if (h) heading = h;
    }
  }

  const end = nodes.get(route.endId);
  if (route.fallback) {
    const f = route.fallback;
    const text =
      f.kind === 'nearest'
        ? tpl.assistNearest(f.supportLabel, destination)
        : tpl.assistAtSupport(f.supportLabel, destination);
    legs.push(pointLeg('assist', text, end, { title: tpl.assistTitle, destination }));
  } else {
    legs.push(pointLeg('arrive', tpl.arrive(destination), end));
  }

  return {
    legs,
    totalSec: r1(legs.reduce((s, l) => s + l.durationSec, 0)),
    totalM: r1(legs.reduce((s, l) => s + l.distanceM, 0)),
    destination,
    reachedDestination: !route.fallback,
  };
}

function headingBetween(nodes: Map<string, GraphNode>, a: string, b: string): Heading | null {
  const na = nodes.get(a);
  const nb = nodes.get(b);
  return na && nb ? headingOf(na, nb) : null;
}

function pointLeg(
  kind: 'arrive' | 'assist',
  text: string,
  at: GraphNode | undefined,
  alert?: Leg['alert'],
): Leg {
  return {
    kind,
    text,
    nodeIds: at ? [at.id] : [],
    siteId: at?.siteId ?? null,
    buildingId: at?.buildingId ?? null,
    floorId: at?.floorId ?? null,
    bbox: at ? [at.x, at.y, at.x, at.y] : [0, 0, 0, 0],
    distanceM: 0,
    durationSec: 0,
    notices: [],
    ...(alert ? { alert } : {}),
  };
}

function renderSegment(
  index: DatasetIndex,
  route: Route,
  seg: Segment,
  nodes: Map<string, GraphNode>,
  prevHeading: Heading | null,
  first: boolean,
): Leg {
  const ids = [seg.arcs[0]?.arc.from ?? route.startId, ...seg.arcs.map((s) => s.arc.to)];
  const legNodes = ids.map((id) => nodes.get(id)).filter((n): n is GraphNode => !!n);
  const start = legNodes[0] as GraphNode;
  const end = legNodes[legNodes.length - 1] as GraphNode;
  const arc = seg.arcs[0]?.arc;
  const distanceM = seg.kind === 'vertical' ? 0 : seg.arcs.reduce((s, a) => s + a.arc.lengthM, 0);
  const durationSec = seg.arcs.reduce((s, a) => s + a.costSec, 0);
  const notices: string[] = [];

  let turn: Turn | undefined;
  const firstHeading = arc ? headingBetween(nodes, arc.from, arc.to) : null;
  if (!first && prevHeading && firstHeading && seg.kind !== 'vertical') {
    turn = classifyTurn(turnAngle(prevHeading, firstHeading));
  }

  let text: string;
  let steps: Leg['steps'];
  let toFloorId: string | undefined;
  const target = end.landmark ?? targetName(index, route, end, start);

  switch (seg.kind) {
    case 'vertical': {
      const k = arc?.connector;
      const up = (arc?.deltaLevel ?? 0) > 0;
      const floor = end.floorId ? index.floors.get(end.floorId) : undefined;
      const label = floor?.label ?? '';
      toFloorId = end.floorId ?? undefined;
      if (arc?.kind === 'elevator') {
        text = tpl.elevator(k?.name ?? 'ascensor', up, label);
        if (route.peak && index.dataset.config.peak.showNotice)
          notices.push(tpl.noticePeakElevator);
      } else if (arc?.kind === 'ramp') {
        text = tpl.ramp(k?.name ?? 'rampa', up, label);
      } else {
        text = tpl.stairs(k?.name ?? 'escalera', up, label, Math.abs(arc?.deltaLevel ?? 1));
      }
      break;
    }
    case 'steps': {
      const dz = end.dz - start.dz;
      const direction = dz > 0 ? 'up' : dz < 0 ? 'down' : 'level';
      const count = arc?.steps ?? 0;
      steps = { count, direction };
      text = tpl.steps(count, direction, end.zone ?? null);
      break;
    }
    case 'link': {
      const link = arc?.linkId ? index.links.get(arc.linkId) : undefined;
      const b = end.buildingId ? index.buildings.get(end.buildingId) : undefined;
      text = tpl.link(link?.kind ?? 'bridge', b?.name ?? '', distanceM);
      break;
    }
    case 'exit': {
      const b = start.buildingId ? index.buildings.get(start.buildingId) : undefined;
      text = tpl.exit(b?.name ?? '', start.landmark ?? null);
      break;
    }
    case 'enter': {
      const b = end.buildingId ? index.buildings.get(end.buildingId) : undefined;
      text = tpl.enter(b?.name ?? '', end.landmark ?? null);
      break;
    }
    case 'cross':
      text = tpl.cross(arc?.crossing, distanceM);
      if (arc?.crossing !== 'signalized') notices.push(tpl.noticeNoSignal);
      if (
        route.mode === 'accessible' &&
        (arc?.curbRamps === null || arc?.curbRamps === undefined)
      ) {
        notices.push(tpl.noticeCurbRampUnverified);
      }
      break;
    default:
      text = tpl.walk(distanceM, turn, target, seg.kind === 'outdoor');
  }

  return {
    kind: seg.kind === 'steps' ? 'walk' : seg.kind,
    text,
    nodeIds: ids,
    siteId: start.siteId ?? end.siteId,
    buildingId: start.buildingId ?? end.buildingId,
    floorId: start.floorId ?? end.floorId,
    ...(toFloorId ? { toFloorId } : {}),
    bbox: bboxOf(legNodes),
    distanceM: r1(distanceM),
    durationSec: r1(durationSec),
    ...(turn ? { turn } : {}),
    ...(steps ? { steps } : {}),
    notices,
  };
}

/** Where a walk heads when the end node has no landmark: the destination, or a new zone. */
function targetName(
  index: DatasetIndex,
  route: Route,
  end: GraphNode,
  start: GraphNode,
): string | null {
  if (end.id === route.toId && route.poiId) return index.pois.get(route.poiId)?.name ?? null;
  if (end.zone && end.zone !== start.zone) return `«${end.zone}»`;
  return null;
}
