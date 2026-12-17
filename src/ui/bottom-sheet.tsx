// Collapsible bottom sheet (peek / half / full) over the full-screen plan. The handle is a real
// button (keyboard and screen readers cycle the heights); on touch it can also be dragged and
// snaps to the nearest height. Its measured height feeds the map framing (state.insetBottom).
import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { strings as t } from './strings.es';
import type { ConsoleState, SheetSnap } from './types';

const NEXT: Record<SheetSnap, SheetSnap> = { peek: 'half', half: 'full', full: 'peek' };

/** Height (px) → nearest snap, as a fraction of the viewport height. */
export function snapFor(heightPx: number, viewportPx: number): SheetSnap {
  const f = heightPx / Math.max(1, viewportPx);
  return f < 0.3 ? 'peek' : f < 0.72 ? 'half' : 'full';
}

export function BottomSheet({
  state,
  header,
  children,
}: {
  state: ConsoleState;
  header: ComponentChildren;
  children: ComponentChildren;
}) {
  const ref = useRef<HTMLElement>(null);
  const drag = useRef<{ y0: number; h0: number; moved: boolean } | null>(null);
  const skipClick = useRef(false);
  const snap = state.sheet.value;

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      state.insetBottom.value = Math.round(el.getBoundingClientRect().height);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const onDown = (e: PointerEvent): void => {
    const el = ref.current;
    if (!el || e.button > 0) return;
    drag.current = { y0: e.clientY, h0: el.getBoundingClientRect().height, moved: false };
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
  };
  const onMove = (e: PointerEvent): void => {
    const d = drag.current;
    const el = ref.current;
    if (!d || !el) return;
    const dy = e.clientY - d.y0;
    if (!d.moved && Math.abs(dy) < 6) return;
    d.moved = true;
    const max = window.innerHeight - state.insetTop.value - 8;
    el.style.height = `${Math.max(96, Math.min(max, d.h0 - dy))}px`;
    el.classList.add('dragging');
  };
  const onUp = (): void => {
    const d = drag.current;
    const el = ref.current;
    drag.current = null;
    if (!d || !el || !d.moved) return;
    const h = el.getBoundingClientRect().height;
    el.classList.remove('dragging');
    el.style.height = '';
    skipClick.current = true;
    state.sheet.value = snapFor(h, window.innerHeight);
  };

  return (
    <section
      ref={ref}
      class={`sheet snap-${snap}`}
      aria-label={t.sheetLabel}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && snap === 'full') state.sheet.value = 'half';
      }}
    >
      <div class="sheet-head">
        <button
          type="button"
          class="sheet-handle"
          aria-expanded={snap !== 'peek'}
          aria-controls="sheet-body"
          aria-label={t.sheetToggle(snap === 'full')}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
          onClick={() => {
            if (skipClick.current) {
              skipClick.current = false;
              return;
            }
            state.sheet.value = NEXT[snap];
          }}
        >
          <span class="grip" aria-hidden="true" />
        </button>
        {header}
      </div>
      <div id="sheet-body" class="sheet-body" tabIndex={-1}>
        {children}
      </div>
    </section>
  );
}
