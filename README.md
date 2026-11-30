# WayFinder Unisimón

Navegación peatonal interior y exterior, mobile-first y offline-first, para la Sede 1 y la Sede 2 de la Universidad Simón Bolívar (Barranquilla).

Documentación: `docs/ARQUITECTURA.md`, `docs/ESQUEMA_DATOS.md`, `docs/REGLAS_DESARROLLO.md` (v1.2), `docs/DECISIONES.md` y `CHANGELOG.md`.

## Comandos

```bash
pnpm install
pnpm validate       # esquemas + reglas E001–E020 / W001–W009 → dist-data/reporte-accesibilidad.md
pnpm compile        # data/ → dist-data/dataset.json (+ hash)
pnpm test           # Vitest
pnpm lint           # ESLint (incluye el lint de capas)
pnpm typecheck      # tsc (y: tsc -p src/core/tsconfig.json para core/ sin DOM)
pnpm dev            # servidor local
pnpm build:single   # dist/index.html único (tope 4,5 MB) para Qwestar
```

## Reglas rápidas

- Se editan solo los archivos de `data/`; `dist-data/` y `dist/` son generados.
- `core/` es TypeScript puro, sin DOM; el reloj y la ubicación se inyectan.
- Cada entrega cierra con `pnpm validate && pnpm test && pnpm build:single`, commit local, subida a Qwestar (pieza `q3pvffgf4q`) y el paquete `wayfinder-src-vX.Y.Z.zip` (sin `node_modules/` ni `dist/`).
