# SimónMap · v1.0.0

Navegación peatonal interior y exterior, mobile-first y offline-first, para la Sede 1 y la Sede 2 de la Universidad Simón Bolívar (Barranquilla). Antes se llamaba «WayFinder Unisimón»; los identificadores técnicos (`wfPatch`, eventos `wf:*`, paquete `wayfinder-src-vX.Y.Z.zip`, nombre del repositorio) se mantienen (D-23).

**Versión 1.0.0 · Datos 0.2.0.** Los datos actuales son un **mapa demostrativo ficticio** (D-35); para pasar a los planos oficiales sigue `docs/CHECKLIST_PLANOS_OFICIALES.md`.

Documentación: `docs/ARQUITECTURA.md`, `docs/ESQUEMA_DATOS.md`, `docs/REGLAS_DESARROLLO.md`, `docs/DECISIONES.md`, `docs/CHECKLIST_PLANOS_OFICIALES.md` y `CHANGELOG.md`.

## Guía rápida

```bash
pnpm install
pnpm dev            # compila los datos y abre el servidor local (http://localhost:5173)
```

Parámetros de URL (en la query o en el hash, `#gps=sim`; ver ARQUITECTURA §11.1):

| URL        | Para qué                                                                                                                                     |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `?dev=1`   | Herramienta de mapeo y contador de FPS (también `#dev=1` o 7 toques en la versión, en «Acerca de»). Calibra un plano y exporta un `wfPatch`. |
| `?gps=sim` | Simula en el escritorio un recorrido Sede 1 → Sede 2 para probar «Seguir mi ubicación», las geocercas y el aviso de recálculo.               |
| `?gps=0`   | Apaga por completo la ubicación.                                                                                                             |
| `?embed=1` | Modo integrado (sin herramientas de desarrollo ni service worker), para incrustar en otra página o un WebView.                               |

**`wfPatch` en `?dev=1`:** el botón **Copiar** es la vía principal y es la que funciona dentro del artefacto de Claude (el marco aislado bloquea las descargas). **Descargar .json** se usa desde el build local (`pnpm dev`) o la PWA (`pnpm build` + `pnpm preview:pwa`). El parche se integra con `pnpm apply-patch archivo.json`.

**Builds:**

```bash
pnpm build          # destino pwa → dist-pwa/ (manifest, íconos, sw.js; instalable y sin conexión)
pnpm preview:pwa    # sirve dist-pwa/ en http://localhost:4173 para probar la instalación
pnpm build:single   # dist/index.html único (tope 4,5 MB, dev/ como texto inerte, sin service worker); es lo que se publica como artefacto de Claude
```

## Todos los comandos

```bash
pnpm validate       # esquemas + reglas E001–E020 / W001–W009 → dist-data/reporte-accesibilidad.md
pnpm compile        # data/ → dist-data/dataset.json (+ hash)
pnpm apply-patch x.json  # integra un wfPatch de ?dev=1 (--dry-run, --force) y valida
pnpm test           # Vitest
pnpm lint           # ESLint (incluye el lint de capas)
pnpm typecheck      # tsc (y: tsc -p src/core/tsconfig.json para core/ sin DOM)
pnpm format:check   # Prettier
```

## Reglas rápidas

- Se editan solo los archivos de `data/`; `dist-data/`, `dist/`, `dist-dev/` y `dist-pwa/` son generados.
- Ubicación: «Usar mi ubicación» (una lectura) y «Seguir mi ubicación» / «Detener» (continuo, D-39). Nunca se pide al abrir ni se guarda.
- `core/` es TypeScript puro, sin DOM; el reloj y la ubicación se inyectan.
- El pre-commit (`simple-git-hooks` + `lint-staged`) no se salta.
- Cada entrega cierra con `pnpm validate && pnpm test && pnpm build && pnpm build:single`, commit local, el mismo artefacto de Claude actualizado (D-24) y el paquete `wayfinder-src-vX.Y.Z.zip` (sin `node_modules/`, `dist/`, `dist-data/`, `dist-dev/` ni `dist-pwa/`).
