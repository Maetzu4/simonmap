// Panel sections: plan calibration (with live residuals) and the live validation overlay list.
import { calibrationPoint } from './model/calibration';
import { issueCount, type DraftCheck } from './model/geometry';
import { Num } from './panel-fields';
import type { MappingSession } from './session';
import { devStrings as t } from './strings.es';

const m2 = (v: number): string => v.toFixed(2).replace('.', ',');

export function CalibrationPanel(props: {
  s: MappingSession;
  onFile: (file: File) => void;
  onPlaceholder: () => void;
}) {
  const { s } = props;
  const st = s.calib.value;
  const pts = s.calibPoints.value;
  const sel = s.selection.value;
  const img = s.image.value;
  const src = s.planSrc.value;
  return (
    <fieldset class="dev-box">
      <legend>{t.calibTitle}</legend>
      <div class="dev-row">
        <label class="dev-btn file">
          {t.calibLoad}
          <input
            type="file"
            accept="image/svg+xml,image/png,image/webp,image/jpeg"
            onChange={(e) => {
              const f = (e.currentTarget as HTMLInputElement).files?.[0];
              if (f) props.onFile(f);
            }}
          />
        </label>
        <button type="button" class="dev-btn" onClick={props.onPlaceholder}>
          {t.calibPlaceholder}
        </button>
        {img && (
          <label class="dev-field">
            <span>{t.calibOpacity}</span>
            <input
              type="range"
              min={0.1}
              max={1}
              step={0.05}
              value={s.planOpacity.value}
              onInput={(e) =>
                (s.planOpacity.value = Number((e.currentTarget as HTMLInputElement).value))
              }
            />
          </label>
        )}
      </div>
      {pts.length > 0 && (
        <div class="dev-scroll">
          <table class="dev-table">
            <thead>
              <tr>
                <th>{t.calibPoint}</th>
                <th>u, v</th>
                <th>{t.x}</th>
                <th>{t.y}</th>
                <th>{t.calibResidualCol}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {pts.map((p, i) => {
                const r = st.residuals[i] ?? 0;
                const set = (m: [number, number]): void =>
                  s.setCalibPoints(pts.map((q, k) => (k === i ? calibrationPoint(q.uv, m) : q)));
                return (
                  <tr
                    class={sel?.kind === 'calib' && sel.index === i ? 'sel' : ''}
                    onClick={() => (s.selection.value = { kind: 'calib', index: i })}
                  >
                    <td>{i + 1}</td>
                    <td>
                      {p.uv[0].toFixed(3)}, {p.uv[1].toFixed(3)}
                    </td>
                    <td>
                      <Num label="" value={p.m[0]} onCommit={(v) => set([v, p.m[1]])} />
                    </td>
                    <td>
                      <Num label="" value={p.m[1]} onCommit={(v) => set([p.m[0], v])} />
                    </td>
                    <td class={r > 0.5 ? 'bad' : ''}>{st.calibration ? `${m2(r)} m` : '—'}</td>
                    <td>
                      <button
                        type="button"
                        class="dev-btn small"
                        aria-label={`${t.delete} ${i + 1}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          s.removeCalibPoint(i);
                        }}
                      >
                        ×
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <p class={st.warn ? 'dev-warn' : 'dev-note'} role="status">
        {st.reason === 'few'
          ? t.calibFew(pts.length)
          : st.reason === 'collinear'
            ? t.calibCollinear
            : `${t.calibResidual(m2(st.maxResidualM), m2(st.rmsResidualM))} — ${st.warn ? t.calibWarn : t.calibOk}`}
      </p>
      {img?.placeholder && <p class="dev-note">{t.calibPlaceholderNote}</p>}
      {src && st.calibration && <p class="dev-note">{t.calibSrc(src)}</p>}
    </fieldset>
  );
}

const ISSUE_KEYS = Object.keys(t.issues) as (keyof DraftCheck)[];

export function ValidationPanel({ s }: { s: MappingSession }) {
  const c = s.check.value;
  if (!c) return null;
  const pick = (key: keyof DraftCheck, item: string): void => {
    if (key === 'outsideAreas') s.selection.value = { kind: 'area', id: item };
    else if (key === 'orphans' || key === 'outsideNodes')
      s.selection.value = { kind: 'node', id: item };
    else {
      const [a = '', b = ''] = item.split('|');
      s.selection.value = { kind: 'edge', a, b };
    }
  };
  return (
    <fieldset class="dev-box">
      <legend>{t.validation}</legend>
      {issueCount(c) === 0 ? (
        <p class="dev-note">{t.validationOk}</p>
      ) : (
        <ul class="dev-issues">
          {ISSUE_KEYS.filter((k) => c[k].length).map((k) => (
            <li>
              <strong>
                {t.issues[k]} ({c[k].length}):
              </strong>{' '}
              {c[k].map((item) => (
                <button type="button" class="dev-chip" onClick={() => pick(k, item)}>
                  {item
                    .split('|')
                    .map((x) => x.slice(x.lastIndexOf('.') + 1))
                    .join('–')}
                </button>
              ))}
            </li>
          ))}
        </ul>
      )}
    </fieldset>
  );
}
