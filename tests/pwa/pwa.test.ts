// pwa/: safe registration (pwa target only) and the generated manifest and service worker.
import { describe, expect, it, vi } from 'vitest';
import {
  buildManifest,
  buildServiceWorker,
  CACHE_PREFIX,
  registerServiceWorker,
  type SwEnv,
} from '../../src/pwa/index';
import { snapFor } from '../../src/ui/bottom-sheet';

const env = (over: Partial<SwEnv> = {}): SwEnv & { calls: string[] } => {
  const calls: string[] = [];
  return {
    target: 'pwa',
    embed: false,
    isSecureContext: true,
    container: {
      register: vi.fn((url: string) => {
        calls.push(url);
        return Promise.resolve({});
      }),
    },
    ...over,
    calls,
  };
};

describe('registro del service worker', () => {
  it('el destino single nunca lo registra', async () => {
    const e = env({ target: 'single' });
    expect(await registerServiceWorker(e)).toBe('skipped-target');
    expect(e.container?.register).not.toHaveBeenCalled();
  });

  it('embed, contexto inseguro o sin soporte → no registra y no falla', async () => {
    expect(await registerServiceWorker(env({ embed: true }))).toBe('skipped-embed');
    expect(await registerServiceWorker(env({ isSecureContext: false }))).toBe('insecure');
    expect(await registerServiceWorker(env({ container: undefined }))).toBe('unsupported');
    const failing = env({ container: { register: () => Promise.reject(new Error('x')) } });
    expect(await registerServiceWorker(failing)).toBe('failed');
  });

  it('pwa en contexto seguro: registra ./sw.js con alcance ./', async () => {
    const e = env();
    expect(await registerServiceWorker(e)).toBe('registered');
    expect(e.container?.register).toHaveBeenCalledWith('./sw.js', { scope: './' });
  });
});

describe('manifest y sw.js generados', () => {
  it('manifest instalable: standalone, start_url e íconos 192/512 y maskable', () => {
    const m = buildManifest({
      name: 'SimónMap',
      shortName: 'SimónMap',
      description: 'x',
      themeColor: '#c8001f',
      backgroundColor: '#fff',
    }) as { display: string; start_url: string; icons: { sizes: string; purpose: string }[] };
    expect(m.display).toBe('standalone');
    expect(m.start_url).toBe('./');
    expect(m.icons.map((i) => i.sizes)).toEqual(
      expect.arrayContaining(['any', '192x192', '512x512']),
    );
    expect(m.icons.some((i) => i.purpose === 'maskable')).toBe(true);
  });

  it('sw.js precarga todo con caché versionada y no activa a mitad de ruta', () => {
    const sw = buildServiceWorker({ version: '0.7.0-abc', files: ['./assets/index-1.js'] });
    expect(sw).toContain(JSON.stringify(`${CACHE_PREFIX}0.7.0-abc`));
    expect(sw).toContain('"./assets/index-1.js"');
    expect(sw).toContain('"./index.html"');
    expect(sw).not.toContain('skipWaiting');
    expect(() => new Function(sw)).not.toThrow();
  });
});

describe('hoja inferior', () => {
  it('al soltar, se ajusta a la altura más cercana', () => {
    expect(snapFor(120, 852)).toBe('peek');
    expect(snapFor(400, 852)).toBe('half');
    expect(snapFor(700, 852)).toBe('full');
  });
});
