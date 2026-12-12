// Page layout: search + route form, the plan (F2) + checklist, and the collapsible data status.
import type { ReadonlySignal } from '@preact/signals';
import { ItineraryView } from './itinerary-view';
import { MapView, type MapHooks } from './map-view';
import { RouteForm } from './route-form';
import { SearchPanel } from './search-panel';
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

export function AppShell(props: {
  model: ReadonlySignal<ShellModel | null>;
  state: ConsoleState;
  ctl: ConsoleController;
  hooks?: ShellHooks;
}) {
  const m = props.model.value;
  if (!m) return null;
  const h = props.hooks ?? {};
  return (
    <main id="inicio" class={m.embed ? 'shell embed' : 'shell'}>
      {!m.embed && (
        <header class="hero">
          <h1>{t.appName}</h1>
          <p class="tagline">
            {t.tagline} ·{' '}
            <span class="ver" onClick={h.onVersionTap}>
              v{m.appVersion}
            </span>
          </p>
        </header>
      )}
      <p class="notice">{t.phaseNotice}</p>
      {h.devEnabled?.value && (
        <p class="hint" role="status">
          {t.devOn}
        </p>
      )}
      <div class="grid">
        <div>
          <SearchPanel state={props.state} ctl={props.ctl} />
          <RouteForm state={props.state} ctl={props.ctl} />
        </div>
        <div>
          <MapView state={props.state} ctl={props.ctl} {...(h.map ? { hooks: h.map } : {})} />
          <ItineraryView state={props.state} />
        </div>
      </div>
      <p class="hint">{t.placeholderNote}</p>
      <StatusPanel model={m} />
    </main>
  );
}
