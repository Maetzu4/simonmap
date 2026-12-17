// Persisted preferences (ARQUITECTURA §11.2): route mode, theme and last site of departure.
// Everything here is expendable: storage may be missing, throw (sandboxed frames, private
// mode) or hold garbage, and then the defaults apply. Never stores the GPS position (P6).
import type { RouteMode } from '../core/index';
import type { ThemePref } from '../ui/types';

export interface Prefs {
  mode: RouteMode;
  theme: ThemePref;
  /** Last origin chosen as a whole site ("site:s1"); null if none. */
  site: string | null;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export const PREFS_KEY = 'simonmap.prefs.v1';
export const DEFAULT_PREFS: Prefs = { mode: 'standard', theme: 'auto', site: null };

const MODES: readonly string[] = ['standard', 'accessible'];
const THEMES: readonly string[] = ['auto', 'light', 'dark'];

/** Gets a storage without letting a SecurityError escape (sandboxed iframes throw on access). */
export function safeStorage(get: () => StorageLike | null | undefined): StorageLike | null {
  try {
    return get() ?? null;
  } catch {
    return null;
  }
}

export function loadPrefs(storage: StorageLike | null, knownSites: readonly string[]): Prefs {
  if (!storage) return { ...DEFAULT_PREFS };
  try {
    const raw = storage.getItem(PREFS_KEY);
    if (!raw) return { ...DEFAULT_PREFS };
    const v = JSON.parse(raw) as Record<string, unknown>;
    const site = typeof v.site === 'string' && knownSites.includes(v.site) ? v.site : null;
    return {
      mode:
        typeof v.mode === 'string' && MODES.includes(v.mode) ? (v.mode as RouteMode) : 'standard',
      theme:
        typeof v.theme === 'string' && THEMES.includes(v.theme) ? (v.theme as ThemePref) : 'auto',
      site,
    };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

/** Returns false if the preference could not be stored (the app goes on without it). */
export function savePrefs(storage: StorageLike | null, prefs: Prefs): boolean {
  if (!storage) return false;
  try {
    storage.setItem(PREFS_KEY, JSON.stringify(prefs));
    return true;
  } catch {
    return false;
  }
}
