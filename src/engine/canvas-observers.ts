// DOM observers of the map canvas: size (ResizeObserver gives the CSS size without forcing
// layout, REGLAS §4.3), visibility (IntersectionObserver pauses the dash animation off-screen)
// and prefers-reduced-motion. Split out of renderer.ts (REGLAS §2).

const MAX_DPR = 2;

export interface CanvasObserverHandlers {
  /** CSS size and the device pixel ratio (capped at 2). */
  resize(width: number, height: number, dpr: number): void;
  visible(on: boolean): void;
  reducedMotion(on: boolean): void;
}

export interface CanvasObservers {
  readonly reducedMotion: boolean;
  disconnect(): void;
}

export function observeCanvas(
  canvas: HTMLCanvasElement,
  h: CanvasObserverHandlers,
): CanvasObservers {
  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  let reduced = motionQuery.matches;
  const ro = new ResizeObserver((entries) => {
    const r = entries[0]?.contentRect;
    if (!r || r.width < 1 || r.height < 1) return;
    h.resize(r.width, r.height, Math.min(MAX_DPR, window.devicePixelRatio || 1));
  });
  const io = new IntersectionObserver((entries) => {
    h.visible(entries[0]?.isIntersecting ?? true);
  });
  const onMotion = (e: MediaQueryListEvent): void => {
    reduced = e.matches;
    h.reducedMotion(reduced);
  };
  motionQuery.addEventListener('change', onMotion);
  ro.observe(canvas);
  io.observe(canvas);
  return {
    get reducedMotion() {
      return reduced;
    },
    disconnect() {
      ro.disconnect();
      io.disconnect();
      motionQuery.removeEventListener('change', onMotion);
    },
  };
}
