// core/search — REGLAS_DESARROLLO.md §6 and the table of ARQUITECTURA.md §9.2.
import { describe, expect, it } from 'vitest';
import { parseQuery, search } from '../../src/core/index';
import { runtimeOf } from '../helpers/runtime';

const { index } = runtimeOf();
const ids = (q: string, opts = {}): string[] => search(index, q, opts).results.map((r) => r.id);

describe('parser de nomenclatura (§9.2)', () => {
  it.each([
    ['A204', { kind: 'room', letter: 'A', level: 2, room: '04' }],
    ['B404', { kind: 'room', letter: 'B', level: 4, room: '04' }],
    ['A1204', { kind: 'room', letter: 'A', level: 12, room: '04' }],
    ['A2', { kind: 'floor', letter: 'A', level: 2 }],
    ['A', { kind: 'block', letter: 'A' }],
    ['204', { kind: 'roomAnyBlock', level: 2, room: '04' }],
  ])('%s', (q, expected) => {
    expect(parseQuery(q)).toMatchObject(expected);
  });

  it('normaliza guiones, espacios y minúsculas', () => {
    for (const q of ['a-204', 'A 204', 'a204', 'A.204'])
      expect(ids(q)).toEqual(['s1.a.p2.poi-a204']);
  });
});

describe('tabla de §9.2 sobre el dataset', () => {
  it('A204 y B404 → salón exacto, resultado único', () => {
    expect(ids('A204')).toEqual(['s1.a.p2.poi-a204']);
    expect(ids('B404')).toEqual(['s2.b.p4.poi-b404']);
  });

  it('A1204 → piso 12 (no existe): mensaje y ayuda con el bloque', () => {
    const r = search(index, 'A1204');
    expect(r.message).toBe('No encontramos A1204.');
    expect(r.results[0]).toMatchObject({ kind: 'building', id: 's1.a' });
  });

  it('A2 → abre el piso 2 del Bloque A (vista de piso)', () => {
    const r = search(index, 'A2');
    expect(r.results[0]).toMatchObject({
      kind: 'floor',
      id: 's1.a.p2',
      path: 'Sede 1 · Bloque A · Piso 2',
    });
  });

  it('A → el bloque con sus pisos', () => {
    const r = search(index, 'A');
    expect(r.results[0]?.kind).toBe('building');
    expect(r.results[0]?.floors?.map((f) => f.label)).toEqual([
      'Piso 1',
      'Piso 2',
      'Piso 3',
      'Azotea',
    ]);
  });

  it('204 → un candidato por cada bloque que lo tenga', () => {
    expect(ids('204').sort()).toEqual(['s1.a.p2.poi-a204', 's1.c.p2.poi-c204', 's2.b.p2.poi-b204']);
  });

  it('A299 (formato válido, inexistente) → "No encontramos A299" + abre el piso 2 del Bloque A', () => {
    const r = search(index, 'A299');
    expect(r.message).toBe('No encontramos A299.');
    expect(r.results).toHaveLength(1);
    expect(r.results[0]).toMatchObject({ kind: 'floor', id: 's1.a.p2' });
  });
});

describe('búsqueda por nombre', () => {
  it('ignora tildes', () => {
    expect(ids('quimica')).toEqual(['s2.b.p3.poi-b301']);
    expect(ids('Laboratorio de QUÍMICA')).toEqual(['s2.b.p3.poi-b301']);
  });

  it('alias y prefijos', () => {
    expect(ids('biblio')).toEqual(['s2.b.p1.poi-biblioteca']);
    expect(ids('bienes')[0]).toBe('s1.c.p1.poi-bienestar');
  });

  it('nombres repetidos entre sedes: ambas, primero la sede de origen', () => {
    expect(ids('sala de profesores', { originSiteId: 's1' })).toEqual([
      's1.a.p1.poi-sala-profesores',
      's2.b.p2.poi-sala-profesores',
    ]);
    expect(ids('sala de profesores', { originSiteId: 's2' })[0]).toBe(
      's2.b.p2.poi-sala-profesores',
    );
  });

  it('uniquePerSite: como máximo una sala de profesores por sede', () => {
    const r = search(index, 'sala de profesores').results;
    expect(new Set(r.map((x) => x.siteId)).size).toBe(r.length);
  });

  it('bloques sin letra se encuentran por nombre y no participan del parser', () => {
    expect(ids('coliseo')).toContain('s2.coliseo.p1.poi-coliseo');
    expect(index.buildingsByLetter.has('K')).toBe(false);
    expect(search(index, 'K1').message).toBe('No existe el bloque K.');
  });

  it('cada resultado muestra la ruta jerárquica completa', () => {
    for (const r of search(index, 'salon').results) expect(r.path).toMatch(/^Sede \d · .+ · .+/);
  });

  it('ranking: código exacto > prefijo de código', () => {
    const r = search(index, 'A2').results;
    expect(r[0]?.match).toBe('floor');
    expect(r.slice(1).every((x) => x.match === 'code-prefix')).toBe(true);
  });

  it('desempate por distancia al origen', () => {
    const near = search(index, 'salon', { origin: { x: 290, y: 30 } }).results[0];
    expect(near?.siteId).toBe('s2');
  });
});
