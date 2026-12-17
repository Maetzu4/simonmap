// "Seguir mi ubicación" (D-39): app/ side of the continuous mode. Starts and stops the watch
// on explicit actions, mirrors each fix into `state.track` (the map draws it), keeps the
// "Mi ubicación" origin up to date while no route is shown, and on a zone change announces it
// and, with a route on screen, suggests planning again (the checklist never advances alone).
import type { DatasetIndex } from '../core/index';
import {
  OFF_CAMPUS,
  startTracking,
  STREET,
  type LocationSource,
  type TrackPosition,
  type TrackUpdate,
  type Tracking,
  type ZoneChange,
} from '../location/index';
import { strings as t } from '../ui/strings.es';
import type { ConsoleState } from '../ui/types';

export interface FollowDeps {
  index: DatasetIndex;
  state: ConsoleState;
  location: LocationSource;
  now: () => number;
  /** Labels of the origin select (the "Mi ubicación" entry is added here). */
  labelOf: Map<string, string>;
  /** Plans again from the current state (controller.planCurrent). */
  replan: () => void;
}

export interface Follow {
  start(): void;
  stop(): void;
  replanFromHere(): void;
  dismiss(): void;
}

export function createFollow(d: FollowDeps): Follow {
  const { state, index } = d;
  let tracking: Tracking | null = null;
  let last: TrackPosition | null = null;

  const zoneName = (z: string | null): string | null => {
    if (z === null) return null;
    if (z === STREET) return t.zoneStreet;
    if (z === OFF_CAMPUS) return t.zoneOff;
    return index.sites.get(z)?.name ?? z;
  };
  const zoneShort = (z: string | null): string | null =>
    z === STREET ? t.zoneShortStreet : z === OFF_CAMPUS ? t.zoneShortOff : zoneName(z);

  /** Makes the snapped node the "Mi ubicación" origin. */
  const useAsOrigin = (p: TrackPosition): void => {
    if (!p.nodeId) return;
    const label = t.myLocationLabel(p.landmark ?? p.nodeId);
    d.labelOf.set(p.nodeId, label);
    state.locate.value = { status: 'ok', nodeId: p.nodeId, label, distanceM: p.distanceM };
    state.origin.value = p.nodeId;
  };

  const onZone = (c: ZoneChange, p: TrackPosition): void => {
    if (c.from === null) return; // the first zone is shown in the pill, not announced
    const name = zoneName(c.to) ?? c.to;
    const site = index.sites.has(c.to);
    const plan = state.plan.peek();
    const dest = state.destination.peek();
    const destSite = dest?.kind === 'poi' ? index.pois.get(dest.id)?.siteId : undefined;
    const text =
      site && c.to === destSite
        ? t.zoneArrived(name)
        : site
          ? t.zoneEntered(name)
          : t.zoneNow(name);
    if (plan?.ok) {
      state.zoneNotice.value = { text, canReplan: p.nodeId !== null };
      state.announce.value = `${text} ${t.zoneReplanAsk}`;
    } else state.announce.value = text;
  };

  const onUpdate = (u: TrackUpdate): void => {
    const cur = state.track.peek();
    if (u.kind === 'error') {
      if (u.final) {
        tracking = null;
        last = null;
        state.track.value = { status: 'error', reason: u.reason };
        state.locate.value = { status: 'error', reason: u.reason };
        state.announce.value = t.locateError[u.reason];
      } else if (cur.status === 'on') state.track.value = { ...cur, stale: true };
      return;
    }
    if (u.kind === 'rejected') {
      // Jumps are silently dropped; an imprecise or old fix means the signal is weak.
      if (u.reason !== 'jump' && cur.status === 'on') state.track.value = { ...cur, stale: true };
      return;
    }
    const p = u.position;
    const first = last === null;
    const prevNode = last?.nodeId ?? null;
    last = p;
    state.track.value = {
      status: 'on',
      x: p.at[0],
      y: p.at[1],
      accuracyM: p.accuracyM,
      zone: p.zone,
      zoneLabel: zoneShort(p.zone),
      stale: false,
    };
    // Without a route, "Mi ubicación" follows the person (if it is still the chosen origin).
    const origin = state.origin.peek();
    const mine = first || (prevNode !== null && origin === prevNode);
    if (!state.plan.peek() && mine && p.nodeId !== prevNode) useAsOrigin(p);
    if (u.change) onZone(u.change, p);
  };

  return {
    start() {
      if (tracking) return;
      last = null;
      state.track.value = { status: 'waiting' };
      state.announce.value = t.followStarted;
      tracking = startTracking(d.location, index, d.now, onUpdate);
      if (!tracking.active) tracking = null;
    },
    stop() {
      const was = tracking !== null;
      tracking?.stop();
      tracking = null;
      last = null;
      state.zoneNotice.value = null;
      if (state.track.peek().status !== 'off') state.track.value = { status: 'off' };
      if (was) state.announce.value = t.followStopped;
    },
    replanFromHere() {
      state.zoneNotice.value = null;
      if (!last?.nodeId) {
        state.announce.value = t.zoneNoNode;
        return;
      }
      useAsOrigin(last);
      d.replan();
    },
    dismiss() {
      state.zoneNotice.value = null;
    },
  };
}
