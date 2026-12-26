// Three height maps of one printed panel on the same grid: scanner, photogrammetry, stereo camera. Heights in mm above the board, row 0 at the lower edge.
// Written by a script outside of the site; differences between neighbors, low bytes first, the whole file gzipped.
import { loadPack } from '../printcell/pack.js';
export const KINDS = ['scan', 'photo', 'stereo'];

export async function loadPanel(url, signal) {
  const { head, buf, at } = await loadPack(url, signal), { cells: N, step, first } = head, n = N * N, bytes = new Uint8Array(buf, at);
  const maps = head.arrays.map(({ at: p, s }) => {
    const z = new Float32Array(n), dx = new Int32Array(N);
    for (let j = 0, q = 0; j < N; j++) { let v = 0; for (let i = 0; i < N; i++, q++) { const u = bytes[p + q] | (bytes[p + n + q] << 8); dx[i] += u & 1 ? -((u + 1) >> 1) : u >> 1; v += dx[i]; z[q] = v * s; } }
    return z;
  });
  const hole = (q) => (bytes[head.hole + (q >> 3)] >> (q & 7)) & 1; // 1: the stereo camera measured nothing here
  /** The three heights along the line y (mm), and where the stereo camera measured nothing. */
  const rows = maps.map(() => new Float32Array(N)), none = new Uint8Array(N);
  const row = (y) => { const f = Math.max(0, Math.min(N - 1.001, (y - first) / step)), j = Math.floor(f), u = f - j, a = j * N; maps.forEach((m, k) => { const r = rows[k]; for (let i = 0; i < N; i++) r[i] = m[a + i] * (1 - u) + m[a + N + i] * u; }); const b = (u < 0.5 ? j : j + 1) * N; for (let i = 0; i < N; i++) none[i] = hole(b + i); return { rows, none }; };
  return { head, N, step, first, edge: -first, maps, hole, row };
}
