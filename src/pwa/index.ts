// pwa/ public API (ARQUITECTURA §13, destino A): registration for the app, builders for the build.
export { registerServiceWorker } from './register';
export type { SwEnv, SwStatus } from './register';
export { buildManifest, buildServiceWorker, CACHE_PREFIX } from './sw-source';
export type { ManifestInput, SwBuild } from './sw-source';
