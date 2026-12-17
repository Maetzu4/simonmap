// Vocabulary of the mapping tool (ARQUITECTURA §12): editing modes, the selection, the plan
// image and what a stored draft restores. Split from session.ts (F7) so the session class only
// holds state and edits.
import type { CalibrationPoint, FloorFile } from '../core/index';

export type AreaKind = FloorFile['areas'][number]['kind'];

export type Mode = 'select' | 'node' | 'edge' | 'area' | 'calib';

export type Selection =
  | { kind: 'node'; id: string }
  | { kind: 'edge'; a: string; b: string }
  | { kind: 'area'; id: string }
  | { kind: 'calib'; index: number }
  | null;

export interface PlanImage {
  source: CanvasImageSource;
  width: number;
  height: number;
  name: string;
  /** Generated from the floor's areas (practice, never exported as setPlan). */
  placeholder: boolean;
  blob?: Blob;
}

/** What a stored draft restores (storage.ts persists it in IndexedDB). */
export interface DraftState {
  work: FloorFile;
  calibPoints: CalibrationPoint[];
  planSrc: string | null;
  author: string;
  note: string;
}
