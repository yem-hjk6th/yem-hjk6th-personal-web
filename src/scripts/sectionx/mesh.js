// Boxes, bars, round things as triangles, with what the shader needs per corner: colour and kind of material, place on the panel, and the light
// of the finished house: large floors, ceilings and the long wall read it from a picture (RECTS), all other faces from a list of samples.
import { ShapeUtils, Vector2 } from 'three';
import { car, MAT, people, tree, WIDE } from './house.js';

export const PX = 25, SHEET = [580, 748]; // light picture: pixels per metre, size
// [axis, side, coordinate, from, to, from, to (metres along the two other axes), corner in the picture, pixels per metre]
export const RECTS = [
  [1, -1, WIDE, -2.1, 21, -1.65, 8.1, 0, 0, PX],
  [2, 1, 1.2, 0, 10.5, 0, WIDE, 0, 246, PX], [2, 1, 1.08, -2.1, 0, 0, WIDE, 266, 246, PX], [2, 1, 0, 14.7, 21, 0, WIDE, 322, 246, PX],
  [2, 1, -1.65, -2.1, 12.6, 0, WIDE, 0, 346, PX], [2, 1, 2.7, 14.7, 21, 0, WIDE, 372, 346, PX],
  [2, 1, 3.9, 6.3, 10.5, 0, WIDE, 0, 446, PX], [2, 1, 5.4, 14.7, 21, 0, WIDE, 108, 446, PX], [2, -1, 2.4, 14.7, 21, 0, WIDE, 268, 446, PX], [2, -1, 5.1, 14.7, 20.8, 0, WIDE, 428, 446, PX - 1],
  [2, -1, 6.38, 0, 10.5, 0, WIDE, 0, 546, PX], [2, -1, 3.6, 6.3, 10.5, 0, WIDE, 266, 546, PX], [2, -1, 7.88, 12.65, 21, 0, WIDE, 374, 546, PX - 1],
  [2, -1, 0.9, 0, 10.5, 0, WIDE, 0, 646, PX], [2, -1, 6.38, -2.1, 0, 0, WIDE, 266, 646, PX],
];
const LIT_MAX = 2.6, gold = (h) => { const c = [(h >> 16) & 255, (h >> 8) & 255, h & 255]; return c; };
export { LIT_MAX };

export function builder() {
  const pos = [], nor = [], col = [], lit = [], auv = [], pq = [], samples = []; // lit: index of the sample per corner, -1 none, -2 from the picture, -3 from the picture, added to the daylight
  const sample = (p, n) => { samples.push([...p, ...n]); return samples.length - 1; };
  function vert(p, n, c, kind, l, uv, q) { pos.push(p[0], p[1], p[2]); nor.push(n[0], n[1], n[2]); col.push(c[0], c[1], c[2], kind); lit.push(l); auv.push(uv[0], uv[1]); pq.push(q[0], q[1], q[2], q[3]); }
  const out = {
    pos, nor, col, lit, auv, pq, samples, sample,
    tri(ps, ns, c, kind, ls, qs) { ps.forEach((p, i) => vert(p, ns[i] ?? ns[0], c, kind, ls[i] ?? ls[0], [0, 0], qs?.[i] ?? [0, 0, 1, 1])); },
    /** a face across axis a at coordinate c, looking to side s; in the plane from (u0, v0) to (u1, v1) */
    face(m, a, s, c, u0, u1, v0, v1, light) {
      let [kind, hex] = MAT[m]; const U = a === 0 ? 1 : 0, V = a === 2 ? 1 : 2, at = (u, v) => { const p = [0, 0, 0]; p[a] = c; p[U] = u; p[V] = v; return p; }, n = [0, 0, 0]; n[a] = s;
      if (light && a === 1 && Math.abs(c) < 1e-6 && s < 0 && kind !== 4) kind = kind === 2 ? 11 : 3; // on the section plane: a cut face
      const w = u1 - u0, h = v1 - v0, turn = kind === 2 && (a === 2 && w > 1.5 && h > 1.5 ? false : h > w), q = (u, v) => (turn ? [v - v0, u - u0, h, w] : [u - u0, v - v0, w, h]);
      let r = null, ls = [-1, -1, -1, -1]; const mid = at((u0 + u1) / 2, (v0 + v1) / 2);
      if (light && kind !== 3 && kind !== 11) {
        r = RECTS.find((R) => R[0] === a && R[1] === s && Math.abs(R[2] - c) < 0.03 && mid[U] > R[3] && mid[U] < R[4] && mid[V] > R[5] && mid[V] < R[6] && w * h > 0.25);
        if (r) ls = Array(4).fill(light === 'add' ? -3 : -2); else if (!(a === 1 && s > 0)) { // faces that look into the depth are never seen when the light is on
          const off = (p) => { const o = [...p]; o[a] += s * 0.012; return o; };
          if (Math.max(w, h) < 0.5 || Math.min(w, h) < 0.03 && Math.max(w, h) < 0.9) { const i = sample(off(mid), n); ls = [i, i, i, i]; }
          else if (Math.min(w, h) < 0.12) { const e = 0.08, A = w > h ? [[u0 + w * e, (v0 + v1) / 2], [u1 - w * e, (v0 + v1) / 2]] : [[(u0 + u1) / 2, v0 + h * e], [(u0 + u1) / 2, v1 - h * e]], [i, j] = A.map((p) => sample(off(at(...p)), n)); ls = w > h ? [i, j, j, i] : [i, i, j, j]; }
          else { const e = 0.1; ls = [[e, e], [1 - e, e], [1 - e, 1 - e], [e, 1 - e]].map(([x, y]) => sample(off(at(u0 + w * x, v0 + h * y)), n)); }
        }
      }
      const P = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]], uv = P.map(([u, v]) => (r ? [(r[7] + 0.5 + (u - r[3]) * r[9]) / SHEET[0], (r[8] + 0.5 + (v - r[5]) * r[9]) / SHEET[1]] : [0, 0]));
      const flip = (a === 1 ? -1 : 1) * s < 0, order = flip ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3], C = gold(hex); for (const i of order) vert(at(...P[i]), n, C, kind, ls[i], uv[i], q(...P[i]));
    },
    box([m, x0, x1, y0, y1, z0, z1], light = false) {
      for (const s of [-1, 1]) { out.face(m, 0, s, s < 0 ? x0 : x1, y0, y1, z0, z1, light); out.face(m, 1, s, s < 0 ? y0 : y1, x0, x1, z0, z1, light); out.face(m, 2, s, s < 0 ? z0 : z1, x0, x1, y0, y1, light); }
    },
    bar({ m, p, q, w, h }, light = false) { // bar in a plane along the house: w wide (y), h high
      const [kind, hex] = MAT[m], c = gold(hex), dx = q[0] - p[0], dy = q[1] - p[1], dz = q[2] - p[2], L = Math.hypot(dx, dy, dz), t = [dx / L, dy / L, dz / L]; let y = Math.abs(t[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
      const cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], nz = cr(t, y), l = Math.hypot(...nz), up = nz.map((v) => v / l), sd = cr(up, t);
      const at = (e, i, j) => [0, 1, 2].map((k) => (e ? q : p)[k] + sd[k] * (i * w) / 2 + up[k] * (j * h) / 2), ends = light ? [0.1, 0.9].map((u) => sample([0, 1, 2].map((k) => p[k] + (q[k] - p[k]) * u - sd[k] * (w / 2 + 0.01)), [0, -1, 0])) : [-1, -1];
      const quad = (P, n, es) => { for (const i of [0, 1, 2, 0, 2, 3]) vert(P[i], n, c, kind, ends[es[i]], [0, 0], [es[i] * L, i > 1 ? 1 : 0, L, 1]); }, neg = (v) => v.map((x) => -x);
      quad([at(0, -1, 1), at(1, -1, 1), at(1, 1, 1), at(0, 1, 1)], up, [0, 1, 1, 0]); quad([at(0, 1, -1), at(1, 1, -1), at(1, -1, -1), at(0, -1, -1)], neg(up), [0, 1, 1, 0]);
      quad([at(0, 1, 1), at(1, 1, 1), at(1, 1, -1), at(0, 1, -1)], sd, [0, 1, 1, 0]); quad([at(0, -1, -1), at(1, -1, -1), at(1, -1, 1), at(0, -1, 1)], neg(sd), [0, 1, 1, 0]);
      quad([at(0, -1, -1), at(0, -1, 1), at(0, 1, 1), at(0, 1, -1)], neg(t), [0, 0, 0, 0]); quad([at(1, -1, -1), at(1, 1, -1), at(1, 1, 1), at(1, -1, 1)], t, [1, 1, 1, 1]);
    },
    /** round body around an axis (0 x, 1 y, 2 z): rings [distance along the axis, radius]; light: 1 = a sample per corner that can be seen, 2 = one for all */
    lathe(m, at, axis, rings, n = 20, light = 0) {
      const [kind, hex] = MAT[m], c = gold(hex), U = (axis + 1) % 3, V = (axis + 2) % 3, P = (r, i) => { const a = (i / n) * 2 * Math.PI, p = [...at]; p[axis] += r[0]; p[U] += Math.cos(a) * r[1]; p[V] += Math.sin(a) * r[1]; return p; };
      const N = (k, i) => { const A = rings[k], B = rings[k + 1], d = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1, a = (i / n) * 2 * Math.PI, v = [0, 0, 0]; v[axis] = -(B[1] - A[1]) / d; v[U] = (Math.cos(a) * (B[0] - A[0])) / d; v[V] = (Math.sin(a) * (B[0] - A[0])) / d; return v; };
      const all = light === 2 ? sample([at[0], at[1] - Math.max(...rings.map((r) => Math.abs(r[axis === 1 ? 0 : 1]))) - 0.03, at[2] + (axis === 2 ? rings[rings.length - 1][0] / 2 : 0.05)], [0, -1, 0]) : -1;
      const S = rings.map((r, k) => { if (light !== 1) return Array(n).fill(all); const L = Array.from({ length: n }, (_, i) => { const v = N(Math.min(k, rings.length - 2), i), w = N(Math.max(k - 1, 0), i), q = v.map((x, j) => x + w[j]), l = Math.hypot(...q) || 1, nn = q.map((x) => x / l); return nn[1] > 0.3 ? null : sample(P(r, i).map((x, j) => x + nn[j] * 0.012), nn); }); return L.map((q, i) => { for (let d = 0; q === null; d++) q = L[(i + d) % n] ?? L[(i - d + n) % n]; return q; }); });
      for (let k = 0; k + 1 < rings.length; k++) for (let i = 0; i < n; i++) { const j = (i + 1) % n, a = P(rings[k], i), b = P(rings[k], j), e = P(rings[k + 1], j), f = P(rings[k + 1], i), n0 = N(k, i), n1 = N(k, j); out.tri([a, b, e], [n0, n1, n1], c, kind, [S[k][i], S[k][j], S[k + 1][j]]); out.tri([a, e, f], [n0, n1, n0], c, kind, [S[k][i], S[k + 1][j], S[k + 1][i]]); }
    },
    /** flat figure cut out of a sheet, standing across the depth: outline in (x, z) */
    cutout(m, line, at, t, light) {
      const [kind, hex] = MAT[m], c = gold(hex), P = line.map(([x, z]) => [at.x + x, at.z + z]), one = light ? sample([at.x, at.y - 0.04, at.z + 0.62 * at.h], [0, -1, 0]) : -1, front = P.map(() => one);
      for (const f of ShapeUtils.triangulateShape(P.map((p) => new Vector2(...p)), [])) { const [i, j, k] = ShapeUtils.area(f.map((q) => new Vector2(...P[q]))) > 0 ? f : [...f].reverse(); out.tri([i, j, k].map((q) => [P[q][0], at.y, P[q][1]]), [[0, -1, 0]], c, kind, [i, j, k].map((q) => front[q])); out.tri([k, j, i].map((q) => [P[q][0], at.y + t, P[q][1]]), [[0, 1, 0]], c, kind, [-1]); }
      const s = Math.sign(ShapeUtils.area(P.map((p) => new Vector2(...p)))); P.forEach((p, i) => { const q = P[(i + 1) % P.length], j = (i + 1) % P.length, dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz), n = [(s * dz) / l, 0, (-s * dx) / l], a = [p[0], at.y, p[1]], b = [q[0], at.y, q[1]], e = [q[0], at.y + t, q[1]], f = [p[0], at.y + t, p[1]], L = [front[i], front[j]]; if (s > 0) { out.tri([a, e, b], [n], c, kind, [L[0], L[1], L[1]]); out.tri([a, f, e], [n], c, kind, [L[0], L[0], L[1]]); } else { out.tri([a, b, e], [n], c, kind, [L[0], L[1], L[1]]); out.tri([a, e, f], [n], c, kind, [L[0], L[1], L[0]]); } });
    },
  };
  return out;
}

let seed = 11, seed2 = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, rnd2 = () => (seed2 = (seed2 * 16807) % 2147483647) / 2147483647;
/** The tree of the courtyard: five stems and leaves in clusters. */
export function growTree(g) {
  seed = 11; seed2 = 5; const S = [[-0.62, -0.38, 3.5], [-0.25, 0.1, 4.35], [0.1, -0.22, 4.7], [0.42, 0.12, 4.1], [0.68, -0.3, 3.3]], bark = gold(0x6f675c), green = [0x566548, 0x6d7a55, 0x82906a, 0x495741].map(gold);
  for (const [dx, dy, h] of S) {
    const way = (u) => { const k = u * u * (1.6 - 0.6 * u); return [tree.x + dx * (0.12 + 1.02 * k) + 0.07 * Math.sin(5 * u + dx * 9), tree.y + dy * (0.1 + 1.0 * k) + 0.05 * Math.sin(4 * u + dy * 7), tree.z + h * u]; }, n = 14, r = (u) => 0.034 * (1 - 0.72 * u) + 0.004;
    const ring = (u) => { const c = way(u); return Array.from({ length: 6 }, (_, i) => { const a = (i / 6) * 2 * Math.PI; return [[c[0] + Math.cos(a) * r(u), c[1] + Math.sin(a) * r(u), c[2]], [Math.cos(a), Math.sin(a), 0]]; }); };
    for (let i = 0; i < n; i++) { const A = ring(i / n), B = ring((i + 1) / n), c = way((i + 0.5) / n), l = g.sample([c[0], c[1] - 0.05, c[2]], [0, -1, 0]); for (let k = 0; k < 6; k++) { const m = (k + 1) % 6; g.tri([A[k][0], A[m][0], B[m][0]], [A[k][1], A[m][1], B[m][1]], bark, 0, [l]); g.tri([A[k][0], B[m][0], B[k][0]], [A[k][1], B[m][1], B[k][1]], bark, 0, [l]); } }
    for (let c = 0; c < 17; c++) {
      const u = 0.42 + 0.58 * Math.sqrt(rnd()), o = way(u), spread = 0.36 * (1.25 - 0.5 * u), q = [o[0] + spread * (rnd() * 2 - 1), Math.max(2.12, Math.min(3.78, o[1] + spread * (rnd() * 2 - 1))), o[2] + 0.3 * (rnd() - 0.4)], l = g.sample(q, [0, -0.6, 0.8]), hue = green[(rnd() * 4) | 0];
      g.bar({ m: 'D', p: o, q, w: 0.008, h: 0.008 });
      for (let k = 0; k < 27; k++) { // a leaf: two triangles folded along the middle rib; the later ones fill the crown
        const r1 = k < 9 ? rnd : rnd2, p = q.map((v, i) => v + (k < 9 ? 0.15 : 0.25) * (r1() * 2 - 1) * (i === 2 ? 0.8 : 1)), a = r1() * 6.283, tilt = (r1() - 0.35) * 1.1, len = (k < 9 ? 0.075 : 0.09) + 0.05 * r1(); p[0] = Math.min(14.5, p[0]); p[1] = Math.min(3.82, Math.max(2.1, p[1])); const d = [Math.cos(a) * Math.cos(tilt), Math.sin(a) * Math.cos(tilt), Math.sin(tilt)], s = [-Math.sin(a), Math.cos(a), 0], w = len * 0.36, nn = [d[1] * s[2] - d[2] * s[1], d[2] * s[0] - d[0] * s[2], d[0] * s[1] - d[1] * s[0]].map((v) => v * 1); if (nn[2] < 0) nn.forEach((v, i) => { nn[i] = -v; });
        const tip = p.map((v, i) => v + d[i] * len), L = p.map((v, i) => v + d[i] * len * 0.45 + s[i] * w + (i === 2 ? 0.012 : 0)), R = p.map((v, i) => v + d[i] * len * 0.45 - s[i] * w + (i === 2 ? 0.012 : 0)), k2 = 0.85 + 0.3 * r1(), cc = hue.map((v) => Math.min(255, v * k2)); g.tri([p, L, tip], [nn], cc, 12, [l]); g.tri([p, tip, R], [nn], cc, 12, [l]);
      }
    }
  }
}

/** A small round car after the one in the long section: slices along its length; the shader draws windows, doors and wheel houses. No brand. */
const TOP = [[0, 0.586], [0.04, 0.68], [0.166, 0.807], [0.373, 1], [0.58, 1.167], [0.774, 1.297], [0.968, 1.396], [1.217, 1.479], [1.465, 1.523], [1.687, 1.535], [1.908, 1.512], [2.129, 1.452], [2.35, 1.347], [2.571, 1.214], [2.7, 1.155], [2.848, 1.14], [3.014, 1.09], [3.18, 0.987], [3.304, 0.863], [3.387, 0.76], [3.415, 0.655]];
const LOW = [[0, 0.586], [0.0415, 0.434], [0.12, 0.25], [0.24, 0.2], [0.84, 0.165], [2.35, 0.165], [2.95, 0.2], [3.2, 0.27], [3.36, 0.462], [3.415, 0.655]];
export function buildCar(g) {
  const X = [0, 0.015, 0.05, 0.11, 0.18, 0.27, 0.37, 0.48, 0.6, 0.73, 0.87, 1.02, 1.2, 1.4, 1.6, 1.8, 2, 2.15, 2.3, 2.44, 2.57, 2.68, 2.78, 2.9, 3.01, 3.11, 3.2, 3.28, 3.34, 3.38, 3.405, 3.415], on = (L, x) => { let i = 0; while (i < L.length - 2 && x > L[i + 1][0]) i++; const [a, b] = [L[i], L[i + 1]]; return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]); };
  const half = 11, J = half * 2 - 1, C = gold(MAT.R[1]);
  const P = (i, j) => { const x = X[i], s = j < half ? 1 : -1, k = j < half ? j : J - 1 - j, u = Math.abs((2 * x) / 3.415 - 1), w = 0.5 + 0.3 * (1 - u ** 4) ** 0.6, zt = on(TOP, x), zl = on(LOW, x), zb = Math.min(0.88, zl + (zt - zl) * 0.6); let y, z; if (k < 4) { const f = k / 3; y = w * (0.93 + 0.07 * Math.sin((f * Math.PI) / 2)); z = zl + (zb - zl) * f; } else { const a = (((k - 3) / (half - 4)) * Math.PI) / 2; y = w * Math.cos(a) ** 0.62; z = zb + (zt - zb) * Math.sin(a) ** 0.92; } return [x, -s * y, z]; };
  const G = X.map((_, i) => Array.from({ length: J }, (_, j) => P(i, j))), N = (i, j) => { const a = G[Math.max(0, i - 1)][j], b = G[Math.min(X.length - 1, i + 1)][j], c = G[i][Math.max(0, j - 1)], d = G[i][Math.min(J - 1, j + 1)], u = b.map((v, k) => v - a[k]), w = d.map((v, k) => v - c[k]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n) || 1; return n.map((v) => v / l); };
  const Q = G.map((r, i) => r.map((_, j) => N(i, j))), S = G.map((r, i) => { const L = r.slice(0, half).map((p, j) => g.sample([car.x + p[0] + Q[i][j][0] * 0.03, car.y + p[1] + Q[i][j][1] * 0.03, car.z + p[2] * car.flat + Q[i][j][2] * 0.03], Q[i][j])); return r.map((_, j) => L[j < half ? j : J - 1 - j]); });
  for (let i = 0; i + 1 < X.length; i++) for (let j = 0; j + 1 < J; j++) for (const t of [[[i, j], [i + 1, j], [i + 1, j + 1]], [[i, j], [i + 1, j + 1], [i, j + 1]]]) g.tri(t.map(([a, b]) => { const p = G[a][b]; return [car.x + p[0], car.y + p[1], car.z + p[2] * car.flat]; }), t.map(([a, b]) => Q[a][b]), C, MAT.R[0], t.map(([a, b]) => S[a][b]), t.map(([a, b]) => [G[a][b][0], G[a][b][2], G[a][b][1], 0]));
  for (const x of [0.525, 2.674]) for (const s of [-1, 1]) { const at = [car.x + x, car.y + s * 0.68, car.z + 0.3]; g.lathe('K', at, 1, [[-0.1, 0], [-0.1, 0.26], [-0.07, 0.3], [0.07, 0.3], [0.1, 0.26], [0.1, 0]], 26, 2); g.lathe('M', at, 1, [[-0.115, 0], [-0.112, 0.16], [-0.1, 0.19], [0.1, 0.19], [0.112, 0.16], [0.115, 0]], 18, 2); }
}

// two people, outlines traced from the long section: [x from the middle, z] in shares of the height
const line = (q, x0, z0, h) => { const out = []; for (let i = 0; i < q.length; i += 2) out.push([(q[i] - x0) / h, (z0 - q[i + 1]) / h]); return out; };
const FIGURES = [
  line([168, 1680, 172, 1640, 190, 1618, 193, 1560, 190, 1500, 182, 1432, 130, 1415, 140, 1340, 155, 1200, 160, 1110, 165, 1076, 100, 1080, 88, 1060, 92, 1000, 105, 950, 118, 905, 140, 868, 152, 850, 155, 800, 162, 750, 180, 725, 210, 716, 240, 725, 258, 745, 268, 775, 278, 800, 270, 815, 272, 832, 245, 838, 243, 865, 268, 880, 282, 915, 288, 960, 289, 1030, 308, 1055, 300, 1075, 285, 1080, 292, 1120, 305, 1230, 318, 1340, 328, 1430, 295, 1440, 298, 1500, 292, 1560, 300, 1620, 330, 1645, 352, 1668, 345, 1680, 290, 1678, 262, 1652, 246, 1632, 257, 1560, 250, 1490, 240, 1444, 236, 1490, 237, 1560, 228, 1610, 232, 1640, 238, 1678, 215, 1678, 198, 1650, 186, 1655, 184, 1680], 225, 1680, 964),
  line([706, 1645, 703, 1600, 722, 1575, 715, 1520, 690, 1440, 680, 1380, 676, 1325, 612, 1312, 622, 1230, 640, 1130, 655, 1062, 606, 1068, 590, 1045, 598, 1000, 612, 950, 628, 905, 655, 885, 695, 870, 706, 850, 695, 820, 682, 780, 690, 745, 712, 728, 740, 722, 775, 730, 798, 755, 803, 790, 792, 830, 772, 852, 772, 868, 800, 890, 825, 910, 836, 950, 842, 1010, 852, 1080, 858, 1180, 864, 1225, 852, 1258, 835, 1245, 835, 1190, 822, 1130, 815, 1080, 830, 1180, 848, 1300, 818, 1316, 818, 1380, 810, 1440, 815, 1490, 828, 1500, 822, 1530, 802, 1534, 782, 1510, 775, 1450, 758, 1400, 750, 1330, 748, 1400, 745, 1460, 742, 1530, 745, 1570, 758, 1600, 754, 1645], 740, 1645, 923),
];
export const buildPeople = (g) => people.forEach((p) => g.cutout('Y', FIGURES[p.kind].map(([x, z]) => [x * p.h, z * p.h]), p, 0.018, true));
