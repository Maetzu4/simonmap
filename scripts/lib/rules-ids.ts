// ID, code and naming rules: E002, E003, E012, E015–E020.
import { ROOM_CODE_RE, normalizeText, splitCode } from '../../src/core/search/index';
import type { Context } from './context';
import type { IssueList } from './issues';

const SEG = '[a-z0-9-]+';
const re = (s: string): RegExp => new RegExp(`^${s}$`);
const esc = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function checkIds(ctx: Context, issues: IssueList): void {
  for (const [id, files] of ctx.declarations) {
    if (files.length > 1)
      issues.add('E002', files[1] as string, `ID duplicado "${id}" (también en ${files[0]}).`);
  }

  for (const n of ctx.bundle.exterior.data.nodes) {
    if (!re('ext\\.n[0-9]+').test(n.id))
      issues.add('E003', ctx.bundle.exterior.path, `Nodo exterior "${n.id}" debe ser ext.n###.`);
  }
  if (!ctx.bundle.campus.data.sites.every((s) => re(SEG).test(s))) {
    issues.add('E003', ctx.bundle.campus.path, 'IDs de sede con formato inválido.');
  }

  for (const site of ctx.bundle.sites) {
    const sid = site.data.id;
    const folder = site.path.split('/').at(-2);
    if (sid !== folder || !re(SEG).test(sid))
      issues.add('E003', site.path, `La sede "${sid}" no coincide con su carpeta "${folder}".`);
    for (const l of site.data.links) {
      if (!re(`${esc(sid)}\\.lk-${SEG}`).test(l.id))
        issues.add('E003', site.path, `Pasarela "${l.id}" debe ser ${sid}.lk-{slug}.`);
    }
    for (const b of site.buildings) {
      const bd = b.data;
      const bfolder = b.path.split('/').at(-2);
      if (bd.id !== `${sid}.${bfolder}`)
        issues.add('E003', b.path, `El bloque "${bd.id}" debería ser "${sid}.${bfolder}".`);
      for (const f of bd.floors) {
        const expected = f.kind === 'roof' ? `${bd.id}.az` : `${bd.id}.p${f.level}`;
        if (f.id !== expected)
          issues.add(
            'E003',
            b.path,
            `El piso "${f.id}" debería ser "${expected}" (p{level} o az).`,
          );
      }
      for (const c of bd.connectors) {
        const pre = { elevator: 'elv', stairs: 'stx', ramp: 'rmp' }[c.kind];
        if (!re(`${esc(bd.id)}\\.${pre}[0-9]+`).test(c.id))
          issues.add('E003', b.path, `Conector "${c.id}" debe ser ${bd.id}.${pre}#.`);
      }
      for (const f of b.floors) {
        const fid = f.data.id;
        const fname = f.path
          .split('/')
          .at(-1)
          ?.replace(/\.json$/, '');
        if (fid !== `${bd.id}.${fname}`)
          issues.add(
            'E003',
            f.path,
            `El piso "${fid}" no corresponde al archivo (${bd.id}.${fname}).`,
          );
        if (!bd.floors.some((x) => x.id === fid))
          issues.add('E003', f.path, `El piso "${fid}" no está en building.floors[].`);
        const p = esc(fid);
        for (const n of f.data.nodes)
          if (!re(`${p}\\.n[0-9]+`).test(n.id))
            issues.add('E003', f.path, `Nodo "${n.id}" debe ser ${fid}.n###.`);
        for (const x of f.data.pois)
          if (!re(`${p}\\.poi-${SEG}`).test(x.id))
            issues.add('E003', f.path, `POI "${x.id}" debe ser ${fid}.poi-{slug}.`);
        for (const a of f.data.areas)
          if (!re(`${p}\\.ar-${SEG}`).test(a.id))
            issues.add('E003', f.path, `Área "${a.id}" debe ser ${fid}.ar-{slug}.`);
      }
    }
  }

  checkLettersAndCodes(ctx, issues);
}

function checkLettersAndCodes(ctx: Context, issues: IssueList): void {
  const letters = new Map<string, string>();
  for (const { building } of ctx.buildings.values()) {
    const l = building.data.letter;
    if (l === null) continue;
    const prev = letters.get(l);
    if (prev) issues.add('E015', building.path, `La letra "${l}" ya la usa ${prev}.`);
    else letters.set(l, building.data.id);
  }

  const codes = new Map<string, string>();
  const namesBySite = new Map<string, Map<string, number>>();
  const uniqueCats = new Set(
    ctx.bundle.config.data.categories.filter((c) => c.uniquePerSite).map((c) => c.id),
  );
  const uniqueSeen = new Map<string, string>();

  for (const { poi, file, site, building, floor } of ctx.pois) {
    const key = normalizeText(poi.name);
    const siteNames = namesBySite.get(site.data.id) ?? new Map<string, number>();
    siteNames.set(key, (siteNames.get(key) ?? 0) + 1);
    namesBySite.set(site.data.id, siteNames);

    if (uniqueCats.has(poi.category)) {
      const k = `${site.data.id}|${poi.category}`;
      const prev = uniqueSeen.get(k);
      if (prev)
        issues.add(
          'E012',
          file,
          `Categoría "${poi.category}" es única por sede y ya existe ${prev}.`,
        );
      else uniqueSeen.set(k, poi.id);
    }

    if (poi.code === null) continue;
    if (building.data.letter === null) {
      issues.add(
        'E020',
        file,
        `POI "${poi.id}" tiene code "${poi.code}" pero ${building.data.id} no tiene letra.`,
      );
      continue;
    }
    if (!ROOM_CODE_RE.test(poi.code)) {
      issues.add(
        'E016',
        file,
        `Código "${poi.code}" inválido: letra + piso (1–2 dígitos) + salón (2 dígitos).`,
      );
      continue;
    }
    const parsed = splitCode(poi.code);
    if (parsed && (parsed.letter !== building.data.letter || parsed.level !== floor?.level)) {
      issues.add(
        'E017',
        file,
        `Código "${poi.code}" no coincide con bloque ${building.data.letter} / piso ${floor?.level ?? '?'}.`,
      );
    }
    const prev = codes.get(poi.code);
    if (prev) issues.add('E018', file, `Código "${poi.code}" repetido (ya en ${prev}).`);
    else codes.set(poi.code, poi.id);
  }

  for (const { poi, file, site } of ctx.pois) {
    if (poi.code !== null) continue;
    if ((namesBySite.get(site.data.id)?.get(normalizeText(poi.name)) ?? 0) > 1) {
      issues.add(
        'E019',
        file,
        `El nombre "${poi.name}" (sin código) se repite en ${site.data.name}.`,
      );
    }
  }
}
