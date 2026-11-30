// Sites → buildings → floors, as text (the checklist-first principle, P5).
import type { Dataset } from '../core/dataset/index';
import { strings as t } from './strings.es';

export function CampusList({ dataset: d }: { dataset: Dataset }) {
  return (
    <div class="campus">
      <h3>{t.campusTitle}</h3>
      {d.sites.map((s) => (
        <div key={s.id} class="site">
          <h4>{s.name}</h4>
          <ul>
            {d.buildings
              .filter((b) => b.siteId === s.id)
              .map((b) => (
                <li key={b.id}>
                  <strong>{b.name}</strong>
                  {b.letter === null && <span class="tag">{t.noLetter}</span>}
                  <span class="floors">
                    {d.floors
                      .filter((f) => f.buildingId === b.id)
                      .map((f) => f.label)
                      .join(' · ')}
                  </span>
                </li>
              ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
