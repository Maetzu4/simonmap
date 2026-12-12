// Leg ("tramo") model of the checklist (ARQUITECTURA.md §8.4).

export type LegKind =
  'walk' | 'vertical' | 'link' | 'exit' | 'outdoor' | 'cross' | 'enter' | 'arrive' | 'assist';

export type Turn = 'left' | 'right' | 'straight' | 'back';

export interface Leg {
  kind: LegKind;
  /** Spanish instruction, ready to read aloud (P5). */
  text: string;
  /** Nodes visited, in order (first = where the leg starts). */
  nodeIds: string[];
  siteId: string | null;
  buildingId: string | null;
  floorId: string | null;
  /** Vertical legs: floor reached. */
  toFloorId?: string;
  /** SITE metres: [minX, minY, maxX, maxY], for the camera (§7.5). */
  bbox: [number, number, number, number];
  distanceM: number;
  durationSec: number;
  turn?: Turn;
  steps?: { count: number; direction: 'up' | 'down' | 'level' };
  /** Short warnings shown with the leg (peak elevator, unverified curb ramp…). */
  notices: string[];
  /** Assist legs: the alert that must stay visible (REGLAS §5.6). */
  alert?: { title: string; destination: string };
}

export interface Itinerary {
  legs: Leg[];
  totalSec: number;
  totalM: number;
  /** Full destination label: "Sede 1 · Bloque A · Piso 2 · Salón A204". */
  destination: string;
  reachedDestination: boolean;
}
