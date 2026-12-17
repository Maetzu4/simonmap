# Checklist · Sustituir el mapa demostrativo por los planos oficiales

> Para cuando Infraestructura entregue los planos (D-35). Revisado para v1.0.0 contra el código: cada comando y cada campo existen tal como se nombran. Detalle en `ESQUEMA_DATOS.md` (§8 `wfPatch`, §11 recetas) y `ARQUITECTURA.md` (§7.4, §12).

## Antes de empezar

- [ ] Partir del último `wayfinder-src-vX.Y.Z.zip`, con `pnpm install && pnpm validate && pnpm test` en verde.
- [ ] Trabajar en local (`pnpm dev`): ahí funcionan tanto **Copiar** como **Descargar .json** del `wfPatch`. Dentro del artefacto de Claude solo sirve **Copiar**.
- [ ] Planos recibidos por piso (SVG, PNG o WebP), con escala o al menos 3 puntos medibles (esquinas de muros, columnas).
- [ ] **No subir `config.datasetVersion` hasta el final:** cada `wfPatch` lleva `baseDatasetVersion` y `pnpm apply-patch` pide `--force` si no coincide.

## Sedes y ubicación

- [ ] Revisar contra un mapa real `data/campus.json → origin` y, en cada `data/sites/{s}/site.json`, `geofence` y `defaultOrigin`: el seguimiento continuo (D-39) decide la sede con esas geocercas.

## Por cada piso (un commit por piso)

- [ ] Copiar el plano a `assets/plans/{sede}/{bloque}/{piso}.{svg|png|webp}` (por ejemplo `assets/plans/s1/a/p2.svg`).
- [ ] `pnpm dev` → abrir con `?dev=1` → elegir el piso → cargar el plano.
- [ ] Calibrar con ≥ 3 puntos; el error residual debe quedar **< 0,5 m** (si no, el panel lo marca y `pnpm validate` avisa con W004).
- [ ] Mover nodos y áreas sobre el plano **sin cambiar IDs** publicados; los nodos nuevos siguen la numeración libre (`n100` en adelante).
- [ ] Exportar el `wfPatch` (Copiar o Descargar .json) y guardarlo, por ejemplo en `patches/{sede}-{bloque}-{piso}.json`.
- [ ] `pnpm apply-patch patches/….json --dry-run`, revisar el resumen, y repetir sin `--dry-run` (integra, formatea y corre `pnpm validate`).
- [ ] `pnpm validate`: 0 errores; revisar W008/W009 y `dist-data/reporte-accesibilidad.md`.
- [ ] Reiniciar `pnpm dev` antes del siguiente piso (recompila el dataset con el parche).

## Exteriores y mapa base

- [ ] Ajustar `data/exterior.json` (andenes, porterías, cruces) a la realidad y poner `curbRamps: true | false` verificado en sitio en cada cruce (así desaparece W003).
- [ ] Reemplazar `assets/urban/basemap.json` por calles y andenes reales (valida con `schemas/basemap.schema.json`; sin datos de OpenStreetMap sin revisar su licencia).
- [ ] Probar `?gps=sim` en el escritorio y, en el teléfono, «Seguir mi ubicación» de una sede a la otra: Sede 1 → calle → Sede 2.

## Cierre

- [ ] **Borrar `demo` de `data/campus.json`** (el sello «Mapa demostrativo» desaparece solo) y actualizar `attribution` en el mismo archivo.
- [ ] Actualizar lo que nombra el campus demostrativo: `suggestions` en `src/ui/strings.es.ts` (códigos que ya no existan), la meta `claude:search` de `index.html` y las pruebas `tests/data/demo-campus.test.ts` y `tests/app/qa-routes.test.ts` (rutas estrella con los códigos reales).
- [ ] Subir `config.datasetVersion` (minor) y anotarlo en `CHANGELOG.md → Datos`.
- [ ] `pnpm validate && pnpm test && pnpm build && pnpm build:single`; QA a 393×852 en claro y oscuro, normal y `embed=1`.
- [ ] Actualizar el mismo artefacto de Claude y entregar el `.zip` (REGLAS §7.6).
