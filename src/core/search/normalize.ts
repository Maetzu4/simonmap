// Text normalization for search (ARQUITECTURA.md §9.1).

/** Lowercase, without accents, single spaces. Used for names and aliases. */
export function normalizeText(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9ñ]+/g, ' ')
    .trim();
}

/** Uppercase, without accents, spaces, hyphens or dots. "a-204" → "A204". */
export function normalizeCode(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/[\s\-.]+/g, '');
}

/** Official room code: block letter + floor (1–2 digits) + room (2 digits). D-11. */
export const ROOM_CODE_RE = /^[A-Z][0-9]{1,2}[0-9]{2}$/;

export interface ParsedCode {
  letter: string;
  level: number;
  room: string;
}

/** Splits a stored, valid code. The last two digits are always the room. */
export function splitCode(code: string): ParsedCode | null {
  if (!ROOM_CODE_RE.test(code)) return null;
  return { letter: code[0] as string, level: Number(code.slice(1, -2)), room: code.slice(-2) };
}
