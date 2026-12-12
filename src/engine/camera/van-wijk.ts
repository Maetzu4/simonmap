// Optimal pan-and-zoom path of van Wijk & Nuij (2003), "Smooth and efficient zooming and
// panning". The view is (center, width in metres); between distant points the camera zooms out
// and back in along a single curve (ARQUITECTURA.md §7.1). Pure math, used by the animator.

export interface ViewSample {
  x: number;
  y: number;
  /** Visible width in metres. */
  w: number;
}

export interface VanWijkPath {
  /** Path length in the paper's units (≈ log-width travelled); drives the duration. */
  length: number;
  /** t in [0, 1] → view; writes into `out`. */
  sample(t: number, out: ViewSample): ViewSample;
}

/** Recommended curvature (√2 in the paper). */
export const VAN_WIJK_RHO = Math.SQRT2;

export function vanWijk(
  x0: number,
  y0: number,
  w0: number,
  x1: number,
  y1: number,
  w1: number,
  rho = VAN_WIJK_RHO,
): VanWijkPath {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const u1 = Math.hypot(dx, dy);
  const rho2 = rho * rho;

  // Same center (or almost): pure zoom, exponential in width.
  if (u1 < 1e-6 * Math.max(w0, w1)) {
    const k = Math.log(w1 / w0);
    return {
      length: Math.abs(k) / rho,
      sample(t, out) {
        out.x = x0 + dx * t;
        out.y = y0 + dy * t;
        out.w = w0 * Math.exp(k * t);
        return out;
      },
    };
  }

  const b0 = (w1 * w1 - w0 * w0 + rho2 * rho2 * u1 * u1) / (2 * w0 * rho2 * u1);
  const b1 = (w1 * w1 - w0 * w0 - rho2 * rho2 * u1 * u1) / (2 * w1 * rho2 * u1);
  const r0 = Math.log(Math.sqrt(b0 * b0 + 1) - b0);
  const r1 = Math.log(Math.sqrt(b1 * b1 + 1) - b1);
  const S = (r1 - r0) / rho;
  const coshR0 = Math.cosh(r0);
  const sinhR0 = Math.sinh(r0);

  return {
    length: S,
    sample(t, out) {
      const s = t * S;
      const u = (w0 / rho2) * (coshR0 * Math.tanh(rho * s + r0) - sinhR0);
      const f = t >= 1 ? 1 : u / u1;
      out.x = x0 + dx * f;
      out.y = y0 + dy * f;
      out.w = t >= 1 ? w1 : (w0 * coshR0) / Math.cosh(rho * s + r0);
      return out;
    },
  };
}
