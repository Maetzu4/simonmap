// Which floor the map shows: a block selector (or the overview) plus one button per floor,
// highest first in reading order (P1 … AZ from left to right).
import type { DatasetIndex } from '../core/index';
import { strings as t } from './strings.es';

export function FloorPicker({
  index,
  floorId,
  onPick,
}: {
  index: DatasetIndex;
  floorId: string | null;
  onPick: (floorId: string | null) => void;
}) {
  const current = floorId ? index.floors.get(floorId) : undefined;
  const buildingId = current?.buildingId ?? '';
  const floors = buildingId ? (index.floorsByBuilding.get(buildingId) ?? []) : [];

  const pickBuilding = (id: string): void => {
    if (!id) return onPick(null);
    const list = index.floorsByBuilding.get(id) ?? [];
    // Keep the same level when switching blocks, if it exists.
    const same = list.find((f) => f.level === current?.level);
    onPick((same ?? list[0])?.id ?? null);
  };

  return (
    <div class="floor-picker">
      <label class="block-select">
        <span class="sr-only">{t.buildingPicker}</span>
        <select
          value={buildingId}
          onChange={(e) => pickBuilding((e.currentTarget as HTMLSelectElement).value)}
        >
          <option value="">{t.overview}</option>
          {index.dataset.sites.map((s) => (
            <optgroup key={s.id} label={s.name}>
              {s.buildings.map((bid) => {
                const b = index.buildings.get(bid);
                return b ? (
                  <option key={bid} value={bid}>
                    {b.name}
                  </option>
                ) : null;
              })}
            </optgroup>
          ))}
        </select>
      </label>
      {floors.length > 1 && (
        <div class="floors-seg" role="group" aria-label={t.floorPicker}>
          {floors.map((f) => (
            <button
              key={f.id}
              type="button"
              aria-pressed={f.id === floorId}
              aria-label={f.label}
              class={f.id === floorId ? 'on' : ''}
              onClick={() => onPick(f.id)}
            >
              {t.floorShort(f.level, f.kind === 'roof')}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
