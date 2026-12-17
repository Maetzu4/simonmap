# SimónMap — Reglas de desarrollo

> **Versión del documento:** 1.5 · 2026-12-17 (F6: `pnpm build` = destino `pwa` en `dist-pwa/`, §7.6; 1.4: F3, `pnpm apply-patch` en §7.4; antes: SimónMap, D-23; artefacto de Claude, D-24)
> **Audiencia:** desarrolladores humanos **y Claude** (vía Proyecto de Claude). Si hay conflicto, este documento manda sobre la costumbre y `ARQUITECTURA.md` manda sobre este.

---

## 1. Reglas de arquitectura (obligatorias)

1. **Respetar las capas** (`ARQUITECTURA.md §4`). `core/` no importa nada del proyecto ni usa DOM. Una importación prohibida es un error de lint, no una sugerencia.
2. **`core/` es puro y determinista.** El reloj (`Clock`), la ubicación (`LocationSource`) y el dataset se **inyectan**. Prohibido `Date.now()`, `Math.random()` o `navigator` dentro de `core/`.
3. **Sin estado global oculto.** El estado de la app vive en `app/store` (signals). Los módulos exponen funciones o clases que reciben lo que necesitan.
4. **El motor de mapa no conoce Preact.** `engine/` recibe un `<canvas>` y un estado de cámara; la UI se comunica con él por una API pequeña (`setRoute`, `setActiveStep`, `resetView`, eventos).
5. **`dev/` es intocable desde producción.** Solo se carga con `import()` dinámico detrás de `?dev=1` y nunca en `embed=1`.
6. **Nada de lógica de rutas en la UI.** Si un componente decide algo sobre el grafo, está en la capa equivocada.

---

## 2. Convenciones de código

| Tema | Regla |
|---|---|
| Lenguaje | TypeScript `strict`, sin `any` (usar `unknown` + validación) |
| Idioma | Identificadores y comentarios técnicos en **inglés**; textos de UI y documentación en **español** |
| Tamaño | Archivos ≤ ~250 líneas. Si crece, se divide por responsabilidad |
| Exportaciones | Solo exportaciones con nombre (sin `export default`). Cada módulo expone su API pública en un `index.ts` |
| Nombres | `camelCase` para funciones y variables, `PascalCase` para tipos y componentes, `kebab-case` para archivos |
| Textos de UI | Centralizados en `src/ui/strings.es.ts` (nunca dispersos en componentes) |
| Plantillas de instrucciones | En `src/core/steps/templates.es.ts` |
| Errores | Tipos de error explícitos (`RouteNotFound`, `AmbiguousQuery`…). Nada de `throw "texto"` |
| Formato | Prettier + ESLint, que se ejecutan en el pre-commit |

---

## 3. Reglas de datos

1. **Editar solo `data/`.** `dist-data/` es generado.
2. **Un cambio de datos toca el mínimo de archivos.** Mover nodos de un piso solo toca ese `floors/{f}.json`.
3. **Los IDs son inmutables** (`ESQUEMA_DATOS.md §3`). No se renumera para "ordenar".
4. **Longitudes y costos nunca se escriben a mano.** Se derivan.
5. **Todo cambio publicado sube `config.datasetVersion`:**
   - *patch* para correcciones de coordenadas;
   - *minor* para nuevos pisos, POIs o bloques;
   - *major* para cambios de esquema.
6. **`pnpm validate` sin errores (E)** es requisito para cualquier commit que toque `data/`.
7. Los cambios de esquema actualizan juntos: `schemas/`, los tipos de `core/dataset`, `ESQUEMA_DATOS.md` y `schemaVersion`.

---

## 4. Reglas de rendimiento

1. **Cero asignaciones en el bucle de render.** Se reutilizan los arrays y matrices de la cámara.
2. Solo `requestAnimationFrame`, con flag de suciedad. Nada de `setInterval` para animar.
3. Prohibido leer el layout (`getBoundingClientRect`, `offsetWidth`) dentro del bucle; se cachea en `resize`.
4. `devicePixelRatio` limitado a 2.
5. Solo Pointer Events, con listeners `passive` donde aplique. No mezclar `touch*` y `mouse*`.
6. Texturas por el administrador de `engine/textures` (presupuesto y LRU). Nadie crea `ImageBitmap` por su cuenta.
7. Las dependencias nuevas requieren justificación por escrito en `docs/DECISIONES.md` (peso en gzip y alternativa descartada).
8. Todo PR que toque `engine/` declara el FPS medido en el dispositivo de referencia o en emulación con CPU throttling 4×.

---

## 5. Reglas de accesibilidad y UX

1. **Toda ruta se puede completar sin mirar el mapa.** El checklist es HTML semántico (`<ol>`, `aria-current="step"`), anunciado con `aria-live`.
2. Objetivos táctiles ≥ 44×44 px. Ningún control pegado al borde izquierdo de la pantalla.
3. Contraste mínimo WCAG AA. El estado de los pasos no se comunica solo con color.
4. Se respetan `prefers-reduced-motion` y `prefers-color-scheme`.
5. **El GPS nunca se pide al abrir la app** (`ARQUITECTURA.md §10`).
6. Las alertas de asistencia (modo accesible) son claras, permanecen visibles y muestran el destino completo (`Sede · Bloque · Piso · Salón`).
7. La animación automática **se cancela con cualquier toque**.

---

## 6. Pruebas obligatorias

| Módulo | Qué se prueba como mínimo |
|---|---|
| `core/geo` | Ida y vuelta entre marcos; calibración afín con ruido; error residual |
| `core/routing` | Rutas conocidas en el dataset de prueba; modo accesible; los 5 casos de respaldo (§8.3); piso con sub-niveles sin rampa → asistencia; franja pico con reloj fijo (lunes 7:54 fuera, 7:55 dentro, 8:10 dentro, 8:11 fuera; sábado 12:05 dentro y 14:00 fuera; domingo 10:00 fuera); túnel del Bloque A excluido en modo accesible; preferencia por cruce semaforizado |
| `core/steps` | Cortes de tramo por cada evento; izquierda/derecha; "sube" o "baja" N escalones según `dz`; aviso de ascensor en hora pico; textos en español |
| `core/search` | Tabla completa de `ARQUITECTURA.md §9.2` (incluido el código inexistente `A299`); tildes; nombres repetidos entre sedes; `uniquePerSite`; bloques sin letra |
| `engine/gestures` | Cambio de 1 a 2 punteros sin salto; umbrales de rotación y pinch; punto focal fijo |
| `engine/camera` | Proyección e inversa; interpolación de azimut por el camino corto; van Wijk |
| `location` | Geocercas con trayectos simulados: precisión mala, ambigüedad, permanencia, histéresis |
| `tests/data` | El **dataset real** pasa `validate` y todo POI es alcanzable (estándar) o tiene respaldo (accesible) |
| e2e (F6+) | Ruta completa en emulación móvil, en modo avión y con `embed=1` |

---

## 7. Protocolo de cambios por chat (con Claude)

### 7.1 Principios
- **Dónde vive cada cosa** (`ARQUITECTURA.md §5.1`):
  - el **paquete `wayfinder-src-vX.Y.Z.zip`** es la fuente de verdad del código y los datos;
  - el **espacio de trabajo de Claude** es temporal y propio de cada conversación;
  - el **artefacto de Claude** es solo el **destino de publicación** (build `single`);
  - el **Proyecto de Claude** guarda estos documentos como contexto.
- **Claude edita sobre lo que ve.** Antes de cambiar un archivo, Claude lee su versión actual en el espacio de trabajo restaurado desde el último `.zip`. Si el espacio no tiene el código, **pide el `.zip`** antes de proponer el cambio. Nunca reconstruye un archivo de memoria ni a partir del build publicado en el artefacto.
- **Cambios mínimos.** Claude solo toca los archivos necesarios y **lo declara de antemano**.
- **Sin reestructuraciones no pedidas.** Si Claude detecta que algo debería reorganizarse, lo **propone** aparte, sin mezclarlo con el cambio solicitado.

### 7.2 Cómo pedir un cambio (plantilla)

```
TIPO: datos | código | esquema | docs
OBJETIVO: (qué debe pasar, en una frase)
ARCHIVOS QUE CREO AFECTADOS: (opcional)
ADJUNTO: wfPatch / archivo actual / captura
```

### 7.3 Qué entrega Claude en cada cambio
1. **Lista de archivos tocados** (crear / modificar / eliminar).
2. **Contenido de cada archivo**:
   - para JSON de datos y archivos < 150 líneas, el archivo **completo** listo para reemplazar;
   - para archivos grandes, los bloques modificados con suficiente contexto para ubicarlos sin ambigüedad.
3. **Impacto en referencias cruzadas** (por ejemplo, "eliminar `s1.a.p2.n014` deja colgando el conector `s1.a.stx1` → incluido el arreglo").
4. **Validación esperada:** qué códigos del validador deberían quedar en cero y qué pruebas cubren el cambio.
5. **Entrada para `CHANGELOG.md`** y versión sugerida de `datasetVersion` si aplica.

### 7.4 Flujo para integrar planos reales con `?dev=1`

```
Infraestructura entrega plano → se guarda en assets/plans/... → ?dev=1: calibrar + ajustar nodos
→ exportar wfPatch → pegar en el chat → Claude integra en el archivo indicado por "file"
→ Claude reporta referencias cruzadas afectadas → pnpm validate → commit
```

**Reglas del flujo:**
- Un `wfPatch` por mensaje y por archivo. Si son varios pisos, se envían varios paquetes.
- Claude lo integra con `pnpm apply-patch <archivo.json>` (primero `--dry-run`): rechaza paquetes que no cumplen `patch.schema.json` o que tocan IDs de otro piso, se detiene si la versión base no coincide (se confirma y se usa `--force`), lista las referencias desde otros archivos sin borrarlas y ejecuta `pnpm validate`.
- Si el `baseDatasetVersion` del parche no coincide con la versión actual, Claude lo señala y pide confirmar antes de integrar.
- Si el portapapeles está bloqueado (app dentro de un marco aislado, como un artefacto de Claude), el parche se copia con el botón Copiar o desde el textarea seleccionable; fuera del artefacto también puede descargarse como `.json` y adjuntarse al chat.

### 7.5 Flujo de publicación como artefacto de Claude (destino B)

```
pnpm validate && pnpm test → pnpm build:single (verifica tope ≤ 4,5 MB)
→ Claude publica dist/index.html en el artefacto "SimónMap" (republica el mismo; el enlace no cambia)
→ Claude entrega el enlace del artefacto junto con el .zip de la entrega
```

**Reglas:**
- **Claude publica el artefacto al cierre de cada entrega** (D-24). Siempre republica **el mismo artefacto** (mismo `slug`, anotado en `docs/DECISIONES.md`) para que el enlace no cambie.
- El artefacto nace **privado** para su dueño. Compartirlo con otras personas, con la organización o con un enlace público lo decide el dueño desde claude.ai; Claude no puede cambiar la visibilidad.
- Si la herramienta de artefactos no está disponible en la sesión, Claude envía `dist/index.html` como archivo descargable (HTML autocontenido) en lugar del enlace.
- Siempre se publica el build completo. La edición por fragmentos del artefacto **no se usa** para cambios de código o datos, porque desincroniza lo publicado del código fuente. Solo se admite para un texto urgente, y debe replicarse en el código fuente (y en el siguiente `.zip`) el mismo día.
- Cada publicación anota en `CHANGELOG.md` la versión de la app y la de los datos.

### 7.6 Protocolo de conversación (sin repositorio externo)

**Al empezar una conversación de trabajo:**
1. El responsable adjunta el último `wayfinder-src-vX.Y.Z.zip`. En la primera conversación de la Fase 0 no hay paquete y se parte de cero.
2. Claude lo descomprime en una carpeta nueva y comprueba que `git log` y `CHANGELOG.md` coincidan con la versión indicada. Luego ejecuta `pnpm install && pnpm validate && pnpm test`.
3. Si algo no coincide (versión distinta a la del artefacto publicado, pruebas en rojo), Claude lo informa **antes** de hacer cambios.

**Al cerrar cada entrega:**
1. `pnpm validate && pnpm test && pnpm build && pnpm build:single` en verde (`build` = destino `pwa` en `dist-pwa/`; `build:single` = artefacto en `dist/`, sin service worker).
2. `git commit` local con el mensaje de la entrega (el historial viaja dentro del `.zip`).
3. Publicación del artefacto (§7.5) y su enlace.
4. Claude genera `wayfinder-src-vX.Y.Z.zip` (sin `node_modules/`, `dist/`, `dist-data/`, `dist-dev/` ni `dist-pwa/`) y **lo envía como archivo en el chat**, junto con el enlace del artefacto y la entrada de `CHANGELOG.md`.
5. El responsable guarda el `.zip`. **Una entrega no se considera completa sin el `.zip` enviado y el artefacto publicado.**

Si una conversación se interrumpe a mitad de una entrega, el trabajo no empaquetado se pierde. Por eso las entregas son pequeñas y frecuentes: como mínimo una por cada criterio de salida de fase.

---

## 8. Git y versiones

- **Git local, sin remoto.** El repositorio `git` vive dentro del espacio de trabajo y viaja en el `.zip` (§7.6). No se configura ningún remoto.
- **Ramas:** se trabaja en `main`. Las ramas `feat/…`, `fix/…` y `data/…` son opcionales, solo si una entrega se divide en varias conversaciones; antes de empaquetar se fusionan en `main`.
- **Commits:** Conventional Commits (`feat(routing): …`, `data(s1.a): calibra piso 2`, `docs: …`).
- **Dos versiones independientes:** la app (semver en `package.json`) y los datos (`config.datasetVersion`).
- `CHANGELOG.md` con secciones separadas para **App** y **Datos**.
- `docs/DECISIONES.md`: cada decisión nueva con ID `D-xx`, contexto, decisión y alternativas descartadas (máximo 10 líneas).

---

## 9. Plan de fases y criterio de salida

| Fase | Entregable | Criterio de salida (Definition of Done) |
|---|---|---|
| **F0** | Repo, tooling, lint de capas, JSON Schemas, validador, compilador, **dataset placeholder de Sede 1 y Sede 2** (bloques irregulares, un bloque sin letra tipo Coliseo, una azotea, una pasarela, un bloque sin ascensor, **el túnel rebajado bajo el Bloque A de la Sede 1 hacia el Teatro y la Sala de Profesores**, en dos variantes: con y sin acceso alterno sin escalones, cruces con y sin semáforo) | `pnpm validate` en verde; el reporte de accesibilidad muestra al menos un caso de asistencia |
| **F1** | `core/` completo: geo, grafo, rutas, tramos, búsqueda | Todas las pruebas de §6 para `core/` en verde |
| **F2** | Motor con un piso: cámara, gestos, PC, render bajo demanda | ≥ 50 FPS en el dispositivo de referencia; sin saltos al pasar de 1 a 2 dedos |
| **F3** | Herramienta `?dev=1` y formato `wfPatch` | Mapear un piso completo en < 20 min; el parche integra y valida |
| **F4** | Pila de pisos, translucidez, conectores, pasarelas | Cambio de piso fluido con el bloque más alto del dataset |
| **F5** | Escena urbana y coreografía van Wijk | Salir, cruzar y entrar en una sola transición sin cortes |
| **F6** | UI: buscador, origen, checklist, alertas, "Me perdí", contrato de URL | 5 estudiantes completan una ruta sin explicación previa |
| **F7** | `location/`: permisos, geocercas, simulador | Los tres estados de permiso cubiertos; pruebas con trayectos simulados en verde |
| **F8** | Destinos `pwa` y `single`, modo `embed`, puente `postMessage`, respaldo por hash | Artefacto publicado ≤ 4,5 MB; con el artefacto abierto, ruta completa en modo avión; funciona dentro de un WebView de prueba; el build `pwa` pasa la auditoría de instalabilidad en local |
| **F9** | Prueba de campo y auditoría de accesibilidad | Recorrido real cronometrado; revisión con lector de pantalla; presupuestos de §14 cumplidos |

---

## 10. Checklist de arranque de la Fase 0

> Registro histórico de F0. La publicación en Qwestar fue reemplazada por el artefacto de Claude (D-24).

- [x] Cerrar Q1–Q9 y R1–R4 (2026-11-30)
- [x] Confirmar S1: quién guarda el paquete `.zip` y dónde *(2026-11-30: lo guarda el responsable del proyecto y lo adjunta al iniciar cada conversación)*
- [x] Crear la pieza "WayFinder Unisimón" en Qwestar (borrador) y anotar su `pieceId` en `docs/DECISIONES.md` *(`q3pvffgf4q`)*
- [x] Inicializar `git` local y la estructura de §5 de `ARQUITECTURA.md`
- [x] Inicializar Vite + TS strict + Preact + Vitest + ESLint + Prettier + pnpm
- [x] Regla de lint de importaciones por capa
- [x] `schemas/*.schema.json` según `ESQUEMA_DATOS.md`
- [x] `scripts/validate.ts` con los códigos E001–E020 y W001–W009
- [x] `scripts/compile-dataset.ts` → `dataset.json` + hash
- [x] Dataset placeholder de 2 sedes con los casos borde listados en F0
- [x] `docs/DECISIONES.md` inicial con D-01 a D-18
- [x] Primera entrega: pieza en Qwestar (pantalla mínima con versión y validación del dataset) + `wayfinder-src-v0.1.0.zip`
- [x] `CHANGELOG.md` con secciones App y Datos

> Copia en el repositorio del documento del Proyecto de Claude (v1.2), con el checklist de §10 marcado al cierre de F0 (`v0.1.0`).

---

## 11. Prohibido

- Editar `dist-data/` o cualquier archivo generado.
- Renombrar o reutilizar IDs publicados.
- Pedir permiso de ubicación al abrir la app.
- Usar CSS 3D, motores 3D o librerías de mapas sin una decisión registrada.
- Importar `dev/` de forma estática.
- Escribir longitudes o costos a mano en los datos.
- Activar un dataset nuevo en medio de una ruta.
- Mezclar en un mismo cambio una refactorización no pedida con el cambio solicitado.
- Cambiar código o datos editando el artefacto publicado directamente en lugar del código fuente.
- Publicar en un artefacto distinto del registrado en `docs/DECISIONES.md` (el enlace debe ser estable).
- Cerrar una entrega sin publicar el artefacto (o, sin herramienta de artefactos, sin enviar `dist/index.html`).
- Cerrar una entrega sin enviar el paquete `.zip` actualizado.
