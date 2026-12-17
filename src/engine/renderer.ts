// Canvas 2D implementation of the Renderer interface (renderer-api.ts; ARQUITECTURA §7). It
// knows nothing about Preact: it receives a <canvas> and the dataset index; the UI talks to it
// through that small API and its events.
import type { DatasetIndex } from '../core/index';
import { CameraAnimator } from './camera/animator';
import { frameBounds } from './camera/ops';
import { copyCamera, createCamera, TILT_2D, TILT_ISO, ZOOM_MAX } from './camera/state';
import { bindDom, type DomBinding } from './gestures/bind-dom';
import { InputController, type InputHost } from './gestures/controller';
import { drawActiveFloor, drawInactiveBuildings, drawStreets } from './layers/draw-buildings';
import { drawMarkers, drawRoute } from './layers/draw-route';
import { createFrameState, setScreen } from './layers/frame';
import { drawLabels, measureLabels } from './layers/labels';
import { buildRouteGeometry, type RouteGeometry } from './layers/route-geometry';
import { buildScene, type Scene } from './layers/scene';
import { FRAME_AGAIN, FRAME_IDLE_ANIM, FRAME_INTERACTIVE, FrameLoop } from './loop';
import type { Renderer, RendererEvent, TiltMode } from './renderer-api';
import { ToolHost } from './tool';
import { ViewModel } from './view';

const MAX_DPR = 2;
const LEG_MIN_SIZE_M = 18;

export function createCanvasRenderer(canvas: HTMLCanvasElement, index: DatasetIndex): Renderer {
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('Canvas 2D no disponible');
  const scene: Scene = buildScene(index);
  measureLabels(ctx, scene);
  const view = new ViewModel(scene);
  const cam = createCamera();
  const target = createCamera();
  const animator = new CameraAnimator();
  const f = createFrameState(ctx);
  const vp = { width: 1, height: 1 };
  const listeners = new Set<(e: RendererEvent) => void>();
  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  let reduced = motionQuery.matches;
  let route: RouteGeometry | null = null;
  let activeLeg = 0;
  let visible = true;
  let sized = false;
  let lastDefault: boolean | null = null;
  let lastTilt: TiltMode | null = null;
  let tiltPref: TiltMode = 'iso';

  const emit = (e: RendererEvent): void => listeners.forEach((l) => l(e));
  const tiltOf = (m: TiltMode): number => (m === '2d' ? TILT_2D : TILT_ISO);

  const host: InputHost = {
    camera: cam,
    viewport: vp,
    animator,
    limits: () => view.limits,
    now: () => performance.now(),
    reducedMotion: () => reduced,
    invalidate: () => loop.invalidate(),
    onTap: (x, y) => tap(x, y),
    onReset: () => resetView(),
  };
  const input = new InputController(host);
  const tools = new ToolHost(
    () => f.proj.update(cam, vp.width, vp.height, view.zRef),
    () => input.recognizer.pointerCount > 0,
    () => loop.invalidate(),
  );

  const draw = (now: number, dt: number): number => {
    const animating = animator.step(now, cam);
    const coasting = input.tick(dt);
    const touching = input.recognizer.pointerCount > 0;
    f.proj.update(cam, vp.width, vp.height, view.zRef);
    f.now = now;
    f.low = animating || coasting || touching;
    f.floor = view.floor;
    f.building = view.building;
    f.animateDash = !reduced && visible;
    f.bare = tools.tool !== null;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.fillStyle = f.pal.background;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    drawStreets(f, scene);
    drawInactiveBuildings(f, scene);
    drawActiveFloor(f);
    if (f.bare) {
      tools.draw(ctx, f.proj, f.dpr);
    } else {
      drawRoute(f, route, activeLeg);
      drawMarkers(f, route);
      drawLabels(f, scene, null);
    }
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
    if (route && f.animateDash) flags |= FRAME_IDLE_ANIM;
    return flags;
  };
  const loop = new FrameLoop(draw);

  function notifyView(force = false): void {
    const isDefault = view.isDefault(cam, vp);
    const t = tiltPref;
    if (!force && isDefault === lastDefault && t === lastTilt) return;
    lastDefault = isDefault;
    lastTilt = t;
    emit({ type: 'view', floorId: view.floorId, isDefault, tilt: t });
  }

  function flyTo(animate: boolean): void {
    if (!sized || !animate) {
      copyCamera(target, cam);
      animator.cancel();
    } else {
      animator.animate(cam, target, performance.now(), reduced, { viewportWidth: vp.width });
    }
    loop.invalidate();
  }

  function showFloor(floorId: string | null, animate = true): void {
    view.setFloor(floorId);
    view.update(vp);
    copyCamera(view.defaultCam, target);
    target.tilt = tiltOf(tiltPref);
    flyTo(animate);
    notifyView(true);
  }

  function resetView(): void {
    tiltPref = view.mapping ? '2d' : 'iso';
    view.update(vp);
    copyCamera(view.defaultCam, target);
    flyTo(true);
  }

  function setActiveStep(i: number): void {
    activeLeg = i;
    const leg = route?.legs[i];
    if (!leg) return loop.invalidate();
    const prevBuilding = view.building;
    const changed = view.setFloor(leg.viewFloorId);
    view.update(vp);
    copyCamera(cam, target);
    target.tilt = tiltOf(tiltPref);
    if (!view.floor || view.mapping) target.azimuth = 0;
    else if (view.building !== prevBuilding) target.azimuth = view.building?.defaultAzimuth ?? 0;
    const b = leg.bbox;
    const cx = (b.minX + b.maxX) / 2;
    const cy = (b.minY + b.maxY) / 2;
    const hw = Math.max(LEG_MIN_SIZE_M, b.maxX - b.minX) / 2;
    const hh = Math.max(LEG_MIN_SIZE_M, b.maxY - b.minY) / 2;
    frameBounds(
      target,
      vp,
      { minX: cx - hw, minY: cy - hh, maxX: cx + hw, maxY: cy + hh },
      56,
      ZOOM_MAX - 2,
    );
    flyTo(true);
    if (changed) notifyView(true);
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

  // Size: ResizeObserver gives the CSS size without forcing layout (REGLAS §4.3).
  const ro = new ResizeObserver((entries) => {
    const r = entries[0]?.contentRect;
    if (!r || r.width < 1 || r.height < 1) return;
    const wasDefault = !sized || view.isDefault(cam, vp);
    const dpr = Math.min(MAX_DPR, window.devicePixelRatio || 1);
    vp.width = r.width;
    vp.height = r.height;
    f.dpr = dpr;
    loop.stats.dpr = dpr;
    canvas.width = Math.round(r.width * dpr);
    canvas.height = Math.round(r.height * dpr);
    input.recognizer.setViewport(r.width, r.height);
    binding.refreshRect();
    view.update(vp);
    if (wasDefault) {
      copyCamera(view.defaultCam, cam);
      animator.cancel();
    }
    sized = true;
    loop.invalidate();
  });
  const io = new IntersectionObserver((entries) => {
    visible = entries[0]?.isIntersecting ?? true;
    if (visible) loop.invalidate();
  });
  const onMotion = (e: MediaQueryListEvent): void => {
    reduced = e.matches;
    loop.invalidate();
  };
  const binding: DomBinding = bindDom(canvas, input, tools);
  motionQuery.addEventListener('change', onMotion);
  ro.observe(canvas);
  io.observe(canvas);
  view.update(vp);

  return {
    get floorId() {
      return view.floorId;
    },
    get stats() {
      return loop.stats;
    },
    showFloor,
    setRoute(it, destPoiId = null) {
      route = it ? buildRouteGeometry(index, scene, it, destPoiId) : null;
      activeLeg = 0;
      f.highlightPoi = destPoiId;
      loop.invalidate();
    },
    setActiveStep,
    setHighlight(poiId) {
      f.highlightPoi = poiId;
      loop.invalidate();
    },
    setTiltMode(mode) {
      if (view.mapping) return;
      tiltPref = mode;
      copyCamera(cam, target);
      target.tilt = tiltOf(mode);
      flyTo(true);
    },
    zoomBy(direction) {
      input.key(direction > 0 ? '+' : '-');
    },
    resetView,
    setPalette(p) {
      f.pal = p;
      loop.invalidate();
    },
    setShowNodes(on) {
      f.showNodes = on;
      loop.invalidate();
    },
    setMappingMode(on) {
      view.mapping = on;
      tiltPref = on ? '2d' : 'iso';
      view.update(vp);
      copyCamera(cam, target);
      target.tilt = tiltOf(tiltPref);
      target.azimuth = on ? 0 : (view.building?.defaultAzimuth ?? 0);
      flyTo(true);
      notifyView(true);
    },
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
      ro.disconnect();
      io.disconnect();
      binding.detach();
      motionQuery.removeEventListener('change', onMotion);
      listeners.clear();
    },
  };
}
