// Map palette from the page theme: light or dark base, with the page's own background, ink and
// accent read from its CSS custom properties, so the canvas matches the rest of the UI.
import { DARK_PALETTE, LIGHT_PALETTE, type Palette } from '../engine/index';

export function isDarkTheme(): boolean {
  const forced = document.documentElement.dataset.theme;
  if (forced === 'dark') return true;
  if (forced === 'light') return false;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

export function pagePalette(): Palette {
  const base = isDarkTheme() ? DARK_PALETTE : LIGHT_PALETTE;
  const css = getComputedStyle(document.documentElement);
  const v = (name: string, fallback: string): string =>
    css.getPropertyValue(name).trim() || fallback;
  return {
    ...base,
    routeActive: v('--accent', base.routeActive),
    label: v('--ink', base.label),
    labelHalo: v('--surface', base.labelHalo),
    labelMuted: v('--muted', base.labelMuted),
  };
}

/** Calls `onChange` when the colour scheme or the forced theme changes. Returns a disposer. */
export function watchTheme(onChange: () => void): () => void {
  const mq = window.matchMedia('(prefers-color-scheme: dark)');
  mq.addEventListener('change', onChange);
  const mo = new MutationObserver(onChange);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  return () => {
    mq.removeEventListener('change', onChange);
    mo.disconnect();
  };
}
