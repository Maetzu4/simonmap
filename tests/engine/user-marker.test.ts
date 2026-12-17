// F7 (D-39): the user's position on the plan — dot plus accuracy halo, grey when stale, drawn
// between the route markers and the labels, and never moving the camera.
import { describe, expect, it } from 'vitest';
import { createCamera } from '../../src/engine/camera/index';
import { Director } from '../../src/engine/director';
import { setUserMark } from '../../src/engine/layers/draw-user';
import { FRAME_AGAIN, FRAME_IDLE_ANIM, FRAME_INTERACTIVE, frameFlags } from '../../src/engine/loop';
import {
  createFrameState,
  DARK_PALETTE,
  drawUser,
  LAYER_ORDER,
  buildScene,
  LIGHT_PALETTE,
  USER_DOT_PX,
  type FrameState,
} from '../../src/engine/layers/index';
import { runtimeOf } from '../helpers/runtime';

interface Call {
  fn: string;
  args: number[];
  fillStyle: unknown;
  strokeStyle: unknown;
  alpha: unknown;
}

function recording(): { f: FrameState; calls: Call[] } {
  const calls: Call[] = [];
  const st: Record<string | symbol, unknown> = { globalAlpha: 1 };
  const ctx = new Proxy(st, {
    get(t, k) {
      if (k in t) return t[k];
      return (...args: number[]) =>
        calls.push({
          fn: String(k),
          args,
          fillStyle: t.fillStyle,
          strokeStyle: t.strokeStyle,
          alpha: t.globalAlpha,
        });
    },
    set(t, k, v) {
      t[k] = v;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  const f = createFrameState(ctx);
  f.proj.update(createCamera({ zoom: 3, cx: 100, cy: 50 }), 393, 852, 0);
  return { f, calls };
}

describe('marcador de posición del usuario', () => {
  it('apagado no dibuja nada', () => {
    const { f, calls } = recording();
    drawUser(f);
    expect(calls).toEqual([]);
  });

  it('halo de precisión en metros del mundo y punto de tamaño fijo en pantalla', () => {
    const { f, calls } = recording();
    Object.assign(f, { userOn: true, userX: 100, userY: 50, userAccuracyM: 12, userStale: false });
    drawUser(f);
    const arcs = calls.filter((c) => c.fn === 'arc');
    expect(arcs).toHaveLength(2);
    expect(arcs[0]?.args.slice(0, 3)).toEqual([100, 50, 12]); // world space: metres
    expect(arcs[1]?.args[2]).toBe(USER_DOT_PX); // screen space: pixels
    const fills = calls.filter((c) => c.fn === 'fill');
    expect(fills.map((c) => [c.fillStyle, c.alpha])).toEqual([
      [LIGHT_PALETTE.user, 0.18],
      [LIGHT_PALETTE.user, 1],
    ]);
    // The halo is traced with the world transform, then filled in screen space.
    const transforms = calls.filter((c) => c.fn === 'setTransform');
    expect(transforms).toHaveLength(2);
  });

  it('una lectura vieja se pinta en gris; el halo nunca es menor que el punto', () => {
    const { f, calls } = recording();
    Object.assign(f, { userOn: true, userX: 0, userY: 0, userAccuracyM: 0.5, userStale: true });
    drawUser(f);
    const [halo] = calls.filter((c) => c.fn === 'arc');
    expect((halo?.args[2] ?? 0) * f.proj.scale).toBeGreaterThan(USER_DOT_PX);
    expect(calls.find((c) => c.fn === 'fill')?.fillStyle).toBe(LIGHT_PALETTE.userStale);
    expect(DARK_PALETTE.user).not.toBe(DARK_PALETTE.userStale);
  });

  it('capa propia entre los marcadores de la ruta y las etiquetas', () => {
    const i = LAYER_ORDER.indexOf('user');
    expect(LAYER_ORDER[i - 1]).toBe('markers');
    expect(LAYER_ORDER[i + 1]).toBe('labels');
  });

  it('reveal: lleva el punto al centro libre sin acercar más que el zoom actual', () => {
    const scene = buildScene(runtimeOf().index);
    const f = createFrameState(new Proxy({}, { get: () => () => undefined }) as never);
    const d = new Director(
      scene,
      f,
      { width: 393, height: 852 },
      {
        now: () => 0,
        reducedMotion: () => true, // no animation: the camera lands at once
        sized: () => true,
        invalidate: () => undefined,
        viewChanged: () => undefined,
      },
    );
    d.showFloor(null, false);
    const zoom = d.cam.zoom;
    d.reveal(65, 30, 40);
    expect(d.cam.cx).toBeCloseTo(65, 0);
    expect(d.cam.cy).toBeCloseTo(30, 0);
    expect(d.cam.zoom).toBeLessThanOrEqual(zoom + 1e-9);
    expect(d.view.floorId).toBeNull();
  });

  it('setUserMark guarda la marca sin asignar memoria y frameFlags conserva las banderas', () => {
    const { f } = recording();
    setUserMark(f, { x: 3, y: 4, accuracyM: 9, stale: true });
    expect([f.userOn, f.userX, f.userY, f.userAccuracyM, f.userStale]).toEqual([
      true,
      3,
      4,
      9,
      true,
    ]);
    setUserMark(f, null);
    expect(f.userOn).toBe(false);
    expect(frameFlags(true, false, false)).toBe(FRAME_AGAIN | FRAME_INTERACTIVE);
    expect(frameFlags(false, true, true)).toBe(FRAME_INTERACTIVE | FRAME_IDLE_ANIM);
    expect(frameFlags(false, false, false)).toBe(0);
  });
});
