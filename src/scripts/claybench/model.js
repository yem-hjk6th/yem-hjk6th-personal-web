// Extrusion speed (mm/s) from air pressure P (bar) and motor setting M: a + b P + c M + d P M, fitted by least squares to all timed runs.
// The page holds only the timings; the fit is done when the site is built.
export const LENGTH = 10; // mm of clay timed in each run
const P0 = 4.5, M0 = 300, MS = 100; // centred axes keep the small system of equations well conditioned

export function fit(runs) {
  const A = Array.from({ length: 4 }, () => new Array(5).fill(0));
  for (const r of runs) for (const s of r.seconds) {
    const p = r.bar - P0, m = (r.motor - M0) / MS, x = [1, p, m, p * m, LENGTH / s];
    for (let i = 0; i < 4; i++) for (let j = 0; j < 5; j++) A[i][j] += x[i] * x[j];
  }
  for (let i = 0; i < 4; i++) { // Gauss-Jordan with row exchange
    let q = i; for (let r = i + 1; r < 4; r++) if (Math.abs(A[r][i]) > Math.abs(A[q][i])) q = r;
    [A[i], A[q]] = [A[q], A[i]]; const d = A[i][i]; A[i] = A[i].map((v) => v / d);
    for (let r = 0; r < 4; r++) if (r !== i) { const f = A[r][i]; A[r] = A[r].map((v, c) => v - f * A[i][c]); }
  }
  return A.map((r) => r[4]);
}
export const speed = (k, P, M) => { const p = P - P0, m = (M - M0) / MS; return k[0] + k[1] * p + k[2] * m + k[3] * p * m; };
/** the pressure that gives speed v at motor setting M (the pressure term stays positive over the whole tested range) */
export const pressureFor = (k, v, M) => { const m = (M - M0) / MS; return P0 + (v - k[0] - k[2] * m) / (k[1] + k[3] * m); };
