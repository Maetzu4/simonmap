// "¿A dónde vas?": the floating search box at the top, and its results (shown in the sheet).
// Every result shows its full hierarchy (§9.4).
import type { Signal } from '@preact/signals';
import type { SearchResult } from '../core/index';
import { strings as t } from './strings.es';
import type { ConsoleState, SearchView } from './types';

export function SearchBar({
  state,
  searching,
}: {
  state: ConsoleState;
  searching: Signal<boolean>;
}) {
  const q = state.query.value;
  return (
    <form
      class="search"
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        (document.activeElement as HTMLElement | null)?.blur();
      }}
    >
      <span class="search-icon" aria-hidden="true">
        ⌕
      </span>
      <input
        id="q"
        type="search"
        enterKeyHint="search"
        autocomplete="off"
        autocapitalize="characters"
        spellcheck={false}
        aria-label={t.searchLabel}
        placeholder={t.searchPlaceholder}
        value={q}
        onInput={(e) => {
          state.query.value = (e.currentTarget as HTMLInputElement).value;
          searching.value = true;
          if (state.sheet.value === 'peek') state.sheet.value = 'half';
        }}
        onFocus={() => {
          if (q.trim()) searching.value = true;
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            state.query.value = '';
            searching.value = false;
          }
        }}
      />
      {q && (
        <button
          type="button"
          class="icon-btn clear"
          aria-label={t.searchClear}
          onClick={() => {
            state.query.value = '';
            state.destination.value = null;
            state.plan.value = null;
            searching.value = false;
            document.getElementById('q')?.focus();
          }}
        >
          <span aria-hidden="true">×</span>
        </button>
      )}
    </form>
  );
}

export function ResultsList({
  view,
  chosenId,
  onChoose,
}: {
  view: SearchView;
  chosenId: string | null;
  onChoose: (r: SearchResult) => void;
}) {
  return (
    <div class="results-wrap">
      <h2 class="sheet-title">{t.searchTitle}</h2>
      {view.message && <p class="message">{view.message}</p>}
      {view.results.length === 0 && !view.message && <p class="hint">{t.searchEmpty}</p>}
      {view.results.length > 0 && <p class="hint">{t.resultsCount(view.results.length)}</p>}
      <ul class="results">
        {view.results.map((r) => (
          <li key={r.id}>
            <button
              type="button"
              class={chosenId === r.id ? 'result chosen' : 'result'}
              aria-current={chosenId === r.id ? 'true' : undefined}
              onClick={() => onChoose(r)}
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
  );
}

/** Quick destinations on the home sheet: they fill the search box. */
export function Suggestions({ onPick }: { onPick: (query: string) => void }) {
  return (
    <div>
      <h2 class="sheet-title">{t.suggestionsTitle}</h2>
      <div class="chips" role="list">
        {t.suggestions.map(([q, label]) => (
          <span role="listitem" key={q}>
            <button type="button" class="chip" onClick={() => onPick(q)}>
              {label}
            </button>
          </span>
        ))}
      </div>
      <p class="hint">{t.searchHint}</p>
    </div>
  );
}
