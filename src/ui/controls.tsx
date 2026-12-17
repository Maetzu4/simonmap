// Small persistent controls: the Estándar / Accesible switch, the theme button, the demo
// badge and the screen-reader announcer.
import { useSignal } from '@preact/signals';
import type { RouteMode } from '../core/index';
import { strings as t } from './strings.es';
import type { ConsoleController, ConsoleState, ThemePref } from './types';

export function ModeSwitch({ state, ctl }: { state: ConsoleState; ctl: ConsoleController }) {
  const set = (m: RouteMode): void => {
    if (state.mode.value === m) return;
    state.mode.value = m;
    if (state.plan.value) ctl.planCurrent();
  };
  return (
    <div class="mode-switch" role="radiogroup" aria-label={t.modeLegend}>
      {(['standard', 'accessible'] as const).map((m) => {
        const on = state.mode.value === m;
        return (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={on}
            class={on ? 'on' : ''}
            title={m === 'accessible' ? t.modeAccessibleHint : undefined}
            onClick={() => set(m)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
                e.preventDefault();
                set(m === 'standard' ? 'accessible' : 'standard');
                const sib = (e.currentTarget as HTMLElement).parentElement?.querySelector(
                  `[aria-checked="false"]`,
                );
                (sib as HTMLElement | null)?.focus();
              }
            }}
          >
            {m === 'accessible' && (
              <span class="icon" aria-hidden="true">
                ♿
              </span>
            )}
            {m === 'standard' ? t.modeStandard : t.modeAccessible}
          </button>
        );
      })}
    </div>
  );
}

const NEXT_THEME: Record<ThemePref, ThemePref> = { auto: 'light', light: 'dark', dark: 'auto' };
function ThemeIcon({ pref }: { pref: ThemePref }) {
  const common = { width: 22, height: 22, viewBox: '0 0 24 24', 'aria-hidden': true } as const;
  if (pref === 'light')
    return (
      <svg {...common} fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
        <circle cx="12" cy="12" r="4.5" />
        <path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8" />
      </svg>
    );
  if (pref === 'dark')
    return (
      <svg {...common} fill="currentColor">
        <path d="M20.5 14.6A8.5 8.5 0 0 1 9.4 3.5a8.5 8.5 0 1 0 11.1 11.1z" />
      </svg>
    );
  return (
    <svg {...common}>
      <circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="2" />
      <path d="M12 3.5a8.5 8.5 0 0 1 0 17z" fill="currentColor" />
    </svg>
  );
}

export function ThemeButton({ state }: { state: ConsoleState }) {
  const th = state.theme.value;
  return (
    <button
      type="button"
      class="icon-btn"
      aria-label={t.themeLabel[th]}
      title={t.themeLabel[th]}
      onClick={() => (state.theme.value = NEXT_THEME[th])}
    >
      <ThemeIcon pref={th} />
    </button>
  );
}

/** Applies the theme to <html> (the map palette follows data-theme, ui/map-palette.ts). */
export function applyTheme(pref: ThemePref, root: HTMLElement = document.documentElement): void {
  if (pref === 'auto') delete root.dataset.theme;
  else root.dataset.theme = pref;
}

/** Discreet "Mapa demostrativo" badge (D-35): shown only while campus.demo exists. */
export function DemoBadge({ label, note }: { label: string; note?: string | undefined }) {
  const open = useSignal(false);
  return (
    <div class="demo">
      <button
        type="button"
        class="demo-badge"
        aria-expanded={open.value}
        aria-controls="demo-note"
        title={t.demoBadgeHint}
        onClick={() => (open.value = !open.value)}
      >
        {label || t.demoBadge}
      </button>
      {open.value && note && (
        <p id="demo-note" class="demo-note" role="note">
          {note}
        </p>
      )}
    </div>
  );
}

export function Announcer({ state }: { state: ConsoleState }) {
  return (
    <div class="sr-only" role="status" aria-live="polite" aria-atomic="true">
      {state.announce.value}
    </div>
  );
}
