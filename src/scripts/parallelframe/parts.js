// The timber structure of the whole building and the way every part comes in: cores and shafts floor by floor, columns, then beams and floors level by level
// with the stairs between them, and the roofs. Everything comes straight down, the lower part before the one above it.
// The facade of the last step has its own file (shell.js).
// Scene units: 10.6 per foot, as in the figure of the corner (../parallel/). x runs toward the south, y toward the east, z up; z = 0 is the ground floor.
import { builder } from '../parallel/build.js';
import { ROOFS } from './facade.js';
import { BAR, BEAMS, BENT, COLUMNS, FLOORS, PASSAGE, RIBS, SHAFTS, STAIRS, STRINGS } from './model.js';
import { STEPS } from './steps.js';

export const FT = 10.6, DROP = 34 * FT; // how far above its place a part comes into view
export const BAND = [28, 58]; // the mixing bar: from the third floor up to its roof deck (feet)
export { BAR };

export const CLOSE = 0.62; // how long a part of the facade is on its way (s)
const FALL = 0.8, FLOOR = STEPS.floors - 0.45, LAID = 0.17; // fall of a part (s); start of the first beams, while the last columns come down; a floor follows its beams
const RISE = [[20, 0], [29, 0.3], [41, 0.52], [47, 0.68], [53, 0.84], [59, 1], [65, 1.16], [71, 1.31], [999, 1.45]]; // up to which height (feet), when the beams of a floor set off (s after FLOOR): from the ground up, the roofs last
const HIGH = { t: [0, 12, 28, 40, 52, 80], c: [0, 16, 28, 42.5, 58, 80], r: [0, 12, 28, 46, 58, 70, 90] }, volume = (v) => (v < -36 ? 't' : v < 40 ? 'c' : 'r'); // heights of the floors in the three volumes: tourists, commuters, residents; then the roof
const clamp = (x) => (x < 0 ? 0 : x > 1 ? 1 : x), east = (v) => clamp((v + 75) / 180), rise = (z) => FLOOR + RISE.find(([h]) => z < h)[1];
const beams = (z, v) => rise(z) + 0.06 * east(v), slab = (z) => rise(z) + LAID;
/** Steps come between two floors: after the lower one, before the beams of the upper one; the topmost step with the floor it leads to. The steps beside the seats of the auditorium lie on its sloped floors. */
const between = (z, v, u = 0, H = HIGH[volume(v)]) => {
  if (v > 55 && v < 91 && u > 8 && u < 39) for (const f of [40, 52, 64]) if (z > f - 0.6 && z < f + 6.4) return slab(f) + 0.01 + 0.006 * (z - f);
  let n = 1; while (n < H.length - 1 && z > H[n] - 0.02) n++; if (z > H[n] - 0.7 && n < H.length - 1) return slab(H[n]) - 0.01; const a = n < 2 ? FLOOR - 0.2 : slab(H[n - 1]) + 0.01, b = rise(H[n]) - 0.03; return a + Math.max(0.02, b - a) * clamp((z - H[n - 1]) / (H[n] - H[n - 1])); };

// what the layers are: all pieces of a layer share its color and step back together
const KEYS = ['ground', 'core', 'post', 'beam', 'rib', 'floor', 'roof', 'show', 'string', 'stair', 'side', 'egress', 'other'], SHELL = ['sheet', 'panel', 'fin', 'closed', 'pane', 'rail', 'light'];
export const LAYERS = [...KEYS, ...SHELL].map((key, i) => { const shell = SHELL.includes(key); return { key, i, shell, travel: shell ? CLOSE : FALL, spread: 1, still: key === 'ground', lit: key === 'show' || key === 'string' ? 1 : key === 'egress' ? 2 : 0 }; });
export const BY = Object.fromEntries(LAYERS.map((l) => [l.key, l]));

const STYLE = { ground: [13, 0x5a5c5e], core: [11, 0xc49d70], post: [1, 0xb98350], beam: [1, 0x8a5630], rib: [1, 0x8a5630], floor: [12, 0xc79f6d], roof: [12, 0xbd9464], show: [1, 0xdcbf98], string: [1, 0x8a5630], stair: [1, 0xd6b88e], side: [1, 0x8a5630], egress: [1, 0xdcbf98], other: [1, 0xdcbf98] }; // CLT light, columns warmer, glulam dark
const style = (key) => [...STYLE[key], 100];

/** Height over a point in plan of a surface that lies d above the underside of a roof. */
export const over = ([h, a, c, , , , , w = 0], d = 0) => (x, y) => h + a * x + c * y + w * x * y + d;
/** A layer of a roof from lo to hi above its underside. The one with a twist is laid in fields of 16 ft, so that it stays on what is below it. */
export function lay(plate, r, lo, hi) {
  if (!r[7]) { plate(r[5], over(r, lo), over(r, hi), { holes: r[6] }); return; } const M = 16, line = r[5], span = [0, 1].map((k) => [Math.floor(Math.min(...line.map((p) => p[k])) / M), Math.floor(Math.max(...line.map((p) => p[k])) / M)]);
  const clip = (L, k, v, s) => L.flatMap((p, i) => { const q = L[(i + 1) % L.length], a = (p[k] - v) * s, b = (q[k] - v) * s, m = [0, 1].map((j) => (j === k ? v : p[j] + ((q[j] - p[j]) * a) / (a - b))); return [...(a >= 0 ? [p] : []), ...(a * b < 0 ? [m] : [])]; });
  for (let i = span[0][0]; i <= span[0][1]; i++) for (let j = span[1][0]; j <= span[1][1]; j++) { let L = line; for (const [k, v, s] of [[0, i * M, 1], [0, (i + 1) * M, -1], [1, j * M, 1], [1, (j + 1) * M, -1]]) L = clip(L, k, v, s); if (L.length > 2) plate(L, over(r, lo), over(r, hi), { cut: (p, q) => [0, 1].some((k) => p[k] === q[k] && p[k] % M === 0) }); }
}

export function buildFrame({ hulls = false } = {}) {
  const b = builder({ by: BY, style, hulls }), { quad, block, box, plate, board } = b; b.scale(FT); let last = 0;
  const P = (key, at, g = 0, s, top = 0) => { last = Math.max(last, at + FALL); b.P(key, { d: at, g, s, o: [0, 0, -16 * FT * clamp((top - 60) / 30)] }); }; // top: height of a part high up, which has a shorter way, so that it stays inside the picture
  /** A straight part between two ends: middle of each in plan, width, underside and top, also at the far end if it slopes. */
  const bar = ([x0, y0, x1, y1, w, a0, a1, b0 = a0, b1 = a1]) => { const l = Math.hypot(x1 - x0, y1 - y0) || 1, nx = (-(y1 - y0) / l) * w / 2, ny = ((x1 - x0) / l) * w / 2; block([[x0 - nx, y0 - ny, a0], [x1 - nx, y1 - ny, b0], [x1 + nx, y1 + ny, b0], [x0 + nx, y0 + ny, a0], [x0 - nx, y0 - ny, a1], [x1 - nx, y1 - ny, b1], [x1 + nx, y1 + ny, b1], [x0 + nx, y0 + ny, a1]]); };
  const grain = ([x0, y0, x1, y1]) => (Math.abs(x1 - x0) > Math.abs(y1 - y0) ? 0 : 1);

  // ---- ground floor, columns ----
  for (const [n, t, [z], line] of FLOORS) if (n === 1) { P('ground', -9); plate(line, z - t, z); }
  COLUMNS.forEach(([u, v, foot, a, c], i) => { P('post', 0.72 + 0.62 * east(v) + 0.12 * clamp((u + 45) / 100), 2, i * 31, c); box(u - 0.825, u + 0.825, v - 0.835, v + 0.835, foot, (x, y) => a + (c - a) * clamp((y - v + 0.835) / 1.67)); });

  // ---- cores and shafts: four walls a floor, with their doors ----
  const wall = (p, q, r, s, z0, z1, z2, door) => { // p to q outside, s to r inside; z1, z2: head at the two ends; door: from, to as a share of the length, height of its head
    const at = (a, c, t, z) => [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t, z], head = (t) => z1 + (z2 - z1) * t, mid = [(p[0] + r[0]) / 2, (p[1] + r[1]) / 2, (z0 + z1) / 2], [t0, t1, h] = door ?? [1, 1, z0];
    for (const [a, c] of [[p, q], [s, r]]) { if (door) for (const [m, n] of [[0, t0], [t1, 1]]) quad([at(a, c, m, z0), at(a, c, n, z0), at(a, c, n, h), at(a, c, m, h)], mid, null, 4); quad([at(a, c, 0, h), at(a, c, 1, h), at(a, c, 1, head(1)), at(a, c, 0, head(0))], mid, null, door ? 1 : 0); }
    quad([at(p, q, 0, z1), at(p, q, 1, z2), at(s, r, 1, z2), at(s, r, 0, z1)], mid); for (const t of [0, 1]) quad([at(p, q, t, z0), at(s, r, t, z0), at(s, r, t, head(t)), at(p, q, t, head(t))], mid);
    if (door) { for (const [t, o] of [[t0, 0], [t1, 1]]) quad([at(p, q, t, z0), at(s, r, t, z0), at(s, r, t, h), at(p, q, t, h)], at(p, q, o, z0)); quad([at(p, q, t0, h), at(p, q, t1, h), at(s, r, t1, h), at(s, r, t0, h)], [mid[0], mid[1], h + 1]); }
  };
  const when = (z, k) => STEPS.cores + 0.06 + 0.78 * (z / 70) + 0.03 * k;
  SHAFTS.forEach(({ o, i, z, top, doors, gaps, skip }) => z.forEach((z0, k) => { for (let e = 0; e < 4; e++) {
    if (skip.includes(e)) continue; const f = (e + 1) % 4, end = k === z.length - 1, gap = gaps.find((g) => g[0] === e && g[1] === k), door = doors.find((d) => d[0] === e && d[1] === k), mix = (a, c, t) => [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t], [t0, t1] = gap ? gap.slice(2) : [0, 1];
    P('core', when(z0, e), 0, z0 * 3 + e * 17); wall(mix(o[e], o[f], t0), mix(o[e], o[f], t1), mix(i[e], i[f], t1), mix(i[e], i[f], t0), z0, end ? top[e] : z[k + 1], end ? top[f] : z[k + 1], door?.slice(2)); } }));
  PASSAGE.forEach(([p, q, t, z0, z1], k) => { const a = (r) => [r[0] + t[0], r[1] + t[1]]; P('core', when(16, k), 0, k * 9); wall(p, q, a(q), a(p), z0, z1, z1); });

  // ---- beams and floors, level by level ----
  BEAMS.forEach((list, k) => { for (const q of list) { const v = (q[1] + q[3]) / 2, z = Math.max(q[6], q[8] ?? 0), low = k < 5 && ![28, 58, ...HIGH[volume(v)], ...(v > 40 ? [40, 52, 64] : [])].some((h) => z > h - 2.2 && z < h + 0.3); P('beam', low ? between(z, v) - 0.02 : beams(k < 5 ? z : 99, v), grain(q), undefined, z); bar(q); } }); for (const [, z0, z1, line] of BENT) { P('beam', beams(z1, 60)); plate(line, z0, z1); }
  for (const q of RIBS) { P('rib', beams(q[5] < 46 ? 40 : q[5] < 58 ? 52 : 64, 70), grain(q)); bar(q); }
  for (const [n, t, [z, a = 0, c = 0], line, holes = []] of FLOORS) { if (n < 2) continue; const top = (x, y) => z + a * x + c * y; P('floor', slab(Math.min(...line.map((p) => top(...p)))) + (a || c ? 0.03 : 0), 0, 7); plate(line, (x, y) => top(x, y) - t, top, { holes }); }
  ROOFS.forEach((r, i) => { P('roof', slab(99) + 0.05 * i, 0, 7, [70, 80, 90][i]); lay(plate, r, 0, r[3]); });

  // ---- stairs ----
  const flight = (key, { steps, land }, H) => { for (const q of steps) { P(key, between(q[6], (q[1] + q[3]) / 2, (q[0] + q[2]) / 2, H), grain(q)); bar(q); } for (const [z0, z1, line] of land) { P(key, between(z1, line[0][1], line[0][0], H), 0); plate(line, z0, z1); } };
  flight('show', STAIRS.show); flight('side', STAIRS.long, HIGH.t); flight('stair', STAIRS.other); flight('egress', STAIRS.egressc); flight('other', STAIRS.egresst); flight('other', STAIRS.egressr);
  for (const [k, a, d, o, line] of STRINGS) { const lo = Math.min(...line.map((p) => p[1])); P(k ? 'side' : 'string', between(lo + 0.3, a[1], a[0], k === 1 ? HIGH.t : undefined) - 0.02, 0); board(line, a, d, o); } // the beams of a stair before its steps
  return { solid: b.solid, clear: b.clear, pieces: b.pieces, last };
}

/** What is seen of a layer at time t (0..1) and how much of it is gold (0..1). */
export function shown(l, t, out) {
  const s = (a, d) => { const u = clamp((t - a) / d); return u * u * (3 - 2 * u); }, S = STEPS.stairs;
  const back = 1 - s(STEPS.facade, 0.45); out.see = l.lit || l.shell ? 1 : 1 - (l.still ? 0.6 : 0.7) * s(S, 0.55) * back; out.gold = l.lit ? s(S + (l.lit > 1 ? 0.55 : 0.12), 0.4) * back : 0; return out;
}
/** How far the mixing bar has run through the building (0..1), and how strong it is seen. */
export function band(t) { const s = (a, d) => clamp((t - a) / d), u = s(STEPS.bar + 0.02, 1.35), e = u * u * (3 - 2 * u); return { reach: e, see: s(STEPS.bar, 0.25) * (1 - s(STEPS.stairs - 0.05, 0.45)), dim: s(STEPS.bar - 0.05, 0.7) * (1 - s(STEPS.stairs, 0.55)) }; } // dim: the timber around it steps back a little
