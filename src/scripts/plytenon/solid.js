// Closed solids for timber joints, without three.js: a part is either a set of boxes with cuts, or a stack of slabs along x whose outlines
// are polygons in the (y, z) plane. Both give (1) only outer faces, with every edge shared by two faces, (2) exact pieces for the overlap test.
import { ShapeUtils, Vector2 } from 'three';

const EPS = 1e-6, key = (v) => `${Math.round(v[0] * 1e4)},${Math.round(v[1] * 1e4)},${Math.round(v[2] * 1e4)}`;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const k = Math.hypot(...a) || 1; return [a[0] / k, a[1] / k, a[2] / k]; }, along = (p, m, d) => [p[0] + m[0] * d, p[1] + m[1] * d, p[2] + m[2] * d];
export const area = (l) => l.reduce((s, p, i) => { const q = l[(i + 1) % l.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;

/** Boxes [x0, x1, y0, y1, z0, z1]: everything in `add` that is not in `cut`. */
export function carve(add, cut = []) {
  const at = [0, 1, 2].map((k) => [...new Set([...add, ...cut].flatMap((b) => [b[2 * k], b[2 * k + 1]]))].sort((a, b) => a - b).filter((v, i, l) => !i || v - l[i - 1] > EPS));
  const N = at.map((l) => l.length - 1), inBox = (b, m) => m[0] > b[0] && m[0] < b[1] && m[1] > b[2] && m[1] < b[3] && m[2] > b[4] && m[2] < b[5];
  const full = (i, j, k) => { if (i < 0 || j < 0 || k < 0 || i >= N[0] || j >= N[1] || k >= N[2]) return false; const m = [i, j, k].map((q, c) => (at[c][q] + at[c][q + 1]) / 2); return add.some((b) => inBox(b, m)) && !cut.some((b) => inBox(b, m)); };
  const faces = [], pieces = [];
  for (let i = 0; i < N[0]; i++) for (let j = 0; j < N[1]; j++) for (let k = 0; k < N[2]; k++) {
    if (!full(i, j, k)) continue; const [x0, x1] = [at[0][i], at[0][i + 1]], [y0, y1] = [at[1][j], at[1][j + 1]], [z0, z1] = [at[2][k], at[2][k + 1]];
    pieces.push({ x0, x1, poly: [[y0, z0], [y1, z0], [y1, z1], [y0, z1]] });
    if (!full(i + 1, j, k)) faces.push({ n: [1, 0, 0], loop: [[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]] }); if (!full(i - 1, j, k)) faces.push({ n: [-1, 0, 0], loop: [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]] });
    if (!full(i, j + 1, k)) faces.push({ n: [0, 1, 0], loop: [[x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0]] }); if (!full(i, j - 1, k)) faces.push({ n: [0, -1, 0], loop: [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]] });
    if (!full(i, j, k + 1)) faces.push({ n: [0, 0, 1], loop: [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]] }); if (!full(i, j, k - 1)) faces.push({ n: [0, 0, -1], loop: [[x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [x1, y0, z0]] });
  }
  return { faces, pieces };
}

/** Slabs [x0, x1, 'names of the outlines in it'] from low to high x; outlines: name -> [[y, z], ...], they may share edges but not overlap. */
export function stack(slabs, outlines) {
  const R = Object.fromEntries(Object.entries(outlines).map(([k, l]) => [k, area(l) > 0 ? l : [...l].reverse()])), pts = Object.values(R).flat();
  for (const k of Object.keys(R)) { // a corner of one outline that lies on an edge of another becomes a point of that edge too
    const l = R[k]; R[k] = l.flatMap((p, i) => { const q = l[(i + 1) % l.length], d = [q[0] - p[0], q[1] - p[1]], L = Math.hypot(...d); return [p, ...pts.map((r) => [((r[0] - p[0]) * d[0] + (r[1] - p[1]) * d[1]) / L, Math.abs((r[0] - p[0]) * d[1] - (r[1] - p[1]) * d[0]) / L, r]).filter(([t, h]) => t > 1e-4 && t < L - 1e-4 && h < 1e-4).sort((a, b) => a[0] - b[0]).filter(([t], j, all) => !j || t - all[j - 1][0] > 1e-4).map((e) => e[2])]; });
  }
  const has = slabs.map((s) => s[2].split(' ').filter(Boolean)), faces = [], pieces = [], k2 = (p) => `${Math.round(p[0] * 1e4)},${Math.round(p[1] * 1e4)}`;
  const cap = (x, names, up) => names.forEach((n) => faces.push({ n: [up, 0, 0], loop: (up > 0 ? R[n] : [...R[n]].reverse()).map((p) => [x, ...p]) }));
  slabs.forEach(([x0, x1], i) => {
    cap(x0, has[i].filter((n) => !(i && has[i - 1].includes(n))), -1); cap(x1, has[i].filter((n) => !has[i + 1]?.includes(n)), 1);
    const edges = new Map(); for (const n of has[i]) R[n].forEach((p, j) => { const q = R[n][(j + 1) % R[n].length]; edges.set(`${k2(p)}|${k2(q)}`, [p, q]); });
    for (const [p, q] of edges.values()) { if (edges.has(`${k2(q)}|${k2(p)}`)) continue; const d = [q[0] - p[0], q[1] - p[1]], L = Math.hypot(...d); faces.push({ n: [0, d[1] / L, -d[0] / L], loop: [[x0, ...p], [x0, ...q], [x1, ...q], [x1, ...p]] }); }
    for (const n of has[i]) for (const t of ShapeUtils.triangulateShape(R[n].map((p) => new Vector2(...p)), [])) { const poly = t.map((j) => R[n][j]); if (Math.abs(area(poly)) > EPS) pieces.push({ x0, x1, poly: area(poly) > 0 ? poly : poly.reverse() }); }
  });
  return { faces, pieces };
}

/** Triangles with a chamfer of width r on every outer edge. */
export function bevel(faces, r = 0.1) {
  const E = new Map(), K = faces.map((f) => f.loop.map(key)); faces.forEach((f, a) => f.loop.forEach((v, i) => { const k = `${K[a][i]}|${K[a][(i + 1) % f.loop.length]}`; E.set(k, E.has(k) ? null : [a, i]); }));
  const twin = (a, i) => { const k = K[a]; return E.get(`${k[(i + 1) % k.length]}|${k[i]}`) ?? null; }, inward = (a, i) => { const { loop, n } = faces[a]; return cross(n, unit(sub(loop[(i + 1) % loop.length], loop[i]))); };
  const depth = faces.map((f, a) => f.loop.map((_, i) => { const g = twin(a, i); return g && dot(inward(...g), f.n) < -0.02 ? r : 0; }));
  const C = faces.map((f, a) => f.loop.map((v, i) => { // every corner moves into the face, away from the edges that get a chamfer
    const h = (i + f.loop.length - 1) % f.loop.length, m = inward(a, h), o = inward(a, i), d = depth[a][h], e = depth[a][i], c = dot(m, o); if (1 - c * c < 1e-5) return c > 0 && d === e ? along(v, m, d) : v;
    const y = (e - c * d) / (1 - c * c), x = (d - c * e) / (1 - c * c); return along(along(v, m, x), o, y);
  }));
  const out = { pos: [], nor: [] }, tri = (a, b, c, n) => { const w = cross(sub(b, a), sub(c, a)); if (Math.hypot(...w) < 1e-7) return; const [p, q] = dot(w, n) > 0 ? [b, c] : [c, b]; out.pos.push(...a, ...p, ...q); out.nor.push(...n, ...n, ...n); };
  faces.forEach((f, a) => {
    const l = C[a]; if (l.length === 4) { tri(l[0], l[1], l[2], f.n); tri(l[0], l[2], l[3], f.n); } else { const s = Math.abs(f.n[0]) > 0.7 ? [1, 2] : Math.abs(f.n[1]) > 0.7 ? [0, 2] : [0, 1]; for (const t of ShapeUtils.triangulateShape(l.map((p) => new Vector2(p[s[0]], p[s[1]])), [])) tri(l[t[0]], l[t[1]], l[t[2]], f.n); }
    l.forEach((p, i) => { const g = twin(a, i); if (!g || g[0] < a) return; const [b, j] = g, m = C[b], q = l[(i + 1) % l.length], n = unit([f.n[0] + faces[b].n[0], f.n[1] + faces[b].n[1], f.n[2] + faces[b].n[2]]); tri(q, p, m[(j + 1) % m.length], n); tri(q, m[(j + 1) % m.length], m[j], n); });
  });
  const seen = faces.map((f) => f.loop.map(() => false));
  faces.forEach((f, a) => f.loop.forEach((_, i) => { // the small faces where chamfers meet
    if (seen[a][i]) return; const ring = [], n = [0, 0, 0]; let b = a, j = i;
    while (!seen[b][j]) { seen[b][j] = true; ring.push(C[b][j]); for (let k = 0; k < 3; k++) n[k] += faces[b].n[k]; const g = twin(b, j); if (!g) break; b = g[0]; j = (g[1] + 1) % faces[b].loop.length; }
    const l = ring.filter((p, k) => Math.hypot(...sub(p, ring[(k + 1) % ring.length])) > 1e-6), u = unit(n); for (let k = 1; k + 1 < l.length; k++) tri(l[0], l[k], l[k + 1], u);
  }));
  return out;
}

const clip = (poly, a, b) => { const out = [], side = (p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]); poly.forEach((p, i) => { const q = poly[(i + 1) % poly.length], s = side(p), t = side(q); if (s >= 0) out.push(p); if (s * t < 0) { const u = s / (s - t); out.push([p[0] + u * (q[0] - p[0]), p[1] + u * (q[1] - p[1])]); } }); return out; };
/** Volume that two parts share when they are moved by the offsets d and e. */
export function shared(A, B, d = [0, 0, 0], e = [0, 0, 0]) {
  let v = 0; for (const a of A) for (const b of B) {
    const w = Math.min(a.x1 + d[0], b.x1 + e[0]) - Math.max(a.x0 + d[0], b.x0 + e[0]); if (w <= EPS) continue; let l = a.poly.map((p) => [p[0] + d[1], p[1] + d[2]]); const q = b.poly.map((p) => [p[0] + e[1], p[1] + e[2]]);
    for (let i = 0; i < q.length && l.length > 2; i++) l = clip(l, q[i], q[(i + 1) % q.length]); if (l.length > 2) v += w * Math.abs(area(l));
  }
  return v;
}
export const volume = (pieces) => pieces.reduce((s, p) => s + (p.x1 - p.x0) * Math.abs(area(p.poly)), 0);
