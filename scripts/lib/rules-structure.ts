// Reference and structure rules: E004–E008, E013, E014 and W001, W003–W009.
import { areCollinear, fitAffine, pointInPolygon } from '../../src/core/geo/index';
import type { Context } from './context';
import type { IssueList } from './issues';

const MAX_RESIDUAL_M = 0.5;

export function checkStructure(ctx: Context, issues: IssueList): void {
  const { bundle, nodes } = ctx;
  const maxSlope = bundle.config.data.accessibility.maxSlopePct;
  const categories = new Set(bundle.config.data.categories.map((c) => c.id));
  const degree = new Map<string, number>();
  const touch = (id: string): void => void degree.set(id, (degree.get(id) ?? 0) + 1);
  const ref = (id: string, file: string, what: string): boolean => {
    if (nodes.has(id)) return true;
    issues.add('E004', file, `${what} referencia el nodo inexistente "${id}".`);
    return false;
  };

  const siteIds = new Set(bundle.sites.map((s) => s.data.id));
  for (const s of bundle.campus.data.sites) {
    if (!siteIds.has(s)) issues.add('E004', bundle.campus.path, `Sede "${s}" sin site.json.`);
  }

  // Exterior edges and portals.
  for (const e of bundle.exterior.data.edges) {
    const file = bundle.exterior.path;
    for (const end of [e.a, e.b]) {
      const n = nodes.get(end);
      if (!ref(end, file, `Arista exterior ${e.a}–${e.b}`)) continue;
      if (n && n.kind !== 'exterior' && n.kind !== 'entrance') {
        issues.add(
          'E004',
          file,
          `El portal "${end}" debe ser un nodo kind "entrance" (es "${n.kind}").`,
        );
      }
      touch(end);
    }
    if (e.kind === 'crossing') {
      if (!e.crossing) issues.add('E014', file, `Cruce ${e.a}–${e.b} sin el campo "crossing".`);
      if (e.curbRamps === undefined || e.curbRamps === null) {
        issues.add('W003', file, `Cruce ${e.a}–${e.b}: rampas de andén no verificadas.`);
      }
    }
    if (e.accessible === true && (e.slopePct ?? 0) > maxSlope) {
      issues.add(
        'W005',
        file,
        `Arista ${e.a}–${e.b} marcada accesible con pendiente ${e.slopePct} %.`,
      );
    }
  }

  for (const site of bundle.sites) {
    const sd = site.data;
    ref(sd.defaultOrigin, site.path, 'defaultOrigin');
    for (const l of sd.links) {
      const okA = ref(l.a, site.path, `Pasarela ${l.id}`);
      const okB = ref(l.b, site.path, `Pasarela ${l.id}`);
      if (okA) touch(l.a);
      if (okB) touch(l.b);
      const na = nodes.get(l.a);
      const nb = nodes.get(l.b);
      if (na && nb) {
        if (na.buildingId === nb.buildingId)
          issues.add(
            'E007',
            site.path,
            `La pasarela ${l.id} une nodos del mismo bloque (${na.buildingId}).`,
          );
        if (na.siteId !== sd.id || nb.siteId !== sd.id)
          issues.add('E007', site.path, `La pasarela ${l.id} sale de la sede ${sd.id}.`);
      }
      if (l.accessible === true && (l.slopePct ?? 0) > maxSlope)
        issues.add('W005', site.path, `Pasarela ${l.id} accesible con pendiente ${l.slopePct} %.`);
    }

    for (const b of site.buildings) {
      const bd = b.data;
      // E013: floors ascending by elevation, unique levels.
      const levels = new Set<number>();
      bd.floors.forEach((f, i) => {
        if (levels.has(f.level)) issues.add('E013', b.path, `level ${f.level} duplicado.`);
        levels.add(f.level);
        const prev = bd.floors[i - 1];
        if (prev && (f.elevation <= prev.elevation || f.level <= prev.level)) {
          issues.add('E013', b.path, `floors[] fuera de orden en ${f.id}.`);
        }
      });
      // Connectors.
      for (const c of bd.connectors) {
        let prevLevel = -Infinity;
        const seenFloors = new Set<string>();
        for (const stop of c.stops) {
          if (!ref(stop, b.path, `Conector ${c.id}`)) continue;
          touch(stop);
          const n = nodes.get(stop);
          if (!n) continue;
          if (n.buildingId !== bd.id)
            issues.add('E004', b.path, `La parada ${stop} de ${c.id} no es de ${bd.id}.`);
          if (n.floorId && seenFloors.has(n.floorId))
            issues.add('E006', b.path, `${c.id} tiene dos paradas en ${n.floorId}.`);
          if (n.floorId) seenFloors.add(n.floorId);
          if ((n.level ?? 0) <= prevLevel)
            issues.add('E006', b.path, `${c.id}: paradas en orden no ascendente.`);
          prevLevel = n.level ?? prevLevel;
        }
      }
      if (bd.assistance) ref(bd.assistance.node, b.path, 'assistance');

      for (const f of b.floors) {
        const fd = f.data;
        const nodeIds = new Set(fd.nodes.map((n) => n.id));
        const areaIds = new Set(fd.areas.map((a) => a.id));
        const poiIds = new Set(fd.pois.map((p) => p.id));
        const fp = bd.footprint;
        for (const n of fd.nodes) {
          if (!pointInPolygon(n.at, fp))
            issues.add('W007', f.path, `Nodo ${n.id} [${n.at.join(', ')}] fuera del footprint.`);
        }
        for (const a of fd.areas) {
          if (a.poi && !poiIds.has(a.poi))
            issues.add('E004', f.path, `Área ${a.id} referencia el POI inexistente "${a.poi}".`);
          if (a.polygon.some((p) => !pointInPolygon(p, fp)))
            issues.add('W007', f.path, `Área ${a.id} sale del footprint.`);
        }
        for (const e of fd.edges) {
          const na = nodes.get(e.a);
          const nb = nodes.get(e.b);
          if (!na) issues.add('E004', f.path, `Arista referencia el nodo inexistente "${e.a}".`);
          if (!nb) issues.add('E004', f.path, `Arista referencia el nodo inexistente "${e.b}".`);
          if (!na || !nb) continue;
          touch(e.a);
          touch(e.b);
          if (!nodeIds.has(e.a) || !nodeIds.has(e.b)) {
            issues.add(
              'E005',
              f.path,
              `Arista ${e.a}–${e.b} une pisos distintos: usa un conector o una pasarela.`,
            );
            continue;
          }
          const ddz = Math.abs(na.dz - nb.dz);
          const steps = e.steps ?? 0;
          if (steps > 0 && ddz === 0)
            issues.add(
              'W008',
              f.path,
              `Arista ${e.a}–${e.b}: ${steps} escalones sin diferencia de dz.`,
            );
          if (ddz > 0 && steps === 0 && !(e.slopePct ?? 0))
            issues.add(
              'W009',
              f.path,
              `Arista ${e.a}–${e.b}: desnivel de ${ddz} m sin steps ni slopePct.`,
            );
          if (e.accessible === true && (e.slopePct ?? 0) > maxSlope)
            issues.add(
              'W005',
              f.path,
              `Arista ${e.a}–${e.b} accesible con pendiente ${e.slopePct} %.`,
            );
        }
        for (const p of fd.pois) {
          if (!nodeIds.has(p.node))
            issues.add('E004', f.path, `POI ${p.id}: nodo "${p.node}" inexistente en este piso.`);
          if (p.area && !areaIds.has(p.area))
            issues.add('E004', f.path, `POI ${p.id}: área "${p.area}" inexistente.`);
          if (!categories.has(p.category))
            issues.add(
              'E004',
              f.path,
              `POI ${p.id}: categoría "${p.category}" no está en config.categories.`,
            );
        }
        if (fd.plan) {
          const pts = fd.plan.calibration.points;
          if (
            pts.length < 3 ||
            areCollinear(pts.map((p) => p.uv)) ||
            areCollinear(pts.map((p) => p.m))
          ) {
            issues.add('E008', f.path, `Calibración con ${pts.length} puntos o colineales.`);
          } else {
            const fit = fitAffine(pts);
            if (fit && fit.maxResidualM > MAX_RESIDUAL_M) {
              issues.add(
                'W004',
                f.path,
                `Error residual de calibración ${fit.maxResidualM.toFixed(2)} m.`,
              );
            }
          }
        } else if (fd.areas.length === 0) {
          issues.add('W006', f.path, `Piso ${fd.id} sin plano ni áreas: no se podrá dibujar.`);
        }
      }
    }
  }

  for (const n of nodes.values()) {
    if (!degree.has(n.id)) issues.add('W001', n.file, `Nodo huérfano ${n.id}.`);
  }
}
