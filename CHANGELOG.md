# Changelog — SimónMap

Dos versiones independientes (`REGLAS_DESARROLLO.md §8`): la **App** (semver en `package.json`) y los **Datos** (`config.datasetVersion`).

## [0.2.0] — 2026-12-12 · Fase 1

Publicado como artefacto de Claude `05c46104-c5f2-438f-bc25-541f530fb828` (D-24): **App 0.2.0 · Datos 0.1.1**.

### App

- **Nombre:** el producto pasa a llamarse **SimónMap** (D-23). Se mantienen `wfPatch`, `wf:*`, `wayfinder-src-vX.Y.Z.zip` y el nombre del repositorio.
- **Despliegue:** el destino `single` se publica como artefacto de Claude en cada entrega, sin Qwestar (D-24). Se retiró `pnpm pack:qwestar`. Actualizados ARQUITECTURA §13 (v1.3), REGLAS §7.5 y §11 (v1.3) y DECISIONES (D-14, D-18, D-21 y D-22 reemplazadas).
- **`core/` completo (F1):**
  - `dataset`: `loadDataset` con `DatasetLoadError`; índices por ID, bloque, piso, categoría, letra, código y nivel.
  - `geo`: inversa afín, `calibratePlan` y cadena GEO → SITE → BUILDING → IMAGEN.
  - `graph`: grafos `standard` y `accessible`; conectores expandidos entre todo par de paradas (la espera se cobra una vez por abordaje).
  - `routing`: A* con costo en segundos (1,2 / 0,8 m/s), escalera por piso, ascensor con espera de pico (nunca bloqueado), preferencia por cruce semaforizado, y los 5 casos de respaldo accesible de §8.3 (D-25).
  - `steps`: tramos `walk`, `vertical`, `link`, `exit`, `outdoor`, `cross`, `enter`, `arrive`, `assist`; izquierda/derecha; «Sube/Baja N escalones» según `dz`; aviso de ascensor en hora pico; plantillas en `templates.es.ts`.
  - `search`: parser estricto (`A204`, `A1204`, `A2`, `A`, `204`, `A299` con ayuda), nombre/alias/categoría sin tildes, nombres repetidos entre sedes ordenados por sede de origen, ranking con ruta jerárquica.
  - Errores tipados: `UnknownId`, `RouteNotFound`, `AmbiguousQuery`, `DatasetLoadError`.
- **Consola de prueba:** buscador, origen (sedes y lugares), modo estándar/accesible, hora de salida (ahora u otra hora con atajos de pico), checklist con `aria-current="step"`, alerta de asistencia persistente y panel plegable con el estado de los datos. Tema claro/oscuro y objetivos de 44 px.
- Pruebas: 133 (61 nuevas para `core/` según REGLAS §6). Build `single`: ~105 KB (~29 KB gzip).

### Datos

- `datasetVersion` **0.1.1**: `config.embed.allowedOrigins` queda vacío (eran los orígenes de Qwestar). Sin cambios de geometría ni de POIs.

## [0.1.0] — 2026-11-30 · Fase 0

Publicado en Qwestar (borrador, pieza `q3pvffgf4q`, revisión `60350a10`): **App 0.1.0 · Datos 0.1.0**. Subido con `pnpm pack:qwestar` (D-22).

### App

- Repositorio `git` local con la estructura de `ARQUITECTURA.md §5`.
- Tooling: Vite + TypeScript `strict` + Preact + Signals + Vitest + ESLint + Prettier + pnpm, con pre-commit (lint-staged).
- **Lint de capas** (`eslint.config.js`): `core/` no puede importar capas superiores ni Preact, ni usar DOM, `Date.now()`, `new Date()` o `Math.random()`; `engine/` y `location/` solo importan de `core/`; nadie importa `dev/` de forma estática; sin `export default`. Además, `src/core/tsconfig.json` compila `core/` sin tipos DOM ni Node.
- `core/` inicial: tipos del dataset (fuente y compilado), marcos de referencia, calibración afín por mínimos cuadrados, punto en polígono, reglas derivadas de accesibilidad, grafo por modo con alcanzabilidad, franjas pico con reloj inyectado, normalización de búsqueda y parser de códigos, compilador del dataset y chequeo de integridad.
- **JSON Schemas 2020-12** para `config`, `campus`, `exterior`, `site`, `building`, `floor` y `patch` (más `_defs` compartido).
- `scripts/validate.ts`: reglas **E001–E020** y **W001, W003–W009**; genera `dist-data/reporte-accesibilidad.md` y `dist-data/validation.json`.
- `scripts/compile-dataset.ts`: `dist-data/dataset.json` con hash SHA-256 del contenido (estable: no depende de `builtAt`).
- `pnpm build:single`: un único `index.html` (~73 KB, ~18 KB gzip) con verificación del tope de 4,5 MB.
- `pnpm pack:qwestar`: el mismo build comprimido en un HTML autoextraíble (~25 KB) para subirlo por MCP (D-22).
- El dataset compilado ya no arrastra las claves `$schema` del editor.
- Pantalla mínima: versión de la app y de los datos, huella del dataset, resultado de la validación, integridad en el dispositivo, sedes/bloques/pisos y destinos que requieren asistencia.
- Pruebas (Vitest): geo, franjas pico (lunes 7:54/7:55/8:10/8:11, sábado 12:05/14:00, domingo 10:00), reglas derivadas, grafo, normalización, **cada código del validador**, dataset real, variante del túnel con acceso alterno, compilador y lint de capas.

### Datos

- `datasetVersion` **0.1.0** (placeholder; coordenadas y salones no reales).
- **Sede 1:** Bloque **A** (contorno en L, 3 pisos + **azotea** solo por escalera, ascensor, **túnel rebajado** en el Piso 1 con `dz = −1,2` y 6 + 6 escalones hacia el sector Teatro, parqueadero y Sala de Profesores, **sin** acceso alterno) y Bloque **C** (rotado, 3 pisos, **sin ascensor**), unidos por una **pasarela** en el Piso 2.
- **Sede 2:** Bloque **B** (4 pisos con ascensor; Biblioteca Central y Sala de Profesores) y **Coliseo** (sin letra), unidos por un pasillo cubierto.
- **Cruces** entre sedes: con semáforo (rampas verificadas), de cebra sin rampas (excluido en modo accesible) y sin semáforo (rampas no verificadas → W003).
- Franjas pico: L–V 08:00–18:00 horas pares, sábado 08:00/10:00/12:00, domingo sin franjas; ventana −5/+10 min.
- Validación: **0 errores, 1 advertencia (W003)**. Reporte: 29 destinos, 23 accesibles, **6 requieren asistencia** (Teatro, Sala de Profesores y parqueadero de la Sede 1 por el túnel; Terraza del Bloque A; C301 y C302).
