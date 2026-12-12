// Page layout: test console (F1) + collapsible data status (F0).
import type { ReadonlySignal } from '@preact/signals';
import { ItineraryView } from './itinerary-view';
import { RouteForm } from './route-form';
import { SearchPanel } from './search-panel';
import { StatusPanel, type ShellModel } from './status-panel';
import { strings as t } from './strings.es';
import type { ConsoleController, ConsoleState } from './types';

export type { ShellModel } from './status-panel';

export function AppShell(props: {
  model: ReadonlySignal<ShellModel | null>;
  state: ConsoleState;
  ctl: ConsoleController;
}) {
  const m = props.model.value;
  if (!m) return null;
  return (
    <main id="inicio" class={m.embed ? 'shell embed' : 'shell'}>
      {!m.embed && (
        <header class="hero">
          <h1>{t.appName}</h1>
          <p class="tagline">
            {t.tagline} · <span class="ver">v{m.appVersion}</span>
          </p>
        </header>
      )}
      <p class="notice">{t.phaseNotice}</p>
      <div class="grid">
        <div>
          <SearchPanel state={props.state} ctl={props.ctl} />
          <RouteForm state={props.state} ctl={props.ctl} />
        </div>
        <ItineraryView state={props.state} />
      </div>
      <p class="hint">{t.placeholderNote}</p>
      <StatusPanel model={m} />
    </main>
  );
}
