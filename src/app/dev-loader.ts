// Loads dev/ on demand (ARQUITECTURA §12, REGLAS §1.5). Two paths, chosen at build time:
// - single target (production): vite-plugin-singlefile would inline any import() into the one
//   bundle, so dev/ is built apart (vite.dev.config.ts) and embedded by scripts/embed-dev.ts
//   as an inert <script type="text/plain">. It only becomes code when this function runs it.
// - pwa target and `pnpm dev`: a regular import() chunk.
// Either way the main bundle carries no dev/ code (scripts/check-dev-split.ts verifies it).
import type * as Dev from '../dev/index';

export type DevModule = typeof Dev;

const GLOBAL = '__simonmapDev';
const PAYLOAD_ID = 'wf-dev-src';

export function loadDevModule(): Promise<DevModule> {
  if (__BUILD_TARGET__ === 'single' && !import.meta.env.DEV) return runEmbedded();
  return import('../dev/index');
}

function runEmbedded(): Promise<DevModule> {
  const holder = window as unknown as Record<string, DevModule | undefined>;
  const ready = holder[GLOBAL];
  if (ready) return Promise.resolve(ready);
  const src = document.getElementById(PAYLOAD_ID)?.textContent;
  if (!src)
    return Promise.reject(new Error('Herramientas de desarrollo no incluidas en este build'));
  const script = document.createElement('script');
  script.textContent = src;
  document.head.appendChild(script);
  script.remove();
  const mod = holder[GLOBAL];
  return mod ? Promise.resolve(mod) : Promise.reject(new Error('No se pudo iniciar dev/'));
}
