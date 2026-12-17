// LocationSource (ARQUITECTURA §10.2): where readings come from. Two implementations: the real
// GPS (browser Geolocation API) and a simulated one for tests and the desktop. Nothing here asks
// for permission by itself: `read()` only runs after an explicit user action (REGLAS §5.5).

export interface GeoReading {
  lat: number;
  lon: number;
  /** Radius of the 68 % confidence circle, in metres. */
  accuracyM: number;
  /** Epoch milliseconds of the fix (may be older than "now" if the browser cached it). */
  timestamp: number;
}

/** Why a reading could not be obtained. The UI maps each code to a Spanish message. */
export type ReadFailure = 'unsupported' | 'denied' | 'unavailable' | 'timeout';

export class LocationReadError extends Error {
  constructor(readonly reason: ReadFailure) {
    super(`Ubicación no disponible: ${reason}`);
    this.name = 'LocationReadError';
  }
}

/** Callbacks of a continuous watch (F7, D-39). */
export interface WatchHandlers {
  reading(r: GeoReading): void;
  /** `denied` and `unsupported` are final; `timeout` and `unavailable` may recover. */
  failure(reason: ReadFailure): void;
}

export interface LocationSource {
  /** One reading. Rejects with LocationReadError. */
  read(timeoutMs: number): Promise<GeoReading>;
  /**
   * Continuous readings (`watchPosition`) until the returned function is called. Never throws;
   * the returned function is idempotent and nothing is delivered after it runs.
   */
  watch(handlers: WatchHandlers, timeoutMs: number): () => void;
}

type PositionLike = {
  coords: { latitude: number; longitude: number; accuracy: number };
  timestamp: number;
};
type PositionOpts = { enableHighAccuracy?: boolean; timeout?: number; maximumAge?: number };

/** The subset of the Geolocation API we use (injectable so tests need no browser). */
export interface GeolocationLike {
  getCurrentPosition(
    ok: (p: PositionLike) => void,
    fail: (e: { code: number }) => void,
    opts?: PositionOpts,
  ): void;
  watchPosition?(
    ok: (p: PositionLike) => void,
    fail: (e: { code: number }) => void,
    opts?: PositionOpts,
  ): number;
  clearWatch?(id: number): void;
}

const toReading = (p: PositionLike): GeoReading => ({
  lat: p.coords.latitude,
  lon: p.coords.longitude,
  accuracyM: p.coords.accuracy,
  timestamp: p.timestamp,
});

/** GeolocationPositionError codes → our reasons (1 denied, 2 unavailable, 3 timeout). */
export function failureOf(code: number): ReadFailure {
  if (code === 1) return 'denied';
  if (code === 3) return 'timeout';
  return 'unavailable';
}

/**
 * Real GPS. `geo` is `navigator.geolocation` (undefined when the browser has none). Inside a
 * sandboxed frame such as a Claude artifact the browser answers "denied" (ARQUITECTURA §13.3).
 */
export function browserLocationSource(geo: GeolocationLike | undefined): LocationSource {
  return {
    read(timeoutMs) {
      if (!geo) return Promise.reject(new LocationReadError('unsupported'));
      return new Promise<GeoReading>((resolve, reject) => {
        try {
          geo.getCurrentPosition(
            (p) => resolve(toReading(p)),
            (e) => reject(new LocationReadError(failureOf(e.code))),
            { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 10_000 },
          );
        } catch {
          // Some hosts throw synchronously when the permission policy blocks geolocation.
          reject(new LocationReadError('denied'));
        }
      });
    },
    watch(h, timeoutMs) {
      let live = true;
      let id: number | null = null;
      const stop = (): void => {
        if (!live) return;
        live = false;
        if (id !== null) geo?.clearWatch?.(id);
      };
      if (!geo?.watchPosition) {
        h.failure('unsupported');
        return stop;
      }
      try {
        id = geo.watchPosition(
          (p) => {
            if (live) h.reading(toReading(p));
          },
          (e) => {
            if (live) h.failure(failureOf(e.code));
          },
          { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 5_000 },
        );
      } catch {
        live = false;
        h.failure('denied');
      }
      return stop;
    },
  };
}
