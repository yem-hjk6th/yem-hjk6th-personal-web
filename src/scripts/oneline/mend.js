// Repairs the line while a point is moved. Only strands that have just changed can be part of a better pair, so each of them is compared with all others
// until no swap makes the line shorter; then no two strands cross. The moved point itself may also change its place in the order (two swaps in a row).
import { away } from './route.js';

export function createMender(P, start) {
  const n = start.length, t = Int32Array.from(start), at = new Int32Array(n), D = (a, b) => away(P, a, b), up = (i) => (i + 1) % n, down = (i) => (i + n - 1) % n; t.forEach((p, i) => { at[p] = i; });
  const flip = (i, j) => { // turns the stretch from place i to place j around, on the shorter side of the ring
    let m = ((j - i + n) % n) + 1; if (2 * m > n) { [i, j] = [up(j), down(i)]; m = n - m; } for (let k = m >> 1; k > 0; k--) { const a = t[i], b = t[j]; t[i] = b; at[b] = i; t[j] = a; at[a] = j; i = up(i); j = down(j); }
  };
  const next = (p) => t[up(at[p])], prev = (p) => t[down(at[p])];
  const swap = (a, b, c, d, move) => { flip(at[b], at[c]); move(a, b, c, d); }; // a-b, c-d (in the direction of the line) become a-c, b-d
  /** point p has moved: move(a, b, c, d) for every swap */
  function mend(p, move) {
    const a = prev(p), b = next(p); let best = D(a, p) + D(p, b) - D(a, b) - 1e-6, c = -1; for (let i = 0; i < n; i++) { const u = t[i], v = t[up(i)]; if (u === p || v === p) continue; const g = D(u, p) + D(p, v) - D(u, v); if (g < best) { best = g; c = u; } }
    const open = [[a, p], [p, b]];
    if (c >= 0) { // p leaves a and b and goes between c and d
      const d = next(c); swap(a, p, c, d, move); if (next(a) === c) swap(a, c, b, p, move); else swap(p, b, c, a, move); open.length = 0; open.push([a, b], [c, p], [p, d]);
    }
    let guard = 400;
    while (open.length && guard-- > 0) {
      const [x, y] = open.pop(); let u = x, v = y; if (next(u) !== v) { if (next(v) !== u) continue; u = y; v = x; } let gain = -1e-9, q = -1; const l = D(u, v);
      for (let i = 0; i < n; i++) { const e = t[i], f = t[up(i)]; if (e === u || e === v || f === u) continue; const g = D(u, e) + D(v, f) - l - D(e, f); if (g < gain) { gain = g; q = e; } }
      if (q >= 0) { const r = next(q); swap(u, v, q, r, move); open.push([u, q], [v, r]); }
    }
  }
  return { mend, get order() { return Array.from(t); }, next, prev };
}
