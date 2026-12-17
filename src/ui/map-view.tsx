// The interactive plan (F2). Owns the <canvas> and the Renderer, and mirrors the console state
// into it: chosen destination → its floor; computed route → drawn; active step → framed.
// The checklist stays the primary interface (P5); the map is complementary.
import { useSignal, useSignalEffect } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import { createCanvasRenderer, type Renderer, type RendererEvent } from '../engine/index';
import { FloorPicker } from './floor-picker';
import { pagePalette, watchTheme } from './map-palette';
import { strings as t } from './strings.es';
import type { ConsoleController, ConsoleState } from './types';

export interface MapHooks {
  /**
   * Called once the renderer exists (app/ attaches dev tools here): `overlayHost` floats over
   * the plan, `panelHost` sits below it (mapping tool panel, ARQUITECTURA §12).
   */
  onReady?: (renderer: Renderer, overlayHost: HTMLElement, panelHost: HTMLElement) => void;
}

export function MapView({
  state,
  ctl,
  hooks,
}: {
  state: ConsoleState;
  ctl: ConsoleController;
  hooks?: MapHooks;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const devSlotRef = useRef<HTMLDivElement>(null);
  const rRef = useRef<Renderer | null>(null);
  const ready = useSignal(false);
  const floorId = useSignal<string | null>(null);
  const isDefault = useSignal(true);
  const is2d = useSignal(false);
  const previewing = useSignal(false);
  const tapped = useSignal<{ poiId: string | null } | null>(null);
  const index = ctl.index;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const r = createCanvasRenderer(canvas, index, { basemap: ctl.basemap });
    rRef.current = r;
    r.setPalette(pagePalette());
    const off = r.on((e: RendererEvent) => {
      if (e.type === 'view') {
        floorId.value = e.floorId;
        isDefault.value = e.isDefault;
        is2d.value = e.tilt === '2d';
      } else if (e.type === 'tap') {
        tapped.value = e.areaId ? { poiId: e.poiId } : null;
      } else if (e.type === 'step') {
        // The preview moved on: the checklist follows (the renderer ignores the echo).
        state.activeLeg.value = e.index;
      } else {
        previewing.value = e.playing;
      }
    });
    const unwatch = watchTheme(() => r.setPalette(pagePalette()));
    r.showFloor(null, false);
    ready.value = true;
    if (overlayRef.current && devSlotRef.current) {
      hooks?.onReady?.(r, overlayRef.current, devSlotRef.current);
    }
    return () => {
      off();
      unwatch();
      r.destroy();
      rRef.current = null;
    };
  }, [index]);

  // Destination chosen in the search box → show its floor (POI, floor or block).
  useSignalEffect(() => {
    const dest = state.destination.value;
    const r = rRef.current;
    if (!ready.value || !r || !dest) return;
    let target: string | null | undefined;
    if (dest.kind === 'poi') target = index.pois.get(dest.id)?.floorId;
    else if (dest.kind === 'floor') target = dest.id;
    else target = index.floorsByBuilding.get(dest.id)?.[0]?.id;
    r.setHighlight(dest.kind === 'poi' ? dest.id : null);
    if (target) r.showFloor(target);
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
      tapped.value = null;
    }
    if (plan?.ok) r.setActiveStep(leg);
  });

  const floor = floorId.value ? index.floors.get(floorId.value) : undefined;
  const building = floor ? index.buildings.get(floor.buildingId) : undefined;
  const site = building ? index.sites.get(building.siteId) : undefined;
  const where =
    floor && building && site ? `${site.name} · ${building.name} · ${floor.label}` : t.overviewPath;
  const tappedPoi = tapped.value?.poiId ? index.pois.get(tapped.value.poiId) : undefined;

  const goHere = (): void => {
    if (!tappedPoi) return;
    const res = ctl.poiResult(tappedPoi.id);
    if (!res) return;
    state.destination.value = res;
    state.query.value = tappedPoi.code ?? tappedPoi.name;
    state.plan.value = null;
  };

  return (
    <section class="card map-card" aria-labelledby="h-map">
      <div class="map-head">
        <h2 id="h-map">{t.mapTitle}</h2>
        <FloorPicker
          index={index}
          floorId={floorId.value}
          onPick={(id) => rRef.current?.showFloor(id)}
        />
      </div>
      <p class="map-where" aria-live="polite">
        {where}
      </p>
      <div class="map-frame">
        <canvas ref={canvasRef} class="map-canvas" tabIndex={0} aria-label={t.mapLabel} />
        <div ref={overlayRef} class="map-overlay" />
        <div class="map-controls">
          {state.plan.value?.ok && (
            <button
              type="button"
              class="map-btn preview"
              aria-label={previewing.value ? t.previewStopLabel : t.previewPlayLabel}
              aria-pressed={previewing.value}
              onClick={() => {
                const r = rRef.current;
                if (!r) return;
                if (previewing.value) r.stopRoute();
                else r.playRoute(state.activeLeg.value);
              }}
            >
              {previewing.value ? t.previewStop : t.previewPlay}
            </button>
          )}
          {!isDefault.value && (
            <button type="button" class="map-btn reset" onClick={() => rRef.current?.resetView()}>
              {t.resetView}
            </button>
          )}
          <div class="map-stack">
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
            <button
              type="button"
              class="map-btn"
              aria-label={t.tiltLabel(is2d.value)}
              aria-pressed={is2d.value}
              onClick={() => rRef.current?.setTiltMode(is2d.value ? 'iso' : '2d')}
            >
              {is2d.value ? t.tiltIso : t.tilt2d}
            </button>
          </div>
        </div>
      </div>
      {tapped.value && (
        <p class="map-tapped" aria-live="polite">
          <span class="label">{t.tapped}:</span>{' '}
          {tappedPoi ? (
            <>
              <strong>
                {tappedPoi.code ? `${tappedPoi.name} (${tappedPoi.code})` : tappedPoi.name}
              </strong>{' '}
              <button type="button" class="chip" onClick={goHere}>
                {t.goHere}
              </button>
            </>
          ) : (
            <span>{t.noPlaceHere}</span>
          )}
        </p>
      )}
      <p class="hint">{t.mapHint}</p>
      <div ref={devSlotRef} class="dev-slot" />
    </section>
  );
}
