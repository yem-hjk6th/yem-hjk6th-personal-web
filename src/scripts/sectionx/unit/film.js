// The first part of the film of Section X: one unit comes apart in six directions, then its steel cage, its mold and its concrete.
// Pure numbers, as a function of time (s): place of every layer, cage, mold, hook, slings, concrete, camera. The scene draws them, the clearance test samples them.
import { clamp, lerp, smooth } from '../../printcell/pack.js';
import { byId as house, STREET } from '../house.js';
import { C, CORE_PINS, F1, H, parts, R0, T, X } from './parts.js';

const span = (t, a, b) => clamp((t - a) / (b - a)), soft = (u) => { u = clamp(u); return u * u * u * (u * (6 * u - 15) + 10); };
/** starts gently, runs out long: for things that come to rest far away */
const glide = (u) => { u = clamp(u); const e = u * u * (3 - 2 * u); return 1 - (1 - e) ** 1.7; };

export const LEN = { unit: 11.6, cast: 12.3 }, CAST = LEN.unit, END = LEN.unit + LEN.cast;
export const DIR = { R: [0, 0, 1], F: [0, 0, -1], E: [0, 1, 0], D: [0, -1, 0], G: [-1, 0, 0], S: [1, 0, 0] };
export const LIE = H / 2 - X / 2; // the mold lies: its middle is level with the middle of the unit
// The unit that is cast here is the first one that the crane sets on the site. Drawing and model of the house differ by some centimeters: while the shell stands up, it takes on the measures of the house.
export const FIRST = 'low_3', YARD_X = -7.2, SHIFT = 0.05, low = house[FIRST], FOOT = Math.min(...low.near.map((q) => q[5])); // YARD_X: its corner on the street where it stands up; SHIFT: middle of the house against the middle of the unit
export const EXACT = [...low.near, ...low.boxes].filter((q) => q[0] === 'C').map(([, x0, x1, y0, y1, z0, z1]) => [x0 - low.x, x1 - low.x, y0 - SHIFT, y1 - SHIFT, z0 - FOOT, z1 - FOOT]);

// ---- distances (m) of every layer from its closed place, along its direction; wide picture and upright picture (phone)
const WIDE = { R9: 3.0, R8: 3.45, R7: 4.35, R6: 5.35, R5: 6.35, R4: 7.35, R3: 8.5, R2: 9.6, R1: 10.65, F1: 2.35, F2: 3.35, F3: 4.4, F4: 5.4, F5: 6.35, F6: 7.35, F7: 8.05,
  E1: 2.5, E2: 4.8, E3: 7.2, E4: 9.5, E5: 11.8, E6: 14.1, E7: 16.4, E8: 18.7, D7: 2.7, D8: 5.0, D9: 7.3, D10: 9.6, D13: 11.9, D15: 14.1, D17: 16.3, D18: 18.3,
  D6: 4.8, D5: 7.7, D4: 10.6, D3a: 13.9, D3b: 14.8, D2: 18.2, D1: 21.6, S1: 6.9, S2: 12.3, S3: 15.2, S4: 15.2, S5: 19.2 };
const TALL = { R9: 2.9, R8: 3.4, R7: 4.4, R6: 5.6, R5: 6.8, R4: 8.0, R3: 9.4, R2: 10.7, R1: 12.0, F1: 2.5, F2: 3.7, F3: 4.95, F4: 6.1, F5: 7.3, F6: 8.6, F7: 9.4,
  E1: 1.9, E2: 3.2, E3: 4.6, E4: 5.95, E5: 7.3, E6: 8.65, E7: 10.0, E8: 11.3, D7: 2.1, D8: 3.5, D9: 4.9, D10: 6.2, D13: 7.5, D15: 8.7, D17: 9.9, D18: 11.1,
  D6: 3.2, D5: 4.7, D4: 6.2, D3a: 7.9, D3b: 8.5, D2: 9.9, D1: 11.4, S1: 5.6, S2: 8.0, S3: 10.3, S4: 8.2, S5: 10.4 };
const NONE = {}, SIDE = { S3: -2.9, S4: 2.6 }; // on the upright picture two boards stand beside the row
/** the corner of the unit in the coordinates of the house: the shell stands up where the crane takes it */
export const corner = (slim) => [YARD_X + X - (slim ? TALL : WIDE).S5, SHIFT, STREET - LIE];
export const layout = (slim) => (slim ? TALL : WIDE), aside = (slim) => (slim ? SIDE : NONE);
const far = new Map([WIDE, TALL].map((q) => { const m = {}; for (const p of parts) m[p.arm] = Math.max(m[p.arm] ?? 0, q[p.id]); return [q, m]; }));

// ---- the three beats: [directions, start, seconds of one layer, seconds between the outermost and the innermost layer]
export const BEATS = [[['D', 'E'], 1.15, 2.8, 0.6], [['R', 'F'], 3.35, 2.4, 0.6], [['G', 'S'], 5.15, 2.4, 0.6]], OPEN = 8.15;
const beatOf = Object.fromEntries(BEATS.flatMap(([arms, ...v]) => arms.map((a) => [a, v])));
/** how far a layer is out at time t, 0 .. 1; the outermost leaves first, so that no layer overtakes another */
export function out(p, t, slim) { const L = layout(slim), [t0, dur, lag] = beatOf[p.arm]; return glide((t - t0 - lag * (1 - L[p.id] / far.get(L)[p.arm])) / dur); }
/** Distances of all layers at time t, into o.d; o.s = how much of the cage, the boards and the mold is there: they come out of the dark beside their places. */
export function spread(t, slim, o) { const L = layout(slim); for (const p of parts) { const e = out(p, t, slim), l = L[p.id]; o.d[p.id] = p.arm === 'S' && p.id !== 'S1' ? lerp(l - 3.7, l, e) : l * e; if (p.arm === 'S') o.s[p.id] = p.id === 'S1' ? smooth(o.d.S1 / 1.4) : smooth(e / 0.4); } return o; }
/** On the way into a near view (near.js), out of it or in it. to: the view, null = the film, whose state is in o; from: a state that was held before, or null; u: 0 .. 1. Cage, boards and mold stay outside at their places when a view does not show them, and the boards keep ahead of the mold. */
export function aim(o, { to, from, u }, slim) {
  const L = layout(slim), go = (k, id, v) => (from ? lerp(from[k][id], v, u) : v); o.near = from ? lerp(from.near, to ? 1 : 0, u) : to ? 1 : 0;
  for (const { id, arm } of parts) { o.d[id] = go('d', id, to ? to.way[id] ?? (arm !== 'S' ? 0 : 'S5' in to.way ? to.way.S5 - 2.35 : L[id]) : o.d[id]); if (arm === 'S') { const s = to ? Number(id in to.way) : o.s[id]; o.s[id] = go('s', id, s); if (from && (id === 'S3' || id === 'S4')) o.s[id] = lerp(from.s[id], s, s < from.s[id] ? clamp(u * 4) : clamp(u * 4 - 3)); } } // the boards leave first and come last
  if (from) o.s.S1 *= lerp(1, smooth((o.d.S1 - 2.12) / 0.4), Math.max(from.near, to ? 1 : 0)); return o; // the cage is seen when it is clear of the concrete
}
const WALL = { E2: 'E5', E3: 'E5', E4: 'E5', D7: 'D8' };
/** How much of a layer is seen, from the distances alone. What sits inside the concrete, or stands under the unit, is not seen in the closed unit: it appears when it is clear of the other parts. ghost: the same for the clear body around pipes and tubes. */
export function seen(id, o, slim, ghost = false) {
  const d = o.d; if (id in o.s) return o.s[id]; if (id === 'F6' || id === 'F7') return smooth((d[id] - 0.2) / 0.9); const w = WALL[id]; if (!w) return 1;
  if (id === 'E3' && !ghost) return slim ? smooth((d.E3 - d.E1 - 2.31) / 0.35) : smooth((d.E3 - d.E2 - 2.09) / 0.28); // its arm reaches into the room
  return smooth((d[w] - d[id] - 0.26) / 0.7);
}
/** the clear body in the middle appears where the concrete has left */
export const shell = (o) => smooth((Math.min(o.d.R7, o.d.F5, o.d.E5, o.d.D8) - 0.3) / 1.6);
export const lamp = (t) => 1 - smooth(span(t, BEATS[0][1] + 0.2, BEATS[1][1] + 0.6)); // the warm light in the room

// ---- the casting, seconds after CAST. One crane does all of it: it takes the cage, tips it onto its side, carries it over the mold and lets it down; it lifts the core; it stands the unit up.
export const TIMES = { fade: [0, 0.6], hook: [0.05, 0.4], carry: [0.42, 2.75], turn: [0.45, 2.3], down: [2.95, 4.45], free: [4.5, 5.15], clear: [4.35, 4.95], pour: [4.95, 7.0], shut: [7.0, 7.35], sides: [7.3, 8.25], reach: [7.15, 7.75], core: [7.75, 9.0], back: [9.0, 9.5], stand: [9.55, 11.25], let: [11.75, 12.3], join: [11.7, 12.3], swap: [11.8, 12.2] };
const Q = TIMES, q = (k, t) => soft(span(t, ...Q[k]));
export const OVER = 2.5, CORE_UP = 8.4, SIDE_OUT = 1.15;
const PINS = [[-X / 2 - 0.04, 3.19 - H / 2], [-X / 2 - 0.04, 0.38 - H / 2]], WIDTH = C / 2 + 0.1, REACH = 3.5, LONG2 = PINS[0][1] ** 2 + WIDTH ** 2 + REACH ** 2; // the slings hold the cage on the side that ends up on top
/** The cage hangs on the hook: first by its upper edge, so that it tips under its own weight; then the slings of its foot are drawn in until it lies. cx, cz: its middle; a: angle. Writes hook and ends. */
function hold(cx, cz, a, o) {
  const s = Math.sin(a), c = Math.cos(a), P = PINS.map(([x, z]) => [x * c + z * s, -x * s + z * c]), [ax, az] = P[0], dx = (ax - Math.hypot(ax, 0.3)) / 2; // the hook: over the upper edge at first, over the middle of the cage as soon as this edge has passed it
  o.hx = cx + dx; o.hz = cz + az + Math.sqrt(LONG2 - WIDTH ** 2 - (dx - ax) ** 2); P.forEach(([x, z], i) => { for (let k = 0; k < 2; k++) { const e = o.ends[i * 2 + k]; e[0] = cx + x; e[1] = C / 2 + (k ? 1 : -1) * WIDTH; e[2] = cz + z; } }); o.n = 4;
}
/** The slings let go or arrive, u: 1 = fastened .. 0 = far above: the hook leaves upward and they swing together under it. */
function loose(u, o) {
  if (u >= 1) return; const v = 1 - u, up = 9 * v * v, k = 1 - smooth((v - 0.1) / 0.75); for (let i = 0; i < o.n; i++) { const e = o.ends[i], x = e[0] - o.hx, y = e[1] - C / 2, z = o.hz - e[2], l = Math.hypot(x, y, z), w = k + (1 - k) * 0.06; e[0] = o.hx + x * w; e[1] = C / 2 + y * w; e[2] = o.hz + up - Math.sqrt(l * l - (x * x + y * y) * w * w); } o.hz += up;
}
/** everything of the casting at time t (s of the film) */
export function casting(t, slim, o) {
  const c = t - CAST, L = layout(slim), mx = L.S5, mz = LIE; o.ends ??= [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]]; o.n = 0; o.hook = c < 0 ? 0 : smooth(span(c, ...Q.hook)); o.others = 1 - smooth(span(c, ...Q.fade)); // the other layers leave
  // the cage: middle and angle (0 upright, a quarter turn on its side)
  const xa = L.S1 + X / 2, xb = mx + H / 2, zb = mz + X / 2 + OVER, up = soft(span(c, Q.carry[0], Q.carry[0] + 1.5)); o.cx = lerp(xa, xb, q('carry', c)); o.cz = lerp(H / 2, zb, up) - OVER * q('down', c); o.turn = q('turn', c) * Math.PI / 2; o.gold = smooth(span(c, 0.1, 0.7));
  o.clear = smooth(span(c, ...Q.clear)) * (1 - smooth(span(c, ...Q.shut))); // the two near sides of the mold turn clear while the concrete rises
  o.fill = span(c, ...Q.pour); o.wet = 1 - smooth(span(c, Q.pour[1] + 0.2, Q.sides[1] + 0.8));
  o.side = q('sides', c); o.sideA = 1 - smooth(span(c, Q.sides[0] + 0.55, Q.sides[1])); const k = span(c, ...Q.core); o.core = k * k * (1.6 - 0.6 * k); o.coreA = k < 1 ? 1 : 0; // the core is lifted off and leaves the picture
  o.stand = q('stand', c); o.tip = (1 - o.stand) * Math.PI / 2; o.plate = smooth(span(c, 1.15, 2.05)); o.house = smooth(span(c, Q.stand[0] + 0.3, Q.stand[1])); // house: the shell takes on the exact measures of the unit in the model of the house
  o.leave = smooth(span(c, ...Q.join)); o.leave2 = smooth(span(c, ...Q.swap)); // the street comes out of the dark under the unit: floor and pad of the mold go, the unit of the house takes the place of the shell
  if (c >= 0 && c < Q.free[1]) { hold(o.cx, o.cz, o.turn, o); loose(1 - span(c, ...Q.free), o); }
  else if (c >= Q.reach[0] && c < Q.core[1]) { o.n = 4; o.hx = mx + (F1 + R0) / 2; const z = mz + X + 0.15 + CORE_UP * o.core; o.hz = z + 3.4; CORE_PINS.forEach(([x, y], i) => { const e = o.ends[i]; e[0] = mx + x; e[1] = y; e[2] = z; }); loose(span(c, ...Q.reach), o); }
  else if (c >= Q.back[0]) { // two slings on the upper edge. The line through them runs past the foot and the center of weight: the hook always carries half of the unit, the edge on the pad the other half
    const s = Math.sin(o.tip), g = Math.cos(o.tip), h = lerp(H, EXACT[0][5], o.house) + 0.03; o.n = 2; o.hx = mx - (X + 0.03) * g + h * s; const z = mz + (X + 0.03) * s + h * g; o.hz = z + 3.4; for (let i = 0; i < 2; i++) { const e = o.ends[i], w = EXACT[i]; e[0] = o.hx; e[1] = lerp(i ? C + 0.1 : -0.1, (w[2] + w[3]) / 2, o.house); e[2] = z; } loose(Math.min(span(c, ...Q.back), 1 - span(c, ...Q.let)), o);
  }
  return o;
}

// ---- camera: [time, point looked at x, y, z, azimuth, height angle (deg), meters over the height of the picture, width / height that has to fit, opening angle (deg)]
const monotone = (keys) => { // monotone cubic through the keys: no overshoot, no kink
  const t = keys.map((k) => k[0]), n = keys.length, d = keys[0].length - 1, h = t.slice(1).map((x, i) => x - t[i]), S = h.map((w, i) => Array.from({ length: d }, (_, c) => (keys[i + 1][c + 1] - keys[i][c + 1]) / w));
  const M = keys.map((_, i) => Array.from({ length: d }, (_, c) => { if (!i || i === n - 1) return 0; const a = S[i - 1][c], b = S[i][c]; if (a * b <= 0) return 0; const p = 2 * h[i] + h[i - 1], r = h[i] + 2 * h[i - 1]; return (p + r) / (p / a + r / b); }));
  return (x, res) => { x = clamp(x, t[0], t[n - 1]); let i = 0; while (i < n - 2 && x >= t[i + 1]) i++; const w = h[i], u = (x - t[i]) / w, u2 = u * u, u3 = u2 * u; for (let c = 0; c < d; c++) res[c] = (2 * u3 - 3 * u2 + 1) * keys[i][c + 1] + (u3 - 2 * u2 + u) * w * M[i][c] + (3 * u2 - 2 * u3) * keys[i + 1][c + 1] + (u3 - u2) * w * M[i + 1][c]; return res; };
};
const LONG = 3.2; // deg: a very long lens, nearly the parallel view of the drawing of 2017
export const CLOSED = { wide: [1.05, 1.9, 1.86, -45, 35.264, 7.1, 1.6, LONG], tall: [1.05, 1.9, 1.86, -45, 35.264, 7.5, 0.8, LONG] };
export const SPREAD = { wide: [1.05, 1.9, 1.85, -45, 35.264, 27.2, 1.6, LONG], tall: [1.05, 1.9, 1.85, -45, 35.264, 29, 0.8, LONG] };
const WALLS_OUT = { wide: 24.6, tall: 27.6 }; // m: what the picture has to show when the first two directions are out
const M_LOG = 5, log = (v) => v.map((x, i) => (i === M_LOG ? Math.log(x) : x)); // on the way to the mold the picture grows evenly for the eye: the logarithm of the meters is what moves
const film = (slim) => {
  const k = slim ? 'tall' : 'wide', mx = layout(slim).S5, K = (t, ...v) => [CAST + t, ...log(v)], keys = slim
    ? [[0.95, mx - 0.9, 1.9, 2.55, -45, 35, 13.2, 0.8, 7], [2.45, mx + 1.85, 1.9, LIE + 1.75, -47, 36, 9.8, 0.86, 22], [4.2, mx + 1.85, 1.9, LIE + 1.35, -47, 36, 9.4, 0.86, 22], [5.5, mx + 1.85, 1.9, LIE + 1.0, -45, 33, 7.6, 0.9, 22], [7.4, mx + 1.85, 1.9, LIE + 1.0, -46, 33, 7.8, 0.9, 22], [9.7, mx + 1.3, 1.9, LIE + 1.6, -54, 27, 9.6, 0.9, 24], [11.4, mx - 0.7, 1.9, LIE + 1.95, -62, 21, 10.6, 0.9, 27], [LEN.cast, mx - 1.05, 1.9, LIE + 1.9, -66, 20, 11.2, 0.9, 30]]
    : [[0.95, mx - 4.6, 1.9, 2.2, -45, 35, 13.4, 1.6, 7], [2.45, mx + 2.0, 1.9, LIE + 1.9, -47, 36, 9.0, 1.5, 22], [4.2, mx + 2.1, 1.9, LIE + 1.45, -47, 36, 8.5, 1.5, 22], [5.5, mx + 2.05, 1.9, LIE + 1.05, -44, 32, 6.9, 1.4, 22], [7.4, mx + 2.05, 1.9, LIE + 1.05, -46, 32, 7.0, 1.4, 22], [9.7, mx + 1.4, 1.9, LIE + 1.6, -54, 27, 8.4, 1.4, 24], [11.4, mx - 0.5, 1.9, LIE + 1.95, -62, 21, 9.4, 1.4, 27], [LEN.cast, mx - 0.8, 1.9, LIE + 1.9, -66, 20, 10, 1.4, 30]];
  return monotone([K(0, ...SPREAD[k]), ...keys.map((v) => K(...v))]);
};
const TRACK = { wide: film(false), tall: film(true) }, R = new Array(8).fill(0);
/** pose at time t: [x, y, z, azimuth, height angle, meters over the height, fit, opening angle] */
export function view(t, slim, res = R) {
  const k = slim ? 'tall' : 'wide'; if (t >= CAST) { TRACK[k](t, res); res[M_LOG] = Math.exp(res[M_LOG]); return res; }
  const A = CLOSED[k], B = SPREAD[k], [, t0, dur] = BEATS[0], w = WALLS_OUT[k], m = A[M_LOG] + (w - A[M_LOG]) * glide((t - t0 + 0.12) / dur) + (B[M_LOG] - w) * soft(span(t, 3.2, OPEN)); // the picture grows with the outermost layers, just ahead of them
  const u = (m - A[M_LOG]) / (B[M_LOG] - A[M_LOG]); for (let i = 0; i < 8; i++) res[i] = i === M_LOG ? m : lerp(A[i], B[i], u); return res;
}

export { C, H, T, X };
