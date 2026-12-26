// Lanling Station as geometry: the fields of the lattice, the parts around them, and what is there at a given moment. No three.js here.
// Unit: the roof is 160 long; x to the right, y to the back, z up; y = 0 is the front edge of the roof.
import { BARS, D, END, GLASS, H, KNOTS, L, RAILS } from './data.js';
import { clamp, lerp } from '../printcell/pack.js';

export { clamp, D, H, L, lerp };
export const soft = (u) => { u = clamp(u); return u * u * (3 - 2 * u); };
export const MARKS = ['cups', 'stretch', 'depth', 'join', 'lattice'], LAST = MARKS.length - 1;
export const RIM = 1.7, GAP = 1.58, AHEAD = 5.2, GLASS_Y = 1.9; // height of the roof edge at its ends; half the gap between the two halves before they meet; cups in front of the finished station; plane of the glass

// ---- the story: seconds -> place (0 two cups ... 4 lattice); a step begins where the one before it has come to rest
const PLAN = [[0, 0], [2.4, 0], [5.6, 1], [6.3, 1], [8.7, 2], [9.3, 2], [11.1, 3], [11.7, 3], [14.2, 3.86], [15.6, 4]];
export const TOTAL = PLAN[PLAN.length - 1][0];
export const placeAt = (T) => { let i = 0; while (i < PLAN.length - 2 && T >= PLAN[i + 1][0]) i++; const [a, p] = PLAN[i], [b, q] = PLAN[i + 1]; return lerp(p, q, i > 7 ? clamp((T - a) / (b - a)) : soft((T - a) / (b - a))); };
export const STEPS = Object.fromEntries(MARKS.map((k, i) => [k, [i ? PLAN[2 * i - 1][0] : 0, i < LAST ? PLAN[2 * i + 1][0] : TOTAL]])); // name -> first and last second
export const byStep = (T) => { let k = MARKS[0]; for (const n of MARKS) if (T >= STEPS[n][0] - 1e-6) k = n; return k; };
export const timeAt = (s) => { if (s <= 0) return PLAN[1][0]; let a = 0, b = TOTAL; for (let k = 0; k < 30; k++) { const m = (a + b) / 2; if (placeAt(m) < s) a = m; else b = m; } return b; };
/** everything that changes, as numbers from 0 to 1 */
export function state(s, out) {
  out.morph = clamp(s); out.depth = soft(s - 1); out.shell = soft((s - 1) * 3); out.gap = 1 - soft((s - 2) * 1.8); out.glass = soft((s - 2.42) / 0.5); out.light = soft((s - 2.62) / 0.46); out.lattice = clamp((s - 3) / 0.86); out.cups = soft((s - 3.86) / 0.14); return out;
}

// ---- the lattice
const knots = () => { const K = new Map(); for (const [i, j, ...v] of KNOTS) for (let n = 0; n < v.length; n += 3) K.set(`${i},${j + n / 3}`, [v[n] / 100, v[n + 1] / 100, v[n + 2] / 100]); return K; };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
const OUT = [[0, -1, 0.2], [-1, -0.6, -0.8], [0, -1, 0], [0.5, -0.8, -1]]; // which side of each surface faces the square: front, side of the foot, face of the foot, inside of the arch
const hash = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
// open fields in the two feet that show the light behind, read in the render (brighter than their neighbors on both sides): lower corner of the field, then which of its two triangles
const LIT = new Set(['3,-3,1', '3,-4,1', '3,-5,1', '4,-3,1', '2,-5,1', '3,-6,1', '2,-6,1']);

/** corner lists of all parts; every corner: place, normal, normal of its flat field, distance to the three bars of its field, [part, way from the foot, chance, lit] */
export function build() {
  const pos = [], nor = [], flat = [], bar = [], tag = [], FAR = [9, 9, 9];
  const put = (p, n, f, e, t) => { pos.push(...p); nor.push(...n); flat.push(...f); bar.push(...e); tag.push(...t); };
  // the four quarters: left and right, front and back
  const four = (add) => { for (const sx of [1, -1]) for (const back of [0, 1]) add(([x, y, z]) => [x * sx, back ? D - y : y, z], ([x, y, z]) => [x * sx, back ? -y : y, z], sx, back); };
  const tri = (a, b, c, n, t) => [a, b, c].forEach((p) => put(p, n, n, FAR, t)), quad = (a, b, c, d, n, t) => { tri(a, b, c, n, t); tri(a, c, d, n, t); };

  const K = knots(), F = K.get('0,0'), cells = [], sums = [new Map(), new Map(), new Map(), new Map()];
  for (const key of K.keys()) {
    const [i, j] = key.split(',').map(Number), part = i >= 0 ? (j >= 0 ? 0 : 1) : j >= 0 ? 3 : 2;
    [[[0, 0], [1, 0], [1, 1]], [[0, 0], [0, 1], [1, 1]]].forEach((t, up) => {
      const ks = t.map(([a, b]) => `${i + a},${j + b}`), P = ks.map((k) => K.get(k)); if (P.some((p) => !p) || t.some(([a, b]) => i + a - j - b > 10)) return;
      let n = cross(sub(P[1], P[0]), sub(P[2], P[0])); if (dot(n, OUT[part]) < 0) n = n.map((v) => -v); ks.forEach((k) => { const s = sums[part].get(k) ?? [0, 0, 0]; sums[part].set(k, s.map((v, q) => v + n[q])); });
      cells.push({ P, ks, part, n: unit(n), h: hash(i + up * 0.5, j), lit: LIT.has(`${i},${j},${up}`) ? 1 : 0 });
    });
  }
  for (const c of cells) {
    const E = [[1, 2], [2, 0], [0, 1]].map(([a, b], k) => { const e = unit(sub(c.P[b], c.P[a])), m = unit(cross(c.n, e)), s = dot(sub(c.P[k], c.P[a]), m); return { a: c.P[a], m: s < 0 ? m.map((v) => -v) : m }; }); // distance of a point to each bar of the field
    let poly = c.P.map((p, k) => ({ p, n: sums[c.part].get(c.ks[k]) }));
    for (const [z, side] of [[0, 1], [H, -1]]) { // the ground and the roof edge cut the fields
      const cut = []; poly.forEach((a, k) => { const b = poly[(k + 1) % poly.length], da = (a.p[2] - z) * side, db = (b.p[2] - z) * side; if (da >= 0) cut.push(a); if ((da > 0 && db < 0) || (da < 0 && db > 0)) { const u = da / (da - db); cut.push({ p: a.p.map((v, q) => lerp(v, b.p[q], u)), n: a.n.map((v, q) => lerp(v, b.n[q], u)) }); } }); poly = cut; if (poly.length < 3) break;
    }
    if (poly.length < 3) continue; const C = poly.map(({ p, n }) => ({ p, n: unit(n), e: E.map(({ a, m }) => dot(sub(p, a), m)), g: Math.hypot(...sub(p, F)) / 45 }));
    four((at, turn) => { for (let k = 1; k < C.length - 1; k++) for (const q of [C[0], C[k], C[k + 1]]) put(at(q.p), turn(q.n), turn(c.n), q.e, [c.part, q.g, c.h, c.lit]); });
  }

  // ---- roof, its edge at both ends, the ceiling behind it
  const X = L / 2; for (const s of [-1, 1]) quad([0, 0, H], [s * X, 0, H], [s * X, D, H], [0, D, H], [0, 0, 1], [4, 0, 0, 0]);
  for (const s of [-1, 1]) { const N = 10; for (let k = 0; k < N; k++) { const y0 = (D * k) / N, y1 = (D * (k + 1)) / N, a = [s * X, y0, H - RIM], b = [s * X, y1, H - RIM], c = [s * X, y1, H], d = [s * X, y0, H]; quad(a, b, c, d, [s, 0, 0], [5, 0, k, 0]); } }
  // ---- open ends: the shell turns inward from its end line to three stepped floors of glass
  const line = []; for (let k = 0; k < END.length; k += 3) line.push([END[k] / 100, END[k + 1] / 100, END[k + 2] / 100]); const xg = (z) => -61.8 - 10 * soft(z / 15), YE = 10.3;
  four((at, turn) => { for (let k = 0; k < line.length - 1; k++) { const a = line[k], b = line[k + 1], c = [xg(b[2]), YE, b[2]], d = [xg(a[2]), YE, a[2]], n = turn(unit([-0.86, 0.5, 0])); quad(at(a), at(b), at(c), at(d), n, [6, 0, 0, 0]); } });
  const box = ([x0, x1, y0, y1, z0, z1], t, faces = 'xXyYzZ') => { const c = (x, y, z) => [x ? x1 : x0, y ? y1 : y0, z ? z1 : z0], f = { x: [[0, 0, 0], [0, 1, 0], [0, 1, 1], [0, 0, 1], [-1, 0, 0]], X: [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1], [1, 0, 0]], y: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1], [0, -1, 0]], Y: [[0, 1, 0], [1, 1, 0], [1, 1, 1], [0, 1, 1], [0, 1, 0]], z: [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, -1]], Z: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1], [0, 0, 1]] }; for (const k of faces) quad(...f[k].slice(0, 4).map((p) => c(...p)), f[k][4], t); };
  for (const s of [-1, 1]) {
    const b = (x0, x1, ...r) => box([Math.min(s * x0, s * x1), Math.max(s * x0, s * x1), ...r], [10, 0, 0, 0]); b(58, 66.6, 8, D - 8, 5.4, 6.2); b(62, 72, 7, D - 7, 10.8, 11.7); box([Math.min(s * 66, s * (X - 0.05)), Math.max(s * 66, s * (X - 0.05)), 0.2, D - 0.2, H - RIM + 0.02, H - RIM + 0.3], [7, 0, 0, 0]);
  }
  // ---- front and back of the hall: a white tube along the arch, uprights, transoms, thin fins between the tube and the lattice
  const G = arch(); const z = (x) => archAt(G, Math.abs(x));
  for (const back of [0, 1]) {
    const y = (v) => (back ? D - v : v), slab = (x0, x1, y0, y1, z0, z1, t, f) => box([x0, x1, Math.min(y(y0), y(y1)), Math.max(y(y0), y(y1)), z0, z1], t, f), W = 0.075;
    for (const s of [-1, 1]) for (let k = 0; k < G.length - 1; k++) { const [a, b] = [G[k], G[k + 1]], t = unit([b[0] - a[0], 0, b[1] - a[1]]), u = [-t[2], 0, t[0]], R = 0.42, ring = (p, q) => { const w = (q * Math.PI) / 3; return [s * (p[0] + u[0] * R * Math.cos(w)), y(1.35 + R * Math.sin(w)), p[1] + u[2] * R * Math.cos(w)]; }; for (let q = 0; q < 6; q++) { const w = ((q + 0.5) * Math.PI) / 3, n = [s * u[0] * Math.cos(w), (back ? -1 : 1) * Math.sin(w), u[2] * Math.cos(w)]; quad(ring(a, q), ring(b, q), ring(b, q + 1), ring(a, q + 1), n, [8, 0, 0, 0]); } }
    for (const x of BARS.flatMap((v) => (v ? [v, -v] : [0]))) slab(x - W, x + W, GLASS_Y - 0.55, GLASS_Y, 0, z(x), [8, 1, 0, 0], back ? 'xXY' : 'xXy');
    for (const v of RAILS) { const x = reach(G, v); slab(-x, x, GLASS_Y - 0.12, GLASS_Y, v - 0.05, v + 0.05, [8, 1, 0, 0], back ? 'YZ' : 'yZ'); }
  }
  // ---- entrance: a low vault with a bronze edge, tie rods down to the square, a lit porch
  const N = 28, W = 8.25, foot = 2.75, rise = 2.15, vault = (u, v) => [W * u, lerp(-2.4, GLASS_Y, v), foot + rise * (1 - u * u)];
  for (let k = 0; k < N; k++) { const a = -1 + (2 * k) / N, b = -1 + (2 * (k + 1)) / N, n = unit([a + b, 0, 3.2]); quad(vault(a, 0), vault(b, 0), vault(b, 1), vault(a, 1), n, [9, 0, 0, 0]); const e = (u, h) => { const p = vault(u, 0); return [p[0], p[1] - 0.04, p[2] + h]; }; quad(e(a, -0.2), e(b, -0.2), e(b, 0.22), e(a, 0.22), [0, -1, 0], [9, 1, 0, 0]); }
  for (const s of [-1, 1]) { const a = [s * W, -2.3, foot], b = [s * 13.55, -2.3, 0], w = 0.1; quad([a[0], a[1], a[2] - w], [b[0], b[1], b[2] - w], [b[0], b[1], b[2] + w], [a[0], a[1], a[2] + w], [0, -1, 0.2], [8, 0, 0, 0]); }
  box([-W, W, -0.6, -0.4, 2.3, 2.62], [8, 0, 0, 0]); box([-W, W, -0.6, -0.4, 0.95, 1.1], [8, 0, 0, 0]); for (let k = 0; k <= 10; k++) { const x = -W + (2 * W * k) / 10; box([x - 0.06, x + 0.06, -0.6, -0.45, 0, 2.4], [8, 0, 0, 0], 'xXy'); }
  for (const [x, y, t, q] of PEOPLE) person(quad, x, y, t, q);
  for (let k = 0; k < pos.length; k += 9) { const right = pos[k] + pos[k + 3] + pos[k + 6] > 0 ? 0.25 : 0; for (let q = 0; q < 3; q++) tag[((k / 3) + q) * 4] += right; } // the half a corner belongs to
  return { pos, nor, flat, bar, tag, n: pos.length / 3 };
}

// x, y, height, turn: most stand where people stand in the render
const PEOPLE = [[-52.5, -9, 1.72, 0.3], [-51.6, -8.4, 1.66, 1.2], [-37.4, -5.5, 1.75, 0.8], [-36.6, -5.8, 1.6, 2], [-30.8, -10, 1.7, 0.4], [-18.6, -15, 1.78, 1.4], [-11.4, -3.6, 1.7, 0.2], [-6.9, -7, 1.74, 0.9], [-6, -7.4, 1.62, 2.1], [-3.4, -9.5, 1.7, 0.1], [-0.6, -4, 1.66, 1.1], [3.8, -9, 1.76, 0.6], [5, -11.5, 1.6, 0], [8.9, -5, 1.7, 1.3], [11.3, -12, 1.74, 0.5], [16.2, -13, 1.7, 1.9], [17.1, -13.4, 1.64, 0.7], [24.5, -8, 1.72, 0.2], [39.8, -4.5, 1.7, 1.5], [47.5, -10.5, 1.68, 0.9]];
function person(quad, x, y, t, turn) { // eight-sided figure: legs, coat, shoulders, head
  const R = [[0.02, 0.09], [0.5, 0.12], [0.62, 0.17], [0.8, 0.2], [0.845, 0.1], [0.865, 0.07], [0.9, 0.085], [0.97, 0.08], [1, 0.02]], N = 6, at = ([h, r], k) => { const w = (k * 2 * Math.PI) / N, a = r * t * 0.72 * Math.cos(w) * 0.7, b = r * t * 0.72 * Math.sin(w) * 1.25; return [x + a * Math.cos(turn) - b * Math.sin(turn), y + a * Math.sin(turn) + b * Math.cos(turn), h * t]; };
  for (let i = 0; i < R.length - 1; i++) for (let k = 0; k < N; k++) { const w = ((k + 0.5) * 2 * Math.PI) / N + turn; quad(at(R[i], k), at(R[i], k + 1), at(R[i + 1], k + 1), at(R[i + 1], k), [Math.cos(w), Math.sin(w), 0], [12, 0, 0, 0]); }
}

/** edge of the glass from the foot to the middle, as [distance from the middle, height] */
export const arch = () => { const o = []; for (let k = 0; k < GLASS.length; k += 2) o.push([-GLASS[k] / 100, GLASS[k + 1] / 100]); return o; };
export const archAt = (G, x) => { let k = 0; while (k < G.length - 2 && G[k + 1][0] > x) k++; const [a, b] = [G[k], G[k + 1]]; return lerp(a[1], b[1], clamp((a[0] - x) / (a[0] - b[0] || 1))); };
const reach = (G, z) => { let k = 0; while (k < G.length - 2 && G[k + 1][1] < z) k++; const [a, b] = [G[k], G[k + 1]]; return lerp(a[0], b[0], clamp((z - a[1]) / (b[1] - a[1] || 1))); };

/** panes of glass: [place, normal, kind (0 hall, 1 to 3 floors of the ends)] */
export function panes() {
  const pos = [], nor = [], tag = [], quad = (a, b, c, d, n, k) => { for (const p of [a, b, c, a, c, d]) { pos.push(...p); nor.push(...n); tag.push(k); } }, G = arch();
  for (const [y, n] of [[GLASS_Y, -1], [D - GLASS_Y, 1]]) for (const s of [-1, 1]) for (let k = 0; k < G.length - 1; k++) { const [a, b] = [G[k], G[k + 1]]; quad([s * a[0], y, 0], [s * b[0], y, 0], [s * b[0], y, b[1]], [s * a[0], y, a[1]], [0, n, 0], 0); }
  for (const s of [-1, 1]) for (const [x, z0, z1, k] of [[61.8, 0, 5.4, 1], [66.2, 6.2, 10.8, 2], [71.6, 11.7, H - RIM, 3]]) quad([s * x, 7, z0], [s * x, D - 7, z0], [s * x, D - 7, z1], [s * x, 7, z1], [s, 0, 0], k);
  return { pos, nor, tag };
}
