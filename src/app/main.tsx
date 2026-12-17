// Entry point: assembles dataset, state and UI (ARQUITECTURA.md §4, app/ layer).
import { signal } from '@preact/signals';
import { render } from 'preact';
import basemapJson from '../../assets/urban/basemap.json';
import datasetJson from '../../dist-data/dataset.json';
import validationJson from '../../dist-data/validation.json';
import { checkIntegrity, loadDataset, type ValidationSummary } from '../core/index';
import type { Renderer } from '../engine/index';
import { AppShell, type ShellHooks } from '../ui/app-shell';
import '../ui/styles.css';
import { createController } from './controller';
import { loadDevModule } from './dev-loader';
import { appState, consoleState } from './store';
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

const ctl = createController(dataset, consoleState, basemapJson);
const root = document.getElementById('app');
if (root) render(<AppShell model={appState} state={consoleState} ctl={ctl} hooks={hooks} />, root);
