// The Renderer interface (ARQUITECTURA §3, REGLAS §1.4): the small API the UI uses to talk to
// the map engine. The Canvas 2D implementation lives in renderer.ts; a WebGL one (plan B)
// would implement the same interface.
import type { Itinerary } from '../core/index';
import type { Palette } from './layers/palette';
import type { RenderStats } from './loop';

export type TiltMode = 'iso' | '2d';

export type RendererEvent =
  | { type: 'view'; floorId: string | null; isDefault: boolean; tilt: TiltMode }
  | { type: 'tap'; floorId: string | null; areaId: string | null; poiId: string | null };

export interface Renderer {
  readonly floorId: string | null;
  readonly stats: RenderStats;
  /** Shows a floor (null = outdoor overview of every site) in its default view. */
  showFloor(floorId: string | null, animate?: boolean): void;
  setRoute(itinerary: Itinerary | null, destPoiId?: string | null): void;
  /** Frames leg `index` of the route and switches to its floor (§7.5, `walk` preset). */
  setActiveStep(index: number): void;
  setHighlight(poiId: string | null): void;
  setTiltMode(mode: TiltMode): void;
  /** Zoom step around the center (the on-screen +/− buttons; same as the keys). */
  zoomBy(direction: 1 | -1): void;
  resetView(): void;
  setPalette(p: Palette): void;
  setShowNodes(on: boolean): void;
  refreshStats(): RenderStats;
  on(listener: (e: RendererEvent) => void): () => void;
  destroy(): void;
}
