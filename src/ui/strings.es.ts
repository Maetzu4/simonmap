// Every UI text lives here (REGLAS_DESARROLLO.md §2).

export const strings = {
  appName: 'WayFinder Unisimón',
  tagline: 'Navegación peatonal interior y exterior · Sede 1 y Sede 2',
  phaseNotice:
    'Versión de arranque (Fase 0). Todavía no calcula rutas: esta pantalla muestra la versión y la validación de los datos del campus.',
  versionsTitle: 'Versiones',
  appVersion: 'App',
  dataVersion: 'Datos',
  hash: 'Huella de los datos',
  target: 'Destino de build',
  validationTitle: 'Validación de los datos',
  integrityOk: 'Integridad en el dispositivo: correcta',
  integrityFail: 'Integridad en el dispositivo: con problemas',
  errors: (n: number) => `${n} ${n === 1 ? 'error' : 'errores'}`,
  warnings: (n: number) => `${n} ${n === 1 ? 'advertencia' : 'advertencias'}`,
  datasetTitle: 'Contenido del dataset',
  sites: 'Sedes',
  buildings: 'Bloques',
  floors: 'Pisos',
  nodes: 'Nodos',
  edges: 'Aristas',
  pois: 'Lugares',
  accessTitle: 'Accesibilidad',
  accessSummary: (ok: number, total: number) =>
    `${ok} de ${total} destinos son accesibles sin asistencia.`,
  assistanceTitle: 'Destinos que requieren asistencia',
  support: 'Punto de apoyo',
  reason: 'Motivo',
  warningsTitle: 'Advertencias',
  campusTitle: 'Sedes y bloques',
  noLetter: 'sin letra',
  placeholderNote:
    'Datos de ejemplo (placeholder): las coordenadas y los salones no son los reales.',
} as const;
