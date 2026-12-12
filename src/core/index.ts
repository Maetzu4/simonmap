// core/ public API: pure TypeScript, no DOM (ARQUITECTURA.md §4).
export * from './dataset/index';
export * from './geo/index';
export * from './graph/index';
export * from './routing/index';
export * from './search/index';
export * from './steps/index';
export * from './errors';
export { fixedClock, clockFrom } from './clock';
export type { Clock } from './clock';
