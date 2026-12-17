// The Renderer interface (ARQUITECTURA §3, REGLAS §1.4): the small API the UI uses to talk to
// the map engine. The Canvas 2D implementation lives in renderer.ts; a WebGL one (plan B)
// would implement the same interface.
import type { Itinerary } from '../core/index';
import type { Insets } from './camera/ops';
import type { Palette } from './layers/palette';
import type { RenderStats } from './loop';
import type { MapTool } from './tool';

export type TiltMode = 'iso' | '2d';

export type RendererEvent =
  | { type: 'view'; floorId: string | null; isDefault: boolean; tilt: TiltMode }
  | { type: 'tap'; floorId: string | null; areaId: string | null; poiId: string | null }
  /** The route preview moved on to leg `index` (the checklist follows it). */
  | { type: 'step'; index: number }
  /** The route preview started or stopped (by itself at the end, or by a touch). */
  | { type: 'preview'; playing: boolean };

/** The user's position (D-39): SITE metres on the ground and the accuracy radius. */
export interface UserMark {
  x: number;
  y: number;
  accuracyM: number;
  /** No fresh fix for a while: drawn grey. */
  stale: boolean;
}

export interface RendererOptions {
  /** Contents of assets/urban/basemap.json (parsed defensively; omit for no basemap). */
  basemap?: unknown;
}

export interface Renderer {
  readonly floorId: string | null;
  readonly stats: RenderStats;
  /** Shows a floor (null = outdoor overview of every site) in its default view. */
  showFloor(floorId: string | null, animate?: boolean): void;
  setRoute(itinerary: Itinerary | null, destPoiId?: string | null): void;
  /** Frames leg `index` of the route with the preset of its kind (§7.5). */
  setActiveStep(index: number): void;
  /**
   * Continuous preview of the route from leg `from` (default: the active one): every leg plays
   * its preset and the next one follows, emitting `step`. Any touch, wheel or key stops it.
   */
  playRoute(from?: number): void;
  stopRoute(): void;
  readonly previewing: boolean;
  setHighlight(poiId: string | null): void;
  /** Shows (or hides, with null) the user's position with its accuracy halo. Never moves the camera. */
  setUserLocation(mark: UserMark | null): void;
  /** Brings a ground point (SITE metres) into view, keeping floor, tilt and at most the zoom. */
  reveal(x: number, y: number, radiusM: number): void;
  setTiltMode(mode: TiltMode): void;
  /** Zoom step around the center (the on-screen +/− buttons; same as the keys). */
  zoomBy(direction: 1 | -1): void;
  resetView(): void;
  /**
   * Screen margins covered by floating UI (search bar, bottom sheet): framing and the default
   * view keep their boxes inside the rest of the canvas. A default view is re-framed.
   */
  setInsets(insets: Insets): void;
  setPalette(p: Palette): void;
  setShowNodes(on: boolean): void;
  /** Mapping mode (§12): top-down 2D view with North up; rotation and 2D/3D are locked. */
  setMappingMode(on: boolean): void;
  /** Installs an editor tool (dev/) that owns pointers and draws over the plan. */
  setTool(tool: MapTool | null): void;
  /** Requests a frame (a tool changed what it draws). */
  invalidate(): void;
  refreshStats(): RenderStats;
  on(listener: (e: RendererEvent) => void): () => void;
  destroy(): void;
}
