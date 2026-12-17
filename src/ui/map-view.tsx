// The full-screen plan: owns the <canvas> and the Renderer and mirrors the state into it
// (destination → its floor; route → drawn; active step → framed). Floating controls on the
// right (≥ 44 px, never on the left edge, REGLAS §5.2); block and floor picker under the search
// bar. The checklist stays the primary interface (P5); the map is complementary.
import { signal, useSignal, useSignalEffect, type Signal } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import { createCanvasRenderer, type Renderer, type RendererEvent } from '../engine/index';
import { FloorPicker } from './floor-picker';
import { FollowMapButton, FollowPill } from './follow-controls';
import { pagePalette, watchTheme } from './map-palette';
import { strings as t } from './strings.es';
import type { ConsoleController, ConsoleState } from './types';

export interface MapHooks {
  /**
   * Called once the renderer exists (app/ attaches dev tools here): `overlayHost` floats over
   * the plan, `panelHost` sits in the sheet (mapping tool panel, ARQUITECTURA §12).
   */
  onReady?: (renderer: Renderer, overlayHost: HTMLElement, panelHost: HTMLElement) => void;
}

/** What the sheet needs from the map: the renderer (for "Ver recorrido") and its state. */
export interface MapLink {
  renderer: Signal<Renderer | null>;
  previewing: Signal<boolean>;
}

export const createMapLink = (): MapLink => ({ renderer: signal(null), previewing: signal(false) });

/** Width kept free on the right for the floating controls (map framing). */
const CONTROLS_W = 64;
/** Height of the block/floor row under the search bar. */
const PICKER_H = 52;

export function MapView({
  state,
  ctl,
  map,
  hooks,
  panelHost,
  onPickPoi,
}: {
  state: ConsoleState;
  ctl: ConsoleController;
  map: MapLink;
  hooks?: MapHooks;
  panelHost: { current: HTMLElement | null };
  onPickPoi: (poiId: string) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const rRef = useRef<Renderer | null>(null);
  const ready = useSignal(false);
  const floorId = useSignal<string | null>(null);
  const isDefault = useSignal(true);
  const is2d = useSignal(false);
  const index = ctl.index;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const r = createCanvasRenderer(canvas, index, { basemap: ctl.basemap });
    rRef.current = r;
    map.renderer.value = r;
    r.setPalette(pagePalette());
    const off = r.on((e: RendererEvent) => {
      if (e.type === 'view') {
        floorId.value = e.floorId;
        isDefault.value = e.isDefault;
        is2d.value = e.tilt === '2d';
      } else if (e.type === 'tap') {
        if (e.poiId) onPickPoi(e.poiId);
      } else if (e.type === 'step') {
        // The preview moved on: the checklist follows (the renderer ignores the echo).
        state.activeLeg.value = e.index;
      } else {
        map.previewing.value = e.playing;
      }
    });
    const unwatch = watchTheme(() => r.setPalette(pagePalette()));
    r.showFloor(null, false);
    ready.value = true;
    if (overlayRef.current && panelHost.current) {
      hooks?.onReady?.(r, overlayRef.current, panelHost.current);
    }
    return () => {
      off();
      unwatch();
      r.destroy();
      rRef.current = null;
      map.renderer.value = null;
    };
  }, [index]);

  // Floating UI covers the top and the bottom of the canvas: framing avoids it (D-36).
  // Coalesced to one update per frame while the sheet animates or is dragged.
  useSignalEffect(() => {
    const top = state.insetTop.value + PICKER_H;
    const sheet = state.insetBottom.value;
    if (!ready.value) return;
    const id = requestAnimationFrame(() => {
      const vh = window.innerHeight || 800;
      rRef.current?.setInsets({
        top,
        right: CONTROLS_W,
        bottom: Math.min(sheet, vh * 0.6),
        left: 0,
      });
    });
    return () => cancelAnimationFrame(id);
  });

  // Destination chosen → show its floor (POI, floor or block).
  useSignalEffect(() => {
    const dest = state.destination.value;
    const r = rRef.current;
    if (!ready.value || !r || !dest) return;
    let target: string | null | undefined;
    if (dest.kind === 'poi') target = index.pois.get(dest.id)?.floorId;
    else if (dest.kind === 'floor') target = dest.id;
    else target = index.floorsByBuilding.get(dest.id)?.[0]?.id;
    r.setHighlight(dest.kind === 'poi' ? dest.id : null);
    if (target && !state.plan.peek()) r.showFloor(target);
  });

  // Followed position → marker with its accuracy halo (D-39). The camera moves only once, on
  // the first fix and when no route is on screen, so the person sees where they are.
  const revealed = useRef(false);
  useSignalEffect(() => {
    const tr = state.track.value;
    const r = rRef.current;
    if (!ready.value || !r) return;
    if (tr.status !== 'on') {
      revealed.current = false;
      r.setUserLocation(null);
      return;
    }
    r.setUserLocation({ x: tr.x, y: tr.y, accuracyM: tr.accuracyM, stale: tr.stale });
    if (revealed.current) return;
    revealed.current = true;
    if (!state.plan.peek()?.ok) r.reveal(tr.x, tr.y, Math.max(40, tr.accuracyM * 2));
  });

  // Computed route → drawn; active step → framed on its floor.
  const lastPlan = useRef<unknown>(undefined);
  useSignalEffect(() => {
    const plan = state.plan.value;
    const leg = state.activeLeg.value;
    const r = rRef.current;
    if (!ready.value || !r) return;
    if (plan !== lastPlan.current) {
      lastPlan.current = plan;
      const dest = state.destination.peek();
      r.setRoute(plan?.ok ? plan.itinerary : null, dest?.kind === 'poi' ? dest.id : null);
    }
    if (plan?.ok) r.setActiveStep(leg);
  });

  const floor = floorId.value ? index.floors.get(floorId.value) : undefined;
  const building = floor ? index.buildings.get(floor.buildingId) : undefined;
  const site = building ? index.sites.get(building.siteId) : undefined;
  const where =
    floor && building && site ? `${site.name} · ${building.name} · ${floor.label}` : t.overviewPath;
  const plan = state.plan.value;
  const playing = map.previewing.value;

  return (
    <div class="map-layer">
      <canvas ref={canvasRef} class="map-canvas" tabIndex={0} aria-label={t.mapLabel} />
      <div ref={overlayRef} class="map-overlay" />
      <div class="where-row">
        <FloorPicker
          index={index}
          floorId={floorId.value}
          onPick={(id) => rRef.current?.showFloor(id)}
        />
        <span class="sr-only" aria-live="polite">
          {where}
        </span>
      </div>
      <FollowPill state={state} ctl={ctl} />
      <div class="map-controls" role="group" aria-label={t.mapLabel.split('.')[0]}>
        {plan?.ok && (
          <button
            type="button"
            class={playing ? 'map-btn preview on' : 'map-btn preview'}
            aria-label={playing ? t.previewStopLabel : t.previewPlayLabel}
            aria-pressed={playing}
            onClick={() => {
              const r = rRef.current;
              if (!r) return;
              if (playing) r.stopRoute();
              else r.playRoute(state.activeLeg.value);
            }}
          >
            <span aria-hidden="true">{playing ? '■' : '▶'}</span>
          </button>
        )}
        <FollowMapButton state={state} ctl={ctl} />
        {!isDefault.value && (
          <button
            type="button"
            class="map-btn"
            aria-label={t.resetView}
            title={t.resetView}
            onClick={() => rRef.current?.resetView()}
          >
            <span aria-hidden="true">⌖</span>
          </button>
        )}
        <button
          type="button"
          class="map-btn"
          aria-label={t.tiltLabel(is2d.value)}
          aria-pressed={is2d.value}
          onClick={() => rRef.current?.setTiltMode(is2d.value ? 'iso' : '2d')}
        >
          {is2d.value ? t.tiltIso : t.tilt2d}
        </button>
        <button
          type="button"
          class="map-btn"
          aria-label={t.zoomIn}
          onClick={() => rRef.current?.zoomBy(1)}
        >
          +
        </button>
        <button
          type="button"
          class="map-btn"
          aria-label={t.zoomOut}
          onClick={() => rRef.current?.zoomBy(-1)}
        >
          −
        </button>
      </div>
    </div>
  );
}
