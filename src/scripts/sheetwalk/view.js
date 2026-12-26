// The sheet in metres: x from its left end to the right, v from its foot up. A view is [x, v, width]: its middle and how many metres it is wide.
export const SHEET = { x0: -36, x1: 130, v0: -2.59, v1: 42.2 };
export const W = SHEET.x1 - SHEET.x0, H = SHEET.v1 - SHEET.v0;
// Tiles: three sizes, each twice as large as the one before. A tile is 996 x 1075 px; /<size>/<column>_<row>.webp, counted from the upper left corner.
export const TILE = [996, 1075], SIZES = [{ ppm: 24, cols: 4, rows: 1 }, { ppm: 48, cols: 8, rows: 2 }, { ppm: 96, cols: 16, rows: 4 }];

const clamp = (x, a, b) => Math.min(Math.max(x, a), b);
/** keeps a view on the sheet; aspect = width / height of the picture, near = the smallest width in metres */
export function keep([x, v, w], aspect, near) {
  w = clamp(w, near, Math.max(W, H * aspect)); const h = w / aspect;
  return [w >= W ? (SHEET.x0 + SHEET.x1) / 2 : clamp(x, SHEET.x0 + w / 2, SHEET.x1 - w / 2), h >= H ? (SHEET.v0 + SHEET.v1) / 2 : clamp(v, SHEET.v0 + h / 2, SHEET.v1 - h / 2), w];
}
/** a flight between two views that first rises and then comes down (van Wijk and Nuij 2003); at(0..1) gives the view, length grows with the way */
export function flight([x0, v0, w0], [x1, v1, w1], rho = 1.25) {
  const dx = x1 - x0, dv = v1 - v0, d2 = dx * dx + dv * dv, r2 = rho * rho;
  if (d2 < 1e-6) { const S = Math.log(w1 / w0) / rho; return { length: Math.abs(S), at: (t) => [x0 + dx * t, v0 + dv * t, w0 * Math.exp(rho * S * t)] }; }
  const d = Math.sqrt(d2), b = (w, s) => (w1 * w1 - w0 * w0 + s * r2 * r2 * d2) / (2 * w * r2 * d), log = (q) => Math.log(Math.sqrt(q * q + 1) - q);
  const r = log(b(w0, 1)), S = (log(b(w1, -1)) - r) / rho, c = Math.cosh(r);
  return { length: Math.abs(S), at: (t) => { const s = rho * S * t + r, u = (w0 / (r2 * d)) * (c * Math.tanh(s) - Math.sinh(r)); return [x0 + u * dx, v0 + u * dv, (w0 * c) / Math.cosh(s)]; } };
}
