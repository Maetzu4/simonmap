// F0 minimal screen: versions and dataset validation (REGLAS_DESARROLLO.md §10).
import type { ReadonlySignal } from '@preact/signals';
import type { Dataset, IntegrityResult, ValidationSummary } from '../core/dataset/index';
import { CampusList } from './campus-list';
import { strings as t } from './strings.es';

export interface ShellModel {
  dataset: Dataset;
  integrity: IntegrityResult;
  validation: ValidationSummary;
  appVersion: string;
  buildTarget: string;
  embed: boolean;
}

export function AppShell({ state }: { state: ReadonlySignal<ShellModel | null> }) {
  const s = state.value;
  if (!s) return null;
  const { dataset: d, validation: v, integrity } = s;
  const counts: [string, number][] = [
    [t.sites, d.sites.length],
    [t.buildings, d.buildings.length],
    [t.floors, d.floors.length],
    [t.nodes, d.nodes.length],
    [t.edges, d.edges.length],
    [t.pois, d.pois.length],
  ];
  const valid = v.errors === 0 && integrity.ok;

  return (
    <main id="inicio" class={s.embed ? 'shell embed' : 'shell'}>
      {!s.embed && (
        <header class="hero">
          <h1>{t.appName}</h1>
          <p class="tagline">{t.tagline}</p>
        </header>
      )}
      <p class="notice">{t.phaseNotice}</p>

      <section aria-labelledby="h-ver" class="card">
        <h2 id="h-ver">{t.versionsTitle}</h2>
        <dl class="kv">
          <dt>{t.appVersion}</dt>
          <dd>v{s.appVersion}</dd>
          <dt>{t.dataVersion}</dt>
          <dd>{d.meta.datasetVersion}</dd>
          <dt>{t.hash}</dt>
          <dd>
            <code>{d.meta.contentHash.slice(0, 12)}</code>
          </dd>
          <dt>{t.target}</dt>
          <dd>{s.buildTarget}</dd>
        </dl>
      </section>

      <section aria-labelledby="h-val" class="card">
        <h2 id="h-val">{t.validationTitle}</h2>
        <p class={valid ? 'status ok' : 'status bad'} role="status">
          <span class="badge" aria-hidden="true">
            {valid ? <CheckIcon /> : <AlertIcon />}
          </span>
          <span>
            pnpm validate: {t.errors(v.errors)} · {t.warnings(v.warnings)}
          </span>
        </p>
        <p>{integrity.ok ? t.integrityOk : t.integrityFail}</p>
        {!integrity.ok && (
          <ul>
            {integrity.problems.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        )}
        {v.warningList.length > 0 && (
          <details>
            <summary>{t.warningsTitle}</summary>
            <ul>
              {v.warningList.map((w) => (
                <li key={w.message}>
                  <code>{w.code}</code> {w.message}
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>

      <section aria-labelledby="h-data" class="card">
        <h2 id="h-data">{t.datasetTitle}</h2>
        <ul class="counts">
          {counts.map(([label, n]) => (
            <li key={label}>
              <strong>{n}</strong>
              <span>{label}</span>
            </li>
          ))}
        </ul>
        <CampusList dataset={d} />
        <p class="hint">{t.placeholderNote}</p>
      </section>

      <section aria-labelledby="h-acc" class="card">
        <h2 id="h-acc">{t.accessTitle}</h2>
        <p>{t.accessSummary(v.poisAccessible, v.poisTotal)}</p>
        <h3>{t.assistanceTitle}</h3>
        <ol class="assist">
          {v.assistance.map((a) => (
            <li key={a.path + a.name}>
              <strong>{a.name}</strong>
              <span class="path">{a.path}</span>
              {a.support && (
                <span>
                  {t.support}: {a.support}
                </span>
              )}
              {a.reasons.length > 0 && (
                <span>
                  {t.reason}: {a.reasons.join('; ')}
                </span>
              )}
            </li>
          ))}
        </ol>
      </section>
    </main>
  );
}

function CheckIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      stroke-width="3"
    >
      <path d="M5 12.5l4.5 4.5L19 7.5" stroke-linecap="round" stroke-linejoin="round" />
    </svg>
  );
}

function AlertIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      stroke-width="3"
    >
      <path d="M12 6v8M12 18v.5" stroke-linecap="round" />
    </svg>
  );
}
