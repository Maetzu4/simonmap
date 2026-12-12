// Entry point: assembles dataset, state and UI (ARQUITECTURA.md §4, app/ layer).
import { render } from 'preact';
import datasetJson from '../../dist-data/dataset.json';
import validationJson from '../../dist-data/validation.json';
import { checkIntegrity, loadDataset, type ValidationSummary } from '../core/index';
import { AppShell } from '../ui/app-shell';
import '../ui/styles.css';
import { createController } from './controller';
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

const ctl = createController(dataset, consoleState);
const root = document.getElementById('app');
if (root) render(<AppShell model={appState} state={consoleState} ctl={ctl} />, root);
