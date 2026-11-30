// Entry point: assembles dataset, state and UI (ARQUITECTURA.md §4, app/ layer).
import { render } from 'preact';
import datasetJson from '../../dist-data/dataset.json';
import validationJson from '../../dist-data/validation.json';
import { checkIntegrity, type Dataset, type ValidationSummary } from '../core/dataset/index';
import { AppShell } from '../ui/app-shell';
import '../ui/styles.css';
import { appState } from './store';
import { readUrlParams } from './url-params';

const dataset = datasetJson as unknown as Dataset;
const params = readUrlParams(window.location.search, window.location.hash);

appState.value = {
  dataset,
  integrity: checkIntegrity(dataset),
  validation: validationJson as unknown as ValidationSummary,
  appVersion: __APP_VERSION__,
  buildTarget: __BUILD_TARGET__,
  embed: params.embed,
};

const root = document.getElementById('app');
if (root) render(<AppShell state={appState} />, root);
