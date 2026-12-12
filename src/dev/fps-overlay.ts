// Dev overlay (ARQUITECTURA §12, §14): FPS and render time of the last interactive burst, so
// the ≥ 50 FPS / ≤ 8 ms budget can be checked on the phone. Loaded with import() only.
import type { Renderer } from '../engine/index';

const fmt = (n: number, d = 1): string => n.toFixed(d).replace('.', ',');

export function attachFpsOverlay(renderer: Renderer, host: HTMLElement): () => void {
  const box = document.createElement('div');
  box.className = 'fps-overlay';
  box.setAttribute('aria-hidden', 'true');
  host.appendChild(box);
  renderer.setShowNodes(true);
  const update = (): void => {
    const s = renderer.refreshStats();
    const state = s.interacting ? 'en movimiento' : s.fps > 0 ? 'reposo · último gesto' : 'reposo';
    box.textContent =
      s.fps > 0
        ? `${Math.round(s.fps)} FPS · ${fmt(s.frameMs)} ms (máx ${fmt(s.worstMs)}) · DPR ${s.dpr} · ${state}`
        : `FPS: mueve el plano · DPR ${s.dpr}`;
    box.classList.toggle('bad', s.fps > 0 && (s.fps < 50 || s.frameMs > 8));
  };
  update();
  // A text readout refreshed twice per second; it does not animate the map.
  const timer = window.setInterval(update, 500);
  return () => {
    window.clearInterval(timer);
    renderer.setShowNodes(false);
    box.remove();
  };
}
