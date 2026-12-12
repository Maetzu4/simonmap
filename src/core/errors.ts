// Explicit error types (REGLAS_DESARROLLO.md §2). Never `throw "texto"`.

/** The dataset JSON does not have the expected shape or version. */
export class DatasetLoadError extends Error {
  override readonly name = 'DatasetLoadError';
}

/** A node, POI or other ID does not exist in the dataset. */
export class UnknownId extends Error {
  override readonly name = 'UnknownId';
  constructor(readonly id: string) {
    super(`ID desconocido: ${id}`);
  }
}

/** No path exists between two nodes in the requested mode. */
export class RouteNotFound extends Error {
  override readonly name = 'RouteNotFound';
  constructor(
    readonly from: string,
    readonly to: string,
    readonly mode: string,
  ) {
    super(`Sin ruta ${mode} de ${from} a ${to}`);
  }
}

/** A query matches several destinations and the caller asked for exactly one. */
export class AmbiguousQuery extends Error {
  override readonly name = 'AmbiguousQuery';
  constructor(
    readonly query: string,
    readonly candidates: string[],
  ) {
    super(`La consulta "${query}" es ambigua (${candidates.length} candidatos)`);
  }
}
