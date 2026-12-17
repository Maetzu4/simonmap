// The mapping tool panel (below the plan): enter/exit, modes, selection editors, calibration,
// live validation and the wfPatch export with a selectable textarea (the clipboard and
// downloads may be blocked inside a Claude artifact, ARQUITECTURA §13.3).
import type { ReadonlySignal } from '@preact/signals';
import { useRef } from 'preact/hooks';
import type { NodeKind } from '../core/index';
import { patchFileName, patchIsEmpty, patchJson, summarize } from './model/export';
import { CalibrationPanel, ValidationPanel } from './panel-calib';
import { AreaDrawer, SelectionEditor } from './panel-edit';
import { Text } from './panel-fields';
import type { MappingSession, Mode } from './session';
import { devStrings as t } from './strings.es';

const MODES = Object.keys(t.modes) as Mode[];
const NODE_KINDS = Object.keys(t.kinds) as NodeKind[];

export interface PanelProps {
  s: MappingSession;
  active: ReadonlySignal<boolean>;
  status: ReadonlySignal<string>;
  message: ReadonlySignal<string>;
  floorPath: ReadonlySignal<string | null>;
  say: (msg: string) => void;
  onToggle: () => void;
  onFile: (f: File) => void;
  onPlaceholder: () => void;
  onDiscard: () => void;
}

export function DevPanel(p: PanelProps) {
  const { s } = p;
  if (!p.active.value) {
    return (
      <section class="dev-panel collapsed" aria-label={t.title}>
        <p>
          <strong>{t.title}.</strong> {t.intro}
        </p>
        <button type="button" class="dev-btn primary" onClick={p.onToggle}>
          {t.enter}
        </button>
      </section>
    );
  }
  const floor = p.floorPath.value;
  return (
    <section class="dev-panel" aria-label={t.title}>
      <div class="dev-row head">
        <h3>{t.title}</h3>
        <button type="button" class="dev-btn" onClick={p.onToggle}>
          {t.exit}
        </button>
      </div>
      {p.message.value && (
        <p class="dev-msg" role="status" aria-live="polite">
          {p.message.value}
        </p>
      )}
      {!floor || !s.work.value ? (
        <p class="dev-note">{t.pickFloor}</p>
      ) : (
        <>
          <p class="dev-floor">
            {t.floorLabel}: <strong>{floor}</strong> · <code>{s.floorId.value}</code>
          </p>
          <div class="dev-modes" role="radiogroup" aria-label="Modo">
            {MODES.map((m) => (
              <button
                type="button"
                role="radio"
                aria-checked={s.mode.value === m}
                class={s.mode.value === m ? 'dev-btn on' : 'dev-btn'}
                onClick={() => {
                  s.mode.value = m;
                  s.edgeFrom.value = null;
                }}
              >
                {t.modes[m]}
              </button>
            ))}
            <button
              type="button"
              class="dev-btn"
              disabled={!s.canUndo.value}
              onClick={() => s.undo()}
            >
              {t.undo}
            </button>
          </div>
          <p class="dev-note">{t.modeHelp[s.mode.value]}</p>
          {(s.mode.value === 'node' || s.mode.value === 'select') && (
            <div class="dev-row">
              <label class="dev-field wide">
                <span>{t.newKind}</span>
                <select
                  value={s.newKind.value}
                  onChange={(e) =>
                    (s.newKind.value = (e.currentTarget as HTMLSelectElement).value as NodeKind)
                  }
                >
                  {NODE_KINDS.map((k) => (
                    <option value={k}>{t.kinds[k]}</option>
                  ))}
                </select>
              </label>
              <label class="dev-check">
                <input
                  type="checkbox"
                  checked={s.chain.value}
                  onChange={(e) => (s.chain.value = (e.currentTarget as HTMLInputElement).checked)}
                />
                {t.chain}
              </label>
              <label class="dev-check">
                <input
                  type="checkbox"
                  checked={s.magnet.value}
                  onChange={(e) => (s.magnet.value = (e.currentTarget as HTMLInputElement).checked)}
                />
                {t.magnet}
              </label>
            </div>
          )}
          <AreaDrawer s={s} say={p.say} />
          <SelectionEditor s={s} />
          {s.mode.value === 'calib' && (
            <CalibrationPanel s={s} onFile={p.onFile} onPlaceholder={p.onPlaceholder} />
          )}
          <ValidationPanel s={s} />
          <ExportPanel {...p} />
          <p class="dev-note small">{t.keys}</p>
        </>
      )}
    </section>
  );
}

function ExportPanel(p: PanelProps) {
  const { s } = p;
  const area = useRef<HTMLTextAreaElement>(null);
  const patch = s.patch.value;
  if (!patch) return null;
  const json = patchJson(patch);
  const empty = patchIsEmpty(patch);
  const sum = summarize(patch.ops);
  const selectAll = (): void => {
    area.current?.focus();
    area.current?.select();
  };
  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(json);
      p.say(t.copied);
    } catch {
      selectAll();
      let ok: boolean;
      try {
        ok = document.execCommand('copy');
      } catch {
        ok = false;
      }
      p.say(ok ? t.copied : t.copyFailed);
    }
  };
  const download = (): void => {
    try {
      const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = patchFileName(s.floorId.value ?? 'piso');
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch {
      p.say(t.downloadFailed);
    }
  };
  return (
    <fieldset class="dev-box">
      <legend>{t.exportTitle}</legend>
      <div class="dev-row">
        <Text label={t.author} value={s.author.value} onCommit={(v) => (s.author.value = v)} />
        <Text
          label={t.note}
          value={s.note.value}
          placeholder={t.notePh}
          onCommit={(v) => (s.note.value = v)}
        />
      </div>
      <p class="dev-note">
        {empty ? t.emptyPatch : t.summary(sum.nodes, sum.edges, sum.areas, sum.removed, sum.plan)}
      </p>
      <label class="dev-field wide">
        <span>{t.textareaLabel}</span>
        <textarea
          ref={area}
          class="dev-json"
          readOnly
          rows={10}
          spellcheck={false}
          value={json}
          onFocus={selectAll}
        />
      </label>
      <div class="dev-row">
        <button type="button" class="dev-btn primary" disabled={empty} onClick={() => void copy()}>
          {t.copy}
        </button>
        <button type="button" class="dev-btn" disabled={empty} onClick={download}>
          {t.download}
        </button>
        <button type="button" class="dev-btn danger" onClick={p.onDiscard}>
          {t.discard}
        </button>
      </div>
      {p.status.value && <p class="dev-note small">{p.status.value}</p>}
    </fieldset>
  );
}
