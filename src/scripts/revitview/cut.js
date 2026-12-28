// The cut: where a plane of the section box passes through the model, the solid parts get a filled face (poche) and a heavy line around it, as in any section.
// Worked out on the processor from the triangles of each element, so that the line around the cut is a real line and not a trick of the picture.
import { BufferAttribute, BufferGeometry, DynamicDrawUsage, ShapeUtils, Vector2 } from 'three';

const flat = (P) => P.map((p) => new Vector2(p.x, p.y));
const thick = (P) => { let l = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; l += Math.hypot(b.x - a.x, b.y - a.y); } return l ? (2 * Math.abs(area(P))) / l : 0; }; // how wide a long cut face is
const area = (P) => { let s = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; s += a.x * b.y - b.x * a.y; } return s / 2; };
const inside = (p, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if (P[i].y > p.y !== P[j].y > p.y && p.x < ((P[j].x - P[i].x) * (p.y - P[i].y)) / (P[j].y - P[i].y) + P[i].x) c = !c; return c; };

const PACK = 9 * 24, known = new WeakMap(); // the least and the greatest place of every 24 triangles, worked out once
function groups(T) { let G = known.get(T); if (G) return G; G = new Float32Array(Math.ceil(T.length / PACK) * 6); for (let g = 0; g * PACK < T.length; g++) for (let a = 0; a < 3; a++) { let lo = 1e9, hi = -1e9; for (let o = g * PACK + a, e = Math.min(T.length, (g + 1) * PACK); o < e; o += 3) { const v = T[o]; if (v < lo) lo = v; if (v > hi) hi = v; } G[g * 6 + 2 * a] = lo; G[g * 6 + 2 * a + 1] = hi; } known.set(T, G); return G; }

/** loops of a set of triangles in the plane axis = at; T: nine numbers for each triangle; u, v: the two other axes, so that u, v, axis is right-handed */
export function slice(T, axis, at) {
  const u = (axis + 1) % 3, v = (axis + 2) % 3, next = new Map(), key = (p) => `${Math.round(p.x * 2e4)}_${Math.round(p.y * 2e4)}`, far = at + 1e-6;
  const G = groups(T);
  for (let o = 0; o < T.length; o += 9) {
    if (o % PACK === 0) { const g = (o / PACK) * 6 + 2 * axis; if (G[g] > far || G[g + 1] <= far) { o += PACK - 9; continue; } }
    const s0 = T[o + axis] > far, s1 = T[o + 3 + axis] > far, s2 = T[o + 6 + axis] > far; if (s0 === s1 && s1 === s2) continue;
    const s = [s0, s1, s2], i = s0 === s1 ? 2 : s0 === s2 ? 1 : 0, a = o + 3 * i, da = T[a + axis] - far, put = (m) => { const b = o + 3 * (m % 3), w = da / (da - (T[b + axis] - far)); return { x: T[a + u] + (T[b + u] - T[a + u]) * w, y: T[a + v] + (T[b + v] - T[a + v]) * w }; }, p = put(i + 1), q = put(i + 2);
    const [from, to] = s[i] ? [p, q] : [q, p]; if (Math.abs(from.x - to.x) + Math.abs(from.y - to.y) < 5e-5) continue; const f = key(from); (next.get(f) ?? next.set(f, []).get(f)).push([from, to]); // the solid lies on the left
  }
  const loops = [];
  for (const [, list] of next) while (list.length) {
    let [p, q] = list.pop(); const P = [p], first = key(p); let guard = 0;
    while (key(q) !== first && guard++ < 5000) { P.push(q); const l = next.get(key(q)); if (!l?.length) break; [p, q] = l.pop(); }
    if (P.length > 2) loops.push(P.filter((r, i) => { const a = P[(i + P.length - 1) % P.length], b = P[(i + 1) % P.length]; return Math.abs((r.x - a.x) * (b.y - r.y) - (r.y - a.y) * (b.x - r.x)) > 1e-7; })); // no points in the middle of a straight side
  }
  return loops.filter((P) => P.length > 2 && Math.abs(area(P)) > 1e-5);
}

/** the long way of a face: its direction, where the face begins along and across it, how long and how thick it is */
function wayOf(P) { let l = 0, c = 1, s = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], d = Math.hypot(b.x - a.x, b.y - a.y); if (d > l) { l = d; c = (b.x - a.x) / d; s = (b.y - a.y) / d; } } const span = (x, y) => { let lo = 1e9, hi = -1e9; for (const p of P) { const v = p.x * x + p.y * y; if (v < lo) lo = v; if (v > hi) hi = v; } return [lo, hi - lo]; }; let u = span(c, s), v = span(-s, c); if (v[1] > u[1] + 1e-6) { [c, s] = [-s, c]; u = span(c, s); v = span(-s, c); } return [c, s, u[0], v[0], u[1], v[1]]; }

/** the pieces of a side that do not lie against another part of the same joined element. others: loops; parts: lists of loops, each list one part with its holes, and a side may also run into it */
function open(a, b, others, parts = []) {
  if (!others.length && !parts.length) return [[a, b]]; const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy), ts = [0, 1], off = (p) => ((p.x - a.x) * dy - (p.y - a.y) * dx) / L, on = (p) => ((p.x - a.x) * dx + (p.y - a.y) * dy) / (L * L);
  for (const P of parts.length ? [...others, ...parts.flat()] : others) for (const p of P) { const t = on(p); if (Math.abs(off(p)) < 2e-3 && t > 1e-4 && t < 1 - 1e-4) ts.push(t); }
  for (const P of parts.flat()) for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length], d = off(p), e = off(q); if (d > 0 === e > 0 || d === e) continue; const t = on(p) + ((on(q) - on(p)) * d) / (d - e); if (t > 1e-4 && t < 1 - 1e-4) ts.push(t); }
  ts.sort((x, y) => x - y); const out = [], w = 4e-3; for (let i = 0; i + 1 < ts.length; i++) { if (parts.length && ts[i + 1] - ts[i] < 1e-5) continue; const m = (ts[i] + ts[i + 1]) / 2, o = { x: a.x + dx * m + (dy / L) * w, y: a.y + dy * m - (dx / L) * w }; if (!others.some((P) => inside(o, P)) && !parts.some((R) => R.filter((P) => inside(o, P)).length % 2)) out.push([{ x: a.x + dx * ts[i], y: a.y + dy * ts[i] }, { x: a.x + dx * ts[i + 1], y: a.y + dy * ts[i + 1] }]); } return out;
}

/** what is left of a side without its open pieces */
function rest(a, b, free) { const at = (p) => (Math.abs(b.x - a.x) > Math.abs(b.y - a.y) ? (p.x - a.x) / (b.x - a.x) : (p.y - a.y) / (b.y - a.y)), out = []; let t = 0, p = a; for (const [c, d] of free) { if (at(c) - t > 1e-4) out.push([p, c]); t = at(d); p = d; } if (1 - t > 1e-4) out.push([p, b]); return out; }

/** the part of a line that lies in a rectangle */
function within(a, b, lo, hi) { let t0 = 0, t1 = 1; for (const [p, d, l, h] of [[a.x, b.x - a.x, lo[0], hi[0]], [a.y, b.y - a.y, lo[1], hi[1]]]) { if (Math.abs(d) < 1e-9) { if (p < l - 1e-6 || p > h + 1e-6) return null; continue; } const u = (l - p) / d, v = (h - p) / d; t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v)); } const at = (t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }); return t1 - t0 > 1e-6 ? [at(t0), at(t1)] : null; }

/** All cut faces of one box: parts = [{ i, join, tri, box, fill }]; box = [x0, x1, y0, y1, z0, z1]; sides: which of the six planes cut. Writes corners and lines into the room it was given.
 *  faces: with the hatch (hatch.js) each corner also knows its place on the face (aH: along, across, length, thickness), and line() is told where a part lies against another one of the same cast (`cast`): such a side is no edge */
export function cutter(maxCorners = 90000, faces = false) {
  const G = new BufferGeometry(), pos = new Float32Array(maxCorners * 3), par = new Float32Array(maxCorners * 4), set = (n, a, k) => { const b = new BufferAttribute(a, k); b.setUsage(DynamicDrawUsage); G.setAttribute(n, b); return b; }, P = set('position', pos, 3), Q = set('aP', par, 4), R = faces ? set('aH', new Float32Array(maxCorners * 4), 4) : null, all = R ? [P, Q, R] : [P, Q]; G.setDrawRange(0, 0);
  return {
    geometry: G,
    run(parts, box, sides, line) {
      let n = 0;
      for (const side of sides) {
        const axis = side >> 1, at = box[side], out = side & 1 ? 1 : -1, u = (axis + 1) % 3, v = (axis + 2) % 3, lo = [box[2 * u], box[2 * v]], hi = [box[2 * u + 1], box[2 * v + 1]], cuts = [];
        for (const p of parts) { if (p.box[side - (side & 1)] >= at || p.box[side | 1] <= at || p.box[2 * u] > hi[0] || p.box[2 * u + 1] < lo[0] || p.box[2 * v] > hi[1] || p.box[2 * v + 1] < lo[1]) continue; const loops = slice(p.tri, axis, at); if (loops.length) cuts.push([p, loops]); }
        const put = (q) => { const o = [0, 0, 0]; o[axis] = at; o[u] = q.x; o[v] = q.y; return o; }; if (R) cuts.sort(([p], [q]) => (p.heavy ? 1 : 0) - (q.heavy ? 1 : 0)); // where two parts overlap, the later face is seen: the one that carries
        for (const [p, loops] of cuts) {
          const outer = loops.filter((l) => area(l) > 0), holes = loops.filter((l) => area(l) <= 0);
          for (const o of outer) { const mine = holes.filter((h) => inside(h[0], o)), all = [...o, ...mine.flat()], way = R && wayOf(o), thin = R ? thick(o) : 0; for (const t of ShapeUtils.triangulateShape(flat(o), mine.map(flat))) { if (n + 3 > maxCorners) break; for (const c of out > 0 ? t : [t[0], t[2], t[1]]) { const w = put(all[c]); pos.set(w, n * 3); par.set([p.fill ?? 0, side, p.i, thin], n * 4); if (way) { const q = all[c]; R.array.set([q.x * way[0] + q.y * way[1] - way[2], q.y * way[0] - q.x * way[1] - way[3], way[4], way[5]], n * 4); } n++; } } }
          if (!line) continue; const by = (q) => q !== p && [u, v].every((a) => q.box[2 * a] <= p.box[2 * a + 1] + 0.01 && q.box[2 * a + 1] >= p.box[2 * a] - 0.01), loopsOf = (f) => cuts.filter(([q]) => f(q)).map(([, l]) => l);
          const near = p.join ? loopsOf((q) => q !== p && q.join === p.join).flat() : [], main = p.heavy === false ? loopsOf((q) => q.heavy && by(q)) : []; // main: what does not carry ends at what does; a wall gets no line where it meets or enters a column
          const cast = p.cast ? loopsOf((q) => q.cast === p.cast && by(q)) : [];
          for (const l of loops) { const wide = thick(l); for (let i = 0; i < l.length; i++) for (const [a, b] of open(l[i], l[(i + 1) % l.length], near, main)) { const c = within(a, b, lo, hi); if (!c) continue; if (!cast.length) line(put(c[0]), put(c[1]), p.i, side, wide); else { const free = open(c[0], c[1], [], cast); for (const [d, e] of free) line(put(d), put(e), p.i, side, wide); for (const [d, e] of rest(c[0], c[1], free)) line(put(d), put(e), p.i, side, wide, true); } } }
          for (const [k, w] of [[0, lo[0]], [0, hi[0]], [1, lo[1]], [1, hi[1]]]) { // where the cut meets the next side of the box, the solid ends in a corner
            const [f, g] = k ? ['y', 'x'] : ['x', 'y'], hits = []; for (const l of loops) for (let i = 0; i < l.length; i++) { const a = l[i], b = l[(i + 1) % l.length]; if (a[f] > w !== b[f] > w) hits.push(a[g] + ((b[g] - a[g]) * (w - a[f])) / (b[f] - a[f])); }
            hits.sort((x, y) => x - y); for (let i = 0; i + 1 < hits.length; i += 2) { const a = Math.max(hits[i], lo[1 - k]), b = Math.min(hits[i + 1], hi[1 - k]); if (b - a > 1e-3) line(put({ [f]: w, [g]: a }), put({ [f]: w, [g]: b }), p.i, side); }
          }
        }
      }
      for (const b of all) { b.clearUpdateRanges(); if (n) { b.addUpdateRange(0, n * b.itemSize); b.needsUpdate = true; } } G.setDrawRange(0, n); return n / 3;
    },
  };
}
