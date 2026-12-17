# Checklist · Sustituir el mapa demostrativo por los planos oficiales

> Para cuando Infraestructura entregue los planos (D-35). Corto a propósito: cada paso remite a su detalle en `ESQUEMA_DATOS.md` (§8 `wfPatch`, §11 recetas) y `ARQUITECTURA.md` (§7.4, §12).

## Antes de empezar
- [ ] Partir del último `wayfinder-src-vX.Y.Z.zip`, con `pnpm install && pnpm validate && pnpm test` en verde.
- [ ] Rama o commit de partida anotado (cada piso integrado = un commit).
- [ ] Planos recibidos por piso, con escala o al menos 3 puntos medibles (esquinas de muros, columnas).
- [ ] **Geocercas reales** de Sede 1 y Sede 2 (`site.json → geofence`) y `campus.origin` revisados contra un mapa: el seguimiento continuo (D-39) decide la sede con ellas.

## Por cada piso
- [ ] Copiar el plano a `assets/plans/{sede}/{bloque}/{piso}.{svg|png|webp}` (SVG si existe).
- [ ] `pnpm dev` → `?dev=1` → abrir el piso → cargar el plano.
- [ ] Calibrar con ≥ 3 puntos; error residual **< 0,5 m**.
- [ ] Mover nodos y áreas al plano **sin cambiar IDs**; los nodos nuevos siguen la numeración libre (`n100`+).
- [ ] Exportar el `wfPatch` (Copiar) y guardarlo como `patches/{piso}.json`.
- [ ] `pnpm apply-patch patches/{piso}.json --dry-run`, revisar, y luego sin `--dry-run`.
- [ ] `pnpm validate`: 0 errores; revisar W008/W009 y el reporte de accesibilidad (`dist-data/reporte-accesibilidad.md`).

## Exteriores y mapa base
- [ ] Ajustar `data/exterior.json` (andenes, porterías, cruces) a la realidad; `curbRamps` verificado en sitio (quita W003).
- [ ] Reemplazar `assets/urban/basemap.json` por calles y andenes reales (sin datos de OSM sin revisar licencia).
- [ ] Recorrer `?gps=sim` y, en el teléfono, «Seguir mi ubicación» de una sede a la otra: Sede 1 → calle → Sede 2.

## Cierre
- [ ] **Borrar `demo` de `data/campus.json`** (el sello «Mapa demostrativo» desaparece solo).
- [ ] Actualizar textos que dependan del demo: sugerencias de `ui/strings.es.ts` (códigos que ya no existan) y las pruebas de `tests/data/demo-campus.test.ts` y `tests/app/qa-routes.test.ts` (rutas estrella con los códigos reales).
- [ ] Subir `config.datasetVersion` (minor) y anotar en `CHANGELOG.md` → Datos.
- [ ] `pnpm validate && pnpm test && pnpm build && pnpm build:single`; QA a 393×852 claro y oscuro, normal y `embed=1`.
- [ ] Publicar en el mismo artefacto y entregar el `.zip` (REGLAS §7.6).
