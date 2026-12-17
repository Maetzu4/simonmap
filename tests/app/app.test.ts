// app/: persisted preferences and the controller wiring of "Usar mi ubicación" (F6).
import { signal } from '@preact/signals';
import { describe, expect, it } from 'vitest';
import { siteToGeo, type RouteMode, type SearchResult } from '../../src/core/index';
import { createController } from '../../src/app/controller';
import {
  DEFAULT_PREFS,
  loadPrefs,
  PREFS_KEY,
  safeStorage,
  savePrefs,
  type StorageLike,
} from '../../src/app/prefs';
import { readUrlParams } from '../../src/app/url-params';
import { simulatedLocationSource } from '../../src/location/index';
import type { ConsoleState, LocateView, PlanView, SheetSnap, ThemePref } from '../../src/ui/types';
import { runtimeOf } from '../helpers/runtime';

const SITES = ['site:s1', 'site:s2'];

function memory(initial: Record<string, string> = {}): StorageLike & { data: typeof initial } {
  const data = { ...initial };
  return {
    data,
    getItem: (k) => data[k] ?? null,
    setItem: (k, v) => {
      data[k] = v;
    },
  };
}

describe('preferencias persistentes', () => {
  it('sin almacenamiento o con basura → valores por defecto', () => {
    expect(loadPrefs(null, SITES)).toEqual(DEFAULT_PREFS);
    expect(loadPrefs(memory({ [PREFS_KEY]: '{no es json' }), SITES)).toEqual(DEFAULT_PREFS);
    expect(
      loadPrefs(memory({ [PREFS_KEY]: '{"mode":"volar","theme":7,"site":"site:s9"}' }), SITES),
    ).toEqual(DEFAULT_PREFS);
  });

  it('ida y vuelta: modo accesible, tema oscuro y última sede', () => {
    const s = memory();
    expect(savePrefs(s, { mode: 'accessible', theme: 'dark', site: 'site:s2' })).toBe(true);
    expect(loadPrefs(s, SITES)).toEqual({ mode: 'accessible', theme: 'dark', site: 'site:s2' });
  });

  it('un almacenamiento que lanza (marco aislado, modo privado) no rompe la app', () => {
    const throwing: StorageLike = {
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => {
        throw new Error('QuotaExceeded');
      },
    };
    expect(loadPrefs(throwing, SITES)).toEqual(DEFAULT_PREFS);
    expect(savePrefs(throwing, DEFAULT_PREFS)).toBe(false);
    expect(
      safeStorage(() => {
        throw new Error('SecurityError');
      }),
    ).toBeNull();
  });
});

describe('contrato de URL', () => {
  it('gps=0 apaga la ubicación; por defecto está disponible', () => {
    expect(readUrlParams('', '').gps).toBe(true);
    expect(readUrlParams('?gps=0', '').gps).toBe(false);
    expect(readUrlParams('', '#gps=0').gps).toBe(false);
  });
});

function freshState(): ConsoleState {
  return {
    query: signal(''),
    destination: signal<SearchResult | null>(null),
    origin: signal('site:s1'),
    mode: signal<RouteMode>('standard'),
    when: signal('2026-11-30T15:00'),
    plan: signal<PlanView | null>(null),
    activeLeg: signal(0),
    sheet: signal<SheetSnap>('peek'),
    theme: signal<ThemePref>('auto'),
    announce: signal(''),
    locate: signal<LocateView>({ status: 'idle' }),
    insetTop: signal(0),
    insetBottom: signal(0),
  };
}

describe('controlador · Usar mi ubicación', () => {
  const { index } = runtimeOf();
  const NOW = Date.parse('2026-12-17T15:00:00-05:00');
  const [lat, lon] = siteToGeo([240, 31], index.dataset.campus.origin);

  it('fija el origen en el nodo exterior, lo anuncia y recalcula la ruta', async () => {
    const state = freshState();
    const sim = simulatedLocationSource([{ lat, lon, accuracyM: 6, timestamp: NOW - 500 }]);
    const ctl = createController(index.dataset, state, null, { location: sim, now: () => NOW });
    expect(ctl.canLocate).toBe(true);
    state.destination.value = ctl.search('B301').results[0] ?? null;
    ctl.planCurrent();
    expect(state.announce.value).toMatch(/^Ruta lista hacia/);
    await ctl.locate();
    expect(state.origin.value).toBe('ext.n015');
    expect(state.locate.value).toMatchObject({ status: 'ok', nodeId: 'ext.n015' });
    expect(state.announce.value).toMatch(/Portería de la Sede 2/);
    const plan = state.plan.value;
    expect(plan?.ok && plan.fromLabel).toMatch(/Mi ubicación/);
  });

  it('sin permiso: estado de error en español y el origen no cambia', async () => {
    const state = freshState();
    const ctl = createController(index.dataset, state, null, {
      location: simulatedLocationSource([], 'denied'),
      now: () => NOW,
    });
    await ctl.locate();
    expect(state.locate.value).toEqual({ status: 'error', reason: 'denied' });
    expect(state.origin.value).toBe('site:s1');
    expect(state.announce.value).toMatch(/permiso de ubicación/);
  });

  it('con gps=0 o sin Geolocation no se ofrece el botón', () => {
    const ctl = createController(index.dataset, freshState(), null, {
      location: null,
      now: () => NOW,
    });
    expect(ctl.canLocate).toBe(false);
  });

  it('la ruta en modo accesible anuncia la asistencia con el destino completo', () => {
    const state = freshState();
    const ctl = createController(index.dataset, state, null, { location: null, now: () => NOW });
    state.mode.value = 'accessible';
    state.destination.value = ctl.search('C301').results[0] ?? null;
    ctl.planCurrent();
    expect(state.announce.value).toMatch(/Sede 1 · Bloque C · Piso 3 · Salón C301/);
  });
});
