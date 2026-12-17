// Panel sections for the selection (node, edge, area) and the area being drawn.
import type { NodeKind } from '../core/index';
import { edgeKey } from '../core/index';
import * as d from './model/draft';
import { externalRefsOf } from './model/export';
import { Num, Text } from './panel-fields';
import type { AreaKind, MappingSession } from './session';
import { devStrings as t } from './strings.es';

const NODE_KINDS = Object.keys(t.kinds) as NodeKind[];
const AREA_KINDS = Object.keys(t.areaKinds) as AreaKind[];

export function SelectionEditor({ s }: { s: MappingSession }) {
  const sel = s.selection.value;
  const w = s.work.value;
  if (!sel || !w || sel.kind === 'calib') return null;

  if (sel.kind === 'node') {
    const n = w.nodes.find((x) => x.id === sel.id);
    if (!n) return null;
    const up = (patch: Parameters<typeof d.updateNode>[2]): void =>
      s.edit((f) => d.updateNode(f, n.id, patch));
    const refs = externalRefsOf(s.ds, n.id);
    return (
      <fieldset class="dev-box">
        <legend>
          {t.node} <code>{n.id}</code>
        </legend>
        <div class="dev-row">
          <label class="dev-field wide">
            <span>{t.kind}</span>
            <select
              value={n.kind}
              onChange={(e) =>
                up({ kind: (e.currentTarget as HTMLSelectElement).value as NodeKind })
              }
            >
              {NODE_KINDS.map((k) => (
                <option value={k}>{t.kinds[k]}</option>
              ))}
            </select>
          </label>
          <Num label={t.x} value={n.at[0]} onCommit={(v) => up({ at: [v, n.at[1]] })} />
          <Num label={t.y} value={n.at[1]} onCommit={(v) => up({ at: [n.at[0], v] })} />
          <Num label={t.dz} value={n.dz ?? 0} onCommit={(v) => up({ dz: v })} />
          <Text label={t.zone} value={n.zone ?? ''} onCommit={(v) => up({ zone: v })} />
          <Text label={t.landmark} value={n.landmark ?? ''} onCommit={(v) => up({ landmark: v })} />
        </div>
        {refs.length > 0 && (
          <p class="dev-warn">
            {t.refsWarn} {refs.join(' · ')}
          </p>
        )}
        <button type="button" class="dev-btn danger" onClick={() => s.deleteSelection()}>
          {t.delete}
        </button>
      </fieldset>
    );
  }

  if (sel.kind === 'edge') {
    const e = w.edges.find((x) => edgeKey(x.a, x.b) === edgeKey(sel.a, sel.b));
    if (!e) return null;
    const up = (patch: Parameters<typeof d.updateEdge>[3]): void =>
      s.edit((f) => d.updateEdge(f, e.a, e.b, patch));
    return (
      <fieldset class="dev-box">
        <legend>
          {t.edge} <code>{e.a.split('.').pop()}</code>–<code>{e.b.split('.').pop()}</code>
        </legend>
        <div class="dev-row">
          <Num
            label={t.steps}
            value={e.steps ?? 0}
            step={1}
            min={0}
            onCommit={(v) => up({ steps: v })}
          />
          <Num
            label={t.slope}
            value={e.slopePct ?? 0}
            step={0.5}
            min={0}
            onCommit={(v) => up({ slopePct: v })}
          />
          <label class="dev-check">
            <input
              type="checkbox"
              checked={!!e.oneway}
              onChange={(ev) => up({ oneway: (ev.currentTarget as HTMLInputElement).checked })}
            />
            {t.oneway}
          </label>
        </div>
        <button type="button" class="dev-btn danger" onClick={() => s.deleteSelection()}>
          {t.delete}
        </button>
      </fieldset>
    );
  }

  const a = w.areas.find((x) => x.id === sel.id);
  if (!a) return null;
  return (
    <fieldset class="dev-box">
      <legend>
        {t.area} <code>{a.id}</code>
      </legend>
      <div class="dev-row">
        <label class="dev-field wide">
          <span>{t.kind}</span>
          <select
            value={a.kind}
            onChange={(ev) =>
              s.edit((f) =>
                d.updateArea(f, a.id, {
                  kind: (ev.currentTarget as HTMLSelectElement).value as AreaKind,
                }),
              )
            }
          >
            {AREA_KINDS.map((k) => (
              <option value={k}>{t.areaKinds[k]}</option>
            ))}
          </select>
        </label>
        <label class="dev-field wide">
          <span>{t.poi}</span>
          <select
            value={a.poi ?? ''}
            onChange={(ev) => {
              const poi = (ev.currentTarget as HTMLSelectElement).value;
              s.edit((f) => d.updateArea(f, a.id, poi ? { poi } : { poi: undefined }));
            }}
          >
            <option value="">{t.none}</option>
            {w.pois.map((p) => (
              <option value={p.id}>{p.code ?? p.name}</option>
            ))}
          </select>
        </label>
      </div>
      <button type="button" class="dev-btn danger" onClick={() => s.deleteSelection()}>
        {t.delete}
      </button>
    </fieldset>
  );
}

export function AreaDrawer({ s, say }: { s: MappingSession; say: (m: string) => void }) {
  if (s.mode.value !== 'area') return null;
  const pts = s.areaPts.value;
  return (
    <fieldset class="dev-box">
      <legend>
        {t.area} · {t.areaVertices(pts.length)}
      </legend>
      <div class="dev-row">
        <label class="dev-field wide">
          <span>{t.kind}</span>
          <select
            value={s.areaKind.value}
            onChange={(e) =>
              (s.areaKind.value = (e.currentTarget as HTMLSelectElement).value as AreaKind)
            }
          >
            {AREA_KINDS.map((k) => (
              <option value={k}>{t.areaKinds[k]}</option>
            ))}
          </select>
        </label>
        <Text
          label={t.areaSlug}
          value={s.areaSlug.value}
          placeholder={`${t.areaSlugPh} (${s.autoSlug()})`}
          onCommit={(v) => (s.areaSlug.value = v.trim().toLowerCase())}
        />
      </div>
      <div class="dev-row">
        <button
          type="button"
          class="dev-btn"
          disabled={pts.length < 3}
          onClick={() => {
            const err = s.closeArea();
            if (err) say(t.areaError[err]);
          }}
        >
          {t.areaClose}
        </button>
        <button
          type="button"
          class="dev-btn"
          disabled={!pts.length}
          onClick={() => (s.areaPts.value = pts.slice(0, -1))}
        >
          {t.areaUndoVertex}
        </button>
        <button
          type="button"
          class="dev-btn"
          disabled={!pts.length}
          onClick={() => (s.areaPts.value = [])}
        >
          {t.areaCancel}
        </button>
      </div>
    </fieldset>
  );
}
