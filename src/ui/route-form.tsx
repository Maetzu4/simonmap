// Origin, mode and departure time; the button asks app/ to plan (no route logic here).
import type { RouteMode } from '../core/index';
import { strings as t } from './strings.es';
import type { ConsoleController, ConsoleState } from './types';

export function RouteForm({ state, ctl }: { state: ConsoleState; ctl: ConsoleController }) {
  const groups = [...new Set(ctl.origins.map((o) => o.group))];
  const setMode = (m: RouteMode): void => {
    state.mode.value = m;
    if (state.plan.value) ctl.planCurrent();
  };
  const custom = state.when.value !== 'now';
  const canPlan = state.destination.value?.kind === 'poi';

  return (
    <section class="card" aria-labelledby="h-route">
      <h2 id="h-route" class="sr-only">
        {t.resultTitle}
      </h2>
      <label class="field" for="origin">
        <span>{t.originLabel}</span>
        <select
          id="origin"
          value={state.origin.value}
          onChange={(e) => (state.origin.value = (e.currentTarget as HTMLSelectElement).value)}
        >
          {groups.map((g) => (
            <optgroup key={g} label={g}>
              {ctl.origins
                .filter((o) => o.group === g)
                .map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
            </optgroup>
          ))}
        </select>
      </label>

      <fieldset class="seg">
        <legend>{t.modeLegend}</legend>
        {(['standard', 'accessible'] as const).map((m) => (
          <label key={m} class={state.mode.value === m ? 'on' : ''}>
            <input
              type="radio"
              name="mode"
              checked={state.mode.value === m}
              onChange={() => setMode(m)}
            />
            {m === 'standard' ? t.modeStandard : t.modeAccessible}
          </label>
        ))}
      </fieldset>

      <fieldset class="seg">
        <legend>{t.whenLegend}</legend>
        <label class={!custom ? 'on' : ''}>
          <input
            type="radio"
            name="when"
            checked={!custom}
            onChange={() => (state.when.value = 'now')}
          />
          {t.whenNow}
        </label>
        <label class={custom ? 'on' : ''}>
          <input
            type="radio"
            name="when"
            checked={custom}
            onChange={() => (state.when.value = t.presets[1]?.[1] ?? 'now')}
          />
          {t.whenCustom}
        </label>
      </fieldset>
      {custom && (
        <div class="when-custom">
          <input
            type="datetime-local"
            aria-label={t.whenCustom}
            value={state.when.value}
            onInput={(e) => {
              const v = (e.currentTarget as HTMLInputElement).value;
              if (v) state.when.value = v;
            }}
          />
          <div class="chips" role="group" aria-label={t.whenPresets}>
            {t.presets.map(([label, value]) => (
              <button
                key={value}
                type="button"
                class="chip"
                onClick={() => (state.when.value = value)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}

      <button type="button" class="primary" disabled={!canPlan} onClick={() => ctl.planCurrent()}>
        {t.plan}
      </button>
      {!canPlan && <p class="hint">{t.needDestination}</p>}
    </section>
  );
}
