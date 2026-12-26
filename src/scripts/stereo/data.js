// The measured points of one print: vase, board, hot end, one single picture; the place of the nozzle tip in every picture and the path from the robot's log.
// Units in the file 0.02 mm, origin on the board below the axis of the vase, axes of the robot (z up, x toward the camera). Written by a script outside of the site.
import { loadPack } from '../printcell/pack.js';

export async function loadPrint(url, signal) {
  const { head: h, buf, at } = await loadPack(url, signal), bytes = new Uint8Array(buf, at), size = Math.round(h.size / h.unit); let p = 0;
  const i16 = (n) => { const a = new Int16Array(n); let v = 0; for (let i = 0; i < n; i++) { v = (v + (bytes[p + i] | (bytes[p + n + i] << 8))) & 65535; a[i] = v; } p += 2 * n; return a; }; // differences, low bytes first
  const u8 = (n) => { const a = new Uint8Array(n); let v = 0; for (let i = 0; i < n; i++) { v = (v + bytes[p + i]) & 255; a[i] = v; } p += n; return a; };
  const into = (to, c, a) => { for (let i = 0; i < a.length; i++) to[i * 4 + c] = a[i]; };
  const sets = {}, line = (k) => { const n = h.sets[k].n; p = h.sets[k].at; return [n, [i16(n), i16(n), i16(n)]]; };
  for (const k of ['vase', 'board', 'tool', 'shot']) { // P: place, number of the picture; C: color, size; N: normal
    const n = h.sets[k].n, P = new Int16Array(n * 4), C = new Uint8Array(n * 4), N = new Int8Array(n * 4); p = h.sets[k].at;
    for (let c = 0; c < (k === 'vase' || k === 'board' ? 4 : 3); c++) into(P, c, i16(n));
    for (let c = 0; c < 3; c++) into(C, c, u8(n));
    for (let c = 0; c < 3; c++) if (k !== 'board') into(N, c, u8(n)); else if (c === 2) into(N, 2, new Uint8Array(n).fill(127));
    into(C, 3, k === 'vase' ? new Uint8Array(n).fill(size) : u8(n)); sets[k] = { n, P, C, N };
  }
  const [rows, path] = line('path'), [count, tcp] = line('tcp'), row = i16(count), at3 = (a, i) => [a[0][i] * h.unit, a[1][i] * h.unit, a[2][i] * h.unit];
  // where both lenses look: the newest measured spot at the front of the rim, for every layer
  const front = h.steps.map(() => null), { P } = sets.vase; for (let i = 0; i < h.sets.vase.n0; i++) { const x = P[i * 4], y = P[i * 4 + 1], z = P[i * 4 + 2]; if (x < 0 || Math.abs(y) > 0.1 * x) continue; const s = h.steps.findIndex((q) => q >= P[i * 4 + 3]); if (s >= 0 && (!front[s] || z > front[s][2])) front[s] = [x, y, z]; }
  front.forEach((p, i) => { const b = front[i - 1]; if (b && (!p || p[2] < b[2])) front[i] = b; else if (p) front[i] = p.map((v) => v); }); front.forEach((p) => p && !p.done && (p.forEach((v, c) => { p[c] = v * h.unit; }), Object.defineProperty(p, 'done', { value: true })));
  return { h, sets, rows, count, row, front, path: (i) => at3(path, i), tip: (i) => at3(tcp, i) };
}
