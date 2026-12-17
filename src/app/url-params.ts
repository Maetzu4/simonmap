// URL contract v1 (ARQUITECTURA.md §11.1). F0 reads only what the minimal screen needs.
// Hash fallback for hosts that drop the query string; query wins over hash. Claude artifacts only
// pass a plain #name, so this contract applies to the pwa target and WebViews (ARQUITECTURA §13.3).

export interface UrlParams {
  embed: boolean;
  dev: boolean;
  /** False with `gps=0`: location is switched off completely (§11.1). */
  gps: boolean;
  /** `gps=sim`: a simulated walk between the sites replaces the GPS (desktop tests, D-39). */
  gpsSim: boolean;
}

export function readUrlParams(search: string, hash: string): UrlParams {
  const fromHash = new URLSearchParams(hash.replace(/^#/, ''));
  const fromQuery = new URLSearchParams(search);
  const get = (k: string): string | null => fromQuery.get(k) ?? fromHash.get(k);
  const embed = get('embed') === '1';
  const dev = !embed && (get('dev') === '1' || get('dev') === 'true');
  const gps = get('gps');
  return { embed, dev, gps: gps !== '0', gpsSim: gps === 'sim' };
}
