// The stair core as solid parts and the way of every part to its place. Units: cm, z up; x from the left wall, y into the depth.
// Shape and sizes follow the model rebuilt from the 2020 portfolio drawings (sizes inferred there, so the figure is schematic).
// All contours are right-angled: every part is also an exact set of boxes, and the moves are checked on those boxes.
import { ShapeUtils, Vector2 } from 'three';

export const RISE = 17, GO = 28, FOOT = 134, WIDE = 112, STEPS_UP = 8, CORE = 250, BACK = 478, HIGH = 305, CUT_Y = 180, CUT_X = 222;
const GAP = 0.2, REST = 0.05; // joint gap on sliding faces, gap on faces that carry
export const FLIP = { x: CORE, y: 508, z: 153 }; // the second flight is the first one turned by half a turn and raised by one landing

// ---- solids: right-angled contour (a, b) pulled along c, with a small chamfer on both ends
export const AX = { z: (a, b, c) => [a, b, c], x: (a, b, c) => [c, a, b], y: (a, b, c) => [b, c, a] }; // axis of the pull -> x, y, z
const area = (l) => l.reduce((s, p, i) => { const q = l[(i + 1) % l.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0);
const turned = (l, ccw) => (area(l) > 0 === ccw ? l : [...l].reverse());
const inset = (l, d) => l.map((v, i) => { // every corner moves into the material by d along both sides
  const p = l[(i + l.length - 1) % l.length], q = l[(i + 1) % l.length], n = (a, b) => { const x = b[0] - a[0], y = b[1] - a[1], k = Math.hypot(x, y); return [-y / k, x / k]; }, m = n(p, v), o = n(v, q), same = m[0] * o[0] + m[1] * o[1] > 0.9;
  return [v[0] + d * (m[0] + (same ? 0 : o[0])), v[1] + d * (m[1] + (same ? 0 : o[1]))];
});
function pull(out, { axis, contour, holes = [], c0, c1, ch0 = 0.25, ch1 = 0.25 }) {
  const at = AX[axis], loops = [turned(contour, true), ...holes.map((h) => turned(h, false))];
  const tri = (a, b, c, n) => { out.pos.push(...a, ...b, ...c); out.nor.push(...n, ...n, ...n); }, quad = (a, b, c, d, n) => { tri(a, b, c, n); tri(a, c, d, n); };
  for (const [c, ch, up] of [[c1, ch1, 1], [c0, ch0, -1]]) {
    const ls = loops.map((l) => (ch ? inset(l, ch) : l)), all = ls.flat(), V = ls.map((l) => l.map((p) => new Vector2(...p)));
    for (const [i, j, k] of ShapeUtils.triangulateShape(V[0], V.slice(1))) { const [p, q, r] = [all[i], all[j], all[k]], s = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]); const [u, v] = s * up > 0 ? [q, r] : [r, q]; tri(at(...p, c), at(...u, c), at(...v, c), at(0, 0, up)); }
  }
  for (const l of loops) {
    const top = ch1 ? inset(l, ch1) : l, low = ch0 ? inset(l, ch0) : l;
    l.forEach((p, i) => {
      const j = (i + 1) % l.length, q = l[j], x = q[0] - p[0], y = q[1] - p[1], k = Math.hypot(x, y), n = [y / k, -x / k], s = Math.SQRT1_2; quad(at(...p, c0 + ch0), at(...q, c0 + ch0), at(...q, c1 - ch1), at(...p, c1 - ch1), at(...n, 0));
      if (ch1) quad(at(...p, c1 - ch1), at(...q, c1 - ch1), at(...top[j], c1), at(...top[i], c1), at(n[0] * s, n[1] * s, s)); if (ch0) quad(at(...low[i], c0), at(...low[j], c0), at(...q, c0 + ch0), at(...p, c0 + ch0), at(n[0] * s, n[1] * s, -s));
    });
  }
}
const inside = (l, x, y) => { let r = false; l.forEach((p, i) => { const q = l[(i + 1) % l.length]; if (p[1] > y !== q[1] > y && x < ((q[0] - p[0]) * (y - p[1])) / (q[1] - p[1]) + p[0]) r = !r; }); return r; };
function boxes({ axis, contour, holes = [], c0, c1 }) { // the same solid as boxes [min, max]
  const all = [contour, ...holes].flat(), u = [0, 1].map((k) => [...new Set(all.map((p) => p[k]))].sort((a, b) => a - b)), out = [];
  for (let i = 0; i + 1 < u[0].length; i++) for (let j = 0; j + 1 < u[1].length; j++) {
    const x = (u[0][i] + u[0][i + 1]) / 2, y = (u[1][j] + u[1][j + 1]) / 2; if (!inside(contour, x, y) || holes.some((h) => inside(h, x, y))) continue;
    out.push([AX[axis](u[0][i], u[1][j], c0), AX[axis](u[0][i + 1], u[1][j + 1], c1)]);
  }
  return out;
}
const rect = (a0, a1, b0, b1) => [[a0, b0], [a1, b0], [a1, b1], [a0, b1]];

// ---- the parts of one flight, in the place they end up in
const X3 = [1, 0, 0], Y3 = [0, 1, 0], Z3 = [0, 0, 1], slope = Math.atan2(RISE, GO);
function zigzag() { // side view (y, z) of a stringer: 10 cm band under the steps
  const p = [[FOOT, REST]], end = FOOT + GO * STEPS_UP - GAP;
  for (let i = 0; i < STEPS_UP; i++) p.push([FOOT + GO * i, 12 + RISE * i], [Math.min(end, FOOT + GO * (i + 1)), 12 + RISE * i]);
  p.push([end, 2 + RISE * (STEPS_UP - 1)]);
  for (let i = STEPS_UP - 1; i >= 0; i--) p.push([FOOT + 10 + GO * i, 2 + RISE * i], [FOOT + 10 + GO * i, i ? 2 + RISE * (i - 1) : REST]);
  return p;
}
const NOTCH = [[21.5, 34.5], [49.5, 62.5], [77.5, 90.5]], TAB = [[22, 34], [50, 62], [78, 90]];
function tread(k) { // seen from above (x, y); k = 1..8
  const y0 = FOOT - 6 + GO * (k - 1), y1 = FOOT + GO * k - GAP, z = 12 + RISE * (k - 1), c = [[0.3, y0], [WIDE, y0], [WIDE, y1]];
  for (const [a, b] of [...NOTCH].reverse()) c.push([b, y1], [b, y1 - 4], [a, y1 - 4], [a, y1]);
  c.push([0.3, y1]); return { axis: 'z', contour: c, c0: z + REST, c1: z + 5 };
}
function riser(k) { // seen from the front (z, x); riser k + 1 stands on the back edge of tread k
  const y1 = FOOT + GO * k - GAP, z = 12 + RISE * (k - 1), top = z + (k === STEPS_UP ? 9.7 : RISE - REST), c = [[top, 0.3], [top, WIDE], [z + 5 + REST, WIDE]];
  for (const [a, b] of [...TAB].reverse()) c.push([z + 5 + REST, b], [z + 0.2, b], [z + 0.2, a], [z + 5 + REST, a]);
  c.push([z + 5 + REST, 0.3]); return { axis: 'y', contour: c, c0: y1 - 3.8, c1: y1 };
}
const clt = (U, W, O, T, N, seed) => ({ U, W, O, T, N, seed }); // grain of the outer layers, direction of the layers, one face, thickness, number of layers

/** Everything in the core: fixed walls and floor (no path) and parts with a start time and a path of offsets. */
export function buildParts() {
  const P = [], fixed = (id, solids, wood, o) => P.push({ id, solids, wood, fixed: true, ...o }), add = (id, solids, wood, o = {}) => { P.push({ id, solids: [].concat(solids), wood, ...o }); };
  const hole = (i) => [171.6 + 56 * i, 188.4 + 56 * i, 2.95 + 34 * i, 29.2 + 34 * i], beamHole = rect(359.6, 370.4, 102.95, 125);

  // walls: a front slab with the pockets and a closed back slab; the left wall is cut through its first pocket, the back wall through its slot
  const L = clt(Z3, X3, [-16, 0, 0], 16, 5, 1), B = clt(Z3, Y3, [0, BACK, 0], 16, 5, 2), R = clt(Z3, X3, [CORE, 0, 0], 16, 5, 3), h0 = hole(0);
  const leftFace = [[CUT_Y, 0], [BACK, 0], [BACK, HIGH], [CUT_Y, HIGH], [CUT_Y, h0[3]], [h0[1], h0[3]], [h0[1], h0[2]], [CUT_Y, h0[2]]];
  fixed('wall_left', [{ axis: 'x', contour: leftFace, holes: [1, 2, 3].map((i) => rect(...hole(i))).concat([beamHole]), c0: -10.4, c1: 0, ch0: 0 }, { axis: 'x', contour: rect(CUT_Y, BACK, 0, HIGH), c0: -16, c1: -10.4, ch1: 0 }], L, { wall: 'left' });
  fixed('wall_left_end', [{ axis: 'x', contour: [[60, 0], [CUT_Y, 0], [CUT_Y, h0[2]], [h0[0], h0[2]], [h0[0], h0[3]], [CUT_Y, h0[3]], [CUT_Y, HIGH], [60, HIGH]], c0: -10.4, c1: 0, ch0: 0, ch1: 0 }, { axis: 'x', contour: rect(60, CUT_Y, 0, HIGH), c0: -16, c1: -10.4, ch0: 0, ch1: 0 }], L, { wall: 'left', end: true });
  const slot = [140.95, 160], face = (x0, x1, left) => (left ? [[0, x0], [HIGH, x0], [HIGH, x1], [slot[1], x1], [slot[1], -0.2], [slot[0], -0.2], [slot[0], x1], [0, x1]] : null);
  fixed('wall_back', [{ axis: 'y', contour: face(-16, CUT_X, true), c0: BACK, c1: BACK + 5.4, ch1: 0 }, { axis: 'y', contour: rect(0, HIGH, -16, CUT_X), c0: BACK + 5.4, c1: BACK + 16, ch0: 0 }], B, { wall: 'back' });
  fixed('wall_back_end', [{ axis: 'y', contour: [[0, CUT_X], [slot[0], CUT_X], [slot[0], CORE + 0.2], [slot[1], CORE + 0.2], [slot[1], CUT_X], [HIGH, CUT_X], [HIGH, CORE + 16], [0, CORE + 16]], c0: BACK, c1: BACK + 5.4, ch0: 0, ch1: 0 }, { axis: 'y', contour: rect(0, HIGH, CUT_X, CORE + 16), c0: BACK + 5.4, c1: BACK + 16, ch0: 0, ch1: 0 }], B, { wall: 'back', end: true });
  const up = [0, 1, 2, 3].map((i) => { const h = hole(i); return rect(FLIP.y - h[1], FLIP.y - h[0], h[2] + FLIP.z, h[3] + FLIP.z); });
  fixed('wall_right', [{ axis: 'x', contour: rect(60, BACK, 0, HIGH), holes: [...up, beamHole], c0: CORE, c1: CORE + 10.4, ch1: 0 }, { axis: 'x', contour: rect(60, BACK, 0, HIGH), c0: CORE + 10.4, c1: CORE + 16, ch0: 0 }], R, { wall: 'right' });
  fixed('floor', [{ axis: 'z', contour: rect(-16, CORE + 16, 60, BACK + 16), c0: -20, c1: 0 }], clt(Y3, Z3, [0, 0, -20], 20, 5, 4));

  // step 1: tenons; the part in the room is stepped and sits in the corner under the stringer
  let t = 1;
  const slideDrop = (off, lift, a = 1.1, b = 0.55) => [[0, ...off(lift)], [a, 0, 0, lift], [a + 0.16, 0, 0, lift], [a + 0.16 + b, 0, 0, 0]], S = {}, flights = [false, true];
  const tenon = (i) => { const y = 172.2 + 56 * i, z = 3 + 34 * i; return [{ axis: 'x', contour: rect(y, y + 15.8, z, z + 16), c0: -10, c1: 0, ch1: 0 }, { axis: 'x', contour: [[y, z], [y + 7.8, z], [y + 7.8, z + 8], [y + 15.8, z + 8], [y + 15.8, z + 16], [y, z + 16]], c0: 0, c1: 12, ch0: 0 }]; };
  const solid = (O, seed) => clt(X3, Z3, O, 16, 1, seed), beamTenon = (right) => (right ? { axis: 'x', contour: rect(360, 370, 103, 115), c0: CORE - 16, c1: CORE + 10 } : { axis: 'x', contour: rect(360, 370, 103, 115), c0: -10, c1: 16 });
  S.tenons = [t, 0]; for (let i = 0; i < 4; i++) add(`tenon_${i + 1}`, tenon(i), solid([0, 0, 3 + 34 * i], 10 + i), { kind: 'tenon', at: i ? t + 2.1 + 0.42 * i : t, path: i ? slideDrop((l) => [40, 0, l], 9.4) : slideDrop((l) => [44, 0, l], 9.4, 1.45, 0.75) });
  add('tenon_beam_l', beamTenon(false), solid([0, 0, 103], 15), { kind: 'tenon', at: t + 3.9, path: slideDrop((l) => [40, 0, l], 9.4) }); add('tenon_beam_r', beamTenon(true), solid([0, 0, 103], 16), { kind: 'tenon', at: t + 4.2, path: slideDrop((l) => [-40, 0, l], 9.4) }); t += 6.4; S.tenons[1] = t;

  // step 2: the stringer on the wall goes in at the raised height and drops onto the tenons; then the landing beam and the inner stringer
  const band = (x0, x1, seed) => [{ axis: 'x', contour: zigzag(), c0: x0, c1: x1 }, clt([0, Math.cos(slope), Math.sin(slope)], X3, [x0, FOOT, 0], x1 - x0, 5, seed)];
  S.stringer = [t, 0]; add('stringer_wall', ...band(GAP, 12, 20), { kind: 'stringer', at: t, path: slideDrop((l) => [80, 0, l], 8.4, 1.9, 0.75) }); t += 3.0;
  add('landing_beam', { axis: 'y', contour: rect(115 + REST, 141, GAP, CORE - GAP), c0: 358, c1: 372 }, clt(X3, Y3, [0, 358, 0], 14, 3, 22), { kind: 'beam', at: t, path: [[0, 0, 0, 62], [1.3, 0, 0, 0]] }); t += 1.1;
  add('stringer_inner', ...band(100, 112, 21), { kind: 'stringer', at: t, path: [[0, 0, 0, 62], [1.4, 0, 0, 0]] }); t += 2.0; S.stringer[1] = t;

  // steps 3 and 4: the landing panels go into the slot raised, then drop; tongues of the first carry the second
  const deck = (seed, x) => clt(Y3, Z3, [x, 0, 141 + REST], 11.95, 5, seed), TONGUE = [[386, 398], [418, 430], [450, 462]], y0 = 352, y1 = BACK + 5, mid = 147;
  const aLow = [[GAP, y0], [125, y0]]; for (const [a, b] of TONGUE) aLow.push([125, a], [133, a], [133, b], [125, b]); aLow.push([125, y1], [GAP, y1]);
  const bLow = [[125.2, y0], [CORE - GAP, y0], [CORE - GAP, y1], [125.2, y1]]; for (const [a, b] of [...TONGUE].reverse()) bLow.push([125.2, b + GAP], [133.2, b + GAP], [133.2, a - GAP], [125.2, a - GAP]);
  const into = slideDrop((l) => [0, -78, l], 6.6, 2.0, 0.7);
  S.panel_1 = [t, 0]; add('panel_1', [{ axis: 'z', contour: aLow, c0: 141 + REST, c1: mid, ch1: 0.12 }, { axis: 'z', contour: rect(GAP, 125, y0, y1), c0: mid, c1: 153, ch0: 0 }], deck(30, 0), { kind: 'panel', at: t, path: into }); t += 4.0; S.panel_1[1] = t;
  S.panel_2 = [t, 0]; add('panel_2', [{ axis: 'z', contour: bLow, c0: 141 + REST, c1: mid + REST, ch1: 0 }, { axis: 'z', contour: rect(125.2, CORE - GAP, y0, y1), c0: mid + REST, c1: 153, ch0: 0 }], deck(31, 125), { kind: 'panel', at: t, path: into }); t += 4.9; S.panel_2[1] = t;

  // step 5: upwards, one step after the other: the tread onto the stringers, its riser into the notches; the last pair slides in under the landing
  const board = (k) => clt(X3, Z3, [0, 0, 12 + RISE * (k - 1)], 5, 3, 40 + k), stand = (k) => clt(X3, Y3, [0, FOOT + GO * k - GAP - 3.8, 0], 3.8, 3, 60 + k), drop = (h, s) => [[0, 0, 0, h], [s, 0, 0, 0]];
  const pace = [1.5, 1.25, 1.05, 0.95, 0.9, 0.85, 0.85];
  S.steps = [t, 0]; add('riser_1', { axis: 'y', contour: rect(REST, 12 - REST, 0.3, WIDE), c0: FOOT - 4, c1: FOOT - GAP }, clt(X3, Y3, [0, FOOT - 4, 0], 3.8, 3, 60), { kind: 'riser', at: t + 0.75, path: [[0, 0, -34, 0], [0.9, 0, 0, 0]] });
  for (let k = 1; k <= 7; k++) { const s = pace[k - 1]; add(`tread_${k}`, tread(k), board(k), { kind: 'tread', at: t, path: drop(34, 0.62 * s) }); add(`riser_${k + 1}`, riser(k), stand(k), { kind: 'riser', at: t + 0.52 * s, path: drop(34, 0.6 * s) }); t += s; }
  t += 0.25; const pair = [[0, 0, -52, 0.15], [1.35, 0, 0, 0.15], [1.5, 0, 0, 0]]; add('tread_8', tread(8), board(8), { kind: 'tread', at: t, path: pair }); add('riser_9', riser(8), stand(8), { kind: 'riser', at: t, path: pair }); t += 2.2; S.steps[1] = t;

  // step 6: the next flight, the same parts turned by half a turn, in the same order
  const twin = (id) => P.find((p) => p.id === id), again = (id, at, path) => { const q = twin(id); P.push({ ...q, id: `${id}_up`, twin: id, flip: true, at, path }); };
  S.flight_2 = [t, 0]; t += 0.5; for (let i = 0; i < 4; i++) again(`tenon_${i + 1}`, t + 0.16 * i, slideDrop((l) => [40, 0, l], 9.4, 0.6, 0.35)); t += 1.45;
  again('stringer_wall', t, slideDrop((l) => [70, 0, l], 8.4, 0.9, 0.4)); again('stringer_inner', t + 0.9, [[0, 0, 0, 55], [0.85, 0, 0, 0]]); t += 1.75; again('riser_1', t + 0.3, [[0, 0, -30, 0], [0.45, 0, 0, 0]]);
  for (let k = 1; k <= 8; k++) { again(`tread_${k}`, t, drop(30, 0.34)); if (k < 8) again(`riser_${k + 1}`, t + 0.24, drop(30, 0.32)); t += 0.42; } t += 1.3; S.flight_2[1] = t;
  return { parts: P, steps: S, total: t, flights };
}

export function offset(p, T, out = [0, 0, 0]) { // where a part is at time T, relative to its place
  const u = T - p.at, K = p.path, n = K.length; if (u >= K[n - 1][0]) return (out[0] = out[1] = out[2] = 0), out;
  let i = 0; while (i < n - 2 && u >= K[i + 1][0]) i++; const s = Math.max(0, Math.min(1, (u - K[i][0]) / (K[i + 1][0] - K[i][0]))), e = s * s * s * (s * (6 * s - 15) + 10); for (let k = 0; k < 3; k++) out[k] = K[i][k + 1] + (K[i + 1][k + 1] - K[i][k + 1]) * e; return out;
}
/** The landing above the second flight, slab and beam as boxes [min, max]: the lower ones turned by half a turn, as far as the walls go. Only drawn in outline. */
export const ABOVE = [[[0, 60, FLIP.z + 141], [CORE, FLIP.y - 352, FLIP.z + 153]], [[0, FLIP.y - 372, FLIP.z + 115], [CORE, FLIP.y - 358, FLIP.z + 141]]];
export const lands = (p) => p.at + p.path[p.path.length - 1][0];
export const mesh = (p) => { const out = { pos: [], nor: [] }; p.solids.forEach((s) => pull(out, s)); return out; };
export const boxSet = (p) => p.solids.flatMap(boxes);

/** Edges of the walls that turn into clear sheets: inner face, holes and slot, as pairs of points. `right_up`: the holes of the next flight. */
export function outlines() {
  const flat = (axis, c, d) => c.flatMap((p, i) => [...AX[axis](...p, d), ...AX[axis](...c[(i + 1) % c.length], d)]), hole = (i) => rect(171.6 + 56 * i, 188.4 + 56 * i, 2.95 + 34 * i, 29.2 + 34 * i), beam = rect(359.6, 370.4, 102.95, 125), all = [0, 1, 2, 3];
  return {
    left: [...flat('x', rect(CUT_Y, BACK, 0, HIGH), 0), ...flat('x', rect(CUT_Y, BACK + 16, 0, HIGH), -16), ...all.slice(1).flatMap((i) => flat('x', hole(i), 0)), ...flat('x', beam, 0)],
    back: [...flat('y', rect(0, HIGH, 0, CORE), BACK), ...flat('y', rect(0, HIGH, -16, CORE + 16), BACK + 16), ...flat('y', rect(140.95, 160, 0, CORE), BACK)],
    right: [...flat('x', rect(60, BACK, 0, HIGH), CORE), ...flat('x', rect(60, BACK + 16, 0, HIGH), CORE + 16), ...flat('x', beam, CORE)],
    right_up: all.flatMap((i) => flat('x', hole(i).map(([y, z]) => [FLIP.y - y, z + FLIP.z]), CORE)),
  };
}
