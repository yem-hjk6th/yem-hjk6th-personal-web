// Shapes -> buffers for the graphics card: faces, and the lines a drafter would draw (creases, outlines of round parts, rings at joints).
// Every corner carries the number of its element; what an element looks like stands in a table (view.js), so nothing here is built twice.
// A shape is b: boxes (minus v: boxes cut out), t: a run of pipe or duct (r radius or [width, height], R bend), p + v: a polygon pushed along v, m + i: a mesh.
import { NO_COLOR, SKIN, skinOf } from './skins.js';
import { BufferAttribute, BufferGeometry, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry } from 'three';

export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], mix = (a, b, u) => a.map((v, k) => v + (b[k] - v) * u);
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len = (v) => Math.hypot(v[0], v[1], v[2]), unit = (v) => { const l = len(v); return l > 1e-9 ? [v[0] / l, v[1] / l, v[2] / l] : null; };
const ZERO = [0, 0, 0], CREASE = Math.cos((28 * Math.PI) / 180); // two faces that meet at less than 28 degrees count as one round surface

// ---- runs of pipe and duct
const lengths = (P) => { const s = [0]; for (let i = 1; i < P.length; i++) s.push(s[i - 1] + len(sub(P[i], P[i - 1]))); return s; };
const at = (P, S, s) => { let i = 0; while (i < P.length - 2 && s > S[i + 1]) i++; const d = S[i + 1] - S[i]; return mix(P[i], P[i + 1], d > 1e-9 ? Math.min(1, Math.max(0, (s - S[i]) / d)) : 0); };
/** two routes with the same number of corners: as they are when they match, else with the corners of both at the same shares of the way */
function paired(a, b) {
  if (!b) return [a, null]; if (a.length === b.length) return [a, b]; const A = lengths(a), B = lengths(b), LA = A.at(-1) || 1, LB = B.at(-1) || 1, us = [...new Set([...A.map((s) => s / LA), ...B.map((s) => s / LB)].map((u) => Math.round(u * 1e5) / 1e5))].sort((x, y) => x - y);
  return [us.map((u) => at(a, A, u * LA)), us.map((u) => at(b, B, u * LB))];
}
/** corners -> knots with round bends; the number of knots follows from the number of corners alone */
function knots(P, R, n = 5) {
  const out = [P[0]];
  for (let i = 1; i < P.length - 1; i++) {
    const a = sub(P[i - 1], P[i]), b = sub(P[i + 1], P[i]), la = len(a), lb = len(b), ua = unit(a), ub = unit(b), half = ua && ub ? (Math.PI - Math.acos(Math.max(-1, Math.min(1, dot(ua, ub))))) / 2 : 0, c = ua && ub ? Math.min(la * 0.48, lb * 0.48, R * Math.tan(half)) : 0;
    const p = ua ? add(P[i], ua, c) : P[i], q = ub ? add(P[i], ub, c) : P[i], w = Math.cos(half) || 1; // an arc as a rational curve of second degree
    for (let k = 0; k <= n; k++) { const u = k / n, f = [(1 - u) ** 2, 2 * u * (1 - u) * w, u * u], s = f[0] + f[1] + f[2]; out.push([0, 1, 2].map((j) => (p[j] * f[0] + P[i][j] * f[1] + q[j] * f[2]) / s)); }
  }
  out.push(P.at(-1)); return out;
}
/** frames along the knots that do not twist: { p, t, n, b }; n lies level, so that a duct stands upright */
function frames(K) {
  const T = K.map((_, i) => { for (let d = 0; d < K.length; d++) { const a = Math.max(0, i - 1 - d), b = Math.min(K.length - 1, i + 1 + d), u = i > 0 && i < K.length - 1 ? unit(add(unit(sub(K[i], K[a])) ?? ZERO, unit(sub(K[b], K[i])) ?? ZERO)) : unit(sub(K[b], K[a])); if (u) return u; } return [1, 0, 0]; });
  let n = unit(cross(T[0], [0, 0, 1])) ?? [1, 0, 0]; if (Math.abs(T[0][2]) > 0.98) n = [1, 0, 0];
  return K.map((p, i) => { const t = T[i]; n = unit(sub(n, t.map((v) => v * dot(n, t)))) ?? unit(cross(t, [0, 1, 0])) ?? [1, 0, 0]; return { p, t, n, b: cross(t, n) }; });
}

/** what a block (a piece of furniture, a car, a tree) needs once: its corners with smooth directions and its creases; two faces that meet at less than 40 degrees (or e degrees, when the mesh says so) count as round */
function prepared(B) {
  if (B.ready) return B.ready; const P = [], N = [], I = [], E = new Map(), at = new Map(), key = new Map(), soft = Math.cos((40 * Math.PI) / 180);
  for (const { m, i, k, e: most } of B.s) { const near = most ? Math.cos((most * Math.PI) / 180) : soft; const c = (j) => [m[3 * j], m[3 * j + 1], m[3 * j + 2]], F = [], by = new Map(); for (let t = 0; t < i.length; t += 3) { const [a, b, d] = [c(i[t]), c(i[t + 1]), c(i[t + 2])], n = cross(sub(b, a), sub(d, a)), u = unit(n); F.push([u, n]); if (u) for (let c_ = 0; c_ < 3; c_++) (by.get(i[t + c_]) ?? by.set(i[t + c_], []).get(i[t + c_])).push(t / 3); } key.clear();
    for (let t = 0; t < i.length; t += 3) { const [u] = F[t / 3]; if (!u) continue; for (let e = 0; e < 3; e++) { const j = i[t + e]; let n = ZERO; for (const f of by.get(j)) if (dot(F[f][0], u) > near) n = add(n, F[f][1]); n = unit(n) ?? u; const w = `${j}_${n.map((v) => Math.round(v * 50))}`; let v = key.get(w); if (v === undefined) { v = P.length; key.set(w, v); P.push(c(j)); N.push(n); at.set(v, SKIN[k] ?? 0); } I.push(v); } } }
  void E; return (B.ready = { P, N, I, K: P.map((_, v) => at.get(v)) });
}

/** lines: false leaves out the lines (the lit look alone does not draw them) */
export function builder(moves, lit = false, lines = true) {
  const F = { pos: [], nor: [], off: [], par: [], posB: [], norB: [], offB: [], idx: [] }, L = { a0: [], a1: [], o0: [], o1: [], n0: [], n1: [], q: [], k: [], b0: [], b1: [], ob0: [], ob1: [] }, tri = [], triB = []; let N = 0, id = 0, skin = 0;
  const vert = (p, n, o, r, s, round, pb = p, nb = n, ob = o) => { F.pos.push(p[0], p[1], p[2]); F.nor.push(n[0], n[1], n[2]); F.off.push(o[0], o[1], o[2]); F.par.push(r, s, id, round + 2 * skin); if (moves) { F.posB.push(pb[0], pb[1], pb[2]); F.norB.push(nb[0], nb[1], nb[2]); F.offB.push(ob[0], ob[1], ob[2]); } return N++; };
  /** mode 0: a crease, 1: drawn only while it is an outline, 2: ring of a round part, 3: outline of a round part (o: its direction, side: +1 or -1) */
  const line = (a0, a1, n0, n1, mode = 0, { o0 = ZERO, o1 = ZERO, r = 0, s0 = 0, s1 = 0, side = 0, b0 = a0, b1 = a1, ob0 = o0, ob1 = o1 } = {}) => { if (!lines) return; L.a0.push(a0[0], a0[1], a0[2]); L.a1.push(a1[0], a1[1], a1[2]); L.o0.push(o0[0], o0[1], o0[2]); L.o1.push(o1[0], o1[1], o1[2]); L.n0.push(n0[0], n0[1], n0[2]); L.n1.push(n1[0], n1[1], n1[2]); L.q.push(id, r, s0, s1); L.k.push(mode, side); if (moves) { L.b0.push(...b0); L.b1.push(...b1); L.ob0.push(...ob0); L.ob1.push(...ob1); } };
  const solid = (T, B) => { tri.push(T); if (moves) triB.push(B ?? T); };
  const go = (p, shift) => (typeof shift === 'function' ? shift(p) : add(p, shift)); // to the second route: a step for the whole shape, or a rule that gives every corner its own place (morph)
  const face = (P, n, shift) => { const Q = shift && P.map((p) => go(p, shift)), v = P.map((p, i) => vert(p, n, ZERO, 0, 0, 0, Q?.[i])); for (let i = 1; i + 1 < v.length; i++) { F.idx.push(v[0], v[i], v[i + 1]); solid([P[0], P[i], P[i + 1]], Q && [Q[0], Q[i], Q[i + 1]]); } };

  /** boxes minus boxes: the space is cut into cells at all their planes; a face stands where a full cell meets an empty one, a line where the faces turn */
  function cells(add_, cut = [], shift = null) {
    const C = [0, 1, 2].map((a) => [...new Set([...add_, ...cut].flatMap((b) => [b[2 * a], b[2 * a + 1]]).map((v) => Math.round(v * 1e5) / 1e5))].sort((x, y) => x - y)), n = C.map((c) => c.length - 1), full = new Uint8Array(n[0] * n[1] * n[2]);
    const has = (i, j, k) => i >= 0 && j >= 0 && k >= 0 && i < n[0] && j < n[1] && k < n[2] && full[i + n[0] * (j + n[1] * k)], mid = (a, i) => (C[a][i] + C[a][i + 1]) / 2, within = (b, p) => p.every((v, a) => v > b[2 * a] && v < b[2 * a + 1]);
    for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) { const p = [mid(0, i), mid(1, j), mid(2, k)]; if (add_.some((b) => within(b, p)) && !cut.some((b) => within(b, p))) full[i + n[0] * (j + n[1] * k)] = 1; }
    for (let a = 0; a < 3; a++) {
      const u = (a + 1) % 3, v = (a + 2) % 3, idx = (x, y, z) => { const q = [0, 0, 0]; q[a] = x; q[u] = y; q[v] = z; return has(...q); };
      for (let x = 0; x <= n[a]; x++) for (const s of [1, -1]) { // faces that look along +a or -a, joined to strips
        const on = (y, z) => (s > 0 ? idx(x - 1, y, z) && !idx(x, y, z) : idx(x, y, z) && !idx(x - 1, y, z)), done = new Set(), nrm = [0, 0, 0]; nrm[a] = s;
        for (let z = 0; z < n[v]; z++) for (let y = 0; y < n[u]; y++) {
          if (done.has(y + n[u] * z) || !on(y, z)) continue; let e = y + 1, w = z + 1; while (e < n[u] && on(e, z) && !done.has(e + n[u] * z)) e++; grow: while (w < n[v]) { for (let q = y; q < e; q++) if (!on(q, w) || done.has(q + n[u] * w)) break grow; w++; }
          for (let p = z; p < w; p++) for (let q = y; q < e; q++) done.add(q + n[u] * p);
          const P = [[y, z], [e, z], [e, w], [y, w]].map(([q, p]) => { const o = [0, 0, 0]; o[a] = C[a][x]; o[u] = C[u][q]; o[v] = C[v][p]; return o; }); face(s > 0 ? P : P.reverse(), nrm, shift);
        }
      }
      for (let y = 0; y <= n[u]; y++) for (let z = 0; z <= n[v]; z++) { // lines along a: the four cells around them say whether the surface turns there
        let from = null, was = ''; const end = (x) => { if (from === null) return; const p = [0, 0, 0], q = [0, 0, 0]; p[u] = q[u] = C[u][y]; p[v] = q[v] = C[v][z]; p[a] = C[a][from]; q[a] = C[a][x]; const [n0, n1] = was.split('|').map((t) => t.split(',').map(Number)); line(p, q, n0, n1, 0, shift ? { b0: go(p, shift), b1: go(q, shift) } : undefined); from = null; };
        for (let x = 0; x <= n[a]; x++) {
          const c = x < n[a] ? [idx(x, y - 1, z - 1), idx(x, y, z - 1), idx(x, y, z), idx(x, y - 1, z)].map(Boolean) : [false, false, false, false], m = c.filter(Boolean).length, turn = m === 1 || m === 3 || (m === 2 && c[0] === c[2]); let key = '';
          if (turn) { const k = m === 1 ? c.indexOf(true) : m === 3 ? c.indexOf(false) : 0, su = k === 0 || k === 3 ? 1 : -1, sv = k < 2 ? 1 : -1, sg = m === 3 ? -1 : 1, A = [0, 0, 0], B = [0, 0, 0]; A[u] = su * sg; B[v] = sv * sg; key = `${A}|${B}`; }
          if (key !== was || x === n[a]) { end(x); was = key; from = key ? x : null; }
        }
      }
    }
  }

  /** any closed mesh: faces as they are, lines where two faces meet at an angle, and hidden candidates for outlines on round surfaces */
  function mesh(V, I, shift = null) {
    const P = (i) => [V[3 * i], V[3 * i + 1], V[3 * i + 2]], E = new Map(), nrm = [];
    for (let t = 0; t < I.length; t += 3) { const [a, b, c] = [I[t], I[t + 1], I[t + 2]], n = unit(cross(sub(P(b), P(a)), sub(P(c), P(a)))); nrm.push(n); if (!n) continue; face([P(a), P(b), P(c)], n, shift); if (lines) for (const [i, j] of [[a, b], [b, c], [c, a]]) { const k = i < j ? `${i}_${j}` : `${j}_${i}`; (E.get(k) ?? E.set(k, []).get(k)).push(t / 3); } }
    for (const [k, T] of E) { const [i, j] = k.split('_').map(Number), n0 = nrm[T[0]], n1 = T[1] === undefined ? n0.map((v) => -v) : nrm[T[1]]; if (!n0 || !n1) continue; const c = dot(n0, n1); if (c > 0.9999) continue; line(P(i), P(j), n0, n1, c > CREASE ? 1 : 0, shift ? { b0: go(P(i), shift), b1: go(P(j), shift) } : undefined); }
  }
  /** a polygon pushed along w */
  function prism(ring, w, shift) {
    const n = unit(ring.reduce((s, p, i) => add(s, cross(p, ring[(i + 1) % ring.length])), ZERO)) ?? [0, 0, 1], P = dot(n, w) > 0 ? [...ring].reverse() : ring, V = [...P, ...P.map((p) => add(p, w))].flat(), m = P.length, I = [];
    for (const [a, b, c] of ears(P)) I.push(a, b, c, a + m, c + m, b + m); for (let i = 0; i < m; i++) { const j = (i + 1) % m; I.push(i, i + m, j, j, i + m, j + m); }
    mesh(V, I, shift);
  }

  /** a run: round pipe or conduit, or a duct with corners */
  function runOf({ t: path, r, R }, second, { socket = 0, sides = 0, bends = 5 } = {}) {
    const [ca, cb] = paired(path, second?.t), box = Array.isArray(r), rad = box ? Math.hypot(r[0], r[1]) / 2 : r, bend = R || (box ? r[0] * 0.75 : r * 3), A = knots(ca, bend, bends), B = cb && knots(cb, second.R || bend, bends), fa = frames(A), fb = B && frames(B), S = lengths(A), all = S.at(-1) || 1, last = A.length - 1, n = sides || (lit ? (rad > 0.12 ? 16 : rad > 0.05 ? 9 : 6) : rad > 0.12 ? 20 : rad > 0.05 ? 14 : 10);
    const ring = box ? [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([x, y]) => [(x * r[0]) / 2 / rad, (y * r[1]) / 2 / rad]) : Array.from({ length: n }, (_, i) => [Math.cos((i / n) * 2 * Math.PI), Math.sin((i / n) * 2 * Math.PI)]), dir = (f, [x, y]) => [0, 1, 2].map((k) => f.n[k] * x + f.b[k] * y), full = (f, q, k) => add(f.p, dir(f, q), k);
    const tubeOf = (rows, k, round) => { // rows: [knot place, frames]
      const at_ = box ? null : rows.map((w) => ring.map((q) => { const o = dir(w.a, q), ob = w.b && dir(w.b, q); return vert(w.a.p, o, o, rad * k, w.s, round, w.b?.p, ob, ob); })); // a round run: neighbors share their corners
      for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j < ring.length; j++) {
        const q = [ring[j], ring[(j + 1) % ring.length]], f = [rows[i], rows[i + 1]], flat = box && unit([(q[0][0] + q[1][0]) / 2, (q[0][1] + q[1][1]) / 2, 0]), v = at_ ? [at_[i][j], at_[i][(j + 1) % ring.length], at_[i + 1][(j + 1) % ring.length], at_[i + 1][j]] : [];
        if (box) for (const [e, c] of [[0, 0], [0, 1], [1, 1], [1, 0]]) { const w = f[e], o = dir(w.a, q[c]), m = dir(w.a, flat), ob = w.b && dir(w.b, q[c]); v.push(vert(w.a.p, m, o, rad * k, w.s, round, w.b?.p, w.b && dir(w.b, flat), ob)); }
        F.idx.push(v[0], v[1], v[2], v[0], v[2], v[3]); if (k === 1) { const c = (w) => [full(f[0][w], q[0], rad), full(f[0][w], q[1], rad), full(f[1][w], q[1], rad), full(f[1][w], q[0], rad)], a = c('a'), b = f[0].b && c('b'); solid([a[0], a[1], a[2]], b && [b[0], b[1], b[2]]); solid([a[0], a[2], a[3]], b && [b[0], b[2], b[3]]); }
        if (box) { const nx = ring[(j + 2) % ring.length], next = unit([(q[1][0] + nx[0]) / 2, (q[1][1] + nx[1]) / 2, 0]); line(f[0].a.p, f[1].a.p, dir(f[0].a, flat), dir(f[0].a, next), 0, { o0: dir(f[0].a, q[1]), o1: dir(f[1].a, q[1]), r: rad * k, s0: f[0].s, s1: f[1].s, b0: f[0].b?.p, b1: f[1].b?.p, ob0: f[0].b && dir(f[0].b, q[1]), ob1: f[1].b && dir(f[1].b, q[1]) }); }
      }
      if (!box) for (let i = 0; i + 1 < rows.length; i++) for (const side of [1, -1]) line(rows[i].a.p, rows[i + 1].a.p, [0, 0, 1], [0, 0, 1], 3, { o0: rows[i].a.t, o1: rows[i + 1].a.t, r: rad * k, s0: rows[i].s, s1: rows[i + 1].s, side, b0: rows[i].b?.p, b1: rows[i + 1].b?.p, ob0: rows[i].b?.t, ob1: rows[i + 1].b?.t });
    };
    const cap = (w, sg, k, close) => { // the end of a run or of a socket: a disc and its ring
      const t = w.a.t.map((v) => v * sg), tb = w.b?.t.map((v) => v * sg);
      if (close) { const c = vert(w.a.p, t, ZERO, 0, w.s, 0, w.b?.p, tb, ZERO), v = ring.map((q) => vert(w.a.p, t, dir(w.a, q), rad * k, w.s, box ? 0 : 1, w.b?.p, tb, w.b && dir(w.b, q))); for (let j = 0; j < v.length; j++) { const e = v[(j + 1) % v.length]; F.idx.push(...(sg > 0 ? [c, v[j], e] : [c, e, v[j]])); if (k === 1) { const c = (g) => { const P = [g.p, full(g, ring[j], rad), full(g, ring[(j + 1) % v.length], rad)]; return sg > 0 ? P : [P[0], P[2], P[1]]; }; solid(c(w.a), w.b && c(w.b)); } } }
      ring.forEach((q, j) => { const e = ring[(j + 1) % ring.length], o0 = dir(w.a, q), o1 = dir(w.a, e); line(w.a.p, w.a.p, t, unit(add(o0, o1)), box ? 0 : 2, { o0, o1, r: rad * k, s0: w.s, s1: w.s, b0: w.b?.p, b1: w.b?.p, ob0: w.b && dir(w.b, q), ob1: w.b && dir(w.b, e) }); });
    };
    const place = (i) => ({ a: fa[i], b: fb?.[i], s: S[i] / all }), rows = A.map((_, i) => place(i)); tubeOf(rows, 1, box ? 0 : 1); cap(rows[0], -1, 1, true); cap(rows[last], 1, 1, true);
    if (!box && socket && (!lit || rad > 0.1)) { // fittings: a wider sleeve around every bend, and at both ends of a run
      const between = (s) => { let i = 0; while (i < last - 1 && s > S[i + 1]) i++; const d = S[i + 1] - S[i], u = d > 1e-9 ? (s - S[i]) / d : 0, f = (g) => ({ p: mix(g[i].p, g[i + 1].p, u), t: unit(mix(g[i].t, g[i + 1].t, u)) ?? g[i].t, n: unit(mix(g[i].n, g[i + 1].n, u)) ?? g[i].n, b: unit(mix(g[i].b, g[i + 1].b, u)) ?? g[i].b }); return { a: f(fa), b: fb ? f(fb) : undefined, s: s / all }; };
      const w = Math.min(rad * 1.5, all / 6), sleeve = (s0, s1) => { if (s1 - s0 < 1e-3) return; const inner = S.map((s, i) => [s, i]).filter(([s]) => s > s0 + 1e-3 && s < s1 - 1e-3).map(([, i]) => place(i)), R_ = [between(s0), ...inner, between(s1)]; tubeOf(R_, 1 + socket, 1); cap(R_[0], -1, 1 + socket, true); cap(R_.at(-1), 1, 1 + socket, true); };
      for (let i = 1, c = 0; i < ca.length - 1; i++, c++) { const a = 1 + c * (bends + 1), b = a + bends; if (S[b] - S[a] > rad * 0.4) sleeve(Math.max(0, S[a] - w), Math.min(all, S[b] + w)); }
    }
  }

  /** a block in its place: turned by r degrees about z, m: mirrored, then moved to at */
  function block({ u, at: [x, y, z], r = 0, m = 0, k: own }, B, second) {
    const { P, N: D, I, K } = prepared(B), a = (r * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), f = m ? -1 : 1, turn = (p) => { const q = p[0] * f; return [q * c - p[1] * s, q * s + p[1] * c, p[2]]; }, Q = P.map((p) => { const q = turn(p); return [q[0] + x, q[1] + y, q[2] + z]; }), first = N, go = second && sub(second.at, [x, y, z]), mine = SKIN[own], QB = go && Q.map((p) => add(p, go)); void u;
    Q.forEach((p, i) => { skin = mine !== undefined && NO_COLOR.has(K[i]) ? mine : K[i]; vert(p, turn(D[i]), ZERO, 0, 0, 0, QB?.[i]); }); for (let i = 0; i < I.length; i += 3) { const [j, k, l] = m ? [I[i], I[i + 2], I[i + 1]] : [I[i], I[i + 1], I[i + 2]]; F.idx.push(first + j, first + k, first + l); solid([Q[j], Q[k], Q[l]], QB && [QB[j], QB[k], QB[l]]); }
  }

  /** a part with `morph` takes another shape on its second route: a box becomes the other box, an outline the other outline with the same number of points */
  const other = (s, t) => { if (s.b) { const [A] = s.b, [B] = t.b; return (p) => p.map((v, a) => B[2 * a] + ((v - A[2 * a]) * (B[2 * a + 1] - B[2 * a])) / (A[2 * a + 1] - A[2 * a])); } const to = new Map(s.p.flatMap((p, i) => [[`${p}`, t.p[i]], [`${add(p, s.v)}`, add(t.p[i], t.v)]])); return (p) => to.get(`${p}`); };

  /** a box that has another size on its second route changes its size too, also without `morph` */
  const grows = (s, t) => s.b?.length === 1 && t.b?.length === 1 && [0, 2, 4].some((a) => Math.abs(t.b[0][a + 1] - t.b[0][a] - s.b[0][a + 1] + s.b[0][a]) > 1e-3);

  return {
    F, L, moves, tri, triB,
    /** all shapes of one element; returns its triangles for the cutter */
    element(e, i, look = {}) {
      id = i; const from = tri.length; e.s.forEach((s, k) => { const t = e.s2?.[k]; skin = lit ? skinOf(e, s) : 0; if (s.u) block(s, s.block, t); else if (t && (e.morph ? s.b || s.p : grows(s, t))) s.b ? cells(s.b, s.v, other(s, t)) : prism(s.p, s.v, other(s, t)); else if (s.b) cells(s.b, s.v, t?.b && sub([t.b[0][0], t.b[0][2], t.b[0][4]], [s.b[0][0], s.b[0][2], s.b[0][4]])); else if (s.t) runOf(s, t?.t ? t : null, look); else if (s.p) prism(s.p, s.v, t?.p && sub(t.p[0], s.p[0])); else mesh(s.m, s.i, t?.m && sub(t.m.slice(0, 3), s.m.slice(0, 3))); });
      return [from, tri.length];
    },
    done() {
      const G = new BufferGeometry(), f = (name, a, n) => G.setAttribute(name, new BufferAttribute(new Float32Array(a), n)), h = (name, a) => G.setAttribute(name, new BufferAttribute(short(a), 3, true));
      f('position', F.pos, 3); h('aN', F.nor); h('aO', F.off); f('aP', F.par, 4); if (moves) { f('aB', F.posB, 3); h('aNB', F.norB); h('aOB', F.offB); } G.setIndex(N > 65535 ? new BufferAttribute(new Uint32Array(F.idx), 1) : new BufferAttribute(new Uint16Array(F.idx), 1));
      if (!lines) return { faces: G, lines: null, count: { corners: N, triangles: F.idx.length / 3, lines: 0 } };
      const E = quads(), m = L.k.length / 2, g = (name, a, n) => E.setAttribute(name, new InstancedBufferAttribute(new Float32Array(a), n)), j = (name, a) => E.setAttribute(name, new InstancedBufferAttribute(short(a), 3, true));
      g('a0', L.a0, 3); g('a1', L.a1, 3); j('o0', L.o0); j('o1', L.o1); j('n0', L.n0); j('n1', L.n1); g('aQ', L.q, 4); g('aK', L.k, 2); if (moves) { g('b0', L.b0, 3); g('b1', L.b1, 3); j('ob0', L.ob0); j('ob1', L.ob1); } E.instanceCount = m; return { faces: G, lines: E, count: { corners: N, triangles: F.idx.length / 3, lines: m } };
    },
  };
}

/** directions in two bytes a number */
const short = (a) => { const f = new Int16Array(a.length); for (let i = 0; i < f.length; i++) f[i] = Math.round(a[i] * 32767); return f; };

/** the four corners of a line on the screen: x = which end, y = which side */
export function quads() { const E = new InstancedBufferGeometry(); E.setAttribute('position', new BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]), 3)); E.setIndex([0, 1, 2, 0, 2, 3]); return E; }
/** room for lines that change from picture to picture: cut lines, grids, levels, the section box */
export function lineRoom(max) { const E = quads(), at_ = {}; for (const [n, k] of [['a0', 3], ['a1', 3], ['aQ', 4], ['aC', 4]]) { const a = new InstancedBufferAttribute(new Float32Array(max * k), k); a.setUsage(DynamicDrawUsage); E.setAttribute(n, a); at_[n] = a; } E.instanceCount = 0; return { geometry: E, at: at_, max }; }

/** ears of a plane polygon in space, as corner numbers */
function ears(P) {
  const n = unit(P.reduce((s, p, i) => add(s, cross(p, P[(i + 1) % P.length])), ZERO)) ?? [0, 0, 1], a = [0, 1, 2].reduce((m, k) => (Math.abs(n[k]) > Math.abs(n[m]) ? k : m), 0), sg = n[a] > 0 ? 1 : -1, q = P.map((p) => [p[(a + 1) % 3], p[(a + 2) % 3]]), id = P.map((_, i) => i), out = [], turn = (i, j, k) => ((q[j][0] - q[i][0]) * (q[k][1] - q[i][1]) - (q[j][1] - q[i][1]) * (q[k][0] - q[i][0])) * sg;
  let guard = 0; while (id.length > 3 && guard++ < 2000) { const m = id.length; let hit = false; for (let k = 0; k < m; k++) { const [i, j, l] = [id[(k + m - 1) % m], id[k], id[(k + 1) % m]]; if (turn(i, j, l) <= 1e-12) continue; if (id.some((o) => o !== i && o !== j && o !== l && turn(i, j, o) > 0 && turn(j, l, o) > 0 && turn(l, i, o) > 0)) continue; out.push([i, j, l]); id.splice(k, 1); hit = true; break; } if (!hit) break; }
  if (id.length === 3) out.push([...id]); return out;
}
