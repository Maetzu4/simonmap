# WayFinder Unisimón — Registro de decisiones (ADR breve)

> Cada decisión: contexto, decisión y alternativas descartadas (máximo 10 líneas). Ver `REGLAS_DESARROLLO.md §8`.
> Las decisiones D-01 a D-18 se cerraron en la planificación (2026-11-30, `ARQUITECTURA.md §15`).

## Publicación en Qwestar

| Campo | Valor |
|---|---|
| Pieza | **WayFinder Unisimón** (HTML, borrador privado) |
| `pieceId` | **`q3pvffgf4q`** |
| Proyecto (curso) de Qwestar | `31a064b7-e748-4803-a88c-24d59807df47` · «WayFinder Unisimón» |
| Enlace de revisión (Studio) | https://app.qwestar.ai/pieces/q3pvffgf4q |
| Vista previa del borrador | https://content.qwestar.ai/h/q3pvffgf4q?preview=1 |
| Creada | 2026-11-30 (F0) |

Siempre se reemplaza **esta misma pieza** (mismo `pieceId`) para que el enlace y el `embedUrl` no cambien. Claude nunca la publica (`REGLAS §7.5`).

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

### D-14 · MVP en Qwestar (destino B)
**Decisión:** el MVP se despliega como `single` en una pieza de Qwestar (tope 4,5 MB). El destino A queda listo, sin publicar.

### D-15 · Dispositivo de referencia
**Decisión:** Redmi Note 13/14, variante 4G, con presupuestos conservadores (`ARQUITECTURA §14`).

### D-16 · Horario de entradas
**Decisión:** todas las entradas principales se consideran abiertas durante la jornada; el campo `hours` queda reservado y sin usar en el MVP.

### D-17 · Sin repositorio externo
**Decisión:** se trabaja en el espacio de Claude; la fuente de verdad es `wayfinder-src-vX.Y.Z.zip` entregado en cada entrega (con historial `git` local); Qwestar es solo destino de publicación. **S1 cerrado (2026-11-30):** el responsable del proyecto guarda cada `.zip` y lo adjunta al iniciar cada conversación nueva.

### D-18 · Solo Qwestar durante el MVP
**Decisión:** sin dominio propio ni Vercel en esta etapa; el destino A se verifica en local en F8 y no se publica.

---

## Decisiones nuevas (F0)

### D-19 · Dependencias de desarrollo y de build (F0)
**Contexto:** `REGLAS §4.7` exige justificar dependencias nuevas. **Decisión:** en el bundle solo viajan `preact` y `@preact/signals` (ya decididas en D-04; ~18 KB gzip el HTML completo de F0). Solo en desarrollo: `vite` + `@preact/preset-vite`, `vite-plugin-singlefile` (genera el destino `single`; 0 KB en tiempo de ejecución), `ajv` + `ajv-formats` (validador, solo `scripts/`), `tsx` (ejecuta los scripts TS), `vitest`, `eslint` + `typescript-eslint`, `prettier`, `simple-git-hooks` + `lint-staged` (pre-commit), `cross-env`. **TypeScript fijado en 6.0.x** porque `typescript-eslint` aún no soporta TS 7. **Descartado:** `vite-plugin-pwa` hasta F8; un validador propio sin JSON Schema.

### D-20 · Las dos variantes del túnel del Bloque A
**Contexto:** S2 (acceso sin escalones al sector Teatro/parqueadero) no está confirmado. **Decisión:** `data/` modela el caso **sin** acceso alterno (conservador: el reporte lo marca como «requiere asistencia» en la Portería Bloque A). La variante **con** acceso alterno (entrada vehicular desde la calle) vive en las pruebas (`tests/helpers/bundle.ts → withAlternateTunnelAccess`) y verifica que el modo accesible la encuentra sola. Al confirmar S2 basta con pasar esos nodos y aristas a `data/`. **Descartado:** mantener dos datasets paralelos en `data/`.

### D-21 · La pieza de Qwestar no lleva narración ni kit de juego
**Contexto:** la guía de formato HTML de Qwestar sugiere narración con voz y llamadas `qwestar.*`. **Decisión:** WayFinder no las usa: voz y audio están fuera del alcance del MVP (`ARQUITECTURA §1`) y la app no es un juego con puntaje. Sí se respetan sus reglas compatibles: sin emojis en la interfaz, `<title>` descriptivo, `id="inicio"`, objetivos táctiles ≥ 44 px y almacenamiento tolerante a fallos.

### D-22 · Subida a Qwestar por el canal MCP con el build comprimido
**Contexto:** desde el espacio de trabajo de Claude, la política de red bloquea la URL firmada de subida de Qwestar (Supabase) y los dominios `*.qwestar.ai` (403 del proxy), así que el `index.html` solo puede llegar por las herramientas MCP de Qwestar, pasando por el texto de la llamada. **Decisión:** `pnpm pack:qwestar` envuelve `dist/index.html` sin cambios en `dist-pack/wayfinder.packed.html` (gzip + base64, ~25 KB) que se descomprime en el navegador con `DecompressionStream` y `document.write`, sin red. El contenido que se ejecuta es byte a byte el build `single`. Se verificó en Chrome dentro de un iframe con `sandbox` sin `allow-same-origin`. **Descartado:** subir 73 KB de JS minificado como texto (más propenso a errores de transcripción). **Límite:** cuando los planos reales hagan crecer el build, este canal dejará de ser práctico; habrá que habilitar el host de subida para esta sesión o subir el archivo a mano desde el Studio.
