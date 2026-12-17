// "Seguir mi ubicación" (D-39) in the UI: the text button of the origin card, the round map
// button, the status pill over the plan and the zone-change notice of the checklist. They only
// read `state.track` / `state.zoneNotice` and call the controller (REGLAS §1.6).
import { strings as t } from './strings.es';
import type { ConsoleController, ConsoleState } from './types';

/** Location can be offered: on (`gps` not 0), supported and not refused by the browser. */
export function canOfferLocation(state: ConsoleState, ctl: ConsoleController): boolean {
  const loc = state.locate.value;
  const blocked =
    loc.status === 'error' && (loc.reason === 'denied' || loc.reason === 'unsupported');
  return ctl.canLocate && !blocked;
}

const following = (state: ConsoleState): boolean => {
  const s = state.track.value.status;
  return s === 'on' || s === 'waiting';
};

/** Text button: "Seguir mi ubicación" / "Detener". */
export function FollowButton({ state, ctl }: { state: ConsoleState; ctl: ConsoleController }) {
  if (!canOfferLocation(state, ctl)) return null;
  const on = following(state);
  return (
    <button
      type="button"
      class={on ? 'secondary follow on' : 'secondary follow'}
      aria-pressed={on}
      aria-label={on ? t.followStopLabel : t.followStartLabel}
      onClick={() => (on ? ctl.stopFollow() : ctl.follow())}
    >
      <span aria-hidden="true">{on ? '■ ' : '◉ '}</span>
      {on ? t.followStop : t.followStart}
    </button>
  );
}

/** Round map control with the same action. */
export function FollowMapButton({ state, ctl }: { state: ConsoleState; ctl: ConsoleController }) {
  if (!canOfferLocation(state, ctl)) return null;
  const on = following(state);
  return (
    <button
      type="button"
      class={on ? 'map-btn follow on' : 'map-btn follow'}
      aria-pressed={on}
      aria-label={on ? t.followStopLabel : t.followStartLabel}
      title={on ? t.followStopLabel : t.followStartLabel}
      onClick={() => (on ? ctl.stopFollow() : ctl.follow())}
    >
      <span aria-hidden="true">{on ? '◉' : '◎'}</span>
    </button>
  );
}

/** Status over the plan while following (zone and accuracy), or why it stopped. */
export function FollowPill({ state, ctl }: { state: ConsoleState; ctl: ConsoleController }) {
  const tr = state.track.value;
  if (tr.status === 'off') return null;
  let text: string;
  let cls = 'follow-pill';
  if (tr.status === 'waiting') text = t.followWaiting;
  else if (tr.status === 'error') {
    text = t.followErrorShort;
    cls += ' error';
  } else if (tr.stale) {
    text = t.followWeak;
    cls += ' stale';
  } else text = t.followPill(tr.zoneLabel ?? t.followUnknownZone, Math.round(tr.accuracyM));
  return (
    <div class={cls} role="status">
      <span class="dot" aria-hidden="true" />
      <span>{text}</span>
      {tr.status === 'error' && (
        <button
          type="button"
          class="pill-close"
          aria-label={t.followDismiss}
          onClick={() => ctl.stopFollow()}
        >
          <span aria-hidden="true">×</span>
        </button>
      )}
    </div>
  );
}

/** "Llegaste a Sede 2. ¿Recalcular la ruta desde aquí?" — a suggestion, never automatic. */
export function ZoneNoticeCard({ state, ctl }: { state: ConsoleState; ctl: ConsoleController }) {
  const n = state.zoneNotice.value;
  if (!n) return null;
  return (
    <div class="zone-notice" role="status">
      <p>
        <strong>{n.text}</strong> {n.canReplan ? t.zoneReplanAsk : t.zoneNoNode}
      </p>
      <div class="zone-actions">
        {n.canReplan && (
          <button type="button" class="primary" onClick={() => ctl.replanFromHere()}>
            {t.zoneReplan}
          </button>
        )}
        <button type="button" class="secondary" onClick={() => ctl.dismissZoneNotice()}>
          {t.zoneLater}
        </button>
      </div>
    </div>
  );
}
