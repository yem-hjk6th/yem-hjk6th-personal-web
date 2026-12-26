// The line as strands that keep their place in memory while they change partners. Changes come as events in time, so that every moment can be drawn:
// before a change both strands bend to the point where they meet (st .. sw), there they swap halves, then both pull straight (sw .. en). A strand may
// be called again while it still moves: it goes on from where it is. Every point has two arms, one for each of its strands; an arm keeps its number
// when it gets another partner, so the line stays smooth at the point. Colors and directions follow with a short delay, never within one picture.
import { clamp, lerp, smooth } from '../printcell/pack.js';
import { away, crosses, meet } from './route.js';

const FADE = 0.13, TURN = 0.07, key = (a, b) => (a < b ? a * 4096 + b : b * 4096 + a), swing = (u) => 1 - (1 + 2.1 * (u - 1) ** 3 + 1.1 * (u - 1) ** 2); // pulls straight with a small swing over
export function createNet(P) {
  const n = P.length / 2, ends = new Int32Array(4 * n), near = new Int32Array(2 * n), hits = new Int32Array(n), level = new Float32Array(n), col = new Float32Array(2 * n), up = new Float32Array(n), stamp = new Float64Array(n), off = new Float32Array(n), since = new Float64Array(n), move = new Array(n), at = new Map(), state = [0, 0, 0, 0];
  const N = { n, P, ends, near, hits, col, up, count: 0, long: 0, now: 0, queue: [], done: 0, quiet: false }; // quiet: crossings are neither counted nor marked (while a hand moves a point)
  const relax = (k, t) => { const q = Math.exp(-Math.max(0, t - stamp[k]) / FADE), to = hits[k] ? 1 : 0, h = to * level[k]; col[2 * k] = to + (col[2 * k] - to) * q; col[2 * k + 1] = to + (col[2 * k + 1] - to) * q; up[k] = h + (up[k] - h) * q; stamp[k] = t; };
  const cut = (k, j) => crosses(P, ends[4 * k], ends[4 * k + 2], ends[4 * j], ends[4 * j + 2]);
  const mark = (k, d, t, but = -1) => { if (N.quiet) return; let top = 0; for (let j = 0; j < n; j++) if (j !== k && j !== but && cut(k, j)) { relax(j, t); hits[j] += d; hits[k] += d; N.count += d; top = Math.max(top, level[j]); if (d > 0 && !level[j]) level[j] = 1; } if (d > 0 && hits[k]) level[k] = Math.min(4, 1 + top); };
  const turn = (k) => { const o = 4 * k, [a, b, c, d] = ends.slice(o, o + 4); ends[o] = c; ends[o + 1] = d; ends[o + 2] = a; ends[o + 3] = b; const q = col[2 * k]; col[2 * k] = col[2 * k + 1]; col[2 * k + 1] = q; };
  const line = (p) => Math.atan2(P[2 * near[2 * p + 1] + 1] - P[2 * near[2 * p] + 1], P[2 * near[2 * p + 1]] - P[2 * near[2 * p]]), wrap = (a) => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));
  N.angle = (p, t = N.now) => line(p) + off[p] * Math.exp(-Math.max(0, t - since[p]) / TURN);
  /** where strand k is pulled to, and how far: [x, y, height, bend] */
  N.pull = (k, t = N.now) => {
    const m = move[k]; state[3] = 0; if (!m) return state;
    if (t < m.sw) { const u = smooth((t - m.st) / (m.sw - m.st)); for (let i = 0; i < 4; i++) state[i] = lerp(m.a[i], m.b[i], u); } else if (t < m.en) { for (let i = 0; i < 3; i++) state[i] = m.b[i]; state[3] = swing(clamp((t - m.sw) / (m.en - m.sw))); } return state;
  };

  /** the line t (order of the points) at rest */
  N.set = (t, time = 0) => {
    at.clear(); hits.fill(0); level.fill(0); off.fill(0); move.fill(null); N.count = N.long = N.done = N.queue.length = 0; N.now = time; stamp.fill(time);
    t.forEach((a, i) => { const b = t[(i + 1) % n]; ends.set([a, 1, b, 0], 4 * i); near[2 * a + 1] = b; near[2 * b] = a; at.set(key(a, b), i); N.long += away(P, a, b); });
    if (!N.quiet) for (let k = 0; k < n; k++) for (let j = 0; j < k; j++) if (cut(k, j)) { hits[k]++; hits[j]++; N.count++; level[j] ||= 1; level[k] = Math.max(level[k], Math.min(4, level[j] + 1)); }
    for (let k = 0; k < n; k++) { col[2 * k] = col[2 * k + 1] = hits[k] ? 1 : 0; up[k] = hits[k] ? level[k] : 0; }
  };
  /** one change of partners: a-b, c-d become a-c, b-d */
  N.push = (a, b, c, d, st, sw, en) => N.queue.push({ a, b, c, d, st, sw, en, on: 0 });

  const begin = (m) => {
    const { a, b, c, d, st, sw, en } = m, i = at.get(key(a, b)), j = at.get(key(c, d)); m.i = i; m.j = j; relax(i, st); relax(j, st); if (ends[4 * i] !== a) turn(i); if (ends[4 * j] !== c) turn(j); m.on = 1;
    const x = meet(P, a, b, c, d), y = x?.[2] ? x : meet(P, a, d, b, c), to = y?.[2] ? y : [(P[2 * a] + P[2 * b] + P[2 * c] + P[2 * d]) / 4, (P[2 * a + 1] + P[2 * b + 1] + P[2 * c + 1] + P[2 * d + 1]) / 4], b4 = [to[0], to[1], x?.[2] ? (up[i] + up[j]) / 2 : 0, 1];
    for (const k of [i, j]) { const s = [...N.pull(k, st)]; move[k] = { st, sw, en, a: s[3] ? s : [b4[0], b4[1], b4[2], 0], b: b4 }; }
  };
  const change = (m) => {
    const { a, b, c, d, i, j, sw } = m, I = 4 * i, J = 4 * j, ua = ends[I + 1], ub = ends[I + 3], uc = ends[J + 1], ud = ends[J + 3], four = [a, b, c, d], was = four.map((p) => N.angle(p, sw)); relax(i, sw); relax(j, sw); mark(i, -1, sw); mark(j, -1, sw, i); at.delete(key(a, b)); at.delete(key(c, d)); N.long += away(P, a, c) + away(P, b, d) - away(P, a, b) - away(P, c, d);
    const bi = col[2 * i + 1], cj = col[2 * j]; ends[I + 2] = c; ends[I + 3] = uc; ends[J] = b; ends[J + 1] = ub; col[2 * i + 1] = cj; col[2 * j] = bi; at.set(key(a, c), i); at.set(key(b, d), j); near[2 * a + ua] = c; near[2 * c + uc] = a; near[2 * b + ub] = d; near[2 * d + ud] = b; level[i] = level[j] = 0; mark(i, 1, sw); mark(j, 1, sw, i); m.on = 2; N.done++;
    four.forEach((p, q) => { off[p] = wrap(was[q] - line(p)); since[p] = sw; });
  };
  /** forward in time to t; the queue is in the order of the changes, and each strand is called in that order */
  N.run = (t) => {
    let w = 0; const Q = N.queue; while (w < Q.length) { const m = Q[w]; if (m.sw > t) { if (m.st > t) break; if (!m.on) for (let v = w; v < Q.length && Q[v].st <= t; v++) if (!Q[v].on && Q[v].sw > t && free(Q[v])) begin(Q[v]); break; } for (let v = w; v < Q.length && Q[v].st <= m.sw; v++) if (!Q[v].on && free(Q[v])) begin(Q[v]); change(m); w++; }
    if (w) Q.splice(0, w); N.now = t; for (let v = 0; v < Q.length && Q[v].st <= t; v++) if (!Q[v].on && free(Q[v])) begin(Q[v]); for (let k = 0; k < n; k++) relax(k, t);
  };
  const free = (m) => at.has(key(m.a, m.b)) && at.has(key(m.c, m.d)); // its strands exist already
  N.busy = (t = N.now) => N.queue.length > 0 || move.some((m) => m && m.en > t);
  return N;
}
