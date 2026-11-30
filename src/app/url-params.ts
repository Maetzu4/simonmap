// URL contract v1 (ARQUITECTURA.md §11.1). F0 reads only what the minimal screen needs.
// Hash fallback: Qwestar's iframe may not forward the query string; query wins over hash.

export interface UrlParams {
  embed: boolean;
  dev: boolean;
}

export function readUrlParams(search: string, hash: string): UrlParams {
  const fromHash = new URLSearchParams(hash.replace(/^#/, ''));
  const fromQuery = new URLSearchParams(search);
  const get = (k: string): string | null => fromQuery.get(k) ?? fromHash.get(k);
  const embed = get('embed') === '1';
  const dev = !embed && (get('dev') === '1' || get('dev') === 'true');
  return { embed, dev };
}
