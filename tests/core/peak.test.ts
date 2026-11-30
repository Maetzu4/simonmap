// Peak windows with a fixed clock (REGLAS_DESARROLLO.md §6, core/routing).
import { describe, expect, it } from 'vitest';
import { fixedClock } from '../../src/core/clock';
import { isPeak } from '../../src/core/routing/index';
import { realBundle } from '../helpers/bundle';

const peak = realBundle().config.data.peak;
// Bogotá is UTC−5 all year. 2026-11-30 is a Monday.
const at = (isoLocal: string): boolean => isPeak(peak, fixedClock(Date.parse(`${isoLocal}-05:00`)));

describe('franjas pico (D-12)', () => {
  it.each([
    ['lunes 07:54 fuera', '2026-11-30T07:54:00', false],
    ['lunes 07:55 dentro', '2026-11-30T07:55:00', true],
    ['lunes 08:10 dentro', '2026-11-30T08:10:00', true],
    ['lunes 08:11 fuera', '2026-11-30T08:11:00', false],
    ['viernes 18:05 dentro', '2026-12-04T18:05:00', true],
    ['sábado 12:05 dentro', '2026-12-05T12:05:00', true],
    ['sábado 14:00 fuera', '2026-12-05T14:00:00', false],
    ['domingo 10:00 fuera', '2026-12-06T10:00:00', false],
  ])('%s', (_label, iso, expected) => {
    expect(at(iso)).toBe(expected);
  });
});
