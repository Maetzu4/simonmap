# SimónMap — Registro de decisiones (ADR breve)

> Cada decisión: contexto, decisión y alternativas descartadas (máximo 10 líneas). Ver `REGLAS_DESARROLLO.md §8`.
> Las decisiones D-01 a D-18 se cerraron en la planificación (2026-11-30, `ARQUITECTURA.md §15`).

## Publicación como artefacto de Claude (D-24)

| Campo | Valor |
|---|---|
| Artefacto | **SimónMap** (página HTML del destino `single`) |
| `slug` | **`05c46104-c5f2-438f-bc25-541f530fb828`** |
| Enlace | https://claude.ai/artifact/1iJfNxXZFESwgFPbHf4Bwm |
| Visibilidad | Privado para su dueño hasta que él lo comparta desde claude.ai |
| Creado | 2026-12-12 (v0.1.0, como «WayFinder Unisimón»); renombrado a SimónMap en v0.2.0 |

Siempre se republica **este mismo artefacto** para que el enlace no cambie (`REGLAS §7.5`).

### Histórico: pieza de Qwestar (F0, ya no se usa)

Pieza `q3pvffgf4q` («WayFinder Unisimón», borrador privado) en el proyecto de Qwestar `31a064b7-e748-4803-a88c-24d59807df47`. Nunca se publicó: la herramienta de Qwestar solo permite publicar a mano desde el Studio. Se abandona con D-24.

---

### D-01 · Canvas 2D con proyección afín
**Contexto:** vista isométrica por pisos en gama de entrada. **Decisión:** Canvas 2D propio con una afín por plano horizontal; WebGL solo como plan B detrás de la interfaz `Renderer`. **Descartado:** Three.js/Babylon (3D innecesario), CSS 3D (aplana `preserve-3d` con opacidad), SVG en vivo (repintados costosos).

### D-02 · Cuatro marcos de referencia en metros
**Contexto:** los planos llegan en formatos y escalas distintos. **Decisión:** GEO → SITE → BUILDING → IMAGEN; los planos se calibran y los nodos no dependen de la imagen. **Descartado:** coordenadas en píxeles del plano (cambiar un plano rompería el grafo).

### D-03 · Fuentes pequeñas, dataset compilado atómico
**Contexto:** edición por chat y actualización segura. **Decisión:** muchos JSON pequeños en `data/`, compilados a un único `dist-data/dataset.json` con hash. **Descartado:** un JSON gigante editable a mano; carga perezosa por piso (estados mixtos).

### D-04 · Preact + Signals; motor independiente
**Decisión:** UI en Preact + `@preact/signals` (~4 KB). `engine/` no conoce el framework. **Descartado:** React completo (peso), frameworks con runtime CSS-in-JS.

### D-05 · Idioma de claves y textos
**Decisión:** claves JSON en inglés y camelCase; textos visibles, documentación y nombres de lugares en español.

### D-06 · IDs completos y estables
**Decisión:** toda referencia usa el ID completo (`s1.a.p2.n014`); los IDs publicados son inmutables. **Descartado:** IDs relativos al archivo (ambiguos al mover datos).

### D-07 · Accesibilidad derivada
**Decisión:** la accesibilidad sale de atributos físicos (`steps`, `slopePct`, `curbRamps`, tipo de conector), con override explícito opcional. **Descartado:** marcar `accessible` a mano en cada arista (se desincroniza).

### D-08 · Dos destinos de build
**Decisión:** `pwa` (dominio propio, service worker) y `single` (un `index.html` autocontenido) desde el mismo código y dataset.

### D-09 · La congestión de ascensores encarece, nunca bloquea
**Decisión:** en franja pico se usa `elevatorWaitPeakSec` y se muestra un aviso; en modo accesible el aviso es informativo y no cambia la ruta.

### D-10 · Letras de bloque únicas en la universidad
**Decisión:** un código completo identifica un único salón y la sede se deduce de la letra. Hay bloques sin letra con nombre propio (Coliseo), que se buscan por nombre.

### D-11 · Formato estricto de código
**Decisión:** letra + piso (1–2 dígitos) + salón (2 dígitos); los dos últimos dígitos siempre son el salón. Sin sufijos ni códigos especiales.

### D-12 · Franjas pico
**Decisión:** ventana de −5 a +10 min alrededor de cada cambio de clase. Lunes a viernes 08:00–18:00 en horas pares; sábados 08:00, 10:00 y 12:00; domingos sin franjas. Zona `America/Bogota`. Aviso sutil en la UI.

### D-13 · Desniveles dentro de un piso
**Contexto:** túnel rebajado bajo el Bloque A (Sede 1). **Decisión:** `steps` en aristas + `dz`/`zone` en nodos, dentro del mismo `level`. **Descartado:** modelarlo como «piso 0» (no hay sótanos y rompería la numeración).

### D-14 · MVP en Qwestar (destino B) — *reemplazada por D-24 (2026-12-12)*
**Decisión:** el MVP se despliega como `single` en una pieza de Qwestar (tope 4,5 MB). El destino A queda listo, sin publicar.

### D-15 · Dispositivo de referencia
**Decisión:** Redmi Note 13/14, variante 4G, con presupuestos conservadores (`ARQUITECTURA §14`).

### D-16 · Horario de entradas
**Decisión:** todas las entradas principales se consideran abiertas durante la jornada; el campo `hours` queda reservado y sin usar en el MVP.

### D-17 · Sin repositorio externo
**Decisión:** se trabaja en el espacio de Claude; la fuente de verdad es `wayfinder-src-vX.Y.Z.zip` entregado en cada entrega (con historial `git` local); el destino de publicación es el artefacto de Claude (D-24; antes Qwestar). **S1 cerrado (2026-11-30):** el responsable del proyecto guarda cada `.zip` y lo adjunta al iniciar cada conversación nueva.

### D-18 · Solo Qwestar durante el MVP — *reemplazada por D-24 (2026-12-12)*
**Decisión:** sin dominio propio ni Vercel en esta etapa; el destino A se verifica en local en F8 y no se publica.

---

## Decisiones nuevas (F0)

### D-19 · Dependencias de desarrollo y de build (F0)
**Contexto:** `REGLAS §4.7` exige justificar dependencias nuevas. **Decisión:** en el bundle solo viajan `preact` y `@preact/signals` (ya decididas en D-04; ~18 KB gzip el HTML completo de F0). Solo en desarrollo: `vite` + `@preact/preset-vite`, `vite-plugin-singlefile` (genera el destino `single`; 0 KB en tiempo de ejecución), `ajv` + `ajv-formats` (validador, solo `scripts/`), `tsx` (ejecuta los scripts TS), `vitest`, `eslint` + `typescript-eslint`, `prettier`, `simple-git-hooks` + `lint-staged` (pre-commit), `cross-env`. **TypeScript fijado en 6.0.x** porque `typescript-eslint` aún no soporta TS 7. **Descartado:** `vite-plugin-pwa` hasta F8; un validador propio sin JSON Schema.

### D-20 · Las dos variantes del túnel del Bloque A
**Contexto:** S2 (acceso sin escalones al sector Teatro/parqueadero) no está confirmado. **Decisión:** `data/` modela el caso **sin** acceso alterno (conservador: el reporte lo marca como «requiere asistencia» en la Portería Bloque A). La variante **con** acceso alterno (entrada vehicular desde la calle) vive en las pruebas (`tests/helpers/bundle.ts → withAlternateTunnelAccess`) y verifica que el modo accesible la encuentra sola. Al confirmar S2 basta con pasar esos nodos y aristas a `data/`. **Descartado:** mantener dos datasets paralelos en `data/`.

### D-21 · La pieza de Qwestar no lleva narración ni kit de juego — *reemplazada por D-24 (2026-12-12)*
**Contexto:** la guía de formato HTML de Qwestar sugiere narración con voz y llamadas `qwestar.*`. **Decisión:** WayFinder no las usa: voz y audio están fuera del alcance del MVP (`ARQUITECTURA §1`) y la app no es un juego con puntaje. Sí se respetan sus reglas compatibles: sin emojis en la interfaz, `<title>` descriptivo, `id="inicio"`, objetivos táctiles ≥ 44 px y almacenamiento tolerante a fallos.

### D-22 · Subida a Qwestar por el canal MCP con el build comprimido — *reemplazada por D-24 (2026-12-12); `pnpm pack:qwestar` se retiró en v0.2.0*
**Contexto:** desde el espacio de trabajo de Claude, la política de red bloquea la URL firmada de subida de Qwestar (Supabase) y los dominios `*.qwestar.ai` (403 del proxy), así que el `index.html` solo puede llegar por las herramientas MCP de Qwestar, pasando por el texto de la llamada. **Decisión:** `pnpm pack:qwestar` envuelve `dist/index.html` sin cambios en `dist-pack/wayfinder.packed.html` (gzip + base64, ~25 KB) que se descomprime en el navegador con `DecompressionStream` y `document.write`, sin red. El contenido que se ejecuta es byte a byte el build `single`. Se verificó en Chrome dentro de un iframe con `sandbox` sin `allow-same-origin`. **Descartado:** subir 73 KB de JS minificado como texto (más propenso a errores de transcripción). **Límite:** cuando los planos reales hagan crecer el build, este canal dejará de ser práctico; habrá que habilitar el host de subida para esta sesión o subir el archivo a mano desde el Studio.

---

## Decisiones nuevas (F1 · v0.2.0)

### D-23 · El producto se llama SimónMap
**Contexto:** nombre público más corto y propio de la universidad. **Decisión:** «SimónMap» en la interfaz, el `<title>`, el README, `docs/` y el reporte de accesibilidad. **No cambian** los identificadores técnicos: `wfPatch`, eventos `wf:*`, paquete `wayfinder-src-vX.Y.Z.zip`, nombre del repositorio (`wayfinder-unisimon`) y del paquete npm, para no romper respaldos ni integraciones. **Descartado:** renombrar todo (rompería el protocolo de `.zip` y el contrato `postMessage`).

### D-24 · Publicación como artefacto de Claude, sin Qwestar
**Contexto:** Qwestar no deja que Claude publique y el responsable no tiene acceso al Studio, así que no podía probar la app. **Decisión:** el destino `single` se publica como **artefacto de Claude** al cierre de cada entrega, siempre en el mismo artefacto (slug arriba), y Claude entrega su enlace junto con el `.zip`. Sin herramienta de artefactos, se envía `dist/index.html` como archivo descargable. Compartirlo es decisión del dueño desde claude.ai. Se mantiene el tope de 4,5 MB por el dispositivo de referencia. `data/config.json → embed.allowedOrigins` queda vacío hasta definir los orígenes de la app oficial (F8). **Limitaciones aceptadas** (ARQUITECTURA §13.3): dentro del artefacto no hay GPS, ni parámetros de URL, ni descargas, y reabrirlo requiere red. **Reemplaza:** D-14, D-18, D-21 y D-22.

### D-25 · Modelo de costos y tramos de F1
**Contexto:** `ARQUITECTURA §8.2` fija los costos principales pero deja abiertos algunos casos. **Decisión:** (1) los conectores verticales se expanden en un arco entre **todo par de paradas**, así la espera del ascensor se cobra una sola vez por abordaje; (2) un cruce de cebra cuenta como **no controlado** (misma penalización), así el semaforizado se prefiere ante desvíos cortos; (3) una rampa entre pisos cuesta 2× la escalera por piso; (4) cada escalón corto suma 0,5 s en modo estándar; (5) el modo accesible considera "atrapado" a un origen sin ninguna entrada ni nodo exterior alcanzable (caso 5 de §8.3) y lo lleva a la asistencia de su propio bloque o, si no tiene, a la más cercana. **Descartado:** cobrar la espera en cada tramo entre paradas consecutivas (penaliza los viajes largos).


---

## Decisiones nuevas (F2 · v0.3.0)

### D-26 · Convenciones de la cámara y de la proyección
**Contexto:** `ARQUITECTURA §7.1–§7.2` deja abiertos valores y signos. **Decisión:** `zoom` = log2 de píxeles CSS por metro, en `[−1, 7]` (0,5 a 128 px/m); `azimuth` = rumbo (grados, horario desde el Norte) que queda arriba en pantalla; inclinación isométrica **30°** (el suelo se achata a sin 30° = 0,5, la isometría 2:1 clásica) y 90° en 2D; la constante `k` del desplazamiento vertical es `2^zoom · cos(tilt)`, así los pisos se separan con el zoom y en 2D no se separan. La proyección se centra en la elevación del piso activo (`zRef`) y su inversa devuelve metros de ese piso. Las animaciones usan van Wijk solo si el centro se mueve más de ~¾ del ancho visible. **Descartado:** isometría «verdadera» de 35,26° (planos más altos que anchos en un teléfono vertical); `k` constante en píxeles (los pisos se encimarían al alejar).

### D-27 · Diagnóstico de FPS y detalles del bucle de render en F2
**Contexto:** el criterio de salida de F2 (≥ 50 FPS) hay que poder medirlo en el teléfono, y dentro del artefacto no llegan `?dev=1` ni `#dev=1` (§13.3). **Decisión:** el contador de FPS vive en `dev/` (cargado con `import()`) y se activa con `?dev=1`, `#dev=1` o **7 toques seguidos sobre el número de versión** (el acceso alternativo de §12); muestra FPS y ms por frame de la última ráfaga interactiva (gesto o animación), no del reposo. Los guiones del tramo activo se animan a ~30 fps en reposo, se detienen con `prefers-reduced-motion` y cuando el plano no está a la vista; los frames sin trabajo se saltan dentro de `requestAnimationFrame` (sin temporizadores). Con `prefers-reduced-motion`, las transiciones de cámara saltan al destino con un fundido de 150 ms. **Descartado:** contador siempre visible (ruido para los estudiantes); animar los guiones a la frecuencia de la pantalla (120 Hz gasta batería sin aportar).


---

## Decisiones nuevas (F3 · v0.4.0)

### D-28 · Gancho de herramientas del motor y modo mapeo
**Contexto:** la herramienta `?dev=1` (§12) tiene que editar sobre el plano, pero `engine/` no puede conocer `dev/` (REGLAS §1.4–1.5). **Decisión:** el `Renderer` expone `setTool(MapTool | null)`, `setMappingMode(on)` e `invalidate()`. Un `MapTool` recibe primero los punteros (en metros SITE del piso activo) y decide si se los queda (arrastrar un nodo) o los deja pasar a los gestos (paneo y pinch siguen funcionando); los toques que nadie reclama le llegan como `tap`. Con herramienta activa, el motor solo pinta la losa del piso y la herramienta dibuja el borrador. El modo mapeo fija la vista por defecto en 2D cenital (tilt 90°, azimut 0°) y bloquea el giro (dos dedos, `Q`/`E`) y el botón 2D/3D. **Descartado:** que `dev/` escuche el canvas por su cuenta (pelearía con los gestos) o un segundo canvas superpuesto (doble proyección y doble DPR).

### D-29 · `dev/` fuera del bundle principal también en el destino `single`
**Contexto:** `vite-plugin-singlefile` mete cualquier `import()` dentro del único bundle, así que en `single` el código de `dev/` (~82 KB con el editor) viajaba en el JS principal, aunque sin ejecutarse. **Decisión:** en `single`, `dev/` se compila aparte (`vite.dev.config.ts`, IIFE que registra `window.__simonmapDev`) y `scripts/embed-dev.ts` lo inserta en `dist/index.html` como `<script type="text/plain" id="wf-dev-src">`, un texto que el navegador no ejecuta. `app/dev-loader.ts` lo convierte en código solo al activar las herramientas (nunca con `embed=1`). En `pwa` y en `pnpm dev` sigue siendo un `import()` normal (chunk propio). `scripts/check-dev-split.ts` verifica en cada `build:single` que ningún `<script>` ejecutable contenga código de `dev/`. Sus textos viven en `src/dev/strings.es.ts` (no en `ui/strings.es.ts`) y sus estilos se inyectan desde `dev/`. Probado dentro de un iframe con `sandbox="allow-scripts"` (sin mismo origen). **Descartado:** cargarlo por URL `blob:` (la política del artefacto podría bloquearla) o publicar un segundo archivo junto al artefacto (rompe el «un solo `index.html`»).

### D-30 · Semántica de `wfPatch` y `pnpm apply-patch`
**Contexto:** ESQUEMA §8 fija las reglas pero no quién las aplica. **Decisión:** `core/dataset/patch.ts` (puro) implementa `applyFloorPatch` y `diffFloor`; la herramienta exporta el *diff* contra el archivo fuente exacto (incluido con `import.meta.glob`, así los objetos no tocados nunca aparecen y no se escriben valores derivados). Orden de aplicación: `setPlan`, `removeNodes` (con sus aristas del archivo), `upsertNodes`, `removeEdges`, `upsertEdges`, POIs y áreas. `pnpm apply-patch <archivo> [--dry-run] [--force]` valida el paquete contra `patch.schema.json`, rechaza IDs de otro piso, se detiene (código 2) si `baseDatasetVersion` no coincide salvo `--force` (REGLAS §7.4), lista las referencias desde otros archivos **sin borrarlas**, escribe con Prettier y ejecuta `pnpm validate`. El plano de un piso solo se exporta (`setPlan`) con un plano real cargado y una calibración válida; el placeholder es solo para practicar. Los borradores (uno por piso) se guardan en IndexedDB con el archivo del plano; si IndexedDB falla, la herramienta avisa y sigue sin borradores. **Descartado:** exportar el piso completo (oculta qué cambió y pisa ediciones paralelas).



---

## Decisiones nuevas (F4 · v0.5.0)

### D-31 · Pila de pisos, pasarelas y túnel: reglas de dibujo
**Contexto:** `ARQUITECTURA §7.3` fija las alfas, pero no cómo convive una pasarela de otro nivel con la pila, ni qué es «rebajado» en un plano placeholder. **Decisión:** (1) los pisos del bloque activo se pintan de abajo arriba por elevación: inferiores con losa y áreas a α 0,35 (solo losa durante gestos), activo opaco, superiores solo contorno a α 0,12; las aristas verticales del bloque son sólidas hasta el piso activo y tenues por encima. (2) Las pasarelas se pintan en **dos pasadas**: las que no tocan el piso activo (α 0,35) **antes** de la pila, para que una pasarela de planta baja no quede encima de un piso superior; las que lo tocan, opacas, después. (3) Un área es **rebajada** si todos los nodos del grafo dentro de ella tienen `dz < 0` (toma el menor); se dibuja desplazada por su `dz`. Cuando el tramo activo pasa por un nodo con `dz < 0`, el piso activo se pinta a α 0,3 sobre el sector rebajado, que va opaco, con muros y contorno discontinuo. (4) En un tramo `link` los dos bloques se dibujan con su piso de la pasarela como activo y factor 0,75 («semiactivos»). (5) En modo mapeo sigue pintándose solo la losa. **Descartado:** un campo `dz` en las áreas del esquema (duplica lo que ya dicen los nodos).

### D-32 · Transición vertical sin saltos
**Contexto:** `§7.5` pide subir `floorSpread` de 1,0 a 1,8 y volver, cambiando el piso a mitad. La proyección se centra en el piso activo (D-26), así que cambiar de piso a mitad haría saltar la imagen Δz·k píxeles. **Decisión:** durante un tramo `vertical` el plano de referencia `zRef` se desliza del piso de salida al de llegada con el progreso de la animación (`FloorTransition`), y el piso activo cambia una sola vez al 50 %. `floorSpread` sigue `1 + 0,8·sin(πt)`; duración fija de 1,2 s, sin van Wijk, encuadre mínimo de 12 m alrededor del conector. Con `prefers-reduced-motion`, salto directo al piso final con el fundido de 150 ms. Si un toque cancela la animación, se completa el cambio de piso al instante. La cámara (`Director`) y los observadores del canvas salen de `renderer.ts`, que queda en ~200 líneas. **Descartado:** cambiar de piso al final (el piso de llegada no se ve mientras se separan los niveles).


---

## Decisiones nuevas (F5 · v0.6.0)

### D-33 · Escena urbana: mapa base, cruces, prismas y etiquetas
**Contexto:** `§7.3` pide un mapa base urbano, pero `basemap.json` no tenía formato ni validación, y los prismas se pintaban sin muros y antes que todas las pasarelas, que cruzaban techos ajenos. **Decisión:** (1) `assets/urban/basemap.json` es un FeatureCollection de polígonos en metros SITE (`site`, `street`, `sidewalk`, `green`, `plaza`) con `schemas/basemap.schema.json`; `pnpm validate` lo revisa (E001, E004) y el motor lo parsea de forma defensiva. Fuera de `dataset.json` (la app lo importa y lo pasa al `Renderer`), sin subir `schemaVersion`. (2) Los cruces salen de las aristas `crossing` (no se duplican en el mapa base), con la franja de 4 m recortada a la calzada; el aviso de rampas se dibuja siempre que haya zoom suficiente y, lejos, solo en el cruce activo. (3) Prismas con los muros que miran al observador (normal exterior según el sentido del contorno), intercalados por profundidad con las pasarelas inactivas; cada pasarela se corta en el contorno de los bloques que une y ese tramo se pinta justo antes del prisma. (4) Etiquetas por zoom: sedes < 3 px/m (junto al borde sur de la sede, para no tapar los bloques), bloques ≥ 0,6 px/m, calles ≥ 2,5 px/m deslizándose por su eje lejos del centro. **Descartado:** redibujar el prisma sobre la pasarela (falla si el prisma está detrás del bloque activo); incluir el mapa base en `dataset.json` (cambio de esquema sin beneficio).

### D-34 · Coreografía de exteriores y vista previa continua
**Contexto:** `§7.5` pide `exit`, `outdoor`/`cross`, `enter` y `arrive`/`assist`, y el criterio de salida de F5 es salir, cruzar y entrar sin cortes. **Decisión:** (1) `engine/choreography/` (`presets.ts`, `transition.ts`, `tour.ts`); `choreo.ts` queda como punto de entrada. (2) `exit` y `enter` usan van Wijk **siempre** (`vanWijk: 'force'`) y duran ≥ 1 s; exteriores al norte; `enter` al `defaultAzimuth` con pulso de `floorSpread` a 1,4. (3) Transición de escena generalizada (D-32): el plano `zRef` se desliza desde donde lo dejó el tramo anterior en **todo** cambio de tramo; un peso «interior» (0–1) funde pila ↔ prisma con *smoothstep* sobre el progreso **lineal** del tiempo (sobre el suavizado cúbico el medio era demasiado brusco). (4) Si un toque corta la animación, la cámara se desplaza para que el suelo bajo el dedo no salte cuando el plano se asienta. (5) Duración automática de 200 ms por nivel de zoom. (6) «Ver recorrido» (`Renderer.playRoute`) encadena todos los tramos con pausas de 250 ms en la calle y 700 ms en interiores, emite `step` para que el checklist lo siga y se detiene con cualquier toque, rueda o tecla (`InputHost.onInterrupt`). **Descartado:** una única animación de toda la ruta (no se podría seguir paso a paso en el checklist); cambiar de piso al empezar el `exit` (la pila desaparecería de golpe).


---

## Decisiones nuevas (F6 · v0.7.0)

### D-35 · Mapa demostrativo ficticio mientras llegan los planos oficiales
**Contexto:** Infraestructura no entregó planos, y los rectángulos mínimos del placeholder no mostraban lo que hace la app. **Decisión:** `data/` pasa a un **campus demostrativo ficticio** (datos 0.2.0): distribuciones completas por piso (pasillos, salones, laboratorios, baños, cafeterías, recepciones, Teatro y camerinos, sala de lectura, azotea con techo verde, Coliseo con gimnasio), una rampa interior en el Bloque B y un mapa base con Calle Principal, andenes, plazoletas, parqueadero y zonas verdes. **Se conservan todos los IDs publicados** (solo se mueven; los nuevos nodos empiezan en `n100`). El sello lo controla el campo opcional `campus.demo { label, note }` (esquema `1`, aún sin publicar): la UI muestra «Mapa demostrativo» mientras exista y desaparece al borrarlo; el texto de respaldo vive en `ui/strings.es.ts`. Los planos reales entran después por `assets/plans/` + `wfPatch` (§7.4) sin tocar la lógica. **Descartado:** un sello fijo en el código (obliga a publicar una versión de la app para quitarlo).

### D-36 · Interfaz móvil a pantalla completa y márgenes de encuadre
**Contexto:** F6 pide el plano como protagonista con búsqueda flotante, hoja inferior y controles a la derecha, pero el motor encuadraba sobre todo el canvas y la ruta quedaba bajo la hoja. **Decisión:** el canvas ocupa toda la pantalla; `Renderer.setInsets({top,right,bottom,left})` reserva lo que tapan la barra de búsqueda, la fila de bloque/piso, los controles y la hoja (como máximo 60 % del alto), y `frameBounds` coloca el centro del encuadre en el centro del área libre (la vista por defecto se re-encuadra si estaba en reposo). La hoja tiene tres alturas (`peek`, `half`, `full`), un asa que es un botón real (teclado y lector de pantalla) y arrastre con ajuste a la altura más cercana. El selector Estándar / Accesible vive en la cabecera de la hoja (siempre visible), el tema es `auto`/claro/oscuro y modo, tema y última sede se guardan en `localStorage` de forma prescindible (`app/prefs.ts`). Un único `aria-live` anuncia ruta, paso, hora pico, asistencia y ubicación. **Descartado:** panel lateral izquierdo (choca con el gesto atrás de iOS, REGLAS §5.2).

### D-37 · PWA con un plugin propio, sin `vite-plugin-pwa`
**Contexto:** `ARQUITECTURA §3` preveía `vite-plugin-pwa` (Workbox), pero el SW necesario es pequeño y una dependencia nueva exige justificación (REGLAS §4.7). **Decisión:** `src/pwa/` genera el manifest y el texto de `sw.js` (funciones puras, probadas) y `scripts/lib/pwa-plugin.ts` los emite solo en `pnpm build` (destino `pwa`, carpeta `dist-pwa/`), con íconos SVG y PNG 192/512/maskable. Caché versionada con todo precargado y *cache-first*; sin `skipWaiting`, la versión nueva entra en el siguiente arranque (§6). `registerServiceWorker` solo actúa con `BUILD_TARGET=pwa`, fuera de `embed`, en contexto seguro y si existe `navigator.serviceWorker`; en `single` el bloque se elimina en el build y `scripts/check-targets.ts single` verifica que `dist/index.html` no contenga `serviceWorker` ni manifest. Verificado: instalable (Chrome sin errores de instalabilidad) y ruta completa sin red. **Descartado:** Workbox (~20 KB y configuración que no aporta para un solo dataset).

### D-38 · Ubicación de F6: una lectura explícita, encajada al grafo exterior
**Contexto:** F6 pide «Usar mi ubicación» sin esperar a F7 (geocercas, `watchPosition`, simulador de trayectos). **Decisión:** `src/location/` define `LocationSource` (GPS real con `navigator.geolocation` inyectado, o simulado) y `locateOnCampus`: una sola lectura tras un toque, descartada si tiene más de 30 s, si su precisión supera 120 m o si está a más de 200 m de todo nodo exterior; si no, se encaja al nodo `ext.*` más cercano, que pasa a ser el origen. La sede solo se decide con margen (`precisión < distancia al borde − 15 m`, §10.2). Errores en español (`denied` explica el caso del artefacto de Claude) y el botón se oculta tras `denied`/`unsupported`; `gps=0` lo apaga. Nunca se guarda la posición. **Pendiente F7:** permanencia de 10 s, histéresis de 20 m y lectura continua en tramos exteriores.

---

## Decisiones nuevas (F7 · v0.8.0)

### D-39 · Seguimiento continuo con filtro de ruido y geocercas (completa D-38)
**Contexto:** §10.2 fija permanencia de 10 s, histéresis de 20 m y `watchPosition` solo en tramos exteriores; F7 pide además un modo continuo opcional con marcador y halo. **Decisión:** (1) `LocationSource.watch()` (GPS real con `clearWatch` idempotente y simuladores: `manualTrack`, `walkReadings`, `trajectorySource`). (2) Botón explícito «Seguir mi ubicación» / «Detener» (tarjeta del destino y control del plano); nunca arranca solo y no se guarda nada. Se aparta de «solo en tramos exteriores» porque lo enciende la persona. (3) Filtro (`location/filter.ts`): descarta lecturas de más de 30 s, desordenadas, con precisión peor que 50 m o con salto > 7 m/s tras restar ambas precisiones; tras 3 saltos seguidos re-ancla. (4) Zonas: cada sede, `street` (fuera de las sedes a ≤ 60 m) y `off`; la sede se decide con margen de 15 m, entrar exige 10 s (la primera lectura decide al instante), salir exige 20 m fuera. (5) Sin ruta, «Mi ubicación» sigue a la persona como origen; con ruta, un cambio de zona solo **sugiere** «Recalcular desde aquí» (el paso nunca avanza solo). (6) Marcador en su propia capa (`user`, entre marcadores y etiquetas): halo en metros sobre el suelo, gris si la señal es débil; la cámara se mueve una sola vez (primer fix, sin ruta). (7) `denied`/`unsupported` detienen y retiran los botones; `timeout`/`unavailable` solo ponen el marcador en gris. `gps=sim` reproduce en escritorio la ruta Sede 1 → Sede 2. **Descartado:** filtro de Kalman (sin datos reales para ajustarlo) y recalcular automáticamente.

### D-40 · Ajustes de la pasada de QA de F7
**Contexto:** la QA de rutas estrella mostró que «teatro» elegía «Camerinos del Teatro» (alias y nombre empatan en `name-exact`) y que el build `single` pedía `/favicon.ico`. **Decisión:** en la búsqueda, dentro de una misma clase, gana el resultado cuyo **nombre propio** es la consulta (antes de sede y distancia, §9.4); el build `single` lleva el ícono de SimónMap en línea (`data:`), sin peticiones de red. `src/dev/session.ts` se divide (tipos en `session-types.ts`) y `renderer.ts` delega el pintado a `paintFrame` para quedar en ~250 líneas. **Descartado:** reordenar alias en los datos (no escala a los planos oficiales).

