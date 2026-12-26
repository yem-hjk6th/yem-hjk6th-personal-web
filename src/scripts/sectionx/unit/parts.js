// One unit of Section X and its layers in numbers, in the place they have in the closed unit. Units: m. x: 0 .. 2.1 (module), y: across the
// room (0 .. 3.8 clear, walls 0.2), z: up (0 = foot of the walls). Lengths measured in the axonometric of 2017 (1 m = 40.6 px); thickness from
// the table of the portfolio, book page 10, where it is given; the thin sheets are estimates.
export const X = 2.1, C = 3.8, T = 0.2, H = 3.7, F0 = 0.28, F1 = 0.48, R0 = 3.1, R1 = 3.28, IN = C - 0.015;
export const parts = [];
/** arm: R up, F down, E solid wall (+y), D window wall (-y), G glass (-x), S casting (+x). fn(g) builds the solid parts, clear(g) what is see-through */
const add = (id, arm, name, fn, more = {}) => parts.push({ id, arm, name, fn, ...more });
const frame = (g, m, a, c0, c1, u0, u1, z0, z1, w, w2 = w) => { // rectangular frame across axis a (0 x, 1 y), from c0 to c1 thick
  const b = (U0, U1, Z0, Z1) => g.box(a === 0 ? [m, c0, c1, U0, U1, Z0, Z1] : [m, U0, U1, c0, c1, Z0, Z1]); b(u0, u0 + w, z0, z1); b(u1 - w, u1, z0, z1); b(u0 + w, u1 - w, z0, z0 + w2); b(u0 + w, u1 - w, z1 - w2, z1);
};
const holed = (g, m, y0, y1, x0, x1, z0, z1) => { for (const q of [[0, x0, 0.0, H], [x1, X, 0.0, H], [x0, x1, 0, z0], [x0, x1, z1, H]]) g.box([m, q[0], q[1], y0, y1, q[2], q[3]]); }; // wall-size board with an opening
const pins = (g, y0, y1, xs, zs, skip = () => false) => { for (const x of xs) for (const z of zs) if (!skip(x, z)) g.rod('steel', [x, y0, z], [x, y1, z], 0.022); };
const SLOT = 0.13; // the ceiling ends before the curtain, which hangs from the slab
const seq = (a, b, n) => Array.from({ length: n }, (_, i) => a + ((b - a) * i) / (n - 1));

// ---- roof, from the room upward
add('R9', 'R', 'Ceiling', (g) => { g.box(['gypsum', SLOT, X - 0.005, 0, IN, 2.93, 2.98]); g.lathe('dark', [0.97, 1.195, 2.98], 2, [[0, 0.0], [0, 0.13], [0.07, 0.13], [0.07, 0.1], [0.02, 0.1], [0.02, 0]], 18); });
add('R8', 'R', 'Ceiling keel', (g) => { for (let i = 0; i < 6; i++) { const y = 0.15 + 0.697 * i; g.box(['zinc', SLOT, X, y - 0.025, y + 0.025, 2.98, 3.02]); } });
add('R7', 'R', 'Concrete slab', (g) => g.box(['cored', 0, X, 0, IN, R0, R1]));
add('R6', 'R', 'Screed to falls', (g) => g.box(['mortar', 0, X, 0, IN, R1, R1 + 0.06]));
add('R5', 'R', 'Moisture barrier', (g) => g.box(['foil', 0, X, 0, IN, 3.34, 3.352]));
add('R4', 'R', 'Insulation', (g) => { g.box(['foam', 0, X, 0, IN, 3.352, 3.452]); for (const y of [0, IN - 0.08]) for (let i = 0; i < 3; i++) g.box(['foam', i * 0.7 + 0.002, i * 0.7 + 0.698, y, y + 0.08, 3.452, 3.56]); });
add('R3', 'R', 'Waterproof sheet', (g) => { g.box(['bitumen', 0, X, 0.08, IN - 0.08, 3.452, 3.462]); for (const y of [0.08, IN - 0.092]) g.box(['bitumen', 0, X, y, y + 0.012, 3.462, 3.63]); });
add('R2', 'R', 'Concrete layer', (g) => g.box(['concrete', 0, X, 0.0925, IN - 0.0925, 3.462, 3.502]));
add('R1', 'R', 'Sand', (g) => g.box(['sand', 0, X, 0.0925, IN - 0.0925, 3.502, 3.54]));

// ---- floor and foundation, from the room downwards
add('F1', 'F', 'Wood floor', (g) => g.box(['floor', 0, X, 0, IN, 0.607, 0.63]));
add('F2', 'F', 'Floor heating', (g) => {
  g.box(['foil', 0, X, 0, IN, 0.527, 0.577]); for (const [a, b] of [[0, 0.07], [0.12, 0.19], [IN - 0.19, IN - 0.12], [IN - 0.07, IN]]) g.box(['zinc', 0, X, a, b, 0.577, 0.602]);
  const n = 10, y0 = 0.42, y1 = IN - 0.42, x = (i) => 0.16 + (i * (X - 0.32)) / (n - 1), r = (X - 0.32) / (n - 1) / 2, z = 0.589; for (let i = 0; i < n; i++) g.rod('pvc', [x(i), i ? y0 : 0.2, z], [x(i), i === n - 1 && n % 2 ? IN - 0.2 : y1, z], 0.026); for (let i = 0; i + 1 < n; i++) { const up = i % 2 === 0, y = up ? y1 : y0, P = seq(0, Math.PI, 7).map((a) => [x(i) + r - Math.cos(a) * r, y + (up ? 1 : -1) * Math.sin(a) * r, z]); for (let k = 0; k < 6; k++) g.rod('pvc', P[k], P[k + 1], 0.026); }
});
add('F3', 'F', 'Waterproof sheet', (g) => g.box(['bitumen', 0, X, 0, IN, 0.517, 0.527]));
add('F4', 'F', 'Insulation', (g) => g.box(['foam', 0, X, 0, IN, F1, 0.517]));
add('F5', 'F', 'Concrete slab', (g) => { g.box(['cored', 0, X, 0, IN, F0, F1]); });
add('F6', 'F', 'Foundation beams', (g) => { for (const x of [0, 1.8]) { g.box(['concrete', x, x + 0.3, -T, C + T, -0.15, 0]); for (const y of [-0.13, -0.0, C + 0.0, C + 0.13]) g.lathe('dark', [x + 0.15, y, 0.001], 2, [[0, 0.045], [0.0005, 0]], 12); } });
add('F7', 'F', 'Foundation', (g) => { for (const y of [-T / 2, C + T / 2]) { g.box(['concrete', 0, X, y - 0.125, y + 0.125, -1.36, -0.15]); g.box(['concrete', -0.0, X, y - 0.3, y + 0.3, -1.99, -1.36]); for (const x of [0.14, 0.3, 1.8, 1.96]) g.lathe('dark', [x, y, -0.149], 2, [[0, 0.045], [0.0005, 0]], 12); } });

// ---- solid wall, from the room outwards
const tubes = (g, y) => { for (const x of [0.13, 0.31, X - 0.31, X - 0.13]) g.pipe('tube', [x, y, -0.16], [x, y, H + 0.16], 0.05, 12); }, ghost = (y) => (g) => g.box(['plain', 0, X, y, y + T, 0, H]);
add('E1', 'E', 'Plaster', (g) => g.box(['facing', 0, X, IN, C, 0.3, 3.3]));
add('E2', 'E', 'Steel tubes', (g) => tubes(g, C + T / 2), { clear: ghost(C) });
add('E3', 'E', 'Power line', (g) => { const y = C + 0.02; g.rod('pvc', [0.98, y, 0.33], [0.98, y, 2.86], 0.035); g.rod('pvc', [0.0, y, 0.33], [X, y, 0.33], 0.05); g.box(['pvc', 0.9, 1.06, y - 0.05, y + 0.02, 1.45, 1.62]); g.rod('pvc', [0.98, y, 2.86], [0.98, y - 1.6, 2.86], 0.035); g.lathe('gypsum', [0.98, y - 1.75, 2.8], 2, [[0, 0], [0, 0.14], [0.06, 0.14], [0.06, 0]], 18); g.rod('pvc', [0.98, y, 0.33], [0.98, y - 2.3, 0.33], 0.05); }, { clear: ghost(C) });
add('E4', 'E', 'Water pipes', (g) => { const y = C + T / 2; g.pipe('tube', [1.28, y, -0.1], [1.28, y, H + 0.12], 0.035, 10); g.pipe('pvc', [1.62, y, -0.1], [1.62, y, H + 0.12], 0.058, 14); for (const [x, z] of [[1.28, 0.32], [1.28, 1.35], [1.62, 0.55]]) g.pipe(x < 1.5 ? 'tube' : 'pvc', [x, y, z], [x, y - 0.18, z], x < 1.5 ? 0.028 : 0.045, 10); }, { clear: ghost(C) });
add('E5', 'E', 'Concrete slab', (g) => g.box(['cored', 0, X, C, C + T, 0, H]));
add('E6', 'E', 'Insulation board', (g) => { g.box(['foam', 0, X, C + T, C + T + 0.08, 0.09, 3.62]); pins(g, C + T - 0.07, C + T, [0.13, 0.72, 1.31, 1.9], seq(0.27, 3.42, 12)); });
add('E7', 'E', 'Moisture barrier', (g) => g.box(['bitumen', 0, X, C + 0.28, C + 0.29, 0, H]));
add('E8', 'E', 'Mortar facing', (g) => g.box(['render', 0, X, C + 0.29, C + 0.33, 0.09, 3.62]));

// ---- window wall, from the room outwards
const WX = [0.27, 1.83], WZ = [0.48, 3.25];
add('D7', 'D', 'Steel tubes', (g) => tubes(g, -T / 2), { clear: ghost(-T) });
add('D8', 'D', 'Concrete slab', (g) => { for (const [a, b] of [[0, WX[0]], [WX[1], X]]) g.box(['concrete', a, b, -T, 0, 0, H]); g.box(['concrete', ...WX, -T, 0, 0.33, WZ[0]]); g.box(['concrete', ...WX, -T, 0, WZ[1], 3.37]); g.box(['concrete', WX[0] + 0.004, WX[1] - 0.004, -T, 0, 0.02, 0.29]); g.box(['concrete', WX[0] + 0.004, WX[1] - 0.004, -T, 0, 3.41, 3.68]); });
add('D9', 'D', 'Aluminum frame', (g) => { holed(g, 'zinc', -0.32, -0.2, 0.2, 1.9, 0.56, 3.26); frame(g, 'alu', 1, -0.31, -0.22, 0.2, 1.9, 0.56, 3.26, 0.05); });
const D10 = [0.23, 1.83, 0.64, 3.18];
add('D10', 'D', 'Insulation board', (g) => { holed(g, 'foam', -0.38, -0.32, ...D10); pins(g, -0.44, -0.38, [0.12, 0.72, 1.31, 1.95], seq(0.27, 3.42, 12), (x, z) => x > 0.3 && x < 1.8 && z > 0.5 && z < 3.3); });
add('D13', 'D', 'Window frame', (g) => { frame(g, 'alu', 1, -0.47, -0.38, 0.21, 1.88, 0.55, 3.23, 0.085); frame(g, 'alu', 1, -0.422, -0.385, 0.295, 1.795, 0.635, 3.145, 0.04); });
add('D15', 'D', 'Glass', () => {}, { glass: (g) => { g.box(['plain', 0.3, 1.79, -0.444, -0.424, 0.64, 3.14]); } });
add('D17', 'D', 'Mortar facing', (g) => { holed(g, 'render', -0.51, -0.47, 0.27, 1.82, 0.62, 3.14); g.box(['render', 0, X, -0.55, -0.51, 0.32, 0.5]); g.box(['zinc', 0.22, 1.87, -0.56, -0.47, 0.585, 0.62]); });
add('D18', 'D', 'Rails', (g) => { for (const z of [0.25, 3.18]) { g.box(['zinc', 0, X, -0.565, -0.51, z - 0.03, z + 0.03]); for (const x of [0.4, 1.05, 1.7]) g.box(['alu', x - 0.035, x + 0.035, -0.585, -0.565, z - 0.045, z + 0.045]); } });

// ---- glass doors at the end of the room, from the room outwards
const Z0 = 0.27, Z1 = 3.33, YA = -0.08, YB = C + 0.08; // the frames stand in front of the ends of the slabs
const curtain = (g, y0, y1, z0, z1, x) => { const n = 72, P = (i) => { const u = i / n; return [x + 0.04 * Math.sin(u * 2 * Math.PI * 10), y0 + (y1 - y0) * u]; }; for (let i = 0; i < n; i++) { const [xa, ya] = P(i), [xb, yb] = P(i + 1), l = Math.hypot(xb - xa, yb - ya), nx = (yb - ya) / l, ny = -(xb - xa) / l, q = [[ya - y0, 0, 9, 9], [yb - y0, 0, 9, 9], [yb - y0, z1 - z0, 9, 9], [ya - y0, z1 - z0, 9, 9]], A = [xa, ya, z0], B = [xb, yb, z0], D = [xb, yb, z1], E = [xa, ya, z1]; g.tri([A, B, D], [[nx, ny, 0]], 'fabric', [q[0], q[1], q[2]]); g.tri([A, D, E], [[nx, ny, 0]], 'fabric', [q[0], q[2], q[3]]); g.tri([B, A, E], [[-nx, -ny, 0]], 'fabric', [q[1], q[0], q[3]]); g.tri([B, E, D], [[-nx, -ny, 0]], 'fabric', [q[1], q[3], q[2]]); } };
add('D6', 'G', 'Curtain', (g) => { g.box(['alu', 0.03, 0.12, -0.0, IN, 3.02, 3.09]); curtain(g, 0.02, 1.25, 0.66, 3.02, 0.075); curtain(g, IN - 1.25, IN - 0.02, 0.66, 3.02, 0.075); });
add('D5', 'G', 'Wood frame', (g) => frame(g, 'oak', 0, -0.07, 0, YA, YB, Z0, Z1, 0.09));
add('D4', 'G', 'Aluminum frame', (g) => { frame(g, 'alu', 0, -0.21, -0.07, YA - 0.02, YB + 0.02, Z0 - 0.02, Z1 + 0.02, 0.13); frame(g, 'zinc', 0, -0.17, -0.11, YA + 0.11, YB - 0.11, Z0 + 0.11, Z1 - 0.11, 0.035); });
const leaf = (g, x0, x1, y0, y1, w = 0.075, m = 'alu') => frame(g, m, 0, x0, x1, y0, y1, Z0 + 0.03, Z1 - 0.03, w), pane = (x, y0, y1, z0 = Z0 + 0.08, z1 = Z1 - 0.08) => (g) => g.box(['plain', x - 0.01, x + 0.01, y0, y1, z0, z1]);
add('D3a', 'G', 'Sliding door', (g) => { leaf(g, -0.27, -0.215, 0.0 + 1.72, 1.72 + 2.08); g.box(['zinc', -0.275, -0.21, YA, YB, Z0 - 0.02, Z0 + 0.025]); g.box(['zinc', -0.275, -0.21, YA, YB, Z1 - 0.025, Z1 + 0.02]); }, { glass: pane(-0.243, 1.78, 3.74) });
add('D3b', 'G', 'Sliding door', (g) => { leaf(g, -0.335, -0.28, -0.0, 2.08); g.box(['zinc', -0.34, -0.275, YA, YB, Z0 - 0.02, Z0 + 0.025]); g.box(['zinc', -0.34, -0.275, YA, YB, Z1 - 0.025, Z1 + 0.02]); g.box(['zinc', -0.28, -0.235, 0.03, 0.055, 1.35, 1.65]); }, { glass: pane(-0.307, 0.06, 2.02) });
add('D2', 'G', 'Fixed window', (g) => { frame(g, 'alu', 0, -0.43, -0.345, YA + 0.03, YB - 0.03, Z0, Z1, 0.09); g.box(['alu', -0.42, -0.355, C / 2 - 0.03, C / 2 + 0.03, Z0 + 0.09, Z1 - 0.09]); }, { glass: (g) => { pane(-0.387, 0.03, C / 2 - 0.02)(g); pane(-0.387, C / 2 + 0.02, C - 0.03)(g); } });
add('D1', 'G', 'Door', (g) => { frame(g, 'alu', 0, -0.53, -0.44, -0.02, 2.1, Z0, Z1, 0.1); frame(g, 'zinc', 0, -0.515, -0.455, 0.08, 2.0, Z0 + 0.1, Z1 - 0.1, 0.05); g.box(['zinc', -0.45, -0.4, 0.13, 0.155, 1.35, 1.65]); }, { glass: pane(-0.485, 0.12, 1.96, Z0 + 0.14, Z1 - 0.14) });

// ---- how the unit is cast: cage, wall frames, boards, mold
/** the cage of the unit; the same function serves for the cage on its side */
export const cage = (g, m = 'rebar', w = 0.022) => {
  const xs = seq(0.05, X - 0.05, 15), c = 0.035, nz = 25;
  for (const y of [-T + c, -c, C + c, C + T - c]) { for (const x of xs) g.rod(m, [x, y, 0.04], [x, y, H - 0.04], w); for (const z of seq(0.06, H - 0.06, nz)) g.rod(m, [0.04, y, z], [X - 0.04, y, z], w); }
  for (const x of [xs[0], xs[14]]) for (const y of [-T, C]) for (const z of seq(0.06, H - 0.06, nz)) g.rod(m, [x, y + c, z], [x, y + T - c, z], w);
  for (const [a, b] of [[F0, F1], [R0, R1]]) for (const z of [a + c, b - c]) { for (const x of xs) g.rod(m, [x, -T + c, z], [x, C + T - c, z], w); for (const y of seq(0.09, C - 0.09, 25)) g.rod(m, [0.04, y, z], [X - 0.04, y, z], w); }
};
add('S1', 'S', 'Rebar cage', (g) => cage(g));
const tie = (g, y) => { const m = 'rebar', w = 0.024, a = y - 0.07, b = y + 0.07; for (const x0 of [0.03, X - 0.3]) { const x1 = x0 + 0.27; for (const [x, yy] of [[x0, a], [x1, a], [x0, b], [x1, b]]) g.rod(m, [x, yy, 0], [x, yy, H], w); for (const z of seq(0.02, H - 0.02, 30)) { g.rod(m, [x0, a, z], [x1, a, z], w); g.rod(m, [x0, b, z], [x1, b, z], w); g.rod(m, [x0, a, z], [x0, b, z], w); g.rod(m, [x1, a, z], [x1, b, z], w); } } for (const z0 of [0.2, 3.38]) { const z1 = z0 + 0.15, x0 = 0.3, x1 = X - 0.3; for (const yy of [a, b]) for (const z of [z0, z1]) g.rod(m, [x0, yy, z], [x1, yy, z], w); for (const x of seq(x0 + 0.06, x1 - 0.06, 14)) { g.rod(m, [x, a, z0], [x, a, z1], w); g.rod(m, [x, b, z0], [x, b, z1], w); g.rod(m, [x, a, z1], [x, b, z1], w); } } };
add('S2', 'S', 'Tied rebar', (g) => { tie(g, -T / 2); tie(g, C + T / 2); });
add('S3', 'S', 'Concrete slab', (g) => { g.box(['concrete', 0, X, -0.32, -0.2, -0.03, H + 0.03]); pins(g, -0.35, -0.32, [0.13, 0.72, 1.31, 1.9], seq(0.27, 3.42, 12)); });
add('S4', 'S', 'Insulation board', (g) => { g.box(['foam', 0, X, C + T, C + T + 0.08, -0.03, H + 0.03]); pins(g, C + T - 0.07, C + T, [0.13, 0.72, 1.31, 1.9], seq(0.27, 3.42, 12)); });
/** the mold as it lies: the unit on its side, its height along x. x: 0 .. H along, y as in the unit, z: 0 .. X up. Outside 3.86 x 4.36 x 2.12 m as drawn. The place of the concrete stays free.
 * It comes in pieces: 'floor', the sides 'x0', 'x1' (with the boxes that keep the strips beyond the slabs free), 'y0', 'y1', and the 'core', the empty room. */
export const mold = (g, piece) => {
  const Z = X + 0.02, e = 0.02, o = 0.08, x0 = -e, x1 = H + e, y0 = -T - e, y1 = C + T + e, P = 'form', R = 'formd', lx = 0.41, ly = 0.37, fl = 0.045, top = Z - 0.02;
  if (piece === 'floor') return g.box([P, x0, x1, y0, y1, -0.03, 0]);
  const long = [-o + lx, H + o - lx], wide = [-T - o + ly, C + T + o - ly], X1 = piece === 'x1', Y1 = piece === 'y1', levels = Array.from({ length: 6 }, (_, i) => (i * (Z - fl)) / 5);
  if (piece[0] === 'x') { // sheet, ribs, post, one plate of each corner angle, box
    const h = X1 ? [x1, H + o] : [-o, x0]; g.box([P, ...(X1 ? [H, x1] : [x0, 0]), y0, y1, 0, Z]); for (const z of levels) g.box([R, h[0] + 0.006, h[1] - (X1 ? 0 : 0.006), ...wide, z, z + fl]); g.box([R, ...h, (wide[0] + wide[1]) / 2 - 0.035, (wide[0] + wide[1]) / 2 + 0.035, 0, Z]);
    for (const t of [0, 1]) { const Y0 = t ? C + T + o - ly : -T - o; g.box([R, ...h, Y0 + (t ? 0 : o - e), Y0 + ly - (t ? o - e : 0), 0, Z + 0.03]); }
    const [a, b] = X1 ? [R1, H] : [0, F0]; g.box([P, a, b, 0, C, 0, top]); for (const y of [0.7, 1.9, 3.1]) g.box([R, a + 0.03, b - 0.03, y - 0.02, y + 0.02, top, top + 0.02]); return;
  }
  if (piece[0] === 'y') { const h = Y1 ? [y1, C + T + o] : [-T - o, y0]; g.box([P, 0, H, ...(Y1 ? [C + T, y1] : [y0, -T]), 0, Z]); for (const z of levels) g.box([R, ...long, h[0] + 0.006, h[1], z, z + fl]); g.box([R, (long[0] + long[1]) / 2 - 0.035, (long[0] + long[1]) / 2 + 0.035, ...h, 0, Z]); for (const s of [0, 1]) { const X0 = s ? H + o - lx : -o; g.box([R, X0, X0 + lx, ...h, 0, Z + 0.03]); } return; }
  // core: the empty room. Its walls have a wide flange on top and frames on the inside
  const k0 = F1, k1 = R0, t = 0.03, f = 0.2; for (const [a, b] of [[k0, k0 + t], [k1 - t, k1]]) g.box([P, a, b, 0, C, 0, top]); for (const [a, b] of [[0, t], [C - t, C]]) g.box([P, k0 + t, k1 - t, a, b, 0, top]);
  for (const [a, b] of [[k0, k0 + f], [k1 - f, k1]]) g.box([R, a, b, 0, C, top - 0.02, top + 0.02]); for (const [a, b] of [[0, f], [C - f, C]]) g.box([R, k0 + f, k1 - f, a, b, top - 0.02, top + 0.02]);
  const d = 0.075, w = 0.035, zs = [0.02, top / 3, (2 * top) / 3, top - 0.09]; for (const z of zs) { for (const x of [k0 + t, k1 - t - d]) g.box([R, x, x + d, t, C - t, z, z + w]); for (const y of [t, C - t - d]) g.box([R, k0 + t, k1 - t, y, y + d, z, z + w]); }
  for (let i = 0; i < 7; i++) { const y = t + ((C - 2 * t - w) * i) / 6; for (const x of [k0 + t, k1 - t - d]) g.box([R, x, x + d, y, y + w, 0, top]); } for (let i = 1; i < 5; i++) { const x = k0 + t + ((k1 - k0 - 2 * t - w) * i) / 5; for (const y of [t, C - t - d]) g.box([R, x, x + w, y, y + d, 0, top]); }
  for (const [x, y] of CORE_PINS) g.pipe('zinc', [x, y, top], [x, y, top + 0.17], 0.03, 10); // pins to lift the core
};
export const PIECES = ['floor', 'x0', 'x1', 'y0', 'y1', 'core'], CORE_PINS = [F1 + 0.1, R0 - 0.1].flatMap((x) => [0.1, C - 0.1].map((y) => [x, y]));
add('S5', 'S', 'Mold', () => {}, { lying: true });

/** the concrete of the unit in one piece: near wall, far wall, floor, roof */
export const RING = [[0, X, -T, 0, 0, H], [0, X, C, C + T, 0, H], [0, X, 0, C, F0, F1], [0, X, 0, C, R0, R1]];
export const ring = (g, m = 'concrete', w = m, boxes = RING) => boxes.forEach((b, i) => g.box([i < 2 ? w : m, ...b]));
/** what stays when all layers are gone: the furniture (volumes after the axonometric), in place on the floor */
export const room = (g) => {
  const z = 0.63, b = (...q) => g.box(q);
  b('gypsum', 0.16, X - 0.06, 0.02, 0.6, z + 0.08, z + 0.84); b('dark', 0.18, X - 0.08, 0.04, 0.55, z, z + 0.08); b('oak', 0.14, X - 0.04, 0.0, 0.63, z + 0.84, z + 0.88); for (const x of [0.55, 1.05, 1.55]) b('dark', x - 0.004, x + 0.004, 0.6, 0.604, z + 0.1, z + 0.82); b('dark', 1.2, 1.72, 0.12, 0.5, z + 0.88, z + 0.892); // kitchen counter under the window
  b('oak', 0.14, 0.72, 2.65, 3.212, z, z + 2.26); b('oak', 0.14, 0.72, 3.218, IN - 0.005, z, z + 2.26); b('dark', 0.71, 0.712, 3.212, 3.218, z + 0.04, z + 2.22); for (const y of [3.14, 3.29]) b('zinc', 0.72, 0.74, y - 0.008, y + 0.008, z + 0.95, z + 1.2); // wardrobe, places after the axonometric
  b('oak', 0.76, 1.5, 1.93, 3.32, z + 0.06, z + 0.2); b('cloth', 0.775, 1.485, 1.945, 3.305, z + 0.2, z + 0.42); b('cushion', 0.77, 1.49, 1.94, 2.72, z + 0.42, z + 0.455); b('gypsum', 0.88, 1.38, 2.95, 3.24, z + 0.42, z + 0.52); for (const x of [0.79, 1.42]) for (const y of [1.97, 3.23]) b('dark', x, x + 0.05, y, y + 0.05, z, z + 0.06); // day bed
  b('oak', 1.44, 2.05, 3.36, IN - 0.01, z, z + 1.14); for (const q of [0.38, 0.76]) b('dark', 1.46, 2.03, 3.355, 3.36, z + q, z + q + 0.006); // low cabinet
};
