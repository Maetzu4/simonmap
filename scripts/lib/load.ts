// Reads data/ into a SourceBundle and checks every file against its JSON Schema (E001).
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import type {
  BuildingBundle,
  BuildingFile,
  CampusFile,
  ConfigFile,
  ExteriorFile,
  FloorFile,
  SiteBundle,
  SiteFile,
  SourceBundle,
} from '../../src/core/dataset/index';
import type { IssueList } from './issues';
import { checkSchema, type SchemaName } from './schema-check';

export interface LoadResult {
  bundle: SourceBundle | null;
  /** Number of data files read. */
  fileCount: number;
}

export function loadSourceBundle(root: string, issues: IssueList): LoadResult {
  const dataDir = join(root, 'data');
  let fileCount = 0;
  const rel = (p: string): string => relative(root, p).split('\\').join('/');

  function read<T>(path: string, schema: SchemaName): T | null {
    const file = rel(path);
    if (!existsSync(path)) {
      issues.add('E004', file, 'El archivo no existe.');
      return null;
    }
    fileCount++;
    let json: unknown;
    try {
      json = JSON.parse(readFileSync(path, 'utf8'));
    } catch (e) {
      issues.add('E001', file, `JSON inválido: ${(e as Error).message}`);
      return null;
    }
    return checkSchema(schema, json, file, issues) ? (json as T) : null;
  }

  const config = read<ConfigFile>(join(dataDir, 'config.json'), 'config');
  const campus = read<CampusFile>(join(dataDir, 'campus.json'), 'campus');
  const exterior = read<ExteriorFile>(join(dataDir, 'exterior.json'), 'exterior');
  if (campus) checkBasemap(root, campus, read, issues);

  const sites: SiteBundle[] = [];
  const siteIds = campus?.sites ?? [];
  for (const s of siteIds) {
    const sitePath = join(dataDir, 'sites', s, 'site.json');
    const site = read<SiteFile>(sitePath, 'site');
    if (!site) continue;
    const buildings: BuildingBundle[] = [];
    for (const bid of site.buildings) {
      const folder = bid.split('.').slice(1).join('.');
      const bdir = join(dataDir, 'sites', s, 'buildings', folder);
      const bpath = join(bdir, 'building.json');
      const building = read<BuildingFile>(bpath, 'building');
      if (!building) continue;
      const floors: BuildingBundle['floors'] = [];
      const fdir = join(bdir, 'floors');
      const files = existsSync(fdir) ? readdirSync(fdir).filter((f) => f.endsWith('.json')) : [];
      for (const ref of building.floors) {
        const name = `${ref.id.split('.').pop() ?? ''}.json`;
        if (!files.includes(name)) {
          issues.add('E004', rel(bpath), `El piso ${ref.id} no tiene archivo floors/${name}.`);
        }
      }
      for (const f of files.sort()) {
        const fpath = join(fdir, f);
        const floor = read<FloorFile>(fpath, 'floor');
        if (floor) floors.push({ path: rel(fpath), data: floor });
      }
      buildings.push({ path: rel(bpath), data: building, floors });
    }
    sites.push({ path: rel(sitePath), data: site, buildings });
  }

  if (!config || !campus || !exterior) return { bundle: null, fileCount };
  return {
    bundle: {
      config: { path: rel(join(dataDir, 'config.json')), data: config },
      campus: { path: rel(join(dataDir, 'campus.json')), data: campus },
      exterior: { path: rel(join(dataDir, 'exterior.json')), data: exterior },
      sites,
    },
    fileCount,
  };
}

interface BasemapDoc {
  features: { properties: { kind: string; id?: string } }[];
}

/**
 * The urban basemap (assets/, not part of dataset.json) is read by the app as is: checked
 * against basemap.schema.json (E001), and its site outlines must name sites of campus.json
 * (E004). ARQUITECTURA §7.3, layer 1.
 */
function checkBasemap(
  root: string,
  campus: CampusFile,
  read: <T>(path: string, schema: SchemaName) => T | null,
  issues: IssueList,
): void {
  const doc = read<BasemapDoc>(join(root, campus.basemap), 'basemap');
  if (!doc) return;
  const known = new Set(campus.sites);
  for (const f of doc.features) {
    const id = f.properties.id;
    if (f.properties.kind === 'site' && id && !known.has(id))
      issues.add('E004', campus.basemap, `El contorno de sede «${id}» no está en campus.json.`);
  }
}
