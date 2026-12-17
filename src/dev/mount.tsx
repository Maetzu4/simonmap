// Mounts the mapping tool (ARQUITECTURA §12): panel below the plan, the canvas tool, the forced
// top-down view, keyboard shortcuts and the IndexedDB drafts. Loaded only through import().
import { computed, effect, signal } from '@preact/signals';
import { render } from 'preact';
import type { Dataset } from '../core/index';
import type { Renderer } from '../engine/index';
import css from './dev.css?inline';
import { DevPanel } from './panel';
import { imageFromFile, placeholderImage } from './placeholder';
import { MappingSession, type Mode } from './session';
import { sourceFloors } from './sources';
import { openDraftStore, type DraftStore, type StoredDraft } from './storage';
import { devStrings as t } from './strings.es';
import { createMappingTool } from './tool';

export interface MappingMount {
  renderer: Renderer;
  /** Element below the plan where the panel goes. */
  panelHost: HTMLElement;
  dataset: Dataset;
}

const KEY_MODES: Record<string, Mode> = {
  v: 'select',
  n: 'node',
  u: 'edge',
  a: 'area',
  c: 'calib',
};
const hhmm = (ms: number): string =>
  new Date(ms).toLocaleTimeString('es-CO', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

export function attachMappingTool({ renderer, panelHost, dataset }: MappingMount): () => void {
  const style = document.createElement('style');
  style.textContent = css;
  document.head.appendChild(style);
  const root = document.createElement('div');
  panelHost.appendChild(root);

  const s = new MappingSession(dataset, sourceFloors());
  const active = signal(false);
  const message = signal('');
  const status = signal('');
  let msgTimer = 0;
  const say = (m: string): void => {
    message.value = m;
    window.clearTimeout(msgTimer);
    msgTimer = window.setTimeout(() => (message.value = ''), 6000);
  };
  const tool = createMappingTool(s, say);
  let discardArmedAt = -Infinity;
  const floorPath = computed(() => {
    const id = s.floorId.value;
    const fl = id ? dataset.floors.find((f) => f.id === id) : undefined;
    const b = fl ? dataset.buildings.find((x) => x.id === fl.buildingId) : undefined;
    const site = b ? dataset.sites.find((x) => x.id === b.siteId) : undefined;
    return fl && b && site ? `${site.name} · ${b.name} · ${fl.label}` : null;
  });

  let store: DraftStore | null = null;
  const storeReady = openDraftStore().then((st) => {
    store = st;
    if (!st) status.value = t.draftUnavailable;
  });
  let planBlob: { blob: Blob; name: string } | null = null;

  async function openFloor(floorId: string | null): Promise<void> {
    await storeReady;
    const draft: StoredDraft | null = floorId && store ? await store.get(floorId) : null;
    planBlob = null;
    s.open(floorId, draft);
    status.value = store ? '' : t.draftUnavailable;
    if (!draft) return;
    say(t.draftRestored(hhmm(draft.savedAt)));
    if (draft.baseDatasetVersion !== dataset.meta.datasetVersion) {
      say(t.draftOld(draft.baseDatasetVersion, dataset.meta.datasetVersion));
    }
    if (draft.planBlob && draft.planName) {
      planBlob = { blob: draft.planBlob, name: draft.planName };
      s.setImage(await imageFromFile(draft.planBlob, draft.planName));
    }
  }

  // Autosave (debounced) after every saved change.
  let saveTimer = 0;
  const stopSave = effect(() => {
    void s.revision.value;
    void s.calibPoints.value;
    void s.author.value;
    void s.note.value;
    const id = s.floorId.peek();
    const work = s.work.peek();
    if (!active.peek() || !id || !work || !store) return;
    window.clearTimeout(saveTimer);
    saveTimer = window.setTimeout(() => {
      const d: StoredDraft = {
        floorId: id,
        baseDatasetVersion: dataset.meta.datasetVersion,
        savedAt: Date.now(),
        work: s.work.peek() ?? work,
        calibPoints: s.calibPoints.peek(),
        planSrc: s.planSrc.peek(),
        author: s.author.peek(),
        note: s.note.peek(),
        ...(planBlob ? { planBlob: planBlob.blob, planName: planBlob.name } : {}),
      };
      store?.put(d).then(
        () => (status.value = t.draftSaved(hhmm(d.savedAt))),
        () => (status.value = t.draftUnavailable),
      );
    }, 500);
  });

  // Anything the overlay draws changed → one frame.
  const stopDraw = effect(() => {
    void s.work.value;
    void s.selection.value;
    void s.edgeFrom.value;
    void s.areaPts.value;
    void s.image.value;
    void s.display.value;
    void s.calibPoints.value;
    void s.planOpacity.value;
    void s.guides.value;
    renderer.invalidate();
  });

  const offView = renderer.on((e) => {
    if (e.type === 'view' && active.peek() && e.floorId !== s.floorId.peek()) {
      void openFloor(e.floorId);
    }
  });

  const onKey = (e: KeyboardEvent): void => {
    if (!active.peek()) return;
    const el = e.target as HTMLElement | null;
    if (el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      s.undo();
      e.preventDefault();
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      s.deleteSelection();
      e.preventDefault();
    } else if (e.key === 'Escape') {
      s.areaPts.value = [];
      s.edgeFrom.value = null;
      s.selection.value = null;
    } else if (!e.ctrlKey && !e.metaKey && !e.altKey && KEY_MODES[e.key.toLowerCase()]) {
      s.mode.value = KEY_MODES[e.key.toLowerCase()] as Mode;
    }
  };
  window.addEventListener('keydown', onKey);

  const toggle = (): void => {
    const on = !active.peek();
    active.value = on;
    panelHost.closest('.map-card')?.classList.toggle('mapping', on);
    renderer.setMappingMode(on);
    renderer.setTool(on ? tool : null);
    if (on) void openFloor(renderer.floorId);
  };

  const ui = (
    <DevPanel
      s={s}
      active={active}
      status={status}
      message={message}
      floorPath={floorPath}
      say={say}
      onToggle={toggle}
      onFile={(file) => {
        imageFromFile(file, file.name).then(
          (img) => {
            planBlob = { blob: file, name: file.name };
            s.setImage(img);
            s.revision.value++;
          },
          () => say(t.calibBadFile),
        );
      }}
      onPlaceholder={() => {
        const w = s.work.peek();
        const img = w ? placeholderImage(w, s.footprint) : null;
        if (!img) return;
        planBlob = null;
        s.setImage(img);
      }}
      onDiscard={() => {
        // Two taps instead of window.confirm(): modal dialogs are blocked in sandboxed frames.
        if (performance.now() - discardArmedAt > 5000) {
          discardArmedAt = performance.now();
          say(t.discardConfirm);
          return;
        }
        discardArmedAt = -Infinity;
        const id = s.floorId.peek();
        if (id) void store?.delete(id);
        planBlob = null;
        s.reset();
        status.value = '';
      }}
    />
  );
  render(ui, root);

  return () => {
    if (active.peek()) toggle();
    window.removeEventListener('keydown', onKey);
    window.clearTimeout(saveTimer);
    window.clearTimeout(msgTimer);
    stopSave();
    stopDraw();
    offView();
    render(null, root);
    root.remove();
    style.remove();
  };
}
