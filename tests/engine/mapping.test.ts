// Mapping mode (ARQUITECTURA §12) in engine/: top-down 2D default view with North up, rotation
// locked in gestures and keys, and the ToolHost that hands pointers to a map tool first.
import { describe, expect, it } from 'vitest';
import {
  CameraAnimator,
  createCamera,
  Projection,
  TILT_2D,
  type CameraState,
} from '../../src/engine/camera/index';
import { InputController, type InputHost } from '../../src/engine/gestures/index';
import { buildScene } from '../../src/engine/layers/index';
import { ToolHost, type MapTool, type ToolPointer } from '../../src/engine/tool';
import { ViewModel } from '../../src/engine/view';
import { runtimeOf } from '../helpers/runtime';

const scene = buildScene(runtimeOf().index);
const vp = { width: 390, height: 520 };

function host(cam: CameraState, rotationLocked: boolean): InputHost {
  return {
    camera: cam,
    viewport: { width: 400, height: 700 },
    animator: new CameraAnimator(),
    limits: () => ({
      bounds: { minX: -100, minY: -100, maxX: 100, maxY: 100 },
      zoomMin: 0,
      zoomMax: 6,
      rotationLocked,
    }),
    now: () => 0,
    reducedMotion: () => true,
    invalidate: () => undefined,
    onTap: () => undefined,
    onReset: () => undefined,
  };
}

describe('engine/view · modo mapeo', () => {
  it('la vista por defecto pasa a 2D cenital con el norte arriba y bloquea el giro', () => {
    const view = new ViewModel(scene);
    view.setFloor('s1.c.p2'); // defaultAzimuth 37
    view.mapping = true;
    view.update(vp);
    expect(view.defaultCam.tilt).toBe(TILT_2D);
    expect(view.defaultCam.azimuth).toBe(0);
    expect(view.limits.rotationLocked).toBe(true);
    view.mapping = false;
    view.update(vp);
    expect(view.defaultCam.azimuth).toBe(37);
    expect(view.limits.rotationLocked).toBe(false);
  });
});

describe('engine/gestures · giro bloqueado', () => {
  it('ni el gesto de dos dedos ni Q/E cambian el azimut en modo mapeo', () => {
    const cam = createCamera({ azimuth: 0, tilt: TILT_2D, zoom: 3 });
    const ctl = new InputController(host(cam, true));
    ctl.rotate(40, 200, 300);
    expect(ctl.key('q')).toBe(true);
    expect(cam.azimuth).toBe(0);
    const free = createCamera({ azimuth: 0, zoom: 3 });
    new InputController(host(free, false)).rotate(40, 200, 300);
    expect(free.azimuth).not.toBe(0);
  });
});

describe('engine/tool · ToolHost', () => {
  const cam = createCamera({ cx: 10, cy: 20, zoom: 3, azimuth: 0, tilt: TILT_2D });
  const proj = new Projection();
  const make = (tool: MapTool, busy = false): { th: ToolHost; frames: number } => {
    const out = { th: null as unknown as ToolHost, frames: 0 };
    out.th = new ToolHost(
      () => proj.update(cam, 400, 400, 0),
      () => busy,
      () => void out.frames++,
    );
    out.th.tool = tool;
    return out;
  };

  it('entrega los punteros que la herramienta reclama, en metros SITE, y solo esos', () => {
    const seen: ToolPointer[] = [];
    const tool: MapTool = {
      pointerDown: (p) => (seen.push(p), p.shift),
      pointerMove: (p) => void seen.push(p),
      pointerUp: (p) => void seen.push(p),
      draw: () => undefined,
    };
    const h = make(tool);
    expect(h.th.down(1, 200, 200, false)).toBe(false); // not claimed → gestures get it
    expect(h.th.move(1, 210, 200, false)).toBe(false);
    expect(h.th.down(2, 200, 200, true)).toBe(true);
    expect(seen.at(-1)?.wx).toBeCloseTo(10, 9);
    expect(seen.at(-1)?.wy).toBeCloseTo(20, 9);
    expect(h.th.move(2, 216, 200, true)).toBe(true);
    expect(seen.at(-1)?.wx).toBeCloseTo(12, 9); // 16 px at 2^3 px/m
    expect(h.th.up(2, 216, 200, true)).toBe(true);
    expect(h.th.up(2, 216, 200, true)).toBe(false);
    expect(h.frames).toBeGreaterThan(0);
  });

  it('no arranca una edición si ya hay un gesto en curso', () => {
    const h = make({ pointerDown: () => true, draw: () => undefined }, true);
    expect(h.th.down(1, 10, 10, false)).toBe(false);
  });

  it('el toque solo se consume si la herramienta lo pide', () => {
    expect(make({ tap: () => true, draw: () => undefined }).th.tap(5, 5)).toBe(true);
    expect(make({ draw: () => undefined }).th.tap(5, 5)).toBe(false);
  });
});
