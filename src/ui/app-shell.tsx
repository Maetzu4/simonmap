// Mobile layout (F6): the plan fills the screen; a floating search bar on top; a collapsible
// bottom sheet for results, origin, the persistent Estándar / Accesible switch and the steps;
// controls on the right. One polite live region announces route, steps, peak and location.
import { useComputed, useSignal, useSignalEffect, type ReadonlySignal } from '@preact/signals';
import { useEffect, useMemo, useRef } from 'preact/hooks';
import type { SearchResult } from '../core/index';
import { BottomSheet } from './bottom-sheet';
import { Announcer, applyTheme, DemoBadge, ModeSwitch, ThemeButton } from './controls';
import { ItineraryView } from './itinerary-view';
import { createMapLink, MapView, type MapHooks } from './map-view';
import { PlacePanel } from './place-panel';
import { ResultsList, SearchBar, Suggestions } from './search-bar';
import { StatusPanel, type ShellModel } from './status-panel';
import { strings as t } from './strings.es';
import type { ConsoleController, ConsoleState } from './types';

export type { ShellModel } from './status-panel';

export interface ShellHooks {
  map?: MapHooks;
  /** Taps on the version number (7 in a row enable the dev tools, ARQUITECTURA §12). */
  onVersionTap?: () => void;
  devEnabled?: ReadonlySignal<boolean>;
}

type Stage = 'home' | 'results' | 'place' | 'route';

export function AppShell(props: {
  model: ReadonlySignal<ShellModel | null>;
  state: ConsoleState;
  ctl: ConsoleController;
  hooks?: ShellHooks;
}) {
  const { state, ctl } = props;
  const searching = useSignal(false);
  const map = useMemo(createMapLink, []);
  const topRef = useRef<HTMLElement>(null);
  const devRef = useRef<HTMLDivElement>(null);
  const view = useComputed(() => ctl.search(state.query.value));

  useSignalEffect(() => applyTheme(state.theme.value));

  useEffect(() => {
    const el = topRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      state.insetTop.value = Math.round(el.getBoundingClientRect().bottom);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const q = state.query.value.trim();
  const plan = state.plan.value;
  const stage: Stage =
    searching.value && q ? 'results' : plan ? 'route' : state.destination.value ? 'place' : 'home';
  // A new stage (or a new route) starts at the top of the sheet.
  useEffect(() => {
    document.getElementById('sheet-body')?.scrollTo?.({ top: 0 });
  }, [stage, plan]);

  const m = props.model.value;
  if (!m) return null;
  const h = props.hooks ?? {};

  const choose = (r: SearchResult): void => {
    state.destination.value = r;
    state.query.value = r.title;
    state.plan.value = null;
    searching.value = false;
    if (state.sheet.value === 'peek') state.sheet.value = 'half';
  };
  const pickPoi = (poiId: string): void => {
    const r = ctl.poiResult(poiId);
    if (r) choose(r);
  };

  const demo = m.dataset.campus.demo;

  return (
    <div
      // `map-card` lets dev/ find the plan container and toggle `.mapping` (mount.tsx).
      class={m.embed ? 'app map-card embed' : 'app map-card'}
      data-sheet={state.sheet.value}
      style={{
        '--top-h': `${state.insetTop.value}px`,
        '--sheet-h': `${state.insetBottom.value}px`,
      }}
    >
      <a class="skip" href="#sheet-body">
        {t.skipToSteps}
      </a>
      <MapView
        state={state}
        ctl={ctl}
        map={map}
        panelHost={devRef}
        onPickPoi={pickPoi}
        {...(h.map ? { hooks: h.map } : {})}
      />
      <header ref={topRef} class="topbar">
        <h1 class="sr-only">{t.appName}</h1>
        <div class="topbar-row">
          <SearchBar state={state} searching={searching} />
          <ThemeButton state={state} />
        </div>
        {demo && <DemoBadge label={demo.label} note={demo.note} />}
      </header>

      <BottomSheet state={state} header={<ModeSwitch state={state} ctl={ctl} />}>
        {stage === 'results' && (
          <ResultsList
            view={view.value}
            chosenId={state.destination.value?.id ?? null}
            onChoose={choose}
          />
        )}
        {stage === 'place' && <PlacePanel state={state} ctl={ctl} />}
        {stage === 'route' && <ItineraryView state={state} ctl={ctl} map={map} />}
        {stage === 'home' && (
          <>
            <Suggestions
              onPick={(query) => {
                state.query.value = query;
                searching.value = true;
                state.sheet.value = 'half';
              }}
            />
            <details class="about">
              <summary>{t.aboutTitle}</summary>
              <p>{t.aboutText}</p>
              {demo?.note && <p class="demo-note">{demo.note}</p>}
              <p class="hint">
                <span class="ver" onClick={h.onVersionTap}>
                  {t.versionLine(m.appVersion, m.dataset.meta.datasetVersion)}
                </span>
              </p>
              <StatusPanel model={m} />
            </details>
          </>
        )}
        {h.devEnabled?.value && (
          <p class="hint" role="status">
            {t.devOn}
          </p>
        )}
        <div ref={devRef} class="dev-slot" />
      </BottomSheet>
      <Announcer state={state} />
    </div>
  );
}
