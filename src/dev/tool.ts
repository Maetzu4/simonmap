// The mapping tool on the canvas (ARQUITECTURA §12 · 3): select and drag nodes with the magnet,
// create nodes (chained), join with Shift+click or the "Unir" mode, draw areas, and place
// calibration points. Pixel tolerances are turned into metres with the current zoom.
import { pointInPolygon } from '../core/index';
import type { Vec2 } from '../core/index';
import type { MapTool, ToolPointer, ToolView } from '../engine/index';
import { drawMapping } from './draw';
import { calibrationPoint, uvOf } from './model/calibration';
import * as d from './model/draft';
import { nearestEdge, nearestNode, nearestVertex, snapPoint } from './model/geometry';
import type { MappingSession } from './session';
import { devStrings as t } from './strings.es';

const HIT_PX = 16;
const SNAP_PX = 10;
const DRAG_SLOP_PX = 4;

type Drag =
  | { kind: 'node'; id: string; x0: number; y0: number; moved: boolean; prev: string | null }
  | { kind: 'vertex'; areaId: string; index: number; x0: number; y0: number; moved: boolean };

export interface MappingTool extends MapTool {
  /** Last zoom seen while drawing (CSS px per metre). */
  readonly pxPerM: number;
}

export function createMappingTool(s: MappingSession, say: (msg: string) => void): MappingTool {
  let pxPerM = 8;
  let drag: Drag | null = null;
  const tol = (px: number): number => px / pxPerM;

  function snapCandidates(exceptNode: string | null, withAreas: boolean): Vec2[] {
    const w = s.work.peek();
    if (!w) return [];
    const pts: Vec2[] = w.nodes.filter((n) => n.id !== exceptNode).map((n) => n.at);
    if (withAreas) {
      pts.push(...s.footprint);
      for (const a of w.areas) pts.push(...a.polygon);
      pts.push(...s.areaPts.peek());
    }
    return pts;
  }

  function snapped(p: Vec2, exceptNode: string | null, withAreas = false): Vec2 {
    if (!s.magnet.peek()) {
      s.guides.value = { x: null, y: null };
      return d.roundVec(p);
    }
    const r = snapPoint(p, snapCandidates(exceptNode, withAreas), tol(SNAP_PX));
    s.guides.value = { x: r.guideX, y: r.guideY };
    return d.roundVec(r.at);
  }

  function selectedNode(): string | null {
    const sel = s.selection.peek();
    return sel?.kind === 'node' ? sel.id : null;
  }

  return {
    get pxPerM() {
      return pxPerM;
    },

    pointerDown(p: ToolPointer): boolean {
      const w = s.work.peek();
      if (!w) return false;
      const b = s.toBuilding(p.wx, p.wy);
      const mode = s.mode.peek();
      const hit = nearestNode(w.nodes, b, tol(HIT_PX));
      const prev = selectedNode();
      // Shift+click: join the selected node with the clicked one, in any mode.
      if (p.shift && hit && prev && prev !== hit.id) {
        s.connect(prev, hit.id);
        return true;
      }
      if (hit && (mode === 'select' || mode === 'node')) {
        s.selection.value = { kind: 'node', id: hit.id };
        drag = { kind: 'node', id: hit.id, x0: p.x, y0: p.y, moved: false, prev };
        return true;
      }
      const sel = s.selection.peek();
      if (sel?.kind === 'area' && (mode === 'select' || mode === 'area')) {
        const area = w.areas.find((a) => a.id === sel.id);
        const i = area ? nearestVertex(area.polygon, b, tol(HIT_PX)) : -1;
        if (area && i >= 0) {
          drag = { kind: 'vertex', areaId: area.id, index: i, x0: p.x, y0: p.y, moved: false };
          return true;
        }
      }
      return false;
    },

    pointerMove(p: ToolPointer): void {
      if (!drag) return;
      if (!drag.moved && Math.hypot(p.x - drag.x0, p.y - drag.y0) < DRAG_SLOP_PX) return;
      const w = s.work.peek();
      if (!w) return;
      if (!drag.moved) s.checkpoint();
      drag.moved = true;
      const b = s.toBuilding(p.wx, p.wy);
      if (drag.kind === 'node') {
        s.set(d.updateNode(w, drag.id, { at: snapped(b, drag.id) }), false, true);
      } else {
        const area = w.areas.find((a) => a.id === (drag as { areaId: string }).areaId);
        if (!area) return;
        const poly = area.polygon.slice();
        poly[drag.index] = snapped(b, null, true);
        s.set(d.updateArea(w, area.id, { polygon: poly }), false, true);
      }
    },

    pointerUp(): void {
      const g = drag;
      drag = null;
      s.guides.value = { x: null, y: null };
      if (!g) return;
      if (g.moved) {
        s.revision.value++;
        return;
      }
      // A still press on a node in "Nodo" mode with chaining joins it to the previous one.
      if (g.kind === 'node' && s.mode.peek() === 'node' && s.chain.peek() && g.prev) {
        if (g.prev !== g.id) s.connect(g.prev, g.id);
        s.selection.value = { kind: 'node', id: g.id };
      }
    },

    tap(p: ToolPointer): boolean {
      const w = s.work.peek();
      if (!w) return false;
      const b = s.toBuilding(p.wx, p.wy);
      const hit = nearestNode(w.nodes, b, tol(HIT_PX));
      switch (s.mode.peek()) {
        case 'node':
          if (!hit) s.createNode(snapped(b, null));
          s.guides.value = { x: null, y: null };
          return true;
        case 'edge': {
          const from = s.edgeFrom.peek();
          if (!hit) s.edgeFrom.value = null;
          else if (!from || from === hit.id) {
            s.edgeFrom.value = hit.id;
            s.selection.value = { kind: 'node', id: hit.id };
          } else {
            s.connect(from, hit.id);
            s.edgeFrom.value = hit.id;
          }
          return true;
        }
        case 'area': {
          const pts = s.areaPts.peek();
          if (pts.length >= 3 && nearestVertex([pts[0] as Vec2], b, tol(HIT_PX)) === 0) {
            const err = s.closeArea();
            if (err) say(t.areaError[err]);
          } else {
            s.areaPts.value = [...pts, snapped(b, null, true)];
          }
          s.guides.value = { x: null, y: null };
          return true;
        }
        case 'calib': {
          const disp = s.display.peek();
          if (!s.image.peek() || !disp) {
            say(t.calibNeedsImage);
            return true;
          }
          const uv = uvOf(disp, b);
          if (!uv) {
            say(t.calibOffImage);
            return true;
          }
          // The metres default to the tapped spot, or to a nearby node (known position).
          const m = hit ? hit.at : b;
          const pts = [...s.calibPoints.peek(), calibrationPoint(uv, m)];
          s.setCalibPoints(pts);
          s.selection.value = { kind: 'calib', index: pts.length - 1 };
          return true;
        }
        default: {
          if (hit) s.selection.value = { kind: 'node', id: hit.id };
          else {
            const e = nearestEdge(w, b, tol(HIT_PX * 0.75));
            const area = [...w.areas].reverse().find((a) => pointInPolygon(b, a.polygon));
            s.selection.value = e
              ? { kind: 'edge', a: e.a, b: e.b }
              : area
                ? { kind: 'area', id: area.id }
                : null;
          }
          return true;
        }
      }
    },

    draw(view: ToolView): void {
      pxPerM = view.pxPerM;
      drawMapping(view, s);
    },
  };
}
