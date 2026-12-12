// Query parser for the official nomenclature [Block letter][Floor][Room] (ARQUITECTURA.md §9.2).
// Strict format (D-11): the last two digits are always the room; 1–2 digits of floor before them.
import { normalizeCode, normalizeText } from './normalize';

export type ParsedQuery =
  | { kind: 'room'; code: string; letter: string; level: number; room: string }
  | { kind: 'floor'; letter: string; level: number }
  | { kind: 'block'; letter: string }
  | { kind: 'roomAnyBlock'; level: number; room: string }
  | { kind: 'text'; text: string }
  | { kind: 'empty' };

export function parseQuery(raw: string): ParsedQuery {
  const code = normalizeCode(raw);
  if (!code) return { kind: 'empty' };
  let m = /^([A-Z])(\d{1,2})(\d{2})$/.exec(code);
  if (m)
    return {
      kind: 'room',
      code,
      letter: m[1] as string,
      level: Number(m[2]),
      room: m[3] as string,
    };
  m = /^([A-Z])(\d{1,2})$/.exec(code);
  if (m) return { kind: 'floor', letter: m[1] as string, level: Number(m[2]) };
  m = /^([A-Z])$/.exec(code);
  if (m) return { kind: 'block', letter: m[1] as string };
  m = /^(\d{1,2})(\d{2})$/.exec(code);
  if (m) return { kind: 'roomAnyBlock', level: Number(m[1]), room: m[2] as string };
  const text = normalizeText(raw);
  return text ? { kind: 'text', text } : { kind: 'empty' };
}
