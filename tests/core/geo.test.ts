import { describe, expect, it } from 'vitest';
import {
  applyAffine,
  areCollinear,
  buildingToSite,
  fitAffine,
  geoToSite,
  pointInPolygon,
  siteToBuilding,
  siteToGeo,
} from '../../src/core/geo/index';
import type { Vec2 } from '../../src/core/dataset/index';

describe('core/geo · marcos', () => {
  it('BUILDING → SITE → BUILDING ida y vuelta', () => {
    const t = { origin: [120, 45.5] as Vec2, rotationDeg: 12 };
    for (const p of [
      [0, 0],
      [40, 18],
      [-3.2, 7.75],
    ] as Vec2[]) {
      const back = siteToBuilding(buildingToSite(p, t), t);
      expect(back[0]).toBeCloseTo(p[0], 9);
      expect(back[1]).toBeCloseTo(p[1], 9);
    }
  });

  it('rotación antihoraria desde +x', () => {
    const q = buildingToSite([10, 0], { origin: [0, 0], rotationDeg: 90 });
    expect(q[0]).toBeCloseTo(0, 9);
    expect(q[1]).toBeCloseTo(10, 9);
  });

  it('GEO ↔ SITE ida y vuelta', () => {
    const origin = { lat: 10.9935, lon: -74.7905 };
    const [lat, lon] = siteToGeo([150, -30], origin);
    const back = geoToSite(lat, lon, origin);
    expect(back[0]).toBeCloseTo(150, 6);
    expect(back[1]).toBeCloseTo(-30, 6);
  });
});

describe('core/geo · calibración afín', () => {
  const truth = (uv: Vec2): Vec2 => [uv[0] * 40 + uv[1] * 2 + 1, -uv[0] * 1.5 + uv[1] * 18 + 0.5];

  it('recupera la afín exacta con 3 puntos y residuo 0', () => {
    const pts = (
      [
        [0.1, 0.1],
        [0.9, 0.2],
        [0.3, 0.8],
      ] as Vec2[]
    ).map((uv) => ({ uv, m: truth(uv) }));
    const fit = fitAffine(pts);
    expect(fit?.maxResidualM).toBeLessThan(1e-9);
    const p = applyAffine(fit!.affine, [0.5, 0.5]);
    expect(p[0]).toBeCloseTo(truth([0.5, 0.5])[0], 9);
  });

  it('con ruido pequeño el residuo es pequeño', () => {
    const noise = [0.05, -0.04, 0.03, -0.02, 0.04, -0.05];
    const uvs: Vec2[] = [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
      [0.5, 0.5],
      [0.2, 0.7],
    ];
    const pts = uvs.map((uv, i) => {
      const m = truth(uv);
      return { uv, m: [m[0] + (noise[i] ?? 0), m[1] - (noise[i] ?? 0)] as Vec2 };
    });
    const fit = fitAffine(pts);
    expect(fit).not.toBeNull();
    expect(fit!.maxResidualM).toBeLessThan(0.15);
  });

  it('rechaza puntos colineales o insuficientes', () => {
    expect(
      areCollinear([
        [0, 0],
        [1, 1],
        [2, 2],
      ]),
    ).toBe(true);
    expect(
      fitAffine([
        { uv: [0, 0], m: [0, 0] },
        { uv: [1, 0], m: [1, 0] },
      ]),
    ).toBeNull();
    expect(
      fitAffine([
        { uv: [0, 0], m: [0, 0] },
        { uv: [0.5, 0.5], m: [1, 1] },
        { uv: [1, 1], m: [2, 2] },
      ]),
    ).toBeNull();
  });
});

describe('core/geo · polígonos', () => {
  const L: Vec2[] = [
    [0, 0],
    [50, 0],
    [50, 20],
    [30, 20],
    [30, 45],
    [0, 45],
  ];
  it('punto dentro, fuera y en el borde de un contorno en L', () => {
    expect(pointInPolygon([10, 40], L)).toBe(true);
    expect(pointInPolygon([40, 40], L)).toBe(false);
    expect(pointInPolygon([50, 10], L)).toBe(true);
  });
});
