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

export interface LocationSource {
  /** One reading. Rejects with LocationReadError. */
  read(timeoutMs: number): Promise<GeoReading>;
}

/** The subset of the Geolocation API we use (injectable so tests need no browser). */
export interface GeolocationLike {
  getCurrentPosition(
    ok: (p: {
      coords: { latitude: number; longitude: number; accuracy: number };
      timestamp: number;
    }) => void,
    fail: (e: { code: number }) => void,
    opts?: { enableHighAccuracy?: boolean; timeout?: number; maximumAge?: number },
  ): void;
}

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
            (p) =>
              resolve({
                lat: p.coords.latitude,
                lon: p.coords.longitude,
                accuracyM: p.coords.accuracy,
                timestamp: p.timestamp,
              }),
            (e) => reject(new LocationReadError(failureOf(e.code))),
            { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 10_000 },
          );
        } catch {
          // Some hosts throw synchronously when the permission policy blocks geolocation.
          reject(new LocationReadError('denied'));
        }
      });
    },
  };
}

/**
 * Simulated source: hands out the given readings in order (the last one repeats), or always
 * fails with `failure`. Used by tests and to try the flow on a desktop.
 */
export function simulatedLocationSource(
  readings: GeoReading[],
  failure: ReadFailure | null = null,
): LocationSource & { reads: number } {
  const src = {
    reads: 0,
    read(): Promise<GeoReading> {
      src.reads++;
      if (failure) return Promise.reject(new LocationReadError(failure));
      const r = readings[Math.min(src.reads - 1, readings.length - 1)];
      return r ? Promise.resolve(r) : Promise.reject(new LocationReadError('unavailable'));
    },
  };
  return src;
}
