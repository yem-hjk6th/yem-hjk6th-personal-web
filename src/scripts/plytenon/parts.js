// The three joints of Ply Tenon and a small house bay around them. One unit = one layer of plywood; z up, x towards the inside of the house,
// y along the roof slope. Shapes follow the drawings and the photographs of the 1:3 models (2018); sizes are read from them, so they are estimates.
import { bevel, carve, stack } from './solid.js';

const G = 0.05; // play between a tenon and its mortise, per side; faces that carry touch
const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1];
const ply = (U, S, O, N, outer = 1, T = 1) => ({ U, S, O, N, T, outer }); // fibre of the long layers, direction of the layers, one face, number of layers, 1 = outer layers across, thickness of a layer
const slide = (d, s = 1.5) => [[0, ...d], [s, 0, 0, 0]];

// ---- beam and column: origin at the floor of the fork, column 6 x 6
const B0 = -13.5; // underside of the secondary beams
function beamColumn() {
  const beam = (y0, y1, upper) => { // secondary beam from the column outwards, with the half lap for the next one at its far end
    const s = y1 > y0 ? 1 : -1, b = (x0, x1, a, c, z0, z1) => { const p = y0 + s * a, q = y0 + s * c; return [x0, x1, Math.min(p, q), Math.max(p, q), z0, z1]; };
    return carve([b(1, 5, 0, 14, B0, B0 + 4), b(2, 4, 14, 16, B0, B0 + 4), upper ? b(2, 4, 16, 18, B0 + 2, B0 + 4) : b(2, 4, 16, 18, B0, B0 + 2)], [b(2 - G, 4 + G, 3.5 - G, 4.5 + G, B0, B0 + 3 + G)]);
  };
  return [
    { id: 'column', solid: carve([[0, 6, 0, 6, -25, 0], [0, 6, 0, 1, 0, 2], [0, 6, 5, 6, 0, 2], [0, 6, 1, 5, -27, -25]], [[2 - G, 4 + G, 0, 6, B0 - 1, B0 + 4 + G]]), wood: ply(Z, Y, [0, 0, 0], 6) },
    { id: 'tenon', solid: carve([[2, 4, -7, 13, B0 - 1, B0], [2, 4, 0, 6, B0 - 1, B0 + 4], [2, 4, -4.5, -3.5, B0, B0 + 3], [2, 4, 9.5, 10.5, B0, B0 + 3]]), wood: ply(Y, X, [2, 0, 0], 2, 0), all: true, step: 1, path: slide([0, -21, 0], 2.2) },
    { id: 'secondary_near', solid: beam(0, -1, true), wood: ply(Y, Z, [0, 0, B0], 4, 0), step: 2, path: slide([0, 0, 13], 1.7) },
    { id: 'secondary_far', solid: beam(6, 7, false), wood: ply(Y, Z, [0, 0, B0], 4, 0), step: 2, wait: 0.5, path: slide([0, 0, 13], 1.7) },
    { id: 'main', solid: carve([[-9.5, 14.7, 1 + G, 5 - G, 0, 4]], [[1 - G, 5 + G, 1, 5, 3, 4]]), wood: ply(X, Z, [0, 0, 0], 4, 0), step: 3, path: slide([0, 0, 13], 1.8) },
    { id: 'cross', solid: carve([[1, 5, -12.5, 17.4, 2, 8]], [[1, 5, 1, 5, 2, 3], [1, 5, 1, 5, 6, 8]]), wood: ply(Y, Z, [0, 0, 2], 6, 0), step: 4, path: slide([0, 0, 13], 1.8) },
  ];
}

// ---- foundation and floor: origin at the top of the wood column base, column 6 x 6, the inside of the house at x > 6
const CORNERS = [[0, 0], [4, 0], [0, 4], [4, 4]], ARMS = [[2.5, 0.5], [4.5, 2.5], [2.5, 4.5], [0.5, 2.5]];
const PEG = 0.2; // the pegs are 1.6 wide in holes of 2 x 2
const concrete = () => carve([[-2, 8, -2, 8, -13, -11.5], [0, 6, 0, 6, -11.5, -7.5], [2, 4, 0, 6, -7.5, -3.9], [0, 6, 2, 4, -7.5, -3.9], ...CORNERS.map(([x, y]) => [x + 0.5, x + 1.5, y + 0.5, y + 1.5, -7.5, -4.4]), ...ARMS.map(([x, y]) => [x, x + 1, y, y + 1, -3.9, -0.5])]);
const base = () => carve([[0, 6, 0, 6, -2, 0], ...CORNERS.map(([x, y]) => [x, x + 2, y, y + 2, -5.5, -2]), ...CORNERS.map(([x, y]) => [x + PEG, x + 2 - PEG, y + PEG, y + 2 - PEG, 0, 1])], [...CORNERS.map(([x, y]) => [x + 0.5 - G, x + 1.5 + G, y + 0.5 - G, y + 1.5 + G, -5.5, -4.4]), ...ARMS.map(([x, y]) => [x - G, x + 1 + G, y - G, y + 1 + G, -2, -0.5])]);
function foundation() {
  const holes = CORNERS.map(([x, y]) => [x, x + 2, y, y + 2, 0, 5]), groove = [[2 - G, 3 + G, 0, 1, 14, 26], [2 - G, 3 + G, 5, 6, 14, 26]];
  return [
    { id: 'concrete', solid: concrete(), stone: true },
    { id: 'base', solid: base(), wood: ply(Z, X, [0, 0, 0], 6, 0), step: 1, path: slide([0, 0, 13], 1.7), gold: CORNERS.map(([x, y]) => [x, x + 2, y, y + 2, 0, 1]) },
    { id: 'cushion', solid: carve([[0, 12, -2, 8, 0, 5]], holes), wood: ply(Y, Z, [0, 0, 0], 5, 0), step: 2, path: slide([0, 0, 13], 1.7) },
    { id: 'column', solid: carve([[0, 6, 0, 6, 5, 11], [0, 4, 1, 5, 11, 14], [0, 6, 0, 6, 14, 26], ...CORNERS.map(([x, y]) => [x + PEG, x + 2 - PEG, y + PEG, y + 2 - PEG, 1, 5])], groove), wood: ply(Z, X, [0, 0, 0], 6, 0), step: 3, path: slide([0, 0, 15], 1.9), gold: CORNERS.map(([x, y]) => [x, x + 2, y, y + 2, 1, 5]) },
    { id: 'floor_1', solid: carve([[1, 4 + G, 5 + G, 15, 11, 13], [4 + G, 12, 3, 15, 11, 13]]), wood: ply(Y, Z, [0, 0, 11], 2, 0), step: 4, path: slide([13, 0, 0], 1.8) },
    { id: 'floor_2', solid: carve([[1, 4 + G, -9, 1 - G, 11, 13], [4 + G, 12, -9, 3, 11, 13]]), wood: ply(Y, Z, [0, 0, 11], 2, 0), step: 4, wait: 0.9, path: slide([13, 0, 0], 1.8) },
    { id: 'wall_1', solid: carve([[1, 4, 6, 15, 13, 26], [2, 3, 5 + G, 6, 14, 26]]), wood: ply(Z, X, [1, 0, 0], 5, 0, 0.6), step: 5, path: slide([0, 0, 15], 1.8), gold: [[2, 3, 5, 6, 14, 26]] },
    { id: 'wall_2', solid: carve([[1, 4, -9, 0, 13, 26], [2, 3, 0, 1 - G, 14, 26]]), wood: ply(Z, X, [1, 0, 0], 5, 0, 0.6), step: 5, wait: 0.9, path: slide([0, 0, 15], 1.8), gold: [[2, 3, 0, 1, 14, 26]] },
  ];
}

// ---- roof frame: origin at the top of the column; a runs up the slope, b square to it, from the front edge of the joist
export const SLOPE = (38 * Math.PI) / 180, C = Math.cos(SLOPE), S = Math.sin(SLOPE);
const on = (a, b) => [a * C - b * S, 1 + a * S + b * C], aOf = (z, b) => (z - 1 - b * C) / S, atY = (y, b) => [y, 1 + ((y + b * S) / C) * S + b * C]; // point on the slope; a where a line b = const reaches the height z; the same line at a given y
const RISER = 5.5, HOOK = 8.15, TOP = 5.7;
const roofLine = (len) => [[0, 0], [2, 0], [4, 0], [21.5 - G, 0], [21.5 - G, 2 + G], [23.5 + G, 2 + G], [23.5 + G, 0], [len, 0], [len, TOP], on(aOf(TOP, -2.5), -2.5), on(HOOK, -2.5), on(HOOK, (TOP - 1 - HOOK * S) / C), on(aOf(TOP, 1), 1), on(RISER, 1), on(RISER, 0), [0, 1]];
const PURLIN = { low: [-1.5, -0.5], low_mid: [-0.5, 0], high_mid: [0, 0.5], high: [0.5, 1.5] }, A0 = 1.4;
const strip = ([b0, b1]) => [on(A0, b0), on(RISER, b0), on(RISER, b1), on(A0, b1)];
const purlinSolid = (x0, x1, seats, tongue = 4) => { const all = 'low low_mid high_mid high', cuts = [], T = 'low_mid high_mid'; let x = x0; for (const s of seats) { if (s > x) cuts.push([x, s, all]); cuts.push([s, s + 6, 'high_mid high']); x = s + 6; } cuts.push([x, x1, all]); return stack([[x0 - tongue, x0, T], ...cuts, [x1, x1 + tongue, T]], Object.fromEntries(Object.entries(PURLIN).map(([k, b]) => [k, strip(b)]))); };
const LEVEL = -2.7, tail = () => ({ // lower end of the rafter: outer layers cut plumb and level, the middle layers run on as a tongue
  end: [atY(-7, 3), [-7, LEVEL], on(-7.75, 0), on(aOf(-5.1, 0), 0), [-10, -5.1], atY(-10, 3)],
});
const rafterLine = (top) => [[-7, LEVEL], on(aOf(LEVEL, 0), 0), on(A0, 0), on(A0, 1.5), on(HOOK + G, 1.5), on(HOOK + G, -2.5), ...top, atY(-7, 3)];
const braceSolid = () => stack([[1, 2, 'body'], [2, 4, 'body foot head'], [4, 5, 'body']], { body: [[6, -18.5], [24.5, 0], [20.5, 0], [6, -14.5]], foot: [[4, -17.5], [6, -17.5], [6, -15.5], [4, -15.5]], head: [[21.5, 0], [23.5, 0], [23.5, 2], [21.5, 2]] });
function roof() {
  const n = (d) => [0, -d * S, d * C];
  return [
    { id: 'column', solid: carve([[0, 6, 0, 6, -25, 0], [1, 5, 0, 6, -27, -25]], [[2 - G, 4 + G, 2 - G, 4 + G, -4 - G, 0], [2 - G, 4 + G, 4 - G, 6, -17.5, -15.5 + G]]), wood: ply(Z, X, [0, 0, 0], 6, 0) },
    { id: 'brace', solid: braceSolid(), wood: ply([0, Math.SQRT1_2, Math.SQRT1_2], X, [1, 6, -18.5], 4), step: 0, path: slide([0, 11, 0], 1.9), gold: [[2, 4, 4, 6, -17.5, -15.5], [2, 4, 21.5, 23.5, 0, 2]] },
    { id: 'joist', solid: stack([[0, 2, 'body plug'], [2, 4, 'body peg'], [4, 6, 'body plug']], { body: roofLine(30), plug: [[21.5 - G, 0], [23.5 + G, 0], [23.5 + G, 2 + G], [21.5 - G, 2 + G]], peg: [[2, -4], [4, -4], [4, 0], [2, 0]] }), wood: ply(Y, X, [0, 0, 0], 6), step: 1, path: slide([0, 0, 13], 1.9), gold: [[2, 4, 2, 4, -4, 0]] },
    { id: 'purlin', solid: purlinSolid(-19, 25, [0]), wood: ply(X, [0, -S, C], [0, ...on(0, -1.5)], 3, 0), step: 2, path: slide(n(12), 1.8) },
    { id: 'rafter', solid: stack([[0, 2, 'body'], [2, 4, 'body end'], [4, 6, 'body']], { body: rafterLine([on(23.7, -2.5), on(23.7, 3)]), end: tail().end }), wood: ply([0, C, S], X, [0, 0, 1], 6), step: 3, path: slide(n(12), 1.9) },
  ];
}

const REST = 0.55;
/** One joint: parts with start time and path, the times of its steps and the total. The first part stands from the start. */
function timed(list) {
  const last = Math.max(...list.map((p) => p.step ?? 0)), steps = []; let t = 0.4;
  for (let k = 0; k <= last; k++) { const from = t; let end = t; for (const p of list) if (p.path && p.step === k) { p.at = t + (p.wait ?? 0); end = Math.max(end, p.at + p.path[p.path.length - 1][0]); } if (end > from) { steps.push([from, end]); t = end + REST; } else steps.push([0, 0]); }
  if (!steps[0][1]) steps[0] = [0, 0.4]; return { parts: list, steps, total: t - REST + 0.8 };
}

// ---- the house bay: 3 x 2 columns, the joints at their true places
export const HOUSE = { xs: [0, 45, 90], ys: [0, 60], fork: 50, roof: 83 };
export const PLACE = { foundation: [0, 0, 0], beam: [90, 0, HOUSE.fork], roof: [45, 0, HOUSE.roof] };
function house() {
  const P = [], { xs, ys, fork: F, roof: R } = HOUSE, D = ys[1], add = (id, solid, wood, step, wait, at = [0, 0, 0], o = {}) => P.push({ id, solid, wood, step, wait, place: at, path: slide(o.from ?? [0, 0, 26], o.s ?? 0.9), ...o }), shape = {}, once = (k, f) => (shape[k] ??= f()); let i = 0;
  xs.forEach((x, a) => ys.forEach((y, b) => { const w = 0.16 * a + 0.1 * b;
    add('concrete', once('c', concrete), null, 0, 0, [x, y, 0], { stone: true, path: null }); /* stands from the start, so that the picture is never empty */ add('base', once('b', base), ply(Z, X, [0, 0, 0], 6, 0), 0, 0.1 + w, [x, y, 0]);
    const f = once('f', () => carve([[0, 6, 0, 6, 5, 11], [0, 4, 1, 5, 11, 14], [0, 6, 0, 6, 14, F], [0, 6, 0, 1, F, F + 2], [0, 6, 5, 6, F, F + 2]])), m = once('m', () => carve([[0, 6, 0, 6, 5, F], [0, 6, 0, 1, F, F + 2], [0, 6, 5, 6, F, F + 2]]));
    add('post', a ? m : f, a ? ply(Z, Y, [0, 0, 0], 6) : ply(Z, X, [0, 0, 0], 6, 0), 1, w, [x, y, 0], { near: a === 2 && !b ? 'beam' : !a && !b ? 'foundation' : null });
    add('upper', once('u', () => carve([[0, 6, 0, 6, -25, 0]])), ply(Z, X, [0, 0, 0], 6, 0), 2, w, [x, y, R], { near: a === 1 && !b ? 'roof' : null });
  }));
  const posts = xs.flatMap((x) => ys.map((y) => [x - G, x + 6 + G, y - G, y + 6 + G, 11, 13])), pegs = xs.flatMap((x) => ys.flatMap((y) => CORNERS.map(([p, q]) => [x + p, x + p + 2, y + q, y + q + 2, 0, 1])));
  add('cushion', carve([[0, 96, -2, D + 8, 0, 5]], pegs), ply(Y, Z, [0, 0, 0], 5, 0), 0, 0.6); for (let k = 0; k < 4; k++) add('floor', carve([[k ? 4 + 22 * k + 0.1 : 4 + G, 26 + 22 * k, 4, D + 2, 11, 13]], posts.slice(2)), ply(Y, Z, [0, 0, 11], 2, 0), 1, k ? 1.0 + 0.12 * k : 0.8, [0, 0, 0], k ? {} : { from: [14, 0, 0] });
  xs.forEach((x, a) => {
    add('secondary', once('s', () => carve([[1, 5, 6, D, F + B0, F + B0 + 4]])), ply(Y, Z, [0, 0, F + B0], 4, 0), 1, 1.5 + 0.12 * a, [x, 0, 0], { near: a === 2 ? 'beam' : null });
    add('cross', once('x', () => carve([[1, 5, -12, D + 18, F + 2, F + 8]], ys.map((y) => [1, 5, y + 1, y + 5, F + 2, F + 3]))), ply(Y, Z, [0, 0, F + 2], 6, 0), 1, 2.4 + 0.14 * a, [x, 0, 0], { near: a === 2 ? 'beam' : null });
    const line = (len) => { const l = roofLine(len).filter(([y, z]) => !(z <= 2 + G && y > 1 && y < len)), left = l.filter(([y]) => y < 16), m = left.map(([y, z]) => [len - y, z]).reverse(); return [...left.filter(([, z]) => z === 0), ...m.filter(([, z]) => z === 0), ...m.filter(([, z]) => z > 0), ...left.filter(([, z]) => z > 0)]; };
    add('joist', once('j', () => stack([[0, 6, 'body']], { body: line(D + 6) })), ply(Y, X, [0, 0, 0], 6), 2, 0.7 + 0.12 * a, [x, 0, R], { near: a === 1 ? 'roof' : null });
    const br = once('k', () => stack([[1, 5, 'body']], { body: [[6, -18.5], [24.5, 0], [20.5, 0], [6, -14.5]] })); for (const m of [0, 1]) add('brace', br, ply([0, Math.SQRT1_2, Math.SQRT1_2], X, [1, 6, -18.5], 4), 2, 0.4 + 0.12 * a, m ? [x, D + 6, R] : [x, 0, R], { mirror: !!m, near: a === 1 && !m ? 'roof' : null, from: [0, m ? -6 : 6, 0] });
    add('king', once('g', () => carve([[1, 5, D / 2 + 1, D / 2 + 5, TOP, 17]])), ply(Z, X, [1, 0, 0], 4), 2, 1.1 + 0.1 * a, [x, 0, R]);
  });
  for (const y of ys) add('main', once(`h${y}`, () => carve([[-9, 105, 1, 5, F, F + 4]], xs.map((x) => [x + 1, x + 5, 1, 5, F + 3, F + 4]))), ply(X, Z, [0, 0, F], 4, 0), 1, 2.0, [0, y, 0], { near: y ? null : 'beam' });
  const ends = [-12, 108]; for (const m of [0, 1]) add('purlin', once('p', () => purlinSolid(...ends, xs)), ply(X, [0, -S, C], [0, ...on(0, -1.5)], 3, 0), 2, 1.3, m ? [0, D + 6, R] : [0, 0, R], { mirror: !!m, near: m ? null : 'roof', from: [0, m ? 16 : -16, 20] });
  add('ridge', carve([[...ends, D / 2 + 1, D / 2 + 5, 17, 22]]), ply(X, Z, [0, 0, 17], 5, 0), 2, 1.5, [0, 0, R]);
  const mid = D / 2 + 3 - 0.04; [0, 22.5, 45, 67.5, 90].forEach((x, a) => { for (const m of [0, 1]) add('rafter', once('r', () => stack([[0, 2, 'body'], [2, 4, 'body end'], [4, 6, 'body']], { body: rafterLine([atY(mid, -2.5), atY(mid, 3)]), end: tail().end })), ply([0, C, S], X, [0, 0, 1], 6), 2, 1.9 + 0.1 * a, m ? [x, D + 6, R] : [x, 0, R], { mirror: !!m, near: a === 2 && !m ? 'roof' : null, from: [0, m ? 16 : -16, 20] }); });
  P.forEach((p) => { p.id = `${p.id}_${i++}`; }); return P;
}

export const VIEWS = ['frame', 'foundation', 'beam', 'roof'];
export const build = () => ({ frame: timed(house()), foundation: timed(foundation()), beam: timed(beamColumn()), roof: timed(roof()) });
export const triangles = (p, r = 0.1) => bevel(p.solid.faces, r);
export const pieces = (p) => p.solid.pieces;
export const ends = (p) => p.at + p.path[p.path.length - 1][0];
export function offset(p, T, out = [0, 0, 0]) { // where a part is at time T, relative to its place
  if (!p.path || T >= ends(p)) return (out[0] = out[1] = out[2] = 0), out; const s = Math.max(0, Math.min(1, (T - p.at) / p.path[1][0])), e = 1 - s * s * s * (s * (6 * s - 15) + 10); for (let k = 0; k < 3; k++) out[k] = p.path[0][k + 1] * e; return out;
}
