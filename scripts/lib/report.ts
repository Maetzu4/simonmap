// dist-data/reporte-accesibilidad.md (ESQUEMA_DATOS.md §9, "Reporte de alcanzabilidad").
import type { Issue } from './issues';
import type { PoiAccess, ReachReport } from './rules-reach';

const STATUS_LABEL: Record<PoiAccess['status'], string> = {
  accessible: 'Accesible',
  assistance: 'Requiere asistencia',
  entrance: 'Requiere asistencia (en la entrada del bloque)',
  nearest: 'Requiere asistencia (punto accesible más cercano)',
  unreachable: 'Sin ruta accesible',
};

const cell = (s: string): string => s.replace(/\|/g, '\\|');

export function renderAccessibilityReport(
  reach: ReachReport,
  meta: { datasetVersion: string; generatedAt: string; issues: Issue[] },
): string {
  const total = reach.pois.length;
  const ok = reach.pois.filter((p) => p.status === 'accessible');
  const help = reach.pois.filter((p) => p.status !== 'accessible');
  const lines: string[] = [
    '# Reporte de accesibilidad — WayFinder Unisimón',
    '',
    `> Generado por \`pnpm validate\` · datos \`${meta.datasetVersion}\` · ${meta.generatedAt}`,
    '> Archivo generado: no se edita a mano. Calculado desde la entrada principal (`defaultOrigin`) de cada sede en modo accesible (sin escaleras, sin escalones, pendiente ≤ máximo y cruces sin rampa excluidos).',
    '',
    '## Resumen',
    '',
    `| Destinos | Accesibles | Requieren asistencia |`,
    `|---:|---:|---:|`,
    `| ${total} | ${ok.length} | ${help.length} |`,
    '',
  ];

  lines.push('## Destinos que requieren asistencia', '');
  if (help.length === 0) {
    lines.push('Ninguno.', '');
  } else {
    lines.push(
      '| Destino | Ubicación | Estado | Punto de apoyo | Motivo |',
      '|---|---|---|---|---|',
    );
    for (const p of help) {
      const name = p.code ? `${p.name} (${p.code})` : p.name;
      lines.push(
        `| ${cell(name)} | ${cell(`${p.site} · ${p.building} · ${p.floor}`)} | ${STATUS_LABEL[p.status]} | ${cell(p.fallbackLabel ?? '—')} | ${cell(p.reasons.join('; ') || '—')} |`,
      );
    }
    lines.push('');
  }

  lines.push('## Destinos accesibles', '');
  const bySite = new Map<string, PoiAccess[]>();
  for (const p of ok) bySite.set(p.site, [...(bySite.get(p.site) ?? []), p]);
  for (const [site, list] of bySite) {
    lines.push(`### ${site}`, '', '| Destino | Bloque · Piso |', '|---|---|');
    for (const p of list) {
      const name = p.code ? `${p.name} (${p.code})` : p.name;
      lines.push(`| ${cell(name)} | ${cell(`${p.building} · ${p.floor}`)} |`);
    }
    lines.push('');
  }

  lines.push('## Cruces con rampa de andén no verificada', '');
  if (reach.unverifiedCrossings.length === 0) lines.push('Ninguno.', '');
  else {
    for (const c of reach.unverifiedCrossings)
      lines.push(`- ${c} (la ruta accesible lo usa con aviso)`);
    lines.push('');
  }

  const warnings = meta.issues.filter((i) => i.code.startsWith('W'));
  lines.push('## Advertencias del validador', '');
  if (warnings.length === 0) lines.push('Ninguna.', '');
  else {
    for (const w of warnings) lines.push(`- \`${w.code}\` ${w.file}: ${w.message}`);
    lines.push('');
  }
  return lines.join('\n');
}
