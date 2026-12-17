// Search over POIs, floors and blocks (ARQUITECTURA.md §9). Pure: index and origin are injected.
// Ranking: exact code > code prefix > exact name/alias > prefix > partial tokens.
// Tie-break: same site as the known origin > shorter distance > alphabetical.
import type { CompiledPoi } from '../dataset/compiled-types';
import type { DatasetIndex } from '../dataset/indexes';
import { normalizeText } from './normalize';
import { parseQuery, type ParsedQuery } from './parse';

export type MatchKind =
  'code-exact' | 'floor' | 'building' | 'code-prefix' | 'name-exact' | 'name-prefix' | 'token';

export const MATCH_SCORE: Record<MatchKind, number> = {
  'code-exact': 100,
  floor: 90,
  building: 90,
  'code-prefix': 80,
  'name-exact': 70,
  'name-prefix': 60,
  token: 40,
};

export interface SearchResult {
  kind: 'poi' | 'floor' | 'building';
  id: string;
  title: string;
  /** Full hierarchy: "Sede 1 · Bloque A · Piso 2". */
  path: string;
  siteId: string;
  match: MatchKind;
  score: number;
  /** Building results: its floors, ascending. */
  floors?: { id: string; label: string }[];
}

export interface SearchOptions {
  originSiteId?: string;
  origin?: { x: number; y: number };
  limit?: number;
}

export interface SearchResponse {
  query: string;
  parsed: ParsedQuery;
  results: SearchResult[];
  /** Spanish message for codes with valid format but no match ("No encontramos A299"). */
  message?: string;
}

export function search(
  index: DatasetIndex,
  query: string,
  opts: SearchOptions = {},
): SearchResponse {
  const parsed = parseQuery(query);
  const out: SearchResult[] = [];
  let message: string | undefined;
  const poi = (p: CompiledPoi, match: MatchKind): SearchResult => ({
    kind: 'poi',
    id: p.id,
    title: p.code && !p.name.includes(p.code) ? `${p.name} (${p.code})` : p.name,
    path: p.path,
    siteId: p.siteId,
    match,
    score: MATCH_SCORE[match],
  });
  const floor = (buildingId: string, level: number): SearchResult | null => {
    const f = index.floorByLevel.get(`${buildingId}#${level}`);
    const b = index.buildings.get(buildingId);
    const s = b ? index.sites.get(b.siteId) : undefined;
    if (!f || !b || !s) return null;
    return {
      kind: 'floor',
      id: f.id,
      title: `${b.name} · ${f.label}`,
      path: `${s.name} · ${b.name} · ${f.label}`,
      siteId: s.id,
      match: 'floor',
      score: MATCH_SCORE.floor,
    };
  };
  const building = (buildingId: string, match: MatchKind): SearchResult | null => {
    const r = buildingResult(index, buildingId);
    return r ? { ...r, match, score: MATCH_SCORE[match] } : null;
  };
  const push = (r: SearchResult | null): void => {
    if (r && !out.some((x) => x.id === r.id)) out.push(r);
  };

  switch (parsed.kind) {
    case 'room': {
      const hit = index.poisByCode.get(parsed.code);
      if (hit) push(poi(hit, 'code-exact'));
      else {
        const b = index.buildingsByLetter.get(parsed.letter);
        message = `No encontramos ${parsed.code}.`;
        if (b) push(floor(b.id, parsed.level) ?? building(b.id, 'building'));
      }
      break;
    }
    case 'floor': {
      const b = index.buildingsByLetter.get(parsed.letter);
      if (!b) {
        message = `No existe el bloque ${parsed.letter}.`;
        break;
      }
      const f = floor(b.id, parsed.level);
      if (f) push(f);
      else {
        message = `${b.name} no tiene Piso ${parsed.level}.`;
        push(building(b.id, 'building'));
      }
      const prefix = `${parsed.letter}${parsed.level}`;
      for (const p of index.dataset.pois) {
        if (p.code && p.code.startsWith(prefix) && p.code.length === prefix.length + 2)
          push(poi(p, 'code-prefix'));
      }
      break;
    }
    case 'block': {
      const b = index.buildingsByLetter.get(parsed.letter);
      if (b) push(building(b.id, 'building'));
      else textSearch(index, normalizeText(query), push, poi);
      break;
    }
    case 'roomAnyBlock': {
      const suffix = `${parsed.level}${parsed.room}`;
      for (const p of index.dataset.pois) {
        if (p.code && p.code.slice(1) === suffix) push(poi(p, 'code-exact'));
      }
      if (out.length === 0) message = `Ningún bloque tiene el salón ${suffix}.`;
      break;
    }
    case 'text':
      textSearch(index, parsed.text, push, poi);
      break;
    case 'empty':
      break;
  }

  const ranked = rank(index, out, opts, normalizeText(query));
  return {
    query,
    parsed,
    results: ranked.slice(0, opts.limit ?? 20),
    ...(message ? { message } : {}),
  };
}

function textSearch(
  index: DatasetIndex,
  q: string,
  push: (r: SearchResult | null) => void,
  poi: (p: CompiledPoi, m: MatchKind) => SearchResult,
): void {
  if (!q) return;
  const tokens = q.split(' ');
  const scored: [CompiledPoi, MatchKind][] = [];
  for (const entry of index.dataset.search) {
    const p = index.pois.get(entry.poiId);
    if (!p) continue;
    let best: MatchKind | null = null;
    for (const key of entry.keys) {
      if (key === q) best = 'name-exact';
      else if (key.startsWith(q) && best !== 'name-exact') best = 'name-prefix';
      else if (!best) {
        if (tokensMatch(tokens, key.split(' '))) best = 'token';
      }
    }
    if (best) scored.push([p, best]);
  }
  for (const b of index.dataset.buildings) {
    const name = normalizeText(b.name);
    if (name === q || name.startsWith(q)) {
      const r = buildingResult(index, b.id);
      const match: MatchKind = name === q ? 'name-exact' : 'name-prefix';
      if (r) push({ ...r, match, score: MATCH_SCORE[match] });
    }
  }
  for (const [p, m] of scored) push(poi(p, m));
}

function buildingResult(index: DatasetIndex, id: string): SearchResult | null {
  const b = index.buildings.get(id);
  const s = b ? index.sites.get(b.siteId) : undefined;
  if (!b || !s) return null;
  const floors = (index.floorsByBuilding.get(b.id) ?? []).map((f) => ({
    id: f.id,
    label: f.label,
  }));
  return {
    kind: 'building',
    id: b.id,
    title: b.name,
    path: `${s.name} · ${b.name}`,
    siteId: s.id,
    match: 'building',
    score: MATCH_SCORE.building,
    floors,
  };
}

function rank(
  index: DatasetIndex,
  list: SearchResult[],
  opts: SearchOptions,
  q: string,
): SearchResult[] {
  // Within one match class, the place whose own name is the query beats one reached through an
  // alias or a longer name ("teatro" → Teatro before Camerinos del Teatro; QA F7).
  const ownName = (r: SearchResult): number => (normalizeText(r.title) === q ? 0 : 1);
  const distanceOf = (r: SearchResult): number => {
    if (!opts.origin) return 0;
    const p = r.kind === 'poi' ? index.pois.get(r.id) : undefined;
    const n = p ? index.nodes.get(p.node) : undefined;
    return n ? Math.hypot(n.x - opts.origin.x, n.y - opts.origin.y) : Infinity;
  };
  return [...list].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    const own = ownName(a) - ownName(b);
    if (own !== 0) return own;
    if (opts.originSiteId) {
      const sa = a.siteId === opts.originSiteId ? 0 : 1;
      const sb = b.siteId === opts.originSiteId ? 0 : 1;
      if (sa !== sb) return sa - sb;
    }
    const d = distanceOf(a) - distanceOf(b);
    if (d !== 0 && Number.isFinite(d)) return d;
    return a.title.localeCompare(b.title, 'es');
  });
}

/** Every query token is the prefix of a different word of the key. */
function tokensMatch(tokens: string[], words: string[]): boolean {
  const used = new Set<number>();
  return tokens.every((t) => {
    const i = words.findIndex((w, k) => !used.has(k) && w.startsWith(t));
    if (i < 0) return false;
    used.add(i);
    return true;
  });
}
