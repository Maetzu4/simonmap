# SimónMap

Navegación peatonal interior y exterior, mobile-first y offline-first, para la Sede 1 y la Sede 2 de la Universidad Simón Bolívar (Barranquilla). Antes se llamaba «WayFinder Unisimón»; los identificadores técnicos (`wfPatch`, eventos `wf:*`, paquete `wayfinder-src-vX.Y.Z.zip`, nombre del repositorio) se mantienen (D-23).

Documentación: `docs/ARQUITECTURA.md`, `docs/ESQUEMA_DATOS.md`, `docs/REGLAS_DESARROLLO.md`, `docs/DECISIONES.md`, `docs/CHECKLIST_PLANOS_OFICIALES.md` y `CHANGELOG.md`.

## Comandos

```bash
pnpm install
pnpm validate       # esquemas + reglas E001–E020 / W001–W009 → dist-data/reporte-accesibilidad.md
pnpm compile        # data/ → dist-data/dataset.json (+ hash)
pnpm apply-patch x.json  # integra un wfPatch de ?dev=1 (--dry-run, --force) y valida
pnpm test           # Vitest
pnpm lint           # ESLint (incluye el lint de capas)
pnpm typecheck      # tsc (y: tsc -p src/core/tsconfig.json para core/ sin DOM)
pnpm dev            # servidor local
pnpm build          # destino pwa → dist-pwa/ (manifest, íconos, sw.js; instalable y sin conexión)
pnpm preview:pwa    # sirve dist-pwa/ en http://localhost:4173 para probar la instalación
pnpm build:single   # dist/index.html único (tope 4,5 MB, dev/ como texto inerte, sin service worker), se publica como artefacto de Claude
```

## Reglas rápidas

- Se editan solo los archivos de `data/`; `dist-data/`, `dist/` y `dist-pwa/` son generados.
- **Los datos actuales son un mapa demostrativo ficticio** (D-35). Para pasar a los planos oficiales sigue `docs/CHECKLIST_PLANOS_OFICIALES.md` (al final se borra `demo` de `data/campus.json`).
- Ubicación: «Usar mi ubicación» (una lectura) y «Seguir mi ubicación» / «Detener» (continuo, D-39). En el escritorio, `?gps=sim` simula el recorrido Sede 1 → Sede 2; `?gps=0` la apaga.
- `core/` es TypeScript puro, sin DOM; el reloj y la ubicación se inyectan.
- Cada entrega cierra con `pnpm validate && pnpm test && pnpm build:single`, commit local, publicación de `dist/index.html` como artefacto de Claude (mismo artefacto en cada entrega, ver `docs/DECISIONES.md`) y el paquete `wayfinder-src-vX.Y.Z.zip` (sin `node_modules/` ni `dist/`).
