# SimónMap — Esquema de datos

> **Versión del documento:** 1.6 · 2026-12-17 (§5.2: `campus.demo`, D-35; 1.5: §5.2.1, mapa base urbano, D-33; 1.4: §8, integración con `pnpm apply-patch`; 1.3: nombre del producto, D-23) · **Versión del esquema:** `1` (sin publicar todavía, así que los cambios de la 1.1 y la 1.2 se integran en la versión 1)
> **Audiencia:** cualquier persona que mantenga los datos del campus (equipo de la universidad, empresa de prácticas, Claude).
> **Regla de oro:** los archivos de `data/` son la **fuente**. `dist-data/dataset.json` es **generado** y nunca se edita a mano.

---

## 1. Glosario

| Término en la UI (español) | Clave / entidad en JSON | Descripción |
|---|---|---|
| Campus | `campus` | El conjunto completo. Hay uno solo. |
| Sede | `site` | Agrupación urbana de bloques con su geocerca. |
| Bloque / edificio | `building` | Una construcción con pisos. Una sede puede tener de 1 a N. |
| Piso | `floor` | Un nivel de un bloque. Incluye la azotea transitable (`kind: "roof"`). |
| Nodo | `node` | Punto del grafo por el que se puede pasar. |
| Arista | `edge` | Conexión transitable entre dos nodos. |
| Conector vertical | `connector` | Ascensor, escalera o rampa entre pisos. |
| Pasarela | `link` | Conexión entre bloques distintos de una misma sede, a cualquier nivel. |
| Portal | nodo `kind: "entrance"` | Entrada o salida entre el interior y el grafo exterior. |
| Lugar / destino | `poi` | Algo que se busca: salón, biblioteca, coliseo… |
| Área | `area` | Polígono visual (para el placeholder y para resaltar el destino). |

**Convención de idioma (D-05):** las claves van en inglés y en camelCase. Los valores visibles (`name`, `aliases`, `landmark`) van en español.

---

## 2. Marcos de referencia y unidades

```
GEO (WGS84) ──proyección local──► SITE (m) ──transform del bloque──► BUILDING (m) ──calibración──► IMAGEN (u,v)
```

| Marco | Unidades | Ejes | Lo usan |
|---|---|---|---|
| **GEO** | grados lat/lon | — | `campus.origin`, geocercas |
| **SITE** | metros | **x = Este, y = Norte**, origen = `campus.origin` | grafo exterior, transform de bloques, pasarelas, mapa base |
| **BUILDING** | metros | locales al bloque, **compartidos por todos sus pisos** | nodos, áreas, contornos |
| **IMAGEN** | `u,v` normalizados 0..1 (u → derecha, v → abajo) | — | solo la calibración del plano |

**Convenciones:**
- Coordenadas con **máximo 2 decimales** (precisión de centímetros).
- `rotationDeg` es **antihoraria** desde el eje +x (Este) del marco SITE.
- `elevation` son los metros sobre el **datum del campus** (planta baja de la sede de referencia = 0). Permite que una pasarela una el piso 3 de un bloque con el piso 2 de otro si el terreno tiene desnivel.
- **Numeración de pisos:** `level: 1` = **planta baja a nivel de calle** (confirmado). No hay sótanos. La azotea usa `kind: "roof"` y `level` = último piso + 1.
- **Desniveles dentro de un piso:** un piso puede tener sectores rebajados o elevados unidos por escalones cortos sin dejar de ser el mismo `level` (caso del MVP: túnel bajo el Bloque A en la Sede 1). Se expresan con `dz` en los nodos y `steps` en las aristas (§5.6), **nunca** creando un piso extra.
- Un punto situado en el mismo `[x,y]` en dos pisos del mismo bloque está **exactamente uno sobre otro**. Esto es lo que hace funcionar la translucidez y los conectores.

---

## 3. Identificadores (IDs)

**Gramática:** segmentos `[a-z0-9-]+` separados por puntos. **Siempre se usa el ID completo** en cualquier referencia (D-06).

| Entidad | Patrón | Ejemplo |
|---|---|---|
| Sede | `{site}` | `s1` |
| Bloque | `{site}.{building}` | `s1.a`, `s2.coliseo` |
| Piso | `{site}.{building}.{floor}` | `s1.a.p2`, `s1.a.az` |
| Nodo interior | `{floorId}.n{###}` | `s1.a.p2.n014` |
| POI | `{floorId}.poi-{slug}` | `s1.a.p2.poi-a204`, `s1.b.p1.poi-biblioteca` |
| Área | `{floorId}.ar-{slug}` | `s1.a.p2.ar-a204` |
| Conector | `{buildingId}.{elv|stx|rmp}{#}` | `s1.a.elv1`, `s1.a.stx2` |
| Pasarela | `{site}.lk-{slug}` | `s1.lk-a-b-p3` |
| Nodo exterior | `ext.n{###}` | `ext.n031` |

**Reglas de IDs:**
1. **Inmutables.** Un ID publicado no se renombra ni se reutiliza. Si algo desaparece, se elimina su ID y no se recicla.
2. Mover un nodo (cambiar `at`) **no** cambia su ID.
3. Los pisos usan `p{level}`. La azotea usa `az`.
4. La numeración de nodos no tiene que ser consecutiva. Los huecos están permitidos.

---

## 4. Archivos y su ubicación

| Archivo | Contiene | Esquema |
|---|---|---|
| `data/config.json` | Parámetros de costo, accesibilidad, franjas pico, categorías | `config.schema.json` |
| `data/campus.json` | Origen geográfico, lista de sedes, mapa base | `campus.schema.json` |
| `data/exterior.json` | Grafo peatonal urbano y portales | `exterior.schema.json` |
| `data/sites/{site}/site.json` | Sede: geocerca, bloques, pasarelas, origen por defecto | `site.schema.json` |
| `data/sites/{site}/buildings/{b}/building.json` | Bloque: transform, contorno, pisos, conectores, asistencia | `building.schema.json` |
| `data/sites/{site}/buildings/{b}/floors/{f}.json` | Piso: plano, nodos, aristas, POIs, áreas | `floor.schema.json` |

Todo archivo de datos empieza con `"$schema"` apuntando a su esquema, para autocompletado y validación en el editor.

---

## 5. Especificación por archivo

### 5.1 `config.json`

| Campo | Tipo | Descripción |
|---|---|---|
| `schemaVersion` | `1` | |
| `datasetVersion` | semver | Versión de los **datos**, distinta de la versión de la app. Se sube en cada cambio publicado. |
| `speeds.standardMps` / `speeds.accessibleMps` | número | 1,2 / 0,8 por defecto |
| `costs.stairsPerFloorSec` | número | ~15 |
| `costs.elevatorWaitSec` / `costs.elevatorWaitPeakSec` / `costs.elevatorPerFloorSec` | número | Valores por defecto; cada conector puede sobrescribirlos. |
| `costs.signalizedWaitSec` / `costs.uncontrolledPenaltySec` | número | Cruces de calle |
| `accessibility.maxSlopePct` | número | Pendiente máxima aceptable en modo accesible |
| `peak.schedule[]` | `{ days: [1..7], times: ["HH:MM", …] }` | Horarios de cambio de clase por grupo de días (1 = lunes, 7 = domingo). Un día que no aparece en ningún grupo **no tiene franjas pico**. Valor actual: `[{ "days": [1,2,3,4,5], "times": ["08:00","10:00","12:00","14:00","16:00","18:00"] }, { "days": [6], "times": ["08:00","10:00","12:00"] }]` (domingo sin franjas) |
| `peak.beforeMin` / `peak.afterMin` | número | Ventana de congestión alrededor de cada hora: `5` / `10` |
| `peak.showNotice` | bool | Muestra *"A esta hora el ascensor suele estar ocupado"* en tramos con ascensor. Por defecto `true` |
| `peak.timezone` | IANA | `"America/Bogota"` |
| `categories[]` | `{ id, label, uniquePerSite?: bool, icon? }` | Catálogo de categorías de POI |
| `embed.allowedOrigins[]` | string | Orígenes permitidos para `postMessage` |

### 5.2 `campus.json`

| Campo | Tipo | Descripción |
|---|---|---|
| `id`, `name` | string | |
| `origin` | `{ lat, lon }` | Origen del marco SITE |
| `sites[]` | IDs de sede | Orden de presentación en la UI |
| `basemap` | ruta | `assets/urban/basemap.json` |
| `attribution` | string | Obligatorio si el mapa base deriva de OpenStreetMap (ODbL) |
| `demo` | `{ label, note? }` | Opcional. Mientras exista, la app muestra un sello discreto con `label` («Mapa demostrativo») y `note` al tocarlo. **Se borra al cargar los planos oficiales** (D-35); no afecta rutas ni búsqueda |

### 5.2.1 Mapa base urbano (`assets/urban/basemap.json`, D-33)

Mapa vectorial simplificado en **metros SITE** que dibuja la capa 1 del motor (`ARQUITECTURA §7.3`). No forma parte de `dataset.json` (la app lo importa tal cual) y **no lleva cruces**: los cruces se dibujan desde las aristas `crossing` de `exterior.json`. Esquema: `schemas/basemap.schema.json`.

| Campo | Tipo | Descripción |
|---|---|---|
| `type` | `"FeatureCollection"` | |
| `note` | string | Opcional: origen del mapa (placeholder, OpenStreetMap…) |
| `features[].properties.kind` | `site \| street \| sidewalk \| green \| plaza` | Contorno de sede, calzada, andén, zona verde o plazoleta |
| `features[].properties.id` | ID de sede | Obligatorio si `kind = site` (debe existir en `campus.sites`) |
| `features[].properties.name` | string | Opcional; en calzadas se muestra como etiqueta de calle |
| `features[].geometry` | `{ type: "Polygon", coordinates: [[[x,y], …]] }` | Un solo anillo, cerrado o no |

`pnpm validate` lo revisa con su esquema (**E001**) y exige que cada contorno `site` nombre una sede de `campus.json` (**E004**). El motor lo lee de forma defensiva: un elemento inválido se omite en lugar de romper el mapa.

### 5.3 `exterior.json`

| Campo | Tipo | Descripción |
|---|---|---|
| `nodes[]` | `{ id, at: [x,y] }` | Metros SITE |
| `edges[]` | ver abajo | |

Arista exterior:

| Campo | Tipo | Por defecto | Descripción |
|---|---|---|---|
| `a`, `b` | ID | — | Pueden ser `ext.*` o el ID completo de un nodo `entrance` de un bloque (así se forman los portales) |
| `kind` | `sidewalk \| crossing \| path` | `sidewalk` | |
| `crossing` | `signalized \| zebra \| uncontrolled` | — | Obligatorio si `kind = crossing` |
| `curbRamps` | `true \| false \| null` | `null` | Rampas de andén en ambos extremos; `null` = no verificado |
| `steps`, `slopePct` | número | 0 | |
| `covered` | bool | `false` | |
| `riskOnRain` | bool | `false` | Reservado para un futuro modo lluvia (arroyos) |
| `oneway` | bool | `false` | |

### 5.4 `site.json`

| Campo | Tipo | Descripción |
|---|---|---|
| `id`, `name`, `shortName` | string | `"Sede 1"`, `"S1"` |
| `geofence` | `[[lat,lon], …]` | Polígono cerrado |
| `buildings[]` | IDs de bloque | De 1 a N, **sin estructura uniforme** |
| `defaultOrigin` | ID de nodo | Entrada principal: origen cuando el usuario elige solo la sede |
| `links[]` | ver abajo | Pasarelas entre bloques **de esta sede** |

Pasarela (`link`):

| Campo | Tipo | Descripción |
|---|---|---|
| `id`, `name` | string | |
| `kind` | `bridge \| walkway` | aérea / a nivel cubierta |
| `a`, `b` | IDs de nodo | En bloques distintos; pueden estar en pisos de distinto `level` |
| `via` | `[[x,y], …]` | Opcional; trazado en metros SITE para dibujarla |
| `steps`, `slopePct`, `covered`, `accessible` | | Mismas reglas que una arista |

### 5.5 `building.json`

| Campo | Tipo | Descripción |
|---|---|---|
| `id`, `name` | string | `"s1.a"`, `"Bloque A"` |
| `letter` | `^[A-Z]$` \| `null` | Letra del bloque (`"A"`), **única en toda la universidad**. `null` en bloques o escenarios con nombre propio (Coliseo) |
| `transform` | `{ origin: [x,y], rotationDeg }` | Marco BUILDING → SITE |
| `footprint` | `[[x,y], …]` | Contorno en metros BUILDING (prisma en vista urbana) |
| `defaultAzimuth` | grados | Ángulo isométrico "bonito" para "Restablecer vista" |
| `floors[]` | `{ id, level, kind: "standard" \| "roof", label, elevation, height }` | **Orden ascendente.** `label` visible: `"Piso 2"`, `"Azotea"` |
| `connectors[]` | ver abajo | |
| `assistance` | `{ node, label, phone? }` | **Obligatorio** si algún piso no es alcanzable en modo accesible |

Conector vertical:

| Campo | Tipo | Descripción |
|---|---|---|
| `id`, `name` | string | `"Ascensor principal"` |
| `kind` | `elevator \| stairs \| ramp` | |
| `stops[]` | IDs de nodo | Uno por piso servido, en orden ascendente; **se permiten pisos salteados** |
| `waitSec`, `waitPeakSec`, `perFloorSec` | número | Opcionales; si faltan se usan los valores de `config` |
| `accessible` | bool | Derivado: `elevator`/`ramp` = `true`, `stairs` = `false`. Override solo con justificación en `note` |
| `note` | string | Opcional |

### 5.6 `floors/{f}.json`

| Campo | Tipo | Descripción |
|---|---|---|
| `id` | ID de piso | Debe existir en `building.floors[]` |
| `plan` | objeto \| `null` | `null` → se dibuja el placeholder desde `areas` |
| `plan.src` | ruta | Plano original en `assets/plans/…` |
| `plan.calibration.points[]` | `{ uv: [u,v], m: [x,y] }` | **≥ 3** puntos no colineales |
| `nodes[]` | ver abajo | |
| `edges[]` | ver abajo | Solo dentro de este piso |
| `pois[]` | ver abajo | |
| `areas[]` | `{ id, kind, polygon: [[x,y]…], poi? }` | `kind`: `room \| corridor \| void \| stairwell \| restroom \| green \| terrace` |

Nodo:

| Campo | Tipo | Descripción |
|---|---|---|
| `id` | ID | |
| `kind` | `path \| door \| entrance \| reception \| landing \| anchor` | `landing` = parada de un conector; `anchor` = frente a un POI |
| `at` | `[x,y]` | Metros BUILDING |
| `landmark` | string | Opcional. Referencia visible ("frente a la cafetería"); alimenta las instrucciones y "Me perdí" |
| `dz` | número (m) | Opcional, por defecto `0`. Desnivel respecto a la `elevation` del piso (por ejemplo, `0.6` en el sector elevado, `-0.5` en el sector bajo). Determina si un tramo dice "sube" o "baja" y desplaza levemente el dibujo |
| `zone` | string | Opcional. Nombre del sector dentro del piso ("Sector salones", "Sector cafetería") |

Arista interior:

| Campo | Tipo | Por defecto | Descripción |
|---|---|---|---|
| `a`, `b` | IDs de nodo | — | Del mismo piso |
| `steps` | entero ≥ 0 | 0 | Número de escalones del tramo (desniveles cortos). El sentido (subir o bajar) **no** se guarda aquí: se deduce de la diferencia de `dz` entre `a` y `b` |
| `slopePct` | número | 0 | Rampas |
| `outdoor` | bool | `false` en `standard`, `true` en `roof` | |
| `covered` | bool | `true` | |
| `oneway` | bool | `false` | |
| `accessible` | bool | derivado | Override explícito |

POI:

| Campo | Tipo | Descripción |
|---|---|---|
| `id` | ID | |
| `code` | `^[A-Z][0-9]{1,2}[0-9]{2}$` \| `null` | Código oficial (`"A204"`, `"B404"`), **guardado explícitamente**. Letra = `letter` del bloque, dígitos del medio = `level` del piso, últimos 2 = salón. `null` en espacios con nombre propio |
| `name` | string | `"Salón A204"`, `"Biblioteca Central"`. Si `code` es `null`, el nombre debe ser **único** en su sede |
| `aliases[]` | string | `["biblio", "biblioteca"]` |
| `category` | ID de categoría | Debe existir en `config.categories` |
| `node` | ID de nodo | Nodo `anchor` o `door` desde donde se llega |
| `area` | ID de área | Opcional; para resaltar el espacio |
| `tags[]` | string | Opcional |

---

## 6. Reglas derivadas (las calcula el compilador)

1. **Arista accesible** ⇔ `steps == 0` **y** `slopePct ≤ config.accessibility.maxSlopePct` **y** (si es un cruce) `curbRamps != false`, salvo override explícito.
2. **Costo de arista** = `longitud / velocidad_del_modo` + penalizaciones de §5.1. Las longitudes se calculan desde las coordenadas; **nunca se escriben a mano**.
3. **Conector** → aristas entre cada par de paradas consecutivas, con costo `espera + perFloor × Δlevel`. La espera se cobra una sola vez por abordaje.
4. **Ubicación jerárquica de un POI** (`Sede · Bloque · Piso`) → se deriva de su ID; no se duplica en los datos.
5. **Transformación de coordenadas:** el compilador lleva todo a metros SITE + elevación para el router.

---

## 7. Dataset compilado (`dist-data/dataset.json`)

Archivo generado por `scripts/compile-dataset.ts`. Contiene:
- `meta` (`schemaVersion`, `datasetVersion`, `contentHash`, `builtAt`);
- todas las entidades normalizadas con IDs completos y coordenadas SITE;
- índices de búsqueda pre-normalizados;
- rutas a los planos rasterizados por LOD.

**No se edita a mano y no se versiona en git** (se regenera en cada build).

---

## 8. Paquete de cambio del modo dev (`wfPatch`)

Es lo que exporta `?dev=1` y lo que se pega en el chat para que Claude lo integre.

```json
{
  "$schema": "../schemas/patch.schema.json",
  "wfPatch": 1,
  "file": "data/sites/s1/buildings/a/floors/p2.json",
  "baseDatasetVersion": "0.3.0",
  "author": "nombre",
  "note": "Calibración con plano real y reubicación de nodos del ala norte",
  "ops": {
    "setPlan": { "src": "assets/plans/s1/a/p2.svg", "calibration": { "points": [ { "uv": [0.08, 0.91], "m": [0, 0] } ] } },
    "upsertNodes": [ { "id": "s1.a.p2.n014", "kind": "path", "at": [12.40, 7.85] } ],
    "removeNodes": [],
    "upsertEdges": [ { "a": "s1.a.p2.n014", "b": "s1.a.p2.n015" } ],
    "removeEdges": [],
    "upsertPois": [],
    "upsertAreas": []
  }
}
```

**Reglas:**
- Un paquete = **un solo archivo destino**.
- `upsert` por ID: si el ID existe se reemplaza el objeto completo; si no, se agrega.
- Una arista se identifica por el par `{a,b}`, sin importar el orden.
- Eliminar un nodo elimina sus aristas en ese archivo. Las referencias desde **otros** archivos (conectores, pasarelas, portales, POIs) **no se borran solas**: el validador las reporta como error y se corrigen explícitamente.
- `ops` admite además `removePois` y `removeAreas` (mismo criterio por ID). `?dev=1` exporta solo lo que cambió respecto al archivo publicado, y `setPlan` solo con un plano real calibrado (≥ 3 puntos).

**Integración:** `pnpm apply-patch <archivo.json> [--dry-run] [--force]` valida el paquete contra `schemas/patch.schema.json`, aplica las operaciones en el orden `setPlan`, `removeNodes`, `upsertNodes`, `removeEdges`, `upsertEdges`, POIs y áreas, informa las referencias cruzadas que quedan colgando y ejecuta `pnpm validate`. Si `baseDatasetVersion` no coincide con `config.datasetVersion`, no escribe nada sin `--force`.

---

## 9. Validador (`scripts/validate.ts`)

Se ejecuta con `pnpm validate`. **Los errores (E) bloquean el build; las advertencias (W) no**, pero se revisan antes de publicar.

| Código | Regla |
|---|---|
| E001 | El archivo no cumple su JSON Schema |
| E002 | ID duplicado en todo el campus |
| E003 | ID con formato inválido o que no corresponde a su archivo o ubicación |
| E004 | Referencia a un ID inexistente (arista, conector, pasarela, portal, POI, `defaultOrigin`, `assistance`) |
| E005 | Arista interior que une nodos de pisos distintos (debe ser conector o pasarela) |
| E006 | Conector con dos paradas en el mismo piso o en orden no ascendente |
| E007 | Pasarela que une nodos del mismo bloque |
| E008 | Calibración con < 3 puntos o puntos colineales |
| E009 | Algún piso no es alcanzable en modo accesible y el bloque no tiene `assistance` |
| E010 | `assistance.node` no es alcanzable en modo accesible desde ninguna entrada |
| E011 | Grafo estándar desconectado: algún POI no es alcanzable desde `defaultOrigin` de ninguna sede |
| E012 | Más de un POI en una categoría `uniquePerSite` dentro de la misma sede |
| E013 | `floors[]` sin orden ascendente de `elevation`, o `level` duplicado |
| E014 | Cruce (`kind: crossing`) sin el campo `crossing` |
| E015 | `letter` repetida entre bloques (en cualquier sede) |
| E016 | `code` con formato inválido |
| E017 | `code` no coincide con `letter` del bloque o con `level` del piso donde vive el POI |
| E018 | `code` repetido en todo el campus |
| E019 | POI sin `code` cuyo `name` se repite en la misma sede |
| E020 | POI con `code` en un bloque con `letter: null` |
| W001 | Nodo huérfano (sin aristas) |
| W002 | *(retirada en 1.1: ahora es E017)* |
| W003 | Cruce con `curbRamps: null` (no verificado) |
| W004 | Calibración con error residual > 0,5 m |
| W005 | Pendiente > `maxSlopePct` en una arista marcada `accessible: true` |
| W006 | Piso con `plan: null` y sin `areas` (no se podrá dibujar) |
| W007 | Coordenada fuera del `footprint` del bloque |
| W008 | Arista con `steps > 0` cuyos extremos tienen el mismo `dz` (no se podrá decir "sube" o "baja") |
| W009 | Arista con diferencia de `dz` ≠ 0, sin `steps` y sin `slopePct` (desnivel sin forma de recorrerlo declarada) |

**Reporte de alcanzabilidad:** además, el validador genera `dist-data/reporte-accesibilidad.md` con los destinos alcanzables en modo accesible, los que requieren asistencia y el motivo. Es útil para la propia universidad.

---

## 10. Ejemplo mínimo (fragmentos)

`data/sites/s1/buildings/a/building.json`

```json
{
  "$schema": "../../../../../schemas/building.schema.json",
  "id": "s1.a",
  "name": "Bloque A",
  "letter": "A",
  "transform": { "origin": [120.0, 45.5], "rotationDeg": 12 },
  "footprint": [[0,0],[40,0],[40,18],[0,18]],
  "defaultAzimuth": 45,
  "floors": [
    { "id": "s1.a.p1", "level": 1, "kind": "standard", "label": "Piso 1", "elevation": 0,  "height": 3.5 },
    { "id": "s1.a.p2", "level": 2, "kind": "standard", "label": "Piso 2", "elevation": 3.5, "height": 3.5 },
    { "id": "s1.a.az", "level": 3, "kind": "roof",     "label": "Azotea", "elevation": 7.0, "height": 0 }
  ],
  "connectors": [
    { "id": "s1.a.elv1", "name": "Ascensor", "kind": "elevator", "stops": ["s1.a.p1.n002", "s1.a.p2.n002"] },
    { "id": "s1.a.stx1", "name": "Escalera norte", "kind": "stairs", "stops": ["s1.a.p1.n010", "s1.a.p2.n010", "s1.a.az.n001"] }
  ],
  "assistance": { "node": "s1.a.p1.n003", "label": "Portería Bloque A" }
}
```

`data/sites/s1/buildings/a/floors/p2.json` (extracto)

```json
{
  "$schema": "../../../../../../schemas/floor.schema.json",
  "id": "s1.a.p2",
  "plan": null,
  "nodes": [
    { "id": "s1.a.p2.n002", "kind": "landing", "at": [5.0, 9.0], "landmark": "Frente al ascensor" },
    { "id": "s1.a.p2.n020", "kind": "anchor",  "at": [22.0, 9.0] }
  ],
  "edges": [ { "a": "s1.a.p2.n002", "b": "s1.a.p2.n020" } ],
  "pois": [
    { "id": "s1.a.p2.poi-a204", "code": "A204", "name": "Salón A204", "category": "salon", "node": "s1.a.p2.n020", "area": "s1.a.p2.ar-a204" }
  ],
  "areas": [
    { "id": "s1.a.p2.ar-a204", "kind": "room", "polygon": [[20,10],[26,10],[26,16],[20,16]], "poi": "s1.a.p2.poi-a204" }
  ]
}
```

---

## 11. Recetas de mantenimiento

### Agregar un bloque nuevo
1. Crear `data/sites/{s}/buildings/{b}/building.json` con `transform`, `footprint`, `floors[]` y `assistance`.
2. Crear un `floors/{f}.json` por cada piso.
3. Agregar el ID a `site.json → buildings[]`.
4. Conectar sus `entrance` al grafo exterior (`exterior.json`) o a otro bloque con una pasarela (`site.json → links[]`).
5. `pnpm validate` → `pnpm build`.

### Reemplazar un placeholder por el plano real
1. Copiar el plano a `assets/plans/{s}/{b}/{f}.{svg|png|webp}`.
2. Abrir `?dev=1`, calibrar con ≥ 3 puntos y revisar que el error residual sea < 0,5 m.
3. Mover los nodos que no coincidan (los IDs no cambian) y exportar el `wfPatch`.
4. Integrar el parche → `pnpm validate`.

### Agregar un lugar buscable
1. Agregar el POI en el `floors/{f}.json` correspondiente, con su nodo `anchor`.
2. Si la categoría es nueva, agregarla en `config.categories`.
3. `pnpm validate`.

### Modelar un desnivel dentro de un piso (ejemplo: túnel del Bloque A, Sede 1)
1. Mantener **un solo** archivo de piso (`data/sites/s1/buildings/a/floors/p1.json`).
2. Asignar `dz` y `zone` a los nodos de cada sector: nivel principal `0` (sin `zone`), túnel `-1.2` (`"Túnel Bloque A"`), salida del túnel `0` o el valor real (`"Sector Teatro y parqueadero"`).
3. Unir los sectores con aristas que declaren `steps` (bajada y subida), y `slopePct` si hubiera rampa.
4. Ubicar el Teatro y la Sala de Profesores como POIs con su nodo `anchor` en el sector correspondiente. Si los nodos quedan fuera del `footprint` del Bloque A, pueden ir en el piso de otro bloque o como nodos exteriores, según dónde estén físicamente.
5. Si existe un acceso sin escalones a ese sector, mapearlo como arista o portal normal: el modo accesible lo usará solo.
6. `pnpm validate` → revisar W008/W009 y el reporte de accesibilidad: sin acceso alterno, el sector aparecerá como "requiere asistencia".

### Marcar un ascensor fuera de servicio (temporal)
Agregar `"outOfService": true` al conector (campo reservado), subir `datasetVersion` y publicar.
