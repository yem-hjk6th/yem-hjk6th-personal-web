// One print seen from 30 places: the camera places, the surface that all views share, which view sees which part of it, and one coarse depth picture per view.
// Units mm, z up, origin in the middle of the print, x along its lower edge, the cameras on the side of negative y. Written by a script outside of the site.
import { clamp, loadPack } from '../printcell/pack.js';

export async function loadOrbit(url, signal) {
  const { head: h, buf, at } = await loadPack(url, signal), bytes = new Uint8Array(buf, at);
  const i16 = (k) => { const { at: p, n } = h.arrays[k], a = new Int16Array(n); let v = 0; for (let i = 0; i < n; i++) { v = (v + (bytes[p + i] | (bytes[p + n + i] << 8))) & 65535; a[i] = v; } return a; }; // differences, low bytes first
  const u8 = (p, n) => { const a = new Uint8Array(n); let v = 0; for (let i = 0; i < n; i++) { v = (v + bytes[p + i]) & 255; a[i] = v; } return a; };
  const { at: p, n } = h.arrays.bits, planes = [0, 1, 2, 3].map((k) => u8(p + k * n, n)), sees = h.views.map((_, v) => { const plane = planes[v >> 3], bit = 1 << (v & 7), a = new Uint8Array(n); for (let i = 0; i < n; i++) a[i] = plane[i] & bit ? 1 : 0; return a; });
  return { h, height: Float32Array.from(i16('height'), (v) => v / 20), rim: u8(h.arrays.rim.at, h.arrays.rim.n), sees, depth: i16('depth') };
}

/** The measured points of one view in the axes of its camera (x right, y down, z along the view), as a grid with holes. Cells next to a measured one carry its depth with a minus sign; `F` says how much of the neighborhood was measured, 0 .. 1. */
export function sheetOf({ h, depth }, v) {
  const [gw, gh] = h.grid, [x, y, w, hh] = h.views[v].crop, P = new Float32Array(gw * gh * 3), U = new Float32Array(gw * gh * 2), F = new Float32Array(gw * gh), index = [], z = (i) => Math.abs(depth[v * gw * gh + i]) / 10, real = (r, c) => (depth[v * gw * gh + clamp(r, 0, gh - 1) * gw + clamp(c, 0, gw - 1)] > 0 ? 1 : 0);
  for (let r = 0, i = 0; r < gh; r++) for (let c = 0; c < gw; c++, i++) { const u = c / (gw - 1), q = r / (gh - 1), d = z(i); P[i * 3] = ((x + u * w - h.center[0]) / h.focal) * d; P[i * 3 + 1] = ((y + q * hh - h.center[1]) / h.focal) * d; P[i * 3 + 2] = d; U[i * 2] = u; U[i * 2 + 1] = q; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) F[i] += real(r + a, c + b) / 9; }
  for (let r = 0; r < gh - 1; r++) for (let c = 0; c < gw - 1; c++) { const a = r * gw + c, q = [a, a + 1, a + gw, a + gw + 1], d = q.map(z), low = Math.min(...d); if (low > 0 && Math.max(...d) - low < 22) index.push(a, a + gw, a + 1, a + 1, a + gw, a + gw + 1); }
  return { P, U, F, index };
}
