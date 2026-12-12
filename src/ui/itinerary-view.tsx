// The checklist: the primary interface (P5). Semantic <ol>, aria-current="step", aria-live,
// assist alerts that stay visible with the full destination (REGLAS §5.1, §5.6).
import { strings as t } from './strings.es';
import type { ConsoleState } from './types';

export function ItineraryView({ state }: { state: ConsoleState }) {
  const plan = state.plan.value;
  if (!plan) return null;
  if (!plan.ok) {
    return (
      <section class="card" role="alert">
        <h2>{t.routeError}</h2>
        <p>{plan.error}</p>
      </section>
    );
  }
  const { itinerary: it } = plan;
  const n = it.legs.length;
  const active = Math.min(state.activeLeg.value, n - 1);
  const alerts = it.legs.filter((l) => l.alert);
  const go = (i: number): void => {
    state.activeLeg.value = Math.max(0, Math.min(n - 1, i));
  };

  return (
    <section class="card itinerary" aria-labelledby="h-it">
      <h2 id="h-it">{it.destination}</h2>
      <p class="meta">
        <span>{t.summary(Math.max(1, Math.round(it.totalSec / 60)), Math.round(it.totalM))}</span>
        <span class="tag">{plan.mode === 'accessible' ? t.modeAccessible : t.modeStandard}</span>
        <span class={plan.peak ? 'tag warn' : 'tag'}>{plan.peak ? t.peakOn : t.peakOff}</span>
      </p>
      <p class="hint">{plan.fromLabel}</p>

      {alerts.map((l) => (
        <div key={l.text} class="alert" role="alert">
          <strong>{l.alert?.title}</strong>
          <span>{l.alert?.destination}</span>
          <span>{l.text}</span>
        </div>
      ))}

      <ol class="legs">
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
        <span aria-live="polite">{t.stepOf(active + 1, n)}</span>
        <button type="button" onClick={() => go(active + 1)} disabled={active === n - 1}>
          {t.next}
        </button>
      </div>
    </section>
  );
}
