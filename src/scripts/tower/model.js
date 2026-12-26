// The tower's geometry without three.js, so that the checks can run it on their own: the new surface with its foot, canopy and arch, the metal
// trim, the fins, the old outline and what each part does at a time T (s). Decimeters, z up, ground at 0; x along the front, y to the back.
import { APEX, EDGE, LENGTH, PLAN } from './data.js';

export { APEX, LENGTH };
export const TOP = 750.1, WALL = 532.9, R = 84.5, TURN = WALL + (R * Math.PI) / 2, FLAT = TOP - WALL - R, FAR = -345, ROOF = 698.6; // roof edge, length of the straight wall, radius of the foot, top of the canopy, its far edge, old roof
export const GLASS = 13.5, SOFFIT = 8, FLOORS = Array.from({ length: 18 }, (_, i) => (i < 17 ? 75.6 + 36.25 * i : ROOF - 2.5)); // glass behind the surface, thickness of the canopy, the 18 slabs
export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), lerp = (a, b, u) => a + (b - a) * u, smooth = (u) => { u = clamp(u); return u * u * (3 - 2 * u); }, soft = (u) => { u = clamp(u); return u * u * u * (u * (6 * u - 15) + 10); };
const N = PLAN.length / 2, STEP = LENGTH / (N - 1), M = EDGE.length / 2;

/** place and direction on the roof edge: [x, y, dx, dy] */
export function plan(s, o = []) {
  const f = clamp(s / STEP, 0, N - 1), i = Math.min(N - 2, Math.floor(f)), u = f - i, g = (k, c) => PLAN[2 * clamp(k, 0, N - 1) + c];
  for (let c = 0; c < 2; c++) {
    const a = g(i, c), b = g(i + 1, c), p = (b - g(i - 1, c)) / (i ? 2 : 1), q = (g(i + 2, c) - a) / (i < N - 2 ? 2 : 1);
    o[c] = a + u * (p + u * (3 * (b - a) - 2 * p - q + u * (2 * (a - b) + p + q))); o[c + 2] = p + u * (2 * (3 * (b - a) - 2 * p - q) + 3 * u * (2 * (a - b) + p + q));
  }
  const l = Math.hypot(o[2], o[3]); o[2] /= l; o[3] /= l; return o;
}
const Q = [];
/** point of the surface at s along the roof edge and t down along it, `lift` in front of it, with the normal: [x, y, z, nx, ny, nz] */
export function surf(s, t, lift = 0, o = []) {
  const [x, y, tx, ty] = plan(s, Q); let d = 0, z = TOP - t, dd = 0, dz = -1;
  if (s < APEX && t > WALL) { if (t < TURN) { const a = (t - WALL) / R; d = R * (1 - Math.cos(a)); z = TOP - WALL - R * Math.sin(a); dd = Math.sin(a); dz = -Math.cos(a); } else { d = R + t - TURN; z = FLAT; dd = 1; dz = 0; } }
  let a = -ty * dz, b = tx * dz, c = tx * dd; const l = Math.hypot(a, b, c); a /= l; b /= l; c /= l; o[0] = x + a * lift; o[1] = y - d + b * lift; o[2] = z + c * lift; o[3] = a; o[4] = b; o[5] = c; return o;
}
/** where the surface ends below: the far edge of the canopy, its side, the arch, the lower edge of the side face */
export function depth(s) {
  if (s <= EDGE[0]) return TURN + plan(s, Q)[1] - R - FAR; let a = 0, b = M - 1; while (b - a > 1) { const m = (a + b) >> 1; if (EDGE[2 * m] <= s) a = m; else b = m; }
  return lerp(EDGE[2 * a + 1], EDGE[2 * b + 1], clamp((s - EDGE[2 * a]) / (EDGE[2 * b] - EDGE[2 * a])));
}
const BEND = 16, ROWS = [0, WALL / 2, ...Array.from({ length: BEND + 1 }, (_, i) => WALL + ((TURN - WALL) * i) / BEND)];
const COLS = [...Array.from({ length: 18 }, (_, i) => (EDGE[0] * i) / 18), ...Array.from({ length: M }, (_, i) => EDGE[2 * i])];

/** a sheet over (s, t), cut exactly at end(s); st keeps the place on the surface */
function sheet(cols, end, lift, flip, start = 0) {
  const rows = [...ROWS.filter((t) => t >= start), 1e4], w = rows.length, pos = [], nor = [], st = [], idx = [], p = [], T = cols.map((s) => rows.map((t) => Math.min(t, end(s))));
  cols.forEach((s, j) => T[j].forEach((t) => { surf(s, t, lift, p); pos.push(p[0], p[1], p[2]); nor.push(...(flip ? [-p[3], -p[4], -p[5]] : [p[3], p[4], p[5]])); st.push(s, t); }));
  for (let j = 0; j < cols.length - 1; j++) for (let i = 0; i < w - 1; i++) { const a = j * w + i, b = a + 1, c = a + w, d = c + 1; if (T[j][i + 1] > T[j][i]) idx.push(...(flip ? [a, c, b] : [a, b, c])); if (T[j + 1][i + 1] > T[j + 1][i]) idx.push(...(flip ? [b, c, d] : [b, d, c])); }
  return { pos, nor, st, idx };
}
export const skin = () => sheet(COLS, depth, 0, false);
/** underside of the canopy, inside the trim, up to where the foot meets the wall */
export function soffit() { const cols = COLS.map((s) => s - 10).filter((s) => s > 0 && s + 10 < APEX && depth(s + 10) - 14 > WALL + 4); return sheet([0, ...cols], (s) => Math.max(WALL + 2, depth(s + 10) - 14), -SOFFIT, true, WALL); }

// ---- metal trim: one strip from the outer edge to a line behind it, the same way everywhere (left, back and down), but never into the glass
const behind = (x, y) => { let b = 1e9, v = 0; for (let i = 0; i <= 160; i++) { const [a, c, u, w] = plan((LENGTH * i) / 160), d = Math.hypot(x - a, y - c); if (d < b) { b = d; v = (y - c) * u - (x - a) * w; } } return v; }; // how far a place lies behind the wall
const inner = (p, dx) => { const q = (k) => [p[0] - dx * k, Math.min(398, p[1] + 14 * k)], out = (k) => behind(...q(k)) > GLASS - 0.5; let a = 0, b = 1; if (out(1)) for (let i = 0; i < 12; i++) { const m = (a + b) / 2; if (out(m)) b = m; else a = m; } else a = 1; return [...q(a), p[2] - drop(p[2])]; };
const drop = (z) => SOFFIT * (1 - smooth((z - 141) / 200)), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
export function trim() {
  const pos = [], nor = [], at = [], idx = []; let whole = 1;
  const strip = (pts, side, scale, shift) => { // pts: [x, y, z, nx, ny, nz]
    const L = [0]; for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2])); const len = L[L.length - 1]; if (scale === null) whole = len;
    const rows = pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], e = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), n = [p[3], p[4], p[5]], m = cross(n, e).map((v) => v * side), k = (u, v) => [0, 1, 2].map((c) => p[c] + n[c] * u + m[c] * v); return { e, m, n, q: [k(0.7, 4.6), k(0.7, 0), k(-2.4, 0), inner(p, 10 * shift(L[i] / len))] }; });
    for (let f = 0; f < 3; f++) { const base = pos.length / 3; rows.forEach((r, i) => { const a = r.q[f], b = r.q[f + 1], n = unit(cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], r.e)).map((v) => v * side); for (const v of [a, b]) { pos.push(...v); nor.push(...n); at.push(scale === null ? L[i] / len : (scale * L[i]) / len); } if (i) { const c = base + 2 * i; idx.push(...(side > 0 ? [c - 2, c, c - 1, c - 1, c, c + 1] : [c - 2, c - 1, c, c - 1, c + 1, c])); } }); }
  };
  const line = Array.from({ length: M }, (_, i) => surf(EDGE[2 * i], EDGE[2 * i + 1])); strip(line, 1, null, () => 1);
  strip(Array.from({ length: 13 }, (_, i) => { const s = EDGE[0] * (1 - i / 12); return surf(s, depth(s)); }), -1, 0.32, (u) => 1 - u);
  const c = [[-205, -345, 133.4], [-205, -330, 125.4], [-205, -311, 0], [-205, -326, 0]], x1 = -200.5, quad = (a, b, d, e, n) => { const k = pos.length / 3; for (const v of [a, b, d, e]) { pos.push(...v); nor.push(...n); at.push(0.32 + 0.2 * (1 - v[2] / 133.4)); } idx.push(k, k + 1, k + 2, k, k + 2, k + 3); }, r = c.map((v) => [x1, v[1], v[2]]); // the leg at the far left end
  quad(r[3], r[2], r[1], r[0], [1, 0, 0]); quad(c[0], c[1], c[2], c[3], [-1, 0, 0]); quad(c[3], r[3], r[0], c[0], [0, -0.99, -0.14]); quad(c[1], r[1], r[2], c[2], [0, 0.99, 0.15]);
  return { pos, nor, at, idx, whole };
}

// ---- fins
/** lower end of a fin: it stops in front of the trim, also where the arch runs almost along the fin */
function finEnd(s, free = 6.4) {
  const near = (t) => { let m = depth(s) - t; for (let i = 0; i < M - 1; i++) { const a = EDGE[2 * i], b = EDGE[2 * i + 1], u = EDGE[2 * i + 2] - a, v = EDGE[2 * i + 3] - b; if (a > s + free || a + u < s - free) continue; const f = clamp(((s - a) * u + (t - b) * v) / (u * u + v * v)); m = Math.min(m, Math.hypot(s - a - u * f, t - b - v * f)); } return m; };
  let t = depth(s) - free; while (t > 60 && near(t) < free) t -= Math.max(0.5, (free - near(t)) * 0.8); return t;
}
export const finCount = (gap) => Math.floor(LENGTH / gap + 1e-6) + 1, finAt = (k, n, gap) => (LENGTH - (n - 1) * gap) / 2 + k * gap;
export function fins(gap) {
  const n = finCount(gap), pos = [], nor = [], st = [], id = [], idx = [], A = 1.05, LOW = 0.9, HIGH = 5.6, p = [];
  for (let k = 0; k < n; k++) {
    const s = finAt(k, n, gap), end = finEnd(s), ts = [0, 7, 13, 19, 26, ...ROWS.slice(2).filter((t) => t < end - 41), end - 40, end - 30, end - 20, end - 10, end], sec = ts.map((t) => { surf(s, t, 0, p); const nn = [p[3], p[4], p[5]], a = [0, 1, 2].map((c) => p[c]), q = surf(s, t + 0.5), w = surf(s, Math.max(0, t - 0.5)), g = unit([q[0] - w[0], q[1] - w[1], q[2] - w[2]]), side = unit(cross(nn, g)), at = (u, v) => a.map((x, c) => x + side[c] * u * A + nn[c] * v); const h = lerp(LOW + 0.5, HIGH, smooth(t / 26) * smooth((end - t) / 40)); return { t, nn, side, c: [at(-1, LOW), at(-1, h), at(1, h), at(1, LOW)] }; }); // low at both ends, so that the roof edge and the trim stay clean lines
    for (let f = 0; f < 3; f++) { const base = pos.length / 3; sec.forEach((r, i) => { const nv = f === 1 ? r.nn : r.side.map((v) => (f ? v : -v)); for (const v of [r.c[f], r.c[f + 1]]) { pos.push(...v); nor.push(...nv); st.push(r.t, end); id.push(n > 1 ? k / (n - 1) : 0); } if (i) { const c = base + 2 * i; idx.push(c - 2, c, c - 1, c - 1, c, c + 1); } }); }
    for (const [r, d] of [[sec[0], -1], [sec[sec.length - 1], 1]]) { const base = pos.length / 3, g = unit(cross(r.side, r.nn)).map((v) => v * d * -1); r.c.forEach((v) => { pos.push(...v); nor.push(...g); st.push(r.t, end); id.push(n > 1 ? k / (n - 1) : 0); }); idx.push(...(d < 0 ? [base, base + 1, base + 2, base, base + 2, base + 3] : [base, base + 2, base + 1, base, base + 3, base + 2])); }
  }
  return { pos, nor, st, id, idx, n };
}

// ---- old tower: outline (counterclockwise from the front left), with the round column at the corner
const arc = Array.from({ length: 25 }, (_, i) => { const a = Math.PI * (1 + (1.272 * i) / 24); return [127.5 + 42.5 * Math.cos(a), 157.5 + 42.5 * Math.sin(a)]; });
export const OLD = [[-232.5, 132.5], [-197.5, 132.5], [-197.5, 117.5], [85, 133], ...arc, [155, 210], [180, 210], [180, 285], [176.5, 285], [176.5, 370], [-232.5, 370]], COLUMN = [4, 4 + 24];
/** the old outline at the place that becomes the new outline's place s: a floor edge moves from one to the other */
const way = [[85, 133], ...arc, [155, 200]], wl = way.reduce((a, p, i) => { a.push(i ? a[i - 1] + Math.hypot(p[0] - way[i - 1][0], p[1] - way[i - 1][1]) : 0); return a; }, []);
export const inside = (s, by) => { const p = plan(s); return [p[0] - p[3] * by, p[1] + p[2] * by]; };
const find = (fn) => { let a = 0, b = LENGTH; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (fn(plan(m))) b = m; else a = m; } return a; }, SA = find((p) => p[0] > 85), SB = find((p) => p[0] > 150 && p[1] > 200);
export function oldAt(s) {
  const [x, y] = plan(s); if (s <= SA) return [x, 117.5 + ((x + 197.5) / 282.5) * 15.5]; if (s >= SB) return [y < 210 ? 155 : y < 285 ? 180 : 176.5, lerp(200, 370, (y - 200) / 198)];
  const l = ((s - SA) / (SB - SA)) * wl[wl.length - 1]; let i = 0; while (i < wl.length - 2 && wl[i + 1] < l) i++; const u = (l - wl[i]) / (wl[i + 1] - wl[i]); return [lerp(way[i][0], way[i + 1][0], u), lerp(way[i][1], way[i + 1][1], u)];
}
export const BACK = [[190.5, 398], [-234, 398], [-234, 343], [-272, 343], [-272, 230], [-243.5, 230], [-243.5, 153.5], [-207.5, 153.5], [-207.5, 138.5]]; // left and back of the renewed tower
// boxes: [x0, x1, y0, y1, z0, z1]
export const OLD_BOXES = [[88.5, 180, 210, 283.5, ROOF, 728.6], [-253.5, -157, 210, 284.5, 0, 728.6], [-174, -20, -316, -23, 0, 135.8], [-221, -174, -200, -23, 0, 135.8], [-273, -165, -23, 112, 0, 135.8]], STAY_BOXES = [[-377, -251, -196, 55, 0, 136], [-391, -377, -136, 45, 0, 131]], NEW_BOXES = [[-251, -216, -196, -23, 0, 120], [-273, -216, -23, 112, 0, 120], [-250, -157, 210, 284.5, ROOF, 742]];
export const RAMP = { x: [-240, -185], foot: [-355, -217], top: [-370, -217], z: 135.6 };
export const HALL = { base: [[-215, -270], [-20, -270], [-20, 13.5], [-215, 13.5]], top: [[-215, -290.5], [0, -290.5], [0, 5], [-215, 5]], z: [111, 111, 105, 105] }; // glazed podium under the canopy, its walls lean out

// ---- the clock
export const STEPS = { tower: [0, 3.2], corner: [3.2, 9.2], surface: [9.2, 18], arch: [18, 22.2], fins: [22.2, 26.6], dusk: [26.6, 30.4] }, NAMES = Object.keys(STEPS), TOTAL = 30.4, LONG = 1064;
export const byStep = (T) => NAMES.findLast((k) => T >= STEPS[k][0]) ?? NAMES[0];
const part = (T, k, a = 0, b = 1) => { const [p, q] = STEPS[k]; return clamp((T - p - a * (q - p)) / ((b - a) * (q - p))); }, glide = (u, e = 0.12) => { // even speed with a soft start and a soft stop
  const v = 1 / (1 - e); return u < e ? (v * u * u) / (2 * e) : u > 1 - e ? 1 - (v * (1 - u) * (1 - u)) / (2 * e) : v * (u - e / 2); };
/** everything that moves, at time T */
export function state(T, o = {}) {
  o.cut = lerp(-8, 860, part(T, 'corner', 0.04, 1) ** 1.12); // height up to which the old front is gone and the new floor edges stand
  o.front = LONG * glide(part(T, 'surface', 0.03, 0.97)); o.trim = 1.12 * glide(part(T, 'arch', 0.03, 1), 0.08); o.fins = part(T, 'fins', 0.02, 1); o.dusk = part(T, 'dusk', 0, 0.92);
  o.glow = clamp((T - STEPS.surface[0]) / 0.3) * (1 - smooth((T - STEPS.surface[1] + 0.5) / 1.1)); return o;
}
export const FIN_A = 0.62, FIN_B = 0.3; // a fin starts after its order * A and takes B of the step
export const finsDone = (p, n) => (p >= FIN_A + FIN_B ? n : p < FIN_B ? 0 : Math.min(n, Math.floor(((n - 1) * (p - FIN_B)) / FIN_A) + 1));
