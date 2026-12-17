// location/: optional GPS with an injectable provider (ARQUITECTURA §10, REGLAS §6).
import { describe, expect, it } from 'vitest';
import { siteToGeo } from '../../src/core/index';
import {
  browserLocationSource,
  DEFAULT_RULES,
  failureOf,
  locateOnCampus,
  simulatedLocationSource,
  snapReading,
  type GeoReading,
  type GeolocationLike,
} from '../../src/location/index';
import { runtimeOf } from '../helpers/runtime';

const { index } = runtimeOf();
const origin = index.dataset.campus.origin;
const NOW = Date.parse('2026-12-17T15:00:00-05:00');

/** A reading at SITE metres (x, y), taken `ageMs` ago. */
function reading(x: number, y: number, accuracyM = 8, ageMs = 1000): GeoReading {
  const [lat, lon] = siteToGeo([x, y], origin);
  return { lat, lon, accuracyM, timestamp: NOW - ageMs };
}

describe('LocationSource del navegador', () => {
  const fake = (behave: 'ok' | number | 'throw'): GeolocationLike => ({
    getCurrentPosition(ok, fail) {
      if (behave === 'throw') throw new Error('blocked by permissions policy');
      if (behave === 'ok') ok({ coords: { latitude: 1, longitude: 2, accuracy: 9 }, timestamp: 5 });
      else fail({ code: behave });
    },
  });

  it('traduce los códigos de error del navegador', () => {
    expect([failureOf(1), failureOf(2), failureOf(3)]).toEqual([
      'denied',
      'unavailable',
      'timeout',
    ]);
  });

  it('lectura correcta, permiso denegado, sin GPS y bloqueo del host', async () => {
    await expect(browserLocationSource(fake('ok')).read(1000)).resolves.toEqual({
      lat: 1,
      lon: 2,
      accuracyM: 9,
      timestamp: 5,
    });
    await expect(browserLocationSource(fake(1)).read(1000)).rejects.toMatchObject({
      reason: 'denied',
    });
    await expect(browserLocationSource(undefined).read(1000)).rejects.toMatchObject({
      reason: 'unsupported',
    });
    await expect(browserLocationSource(fake('throw')).read(1000)).rejects.toMatchObject({
      reason: 'denied',
    });
  });
});

describe('snap al grafo exterior', () => {
  it('lleva la lectura al nodo exterior más cercano y decide la sede con margen', () => {
    const r = snapReading(index, reading(112, 31), NOW);
    expect(r).toMatchObject({ ok: true, nodeId: 'ext.n002', siteId: 's1' });
    if (r.ok) expect(r.distanceM).toBeLessThan(4);
  });

  it('cerca del borde de la sede no decide la sede (§10.2) pero sí el nodo', () => {
    const r = snapReading(index, reading(199, 31, 10), NOW);
    expect(r).toMatchObject({ ok: true, nodeId: 'ext.n004', siteId: null });
  });

  it('descarta lecturas antiguas, imprecisas o lejos del campus', () => {
    expect(snapReading(index, reading(112, 31, 8, 60_000), NOW)).toEqual({
      ok: false,
      reason: 'stale',
    });
    expect(snapReading(index, reading(112, 31, 500), NOW)).toEqual({
      ok: false,
      reason: 'imprecise',
    });
    expect(snapReading(index, reading(2000, 2000), NOW)).toEqual({ ok: false, reason: 'far' });
  });
});

describe('locateOnCampus con proveedor inyectado', () => {
  it('una sola lectura bajo acción explícita, nunca lanza', async () => {
    const sim = simulatedLocationSource([reading(328, 60)]);
    const r = await locateOnCampus(sim, index, () => NOW);
    expect(r).toMatchObject({ ok: true, nodeId: 'ext.n016', siteId: 's2' });
    expect(sim.reads).toBe(1);
  });

  it('degrada limpio: sin permiso (como dentro de un artefacto) o sin GPS', async () => {
    const denied = simulatedLocationSource([], 'denied');
    expect(await locateOnCampus(denied, index, () => NOW)).toEqual({ ok: false, reason: 'denied' });
    expect(await locateOnCampus(browserLocationSource(undefined), index, () => NOW)).toEqual({
      ok: false,
      reason: 'unsupported',
    });
    expect(DEFAULT_RULES.timeoutMs).toBeGreaterThan(0);
  });
});
