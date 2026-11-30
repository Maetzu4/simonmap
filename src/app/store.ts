// Global app state (REGLAS §1.3): signals only, created once by app/main.
import { signal } from '@preact/signals';
import type { ShellModel } from '../ui/app-shell';

export type AppState = ShellModel;

/** Null until the dataset is loaded and checked. */
export const appState = signal<AppState | null>(null);
