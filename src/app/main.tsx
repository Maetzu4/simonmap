// Entry point: assembles dataset, state and UI (ARQUITECTURA.md §4, app/ layer).
import { signal } from '@preact/signals';
import { render } from 'preact';
import basemapJson from '../../assets/urban/basemap.json';
import datasetJson from '../../dist-data/dataset.json';
import validationJson from '../../dist-data/validation.json';
import { effect } from '@preact/signals';
import { checkIntegrity, loadDataset, type ValidationSummary } from '../core/index';
import type { Renderer } from '../engine/index';
import { browserLocationSource } from '../location/index';
import { registerServiceWorker } from '../pwa/index';
import { AppShell, type ShellHooks } from '../ui/app-shell';
import '../ui/styles.css';
import { createController } from './controller';
import { loadDevModule } from './dev-loader';
import { loadPrefs, safeStorage, savePrefs } from './prefs';
import { appState, consoleState } from './store';
import { simulatedGps } from './sim-walk';
import { readUrlParams } from './url-params';

const dataset = loadDataset(datasetJson);
const params = readUrlParams(window.location.search, window.location.hash);

appState.value = {
  dataset,
  integrity: checkIntegrity(dataset),
  validation: validationJson as unknown as ValidationSummary,
  appVersion: __APP_VERSION__,
  buildTarget: __BUILD_TARGET__,
  embed: params.embed,
};

// Dev tools (§12): ?dev=1, #dev=1, or 7 taps on the version (hosts that drop URL parameters,
// such as a Claude artifact). Never in embed mode. dev/ is only reached through import().
const devEnabled = signal(false);
let mapRenderer: { r: Renderer; overlay: HTMLElement; panel: HTMLElement } | null = null;
let detachDev: (() => void) | null = null;

function enableDev(): void {
  if (params.embed || devEnabled.value) return;
  devEnabled.value = true;
  attachDev();
}

function attachDev(): void {
  if (!devEnabled.value || !mapRenderer || detachDev) return;
  const { r, overlay, panel } = mapRenderer;
  detachDev = () => undefined; // pending: the module is still loading
  void loadDevModule().then((m) => {
    if (mapRenderer?.r !== r) return;
    const offFps = m.attachFpsOverlay(r, overlay);
    const offMap = m.attachMappingTool({ renderer: r, panelHost: panel, dataset });
    detachDev = () => {
      offMap();
      offFps();
    };
  });
}

let taps = 0;
let lastTap = 0;
const hooks: ShellHooks = {
  devEnabled,
  onVersionTap: () => {
    const now = performance.now();
    taps = now - lastTap < 1500 ? taps + 1 : 1;
    lastTap = now;
    if (taps >= 7) enableDev();
  },
  map: {
    onReady: (r, overlay, panel) => {
      detachDev?.();
      detachDev = null;
      mapRenderer = { r, overlay, panel };
      attachDev();
    },
  },
};

if (params.dev) enableDev();

// Preferences (§11.2): mode, theme and last site survive a reload when storage works.
const storage = safeStorage(() => window.localStorage);
const prefs = loadPrefs(
  storage,
  dataset.sites.map((s) => `site:${s.id}`),
);
consoleState.mode.value = prefs.mode;
consoleState.theme.value = prefs.theme;
if (prefs.site) consoleState.origin.value = prefs.site;
effect(() => {
  const origin = consoleState.origin.value;
  savePrefs(storage, {
    mode: consoleState.mode.value,
    theme: consoleState.theme.value,
    site: origin.startsWith('site:') ? origin : (prefs.site ?? null),
  });
});

// GPS only on an explicit "Usar mi ubicación" / "Seguir mi ubicación" (§10, REGLAS §5.5);
// `gps=0` switches it off and `gps=sim` replays a walk between the sites instead (D-39).
const geo = 'geolocation' in navigator ? navigator.geolocation : undefined;
const now = (): number => Date.now();
const location = params.gpsSim
  ? simulatedGps(dataset, now)
  : params.gps && geo
    ? browserLocationSource(geo)
    : null;
const ctl = createController(dataset, consoleState, basemapJson, { location, now });

// Service worker: pwa target only (the single build never registers it, D-37).
if (__BUILD_TARGET__ === 'pwa') {
  void registerServiceWorker({
    target: __BUILD_TARGET__,
    embed: params.embed,
    isSecureContext: window.isSecureContext,
    container: 'serviceWorker' in navigator ? navigator.serviceWorker : undefined,
  });
}
const root = document.getElementById('app');
if (root) render(<AppShell model={appState} state={consoleState} ctl={ctl} hooks={hooks} />, root);
