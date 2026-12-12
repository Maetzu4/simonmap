// DOM binding: Pointer Events only (REGLAS §4.5), wheel, keyboard and iOS containment
// (ARQUITECTURA §7.6). Layout is read on pointerdown / wheel start / resize, never per frame.
import { wheelZoomDelta } from './desktop';
import type { InputController } from './controller';

export interface DomBinding {
  /** Call after the canvas moved or resized. */
  refreshRect(): void;
  detach(): void;
}

export function bindDom(canvas: HTMLCanvasElement, ctl: InputController): DomBinding {
  let left = 0;
  let top = 0;
  const refreshRect = (): void => {
    const r = canvas.getBoundingClientRect();
    left = r.left;
    top = r.top;
  };
  refreshRect();

  const onDown = (e: PointerEvent): void => {
    if (e.pointerType === 'mouse' && e.button !== 0 && e.button !== 2) return;
    refreshRect();
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // Capture can fail in sandboxed frames; the gesture still works while over the canvas.
    }
    const rotate = e.pointerType === 'mouse' && (e.button === 2 || e.shiftKey);
    ctl.recognizer.down(e.pointerId, e.clientX - left, e.clientY - top, e.timeStamp, rotate);
  };
  const onMove = (e: PointerEvent): void => {
    if (ctl.recognizer.pointerCount === 0) return;
    ctl.recognizer.move(e.pointerId, e.clientX - left, e.clientY - top, e.timeStamp);
  };
  const onUp = (e: PointerEvent): void => ctl.recognizer.up(e.pointerId, e.timeStamp);
  const onCancel = (e: PointerEvent): void => ctl.recognizer.cancel(e.pointerId);

  let wheelRectAt = -Infinity;
  const onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    if (e.timeStamp - wheelRectAt > 250) refreshRect();
    wheelRectAt = e.timeStamp;
    const dz = wheelZoomDelta(e.deltaY, e.deltaMode, e.ctrlKey, window.innerHeight);
    ctl.wheel(dz, e.clientX - left, e.clientY - top);
  };
  const onKey = (e: KeyboardEvent): void => {
    if (e.altKey || e.metaKey || e.ctrlKey) return;
    if (ctl.key(e.key)) e.preventDefault();
  };
  const prevent = (e: Event): void => e.preventDefault();

  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove, { passive: true });
  canvas.addEventListener('pointerup', onUp, { passive: true });
  canvas.addEventListener('pointercancel', onCancel, { passive: true });
  canvas.addEventListener('lostpointercapture', onCancel, { passive: true });
  canvas.addEventListener('wheel', onWheel, { passive: false });
  canvas.addEventListener('keydown', onKey);
  canvas.addEventListener('contextmenu', prevent);
  // iOS Safari: block the native page pinch (non-standard event).
  canvas.addEventListener('gesturestart', prevent);
  window.addEventListener('scroll', refreshRect, { passive: true, capture: true });

  return {
    refreshRect,
    detach() {
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onCancel);
      canvas.removeEventListener('lostpointercapture', onCancel);
      canvas.removeEventListener('wheel', onWheel);
      canvas.removeEventListener('keydown', onKey);
      canvas.removeEventListener('contextmenu', prevent);
      canvas.removeEventListener('gesturestart', prevent);
      window.removeEventListener('scroll', refreshRect, { capture: true });
    },
  };
}
