// State of the mapping tool (ARQUITECTURA §12): the floor being edited (base = published
// source, work = draft), the editing mode, the selection, the plan image and its calibration,
// and the derived checks and wfPatch. DOM-free: the canvas tool and the panel drive it.
import { batch, computed, signal } from '@preact/signals';
import { buildingToSite, siteToBuilding } from '../core/index';
import type {
  Affine,
  CalibrationPoint,
  CompiledBuilding,
  Dataset,
  FloorFile,
  NodeKind,
  Vec2,
} from '../core/index';
import { calibrationStatus, fitImageToBox, boxOf, planSrc } from './model/calibration';
import * as d from './model/draft';
import { buildPatch, externallyLinked } from './model/export';
import { checkDraft } from './model/geometry';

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

const UNDO_MAX = 100;

export class MappingSession {
  readonly floorId = signal<string | null>(null);
  readonly base = signal<FloorFile | null>(null);
  readonly work = signal<FloorFile | null>(null);
  readonly mode = signal<Mode>('select');
  readonly selection = signal<Selection>(null);
  readonly edgeFrom = signal<string | null>(null);
  readonly areaPts = signal<Vec2[]>([]);
  readonly newKind = signal<NodeKind>('path');
  readonly areaKind = signal<AreaKind>('room');
  /** Slug of the next area (`{floorId}.ar-{slug}`); empty = automatic `zona-N`. */
  readonly areaSlug = signal('');
  readonly chain = signal(true);
  readonly magnet = signal(true);
  readonly image = signal<PlanImage | null>(null);
  readonly display = signal<Affine | null>(null);
  readonly calibPoints = signal<CalibrationPoint[]>([]);
  readonly planSrc = signal<string | null>(null);
  readonly planOpacity = signal(0.55);
  readonly author = signal('');
  readonly note = signal('');
  readonly guides = signal<{ x: number | null; y: number | null }>({ x: null, y: null });
  /** Bumps on every saved change (autosave). */
  readonly revision = signal(0);
  readonly canUndo = signal(false);
  building: CompiledBuilding | null = null;
  footprint: Vec2[] = [];
  private linked = new Set<string>();
  private undoStack: FloorFile[] = [];

  readonly calib = computed(() => calibrationStatus(this.calibPoints.value));
  readonly check = computed(() => {
    const w = this.work.value;
    return w ? checkDraft(w, this.footprint, this.linked) : null;
  });
  readonly patch = computed(() => {
    const base = this.base.value;
    const work = this.work.value;
    const id = this.floorId.value;
    if (!base || !work || !id) return null;
    return buildPatch({
      floorId: id,
      base,
      work,
      baseDatasetVersion: this.ds.meta.datasetVersion,
      author: this.author.value,
      note: this.note.value,
    });
  });

  constructor(
    readonly ds: Dataset,
    private readonly sources: ReadonlyMap<string, FloorFile>,
  ) {}

  /** Opens a floor (null = none), optionally restoring a stored draft. */
  open(floorId: string | null, draft: DraftState | null = null): void {
    const base = floorId ? (this.sources.get(floorId) ?? null) : null;
    const fl = floorId ? this.ds.floors.find((f) => f.id === floorId) : undefined;
    this.building = fl ? (this.ds.buildings.find((b) => b.id === fl.buildingId) ?? null) : null;
    this.footprint = this.building?.footprint ?? [];
    this.linked = floorId ? externallyLinked(this.ds, floorId) : new Set();
    this.undoStack = [];
    batch(() => {
      this.floorId.value = base ? floorId : null;
      this.base.value = base;
      this.work.value = draft?.work ?? base;
      this.calibPoints.value = draft?.calibPoints ?? base?.plan?.calibration.points ?? [];
      this.planSrc.value = draft?.planSrc ?? base?.plan?.src ?? null;
      this.author.value = draft?.author ?? this.author.peek();
      this.note.value = draft?.note ?? '';
      this.selection.value = null;
      this.edgeFrom.value = null;
      this.areaPts.value = [];
      this.image.value = null;
      this.display.value = null;
      this.canUndo.value = false;
    });
  }

  // ── Frames ────────────────────────────────────────────────────────────────
  toBuilding(wx: number, wy: number): Vec2 {
    return this.building ? siteToBuilding([wx, wy], this.building.transform) : [wx, wy];
  }

  toSite(p: Vec2): Vec2 {
    return this.building ? buildingToSite(p, this.building.transform) : p;
  }

  // ── Edits with undo ───────────────────────────────────────────────────────
  /** Snapshot for undo before a multi-step edit (a drag). */
  checkpoint(): void {
    const w = this.work.peek();
    if (!w) return;
    this.undoStack.push(w);
    if (this.undoStack.length > UNDO_MAX) this.undoStack.shift();
    this.canUndo.value = true;
  }

  /** Replaces the draft. `undoable` = take a snapshot first; `live` = no autosave yet. */
  set(next: FloorFile, undoable = true, live = false): void {
    if (next === this.work.peek()) return;
    if (undoable) this.checkpoint();
    this.work.value = next;
    if (!live) this.revision.value++;
  }

  edit(fn: (f: FloorFile) => FloorFile): void {
    const w = this.work.peek();
    if (w) this.set(fn(w));
  }

  undo(): void {
    const prev = this.undoStack.pop();
    if (!prev) return;
    batch(() => {
      this.work.value = prev;
      this.canUndo.value = this.undoStack.length > 0;
      this.selection.value = null;
      this.revision.value++;
    });
  }

  /** Discards the draft: back to the published floor. */
  reset(): void {
    const id = this.floorId.peek();
    this.open(id);
    this.revision.value++;
  }

  // ── Graph ─────────────────────────────────────────────────────────────────
  createNode(at: Vec2): string | null {
    const w = this.work.peek();
    const id = this.floorId.peek();
    const base = this.base.peek();
    if (!w || !id || !base) return null;
    const nid = d.nextNodeId(id, base.nodes, w.nodes);
    let next = d.addNode(w, { id: nid, kind: this.newKind.peek(), at });
    const prev = this.selection.peek();
    if (this.chain.peek() && prev?.kind === 'node') next = d.addEdge(next, prev.id, nid);
    this.set(next);
    this.selection.value = { kind: 'node', id: nid };
    return nid;
  }

  /** Joins two nodes, or selects their edge when it already exists. */
  connect(a: string, b: string): void {
    const w = this.work.peek();
    if (!w || a === b) return;
    if (!d.findEdge(w, a, b)) this.set(d.addEdge(w, a, b));
    this.selection.value = { kind: 'edge', a, b };
  }

  deleteSelection(): void {
    const s = this.selection.peek();
    if (!s) return;
    if (s.kind === 'node') this.edit((f) => d.removeNode(f, s.id));
    else if (s.kind === 'edge') this.edit((f) => d.removeEdge(f, s.a, s.b));
    else if (s.kind === 'area') this.edit((f) => d.removeArea(f, s.id));
    else this.removeCalibPoint(s.index);
    this.selection.value = null;
  }

  // ── Areas ─────────────────────────────────────────────────────────────────
  autoSlug(): string {
    return d.autoAreaSlug(this.floorId.peek() ?? '', this.work.peek()?.areas ?? []);
  }

  /** Closes the polygon being drawn. Returns an error key, or null when the area was added. */
  closeArea(): 'few' | 'slug' | 'taken' | null {
    const pts = this.areaPts.peek();
    const id = this.floorId.peek();
    const w = this.work.peek();
    if (!id || !w || pts.length < 3) return 'few';
    const slug = this.areaSlug.peek().trim() || this.autoSlug();
    if (!d.SLUG_RE.test(slug)) return 'slug';
    const aid = d.areaId(id, slug);
    if (w.areas.some((a) => a.id === aid)) return 'taken';
    this.set(d.addArea(w, { id: aid, kind: this.areaKind.peek(), polygon: pts }));
    batch(() => {
      this.areaPts.value = [];
      this.areaSlug.value = '';
      this.selection.value = { kind: 'area', id: aid };
    });
    return null;
  }

  // ── Plan and calibration ──────────────────────────────────────────────────
  setImage(img: PlanImage): void {
    const cal = this.calib.peek().calibration;
    batch(() => {
      this.image.value = img;
      this.display.value =
        cal?.toBuilding ?? fitImageToBox(img.width, img.height, boxOf(this.footprint));
      // The placeholder is practice only: it never becomes the floor's plan.
      this.planSrc.value = img.placeholder ? null : planSrc(this.floorId.peek() ?? '', img.name);
    });
    this.syncPlan();
  }

  setCalibPoints(points: CalibrationPoint[]): void {
    this.calibPoints.value = points;
    const cal = this.calib.peek().calibration;
    if (cal && this.image.peek()) this.display.value = cal.toBuilding;
    this.syncPlan();
    this.revision.value++;
  }

  removeCalibPoint(i: number): void {
    this.setCalibPoints(this.calibPoints.peek().filter((_, k) => k !== i));
  }

  /** The draft's plan follows a valid calibration of a real plan; otherwise the base plan. */
  private syncPlan(): void {
    const w = this.work.peek();
    const base = this.base.peek();
    if (!w || !base) return;
    const src = this.planSrc.peek();
    const ok = this.calib.peek().calibration !== null;
    const plan = src && ok ? { src, calibration: { points: this.calibPoints.peek() } } : base.plan;
    if (JSON.stringify(plan) !== JSON.stringify(w.plan)) this.set(d.setPlan(w, plan), false);
  }
}
