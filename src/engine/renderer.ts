// Canvas 2D implementation of the Renderer interface (renderer-api.ts; ARQUITECTURA §7). It
// knows nothing about Preact: it receives a <canvas> and the dataset index; the UI talks to it
// through that small API and its events. This file only wires the pieces together: the camera
// director (director.ts), the paint order (layers/compose.ts), the input and the frame loop.
import type { DatasetIndex } from '../core/index';
import type { Viewport } from './camera/ops';
import { copyCamera } from './camera/state';
import { observeCanvas } from './canvas-observers';
import { Director } from './director';
import { bindDom, type DomBinding } from './gestures/bind-dom';
import { InputController, type InputHost } from './gestures/controller';
import { drawBase, drawOverlay } from './layers/compose';
import { createFrameState, setScreen } from './layers/frame';
import { measureLabels } from './layers/labels';
import { buildRouteGeometry, type RouteGeometry } from './layers/route-geometry';
import { pulsing } from './layers/draw-route';
import { buildScene, type Scene } from './layers/scene';
import { parseBasemap } from './layers/urban';
import { RouteTour } from './choreography/tour';
import { FRAME_AGAIN, FRAME_IDLE_ANIM, FRAME_INTERACTIVE, FrameLoop } from './loop';
import type { Renderer, RendererEvent, RendererOptions, TiltMode } from './renderer-api';
import { ToolHost } from './tool';

export function createCanvasRenderer(
  canvas: HTMLCanvasElement,
  index: DatasetIndex,
  opts: RendererOptions = {},
): Renderer {
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('Canvas 2D no disponible');
  const scene: Scene = buildScene(index, parseBasemap(opts.basemap));
  measureLabels(ctx, scene);
  const f = createFrameState(ctx);
  const vp: Viewport = { width: 1, height: 1 };
  const listeners = new Set<(e: RendererEvent) => void>();
  let route: RouteGeometry | null = null;
  let activeLeg = 0;
  let visible = true;
  let sized = false;
  let lastDefault: boolean | null = null;
  let lastTilt: TiltMode | null = null;
  const tour = new RouteTour();

  const emit = (e: RendererEvent): void => listeners.forEach((l) => l(e));
  const reduced = (): boolean => obs.reducedMotion;
  const dir = new Director(scene, f, vp, {
    now: () => performance.now(),
    reducedMotion: reduced,
    sized: () => sized,
    invalidate: () => loop.invalidate(),
    viewChanged: (force) => notifyView(force),
  });
  const { view, cam, animator } = dir;

  const host: InputHost = {
    camera: cam,
    viewport: vp,
    animator,
    limits: () => view.limits,
    now: () => performance.now(),
    reducedMotion: reduced,
    invalidate: () => loop.invalidate(),
    onTap: (x, y) => tap(x, y),
    onReset: () => dir.resetView(),
    onInterrupt: () => stopTour(),
  };
  const input = new InputController(host);
  const tools = new ToolHost(
    () => f.proj.update(cam, vp.width, vp.height, view.zRef),
    () => input.recognizer.pointerCount > 0,
    () => loop.invalidate(),
  );

  const draw = (now: number, dt: number): number => {
    let animating = animator.step(now, cam);
    dir.stepTransition();
    const next = route ? tour.tick(now, animating) : -1;
    const leg = route?.legs[next];
    if (leg) {
      activeLeg = next;
      dir.showLeg(leg);
      animating = animator.active;
      emit({ type: 'step', index: next });
    } else if (tour.consumeEnded()) emit({ type: 'preview', playing: false });
    const coasting = input.tick(dt);
    const touching = input.recognizer.pointerCount > 0;
    f.proj.update(cam, vp.width, vp.height, view.zRef);
    f.now = now;
    f.low = animating || coasting || touching;
    f.floor = view.floor;
    f.building = view.building;
    f.indoor = dir.indoor;
    f.semiFloor = view.semiFloor;
    f.semiBuilding = view.semiBuilding;
    f.animateDash = !reduced() && visible;
    f.bare = tools.tool !== null;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.fillStyle = f.pal.background;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    drawBase(f, scene);
    if (f.bare) tools.draw(ctx, f.proj, f.dpr);
    else drawOverlay(f, scene, route, activeLeg);
    const fade = animator.fadeAlpha(now);
    if (fade < 1) {
      setScreen(f);
      ctx.globalAlpha = 1 - fade;
      ctx.fillStyle = f.pal.background;
      ctx.fillRect(0, 0, vp.width, vp.height);
      ctx.globalAlpha = 1;
    }
    notifyView();
    let flags = 0;
    if (animating || coasting) flags |= FRAME_AGAIN;
    if (animating || coasting || touching) flags |= FRAME_INTERACTIVE;
    if ((route && f.animateDash) || tour.playing || pulsing(f)) flags |= FRAME_IDLE_ANIM;
    return flags;
  };
  const loop = new FrameLoop(draw);

  function stopTour(): void {
    if (tour.stop()) emit({ type: 'preview', playing: false });
  }

  function notifyView(force = false): void {
    const isDefault = view.isDefault(cam, vp);
    const t = dir.tiltPref;
    if (!force && isDefault === lastDefault && t === lastTilt) return;
    lastDefault = isDefault;
    lastTilt = t;
    emit({ type: 'view', floorId: view.floorId, isDefault, tilt: t });
  }

  function tap(x: number, y: number): void {
    if (tools.tap(x, y)) return;
    f.proj.update(cam, vp.width, vp.height, view.zRef);
    const area = view.hitArea(f.proj, x, y);
    f.selectedArea = area?.id ?? null;
    loop.invalidate();
    emit({
      type: 'tap',
      floorId: view.floorId,
      areaId: area?.id ?? null,
      poiId: area?.poiId ?? null,
    });
  }

  const binding: DomBinding = bindDom(canvas, input, tools);
  const obs = observeCanvas(canvas, {
    resize(w, h, dpr) {
      const wasDefault = !sized || view.isDefault(cam, vp);
      vp.width = w;
      vp.height = h;
      f.dpr = dpr;
      loop.stats.dpr = dpr;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      input.recognizer.setViewport(w, h);
      binding.refreshRect();
      view.update(vp);
      if (wasDefault) {
        copyCamera(view.defaultCam, cam);
        animator.cancel();
      }
      sized = true;
      loop.invalidate();
    },
    visible(on) {
      visible = on;
      if (on) loop.invalidate();
    },
    reducedMotion: () => loop.invalidate(),
  });
  view.update(vp);

  return {
    get floorId() {
      return view.floorId;
    },
    get stats() {
      return loop.stats;
    },
    get previewing() {
      return tour.playing;
    },
    showFloor(floorId, animate) {
      stopTour();
      dir.showFloor(floorId, animate);
    },
    setRoute(it, destPoiId = null) {
      stopTour();
      route = it ? buildRouteGeometry(index, scene, it, destPoiId) : null;
      activeLeg = 0;
      dir.clearLegState();
      f.highlightPoi = destPoiId;
      loop.invalidate();
    },
    setActiveStep(i) {
      // The preview itself announced this step: the leg is already playing.
      if (tour.playing && i === tour.index && i === activeLeg) return;
      stopTour();
      activeLeg = i;
      const leg = route?.legs[i];
      if (leg) dir.showLeg(leg);
      else loop.invalidate();
    },
    playRoute(from) {
      if (!route || route.legs.length === 0) return;
      const kinds = route.legs.map((l) => l.kind);
      tour.start(from ?? activeLeg, kinds);
      activeLeg = tour.index;
      const leg = route.legs[activeLeg];
      if (leg) dir.showLeg(leg);
      emit({ type: 'preview', playing: true });
      emit({ type: 'step', index: activeLeg });
    },
    stopRoute: () => stopTour(),
    setHighlight(poiId) {
      f.highlightPoi = poiId;
      loop.invalidate();
    },
    setTiltMode: (mode) => dir.setTiltMode(mode),
    zoomBy: (direction) => input.key(direction > 0 ? '+' : '-'),
    resetView: () => dir.resetView(),
    setInsets(ins) {
      const old = vp.inset;
      if (
        old &&
        old.top === ins.top &&
        old.right === ins.right &&
        old.bottom === ins.bottom &&
        old.left === ins.left
      )
        return;
      const wasDefault = !sized || view.isDefault(cam, vp);
      vp.inset = { ...ins };
      view.update(vp);
      if (wasDefault && !animator.active) {
        copyCamera(view.defaultCam, cam);
        notifyView(true);
      }
      loop.invalidate();
    },
    setPalette(p) {
      f.pal = p;
      loop.invalidate();
    },
    setShowNodes(on) {
      f.showNodes = on;
      loop.invalidate();
    },
    setMappingMode: (on) => dir.setMappingMode(on),
    setTool(tool) {
      tools.tool = tool;
      loop.invalidate();
    },
    invalidate: () => loop.invalidate(),
    refreshStats: () => loop.refreshStats(performance.now()),
    on(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    destroy() {
      loop.stop();
      obs.disconnect();
      binding.detach();
      listeners.clear();
    },
  };
}
