// "¿A dónde vas?": search box, results with full hierarchy, chosen destination.
import { useComputed } from '@preact/signals';
import type { SearchResult } from '../core/index';
import { strings as t } from './strings.es';
import type { ConsoleController, ConsoleState } from './types';

export function SearchPanel({ state, ctl }: { state: ConsoleState; ctl: ConsoleController }) {
  const view = useComputed(() => ctl.search(state.query.value));
  const dest = state.destination.value;
  const choose = (r: SearchResult): void => {
    state.destination.value = r;
    state.plan.value = null;
  };

  return (
    <section class="card" aria-labelledby="h-search">
      <h2 id="h-search">{t.searchTitle}</h2>
      <label class="field" for="q">
        <span>{t.searchLabel}</span>
        <input
          id="q"
          type="search"
          autocomplete="off"
          spellcheck={false}
          value={state.query.value}
          onInput={(e) => (state.query.value = (e.currentTarget as HTMLInputElement).value)}
        />
      </label>
      <p class="hint">{t.searchHint}</p>

      {state.query.value.trim() !== '' && (
        <div aria-live="polite">
          {view.value.message && <p class="message">{view.value.message}</p>}
          {view.value.results.length === 0 && !view.value.message && (
            <p class="hint">{t.searchEmpty}</p>
          )}
          <ul class="results">
            {view.value.results.map((r) => (
              <li key={r.id}>
                <button
                  type="button"
                  class={dest?.id === r.id ? 'result chosen' : 'result'}
                  aria-pressed={dest?.id === r.id}
                  onClick={() => choose(r)}
                >
                  <strong>{r.title}</strong>
                  <span class="path">{r.path}</span>
                  <span class="tag">{t.matchLabel[r.match] ?? r.match}</span>
                  {r.floors && (
                    <span class="floors">
                      {t.floorsOf}: {r.floors.map((f) => f.label).join(' · ')}
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {dest && (
        <p class="chosen-dest">
          <span class="label">{t.chosen}:</span> <strong>{dest.title}</strong>{' '}
          <span class="path">{dest.path}</span>
          {dest.kind !== 'poi' && <span class="message">{t.notRoutable}</span>}
        </p>
      )}
    </section>
  );
}
