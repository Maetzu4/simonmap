# Changelog — SimónMap

Dos versiones independientes (`REGLAS_DESARROLLO.md §8`): la **App** (semver en `package.json`) y los **Datos** (`config.datasetVersion`).

## [1.0.0] — 2026-12-17 · Cierre

Publicado en el mismo artefacto de Claude `05c46104-c5f2-438f-bc25-541f530fb828` (D-24): **App 1.0.0 · Datos 0.2.0**. Tag local `v1.0.0`.

### App

- **Primera versión estable** de SimónMap: búsqueda por código y nombre, rutas estándar y accesibles con respaldo de asistencia, checklist paso a paso, plano isométrico con pila de pisos, escena urbana entre sedes, «Ver recorrido», ubicación puntual y continua con geocercas, PWA sin conexión y artefacto de Claude. Sin cambios de comportamiento respecto de 0.8.0.
- **Deuda técnica:** `src/engine/renderer.ts` baja de 256 a 248 líneas sin cambiar su comportamiento: las banderas del fotograma pasan a `frameFlags()` (`engine/loop.ts`) y la marca del usuario a `setUserMark()` (`layers/draw-user.ts`), ambas con prueba.
- **Revisión de textos:** sin textos provisionales ni avisos obsoletos en la interfaz; ningún `console.*` fuera de `dev/`. El sello «Mapa demostrativo» se mantiene a propósito mientras los datos sean ficticios (D-35).
- **`wfPatch`:** **Copiar** sigue siendo la vía principal en `?dev=1` (la única que funciona dentro del artefacto); «Descargar .json» queda para `pnpm dev` y la PWA, como indica ahora el `README.md`.
- **Documentación:** `README.md` con guía rápida (`pnpm dev`, `?dev=1`, `?gps=sim`, `?gps=0`, `?embed=1`, `pnpm build`, `pnpm build:single`); `docs/CHECKLIST_PLANOS_OFICIALES.md` revisado contra el código (orden por piso, `baseDatasetVersion`, `defaultOrigin`, `attribution`, meta `claude:search`).
- **Verificación de entrega:** `validate`, `test`, `build`, `build:single`, lint, typecheck, aislamiento de `core/`, `check-dev-split` y `single` sin service worker, en verde. Prueba de humo en Chrome headless 393×852, claro y oscuro, sobre el build final `single` y `pwa` (con service worker activo): 0 errores de consola.
- Pruebas: **354**.

### Datos

- Sin cambios (`datasetVersion` 0.2.0, mapa demostrativo).

## [0.8.0] — 2026-12-17 · Fase 7

Publicado en el mismo artefacto de Claude `05c46104-c5f2-438f-bc25-541f530fb828` (D-24): **App 0.8.0 · Datos 0.2.0**.

### App

- **«Seguir mi ubicación» / «Detener» (D-39):** seguimiento continuo opcional con `watchPosition`, desde la tarjeta del destino o el botón redondo del plano. Nunca arranca solo; nada se guarda. `LocationSource.watch()` con detención idempotente (`clearWatch` una sola vez y nada se entrega después).
- **Filtro de ruido (`location/filter.ts`):** descarta lecturas antiguas (> 30 s) o desordenadas, con precisión peor que 50 m o con saltos irreales (> 7 m/s tras restar ambas precisiones); tras 3 saltos seguidos re-ancla, y el cambio de zona se informa igual.
- **Geocercas (`location/geofence.ts`):** Sede 1, Sede 2, «la calle, entre las sedes» (≤ 60 m de una sede) y «fuera del campus». Margen de 15 m para decidir la sede, permanencia de 10 s para entrar e histéresis de 20 m para salir (§10.2).
- **Marcador en el plano:** punto azul con halo de precisión en metros sobre el suelo (se inclina con el isométrico), gris con señal débil; capa propia `user` entre los marcadores y las etiquetas. La cámara se acerca a la persona solo en el primer fix y si no hay ruta.
- **Píldora de estado** bajo la fila de pisos: «Sede 1 · ±8 m», «Buscando señal…», «Señal débil · última posición» o «Ubicación no disponible» (con cerrar).
- **Cambio de zona:** sin ruta, «Mi ubicación» sigue a la persona como origen y se anuncia «Entraste a Sede 2.»; con ruta, aparece «Llegaste a Sede 2. ¿Recalcular la ruta desde aquí?» con «Recalcular desde aquí» / «Ahora no». El paso nunca avanza solo.
- **Degradación:** sin permiso (como dentro del artefacto de Claude) o sin GPS, mensaje en español y ambos botones se retiran; `timeout`/`unavailable` solo ponen el marcador en gris. `?gps=sim` simula en el escritorio la ruta estándar Sede 1 → Sede 2 a 1,4 m/s.
- **QA (D-40):** «teatro» ahora elige el Teatro y no sus camerinos (desempate por nombre propio, §9.4); el build `single` lleva el ícono en línea y ya no pide `/favicon.ico`.
- **Deuda técnica:** `src/dev/session.ts` baja a 247 líneas (tipos en `session-types.ts`); `renderer.ts` delega el pintado a `paintFrame` y la comparación de márgenes a `sameInsets`.
- **QA funcional** en Chrome headless 393×852 (DPR 3), claro y oscuro, normal y `embed=1`: A204 → B204 en pico accesible (sube por la rampa del Bloque B), C301 accesible → asistencia en la Portería del Bloque C, túnel del Bloque A → Teatro (estándar por el túnel; accesible → asistencia) y Sede 1 → Sede 2 con «Ver recorrido» (17/17 pasos). Seguimiento con permiso denegado, concedido (Sede 1 → Sede 2 → aviso → recalcular) y `gps=sim`. **0 errores y 0 avisos de consola.**
- **Pre-commit:** el commit de cierre pasa por `simple-git-hooks` + `lint-staged` (ESLint `--max-warnings=0` y Prettier), sin `--no-verify`.
- Pruebas: **353** (38 nuevas: `watchPosition` real y simulado, filtro de precisión y saltos, re-anclaje, geocercas de Sede 1/Sede 2/calle/fuera del campus con permanencia e histéresis, trayectos simulados, detención limpia, controlador de seguimiento, aviso de recálculo, marcador y halo, `reveal`, `gps=sim` y las rutas estrella de QA). Build `single`: ~358 KB (~98 KB gzip).

### Datos

- Sin cambios (`datasetVersion` 0.2.0). Nuevo `docs/CHECKLIST_PLANOS_OFICIALES.md` para sustituir el mapa demostrativo por los planos oficiales (`assets/plans/` + `wfPatch` + borrar `campus.demo`).

## [0.7.0] — 2026-12-17 · Fase 6

Publicado en el mismo artefacto de Claude `05c46104-c5f2-438f-bc25-541f530fb828` (D-24): **App 0.7.0 · Datos 0.2.0**.

### App

- **Interfaz móvil definitiva (D-36):** el plano ocupa toda la pantalla; barra de búsqueda flotante arriba (con borrar y `Esc`); hoja inferior con tres alturas (asa = botón real, arrastre con ajuste) para sugerencias, resultados, destino y origen, y la lista de pasos con «Anterior / Siguiente» fijos abajo; selector **Estándar / Accesible** siempre visible en la cabecera de la hoja; conmutador de tema automático / claro / oscuro; fila de bloque y pisos bajo la búsqueda; controles flotantes a la derecha (48 px: ver recorrido, restablecer, 2D/3D, +, −), nunca en el borde izquierdo. Tocar un salón en el plano lo elige como destino.
- **Encuadre con márgenes:** `Renderer.setInsets()` hace que cada paso, la vista por defecto y «Ver recorrido» se encuadren en el área que no tapan la búsqueda ni la hoja.
- **Accesibilidad:** un único `aria-live` anuncia ruta lista (con hora pico y asistencia), cada paso, y el resultado de la ubicación; enlace para saltar a la hoja; `radiogroup` con flechas para el modo; foco visible; contraste AA revisado en claro y oscuro; el paso actual se desplaza a la vista.
- **Preferencias persistentes (`app/prefs.ts`):** modo, tema y última sede en `localStorage`, prescindibles (si el almacenamiento falla o lanza, como en un marco aislado, se usan los valores por defecto).
- **`src/location/` (D-38):** `LocationSource` con GPS real inyectable o simulado; «Usar mi ubicación» hace una sola lectura tras el toque, la descarta si es antigua, imprecisa o lejos del campus, y la encaja al nodo exterior más cercano como origen. Sin permiso (por ejemplo, dentro del artefacto) explica el motivo en español y oculta el botón; `gps=0` la apaga. La posición nunca se guarda.
- **`src/pwa/` (D-37):** manifest, ícono vectorial de SimónMap (más PNG 192/512 y maskable) y service worker _cache-first_ con precarga completa, solo en `pnpm build` (destino `pwa`, carpeta `dist-pwa/`). Verificado en Chrome: **instalable sin errores** y ruta completa **sin red**. `pnpm build:single` no registra service worker ni enlaza manifest (`scripts/check-targets.ts`).
- **Sello «Mapa demostrativo»** discreto bajo la búsqueda, con nota al tocarlo; sale de `campus.demo` (D-35).
- **Revisión visual** en emulación móvil 393×852 (DPR 2,75), claro y oscuro: inicio, resultados, destino, ruta, cruce entre sedes, asistencia y hoja completa; también dentro de un iframe `sandbox="allow-scripts"` (como el artefacto): sin errores de la app.
- **Medición (REGLAS §4.8):** Chrome headless, 393×852, **CPU 4×**, «Ver recorrido» Sede 1 → Sede 2: **59,8 FPS**, p95 16,7 ms, 2 fotogramas > 25 ms en 9 s. Pendiente confirmar en el Redmi Note 13/14 4G.
- Pruebas: **315** (33 nuevas: campus demostrativo, búsqueda y rutas de demostración, `location/`, preferencias, controlador de ubicación, `gps=0`, registro seguro de `pwa/`, manifest y `sw.js`, hoja inferior). Build `single`: ~344 KB (~93 KB gzip).

### Datos

- **Mapa demostrativo ficticio (datos 0.2.0, D-35):** interiores completos en todos los pisos (124 áreas, 170 nodos, 77 destinos): Bloque A con túnel rebajado (`dz` −1,2) hacia el Teatro, camerinos y la Sala de Profesores, ascensor, escalera, cafetería central, portería, laboratorios y azotea con terraza y techo verde; Bloque C sin ascensor (el Piso 3 cae en asistencia) con Bienestar y Enfermería; Bloque B de 4 pisos con ascensor, escalera y **rampa interior** P1–P2 (en hora pico la ruta accesible la prefiere al ascensor), biblioteca, cafetería, recepción, laboratorios y auditorio; Coliseo con hall, baños y gimnasio, unido al Bloque B por el pasillo cubierto.
- Todos los IDs publicados se conservan; los nodos nuevos empiezan en `n100`.
- Categorías nuevas: `bano`, `cafeteria`, `recepcion`, `salud`, `estudio`. Alias en español sin tildes (`quimica`, `banos`, `cafeteria`, `enfermeria`, `porteria`…).
- Mapa base: **Calle Principal** entre sedes (antes «Vía entre sedes»), Calle Sur y Calle Norte, andenes, senderos internos, plazoletas, parqueadero de la Sede 1 y zonas verdes. Cruces renombrados sobre la Calle Principal (semáforo, cebra sin rampas y sin semáforo con rampas no verificadas).
- `campus.demo` (nuevo campo opcional del esquema `1`, aún sin publicar): quitarlo retira el sello.

## [0.6.0] — 2026-12-17 · Fase 5

Publicado en el mismo artefacto de Claude `05c46104-c5f2-438f-bc25-541f530fb828` (D-24): **App 0.6.0 · Datos 0.1.1**.

### App

- **Escena urbana (ARQUITECTURA §7.3, D-33):** el mapa base `assets/urban/basemap.json` se dibuja en la vista de sede y en la urbana: contornos de sede (discontinuos), calzadas, andenes, plazoletas y zonas verdes, más el grafo peatonal exterior.
- **Cruces peatonales diferenciados:** `signalized` (bordes sólidos y semáforo en ambos extremos), `zebra` (franjas) y `uncontrolled` (bordes discontinuos), con la franja recortada a la calzada. Aviso de rampas en ambos extremos: **«!»** si `curbRamps: false` y **«?»** si `null` (no verificado). El cruce del tramo `cross` en curso se resalta con el color de la ruta.
- **Prismas y pasarelas por profundidad:** cada bloque no activo es un prisma con los muros que miran al observador y su techo, ordenado por profundidad proyectada junto con las pasarelas que no tocan el piso activo. El tramo de una pasarela que entra en un bloque dibujado como prisma queda debajo de ese prisma (la pasarela Bloque B – Coliseo ya no cruza el techo del Coliseo).
- **Etiquetas por zoom con descarte por colisión:** lejos, «Sede 1» y «Sede 2»; más cerca, los salones del piso activo, los bloques (nombre completo al acercar) y los nombres de calle, que se deslizan por su eje para quedar a la vista sin tapar la ruta.
- **Coreografía completa (§7.5, D-34):** `exit` (van Wijk hacia la vista de sede, azimut al norte, la pila se funde en su prisma), `outdoor` / `cross` (vista urbana al norte, encuadre del tramo o del cruce), `enter` (van Wijk hacia el bloque destino, su `defaultAzimuth`, la pila aparece con un pulso de `floorSpread` a 1,4) y `arrive` / `assist` (zoom al punto con pulso en el marcador; en asistencia, en azul). El plano de referencia se desliza entre todos los tramos. Cualquier toque cancela al instante sin que el suelo salte (P4); con `prefers-reduced-motion`, fundido de 150 ms.
- **«Ver recorrido»:** botón en el plano que encadena todos los pasos de la ruta (salir → cruzar → entrar en una sola animación) mientras el checklist avanza con él; se detiene con cualquier toque, rueda o tecla, o con «Detener».
- **Validación:** `schemas/basemap.schema.json`; `pnpm validate` revisa el mapa base (E001) y que sus sedes existan (E004).
- **Medición (REGLAS §4.8):** Chrome headless, emulación móvil 393×852 (DPR 2,75 → 2) y **CPU 4×**, durante «Ver recorrido» desde el último paso dentro del Bloque C (Sede 1) hasta el primero dentro del Bloque B (Sede 2): **60 FPS sostenidos, 0 fotogramas perdidos**, render medio **1,1 ms** (p95 3,4 ms, máx. 5,4 ms; presupuesto 8 ms). Con CPU 6×: 57 FPS (17 fotogramas de 33 ms en 6,4 s). Pendiente confirmar en el Redmi Note 13/14 4G.
- Pruebas: **282** (32 nuevas: mapa base, cruces y avisos de rampas, prismas y orden por profundidad, corte de pasarelas, etiquetas por zoom, presets `exit`/`outdoor`/`cross`/`enter`/`arrive`/`assist`, norte en exteriores, fundido pila ↔ prisma, pulso, cancelación por toque, movimiento reducido y continuidad Sede 1 → Sede 2 sin saltos). Build `single`: ~256 KB (~79 KB gzip).

### Datos

- Sin cambios en `data/` (`datasetVersion` 0.1.1). El mapa base placeholder (`assets/urban/basemap.json`) se reemplaza: calles, andenes, plazoletas y zonas verdes alrededor de las dos sedes, sin datos de OpenStreetMap.

## [0.5.0] — 2026-12-17 · Fase 4

Publicado en el mismo artefacto de Claude `05c46104-c5f2-438f-bc25-541f530fb828` (D-24): **App 0.5.0 · Datos 0.1.1**.

### App

- **Pila de pisos del bloque activo (ARQUITECTURA §7.3, D-31):** los pisos se pintan de abajo hacia arriba por elevación; inferiores atenuados (α 0,35), activo opaco y superiores solo contorno (α 0,12). Las aristas del bloque son sólidas hasta el piso activo y tenues por encima. `floorSpread` separa los niveles en la proyección.
- **Conectores verticales:** ascensores (azul), escaleras (naranja) y rampas (verde) unen sus paradas entre pisos del bloque activo; la parada del piso activo se marca y el conector del tramo vertical en curso se resalta.
- **Pasarelas (`link`)** a su elevación, con sus puntos `via`: opacas si tocan el piso activo y atenuadas (debajo de la pila) si no. En un tramo de pasarela los dos bloques quedan semiactivos.
- **Túnel bajo el Bloque A (§8.3.1):** las áreas cuyos nodos tienen todos `dz < 0` se dibujan rebajadas. Cuando el tramo activo pasa por el túnel, el piso se vuelve translúcido (α 0,3) y el túnel aparece debajo, opaco, con muros y contorno discontinuo.
- **Coreografía del checklist (§7.5, D-32):** en tramos `vertical`, zoom al conector, `floorSpread` 1,0 → 1,8 → 1,0 en 1,2 s y cambio de piso a mitad, con el plano de referencia deslizándose para que la imagen no salte; con `prefers-reduced-motion`, salto con fundido de 150 ms. En tramos `link`, encuadre de ambos extremos de la pasarela.
- **Orden de código (deuda de F3):** `renderer.ts` (288 → ~200 líneas) se divide en `director.ts` (cámara y presets), `canvas-observers.ts`, `choreo.ts` y `layers/compose.ts` (orden de capas). `dev/` no se tocó, así que `dev/session.ts` (274 líneas) queda para cuando se toque.
- **Medición (REGLAS §4.8):** Chrome headless, emulación móvil 393×852 (DPR 2,75 → 2) y **CPU 4×**. Transición vertical en el **Bloque B (4 pisos)**: 60 FPS; hasta la **azotea del Bloque A**: 60 FPS; cambio de piso con el selector: 60 FPS. Render medio 0,7–1,1 ms por frame (máx. 7 ms) en paneo, pinch y giro sobre P4 de B, la azotea de A y el túnel translúcido. En gestos el contador marca 33–41 FPS porque el emulador entrega solo ~27 toques por segundo y por dedo (el render ocupa < 1 ms); pendiente confirmar en el Redmi Note 13/14 4G.
- Pruebas: **250** (23 nuevas: orden de capas, translucidez por elevación, azotea, túnel del Bloque A, pasarelas en dos pasadas, conectores, `planLeg`, pulso de `floorSpread`, cambio de piso a mitad sin saltos y `prefers-reduced-motion`). Build `single`: ~239 KB (~73 KB gzip).

### Datos

- Sin cambios (`datasetVersion` 0.1.1).

## [0.4.0] — 2026-12-17 · Fase 3

Publicado en el mismo artefacto de Claude `05c46104-c5f2-438f-bc25-541f530fb828` (D-24): **App 0.4.0 · Datos 0.1.1**.

### App

- **Herramienta de mapeo `?dev=1` (`src/dev/`, ARQUITECTURA §12):** se activa con `?dev=1`, `?dev=true`, `#dev=1` o 7 toques en la versión (nunca con `embed=1`) y se abre con «Entrar al modo mapeo» bajo el plano. Fuerza la vista **2D cenital** (tilt 90°, azimut 0°) con el giro y el botón 2D/3D bloqueados.
  - **Edición:** crear nodos (encadenados), moverlos con **imán** (cae sobre nodos cercanos o se alinea en x/y, con guías), unir con `Shift`+clic o el modo «Unir» (táctil), tipo de nodo (`path`, `door`, `entrance`, `reception`, `landing`, `anchor`), `dz`, `zone`, `landmark`, escalones y pendiente de aristas, y **polígonos de `areas`** (tipo, ID, POI; vértices arrastrables). Deshacer y atajos de teclado.
  - **Calibración:** plano real (SVG/PNG/WebP/JPEG) o placeholder generado desde las áreas; ≥ 3 puntos con sus metros (toman las coordenadas de un nodo cercano), afín por mínimos cuadrados de `core/geo`, error residual por punto y aviso si supera 0,5 m (W004).
  - **Superposición de validación en vivo:** W001 (huérfanos, sin contar conectores ni pasarelas), W007 (nodos, aristas y áreas fuera del contorno), W008 y W009.
  - **Exportación `wfPatch`:** diff mínimo contra el archivo fuente exacto, conforme a `schemas/patch.schema.json`; textarea seleccionable siempre visible, botón Copiar (con respaldo si el portapapeles está bloqueado) y descarga `.json` donde el entorno la permita. Aviso de las referencias de otros archivos antes de borrar un nodo.
  - **Borradores** por piso en IndexedDB (incluido el archivo del plano), restaurados al recargar; si IndexedDB no está disponible, la herramienta avisa y sigue.
- **`engine/`:** `Renderer.setTool()`, `setMappingMode()` e `invalidate()`; `ToolHost` reparte los punteros entre la herramienta y los gestos (D-28).
- **`core/dataset/patch.ts`:** `applyFloorPatch`, `diffFloor`, `edgeKey`, referencias externas y colgantes (puro, sin DOM).
- **`pnpm apply-patch <archivo.json> [--dry-run] [--force]`:** esquema, archivo destino, IDs de otro piso, versión base (código 2 sin `--force`), cascada de aristas, referencias cruzadas reportadas sin borrarlas, escritura con Prettier y `pnpm validate` (D-30).
- **`dev/` fuera del bundle principal:** en `single` viaja como texto inerte y solo se ejecuta al activarlo; en `pwa`, chunk propio. `scripts/check-dev-split.ts` lo verifica en cada `build:single` (D-29). Probado en Chrome headless y dentro de un iframe `sandbox="allow-scripts"`.
- Pruebas: **227** (39 nuevas: `wfPatch`, `apply-patch`, modo mapeo y `ToolHost`, helpers de `dev/` y la sesión de mapeo de punta a punta). Build `single`: ~229 KB (~70 KB gzip), de los que el JS principal son ~137 KB y `dev/` inerte ~82 KB.

### Datos

- Sin cambios (`datasetVersion` 0.1.1).

## [0.3.0] — 2026-12-12 · Fase 2

Publicado en el mismo artefacto de Claude `05c46104-c5f2-438f-bc25-541f530fb828` (D-24): **App 0.3.0 · Datos 0.1.1**.

### App

- **`engine/camera`:** cámara de 5 parámetros (`center` en metros SITE, `zoom` log2, `azimuth`, `tilt` 30° isométrico / 90° 2D, `floorSpread`) y proyección afín 2D con su inversa (pantalla → metros del piso activo). Operaciones con punto focal fijo (zoom, giro, paneo), encuadre de cajas, límites, interpolación (zoom logarítmico, azimut por el camino corto), trayectoria **van Wijk & Nuij** y animador con fundido de 150 ms bajo `prefers-reduced-motion` (D-26).
- **`engine/gestures`:** reconocedor puro de Pointer Events (umbral de arrastre 6 px, pinch > 4 %, giro > 12°, base nueva al cambiar el número de dedos, tercer dedo ignorado), velocidad de los últimos 100 ms, inercia exponencial (τ = 325 ms), resistencia y rebote elástico en zoom y paneo. Cualquier toque, rueda o tecla cancela la animación automática (P4). Escritorio: rueda en el cursor, `ctrl+rueda` (pinch del trackpad, `deltaMode` normalizado), clic derecho o `Shift` para girar, flechas, `+`/`−`, `Q`/`E` y `R`. Contención: `touch-action: none`, `overscroll-behavior: none`, `gesturestart` bloqueado.
- **`engine/renderer` + `engine/layers`:** interfaz `Renderer` (`renderer-api.ts`) e implementación Canvas 2D sin Preact. Capas: calles exteriores, bloques no activos como prismas ordenados por profundidad, piso activo con el placeholder de `areas`, ruta (tramo activo resaltado con guiones animados, tramos de otros pisos atenuados), origen/destino/nodos y etiquetas en pantalla (siempre derechas, descarte por colisión, código o nombre según el zoom). Vista general para los tramos exteriores. Render bajo demanda con flag de suciedad, **cero asignaciones en el bucle**, DPR ≤ 2, calidad reducida durante gestos y animaciones, toque sobre un salón (proyección inversa).
- **UI:** tarjeta «Plano» conectada al buscador (destino → su piso, bloque o salón resaltado) y al calculador (ruta dibujada; cada paso del checklist encuadra su tramo y cambia de piso), selector de bloque y piso, botones `+`/`−`, 2D/3D y **«Restablecer vista»** (solo cuando la vista se aleja del valor por defecto; todos a la derecha, lejos del gesto «atrás» de iOS), y «Ir aquí» al tocar un salón. Tema claro/oscuro.
- **Diagnóstico (`dev/`):** contador de FPS y ms por frame en el plano con `?dev=1`, `#dev=1` o 7 toques sobre la versión (D-27).
- **Medición (REGLAS §4.8):** Chrome headless con emulación móvil (DPR 2,75 → limitado a 2) y **CPU 4×**: paneo 54–60 FPS, pinch + giro 58–60 FPS, animación de cámara 60 FPS (tope del navegador headless); render medio 0,6–2 ms por frame (máx. 8,9 ms en un frame aislado). Con CPU 6×: 56–60 FPS. Pendiente: confirmar en el Redmi Note 13/14 4G con el contador de FPS.
- Pruebas: **188** (55 nuevas: `engine/camera`, `engine/gestures`, `engine/layers`, vista y bucle). Build `single`: ~146 KB (~44 KB gzip).

### Datos

- Sin cambios (`datasetVersion` 0.1.1).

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
