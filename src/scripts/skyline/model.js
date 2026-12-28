// Xiayan Road Station in meters: x along the rails, y toward the river, z up. The curves of the shell and the blocks come from data.js; here they become
// faces, and here is the clock of the figure.
import { clamp, lerp, smooth as soft } from '../printcell/pack.js';
import { CITY, SHELL, SIDE, SKY } from './data.js';
export { clamp, lerp, soft };

export const STEPS = { site: [0, 4.4], lines: [4.4, 9.2], screens: [9.2, 13.8], shell: [13.8, 18.6], blocks: [18.6, 23], facade: [23, 27.4], park: [27.4, 32] }, TOTAL = 32, END = 27.4; // END: the film goes on here; the park belongs to the finished station, which has no step of its own
export const FIRST = STEPS.shell[1] - 0.01; // the figure opens with the two roofs of this moment, with their glass and louvers, between the two lines they come from
export const byStep = (T) => { let k = 'site'; for (const [n, [a]] of Object.entries(STEPS)) if (T >= a - 1e-6) k = n; return k; };
export const AX = -56.05, D0 = 10.06, D1 = 18.31, X0 = -139.5, X1 = 102.5, PLAT = 13.2, DECK = 11.4, GLASS = 16.3; // middle of the tracks; distances of the roof edge, the seam and the glass at the platform

// ---- the shell: natural splines through the measured knots
function spline(x, y) {
  const n = x.length, u = new Float64Array(n), m = new Float64Array(n);
  for (let i = 1; i < n - 1; i++) { const s = (x[i] - x[i - 1]) / (x[i + 1] - x[i - 1]), p = s * m[i - 1] + 2; m[i] = (s - 1) / p; u[i] = (6 * ((y[i + 1] - y[i]) / (x[i + 1] - x[i]) - (y[i] - y[i - 1]) / (x[i] - x[i - 1])) / (x[i + 1] - x[i - 1]) - s * u[i - 1]) / p; }
  for (let k = n - 2; k >= 0; k--) m[k] = m[k] * m[k + 1] + u[k];
  return (v) => { let a = 0, b = n - 1; while (b - a > 1) { const c = (a + b) >> 1; if (x[c] > v) b = c; else a = c; } const h = x[b] - x[a], A = (x[b] - v) / h, B = 1 - A; return A * y[a] + B * y[b] + (((A ** 3 - A) * m[a] + (B ** 3 - B) * m[b]) * h * h) / 6; };
}
export const C = Object.fromEntries(['z0', 'z1', 'd2', 'z2', 'd3', 'z3', 'g'].map((k) => [k, spline(SHELL.x, SHELL[k])]));
const low = (x) => Math.max(C.z3(x) - 1, 0.04); // lower end of the white rim
const mix2 = (a, b, u) => [lerp(a[0], b[0], u), lerp(a[1], b[1], u)];
/** section of one half: [distance from the middle of the tracks, height] for a strip and a share of it */
export function skin(x, strip, v) {
  const rim = [C.d3(x) + 0.35, low(x)], L3 = [C.d3(x), C.z3(x)], L2 = [C.d2(x), C.z2(x)], L1 = [D1, C.z1(x)], L0 = [D0, C.z0(x)];
  if (strip === 0) return mix2(rim, L3, v); if (strip === 1) return mix2(L3, L2, v); if (strip === 2) return mix2(L2, L1, v); if (strip === 3) return mix2(L1, L0, v); if (strip === 4) return [D0, L0[1] - 0.9 * v];
  const d = lerp(D0, L2[0] - 0.8, v), top = d < D1 ? lerp(L0[1], L1[1], (d - D0) / (D1 - D0)) : lerp(L1[1], L2[1], (d - D1) / (L2[0] - D1)); return [d, top - 0.9]; // the underside
}
const ROWS = [2, 6, 11, 6, 2, 6], SHARE = [[0, 0.05], [0.05, 0.34], [0.34, 0.78], [0.78, 1], [1, 1], [1, 1]]; // rows per strip; where the strip lies on the flat screen, from the ground to the line

// ---- the traced lines and the screens
export const PUT = { S: { k: 0.3289, c: -12.2, h: 0.634, from: -185.5, to: -103, s: -1 }, N: { k: 0.3289, c: -12.6, h: 0.648, from: 208.5, to: -10.3, s: 1 } }; // the clip sets both screens smaller at the two edges of the station
const small = (side) => SKY[side].map(([a, b, h]) => [a * PUT[side].k + PUT[side].c, b * PUT[side].k + PUT[side].c, h * PUT[side].h]);
export const LOW = { S: small('S'), N: small('N') };
const stepAt = (side, x) => { const q = LOW[side]; for (const [a, b, h] of q) if (x >= a && x < b) return h; return 0; };
/** columns of a half: x, stepped height, softened height, height of the wave; two columns where the line steps */
export function columns(side, pitch = 1.8) {
  const xs = []; for (let i = 0, n = Math.round((X1 - X0) / pitch); i <= n; i++) xs.push(X0 + ((X1 - X0) * i) / n);
  const cuts = LOW[side].flatMap(([a, b]) => [a, b]).filter((x) => x > X0 + 0.1 && x < X1 - 0.1); for (const c of new Set(cuts.map((x) => x.toFixed(3)))) xs.push(Number(c) - 0.01, Number(c) + 0.01); xs.sort((a, b) => a - b);
  const bell = (u) => 1 / (1 + Math.exp(-1.7 * u)), smoothAt = (x) => { let s = 0, w = 1e-6; for (const [a, b, h] of LOW[side]) { const g = bell((Math.min(b, X1) - x) / 12) - bell((Math.max(a, X0) - x) / 12); if (g > 0) { s += g * h; w += g; } } return s / w; };
  return xs.map((x) => [x, stepAt(side, x), smoothAt(x), C.z0(x)]);
}

/** both halves as one mesh: final places and normals, and what the shader needs to lay every point back into the flat screen */
export function shellFaces() {
  const pos = [], nor = [], flat = [], kind = [], wave = [], idx = [];
  for (const side of ['S', 'N']) {
    const s = PUT[side].s, cols = columns(side);
    ROWS.forEach((n, strip) => {
      const k0 = pos.length / 3, w = n + 1;
      for (const [x, h0, h1, z0] of cols) { const u0 = skin(x, strip, 0), u1 = skin(x, strip, 1), len = Math.hypot(u1[0] - u0[0], u1[1] - u0[1]); for (let j = 0; j <= n; j++) {
        const v = j / n, [d, z] = skin(x, strip, v), e = 0.6, a = skin(Math.max(X0, x - e), strip, v), b = skin(Math.min(X1, x + e), strip, v), lx = Math.min(X1, x + e) - Math.max(X0, x - e), p = skin(x, strip, Math.max(0, v - 0.05)), q = skin(x, strip, Math.min(1, v + 0.05));
        const tx = [lx, s * (b[0] - a[0]), b[1] - a[1]], tv = [0, s * (q[0] - p[0]), q[1] - p[1]]; let N = [tx[1] * tv[2] - tx[2] * tv[1], tx[2] * tv[0] - tx[0] * tv[2], tx[0] * tv[1] - tx[1] * tv[0]]; const m = Math.hypot(...N) || 1, want = strip === 5 ? [0, 0, -1] : strip === 4 ? [0, -s, 0] : [0, s * 0.5, 1]; N = N.map((c) => c / m); if (N[0] * want[0] + N[1] * want[1] + N[2] * want[2] < 0) N = N.map((c) => -c);
        pos.push(x, AX + s * d, z); nor.push(...N); flat.push(x, lerp(...SHARE[strip], v), h0, h1); kind.push(strip, v, len); wave.push(z0, s);
      } }
      const up = (strip < 3.5) === (s > 0); for (let i = 0; i < cols.length - 1; i++) for (let j = 0; j < n; j++) { const a = k0 + i * w + j, b = a + w; if (up) idx.push(a, a + 1, b + 1, a, b + 1, b); else idx.push(a, b, b + 1, a, b + 1, a + 1); }
    });
    for (const x of [X0, X1]) { // the two ends of the roof
      const k0 = pos.length / 3, line = []; for (const [strip, n] of [[1, 2], [2, 8], [3, 4]]) for (let j = strip === 1 ? 0 : 1; j <= n; j++) line.push([strip, j / n]); const c = cols[x === X0 ? 0 : cols.length - 1], nx = x === X0 ? -1 : 1;
      for (const [strip, v] of line) { const [d, z] = skin(x, strip, v); for (const t of [0, 0.9]) { pos.push(x, AX + s * d, z - t); nor.push(nx, 0, 0); flat.push(x, lerp(...SHARE[strip], v), c[1], c[2]); kind.push(6, v, 1); wave.push(c[3], s); } }
      const flip = nx * s > 0; for (let i = 0; i < line.length - 1; i++) { const a = k0 + i * 2; if (flip) idx.push(a, a + 1, a + 3, a, a + 3, a + 2); else idx.push(a, a + 3, a + 1, a, a + 2, a + 3); }
    }
  }
  return { pos, nor, flat, kind, wave, idx };
}

/** what stands between the ground and the shell: 0 louvers at both sides, 1 glass under the arch, 2 glass at the platform */
export const ARCH = [-54, 22], LOUVER = [-126, 88.5];
export function skirtFaces() {
  const pos = [], nor = [], q = [], idx = [];
  for (const s of [-1, 1]) for (const [kind, xa, xb, n] of [[0, LOUVER[0], ARCH[0], 40], [0, ARCH[1], LOUVER[1], 38], [1, ...ARCH, 40], [2, -108, 74, 60]]) {
    const k0 = pos.length / 3, foot = (x) => (kind === 2 ? [GLASS, PLAT] : [C.g(x), 0]), head = (x) => { if (kind === 2) { const u = (GLASS - D0) / (D1 - D0); return [GLASS, lerp(C.z0(x), C.z1(x), u) - 0.95]; } return [C.d3(x) + (kind ? 0.1 : 0.3), low(x)]; };
    for (let i = 0; i <= n; i++) { const x = lerp(xa, xb, i / n), a = foot(x), b = head(x), dg = (foot(Math.min(xb, x + 0.5))[0] - foot(Math.max(xa, x - 0.5))[0]) / (Math.min(xb, x + 0.5) - Math.max(xa, x - 0.5)); for (const t of [0, 1]) { const p = mix2(a, b, t), out = kind === 2 ? -1 : 1, m = Math.hypot(dg, 1); pos.push(x, AX + s * p[0], p[1]); nor.push((-dg * out) / m, (s * out) / m, 0); q.push(x, t, kind, b[1] - a[1]); } }
    for (let i = 0; i < n; i++) { const a = k0 + i * 2, f = (s > 0) !== (kind === 2); if (f) idx.push(a, a + 1, a + 3, a, a + 3, a + 2); else idx.push(a, a + 3, a + 1, a, a + 2, a + 3); }
  }
  return { pos, nor, q, idx };
}
/** upright fins in front of the glass: foot, head, direction of the wall */
export function fins() {
  const o = []; for (const s of [-1, 1]) for (let x = -47.4; x < 13; x += 1.25) { const h = low(x); if (h < 0.8) continue; o.push({ a: [x, AX + s * (C.g(x) + 0.1), 0], b: [x, AX + s * (C.d3(x) + 0.3), h], s }); }
  return o;
}
/** the glass eye on the river side of the roof, read in plan */
const EYE = [[-37.6, -24.9], [-34.6, -19.8], [-29.6, -15.6], [-23.6, -13.4], [-18.6, -12.8], [-10.6, -14], [-4.6, -16.6], [0.4, -20.2], [3.7, -24.5], [2.3, -27], [-2.5, -28.2], [-10.5, -29], [-18.5, -29.2], [-26.5, -28.8], [-33.5, -27.4]];
export function eyeFaces(rings = 9, turns = 72) {
  const c = [-17, -22.4], pos = [], nor = [], q = [], idx = [], n = EYE.length; const edge = (t) => { const f = t * n, i = Math.floor(f), u = f - i, P = [-1, 0, 1, 2].map((k) => EYE[(((i + k) % n) + n) % n]); return [0, 1].map((k) => 0.5 * (2 * P[1][k] + (P[2][k] - P[0][k]) * u + (2 * P[0][k] - 5 * P[1][k] + 4 * P[2][k] - P[3][k]) * u * u + (3 * P[1][k] - P[0][k] - 3 * P[2][k] + P[3][k]) * u ** 3)); };
  const z = (x, y, r) => { const d = y - AX, a = C.d2(x), v = clamp((a - d) / (a - D1)); return lerp(C.z2(x), C.z1(x), v) + 0.1 + 1.25 * (1 - r * r); };
  for (let r = 0; r <= rings; r++) for (let k = 0; k <= turns; k++) { const e = edge((k % turns) / turns), u = r / rings, f = (x, y, w) => [x, y, z(x, y, w)], x = lerp(c[0], e[0], u), y = lerp(c[1], e[1], u), h = 0.4, zz = z(x, y, u), gx = (z(x + h, y, u) - z(x - h, y, u)) / (2 * h), gy = (z(x, y + h, u) - z(x, y - h, u)) / (2 * h), R = Math.hypot(e[0] - c[0], e[1] - c[1]), sl = (-2.5 * u) / R, dx = (e[0] - c[0]) / R, dy = (e[1] - c[1]) / R, N = [-(gx + sl * dx), -(gy + sl * dy), 1], m = Math.hypot(...N); pos.push(x, y, zz); nor.push(...N.map((v) => v / m)); q.push(x, y, u); }
  const w = turns + 1; for (let r = 0; r < rings; r++) for (let k = 0; k < turns; k++) { const a = r * w + k, b = a + w; idx.push(a, b + 1, b, a, a + 1, b + 1); }
  return { pos, nor, q, idx };
}

/** for every step of a line the roof it is read from: that roof's edge toward the tracks, its height, the height of the step and the plane of the screen */
export function sights() {
  const o = []; for (const side of ['S', 'N']) { const s = PUT[side].s, plane = (x) => PUT[side].from - 0.0225 * x, seen = new Set(); for (const [a, b, h] of SKY[side]) { let best = null, gap = 1.7; if (h > 8) CITY.forEach(([H, , p], i) => { const xs = p.filter((_, k) => !(k & 1)), y = p[1]; if (y * s > 0 && Math.max(...xs) > a + 4 && Math.min(...xs) < b - 4 && Math.abs(H - h) < gap && !seen.has(i)) { gap = Math.abs(H - h); best = i; } }); if (best === null) continue; seen.add(best);
    const [H, , p] = CITY[best]; let e = null, m = -1; for (let k = 0; k < p.length; k += 2) { const j = (k + 2) % p.length, dx = p[j] - p[k], dy = p[j + 1] - p[k + 1], l = Math.abs(dx) - 0.02 * Math.abs(dy) - 0.3 * (s * (p[k + 1] + p[j + 1]) * 0.5 - 180); if (Math.abs(dx) > 1.2 * Math.abs(dy) && (e === null || l > m)) { m = l; e = [[p[k], p[k + 1]], [p[j], p[j + 1]]]; } }
    if (e) o.push({ side, e: e.sort((u, v) => u[0] - v[0]), H, h, y: e.map((q) => plane(q[0])), x: b }); } }
  return o;
}
// ---- outlines
/** corners [x, y, radius] -> outline points, counter-clockwise */
export function round(cs, n = 10) {
  const m = cs.length, area = cs.reduce((s, p, i) => s + p[0] * cs[(i + 1) % m][1] - cs[(i + 1) % m][0] * p[1], 0), L = area < 0 ? [...cs].reverse() : cs, out = [];
  L.forEach((p, i) => { const a = L[(i + m - 1) % m], b = L[(i + 1) % m], ua = [a[0] - p[0], a[1] - p[1]], ub = [b[0] - p[0], b[1] - p[1]], la = Math.hypot(...ua), lb = Math.hypot(...ub), ang = Math.acos(clamp((ua[0] * ub[0] + ua[1] * ub[1]) / (la * lb), -1, 1)), t = Math.min((p[2] ?? 0) / Math.tan(ang / 2), la * 0.49, lb * 0.49); if (t < 0.06) { out.push([p[0], p[1]]); return; } const A = [p[0] + (ua[0] / la) * t, p[1] + (ua[1] / la) * t], B = [p[0] + (ub[0] / lb) * t, p[1] + (ub[1] / lb) * t], w = Math.cos((Math.PI - ang) / 2); for (let k = 0; k <= n; k++) { const u = k / n, c0 = (1 - u) ** 2, c1 = 2 * u * (1 - u) * w, c2 = u * u, s = c0 + c1 + c2; out.push([(A[0] * c0 + p[0] * c1 + B[0] * c2) / s, (A[1] * c0 + p[1] * c1 + B[1] * c2) / s]); } });
  return out;
}
/** the same corners moved outward by o */
export function grow(cs, o) {
  const m = cs.length, area = cs.reduce((s, p, i) => s + p[0] * cs[(i + 1) % m][1] - cs[(i + 1) % m][0] * p[1], 0), L = area < 0 ? [...cs].reverse() : cs;
  return L.map((p, i) => { const a = L[(i + m - 1) % m], b = L[(i + 1) % m], d1 = [p[0] - a[0], p[1] - a[1]], d2 = [b[0] - p[0], b[1] - p[1]], l1 = Math.hypot(...d1), l2 = Math.hypot(...d2), n1 = [d1[1] / l1, -d1[0] / l1], n2 = [d2[1] / l2, -d2[0] / l2], k = o / (1 + n1[0] * n2[0] + n1[1] * n2[1]), turn = d1[0] * d2[1] - d1[1] * d2[0] > 0 ? 1 : -1; return [p[0] + (n1[0] + n2[0]) * k, p[1] + (n1[1] + n2[1]) * k, Math.max(0.2, (p[2] ?? 0) + o * turn)]; });
}
export const rect = ([a, b, c, d], r = [0, 0, 0, 0]) => [[a, c, r[0]], [b, c, r[1]], [b, d, r[2]], [a, d, r[3]]];

// ---- the low blocks: floors, height of each slab, how far the lower slabs stand out
export const BLOCKS = SIDE.map(([name, h, cs]) => ({ name, h, cs, floors: h > 17 ? [0.35, 6.1, 11.8] : h > 14 ? [0.35, 5.5, 10.6] : [0.35, 6.1], out: name[0] === 'S' ? 0 : 0.9, rooms: name === 'SE' ? rect([73.2, 143.5, -101.4, -80.7], [5, 0.4, 0.4, 3]) : cs }));

/** where every part of the figure is at time T (0 .. 1 each unless noted) */
export function state(T, out = {}) {
  const at = (a, b) => clamp((T - a) / (b - a)), s = STEPS;
  out.light = 1.45 - 0.45 * soft(at(s.lines[0], s.lines[0] + 1.6)); // the city stands in full light until the lines are drawn in front of it
  out.city = at(s.site[0], s.site[0] + 4.2); // the tracks and the platforms stand there from the first picture: they give the scale, and the station is built on them
  out.traceS = at(s.lines[0] + 0.2, s.lines[0] + 2.8); out.traceN = at(s.lines[0] + 0.7, s.lines[0] + 3.3); out.read = 1 - at(s.screens[0] + 0.4, s.screens[0] + 2);
  out.beam = 1 - at(s.lines[0] + 3.3, s.lines[0] + 4.3); out.gold = at(s.lines[0] + 3.2, s.lines[0] + 3.9); out.drop = soft(at(s.lines[0] + 3.4, s.lines[0] + 4.7)); out.firm = at(s.shell[0] + 0.1, s.shell[0] + 1.5); out.go = at(s.screens[0] + 0.1, s.screens[1] - 0.4);
  out.soften = 2 * at(s.shell[0], s.shell[0] + 2); out.fold = at(s.shell[0] + 1.5, s.shell[0] + 4.2); out.white = at(s.shell[0] + 3.6, s.shell[1] + 0.3); out.keep = Math.min(at(s.shell[0] + 0.2, s.shell[0] + 0.9), 1 - at(s.blocks[0] + 0.3, s.blocks[0] + 1.6)); out.line = 1 - at(s.shell[0] + 2, s.shell[0] + 3.2);
  out.blocks = at(s.blocks[0] + 0.1, s.blocks[1] - 0.1); out.skirt = at(s.facade[0] + 0.1, s.facade[1] - 0.9); out.lamps = at(s.facade[0] + 1.6, s.facade[1] + 0.4); out.park = at(s.park[0] + 0.1, s.park[1] - 1.1); out.end = at(s.shell[0], s.park[1]); return out;
}
