// One merged mesh out of many flat faces. Every vertex carries its layer, its material and its place on the face: one draw call then moves, colors and
// lights all parts (skin.js). Two buffers: everything solid, and glass. Points are given in units of `scale` and stored in units of the scene.
import { ShapeUtils, Vector2 } from 'three';

const sub = (p, q) => [p[0] - q[0], p[1] - q[1], p[2] - q[2]], len = (p) => Math.hypot(...p), cross = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]], dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2], f = (v, ...a) => (typeof v === 'function' ? v(...a) : v);
const SIDES = [[4, 5, 6, 7], [0, 1, 2, 3], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]], middle = (q) => [0, 1, 2].map((k) => q.reduce((s, p) => s + p[k], 0) / q.length);

/** by: key -> layer { i, travel, spread }; style(key, glass) -> [material, color, fourth number: density of glass, or the share of the evening light (100 = 1)] */
export function builder({ by, style, hulls = false }) {
  const buffer = () => ({ pos: [], nor: [], col: [], edge: [], off: [], lay: [], idx: [] }), solid = buffer(), clear = buffer(), pieces = []; let b = solid, now = null, tint = [], kind = 0, S = 1;
  /** A new piece of a layer: d = its place in the order of arrival (0..1), o = extra way of its own (scene units), g = direction of the wood fibre, s = seed. */
  const P = (key, { d = 0, o = [0, 0, 0], g = 0, s = pieces.length % 251, glass = false } = {}) => { const l = by[key], [k, c, e] = style(key, glass); b = glass ? clear : solid; kind = k; tint = [(c >> 16) & 255, (c >> 8) & 255, c & 255, e]; now = { key, layer: l.i, delay: (d * l.spread) / l.travel, off: o, grain: g, seed: s, glass, from: b.idx.length, to: 0, lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9], hulls: [] }; pieces.push(now); };
  const vert = (p, n, s, t, a, c) => { b.pos.push(...p); b.nor.push(n[0] * 127, n[1] * 127, n[2] * 127, 0); b.col.push(...tint); b.edge.push(s, t, a, c); b.off.push(...now.off, now.delay); b.lay.push(now.layer, kind, now.seed, now.grain); for (let k = 0; k < 3; k++) { now.lo[k] = Math.min(now.lo[k], p[k]); now.hi[k] = Math.max(now.hi[k], p[k]); } };
  const hull = (q) => { if (hulls) now.hulls.push(q.map((p) => p.map((v) => v * S))); };
  /** One flat face p0..p3; mid: a point behind it (turns the face outward); ns: a normal per corner for round parts; seam: sides 0..3 without an edge */
  function quad(p, mid = null, ns = null, seam = 0) {
    p = p.map((q) => q.map((v) => v * S)); if (mid) mid = mid.map((v) => v * S);
    let n = cross(sub(p[2], p[0]), sub(p[3], p[1])); const l = len(n); if (l < 1e-6) return; n = n.map((v) => v / l); if (mid && dot(n, sub(p[0], mid)) < 0) { p = [p[1], p[0], p[3], p[2]]; if (ns) ns = [ns[1], ns[0], ns[3], ns[2]]; n = n.map((v) => -v); seam = (seam & 5) | ((seam & 2) << 2) | ((seam & 8) >> 2); }
    let a = (len(sub(p[1], p[0])) + len(sub(p[2], p[3]))) / 2, c = (len(sub(p[3], p[0])) + len(sub(p[2], p[1]))) / 2; const s0 = seam & 8 ? 1e3 : 0, t0 = seam & 1 ? 1e3 : 0, A = a + s0 + (seam & 2 ? 1e3 : 0), C = c + t0 + (seam & 4 ? 1e3 : 0), i = b.pos.length / 3; a += s0; c += t0;
    vert(p[0], ns?.[0] ?? n, s0, t0, A, C); vert(p[1], ns?.[1] ?? n, a, t0, A, C); vert(p[2], ns?.[2] ?? n, a, c, A, C); vert(p[3], ns?.[3] ?? n, s0, c, A, C); b.idx.push(i, i + 1, i + 2, i, i + 2, i + 3); now.to = b.idx.length;
  }
  /** Six faces between eight corners: four below, four above in the same order. */
  function block(q, skip = []) { const mid = middle(q); SIDES.forEach((e, i) => { if (!skip.includes(i)) quad(e.map((k) => q[k]), mid); }); hull(q); }
  /** A block between x0..x1 (numbers or functions of y), y0..y1 and z0..z1 (numbers or functions of x and y). seam: sides that are cut or hidden */
  function box(x0, x1, y0, y1, z0, z1, seam = {}) {
    const c = (i, j, k) => { const y = j ? y1 : y0, x = f(i ? x1 : x0, y); return [x, y, f(k ? z1 : z0, x, y)]; }, q = [c(0, 0, 0), c(1, 0, 0), c(1, 1, 0), c(0, 1, 0), c(0, 0, 1), c(1, 0, 1), c(1, 1, 1), c(0, 1, 1)], mid = middle(q), flat = (seam.y0 ? 1 : 0) | (seam.x1 ? 2 : 0) | (seam.y1 ? 4 : 0) | (seam.x0 ? 8 : 0);
    quad([q[4], q[5], q[6], q[7]], mid, null, flat); if (!seam.z0) quad([q[0], q[1], q[2], q[3]], mid, null, flat); const up = (seam.x0 ? 8 : 0) | (seam.x1 ? 2 : 0); if (!seam.y0) quad([q[0], q[1], q[5], q[4]], mid, null, up); if (!seam.x1) quad([q[1], q[2], q[6], q[5]], mid); if (!seam.y1) quad([q[3], q[2], q[6], q[7]], mid, null, up); if (!seam.x0) quad([q[3], q[0], q[4], q[7]], mid); hull(q);
  }
  /** A thin face with two sides, for folded sheet and panes. */
  function face(p) { const n = cross(sub(p[2], p[0]), sub(p[3], p[1])), l = len(n) || 1; quad(p); if (hulls) hull([...p.map((q) => q.map((v, k) => v - ((n[k] / l) * 0.1) / S)), ...p.map((q) => q.map((v, k) => v + ((n[k] / l) * 0.1) / S))]); }
  /** A bar of square section between two points (upright faces). */
  function bar(p, q, w, h = w) { const d = sub(q, p), l = Math.hypot(d[0], d[1]) || 1, sx = (-d[1] / l) * w / 2, sy = (d[0] / l) * w / 2, r = (e, s, t) => [e[0] + sx * s, e[1] + sy * s, e[2] + t * h / 2]; block([r(p, -1, -1), r(q, -1, -1), r(q, 1, -1), r(p, 1, -1), r(p, -1, 1), r(q, -1, 1), r(q, 1, 1), r(p, 1, 1)]); }
  /** A plate over an outline in plan (counter-clockwise); z0, z1: numbers or functions of x and y; cut(p, q): true for a side that is a cut through the building or hidden; holes: outlines of openings */
  function plate(line, z0, z1, { cut = () => false, below = true, holes = [] } = {}) {
    const n = line.length, all = [line, ...holes].flat(), top = all.map(([x, y]) => [x, y, f(z1, x, y)]), low = all.map(([x, y]) => [x, y, f(z0, x, y)]), T = ShapeUtils.triangulateShape(line.map(([x, y]) => new Vector2(x, y)), holes.map((h) => h.map(([x, y]) => new Vector2(x, y))));
    const flat = (P3, up) => { const q = P3.map((p) => p.map((v) => v * S)); let m = cross(sub(q[T[0][1]], q[T[0][0]]), sub(q[T[0][2]], q[T[0][0]])); const l = len(m), s = m[2] > 0 === up ? 1 : -1; m = m.map((v) => (v / l) * s); const i = b.pos.length / 3; q.forEach((p) => vert(p, m, 2e3, 2e3, 4e3, 4e3)); for (const t of T) b.idx.push(...(s > 0 ? t : [t[0], t[2], t[1]]).map((k) => k + i)); now.to = b.idx.length; };
    flat(top, true); if (below) flat(low, false); for (let i = 0; i < n; i++) { const j = (i + 1) % n; if (cut(line[i], line[j])) continue; const [ax, ay] = line[i], [bx, by_] = line[j]; quad([low[i], low[j], top[j], top[i]], [(ax + bx) / 2 - (by_ - ay), (ay + by_) / 2 + (bx - ax), (low[i][2] + top[j][2]) / 2]); }
    let k = n; for (const h of holes) { const m = h.length, turn = h.reduce((a, p, i) => { const q = h[(i + 1) % m]; return a + p[0] * q[1] - q[0] * p[1]; }, 0) > 0 ? 1 : -1; for (let i = 0; i < m; i++) { const [a, c] = [k + i, k + ((i + 1) % m)], [ax, ay] = h[i], [bx, by_] = h[(i + 1) % m]; quad([low[a], low[c], top[c], top[a]], [(ax + bx) / 2 + (by_ - ay) * turn, (ay + by_) / 2 - (bx - ax) * turn, (low[a][2] + top[c][2]) / 2]); } k += m; }
    if (hulls) for (const t of T) hull([...t.map((k) => low[k]), ...t.map((k) => top[k])]);
  }
  /** A flat piece of any outline that stands upright: line: points (distance along d, height), a: its zero in plan, d: direction in plan, o: thickness as a way in plan */
  function board(line, a, d, o) {
    const at = (k, t) => [a[0] + d[0] * line[k][0] + o[0] * t, a[1] + d[1] * line[k][0] + o[1] * t, line[k][1]], T = ShapeUtils.triangulateShape(line.map(([x, y]) => new Vector2(x, y)), []), n = line.length, turn = line.reduce((s, p, i) => { const q = line[(i + 1) % n]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) > 0 ? 1 : -1, l = Math.hypot(o[0], o[1]);
    for (const t of [0, 1]) { const m = [(o[0] / l) * (t ? 1 : -1), (o[1] / l) * (t ? 1 : -1), 0], i = b.pos.length / 3, right = (d[1] * m[0] - d[0] * m[1]) * turn > 0; line.forEach((_, k) => vert(at(k, t).map((v) => v * S), m, 2e3, 2e3, 4e3, 4e3)); for (const e of T) b.idx.push(...(right ? e : [e[0], e[2], e[1]]).map((k) => k + i)); now.to = b.idx.length; }
    for (let i = 0; i < n; i++) { const j = (i + 1) % n, p = line[i], q = line[j], e = [(p[0] + q[0]) / 2 - (q[1] - p[1]) * turn, (p[1] + q[1]) / 2 + (q[0] - p[0]) * turn]; quad([at(i, 0), at(j, 0), at(j, 1), at(i, 1)], [a[0] + d[0] * e[0] + o[0] / 2, a[1] + d[1] * e[0] + o[1] / 2, e[1]]); }
    if (hulls) for (const e of T) hull([...e.map((k) => at(k, 0)), ...e.map((k) => at(k, 1))]);
  }
  return { solid, clear, pieces, P, quad, block, box, face, bar, plate, board, hull, scale: (s) => { S = s; }, get at() { return now; } };
}
