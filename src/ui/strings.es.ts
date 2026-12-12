// Every UI text lives here (REGLAS_DESARROLLO.md §2).

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

export const strings = {
  appName: 'SimónMap',
  tagline: 'Universidad Simón Bolívar · Sede 1 y Sede 2',
  phaseNotice:
    'Consola de prueba de la Fase 1: busca un salón o lugar, elige el origen y el modo, y revisa la ruta paso a paso. El mapa llega en las próximas fases.',
  placeholderNote:
    'Datos de ejemplo (placeholder): las coordenadas y los salones no son los reales.',

  // Search
  searchTitle: '¿A dónde vas?',
  searchLabel: 'Salón, código o lugar',
  searchHint: 'Prueba A204, a-204, B404, A2, A, 204, A299, quimica, sala de profesores, coliseo…',
  searchEmpty: 'Sin resultados.',
  chosen: 'Destino',
  change: 'Cambiar',
  notRoutable: 'Es un bloque o un piso: elige un salón o lugar de la lista para calcular la ruta.',
  floorsOf: 'Pisos',
  matchLabel: {
    'code-exact': 'código',
    floor: 'piso',
    building: 'bloque',
    'code-prefix': 'código parcial',
    'name-exact': 'nombre',
    'name-prefix': 'inicio del nombre',
    token: 'coincidencia parcial',
  } as Record<string, string>,

  // Route form
  originLabel: '¿Desde dónde sales?',
  fromPrefix: 'Desde:',
  originSiteGroup: 'Entrada principal de la sede',
  originPlaceGroup: (site: string) => `Lugares de ${site}`,
  modeLegend: 'Modo',
  modeStandard: 'Estándar',
  modeAccessible: 'Accesible',
  whenLegend: 'Hora de salida',
  whenNow: 'Ahora',
  whenCustom: 'Otra hora (Bogotá)',
  whenPresets: 'Atajos',
  presets: [
    ['Lun 07:54', '2026-11-30T07:54'],
    ['Lun 07:55', '2026-11-30T07:55'],
    ['Sáb 12:05', '2026-12-05T12:05'],
    ['Dom 10:00', '2026-12-06T10:00'],
  ] as [string, string][],
  plan: 'Calcular ruta',
  needDestination: 'Primero elige un destino.',

  // Itinerary
  resultTitle: 'Ruta',
  summary: (min: number, m: number) => `${min} min · ${m} m`,
  peakOn: 'Hora pico: ascensores más lentos',
  peakOff: 'Fuera de hora pico',
  stepOf: (i: number, n: number) => `Paso ${i} de ${n}`,
  prev: 'Anterior',
  next: 'Siguiente',
  seconds: (s: number) => (s >= 60 ? `${Math.round(s / 60)} min` : `${Math.round(s)} s`),
  legKind: {
    walk: 'Camina',
    vertical: 'Cambio de piso',
    link: 'Pasarela',
    exit: 'Salida',
    outdoor: 'Exterior',
    cross: 'Cruce',
    enter: 'Entrada',
    arrive: 'Llegada',
    assist: 'Asistencia',
  } as Record<string, string>,
  routeError: 'No se pudo calcular la ruta',

  // Status panel (F0)
  statusTitle: 'Estado de los datos',
  versionsTitle: 'Versiones',
  appVersion: 'App',
  dataVersion: 'Datos',
  hash: 'Huella de los datos',
  target: 'Destino de build',
  validationTitle: 'Validación de los datos',
  integrityOk: 'Integridad en el dispositivo: correcta',
  integrityFail: 'Integridad en el dispositivo: con problemas',
  errors: (n: number) => plural(n, 'error', 'errores'),
  warnings: (n: number) => plural(n, 'advertencia', 'advertencias'),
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
} as const;
