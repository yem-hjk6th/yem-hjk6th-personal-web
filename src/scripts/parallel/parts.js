// The complete corner of the building with the showcase stair, part by part, and the way every layer has to go when the corner is pulled apart.
// Columns, beams, slabs, hung ceilings, stairs, railings, fins and the panels of the walls stand where the project model has them (model.js, in feet).
// The layers inside floor, wall and roof, the footings and the drain come from the detail drawing, fitted into the thickness the model leaves for them.
// Scene units: 10.6 per foot, the scale of the drawing. x runs along the long glass front, y into the depth, z up; z = 0 is the ground floor.
import { builder } from './build.js';
import { ACROSS, ALONG, CEILINGS, COLUMNS, ENDFINS, FINS, FLIGHTS, FLOORS, GUARDS, ROOF, ROOFLINE, SOFFIT, WALLS } from './model.js';

export const FT = 10.6;
const LEVELS = [2, 3, 4, 5], UP = 132, base = (n) => 100 + UP * (n - 2); // pulled apart: the floors stand this much farther from each other, floor by floor
const FLOOR_AT = { 2: 3.05, 3: 5.15, 4: 7.1, 5: 8.75 }, FLIGHT_AT = { 1: 1.2, 2: 4.2, 3: 6.2, 4: 8 }; // when they set off (s)
const FAR = { steel: 560, metal: 640, window: 725, glass: 800 }, LEFT = { steel: 180, metal: 262, window: 334, glass: 398 }, RAISED = 330, LOWERED = [8, 2]; // how far the two walls stand off, how much higher, and when they come down to their level
// key: [number in the legend, group, pulled apart by x, y, z, sets off, travels, first to last piece]
const T = {
  foot: [39, 'ground', 0, 0, 0, 0, 1, 0], pipe: [38, 'ground', 0, 0, 0, 0, 1, 0], mat: [40, 'ground', 0, 0, 0, 0, 1, 0], post: [14, 'frame', 0, 0, 0, 0, 1, 0],
  mud: [37, 'ground', 0, 0, 12, 0.2, 0.8, 0], vapor: [11, 'ground', 0, 0, 26, 0.3, 0.85, 0], wool: [12, 'ground', 0, 0, 38, 0.4, 0.9, 0], slab: [36, 'ground', 0, 0, 47, 0.5, 0.95, 0], grid: [35, 'ground', 0, 0, 61, 0.62, 1, 0.2], tile: [34, 'ground', 0, 0, 100, 0.85, 1.1, 0],
};
for (const n of [1, 2, 3, 4]) { const z = 100 + UP * (n - 1), t = FLIGHT_AT[n]; Object.assign(T, { [`string${n}`]: [27, 'stair', 0, 0, z, t, 1.2, 0], [`step${n}`]: [26, 'stair', 0, 0, z + 10, t + 0.12, 1.2, 0.45], [`rail${n}`]: [25, 'stair', 0, 0, z + 22, t + 0.42, 1.15, 0.42], [`pane${n}`]: [28, 'stair', 0, 0, z + 22, t + 0.42, 1.15, 0.42] }); }
for (const n of LEVELS) {
  const z = base(n), t = FLOOR_AT[n]; Object.assign(T, {
    [`tray${n}`]: [23, 'frame', 0, 0, z + 34, t, 1.2, 0], [`hang${n}`]: [22, 'frame', 0, 0, z + 34, t, 1.2, 0], [`duct${n}`]: [15, 'frame', 0, 0, z + 46, t, 1.2, 0], [`joist${n}`]: [33, 'frame', 0, 0, z + 62, t + 0.12, 1.15, 0.25], [`front${n}`]: [33, 'frame', 0, 0, z + 72, t + 0.3, 1.3, 0],
    [`clt${n}`]: [32, 'stair', 0, 0, z + 84, t + 0.36, 1.12, 0], [`wood${n}`]: [31, 'stair', 0, 0, z + 97, t + 0.48, 1.12, 0], [`finish${n}`]: [30, 'stair', 0, 0, z + 108, t + 0.6, 1.12, 0], [`trim${n}`]: [29, 'stair', 0, 0, z + 118, t + 0.72, 1.08, 0], [`guard${n}`]: [28, 'stair', 0, 0, z + 118, t + 0.72, 1.08, 0],
  });
}
Object.assign(T, {
  side2: [33, 'frame', 0, 0, base(2) + 76, FLOOR_AT[2] + 0.2, 1.4, 0], rail5: [25, 'stair', 0, 0, base(5) + 118, FLOOR_AT[5] + 0.72, 1.08, 0], // the end of the handrail that stands on the fifth floor
  trayR: [23, 'frame', 0, 0, 660, 9.55, 1.2, 0], hangR: [22, 'frame', 0, 0, 660, 9.55, 1.2, 0], ductR: [15, 'frame', 0, 0, 672, 9.55, 1.2, 0], joistR: [33, 'frame', 0, 0, 700, 9.67, 1.18, 0.25],
  steel: [18, 'facade', 0, -FAR.steel, 0, 11.9, 1.1, 0.3], angle: [3, 'facade', 0, -FAR.steel, 0, 11.9, 1.1, 0.3], frame: [19, 'facade', 0, -FAR.metal, 0, 12.4, 1.2, 0.33], fins: [17, 'facade', 0, -FAR.metal, 0, 12.4, 1.2, 0.33], attic: [16, 'facade', 0, -FAR.metal, 0, 12.4, 1.2, 0.33], window: [20, 'facade', 0, -FAR.window, 0, 13.05, 1.2, 0.3], glass: [21, 'facade', 0, -FAR.glass, 0, 13.5, 1.2, 0.3], door: [41, 'facade', 0, -FAR.glass, 0, 13.5, 1.2, 0.3],
  steelL: [18, 'facade', -LEFT.steel, 0, 0, 11.9, 1.1, 0.16], angleL: [3, 'facade', -LEFT.steel, 0, 0, 11.9, 1.1, 0.16], finsL: [24, 'facade', -LEFT.metal, 0, 0, 12.4, 1.15, 0.16], frameL: [19, 'facade', -LEFT.metal, 0, 0, 12.4, 1.15, 0.16], windowL: [20, 'facade', -LEFT.window, 0, 0, 13.05, 1.15, 0.16], glassL: [21, 'facade', -LEFT.glass, 0, 0, 13.5, 1.15, 0.16],
  steelM: [18, 'facade', -LEFT.steel, 0, 0, 11.35, 1.75, 0], angleM: [3, 'facade', -LEFT.steel, 0, 0, 11.35, 1.75, 0], end: [16, 'facade', -LEFT.metal, 0, 0, 11.35, 1.75, 0], windowM: [20, 'facade', -LEFT.window, 0, 0, 11.35, 1.75, 0], glassM: [21, 'facade', -LEFT.glass, 0, 0, 11.35, 1.75, 0],
  deck: [13, 'roof', 0, 0, 745, 14.95, 1.1, 0], woolR: [12, 'roof', 0, 0, 775, 15.2, 1.1, 0], vaporR: [11, 'roof', 0, 0, 796, 15.4, 1.1, 0], purlin: [9, 'roof', 0, 0, 818, 15.6, 1.1, 0], anchor: [10, 'roof', 0, 0, 818, 15.6, 1.1, 0], gutter: [8, 'roof', 0, 0, 855, 15.87, 1.1, 0], flash: [7, 'roof', 0, 0, 851, 15.87, 1.1, 0], sheet: [6, 'roof', 0, 0, 874, 16.07, 1.1, 0],
  curb: [4, 'roof', 0, 0, 912, 16.33, 1.1, 0], infill: [5, 'roof', 0, 0, 912, 16.33, 1.1, 0], bracket: [3, 'roof', 0, 0, 912, 16.39, 1.1, 0.08], skyframe: [2, 'roof', 0, 0, 990, 16.57, 1.1, 0], skyglass: [1, 'roof', 0, 0, 1028, 16.77, 1.1, 0.2],
});
/** Parts that cannot come in on a straight line, with the place they turn at (x, y) and a little room they keep until the end (x). The front beams and one beam at the side go in under
 *  the landings, which are there before them. The lower wall at the end closes up in front and slides in past the corner column, behind the column that stands free. */
const via = (key) => (/^front/.test(key) ? [0, -64, 0] : key === 'side2' ? [170, 0, 0] : /^(steelM|angleM|end|windowM|glassM)$/.test(key) ? [-66, -280, -12] : null);
export const LAYERS = Object.entries(T).map(([key, [num, group, x, y, z, at, travel, spread]], i) => ({ key, i, num, group, by: [x, y, z], at, travel, spread, via: via(key), moves: !!(x || y || z), dips: /^(tray|hang|duct)/.test(key), slides: group === 'facade' }));
export const BY = Object.fromEntries(LAYERS.map((l) => [l.key, l]));
export const TOTAL = 18.35; // the whole build (s)
const LOW = -26, LIFTS = 1.42; // a hung ceiling comes in under its beams, waits a little low and is lifted into place once the beams and the slab are in

const clamp = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const ease = (u) => { u = clamp(u) ** 0.82; return u * u * u * (u * (6 * u - 15) + 10); }; // sets off gently, lands softly; the vertex shader has the same curve
/** Where a layer is at time t: what is left of its own way (x, y, z, eased per piece from the progress q) and the way all its pieces share (u, v, up). */
export function pose(l, t, out) {
  out.q = l.moves ? (t - l.at) / l.travel : 9; [out.x, out.y, out.z] = l.by; out.u = out.v = out.up = 0;
  if (l.via) { const p = (t - l.at) / l.travel, a = 1 - ease(p / 0.62), b = (1 - a) * (1 - ease((p - 0.38) / 0.62)); out.q = 9; out.u = l.by[0] * a + l.via[0] * b + l.via[2] * (1 - a) * Math.cbrt(b); out.v = l.by[1] * a + l.via[1] * b; out.up = l.by[2] * a; }
  if (l.dips) { out.q = 9; out.up = l.by[2] + (LOW - l.by[2]) * ease((t - l.at) / l.travel) - LOW * ease((t - l.at - LIFTS) / 0.9); }
  if (l.slides) out.up += RAISED * (1 - ease((t - LOWERED[0]) / LOWERED[1]));
  return out;
}
const tmp = {};
/** Offset of one piece from its closed place at time t. */
export function offset(p, t, out) { const l = LAYERS[p.layer]; pose(l, t, tmp); const f = 1 - ease(tmp.q - p.delay); out[0] = (tmp.x + p.off[0]) * f + tmp.u; out[1] = (tmp.y + p.off[1]) * f + tmp.v; out[2] = (tmp.z + p.off[2]) * f + tmp.up; return out; }

// materials: 0 metal, 1 glulam, 2 cross-laminated board, 3 concrete, 4 tiles, 5 mineral wool, 6 membrane, 7 roof sheet, 8 floor boards, 9 rubber mat, 10 plain
const STEEL = [0, 0xd3d7da], STYLE = {
  foot: [3, 0x8c8a85], pipe: [10, 0x6b7276], mat: [9, 0x3a4044], mud: [3, 0x7b7166], vapor: [6, 0x49545c], wool: [5, 0xd8cda6], slab: [3, 0xa5a49f], grid: [0, 0xb4babf], tile: [4, 0x868b8e],
  post: [1, 0xcfa47a], joist: [1, 0xc99d70], front: [1, 0xc99d70], side: [1, 0xc99d70], tray: [2, 0xc4b191], hang: STEEL, duct: [0, 0xb9bec3], clt: [2, 0xd9b78c], wood: [8, 0xa78560], finish: [10, 0x6a645d], trim: [0, 0xc3c8cc], guard: STEEL, string: [1, 0xb58a60], step: [1, 0xdfc6a3], rail: STEEL, pane: STEEL,
  steel: [0, 0x8f979e], angle: STEEL, frame: [0, 0xa3a9ae], fins: [0, 0xa9afb4], attic: [0, 0xa3a9ae], end: [0, 0xa3a9ae], window: [0, 0xc6cbce], door: [0, 0xe2e4e5],
  deck: [2, 0xd9b78c], woolR: [5, 0xd8cda6], vaporR: [6, 0x49545c], purlin: [0, 0xb4babf], anchor: [0, 0xe0e3e5], gutter: [0, 0x9aa1a6], flash: [0, 0xccd1d4], sheet: [7, 0x8d959b], curb: [0, 0xa0a7ac], infill: [5, 0xd8cda6], bracket: [0, 0xe0e3e5], skyframe: [0, 0xbcc2c6],
};
const EVENING = { skyframe: 0.45, pipe: 2.2, mat: 2.5 }; // share of the evening light, against 1 for all other layers: the frame looks straight into the sky, pipe and mat lie in the dark
const RAILING = [0x7d908c, 0.24], PANES = { pane: RAILING, guard: RAILING, skyglass: [0x56696c, 0.3] }, GREEN = [0x5b706b, 0.27]; // color and density
const kin = (key, of) => of[key] ?? of[key.replace(/[1-5RLM]$/, '')]; // clt3 looks like clt, frameL like frame
const style = (key, glass) => { if (glass) { const [c, d] = kin(key, PANES) ?? GREEN; return [key === 'skyglass' ? 1 : 0, c, d * 255]; } const [k, c] = kin(key, STYLE); return [k, c, (EVENING[key] ?? 1) * 100]; };

const roofAt = (u, v) => ROOF[0] + ROOF[1] * u + ROOF[2] * v, EDGE = 50.2, BACK = 20.55; // plane of the column heads; where the corner is cut out of the building
export function buildBay({ hulls = false } = {}) {
  const b = builder({ by: BY, style, hulls }), { P, quad, block, box, face, bar, plate } = b, feet = () => b.scale(FT), drawn = () => b.scale(1); // feet of the model, or units of the drawing
  const cut = (p, q) => (p[0] > EDGE - 0.1 && q[0] > EDGE - 0.1) || (p[1] > BACK - 0.1 && q[1] > BACK - 0.1), over = (d) => (u, v) => roofAt(u, v) + d;

  // ---- columns: one piece from the footing to the roof ----
  feet(); COLUMNS.forEach(([u, v], i) => { P('foot'); box(u - 2.48, u + 2.48, v ? v - 2.48 : -1.38, v + 2.48, -7.09, -5.02); P('post', { g: 2, s: i * 31 }); box(u - 0.825, u + 0.825, v - 0.825, v + 0.825, -5.02, over(-0.02)); });

  // ---- ground: drain and mat, then the layers of the floor, as in the drawing ----
  drawn(); const XR = EDGE * FT, LOWER = 0.23, F0 = -15.3, F1 = 218.6, E = (y) => F0 + LOWER * (y - F0), floor = (key, z0, z1) => { P(key); box(E, XR, F0, F1, z0, z1); };
  floor('mud', -23.2, -18.6); floor('vapor', -18.6, -18); floor('wool', -18, -13); floor('slab', -13, -8.5); floor('tile', -2.5, 0);
  [-11, 32, 75, 118, 161, 204].forEach((y) => { P('grid', { d: 0 }); box(E(y) + 1, XR - 1, y - 1.6, y + 1.6, -8.5, -2.7); }); for (let i = 0; i < 9; i++) { const x = 10 + i * 63, s = (d) => (y) => Math.max(E(y) + 1 + d, x - 1.6 + d - 0.126 * (y - F0)); P('grid', { d: 0 }); box(s(0), s(3.2), F0 + 1, F1 - 1, -8.4, -4.2); }
  const X = [-37.8, XR + 43], fall = (x) => 0.0237 * Math.max(0, x + 37.8); // mat and pipe fall to the right, as drawn
  { // the mat runs down the edge of the slabs and out over the pipe
    P('mat'); const pts = [[-16.6, -13.6], [-16.6, -40.5], [-17.5, -43.8], [-21.4, -45.8], [-36, -45.9], [-50.3, -45.9], [-56, -47.7], [-59.4, -51.8], [-60.5, -55.5], [-60.5, -67]], nm = pts.map((_, i) => { const p = pts[Math.max(0, i - 1)], q = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(q[0] - p[0], q[1] - p[1]); return [0, (q[1] - p[1]) / l, -(q[0] - p[0]) / l]; });
    for (let i = 0; i < pts.length - 1; i++) { const [p, q] = [pts[i], pts[i + 1]], n = nm[i], m = nm[i + 1], at = (x, r, u, k) => [x, r[0] + u[1] * k, r[1] + u[2] * k - fall(x)]; quad([at(X[0], p, n, 0), at(X[1], p, n, 0), at(X[1], q, m, 0), at(X[0], q, m, 0)], null, [n, n, m, m], (i ? 1 : 0) | (i < pts.length - 2 ? 4 : 0)); const h = [n, m].map((v) => v.map((w) => -w)); quad([at(X[0], q, m, -1.6), at(X[1], q, m, -1.6), at(X[1], p, n, -1.6), at(X[0], p, n, -1.6)], null, [h[1], h[1], h[0], h[0]], (i ? 4 : 0) | (i < pts.length - 2 ? 1 : 0)); b.hull([at(X[0], p, n, 0), at(X[1], p, n, 0), at(X[1], q, m, 0), at(X[0], q, m, 0), at(X[0], p, n, -1.6), at(X[1], p, n, -1.6), at(X[1], q, m, -1.6), at(X[0], q, m, -1.6)]); }
    const end = X[1], e = fall(end); quad([[-37.8, -60.5, -67], [end, -60.5, -67 - e], [end, -58.9, -67 - e], [-37.8, -58.9, -67]], [0, -59.7, -60]); quad([[-37.8, -16.6, -13.6], [end, -16.6, -13.6 - e], [end, -15, -13.6 - e], [-37.8, -15, -13.6]], [0, -16, -20]);
  }
  { // drain pipe: along the end of the building, round the corner and under the mat
    P('pipe'); const R = 8.6, path = [[-83, 231], [-45.5, -14]]; for (let i = 1; i <= 6; i++) { const a = (i / 6) * 1.42; path.push([-45.5 + 27 * (1 - Math.cos(a)) + 2.5 * Math.sin(a), -14 - 27.5 * Math.sin(a)]); } path.push([X[1] + 2.4, -42.4]);
    const N = 14, ring = path.map((p, i) => { const q = path[Math.max(0, i - 1)], r = path[Math.min(path.length - 1, i + 1)], l = Math.hypot(r[0] - q[0], r[1] - q[1]), d = [(r[0] - q[0]) / l, (r[1] - q[1]) / l]; return Array.from({ length: N + 1 }, (_, k) => { const a = (k / N) * 2 * Math.PI, n = [-d[1] * Math.cos(a), d[0] * Math.cos(a), Math.sin(a)]; return [[p[0] + n[0] * R, p[1] + n[1] * R, -63.4 - fall(p[0]) + n[2] * R], n]; }); });
    for (let i = 0; i < ring.length - 1; i++) { for (let k = 0; k < N; k++) { const q = [ring[i][k], ring[i + 1][k], ring[i + 1][k + 1], ring[i][k + 1]]; quad(q.map((v) => v[0]), [(path[i][0] + path[i + 1][0]) / 2, (path[i][1] + path[i + 1][1]) / 2, -63.4 - (fall(path[i][0]) + fall(path[i + 1][0])) / 2], q.map((v) => v[1]), 15); } b.hull([i, i + 1].flatMap((j) => [0, 3, 7, 10].map((k) => ring[j][k][0]))); }
    for (const i of [0, path.length - 1]) for (let k = 0; k < N; k++) { const j = path[i ? i - 1 : 1]; quad([[path[i][0], path[i][1], -63.4 - fall(path[i][0])], ring[i][k][0], ring[i][k + 1][0], ring[i][k + 1][0]], [path[i][0] + (j[0] - path[i][0]) * 0.1, path[i][1] + (j[1] - path[i][1]) * 0.1, -63.4 - fall(path[i][0])], null, 15); }
  }

  // ---- floors two to five: beams, slab, floor boards, finish, cover of the open edges, guardrail ----
  feet(); const level = (n) => (n > 5 ? 'R' : n);
  for (const [n, u0, u1, v0, v1, z0, z1] of ALONG) { P(v0 < 0 && n < 6 ? `front${n}` : `joist${level(n)}`, { d: (u0 + 4) / 54, g: 0 }); box(u0, u1, v0, v1, n > 5 ? over(z0) : z0, n > 5 ? over(z1 - 0.05) : z1); }
  for (const [n, a, c, v0, v1, z0, z1] of ACROSS) { const mid = (v) => a + ((c - a) * (v - v0)) / (v1 - v0); P(n === 2 && a > 43 ? 'side2' : `joist${level(n)}`, { d: (a + 4) / 54, g: 1 }); box((v) => mid(v) - 0.625, (v) => mid(v) + 0.625, v0, v1, n > 5 ? over(z0) : z0, n > 5 ? over(z1 - 0.05) : z1); }
  for (const [i, [z, line]] of FLOORS.entries()) {
    const n = i + 1; if (n < 2) continue; P(`clt${n}`, { s: 7 }); plate(line, z - 0.5, z - 0.13, { cut }); P(`wood${n}`, { s: 7 }); plate(line, z - 0.13, z - 0.05, { cut }); P(`finish${n}`, { s: 7 }); plate(line, z - 0.05, z, { cut });
    P(`trim${n}`); const open = OPEN[n]; for (let k = 0; k < open.length - 1; k++) { const p = line[open[k]], q = line[open[k + 1]], l = Math.hypot(q[0] - p[0], q[1] - p[1]), o = [(q[1] - p[1]) / l, -(q[0] - p[0]) / l], at = (r, d, h) => [r[0] + o[0] * d, r[1] + o[1] * d, h]; for (const [d0, d1, z0, z1] of [[0.02, 0.13, z - 0.52, z + 0.09], [-0.42, 0.02, z + 0.01, z + 0.09]]) block([at(p, d0, z0), at(q, d0, z0), at(q, d1, z0), at(p, d1, z0), at(p, d0, z1), at(q, d0, z1), at(q, d1, z1), at(p, d1, z1)]); }
  }
  for (const [n, g0, g1, h, line] of GUARDS) { // glass between posts, a tube on top
    const key = `guard${n}`, z = FLOORS[n - 1][0]; line.slice(1).forEach((q, k) => { const p = line[k], l = Math.hypot(q[0] - p[0], q[1] - p[1]), m = Math.max(1, Math.round(l / 6)), at = (t, e) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, e]; for (let i = 0; i < m; i++) { P(key, { glass: true }); const a = i / m + 0.1 / l, c = (i + 1) / m - 0.1 / l; face([at(a, g0), at(c, g0), at(c, g1), at(a, g1)]); } P(key); bar(at(0, h - 0.08), at(1, h - 0.08), 0.24); for (let i = k ? 1 : 0; i <= m; i++) { const [x, y] = at(i / m, 0); box(x - 0.085, x + 0.085, y - 0.085, y + 0.085, z, h - 0.2); } });
  }

  // ---- hung ceilings: trays with their edges, hangers, ducts ----
  const tray = (key, line, z0, z1, rim) => { P(key, { s: 3 }); plate(line, z0, z0 instanceof Function ? (u, v) => z0(u, v) + 0.25 : z0 + 0.25, { cut }); line.forEach((p, i) => { const q = line[(i + 1) % line.length]; if (cut(p, q) || !rim) return; const l = Math.hypot(q[0] - p[0], q[1] - p[1]), n = [-(q[1] - p[1]) / l * 0.22, (q[0] - p[0]) / l * 0.22], zz = (z, r) => (z instanceof Function ? z(r[0], r[1]) : z), c = (r, o, z) => [r[0] + n[0] * o, r[1] + n[1] * o, zz(z, r)], up = z0 instanceof Function ? (u, v) => z0(u, v) + 0.25 : z0 + 0.25; block([c(p, 0, up), c(q, 0, up), c(q, 1, up), c(p, 1, up), c(p, 0, z1), c(q, 0, z1), c(q, 1, z1), c(p, 1, z1)], [1]); }); };
  const string = (key, u, v, z, l) => { P(key); box(u - 0.5, u + 0.5, v - 0.5, v + 0.5, z, z + 0.1); box(u - 0.07, u + 0.07, v - 0.07, v + 0.07, z + 0.1, z + l); box(u - 0.19, u + 0.19, v - 0.19, v + 0.19, z + 0.1, z + 0.5); };
  const duct = (key, z) => { P(key); box(16, 47.2, 16.6, 17.6, z, z + 0.66); box(46.2, 47.2, 12.2, 16.6, z, z + 0.66); box(47.2, EDGE, 12.2, 13.2, z, z + 0.66); box(15, 16, 16.4, 17.8, z - 0.05, z + 0.71); };
  for (const [z, n, line] of CEILINGS) { tray(`tray${n}`, line, z, z + 1.98, true); for (const [u, v] of n === 2 ? [[2, 4], [5, 12], [20, 17.6], [36, 17.6], [47, 12]] : [n === 5 ? [46, 3] : [4, 4], [5, 12], [20, 11], [36, 11], [28, 17.6]]) string(`hang${n}`, u, v, z + 0.26, 2.2); duct(`duct${n}`, z + 0.32); } P('tray3', { s: 3 }); plate(SOFFIT.slice(0, 3), 25.5, 25.75);
  { const line = [[EDGE, -0.76], [EDGE, BACK], [-3.9, BACK], [-2.15, 9.45], [40.9, 9.45], [42.25, -0.76]], down = over(-3.05); tray('trayR', line, down, over(-0.98), true); for (const [u, v] of [[4, 12], [22, 12], [38, 12], [30, 17.6], [47, 6]]) string('hangR', u, v, down(u, v) + 0.26, 2.4); P('ductR'); const z = (d) => (u, v) => down(u, v) + d; box(16, 47.2, 16.6, 17.6, z(0.5), z(1.2)); box(46.2, 47.2, 12.2, 16.6, z(0.5), z(1.2)); box(47.2, EDGE, 12.2, 13.2, z(0.5), z(1.2)); }

  // ---- the showcase stair: four flights, one above the other ----
  const LAST = [40.3, 39.75]; // the beams of the last flight end at the edge of the fifth floor; in the model they run on between slab and ceiling
  const FRONT = COLUMNS.slice(1, 4).map((c) => c[0]), GAP = 0.87; // the columns that stand in the stair; steps and railings keep clear of them
  const free = (a, c) => { let list = [[a, c]]; for (const x of FRONT) list = list.flatMap(([p, q]) => (x + GAP <= p || x - GAP >= q ? [[p, q]] : [[p, x - GAP], [x + GAP, q]].filter(([r, s]) => s - r > 0.12))); return list; };
  FLIGHTS.forEach((F, i) => {
    const n = i + 1, first = Math.min(F.seats[0][0], F.treads[0][0]), last = F.treads.at(-1)[0], ord = (u) => clamp((u - first) / (last - first)), [sv0, sv1, sw, sk] = F.seat, [tv0, back, tw, tk] = F.tread, tv1 = n > 2 ? 8.36 : back; // the edge of the floors runs close behind the two upper flights
    for (const [u, z0, z1] of F.seats) { // a wide step along the wall: its front strip is left out where a column stands
      const x = (d) => (v) => u + d + sk * (v - sv0); P(`step${n}`, { d: ord(u), g: 1 }); const hit = FRONT.some((c) => c + GAP > x(0)(sv0) - 0.2 && c - GAP < x(sw)(GAP) + 0.2); if (!hit) { box(x(0), x(sw), sv0, sv1, z0, z1); continue; }
      box(x(0), x(sw), GAP, sv1, z0, z1, { y0: 1 }); const lo = Math.max(x(0)(sv0), x(0)(GAP)), hi = Math.min(x(sw)(sv0), x(sw)(GAP)); for (const [a, c] of free(lo, hi)) box(a <= lo ? x(0) : a, c >= hi ? x(sw) : c, sv0, GAP, z0, z1, { y1: 1 });
    }
    for (const [u, z] of F.treads) { const x = (d) => (v) => u + d + tk * (v - tv0); P(`step${n}`, { d: ord(u), g: 1 }); box(x(0), x(tw), tv0 + 0.02, tv1, z - 1 / 6, z); }
    for (const [z, line] of F.land) { P(`step${n}`, { d: ord(line.reduce((s, p) => s + p[0], 0) / line.length), g: 0 }); plate(line, z - 1 / 6, z); }
    F.beam.forEach(([v0, v1, line], side) => { // a beam under the steps, its top cut to their undersides
      const low = n < 4 ? line : [...line.slice(0, 2), [LAST[side], line[1][1] + ((line[2][1] - line[1][1]) * (LAST[side] - line[1][0])) / (line[2][0] - line[1][0])]];
      const [list, k, w, vs] = side ? [F.treads.map(([u, z]) => [u, z - 1 / 6, z]), tk, tw, tv0] : [F.seats, sk, sw, sv0], sh = k * ((v0 + v1) / 2 - vs), top = []; list.forEach(([u, z0, z1], j) => { const next = list[j + 1]?.[0] ?? 99; top.push([u + sh, z0]); if (next > u + w + 0.05) top.push([u + w + sh, z1 - 1 / 6]); });
      const end = low.at(-1)[0], under = (u) => { let j = 0; while (j < low.length - 2 && u > low[j + 1][0]) j++; const [a, c] = [low[j], low[j + 1]]; return a[1] + ((c[1] - a[1]) * (u - a[0])) / (c[0] - a[0]); }, at = (u) => { let z = top[0][1]; for (const [a, h] of top) if (a <= u + 1e-6) z = h; return z; };
      const stops = [...new Set([...top.map((t) => t[0]), ...low.map((t) => t[0])])].filter((u) => u >= low[0][0] - 1e-6 && u <= end + 1e-6).sort((a, c) => a - c).filter((u, j, l) => !j || u - l[j - 1] > 0.02); P(`string${n}`, { g: 0, s: 40 + n * 9 + side });
      for (let j = 0; j < stops.length - 1; j++) { const [a, c] = [stops[j], stops[j + 1]], z = at((a + c) / 2); if (z - under((a + c) / 2) < 0.02) continue; box(a, c, v0, v1, (u) => Math.min(under(u), z - 0.01), z, { x0: j && at((stops[j - 1] + a) / 2) >= z - 0.01 ? 1 : 0, x1: j < stops.length - 2 ? 1 : 0 }); }
    });
    const CUT = { r: 40.45, p: 39.4 }, on5 = (key, u) => (n === 4 && u > CUT[key[0]] ? (key[0] === 'r' ? 'rail5' : 'guard5') : key), apart = (key, list) => (n < 4 ? list : list.flatMap(([a, c]) => (a < CUT[key[0]] && c > CUT[key[0]] ? [[a, CUT[key[0]]], [CUT[key[0]], c]] : [[a, c]]))); // what stands on the fifth floor comes with that floor
    for (const [key, [v, line, posts]] of [[`rail${n}`, F.rail], [`pane${n}`, F.back]]) { // steel in front, glass behind
      const clear = (a, c) => apart(key, key[0] === 'r' ? free(a, c) : [[a, c]]); for (let j = 0; j < line.length - 1; j++) { const [p, q] = [line[j], line[j + 1]]; if (Math.abs(p[0] - q[0]) < 0.01) { if (key[0] === 'r' && free(p[0] - 0.01, p[0] + 0.2).length === 0) continue; P(on5(key, p[0]), { d: ord(p[0]) }); box(p[0] - 0.13, p[0] + 0.13, v - 0.13, v + 0.13, Math.min(p[1], q[1]), Math.max(p[1], q[1]) + (j ? 0 : 0.1)); continue; } const z = (u) => p[1] + ((q[1] - p[1]) * (u - p[0])) / (q[0] - p[0]); for (const [a, c] of clear(p[0], q[0])) for (let m = Math.max(1, Math.round((c - a) / 8)), t = 0; t < m; t++) { const s = a + ((c - a) * t) / m, e = a + ((c - a) * (t + 1)) / m; P(on5(key, (s + e) / 2), { d: ord(e) }); bar([s, v, z(s)], [e, v, z(e)], 0.26); } }
      const tube = (u) => { for (let j = 0; j < line.length - 1; j++) if (u >= line[j][0] && u <= line[j + 1][0] && line[j + 1][0] - line[j][0] > 0.01) return line[j][1] + ((line[j + 1][1] - line[j][1]) * (u - line[j][0])) / (line[j + 1][0] - line[j][0]); return line.at(-1)[1]; };
      for (const [u, z] of posts) { if (key[0] === 'r' && FRONT.some((c) => Math.abs(c - u) < GAP + 0.09)) continue; P(on5(key, u), { d: ord(u) }); box(u - 0.083, u + 0.083, v - 0.083, v + 0.083, z, tube(u) - 0.12); }
    }
    for (let j = 0; j < F.glass.length - 1; j++) { const [p, q] = [F.glass[j], F.glass[j + 1]]; if (q[0] - p[0] < 0.3) continue; const m = Math.max(1, Math.round((q[0] - p[0]) / 3.08)), v = F.back[0], at = (t, k) => [p[0] + (q[0] - p[0]) * t, v, p[k] + (q[k] - p[k]) * t]; for (let i2 = 0; i2 < m; i2++) { const s = i2 / m + 0.03 / m, e = (i2 + 1) / m - 0.03 / m; P(on5(`pane${n}`, at((s + e) / 2, 1)[0]), { d: ord(at(e, 1)[0]), glass: true }); face([at(s, 1), at(e, 1), at(e, 2), at(s, 2)]); } }
  });

  // ---- walls: folded sheet around every pane, window frames, glass; half-round fins before a wall of glass between them ----
  /** at(s, h, d): point along the wall, height, distance outward. Each pane sits at the back of its own funnel of four folded faces. */
  const ring = (at, p, q, r, s, d0 = 0.02, d1 = 0.25) => block([at(p, r, d0), at(q, r, d0), at(q, s, d0), at(p, s, d0), at(p, r, d1), at(q, r, d1), at(q, s, d1), at(p, s, d1)]);
  function wall(at, start, pitch, modules, { z0, top = () => 1e3, deep, metal, frame, glass, own, turn }) {
    modules.forEach((list, i) => {
      const s0 = start + i * pitch, s1 = s0 + pitch, d = turn ? 1 - (i + 1) / modules.length : i / modules.length, I = 0.09, w = 0.13; let low = z0;
      list.forEach(([z1, a, c, lo, hi], k) => {
        const cap = (s) => Math.min(z1, top(s)), roof = Math.min(cap(s0), cap(s1)); hi = Math.min(hi, roof - I - w - 0.05); if (hi - lo < 0.3) return; const y0 = s0 + a, y1 = s0 + c, B = [[y0 - w, lo - w], [y1 + w, lo - w], [y1 + w, hi + w], [y0 - w, hi + w]], e0 = Math.min(I, Math.max(0, lo - w - low)), M = [[s0 + I, low + e0], [s1 - I, low + e0], [s1 - I, cap(s1 - I) - I], [s0 + I, cap(s0 + I) - I]], O = [[s0, low], [s1, low], [s1, cap(s1)], [s0, cap(s0)]];
        P(metal, { d }); for (let e = 0; e < 4; e++) { const g = (e + 1) % 4; face([at(...M[e], deep), at(...M[g], deep), at(...B[g], 0), at(...B[e], 0)]); quad([at(...O[e], deep), at(...O[g], deep), at(...M[g], deep), at(...M[e], deep)]); }
        const fr = own?.(i, k) ?? frame, gl = own?.(i, k) ?? glass, g = 0.16; P(fr, { d }); ring(at, y0 - w, y1 + w, lo - w, lo + g); ring(at, y0 - w, y1 + w, hi - g, hi + w); ring(at, y0 - w, y0 + g, lo + g, hi - g); ring(at, y1 - g, y1 + w, lo + g, hi - g);
        P(gl, { d, glass: true }); face([at(y0 + g, lo + g, 0.13), at(y1 - g, lo + g, 0.13), at(y1 - g, hi - g, 0.13), at(y0 + g, hi - g, 0.13)]); low = z1;
      });
    });
  }
  /** Between two fins: a tall pane, a short one in front of a floor, another tall one, each in its frame. The division follows the drawing, which shows the upper two. */
  const bays = (at, fins, s0, s1, frame, glass, order) => [s0 - 1.025, ...fins, s1 + 1.025].forEach((s, i, all) => { const a = s + 1.085, c = all[i + 1] - 1.085, w = 0.2; if (!(c - a > 0.8)) return; for (const [lo, hi] of [[28.2, 38.2], [38.4, 42.2], [42.4, 57.3]]) { P(frame, { d: order(i) }); ring(at, a, c, lo, lo + w); ring(at, a, c, hi - w, hi); ring(at, a, a + w, lo + w, hi - w); ring(at, c - w, c, lo + w, hi - w); P(glass, { d: order(i), glass: true }); face([at(a + w, lo + w, 0.13), at(c - w, lo + w, 0.13), at(c - w, hi - w, 0.13), at(a + w, hi - w, 0.13)]); } });
  /** Half-round fin standing on the wall: s, segments with top and depth, the lowest first */
  function fin(key, at, s, list, d) { const r = 1.025, N = 8; let z0 = 28.12; for (const [top, deep] of list) { const a = z0, c = top - 0.05; z0 = top; if (c - a < 0.15) continue; const pt = (k, z) => { const t = (k / N) * Math.PI; return at(s - r * Math.cos(t), z, deep * Math.sin(t) + 0.02); }, o = at(s, 0, 0), nr = (k) => { const t = (k / N) * Math.PI, p = at(s - (deep / r) * Math.cos(t), 0, Math.sin(t)), l = Math.hypot(p[0] - o[0], p[1] - o[1]); return [(p[0] - o[0]) / l, (p[1] - o[1]) / l, 0]; }, mid = at(s, (a + c) / 2, 0); P(key, { d }); for (let k = 0; k < N; k++) quad([pt(k, a), pt(k + 1, a), pt(k + 1, c), pt(k, c)], mid, [nr(k), nr(k + 1), nr(k + 1), nr(k)], (k ? 8 : 0) | (k < N - 1 ? 2 : 0)); for (const z of [a, c]) for (let k = 1; k < N - 1; k += 2) quad([pt(0, z), pt(k, z), pt(k + 1, z), pt(Math.min(N, k + 2), z)], mid, null, 15); b.hull([a, c].flatMap((z) => [0, 2, 3, 5, 6, 8].map((k) => pt(k, z)))); } }
  const angle = (key, at, s, h, d) => { P(key, { d }); const part = (p, q, r, t, m, n) => ring(at, s + p, s + q, h + r, h + t, m, n); part(-0.66, 0.66, 0, 1.1, 0.2, 0.3); part(-0.66, 0.66, -0.11, 0, 0.2, 0.75); for (const [x, z] of [[-0.32, 0.32], [0.32, 0.32], [-0.32, 0.8], [0.32, 0.8]]) part(x - 0.1, x + 0.1, z - 0.1, z + 0.1, 0.3, 0.38); };
  const post = (key, at, s, h0, h1, d) => { P(key, { d }); const c = (s_, d_, h) => at(s_, h instanceof Function ? h(s_) : h, d_); block([h0, h1].flatMap((h) => [c(s - 0.16, -0.37, h), c(s + 0.16, -0.37, h), c(s + 0.16, -0.05, h), c(s - 0.16, -0.05, h)])); }, across = (key, at, s0, s1, h, d = 0) => { P(key, { d }); const c = (s_, d_, e) => at(s_, (h instanceof Function ? h(s_) : h) + e, d_); block([0, 0.32].flatMap((e) => [c(s0, -0.37, e), c(s1, -0.37, e), c(s1, -0.05, e), c(s0, -0.05, e)])); };
  const band = (key, at, s0, s1, h0, h1, deep, o = 0) => { P(key, { d: o }); const c = (s, d, h) => at(s, h instanceof Function ? h(s) : h, d); block([h0, h1].flatMap((h) => [c(s0, 0, h), c(s1, 0, h), c(s1, deep, h), c(s0, deep, h)])); };
  { // the long glass front: it closes from right to left, the corner last
    const S = 3.7867, low = (s, h, d) => [s, -1.36 - d, h], mid = (s, h, d) => [s, -1.825 - d, h], high = (s, h, d) => [s, -1.855 - 0.00235 * s - d, h], slope = (s) => roofAt(s, -1.9) + 0.93, r = slope(1) - slope(0), L0 = -1.256, H0 = -1.866, H1 = 51.15;
    wall(low, L0, S, WALLS.low, { z0: -0.5, deep: 0.5, metal: 'frame', frame: 'window', glass: 'glass', turn: true, own: (i, k) => (i === 1 && !k ? 'door' : undefined) }); wall(high, H0, S, WALLS.high, { turn: true, z0: 58, top: (s) => slope(s) - 0.55, deep: 0.5, metal: 'attic', frame: 'window', glass: 'glass' });
    for (let i = 0; i < 15; i++) { const s = Math.min(L0 + S * i, 51.5), d = 1 - i / 14; post('steel', low, s, -0.45, 27.4, d); post('steel', high, Math.min(H0 + S * i, 51), 58, (x) => slope(x) - 0.98, d); if (i < 14) { across('steel', low, s + 0.16, s + S - 0.16, 27.1, d); across('steel', high, H0 + S * i + 0.16, Math.min(H0 + S * (i + 1), 51) - 0.16, (x) => slope(x) - 1.32, d); angle('angle', (a, h, d) => low(a, h, d * 0.5 - 0.62), s + S / 2, -0.34, d); } }
    FINS.forEach(([s, list], i) => { post('steel', mid, s, 28.1, 57.4, 1 - i / 12); fin('fins', mid, s, list, 1 - i / 12); }); for (const h of [28.15, 57]) FINS.slice(1).forEach(([s], i) => across('steel', mid, FINS[i][0] + 0.16, s - 0.16, h, 1 - i / 12)); bays(mid, FINS.map((q) => q[0]), -1.86, 51.4, 'window', 'glass', (i) => 1 - i / 14);
    band('fins', mid, -1.86, 51.47, 27.52, 28.1, 0.5); band('fins', mid, -1.86, 51.47, 57.4, 57.98, 0.75); band('attic', high, -1.9, H1 + 0.2, (s) => slope(s) - 0.54, slope, 0.52); band('frame', low, -1.75, L0, -0.5, 27.5, 0.5, 1); band('attic', high, H1, H1 + 0.2, 58, (s) => slope(s) - 0.54, 0.5);
  }
  { // the wall at the end, toward the river: the floors above the second stand at another angle. The lower part ends under the hung ceiling; in the model it runs on into it
    const line = (p, d) => (s, h, o) => [p[0] + d[0] * s - d[1] * o, p[1] + d[1] * s + d[0] * o, h], low = line([-1.106, 0.145], [0.2304, 0.9731]), mid = line([-1.866, -1.825], [-0.135, 0.9908]), high = line([-1.716, -0.665], [-0.1316, 0.9913]), slope = (s) => roofAt(high(s, 0, 0)[0], high(s, 0, 0)[1]) + 0.98, sm = (v) => (v + 1.825) / 0.9908;
    wall(low, -1.2, 3.565, WALLS.endLow, { z0: -0.5, top: () => 25.45, deep: 0.5, metal: 'end', frame: 'windowM', glass: 'glassM' }); wall(high, -1.05, 3.89, WALLS.endHigh, { z0: 58, top: (s) => slope(s) - 0.55, deep: 0.5, metal: 'frameL', frame: 'windowL', glass: 'glassL' });
    for (let i = 0; i < 7; i++) { post('steelM', low, -1.2 + 3.565 * i + (i ? 0 : 0.2), -0.45, 25.4, 0); post('steelL', high, -1.05 + 3.89 * i, 58, (x) => slope(x) - 1, 0); if (i < 6) { angle('angleM', (a, h, d) => low(a, h, d * 0.5 - 0.62), 0.6 + 3.565 * i, -0.34, 0); angle('angleL', (a, h, d) => mid(a, h, d * 0.5 - 0.62), 3 + 3.89 * i, 57.1, 0); } }
    across('steelM', low, -1, 20.2, 25.1); across('steelL', high, -1, 22.2, (x) => slope(x) - 1.34); for (const h of [28.15, 57]) across('steelL', mid, 0.2, 22.4, h);
    ENDFINS.forEach(([v, list], i) => { post('steelL', mid, sm(v), 28.1, 57.4, 0); fin('finsL', mid, sm(v), list, i / 5); }); bays(mid, ENDFINS.map((q) => sm(q[0])), 0, 22.6, 'windowL', 'glassL', (i) => i / 6);
    band('finsL', mid, 0, 22.6, 27.52, 28.1, 0.5); band('finsL', mid, 0, 22.6, 57.4, 57.98, 0.75); band('frameL', high, -1.2, 22.3, (s) => slope(s) - 0.54, slope, 0.52); band('end', low, 20.2, 20.75, -0.5, 25.45, 0.5);
  }

  // ---- roof: layers over the beams, then the skylight above the stair ----
  const sheetOf = (key, z0, z1) => { P(key, { s: 7, g: 1 }); plate(ROOFLINE, over(z0), over(z1), { cut }); }; sheetOf('deck', 0, 0.45); sheetOf('woolR', 0.45, 0.73); sheetOf('vaporR', 0.73, 0.755); sheetOf('sheet', 0.94, 1);
  const RL = (v) => -3.04 - 0.137 * (v - 8.56), RI = (v) => 41.42 - 0.148 * (v + 1.82), strip = (key, a, c, v0, v1, z0, z1, o) => { P(key, o); box(a, c, v0, v1, over(z0), over(z1)); };
  for (const v of [8.8, 12.7, 16.6, 20.3]) strip('purlin', RL(v) + 0.1, EDGE, v - 0.15, v + 0.15, 0.76, 0.85); for (const v of [-1.6, 3, 6.4]) strip('purlin', RI(v) + 0.1, EDGE, v - 0.15, v + 0.15, 0.76, 0.85); for (let i = 0; i < 10; i++) { const u = -2.7 + 5.4 * i; strip('purlin', (v) => u - 0.137 * (v - 8.56) - 0.15, (v) => u - 0.137 * (v - 8.56) + 0.15, 8.6, BACK, 0.85, 0.935); }
  for (const [a, c] of [[0.1, 0.4], [4.4, 4.7]]) strip('purlin', (v) => RI(v) + a, (v) => RI(v) + c, -1.7, 8.5, 0.85, 0.935); for (let i = 0; i < 10; i++) for (const v of [10.7, 14.6, 18.6]) { const u = -2.7 + 5.4 * i - 0.137 * (v - 8.56); strip('anchor', u - 0.3, u + 0.3, v - 0.25, v + 0.25, 0.76, 0.93); }
  strip('flash', (v) => RL(v) - 0.13, (v) => RL(v) - 0.02, 8.4, BACK, 0.2, 1.06); strip('flash', RI, EDGE, -1.97, -1.85, 0.2, 1.06); strip('flash', (v) => RL(v), 39.8, 8.42, 8.54, 0.75, 1.06);
  strip('gutter', (v) => RL(v) - 1.27, (v) => RL(v) - 0.47, 9.2, BACK, -0.5, -0.4); strip('gutter', (v) => RL(v) - 1.27, (v) => RL(v) - 1.17, 9.2, BACK, -0.4, 0.4); strip('gutter', (v) => RL(v) - 0.57, (v) => RL(v) - 0.47, 9.2, BACK, -0.4, 0.4);
  { // skylight: channel with its infill, angles, frame, six panes
    const a = -1.7, end = (d) => (v) => RI(v) - d; strip('curb', a, 40, 8.3, 8.42, -0.02, 0.46); strip('curb', a, 40, 7.7, 8.3, 0.36, 0.46); strip('curb', a, 40, 7.7, 8.3, -0.02, 0.08); strip('infill', a + 0.1, 39.9, 7.75, 8.28, 0.09, 0.35, { s: 3 }); strip('curb', end(0.12), end(0.02), -1.7, 7.7, -0.02, 0.46); strip('curb', end(0.7), end(0.12), -1.7, 7.7, 0.36, 0.46); strip('curb', end(0.7), end(0.12), -1.7, 7.7, -0.02, 0.08); strip('infill', end(0.66), end(0.14), -1.65, 7.7, 0.09, 0.35, { s: 3 });
    const at = (s, h, d) => [s, 7.68 - d, roofAt(s, 7.68 - d) + h]; [6, 16, 26, 36].forEach((s, i) => angle('bracket', (x, h, d) => at(x, h * 0.4, d - 0.2), s, 0, i / 4)); angle('bracket', (x, h, d) => { const u = RI(x) - 0.72 - d + 0.2; return [u, x, roofAt(u, x) + h * 0.4]; }, 3, 0, 1);
    const L0 = (v) => -1.62 - 0.133 * (v + 1.815), L1 = (v) => RI(v) - 0.03, V0 = -1.8, V1 = 8.5, B = 1, S = (key, p, q, v0, v1, z0 = 0.5, z1 = 1) => strip(key, p, q, v0, v1, z0, z1); S('skyframe', L0, L1, V1 - B, V1); S('skyframe', L0, (v) => L0(v) + B, V0, V1 - B); S('skyframe', (v) => L1(v) - B, L1, V0, V1 - B); S('skyframe', (v) => L0(v) + B, (v) => L1(v) - B, V0, V0 + 0.3, 0.5, 0.9);
    const bars = [6.95, 13.65, 19.45, 25.2, 31.26], stops = [null, ...bars, null]; bars.forEach((u) => S('skyframe', u - 0.13, u + 0.13, V0 + 0.3, V1 - B, 0.6, 0.86));
    for (let i = 0; i < 6; i++) { const p = i ? () => stops[i] + 0.05 : (v) => L0(v) + B + 0.04, q = i < 5 ? () => stops[i + 1] - 0.05 : (v) => L1(v) - B - 0.04, v0 = V0 + 0.03, v1 = V1 - B - 0.03, z = 0.97, c = (u, v) => [u(v), v, roofAt(u(v), v) + z]; P('skyglass', { d: i / 6, glass: true }); face([c(p, v0), c(q, v0), c(q, v1), c(p, v1)]); }
  }
  return { solid: b.solid, clear: b.clear, pieces: b.pieces };
}
/** Corners of the slab outlines (model.js) along which a floor is open to the one below. */
const OPEN = { 2: [4, 5, 6, 7, 8, 9, 0], 3: [5, 0, 1], 4: [5, 0, 1], 5: [3, 4, 5] };
