import { describe, expect, it } from 'vitest';
import { connectorAccessible, deriveEdgeAccessible } from '../../src/core/dataset/index';
import { buildAdjacency, nodesReaching, reachableFrom } from '../../src/core/graph/index';
import { normalizeCode, normalizeText, splitCode } from '../../src/core/search/index';
import type { GraphEdge } from '../../src/core/dataset/index';

describe('reglas derivadas (D-07)', () => {
  it('accesibilidad de aristas', () => {
    expect(deriveEdgeAccessible({}, 8)).toBe(true);
    expect(deriveEdgeAccessible({ steps: 1 }, 8)).toBe(false);
    expect(deriveEdgeAccessible({ slopePct: 9 }, 8)).toBe(false);
    expect(deriveEdgeAccessible({ kind: 'crossing', curbRamps: false }, 8)).toBe(false);
    expect(deriveEdgeAccessible({ kind: 'crossing', curbRamps: null }, 8)).toBe(true);
    expect(deriveEdgeAccessible({ steps: 2, accessible: true }, 8)).toBe(true);
  });
  it('accesibilidad de conectores', () => {
    expect(connectorAccessible({ kind: 'elevator' })).toBe(true);
    expect(connectorAccessible({ kind: 'ramp' })).toBe(true);
    expect(connectorAccessible({ kind: 'stairs' })).toBe(false);
    expect(connectorAccessible({ kind: 'elevator', outOfService: true })).toBe(false);
  });
});

describe('core/graph · alcanzabilidad por modo', () => {
  const e = (a: string, b: string, accessible = true, oneway = false): GraphEdge => ({
    a,
    b,
    kind: 'walk',
    lengthM: 1,
    steps: 0,
    slopePct: 0,
    accessible,
    oneway,
    outdoor: false,
    covered: true,
  });
  const edges = [e('a', 'b'), e('b', 'c', false), e('c', 'd', true, true)];
  it('excluye aristas no accesibles al construir', () => {
    expect([...reachableFrom(buildAdjacency(edges, 'standard'), ['a'])].sort()).toEqual([
      'a',
      'b',
      'c',
      'd',
    ]);
    expect([...reachableFrom(buildAdjacency(edges, 'accessible'), ['a'])].sort()).toEqual([
      'a',
      'b',
    ]);
  });
  it('respeta oneway', () => {
    expect(reachableFrom(buildAdjacency(edges, 'standard'), ['d']).has('c')).toBe(false);
    expect(nodesReaching(edges, 'standard', 'd').has('a')).toBe(true);
  });
});

describe('core/search · normalización', () => {
  it('códigos', () => {
    expect(normalizeCode('a-204')).toBe('A204');
    expect(normalizeCode('A 204')).toBe('A204');
    expect(splitCode('A1204')).toEqual({ letter: 'A', level: 12, room: '04' });
    expect(splitCode('A204B')).toBeNull();
  });
  it('texto sin tildes', () => {
    expect(normalizeText('Laboratorio de Química')).toBe('laboratorio de quimica');
  });
});
