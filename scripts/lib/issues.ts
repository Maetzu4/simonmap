// Validator issues (ESQUEMA_DATOS.md §9).

export type IssueCode =
  | 'E001'
  | 'E002'
  | 'E003'
  | 'E004'
  | 'E005'
  | 'E006'
  | 'E007'
  | 'E008'
  | 'E009'
  | 'E010'
  | 'E011'
  | 'E012'
  | 'E013'
  | 'E014'
  | 'E015'
  | 'E016'
  | 'E017'
  | 'E018'
  | 'E019'
  | 'E020'
  | 'W001'
  | 'W003'
  | 'W004'
  | 'W005'
  | 'W006'
  | 'W007'
  | 'W008'
  | 'W009';

export interface Issue {
  code: IssueCode;
  file: string;
  message: string;
}

export const isError = (i: Issue): boolean => i.code.startsWith('E');

export class IssueList {
  readonly items: Issue[] = [];
  add(code: IssueCode, file: string, message: string): void {
    this.items.push({ code, file, message });
  }
  get errors(): Issue[] {
    return this.items.filter(isError);
  }
  get warnings(): Issue[] {
    return this.items.filter((i) => !isError(i));
  }
}

export const RULE_TITLES: Record<IssueCode, string> = {
  E001: 'El archivo no cumple su JSON Schema',
  E002: 'ID duplicado en todo el campus',
  E003: 'ID con formato inválido o que no corresponde a su archivo o ubicación',
  E004: 'Referencia a un ID inexistente',
  E005: 'Arista interior que une nodos de pisos distintos',
  E006: 'Conector con dos paradas en el mismo piso o en orden no ascendente',
  E007: 'Pasarela que une nodos del mismo bloque',
  E008: 'Calibración con menos de 3 puntos o puntos colineales',
  E009: 'Piso no alcanzable en modo accesible y el bloque no tiene assistance',
  E010: 'assistance.node no es alcanzable en modo accesible desde ninguna entrada',
  E011: 'POI no alcanzable en modo estándar desde el defaultOrigin de ninguna sede',
  E012: 'Más de un POI de una categoría uniquePerSite en la misma sede',
  E013: 'floors[] sin orden ascendente de elevation, o level duplicado',
  E014: 'Cruce sin el campo crossing',
  E015: 'letter repetida entre bloques',
  E016: 'code con formato inválido',
  E017: 'code no coincide con la letter del bloque o el level del piso',
  E018: 'code repetido en todo el campus',
  E019: 'POI sin code cuyo name se repite en la misma sede',
  E020: 'POI con code en un bloque con letter: null',
  W001: 'Nodo huérfano (sin aristas)',
  W003: 'Cruce con curbRamps: null (no verificado)',
  W004: 'Calibración con error residual > 0,5 m',
  W005: 'Pendiente > maxSlopePct en una arista marcada accessible: true',
  W006: 'Piso con plan: null y sin areas',
  W007: 'Coordenada fuera del footprint del bloque',
  W008: 'Arista con steps > 0 cuyos extremos tienen el mismo dz',
  W009: 'Arista con diferencia de dz sin steps ni slopePct',
};
