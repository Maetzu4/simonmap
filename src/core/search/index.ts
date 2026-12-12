// Search module public API (ARQUITECTURA.md §9): normalization, strict code parser, ranking.
export { normalizeText, normalizeCode, splitCode, ROOM_CODE_RE } from './normalize';
export type { ParsedCode } from './normalize';
export { parseQuery } from './parse';
export type { ParsedQuery } from './parse';
export { search, MATCH_SCORE } from './search';
export type { MatchKind, SearchOptions, SearchResponse, SearchResult } from './search';
