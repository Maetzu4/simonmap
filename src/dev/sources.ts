// The editable floor files of data/, exactly as they are on disk (BUILDING metres, explicit
// fields only). The patch is the diff against them, so untouched objects never appear in it.
// import.meta.glob keeps them inside the lazily loaded dev code.
import { floorIdOfPath } from '../core/index';
import type { FloorFile } from '../core/index';

const files = import.meta.glob<FloorFile>('../../data/sites/*/buildings/*/floors/*.json', {
  eager: true,
  import: 'default',
});

export function sourceFloors(): Map<string, FloorFile> {
  const out = new Map<string, FloorFile>();
  for (const [key, floor] of Object.entries(files)) {
    const id = floorIdOfPath(key.replace(/^(\.\.\/)+/, ''));
    if (id) out.set(id, floor);
  }
  return out;
}
