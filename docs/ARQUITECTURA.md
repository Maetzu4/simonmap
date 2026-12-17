# SimónMap — Arquitectura

> **Versión del documento:** 1.7 · 2026-12-17 (F7: seguimiento continuo y geocercas, QA, D-39 y D-40; 1.6: mapa demostrativo, interfaz móvil, ubicación y PWA, D-35 a D-38)
> **Estado:** F0 (v0.1.0), F1 (v0.2.0), F2 (v0.3.0), F3 (v0.4.0), F4 (v0.5.0), F5 (v0.6.0), F6 (v0.7.0) y F7 (v0.8.0) entregadas; **v1.0.0** cerrada (2026-12-17). Los datos actuales son un **mapa demostrativo ficticio** (D-35). Despliegue como artefacto de Claude (D-24). Producto renombrado a **SimónMap** (D-23).
> **Documentos hermanos:** `ESQUEMA_DATOS.md` (contrato de datos) · `REGLAS_DESARROLLO.md` (cómo se trabaja y se piden cambios).

---

## 1. Propósito y alcance

**SimónMap** (antes «WayFinder Unisimón») es una aplicación web progresiva (PWA) offline-first y mobile-first que guía a estudiantes **dentro** de los bloques de la Universidad Simón Bolívar (Barranquilla) y **entre** sedes por la calle.

**MVP:** **Sede 1 y Sede 2** (las dos más grandes), con un número irregular de bloques y pisos, que permiten validar la mecánica completa:

```
piso N del bloque X → salida → calle (1–2 cruces) → entrada de otra sede → bloque Y → piso M
```

**Fuera del alcance del MVP:** backend, base de datos, voz o audio, QR físicos, estado de ascensores en tiempo real, varios idiomas.

---

## 2. Principios rectores (no negociables)

| # | Principio | Consecuencia práctica |
|---|---|---|
| P1 | **Offline-first, sin backend** | Todo el conocimiento del campus está en JSON estáticos compilados a un único `dataset.json`. |
| P2 | **Topología ≠ geometría ≠ apariencia** | Las conexiones (IDs y aristas), las posiciones (metros) y los planos (imágenes) son capas independientes. Cambiar un plano nunca toca la lógica de rutas. |
| P3 | **Proyección afín 2D, no 3D** | La vista isométrica es una transformación afín por piso sobre Canvas 2D. Sin motor 3D ni CSS 3D. |
| P4 | **El usuario manda sobre la cámara** | Cualquier toque cancela de inmediato la animación automática. |
| P5 | **El checklist es la interfaz primaria** | Toda la ruta se puede seguir solo con texto (lectores de pantalla). El mapa es complementario. |
| P6 | **GPS opcional y privado** | Nunca se pide al abrir la app, nunca bloquea y la ubicación nunca sale del dispositivo. |
| P7 | **Modularidad para edición por chat** | Archivos pequeños con una sola responsabilidad. Un cambio de datos toca solo el archivo del piso, bloque o sede afectado. |
| P8 | **Gama de entrada primero** | Todo presupuesto (FPS, memoria, peso) se mide en el dispositivo de referencia (§14). |

---

## 3. Stack tecnológico

| Capa | Elección | Motivo |
|---|---|---|
| Build | **Vite** + **TypeScript** (`strict`) | Arranque inmediato, un solo sistema de build para todos los destinos de despliegue (§13). |
| UI | **Preact** + **@preact/signals** | La misma API de React en ~4 KB frente a ~45 KB. Las señales actualizan solo el nodo que cambia, sin re-renderizar árboles. `preact/compat` está disponible si algún día se necesita una librería de React. |
| Motor de mapa | **Canvas 2D propio**, en TypeScript puro | La escena son unas pocas decenas de imágenes y polilíneas. No justifica un motor de mapas ni WebGL (el plan B queda aislado detrás de la interfaz `Renderer`). |
| Estilos | CSS plano con variables (custom properties) | Sin framework CSS y sin CSS-in-JS en tiempo de ejecución. |
| Validación de datos | **JSON Schema 2020-12** + **Ajv** | Independiente del lenguaje y documentable. VS Code autocompleta los JSON mediante `$schema`. |
| PWA | **Plugin propio** (`src/pwa/` + `scripts/lib/pwa-plugin.ts`, D-37) | Control total del service worker y de la activación atómica de datos, sin dependencias nuevas. |
| Pruebas | **Vitest** (unitarias y de datos) · **Playwright** (e2e con emulación móvil, desde F6) | |
| Gestor de paquetes | **pnpm** | |

**Descartados:** React completo (peso), Three.js / Babylon (3D innecesario, P3), Leaflet / MapLibre (no sirven para isométrico por pisos y dependen de teselas), CSS 3D (aplana `preserve-3d` al usar opacidad), SVG en vivo (repintados costosos con planos de CAD).

---

## 4. Vista de capas y regla de dependencias

```
┌────────────────────────────────────────────────────────────┐
│  app/      Orquestación: estado global, contrato de URL,   │
│            modo embed, puente postMessage                  │
├──────────────────────────────┬─────────────────────────────┤
│  ui/   Componentes Preact    │  dev/  Herramienta ?dev=true│
│  (buscador, checklist,       │  (carga diferida)           │
│   alertas, controles)        │                             │
├──────────────────────────────┴─────────────────────────────┤
│  engine/   Canvas: cámara, proyección, capas, gestos,      │
│            coreografía, LOD de planos                      │
├────────────────────────────────────────────────────────────┤
│  location/ LocationSource (GPS real / simulado), geocercas │
├────────────────────────────────────────────────────────────┤
│  core/     TS PURO, sin DOM: geo, grafo, rutas, tramos,    │
│            búsqueda, carga y tipos del dataset             │
└────────────────────────────────────────────────────────────┘
```

**Regla de dependencias:** cada capa solo puede importar de las capas inferiores.

- `core/` no importa nada del proyecto y no toca `window`, `document` ni `Date.now()` directamente (el reloj se inyecta).
- `engine/` y `location/` importan solo de `core/`.
- `ui/` importa de `core/`, `engine/` y `location/`.
- `dev/` se carga con `import()` dinámico solo si `?dev=1`. **Ningún módulo importa `dev/` de forma estática.**
- `app/` lo ensambla todo.

La regla se impone con una regla de lint de importaciones restringidas (Fase 0).

---

## 5. Estructura del código fuente

```
wayfinder-unisimon/
├─ docs/
│  ├─ ARQUITECTURA.md
│  ├─ ESQUEMA_DATOS.md
│  ├─ REGLAS_DESARROLLO.md
│  └─ DECISIONES.md              ← registro de decisiones (ADR) breve
├─ schemas/                      ← JSON Schema, uno por tipo de archivo
│  ├─ config.schema.json
│  ├─ campus.schema.json
│  ├─ exterior.schema.json
│  ├─ site.schema.json
│  ├─ building.schema.json
│  ├─ floor.schema.json
│  └─ patch.schema.json          ← paquetes exportados por ?dev=true
├─ data/                         ← FUENTES editables (humanos y Claude)
│  ├─ config.json                ← velocidades, costos, franjas pico, categorías
│  ├─ campus.json                ← origen geográfico, lista de sedes, mapa base
│  ├─ exterior.json              ← grafo peatonal urbano entre sedes
│  └─ sites/
│     └─ s1/
│        ├─ site.json            ← geocerca, bloques, pasarelas, origen por defecto
│        └─ buildings/
│           └─ a/
│              ├─ building.json  ← transform, contorno, conectores verticales, asistencia
│              └─ floors/
│                 ├─ p1.json     ← nodos, aristas, POIs y áreas de ESTE piso
│                 ├─ p2.json
│                 └─ az.json     ← azotea transitable (si existe)
├─ assets/
│  ├─ plans/s1/a/p1.svg|png|webp ← planos ORIGINALES (fuente)
│  └─ urban/basemap.json         ← mapa base urbano vectorial simplificado
├─ scripts/
│  ├─ validate.ts                ← valida esquemas y reglas de §9 de ESQUEMA_DATOS
│  ├─ apply-patch.ts             ← integra un wfPatch en su archivo y valida (F3)
│  ├─ compile-dataset.ts         ← fusiona data/ → dist-data/dataset.json + hash
│  └─ rasterize-plans.ts         ← plano original → WebP en LOD 2048/1024/512
├─ src/
│  ├─ core/
│  │  ├─ geo/        (marcos, afines, calibración por mínimos cuadrados)
│  │  ├─ dataset/    (tipos, carga, índices por ID)
│  │  ├─ graph/      (construcción del grafo desde el dataset por modo)
│  │  ├─ routing/    (A*, modelo de costos, respaldo accesible)
│  │  ├─ steps/      (ruta → tramos → instrucciones en español)
│  │  ├─ search/     (normalización, parser de códigos, ranking)
│  │  └─ clock.ts    (reloj inyectable)
│  ├─ engine/
│  │  ├─ camera/     (estado, proyección, interpolación, van Wijk)
│  │  ├─ gestures/   (pointer events → transformaciones de semejanza)
│  │  ├─ layers/     (pisos, edificios, urbano, ruta, etiquetas, marcadores)
│  │  ├─ textures/   (decodificación, LOD, presupuesto de memoria)
│  │  ├─ choreography/ (tramo → preset de cámara)
│  │  └─ renderer.ts (interfaz Renderer + implementación Canvas2D)
│  ├─ location/
│  ├─ ui/
│  ├─ app/
│  ├─ dev/
│  └─ pwa/
├─ tests/                        ← espejo de src/ + tests/data/ (pruebas sobre el dataset real)
└─ public/                       ← iconos, manifest, sw generado
```

**`dist-data/` es un archivo generado: nunca se edita a mano.**

### 5.1 Dónde vive el código (sin repositorio externo, D-17)

| Pieza | Qué es | ¿Persiste entre conversaciones? |
|---|---|---|
| **Espacio de trabajo de Claude** | Donde se edita, compila y prueba el código | ❌ **No.** Cada conversación tiene su propio espacio, que no se comparte con otras |
| **Paquete de código `wayfinder-src-vX.Y.Z.zip`** | Todo el proyecto (incluido el historial `git` local) | ✅ Sí. Es la **fuente de verdad** y lo guarda el responsable del proyecto |
| **Artefacto de Claude** | El build `single` publicado (privado hasta que su dueño lo comparta) | ✅ Sí, pero es un **resultado compilado**: no sirve para reconstruir el código |
| **Proyecto de Claude** | Estos documentos como contexto | ✅ Sí |

**Consecuencia:** al final de **cada entrega**, Claude envía el paquete `.zip` actualizado junto con el enlace del artefacto publicado. Al empezar una conversación nueva, se adjunta el último `.zip` y Claude lo restaura antes de tocar nada (protocolo en `REGLAS_DESARROLLO.md §7.6`). Sin ese paquete, el trabajo de una conversación no se puede continuar en otra.

---

## 6. Flujo de datos

```
data/**/*.json ──validate──► compile-dataset ──► dataset.json (+ hash del contenido)
assets/plans/* ──rasterize──► plans/{id}@{2048|1024|512}.webp
                                        │
                           (runtime)    ▼
             core/dataset: carga 1 archivo → índices por ID → grafos por modo
```

**Por qué compilar a un único `dataset.json`:**
1. **Actualización atómica.** Nunca conviven un grafo nuevo con un piso viejo.
2. **Una sola petición de red y una sola entrada de caché.**
3. **Funciona igual** en el destino PWA (archivo aparte) y en el destino de archivo único (embebido en el HTML) (§13).
4. Los humanos siguen editando archivos pequeños; la fusión es trabajo de la máquina.

**Regla:** un dataset nuevo **nunca se activa en medio de una ruta**. Se aplica en el siguiente arranque o al terminar la ruta activa.

---

## 7. Motor de render y cámara

### 7.1 Estado de la cámara

```
camera = { center: [x,y] (metros del site), zoom (log2), azimuth (grados),
           tilt (fijo: isométrico | 90° en modo 2D), floorSpread (separación visual entre pisos) }
```

Toda animación interpola estos campos:
- `zoom` en espacio logarítmico;
- `azimuth` por el camino angular más corto;
- el par `center`/`zoom` entre puntos lejanos mediante la **trayectoria óptima de van Wijk & Nuij** (sale y entra en una sola curva).

### 7.2 Proyección

Para un punto `p` (metros del site) a elevación `z`:

```
pantalla = Viewport · Escala(2^zoom) · AchatadoY(sin tilt) · Rot(azimuth) · (p − center)  +  [0, −z · floorSpread · k]
```

Es una afín 2D por plano horizontal. La inversa sirve para detectar toques en el piso activo y para el modo dev.

Valores fijados en F2 (D-26): `zoom` = log2 de px/m en `[−1, 7]`; `azimuth` = rumbo que queda arriba; `tilt` isométrico = 30°; `k = 2^zoom · cos(tilt)`; la proyección se centra en la elevación del piso activo.

### 7.3 Capas y orden de pintado

1. Mapa base urbano (vista de sede o urbana).
2. Bloques **no activos** como prismas simplificados, ordenados por profundidad proyectada.
3. En el bloque activo, los pisos se dibujan **de abajo hacia arriba por elevación**:
   - pisos inferiores al activo: atenuados (alfa ≈ 0,35);
   - **piso activo: opaco**;
   - pisos superiores: solo contorno con alfa ≈ 0,12.
4. Pasarelas a su elevación, opacas si conectan con el piso activo.
5. Ruta: polilínea con guiones animados. El tramo actual va resaltado y los tramos de otros pisos atenuados.
6. Marcadores (origen, destino, conectores) y, desde F7, la **posición del usuario** con su halo de precisión (capa `user`, D-39).
7. **Etiquetas en espacio de pantalla:** siempre derechas, con descarte por colisión y prioridad según el zoom.

Desde F5 (D-33): la capa 1 dibuja `assets/urban/basemap.json` (sedes, calzadas, andenes, plazoletas, zonas verdes) y los cruces del grafo exterior, distinguidos por tipo (`signalized` con semáforos y bordes sólidos, `zebra` con franjas, `uncontrolled` con bordes discontinuos) y con aviso de rampas (`!` si `curbRamps: false`, `?` si `null`). La capa 2 intercala por profundidad los prismas (con los muros que miran al observador) y las pasarelas que no tocan el piso activo; el tramo de una pasarela dentro de un bloque dibujado como prisma se pinta justo antes de ese prisma. Etiquetas: lejos, las sedes; más cerca, los salones del piso activo, los bloques y las calles.

### 7.4 Planos y niveles de detalle (LOD)

- Cualquier formato de origen (SVG, PNG, WebP, PDF exportado) se rasteriza **en build** a WebP en 2048, 1024 y 512 px. El runtime solo conoce `ImageBitmap`.
- Si un piso tiene `plan: null`, el **placeholder** se dibuja desde `areas` (polígonos en metros). El placeholder y el plano real son intercambiables.
- **Presupuesto de memoria:** el piso activo en LOD 2048, el resto del bloque activo en 1024 y los demás bloques en 512 o como prisma. Las texturas fuera de presupuesto se liberan (LRU).

### 7.5 Coreografía: del tramo al preset de cámara

| Tipo de tramo | Preset |
|---|---|
| `walk` | Encuadra el tramo; piso activo = piso del tramo; mantiene el azimut. |
| `vertical` | Zoom al conector; `floorSpread` sube de 1,0 a 1,8 y vuelve; el piso activo cambia a mitad de la transición. |
| `link` (pasarela) | Encuadra ambos extremos; los dos bloques quedan semiactivos. |
| `exit` | Trayectoria van Wijk hacia la vista de sede o urbana; el azimut va al norte. |
| `outdoor` / `cross` | Vista urbana orientada al norte; encuadra el tramo; el cruce se resalta. |
| `enter` | Van Wijk hacia el bloque destino; el azimut va al `defaultAzimuth` del bloque. |
| `arrive` / `assist` | Zoom al POI o al punto de asistencia; pulso en el marcador. |

Con `prefers-reduced-motion` las transiciones se reemplazan por un fundido de 150 ms.

Desde F5 (D-34): en `exit` la pila del bloque se funde en su prisma y el piso se suelta al terminar; en `enter` el piso se activa al empezar y la pila aparece sobre el prisma con un pulso de `floorSpread` hasta 1,4. El plano de referencia se desliza entre cualquier par de tramos. «Ver recorrido» encadena todos los tramos (pausas de 250 ms en la calle y 700 ms en interiores); cualquier toque, rueda o tecla lo detiene.

### 7.6 Gestos (Pointer Events)

| Regla | Valor inicial (ajustable en F2) |
|---|---|
| Umbral de arrastre (touch slop) | 6 px |
| Activación del pinch | > 4 % de cambio de escala acumulado |
| Activación de la rotación | > 12° de giro acumulado |
| Al cambiar el número de punteros | **se fija una nueva base del gesto** (evita saltos) |
| Inercia | velocidad de los últimos ~100 ms, decaimiento exponencial |
| Límites | rebote elástico en zoom y paneo |

- La rotación con dos dedos cambia el **azimut**, con pivote en el punto focal proyectado sobre el piso activo.
- **Botón flotante "Restablecer vista":** en interior lleva al `defaultAzimuth` del bloque con la inclinación isométrica por defecto; en vista urbana, al norte. Solo aparece cuando la vista se aleja del valor por defecto.
- **PC:** rueda con zoom en el cursor (`ctrl+wheel` del trackpad = pinch, normalizando `deltaMode`), arrastre con clic derecho o `Shift` para rotar, flechas, `+`/`−`, `Q`/`E` y `R` para restablecer.
- **Contención:** `touch-action: none` en el canvas, `overscroll-behavior: none` y `gesturestart` bloqueado en iOS. No se colocan controles en el borde izquierdo (gesto "atrás" de iOS).

### 7.7 Bucle de render

Se dibuja **solo cuando hay cambios** (flag de suciedad + `requestAnimationFrame`). Durante gestos y animaciones se usa calidad reducida (un LOD menos, sin sombras) y al quedar en reposo se redibuja en alta. `devicePixelRatio` se limita a 2.

---

## 8. Motor de rutas

### 8.1 Grafo

`core/graph` construye **un grafo por modo** (`standard`, `accessible`) a partir del dataset:
- aristas horizontales de cada piso;
- conectores verticales expandidos en aristas entre paradas;
- pasarelas;
- grafo exterior y portales (entradas).

Las aristas no permitidas en un modo se excluyen al construir, no al buscar.

### 8.2 Costo en segundos

Los parámetros viven en `data/config.json`.

| Elemento | Costo |
|---|---|
| Caminar | `distancia / velocidad` (estándar 1,2 m/s · accesible 0,8 m/s) |
| Escalera | `stairsPerFloorSec` por piso (~15 s) |
| Ascensor | `waitSec` (o `waitPeakSec` dentro de una franja pico) + `perFloorSec` × pisos |
| Cruce con semáforo | + `signalizedWaitSec` (espera media) |
| Cruce sin semáforo | + `uncontrolledPenaltySec` (penalización de seguridad para preferir cruces controlados si el desvío es corto) |

- **Franjas pico** (configurables en `config.peak`; hora de Bogotá), con una ventana de congestión de 5 minutos antes a 10 minutos después de cada cambio de clase:
  - **lunes a viernes:** 08:00, 10:00, 12:00, 14:00, 16:00 y 18:00;
  - **sábados:** solo en la mañana, 08:00, 10:00 y 12:00;
  - **domingos:** sin franjas pico.

  Dentro de la ventana:
  - el ascensor usa `elevatorWaitPeakSec` (se encarece moderadamente, **nunca se bloquea**);
  - si la ruta incluye un ascensor, el tramo `vertical` muestra el aviso sutil *"A esta hora el ascensor suele estar ocupado"*. En modo accesible el aviso es informativo y no cambia la ruta.
  - El costo y el aviso usan el reloj inyectado, lo que permite pruebas deterministas.
- **Algoritmo:** A* con heurística = distancia euclidiana 3D / velocidad máxima (admisible). Tiempo esperado: < 5 ms en el hilo principal.

### 8.3 Modo accesible y respaldo de asistencia

Se **excluyen**:
- conectores `stairs`;
- aristas con `steps > 0` o con `slopePct > config.accessibility.maxSlopePct`;
- cruces con `curbRamps: false`.

Un cruce con `curbRamps: null` (desconocido) se permite, pero su tramo muestra el aviso "Rampa de andén no verificada", y el validador lo reporta como advertencia.

**Respaldo** cuando el destino no es alcanzable en modo accesible:
1. Se calcula el conjunto de nodos alcanzables desde el origen en modo accesible.
2. Si `building.assistance.node` del bloque destino es alcanzable → ruta hasta ahí + tramo `assist` con alerta clara: destino completo (*Sede · Bloque · Piso · Salón*) y el texto "Solicita apoyo al personal con equipo de movilidad".
3. Si no lo es, pero alguna `entrance` del bloque destino sí → ruta a la entrada más cercana + la misma alerta.
4. Si tampoco → ruta al punto alcanzable más cercano + alerta general.
5. **Origen inaccesible** (por ejemplo, el usuario está en una azotea solo con escaleras): se avisa y el primer tramo empieza en el punto de asistencia más cercano.

Las azoteas transitables suelen tener acceso solo por escaleras, así que caen naturalmente en este respaldo.

### 8.3.1 Caso borde: desniveles dentro de un mismo piso (túnel del Bloque A, Sede 1)

**Caso real del MVP.** En la Sede 1, un **túnel o pasillo rebajado** pasa por debajo del Bloque A y de sus escaleras. El recorrido es:
1. desde el nivel principal del Piso 1 se **bajan** escalones cortos;
2. se recorre el túnel;
3. se **suben** escalones hacia el sector del parqueadero, el **acceso al Teatro** y la **Sala de Profesores**.

**No tiene rampa.** Todo sigue siendo `level: 1` y se modela así:
- **Aristas con `steps > 0` dentro del mismo piso**: no es un conector vertical ni otro piso. El túnel no es un "piso 0" (no hay sótanos).
- **`dz` en los nodos** (metros relativos a la elevación del piso): por ejemplo, `0` en el nivel principal, `−1,2` en el túnel y `0` o el valor real en el sector del Teatro. Sirve para:
  - generar el texto correcto ("Baja 6 escalones hacia el túnel" / "Sube 6 escalones hacia el Teatro"), porque el sentido sale del signo de `dz`;
  - desplazar levemente el dibujo del túnel por debajo del bloque.
- **`zone`** en los nodos ("Túnel Bloque A", "Sector Teatro y parqueadero"), que se usa en instrucciones y en "Me perdí".
- **Dibujo:** el túnel pasa por **debajo** del Bloque A. Cuando un tramo de la ruta va por el túnel, el bloque se dibuja translúcido (la misma regla que los pisos superiores en §7.3) para que el túnel se vea.
- **Modo accesible:** las aristas del túnel quedan excluidas. Si existe un acceso alterno sin escalones al sector Teatro/parqueadero (por ejemplo, desde la calle o la entrada vehicular), **A\* lo encuentra solo** siempre que esté mapeado. Si no existe, aplica el respaldo de asistencia de §8.3 hacia la portería que corresponda. Para que la Sala de Profesores de la Sede 1 no quede inalcanzable sin explicación, el reporte de accesibilidad lo señalará. ⏳ El acceso alterno se confirma al mapear la sede (S2).

El mismo mecanismo (`steps` + `dz` + `zone`) sirve para el edificio de Posgrados sobre parqueadero, que está fuera del MVP.

### 8.4 De la ruta a los tramos (checklist)

La ruta se corta en tramos cuando ocurre cualquiera de estos eventos: cambio de piso, cambio de bloque, pasarela, salida o entrada, cruce de calle, giro > 45° en un cruce, o paso por un nodo con `landmark`.

Tipos de tramo: `walk`, `vertical`, `link`, `exit`, `outdoor`, `cross`, `enter`, `arrive`, `assist`.

Cada tramo lleva: texto en español (plantillas en `core/steps/templates.es.ts`), piso y bloque, rectángulo de encuadre, duración estimada y avisos.

Izquierda y derecha se calculan respecto al rumbo del tramo anterior. El botón **"Me perdí"** muestra los `landmark` cercanos al último tramo confirmado y recalcula la ruta desde el que se elija.

---

## 9. Búsqueda

### 9.1 Normalización

Mayúsculas, sin tildes (NFD), sin espacios, guiones ni puntos en consultas tipo código. "a-204", "A 204" y "a204" equivalen a `A204`.

### 9.2 Parser de nomenclatura `[Letra Bloque][Piso][Salón]`

**Formato oficial (estricto):** una letra de bloque + piso (1 o 2 dígitos) + salón (exactamente 2 dígitos). No existen sufijos (`A204B`) ni códigos especiales (`LAB-3`).

**Las letras de bloque son únicas en toda la universidad** (el bloque A solo existe en la Sede 1). Por eso **un código completo identifica un único salón** y la sede se deduce de la letra. Los bloques sin letra (por ejemplo, el Coliseo) no participan del parser y se encuentran por nombre.

| Consulta | Interpretación | Resultado |
|---|---|---|
| `A204` | bloque A · piso 2 · salón 04 | Salón exacto (resultado único). |
| `B404` | bloque B · piso 4 · salón 04 | Salón exacto. |
| `A1204` | bloque A · piso 12 · salón 04 | **Los últimos 2 dígitos siempre son el salón.** |
| `A2` | bloque A · piso 2 | Abre ese piso del bloque (vista de piso, sin ruta). |
| `A` | bloque A | Abre el bloque y lista sus pisos. |
| `204` | piso 2 · salón 04, cualquier bloque | Lista de candidatos (uno por bloque que lo tenga). |
| `A299` (inexistente) | formato válido, sin coincidencia | "No encontramos A299" + abre el piso 2 del bloque A como ayuda. |

**Importante:** el código se **guarda explícitamente** en cada POI (`code`), no se deriva. El parser solo interpreta la **consulta** y la compara con los códigos almacenados. El validador exige que el código sea coherente con la letra del bloque y el nivel del piso donde vive (error, no advertencia).

### 9.3 Búsqueda por nombre

Se busca en `name`, `aliases[]`, `category` y `tags` del POI ("Biblioteca", "Sala de Profesores", "Bienestar", "Coliseo", laboratorios). Los espacios especiales se identifican por **nombre propio único**. Las categorías con `uniquePerSite: true` (por ejemplo, sala de profesores) se validan: máximo una por sede. Es la única búsqueda que puede devolver resultados en ambas sedes (por ejemplo, "Sala de Profesores"), y entonces se ordenan por sede de origen.

### 9.4 Ranking y presentación

**Orden:** código exacto > prefijo de código > alias o nombre exacto > prefijo > coincidencia parcial por tokens. **Desempate:** nombre propio igual a la consulta (D-40) > misma sede que el origen conocido > menor distancia.

**Cada resultado muestra siempre la ruta jerárquica completa:** `Sede 1 · Bloque A · Piso 2`.

---

## 10. Ubicación (GPS opcional)

### 10.1 Flujo de inicio (destino primero)

```
Abrir → "¿A dónde vas?" (buscador)                         ← jamás se pide GPS aquí
     → "¿Desde dónde sales?"
         · chips de sede (la última usada primero)
         · [📍 Detectar mi sede]  (oculto si el permiso está denegado o el GPS no está disponible)
         · [Ya estoy dentro…] → bloque / piso / punto de referencia
     → por defecto, el origen es site.defaultOrigin (entrada principal)
     → ruta + checklist
```

| Permiso | Comportamiento |
|---|---|
| `granted` | Lectura silenciosa. Si la precisión alcanza, preselecciona el chip ("Parece que estás en Sede 1") y el usuario confirma con un toque. |
| `prompt` | El chip "Detectar mi sede" lleva una línea con el beneficio. El diálogo del sistema solo aparece si el usuario lo toca. |
| `denied` / no disponible | Sin chip. La ayuda para reactivarlo solo se muestra si el usuario la pide. |

**Implementado en F6 (D-38):** botón «Usar mi ubicación» en la tarjeta del destino; una sola lectura, encajada al nodo exterior más cercano, que pasa a ser el origen. Dentro de un artefacto de Claude el navegador responde «sin permiso» y la app lo explica en español y sigue con la lista de orígenes.

### 10.2 Reglas de geocerca

- Se decide solo si `accuracy < distancia_al_borde − 15 m`. Si hay ambigüedad, se muestran ambas sedes ordenadas, sin elegir.
- Se descartan lecturas con `timestamp` mayor de 30 s (posición en caché tomada en exteriores).
- Entrada confirmada tras **10 s** dentro de la geocerca; salida con histéresis de 20 m.
- `watchPosition` **solo durante tramos exteriores**. Al entrar en la geocerca destino se muestra un aviso sutil ("Llegaste a Sede 2, ¿continuar?"). El paso nunca avanza solo.
- **Interfaz `LocationSource`** con dos implementaciones: GPS real y simulador de trayectos (para probar geocercas desde el escritorio).

**Implementado en F7 (D-39):** `location/` = `source.ts` (lectura y `watch`), `filter.ts` (antigüedad 30 s, precisión ≤ 50 m, saltos > 7 m/s), `geofence.ts` (zonas `s1`, `s2`, `street` a ≤ 60 m de una sede y `off`; margen 15 m, permanencia 10 s, histéresis 20 m), `tracker.ts` (`CampusTracker` puro y `startTracking` con detención limpia) y `simulate.ts`. El seguimiento lo enciende la persona con «Seguir mi ubicación» (no solo en tramos exteriores) y lo apaga con «Detener». Sin ruta, el origen «Mi ubicación» sigue a la persona; con ruta, un cambio de zona sugiere «Recalcular desde aquí». El plano muestra el punto con su halo de precisión (capa `user`). `gps=sim` reproduce la ruta Sede 1 → Sede 2 en el escritorio.

---

## 11. Integración: contrato de URL, modo embed y WebView

### 11.1 Contrato de URL (API pública, versión 1)

| Parámetro | Valores | Efecto |
|---|---|---|
| `to` | ID de POI · código (`A204`) · ID de nodo | Destino. Si es ambiguo → pantalla de desambiguación. |
| `from` | ID de POI o nodo · `site:s1` | Origen. Si es una sede → su `defaultOrigin`. |
| `mode` | `std` \| `acc` | Modo de ruta (por defecto `std`). |
| `embed` | `1` | Modo integrado (§11.2). |
| `gps` | `0` \| `sim` | `0` desactiva por completo la ubicación; `sim` la reemplaza por un recorrido simulado Sede 1 → Sede 2 para probar el seguimiento en el escritorio (D-39). |
| `dev` | `1` | Herramienta de mapeo (ignorado si `embed=1`). |
| `v` | `1` | Versión del contrato. |

Los parámetros desconocidos se ignoran. Cambiar el significado de un parámetro exige subir `v`. También se acepta la forma `?dev=true` como alias de `dev=1`, por compatibilidad.

**Respaldo por hash:** los mismos parámetros se aceptan en el fragmento (`#to=A204&mode=acc`). Algunos hosts que incrustan la app en un iframe no reenvían la query string de la página exterior. Si hay ambos, la query string tiene prioridad. Dentro de un artefacto de Claude no llega ninguno de los dos (§13.3).

### 11.2 Modo `embed=1` (app oficial Unisimón en WebView)

- Sin cabecera propia, sin aviso de instalación, sin enlaces externos. Respeta `env(safe-area-inset-*)` y usa `dvh`.
- **No depende del service worker.** En WKWebView (iOS) los service workers solo funcionan con App-Bound Domains, así que el modo sin conexión en la app oficial se garantiza **empaquetando el destino de archivo único dentro de la app** (§13, destino B).
- **GPS:** solo si el host concedió el permiso nativo. Android WebView exige que la app nativa gestione `onGeolocationPermissionsShowPrompt`, e iOS exige `NSLocationWhenInUseUsageDescription`. Si no está disponible, el chip simplemente no aparece.
- `localStorage` puede ser efímero: todo lo persistido es prescindible (última sede, preferencia de modo).
- **Puente `postMessage`** (con adaptador para `window.ReactNativeWebView` si existe), con lista de orígenes permitidos en la configuración:
  - **salida:** `wf:ready`, `wf:route-started`, `wf:step`, `wf:arrived`, `wf:error`, `wf:request-close`
  - **entrada:** `wf:navigate {to, from, mode}`, `wf:back`
- **Botón "atrás" de Android:** en modo embed lo gestiona el host enviando `wf:back`. En PWA, cada pantalla principal usa `history.pushState`.

---

## 12. Herramienta de mapeo `?dev=1`

Se carga de forma diferida y nunca está disponible en `embed`.

**Formas de activarla:**
- `?dev=1` (o `?dev=true`) o `#dev=1`;
- **acceso alternativo:** 7 toques seguidos sobre el número de versión en "Acerca de". Sirve cuando el host no deja pasar parámetros, como en un artefacto de Claude.

Es una herramienta "oculta", no secreta: los datos que edita ya son públicos.

**Dentro de un marco aislado** (artefacto de Claude), el portapapeles solo admite escribir desde un clic y las descargas están bloqueadas. En ese caso se usa el botón Copiar o el respaldo de textarea seleccionable; la descarga del `wfPatch` como `.json` queda para `pnpm dev` en local. Lo más cómodo para mapear es ejecutar la app localmente (`pnpm dev`).

Funciones:

1. Fuerza la **vista 2D cenital** (tilt 90°, azimut 0) para capturar con precisión.
2. **Calibración:** se marcan ≥ 3 puntos en el plano y se indican sus metros → afín por mínimos cuadrados, con el error residual visible.
3. Crear y mover nodos, unir con `Shift`+clic, imán a nodos cercanos, dibujar áreas, marcar el tipo de nodo.
4. **Exportar un paquete de cambio** (`wfPatch`, ver ESQUEMA_DATOS §8) que identifica el archivo destino y las operaciones. Es lo que se pega en el chat.
5. Borradores en IndexedDB y portapapeles con respaldo de textarea seleccionable.
6. Superposición de validación: nodos huérfanos y aristas inválidas resaltados.

**Implementación (F3, D-28 a D-30):** la herramienta vive en `src/dev/` y se abre con «Entrar al modo mapeo», en el panel bajo el plano. Modos: Seleccionar (arrastrar nodos y vértices con imán), Nodo (crear, encadenados), Unir (dos toques; en PC, `Shift`+clic), Área y Calibrar (plano real o placeholder, ≥ 3 puntos, error residual por punto y aviso > 0,5 m). La superposición marca W001, W007, W008 y W009 en vivo. El paquete se integra con `pnpm apply-patch <archivo.json>` (ESQUEMA §8).

---

## 13. Despliegue y destinos de build

Un mismo código y un mismo dataset, con dos destinos (`BUILD_TARGET`):

| Destino | Contenido | Sin conexión | Uso |
|---|---|---|---|
| **A · `pwa`** (`pnpm build` → `dist-pwa/`) | `index.html` + JS (con el dataset) + planos WebP + `sw.js` + `manifest.webmanifest` + íconos, servidos **en la raíz de un dominio propio** | Sí (service worker, precarga completa) | App pública instalable |
| **B · `single`** (`pnpm build:single` → `dist/`) | Un único `index.html` con JS y dataset embebidos; planos embebidos si caben; **sin service worker ni manifest** | Una vez abierto, sí (no hace más peticiones) | **Artefacto de Claude** (MVP), archivo HTML descargable, WebView de la app oficial |

### 13.1 Artefactos de Claude: qué permiten (verificado el 2026-12-12 con sus reglas de publicación)

| Capacidad | Disponible | Implicación |
|---|---|---|
| Publicar una página HTML autocontenida (hasta 16 MiB) con su propio enlace de claude.ai | ✅ | **El destino B se despliega aquí** (D-24). Mantenemos el tope de 4,5 MB por el dispositivo de referencia (§14). |
| Republicar el **mismo** artefacto con una versión nueva | ✅ | El enlace no cambia entre entregas. Claude publica y republica. |
| Visibilidad | ⚠️ El artefacto nace **privado** para su dueño. Compartirlo (personas, organización o enlace público) lo decide el dueño desde claude.ai; Claude no puede cambiarlo. | Para probar en el teléfono basta con abrirlo con la misma cuenta en la app de Claude. |
| Marco aislado (sandbox) con política de contenido | ⚠️ Bloquea `fetch` a otros dominios, service workers, descargas iniciadas por la página, lectura del portapapeles y **ubicación (GPS)** | Ver §13.3. |
| `localStorage` / IndexedDB | ⚠️ Por visitante y navegador; puede fallar | Todo lo persistido es prescindible (ya lo exige §11.2). |
| URL: solo pasa un fragmento simple `#nombre` | ⚠️ No pasan `?query` ni `#clave=valor` | El contrato de URL (§11.1) no aplica dentro del artefacto. |
| Revisión automática para compartir fuera de la organización | ⚠️ Se aplica tras publicar | Evitar formatos de medios no revisables (AVIF, HEIC…) en planos embebidos. |
| Servir `sw.js` y `manifest` en la raíz de un dominio propio | ❌ | El destino A (PWA instalable) no es posible como artefacto. |
| Repositorio de código | ❌ | El artefacto es solo **destino de publicación**. El código vive en el paquete `.zip` (§5.1). |

### 13.2 Estrategia de despliegue resultante

1. **MVP → destino B como artefacto de Claude** (D-24, reemplaza D-14 y D-18). Al cierre de cada entrega, Claude publica `dist/index.html` en **el mismo artefacto** (el enlace no cambia) y entrega ese enlace junto con el `.zip`. Si la herramienta de artefactos no está disponible en la sesión, Claude envía `dist/index.html` como archivo descargable.
   - JS + `dataset.json` embebidos; planos embebidos en LOD 1024 (los placeholders son vectoriales y casi no pesan);
   - **tope de 4,5 MB**.
   - Si los planos reales superan el tope, se publican como archivos del propio artefacto y la página los carga por ruta relativa (permitido por la política del artefacto).
2. **Sin conexión:** una vez abierta la página, todo funciona sin red. Volver a abrirla requiere red, porque el artefacto no instala un service worker. Esto se comunica con honestidad en el piloto. El archivo HTML descargable sí funciona sin red, abierto localmente.
3. **Dentro de la app oficial:** WebView con el archivo `single` empaquetado dentro de la app (sin conexión real), o con el enlace del artefacto si el dueño lo comparte públicamente (requiere red).
4. **Destino A (PWA instalable):** el código queda preparado y se verifica en local (F8); no se publica durante el MVP. No hay dominio propio en esta etapa (R2).

### 13.3 Riesgos propios de una página en un marco aislado

- **GPS:** el artefacto rechaza la ubicación. El chip "Detectar mi sede" no aparece y la app funciona igual (P6). La ubicación solo estará disponible en el destino A o en una WebView que conceda el permiso. Se verifica en F7.
- **Parámetros de URL:** no llegan al artefacto (solo `#nombre`). El contrato de URL (§11.1) se prueba en local y en la WebView.
- **Portapapeles y descargas:** solo `navigator.clipboard.writeText` desde un clic. El `wfPatch` de `?dev=1` usa un botón Copiar o un textarea seleccionable; la descarga como `.json` no funciona dentro del artefacto. Lo más cómodo para mapear sigue siendo `pnpm dev` en local.
- **Gestos:** `touch-action` y `overscroll-behavior` funcionan dentro del marco, pero la app de Claude puede tener su propio scroll. Se verifica en F2 en el teléfono.

### Estrategia de caché (destino A)

- Precarga del shell, `dataset.json` y los planos LOD 1024 de todas las sedes. Los LOD 2048 se cachean bajo demanda.
- Al haber un dataset nuevo, se descarga completo, se verifica el hash y se activa en el siguiente arranque (§6).
- La primera visita requiere red. Instalación: `beforeinstallprompt` en Android y guía visual de "Agregar a pantalla de inicio" en iOS.

---

## 14. Presupuestos de rendimiento

**Dispositivo de referencia:** **Xiaomi Redmi Note 13 / Redmi Note 14, variante 4G** (la más económica de cada línea), con Chrome estable y el modo de ahorro de batería activado durante las mediciones.
- Las variantes 4G usan chips de gama media de entrada (Snapdragon 685 en el Note 13 y MediaTek Helio G99 en el Note 14, a confirmar con el equipo en mano). Los presupuestos de esta tabla **se mantienen conservadores**, pensados para la variante de menor RAM, para cubrir también teléfonos más modestos.
- Estas pantallas funcionan hasta a 120 Hz, así que `requestAnimationFrame` puede ejecutarse 120 veces por segundo. El **render bajo demanda** (§7.7) es obligatorio para no gastar batería. El objetivo sigue siendo ≥ 50 FPS sostenidos, no 120.
- **Verificación secundaria:** un iPhone con Safari (al menos un modelo de hace 4–5 años) para los límites de memoria de canvas de iOS.

| Métrica | Presupuesto |
|---|---|
| FPS durante gestos y animaciones | **≥ 50** (render ≤ 8 ms por fotograma) |
| JS inicial (gzip) | ≤ 150 KB |
| `dataset.json` (gzip) | ≤ 300 KB |
| Plano por piso, WebP 1024 | ≤ 200 KB |
| Texturas decodificadas simultáneas | ≤ 64 MB (1 × 2048² + resto en 1024/512) |
| Cálculo de ruta | ≤ 10 ms |
| Respuesta del buscador por tecla | ≤ 16 ms |
| Tiempo hasta interactivo (con caché) | ≤ 1,5 s |

Estos presupuestos se verifican al cierre de cada fase con el visor de rendimiento del navegador y un overlay de FPS en `?dev=1`.

---

## 15. Decisiones y preguntas abiertas

### Decisiones tomadas (detalle en `docs/DECISIONES.md`)

| ID | Decisión |
|---|---|
| D-01 | Canvas 2D con proyección afín; WebGL solo como plan B detrás de `Renderer`. |
| D-02 | Cuatro marcos de referencia en metros; los planos se calibran, los nodos no dependen de la imagen. |
| D-03 | Fuentes en muchos archivos pequeños, compiladas a un `dataset.json` atómico. |
| D-04 | Preact + signals; el motor de mapa no depende del framework. |
| D-05 | Claves del JSON en inglés (camelCase); textos visibles, documentación y nombres de lugares en español. |
| D-06 | IDs completos y estables en todas las referencias (sin IDs relativos). |
| D-07 | Accesibilidad **derivada** de atributos físicos (`steps`, `slopePct`), con override explícito opcional. |
| D-08 | Dos destinos de build (`pwa` y `single`). |
| D-09 | La congestión de ascensores encarece el costo, nunca bloquea. |
| D-10 | Las letras de bloque son únicas en toda la universidad; un código completo identifica un único salón. |
| D-11 | Formato estricto de código: letra + piso (1–2 dígitos) + salón (2 dígitos). Sin sufijos ni códigos especiales. |
| D-12 | Franjas pico de −5 a +10 min: lunes a viernes, horas pares de 8:00 a 18:00; sábados 8:00, 10:00 y 12:00; domingos sin franjas. Con aviso sutil en la UI. |
| D-13 | Desniveles dentro de un mismo piso (túnel del Bloque A) con `steps` en aristas + `dz`/`zone` en nodos; nunca como piso extra. |
| D-14 | ~~El MVP se despliega como destino B en una pieza de Qwestar.~~ Reemplazada por D-24. |
| D-15 | Dispositivo de referencia: Redmi Note 13/14 variante 4G, con presupuestos conservadores. |
| D-16 | Todas las entradas principales se consideran abiertas durante la jornada; `hours` queda reservado y sin usar en el MVP. |
| D-17 | Sin repositorio externo. Se trabaja en el espacio de Claude; la fuente de verdad es el paquete `.zip` entregado en cada entrega; el artefacto de Claude es solo el destino de publicación (D-24). |
| D-18 | ~~Durante el MVP la app vive solo en Qwestar.~~ Reemplazada por D-24. |
| D-19 a D-22 | Decisiones de F0 (dependencias, variantes del túnel, sin narración, empaquetado para Qwestar). Detalle en `docs/DECISIONES.md`; D-21 y D-22 quedan reemplazadas por D-24. |
| D-23 | El producto se llama **SimónMap**. Los identificadores técnicos (`wfPatch`, `wf:*`, `wayfinder-src-vX.Y.Z.zip`, repositorio) no cambian. |
| D-24 | El destino B se publica como **artefacto de Claude** (mismo artefacto en cada entrega) o, si no hay herramienta, como HTML descargable. Sin Qwestar. |
| D-25 | Modelo de costos de F1: conectores expandidos entre todo par de paradas; cebra = penalización de cruce no controlado; rampa entre pisos = 2× escalera; 0,5 s por escalón corto en estándar. |
| D-26 | Cámara de F2: `zoom` log2 px/m en [−1, 7], `azimuth` = rumbo arriba, isométrico a 30°, `k = 2^zoom · cos(tilt)`, proyección centrada en el piso activo. |
| D-27 | Contador de FPS en `dev/` (`?dev=1`, `#dev=1` o 7 toques en la versión); guiones de la ruta a ~30 fps en reposo y quietos con `prefers-reduced-motion`. |
| D-28 | El `Renderer` acepta un `MapTool` (punteros primero, dibujo encima) y un modo mapeo 2D cenital con el giro bloqueado. |
| D-29 | En `single`, `dev/` viaja como texto inerte (`<script type="text/plain">`) y solo se ejecuta al activarlo; en `pwa`, chunk de `import()`. Verificado en cada build. |
| D-30 | `wfPatch`: diff contra la fuente exacta, aplicación pura en `core/dataset/patch.ts` y `pnpm apply-patch` (esquema, versión base, referencias cruzadas reportadas, `pnpm validate`). |
| D-31 a D-34 | Pila de pisos, transición vertical, escena urbana y coreografía de exteriores (F4–F5). Detalle en `docs/DECISIONES.md`. |
| D-35 | Mapa demostrativo ficticio (datos 0.2.0) con todos los IDs conservados; sello controlado por `campus.demo`. |
| D-36 | Interfaz a pantalla completa con hoja inferior; `Renderer.setInsets` para encuadrar en el área libre. |
| D-37 | PWA con plugin propio (`dist-pwa/`), sin `vite-plugin-pwa`; `single` sin service worker, verificado en cada build. |
| D-38 | Ubicación de F6: una lectura explícita encajada al grafo exterior; geocercas continuas en F7. |
| D-39 | Seguimiento continuo opcional: filtro de ruido, zonas `s1`/`s2`/`street`/`off`, marcador con halo y sugerencia de recálculo. |
| D-40 | QA de F7: nombre propio primero en la búsqueda, ícono en línea en `single`, división de `session.ts`. |

### Preguntas cerradas (2026-11-30)

> Registro histórico. Las respuestas que mencionan Qwestar (Q1, Q8, R1, R2) quedaron reemplazadas por D-24 el 2026-12-12.

| ID | Respuesta resumida | Dónde se aplicó |
|---|---|---|
| Q1 | Qwestar solo publica piezas HTML → destino B en Qwestar; destino A requiere un dominio propio | §13, D-14 |
| Q2 | Letras únicas en toda la universidad; hay bloques sin letra con nombre propio | §9.2, D-10 |
| Q3 | Formato estricto, sin sufijos ni códigos especiales | §9.2, D-11 |
| Q4 | Sede 1 y Sede 2 | §1 |
| Q5 | Horas pares de 8:00 a 18:00, ventana de 5–10 min, con aviso | §8.2, D-12 |
| Q6 | Redmi Note 13/14 | §14, D-15 |
| Q7 | Entradas abiertas en la jornada académica estándar | D-16 |
| Q8 | Qwestar no expone repositorio → se reabre como R1 | §13.1 |
| Q9 | `level: 1` = planta baja a nivel de calle, sin sótanos | §8.3.1, D-13 |
| R1 | Sin repositorio externo; se trabaja en el espacio de Claude y se sube a Qwestar | §5.1, D-17 |
| R2 | Solo Qwestar durante el MVP; sin dominio propio ni Vercel | §13.2, D-18 |
| R3 | Túnel rebajado bajo el Bloque A (Sede 1), sin rampa, hacia el Teatro, el parqueadero y la Sala de Profesores. El edificio sobre parqueadero es Posgrados (fuera del MVP) | §8.3.1, D-13 |
| R4 | Lunes a viernes horas pares de 8 a 18; sábados 8, 10 y 12; domingos sin franjas | §8.2, D-12 |

### Pendientes operativos (no bloquean la Fase 0)

| ID | Tema | Cuándo se resuelve |
|---|---|---|
| S1 | Confirmar el protocolo del paquete `.zip` (§5.1): quién lo guarda y dónde | ✅ Cerrado el 2026-11-30: lo guarda el responsable del proyecto y lo adjunta al iniciar cada conversación |
| S2 | ¿Existe un acceso sin escalones al sector Teatro, parqueadero y Sala de Profesores de la Sede 1? | Al mapear la Sede 1 (los datos placeholder modelan ambos casos) |
