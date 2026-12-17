// The checklist: the primary interface (P5). Semantic <ol>, aria-current="step", each step
// announced, assist alerts that stay visible with the full destination (REGLAS §5.1, §5.6).
import { useSignalEffect } from '@preact/signals';
import { useRef } from 'preact/hooks';
import { ZoneNoticeCard } from './follow-controls';
import type { MapLink } from './map-view';
import { strings as t } from './strings.es';
import type { ConsoleController, ConsoleState } from './types';

export function ItineraryView({
  state,
  ctl,
  map,
}: {
  state: ConsoleState;
  ctl: ConsoleController;
  map: MapLink;
}) {
  const lastLeg = useRef<{ plan: unknown; leg: number } | null>(null);

  // Announce each step change (not the first one: the route announcement covers it).
  useSignalEffect(() => {
    const plan = state.plan.value;
    const leg = state.activeLeg.value;
    const prev = lastLeg.current;
    lastLeg.current = { plan, leg };
    if (!plan?.ok || !prev || prev.plan !== plan || prev.leg === leg) return;
    const l = plan.itinerary.legs[leg];
    if (l) state.announce.value = t.stepAnnounce(leg + 1, plan.itinerary.legs.length, l.text);
    // Keep the current step visible in the sheet.
    requestAnimationFrame(() =>
      document.querySelector('.legs li.current')?.scrollIntoView?.({ block: 'nearest' }),
    );
  });

  const plan = state.plan.value;
  if (!plan) return null;
  const close = (
    <button
      type="button"
      class="icon-btn"
      aria-label={t.closeRoute}
      onClick={() => {
        map.renderer.value?.stopRoute();
        state.plan.value = null;
      }}
    >
      <span aria-hidden="true">×</span>
    </button>
  );
  if (!plan.ok) {
    return (
      <div class="itinerary" role="alert">
        <div class="it-head">
          <h2 class="sheet-title">{t.routeError}</h2>
          {close}
        </div>
        <p>{plan.error}</p>
      </div>
    );
  }
  const { itinerary: it } = plan;
  const n = it.legs.length;
  const active = Math.min(state.activeLeg.value, n - 1);
  const alerts = it.legs.filter((l) => l.alert);
  const go = (i: number): void => {
    state.activeLeg.value = Math.max(0, Math.min(n - 1, i));
  };
  const playing = map.previewing.value;

  return (
    <div class="itinerary">
      <div class="it-head">
        <div>
          <h2 class="sheet-title">{state.destination.value?.title ?? it.destination}</h2>
          {state.destination.value && <p class="path">{state.destination.value.path}</p>}
          <p class="meta">
            <strong>
              {t.summary(Math.max(1, Math.round(it.totalSec / 60)), Math.round(it.totalM))}
            </strong>
            <span class="tag">
              {plan.mode === 'accessible' ? t.modeAccessible : t.modeStandard}
            </span>
            <span class={plan.peak ? 'tag warn' : 'tag'}>{plan.peak ? t.peakOn : t.peakOff}</span>
          </p>
          <p class="hint">{plan.fromLabel}</p>
        </div>
        {close}
      </div>

      <ZoneNoticeCard state={state} ctl={ctl} />

      <button
        type="button"
        class={playing ? 'secondary preview on' : 'secondary preview'}
        aria-pressed={playing}
        aria-label={playing ? t.previewStopLabel : t.previewPlayLabel}
        onClick={() => {
          const r = map.renderer.value;
          if (!r) return;
          if (playing) r.stopRoute();
          else {
            state.sheet.value = 'peek';
            r.playRoute(state.activeLeg.value);
          }
        }}
      >
        {playing ? t.previewStop : t.previewPlay}
      </button>

      {alerts.map((l) => (
        <div key={l.text} class="alert" role="alert">
          <strong>{l.alert?.title}</strong>
          <span>{l.alert?.destination}</span>
          <span>{l.text}</span>
        </div>
      ))}

      <h3 id="h-steps" class="sr-only">
        {t.stepsTitle}
      </h3>
      <ol class="legs" aria-labelledby="h-steps">
        {it.legs.map((l, i) => (
          <li
            key={`${i}-${l.kind}`}
            aria-current={i === active ? 'step' : undefined}
            class={i < active ? 'done' : i === active ? 'current' : ''}
          >
            <button type="button" class="leg" onClick={() => go(i)}>
              <span class="kind">{t.legKind[l.kind] ?? l.kind}</span>
              <span class="text">{l.text}</span>
              {l.notices.map((x) => (
                <span key={x} class="notice-line">
                  {x}
                </span>
              ))}
              {l.durationSec > 0 && <span class="dur">{t.seconds(l.durationSec)}</span>}
            </button>
          </li>
        ))}
      </ol>

      <div class="stepper">
        <button type="button" onClick={() => go(active - 1)} disabled={active === 0}>
          {t.prev}
        </button>
        <span>{t.stepOf(active + 1, n)}</span>
        <button type="button" onClick={() => go(active + 1)} disabled={active === n - 1}>
          {t.next}
        </button>
      </div>
    </div>
  );
}
