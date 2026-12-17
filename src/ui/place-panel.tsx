// Destination chosen: where it is, where you leave from (list, "Usar mi ubicación" or "Seguir
// mi ubicación"), the
// departure time (to try peak hours) and "Cómo llegar". The mode switch is in the sheet header.
import { canOfferLocation, FollowButton } from './follow-controls';
import { strings as t } from './strings.es';
import type { ConsoleController, ConsoleState } from './types';

export function PlacePanel({ state, ctl }: { state: ConsoleState; ctl: ConsoleController }) {
  const dest = state.destination.value;
  if (!dest) return null;
  const groups = [...new Set(ctl.origins.map((o) => o.group))];
  const loc = state.locate.value;
  const canPlan = dest.kind === 'poi';
  const custom = state.when.value !== 'now';

  return (
    <div class="place">
      <h2 class="sheet-title place-title">{dest.title}</h2>
      <p class="path">{dest.path}</p>
      {!canPlan && <p class="message">{t.notRoutable}</p>}

      {canPlan && (
        <>
          <label class="field" for="origin">
            <span>{t.originLabel}</span>
            <select
              id="origin"
              value={state.origin.value}
              onChange={(e) => (state.origin.value = (e.currentTarget as HTMLSelectElement).value)}
            >
              {loc.status === 'ok' && (
                <optgroup label={t.originMineGroup}>
                  <option value={loc.nodeId}>{loc.label}</option>
                </optgroup>
              )}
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

          {canOfferLocation(state, ctl) && (
            <div class="locate-row">
              <button
                type="button"
                class="secondary locate"
                disabled={loc.status === 'busy'}
                onClick={() => void ctl.locate()}
              >
                <span aria-hidden="true">◎ </span>
                {loc.status === 'busy' ? t.locating : t.useMyLocation}
              </button>
              <FollowButton state={state} ctl={ctl} />
            </div>
          )}
          {loc.status === 'error' && <p class="message">{t.locateError[loc.reason]}</p>}
          {loc.status === 'ok' && (
            <p class="hint">
              {t.locateOk(loc.label, Math.round(loc.distanceM))} {t.locationPrivacy}
            </p>
          )}

          <details class="when">
            <summary>
              {t.whenLegend}:{' '}
              <strong>{custom ? state.when.value.replace('T', ' ') : t.whenNow}</strong>
            </summary>
            <fieldset class="seg">
              <legend class="sr-only">{t.whenLegend}</legend>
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
                      aria-pressed={state.when.value === value}
                      onClick={() => (state.when.value = value)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </details>

          <button type="button" class="primary" onClick={() => ctl.planCurrent()}>
            {t.howToGet}
          </button>
        </>
      )}
    </div>
  );
}
