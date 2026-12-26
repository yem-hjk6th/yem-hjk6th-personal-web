// Section X in numbers: every part of the house as boxes in its final place. Units: m. x runs along the house (street side negative, 0 = glass
// of the studio), y into the depth (0 = plane of the long section), z up (0 = ground floor of the garden part). Module, levels, positions of
// stair, tree and furniture are measured in the drawings of 2017 (module 2.1 m, clear width 3.9 m); furniture details are estimates.
export const BAY = 2.1, WIDE = 3.9, WALL = 0.25, STREET = -1.65, GARDEN = -0.66, S0 = 1.2, S1 = 3.9, G1 = 2.7, G2 = 5.4, END = 21, COURT = 10.5, YARD = 14.7, GAP = 0.12;
export const NEIGHBOR = { x0: -2.4, x1: 23.4, top: 4.8, near: [-6.6, -WALL - GAP], far: [WIDE + WALL + GAP, 10.6] };
// materials: name -> [kind in the shader, colour]; kinds: 0 plain, 1 concrete, 2 wood, 3 cut face, 4 lamp, 5 tiles, 6 ground, 7 neighbour, 8 soft (fabric, books),
// 9 brick, 10 soil, 11 cut wood, 12 leaf, 13 picture, 14 car, 15 cut earth
export const MAT = {
  C: [1, 0xc8c4bc], D: [0, 0x25272a], W: [2, 0xb48a58], P: [0, 0xdedad2], F: [8, 0x7b7a77], B: [9, 0x4a4744], X: [3, 0x33343a], E: [6, 0x3a3937], N: [7, 0x504e4b], I: [0, 0x8d949c], M: [0, 0x9aa0a6],
  L: [4, 0xffd9a3], T: [5, 0xb9bcba], K: [0, 0x141517], H: [8, 0xdcd8ce], V: [0, 0x5f6163], S: [0, 0x2b2d2f], O: [8, 0x7e705c], A: [0, 0xa8a49b], Q: [10, 0x35322f], G: [13, 0xd8d3c7], U: [13, 0xe2ddd2], R: [14, 0xb9b8b3], Z: [15, 0x2c2a28], Y: [8, 0x8f887d],
};
const J = 0.006; // half a joint
const b = (m, x0, x1, y0, y1, z0, z1) => [m, x0, x1, y0, y1, z0, z1];
const bar = (m, p, q, w, h = w) => ({ m, p, q, w, h }); // a bar from p to q, w wide, h high
export const parts = [], byId = {};
const flat = (q) => (Array.isArray(q) && typeof q[0] !== 'string' ? q.flatMap(flat) : [q]);
/** Adds a part; near = what stands in front of the section plane and leaves when the house is opened. Boxes that cross the plane are split there. */
const add = (id, step, list, more = {}) => {
  const p = { id, step, boxes: [], near: [], bars: [], rounds: [], ...more };
  for (const q of flat(list)) { if (!Array.isArray(q)) (q.rings ? p.rounds : p.bars).push(q); else if (q[4] <= 1e-6) p.near.push(q); else if (q[3] < -1e-6) { p.near.push(b(q[0], q[1], q[2], q[3], 0, q[5], q[6])); p.boxes.push(b(q[0], q[1], q[2], 0, q[4], q[5], q[6])); } else p.boxes.push(q); }
  parts.push(p); byId[id] = p; return p;
};

// ---- the units: two walls with a floor, a roof, or both
const pair = (m, x0, x1, z0, z1, t = WALL) => [b(m, x0, x1, -t, 0, z0, z1), b(m, x0, x1, WIDE, WIDE + t, z0, z1)];
export const units = [];
function unit(id, x, z0, z1, slabs) {
  const a = x + J, e = x + BAY - J, p = add(id, 'hoist', [...pair('C', a, e, z0 + J, z1 - J), ...(z1 === 6.9 || z1 === 8.4 ? [] : [0.42, 1.56].flatMap((d) => [-0.19, WIDE + 0.07].map((y) => b('K', x + d, x + d + 0.12, y, y + 0.12, z1 - J, z1 + J - 0.001)))), ...slabs.map((z) => b('C', a, e, 0, WIDE, z - 0.3, z - 0.02))], { unit: true, x, z0, z1, open: slabs.length < 2 }); units.push(p);
}
for (let i = 0; i < 5; i++) unit(`low_${i}`, BAY * i, 0.66, 4.05, i < 3 ? [S0] : [S0, S1]);
for (let i = 0; i < 5; i++) unit(`up_${i}`, BAY * i, 4.05, 6.9, [6.68]);
for (let i = 0; i < 3; i++) unit(`g0_${i}`, YARD + BAY * i, -0.54, 2.85, [0, G1]);
for (let i = 0; i < 3; i++) unit(`g1_${i}`, YARD + BAY * i, 2.85, 5.55, [G2]);
for (let i = 0; i < 3; i++) unit(`g2_${i}`, YARD + BAY * i, 5.55, 8.4, [8.18]);

// ---- ground and foundation
export const PIT = { x0: 12.6, x1: 21.1 };
const joints = [-2.1, 0, 2.1, 4.2, 6.3, 8.4, 10.5], twin = (x, first, last) => [...(first ? [] : [[x - 0.27, x - 0.01]]), ...(last ? [] : [[x + 0.01, x + 0.27]])];
joints.forEach((x, i) => { const t = twin(x, i === 0, i === 6); add(`post_${i}`, 'base', t.flatMap(([a, e]) => pair('C', a, e, STREET, 0.5)), { x, order: i }); });
add('infill', 'base', [2.1, 4.2, 6.3, 8.4].flatMap((x) => [b('C', x + 0.28, x + BAY - 0.28, WIDE + 0.12, WIDE + 0.22, STREET, 0.5), b('C', x + 0.28, x + BAY - 0.28, -0.22, -0.12, STREET, 0.5)]).concat([-2.1, 0].map((x) => b('C', x + 0.28, x + BAY - 0.28, WIDE + 0.12, WIDE + 0.22, STREET, 0.5))), { x: 3, order: 3 });
add('store', 'base', [b('A', 8.72, 10.2, 1.95, WIDE + 0.1, STREET, 0.48), b('W', 9.02, 9.82, 1.92, 1.95, STREET, 0.42), b('D', 9.72, 9.76, 1.89, 1.92, -0.72, -0.58)], { x: 9.4, order: 5 });
const G = [YARD, 16.8, 18.9, END]; add('footing', 'base', [...pair('C', 12.62, END - 0.01, STREET, -0.7, 0.24)], { x: 16, order: 6 });
joints.forEach((x, i) => add(`beam_${i}`, 'beams', twin(x, i === 0, i === 6).map(([a, e]) => b('C', a, e, 1e-3 - WALL, WIDE + WALL, 0.5, 0.62)), { x, order: i }));
[12.6, ...G].forEach((x, i) => add(`gbeam_${i}`, 'beams', twin(x, i === 0, i === 4).map(([a, e]) => b('C', a, e, 1e-3 - WALL, WIDE + WALL, -0.7, -0.58)), { x, order: 6 + i }));
add('strip_s', 'strip', pair('I', -2.1, 10.5, 0.62, 0.658), { x: 4 }); add('strip_g', 'strip', pair('I', 12.6, END, -0.58, -0.542), { x: 17 });
add('steps', 'base', Array.from({ length: 8 }, (_, i) => b('C', 10.22 + 0.297 * i, 10.22 + 0.297 * (i + 1), 0, 1.5, STREET, STREET + 0.206 * (i + 1))), { x: 11, order: 6 });

// ---- courtyard, end walls, windows
const frame = (m, x0, x1, y0, y1, z0, z1, ys, w = 0.05) => [b(m, x0, x1, y0, y1, z0, z0 + w), b(m, x0, x1, y0, y1, z1 - w, z1), ...ys.map((y) => b(m, x0, x1, y, y + w, z0 + w, z1 - w))]; // window frame across the house
const glass = []; // [part, x0, x1, y0, y1, z0, z1]
const panes = (id, ...g) => glass.push(...g.map((q) => [id, ...q])); export { glass };
const rows = [[-0.54, 2.85], [2.85, 5.55], [5.55, 8.4]];
add('yard_far', 'walls', rows.flatMap(([z0, z1]) => [0, 1].map((i) => b('C', COURT + BAY * i + J, COURT + BAY * (i + 1) - J, WIDE, WIDE + WALL, z0 + J, z1 - J))));
add('yard_near', 'walls', rows.flatMap(([z0, z1]) => [0, 1].map((i) => b('C', COURT + BAY * i + J, COURT + BAY * (i + 1) - J, -WALL, 0, z0 + J, z1 - J))));
add('yard_floor', 'walls', [b('W', 13.34, YARD - J, 0, 1.88, -0.07, 0), b('D', 13.34, YARD - J, 0.02, 1.86, -0.14, -0.07), b('A', 12.62, YARD - J, 1.9, 1.98, -0.55, 0.06), b('A', 12.62, 12.7, 1.98, WIDE, -0.55, 0.06), b('Q', 12.7, YARD - J, 1.98, WIDE, -0.5, -0.04), b('C', 12.62, 13.33, 0, 1.88, -0.3, -0.02)]);
add('yard_roof', 'walls', [b('C', 12.62, YARD - J, 0, WIDE, 7.88, 8.16), b('C', 12.6, 12.72, 0, WIDE, 7.7, 7.879)]);
add('skylight', 'walls', [...[10.52, 12.52].map((x) => b('D', x, x + 0.06, 1.92, WIDE, 8.22, 8.3)), ...[1.92, 3.83].map((y) => b('D', 10.58, 12.52, y, y + 0.06, 8.22, 8.3)), ...frame('D', 10.52, 10.58, 1.92, WIDE, 6.94, 8.22, [1.92, 3.83], 0.06), b('D', 12.52, 12.58, 1.92, 1.98, 6.94, 8.22), b('D', 10.58, 12.52, 1.92, 1.98, 6.94, 7)]); // over the far half of the bay; the stair comes up beside it
panes('skylight', [10.58, 12.52, 1.98, WIDE, 8.25, 8.25], [10.55, 10.55, 1.98, WIDE, 7, 8.2], [10.58, 12.52, 1.95, 1.95, 7, 8.2]);
add('porch', 'walls', [...pair('C', -2.1 + J, -J, 0.66 + J, 4.05 - J), ...pair('C', -2.1 + J, -J, 4.05 + J, 6.9 - J), b('C', -2.1 + J, -J, 0, WIDE, 0.8, 1.08), b('C', -2.1 + J, -J, 0, WIDE, 6.38, 6.66), ...frame('D', -2.06, -2, 0, WIDE, 1.08, 6.38, [0, 0.96, 1.93, 2.9, 3.85])]);
panes('porch', [-2.03, -2.03, 0.02, WIDE - 0.02, 1.12, 6.34]);
add('front', 'walls', [b('D', -0.04, 0.12, 0, WIDE, 3.56, 3.76), ...frame('D', 0.01, 0.08, 0, WIDE, 3.76, 6.38, [0, 0.76, 1.53, 2.31, 3.08, 3.84], 0.055), ...frame('D', 0.01, 0.08, 0, WIDE, 1.2, 3.56, [0, 1.92, 3.84], 0.06)]);
panes('front', [0.045, 0.045, 0.02, WIDE - 0.02, 1.26, 3.5], [0.045, 0.045, 0.02, WIDE - 0.02, 3.8, 6.34]);
add('back', 'walls', [...frame('D', 10.4, 10.47, 0, WIDE, 1.2, 3.6, [0, 0.94, 1.9, 2.88, 3.84], 0.055), ...frame('D', 10.4, 10.47, 0, WIDE, 3.9, 6.38, [0, 0.94, 1.9, 2.88, 3.84], 0.055)]);
panes('back', [10.435, 10.435, 0.02, WIDE - 0.02, 1.25, 3.55], [10.435, 10.435, 0.02, WIDE - 0.02, 3.95, 6.33]);
add('garden', 'walls', [[0, 2.4], [2.7, 5.1], [5.4, 7.88]].flatMap(([a, e]) => frame('D', 14.74, 14.81, 0, WIDE, a, e, [0, 1.3, 2.6, 3.84], 0.055)));
panes('garden', ...[[0, 2.4], [2.7, 5.1], [5.4, 7.88]].map(([a, e]) => [14.775, 14.775, 0.02, WIDE - 0.02, a + 0.05, e - 0.05]));
add('north', 'walls', [...[-WALL, WIDE].map((y) => b('C', END + J, END + 0.2, y, y + WALL, -0.54, 8.4)), ...[[-0.54, 0], [2.4, 2.7], [5.1, 5.4], [7.88, 8.4]].map(([a, e]) => b('C', END + J, END + 0.2, 0, WIDE, a, e)), ...[[0, 2.4], [2.7, 5.1], [5.4, 7.88]].flatMap(([a, e]) => [b('B', END + 0.03, END + 0.17, 1.3, 3.05, a, e), ...frame('D', END + 0.06, END + 0.12, 0, 1.3, a, e, [0, 1.25]), b('D', END + 0.06, END + 0.12, 0.05, 1.25, a + 0.7, a + 0.75), ...frame('D', END + 0.06, END + 0.12, 3.05, WIDE, a, e, [3.05, 3.85])])]);
panes('north', ...[[0, 2.4], [2.7, 5.1], [5.4, 7.88]].flatMap(([a, e]) => [[END + 0.09, END + 0.09, 0.05, 1.25, a + 0.05, e - 0.05], [END + 0.09, END + 0.09, 3.1, 3.85, a + 0.05, e - 0.05]]));

// ---- the stair: five flights of thin boards between seven landings; even flights go up towards the garden (near lane), the others back
const LAND = [[0, 1], [S0, 0], [G1, 1], [S1, 0], [G2, 1], [6.6, 0]], XL = [11.72, 13.38];
for (let f = 0; f < 5; f++) {
  const [za, sa] = LAND[f], [zb, sb] = LAND[f + 1], xa = XL[sa], xb = XL[sb], y0 = f % 2 ? 0.08 : 1, y1 = y0 + 0.82, s = [], n = 6, at = (u, dz = 0) => [xa + (xb - xa) * u, za + (zb - za) * u + dz];
  for (let k = 1; k <= n; k++) { const [x, z] = at(k / (n + 1)); s.push(b('W', x - 0.145, x + 0.145, y0, y1, z - 0.045, z)); }
  const rail = (y, dz) => { const [x0, z0] = at(0, dz), [x1, z1] = at(1, dz); return bar('D', [x0, y, z0], [x1, y, z1], 0.026); }, str = (y) => { const [x0, z0] = at(0, -0.13), [x1, z1] = at(1, -0.13); return bar('D', [x0, y, z0], [x1, y, z1], 0.05, 0.1); }, far = f % 2 === 0;
  s.push(str((y0 + y1) / 2), rail(far ? 0.975 : 0.925, 0.93)); if (far) s.push(rail(1.835, 0.93));
  const [lx0, lx1] = sb ? [13.38, YARD] : [COURT, 11.72], px = sb ? 13.4 : 11.7, qx = sb ? YARD - 0.05 : 10.62; // landing at the upper end
  s.push(b('W', lx0, lx1, 0.06, 1.86, zb - 0.06, zb), b('D', lx0, lx1, 0.1, 0.16, zb - 0.16, zb - 0.06), b('D', lx0, lx1, 1.76, 1.82, zb - 0.16, zb - 0.06), b('D', px - 0.013, px + 0.013, 0.937, 0.963, zb, zb + 0.945), b('D', px - 0.013, px + 0.013, 1.822, 1.848, zb, zb + 0.945), b('D', Math.min(px, qx), Math.max(px, qx), 1.822, 1.848, zb + 0.92, zb + 0.945));
  if (!f) for (const y of [0.937, 1.822]) s.push(b('D', 13.387, 13.413, y, y + 0.026, 0, 0.945)); // newel posts at the first step
  add(`flight_${f}`, 'walls', s, { order: f });
}

// ---- steel tubes, rails and roof
const holes = (xs) => xs.flatMap((x, i) => (i === 0 ? [x + 0.12] : i === xs.length - 1 ? [x - 0.12] : [x - 0.12, x + 0.12]));
export const tubes = [...holes([-2.1, 0, 2.1, 4.2, 6.3, 8.4, 10.5]).map((x) => [x, 0.7, 6.9]), ...holes([10.5, 12.6, 14.7, 16.8, 18.9, 21]).map((x) => [x, -0.5, 8.4])]; // x, foot, top
add('rail_s', 'rails', pair('D', -2.1, 10.49, 6.9, 6.95, WALL), { x: 4 }); add('rail_g', 'rails', pair('D', 10.51, END + 0.2, 8.4, 8.45, WALL), { x: 16 });
add('roof_1', 'roof', [b('I', 0.1, 10.4, 0, WIDE, 6.67, 6.76)]); add('roof_2', 'roof', [b('K', 0.1, 10.4, 0, WIDE, 6.765, 6.785)]); add('roof_3', 'roof', Array.from({ length: 10 }, (_, i) => b('W', 0.13 + 1.03 * i, 1.15 + 1.03 * i, 0, WIDE, 6.83, 6.86)));
add('parapet', 'roof', [...[2.1, 4.2, 6.3, 8.4, 10.4].map((x) => b('D', x - 0.02, x + 0.02, WIDE + 0.03, WIDE + 0.07, 6.95, 7.75)), b('D', 0.04, 10.42, WIDE + 0.03, WIDE + 0.07, 7.75, 7.79), b('D', 0.04, 0.08, 0, WIDE + 0.03, 7.75, 7.79), ...[0, 1.93, WIDE - 0.05].map((y) => b('D', 0.04, 0.08, y, y + 0.04, 6.67, 7.75)), ...[[0.36, 0.56, 0.46, 2], [1.18, 1, 0.76, 2.3], [2.4, 0.5, 0.46, 2.4]].flatMap(([x, w, h, y]) => [b('W', x, x + w, y, y + Math.min(w, 0.9), 6.86 + h, 6.9 + h), ...[[0, 0], [1, 0], [0, 1], [1, 1]].map(([i, j]) => b('D', x + i * (w - 0.03), x + i * (w - 0.03) + 0.03, y + j * (Math.min(w, 0.9) - 0.03), y + j * (Math.min(w, 0.9) - 0.03) + 0.03, 6.86, 6.86 + h))])]);
panes('parapet', [0.06, 10.4, WIDE + 0.05, WIDE + 0.05, 6.95, 7.75], [0.06, 0.06, 0, WIDE, 6.95, 7.75]);
add('roof_4', 'roof', [b('I', 12.72, 20.98, 0, WIDE, 8.17, 8.26)]); add('roof_5', 'roof', [b('K', 12.72, 20.98, 0, WIDE, 8.265, 8.285)]);
add('panels', 'roof', Array.from({ length: 6 }, (_, i) => ({ m: 'S', p: [13.0 + 1.3 * i, WIDE / 2, 8.36], q: [14.1 + 1.3 * i, WIDE / 2, 8.74], w: WIDE - 0.2, h: 0.04 })));
add('entry', 'roof', Array.from({ length: 13 }, (_, i) => b('W', -2.4 - 0.27 * (i + 1), -2.4 - 0.27 * i - 0.03, 0.45, 1.4, 1.08 - 0.197 * (i + 1) - 0.05, 1.08 - 0.197 * (i + 1))).concat([bar('D', [-2.2, 0.925, 0.9], [-5.85, 0.925, STREET + 0.02], 0.05, 0.1), b('D', -2.4, -2.1, 0.45, 1.4, 1.02, 1.08)]));

// ---- floors and furniture, room by room
const slats = (x0, x1, z, y0 = 0, y1 = WIDE) => { const out = [], n = Math.round((x1 - x0) / BAY); for (let i = 0; i < n; i++) out.push(b('W', x0 + ((x1 - x0) / n) * i, x0 + ((x1 - x0) / n) * (i + 1), y0, y1, z - 0.02, z)); return out; };
const F = (id, boxes, order) => add(id, 'room', boxes, { order });
F('floor_s', slats(0.12, 10.38, S0), 0); F('floor_1', slats(6.32, 10.38, S1), 1); F('floor_g', [0, G1, G2].flatMap((z) => slats(14.83, END, z)), 2);
const legs = (m, x0, x1, y0, y1, z0, z1, t = 0.035) => [[x0, y0], [x1 - t, y0], [x0, y1 - t], [x1 - t, y1 - t]].map(([x, y]) => b(m, x, x + t, y, y + t, z0, z1));
const table = (x0, x1, y0, y1, z, h, top = 'W', t = 0.04) => [b(top, x0, x1, y0, y1, z + h - t, z + h), ...legs('D', x0 + 0.02, x1 - 0.02, y0 + 0.02, y1 - 0.02, z, z + h - t)];
const chair = (x, y, z, s = 1, seat = 'W') => [b(seat, x - 0.21, x + 0.21, y - 0.21, y + 0.21, z + 0.43, z + 0.46), ...legs('D', x - 0.21, x + 0.21, y - 0.21, y + 0.21, z, z + 0.43, 0.025), b(seat, x - 0.2, x + 0.2, y - 0.2 * s - 0.012, y - 0.2 * s + 0.012, z + 0.6, z + 0.86), ...[-0.2, 0.175].map((d) => b('D', x + d, x + d + 0.025, y - 0.2 * s - 0.012, y - 0.2 * s + 0.012, z + 0.46, z + 0.6))]; // s = 1: looks into the depth
const picture = (x0, x1, z0, z1, y = WIDE - 0.05, art = 'G') => [b('D', x0, x1, y, y + 0.03, z0, z1), b(art, x0 + 0.03, x1 - 0.03, y - 0.004, y, z0 + 0.03, z1 - 0.03)];
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, BOOK = ['H', 'O', 'F', 'A', 'V', 'H', 'P', 'O'];
const books = (x0, x1, z, h, y1 = WIDE - 0.02, fill = 1) => { const out = []; let x = x0; while (x < x1 - 0.05) { const w = 0.09 + 0.16 * rnd(), t = h * (0.68 + 0.26 * rnd()); if (rnd() < fill) out.push(b(BOOK[(rnd() * 8) | 0], x, Math.min(x1, x + w) - 0.006, y1 - 0.17 - 0.04 * rnd(), y1, z, z + t)); x += w; } return out; };
const round = (m, x, y, z, rings, n = 12, axis = 2) => ({ m, at: [x, y, z], axis, rings, n, light: axis === 1 ? 2 : 1 }); // flat discs on the wall take one sample
const vase = (x, y, z, s = 1) => round('P', x, y, z, [[0, 0.045], [0.05, 0.085], [0.12, 0.09], [0.19, 0.05], [0.25, 0.028], [0.31, 0.036]].map((q) => q.map((v) => v * s)));
const bowl = (m, x, y, z, r = 0.11) => round(m, x, y, z, [[0, r * 0.4], [r * 0.25, r * 0.8], [r * 0.6, r], [r * 0.6, r * 0.9], [r * 0.3, 0]]);
const lamp = (x0, x1, y0, y1, z0, z1) => b('L', x0, x1, y0, y1, z0, z1);
const Y = 3.56, post = (x, z0, z1, y = Y) => b('D', x - 0.003, x + 0.033, y - 0.008, y + 0.024, z0, z1), posts = (x, z0, z1) => [post(x, z0, z1), b('D', x - 0.003, x + 0.033, WIDE - 0.04, WIDE - 0.012, z0, z1)]; // Y: front edge of the shelves on the far wall
F('wall_0', [b('W', 0.14, 2.08, Y, WIDE - 0.01, 2.33, 2.36), b('W', 0.14, 2.08, Y, WIDE - 0.01, 3.04, 3.07), b('W', 0.14, 0.72, Y, WIDE - 0.01, 1.46, 1.49), b('W', 0.14, 0.72, Y, WIDE - 0.01, 1.76, 1.79), ...[0.14, 0.7, 2.05].flatMap((x) => posts(x, S0, x === 0.7 ? 2.33 : 3.04)), ...picture(0.2, 0.66, 3.07, 3.72, 3.84), ...picture(0.78, 1.25, 3.07, 3.74, 3.84), ...picture(1.62, 1.96, 3.07, 3.52, 3.84), ...picture(0.24, 0.64, 2.36, 2.88, 3.84), ...picture(1.02, 1.42, 2.36, 2.9, 3.84), ...picture(1.56, 1.96, 2.36, 2.88, 3.84), ...picture(1.2, 1.85, S0 + 0.02, 2.2, 3.82), vase(1.44, 3.72, 3.07, 1.2), lamp(0.2, 2.02, 3.86, 3.885, 3.0, 3.03)], 3);
F('wall_1', [b('W', 2.12, 6.26, Y, WIDE - 0.01, 2.33, 2.36), b('W', 2.12, 6.26, Y, WIDE - 0.01, 3.04, 3.07), ...[2.62, 3.38, 4.14].map((x) => b('W', x, x + 0.75, Y + 0.01, WIDE - 0.02, 2.36, 3.04)), ...[2.12, 4.17, 6.23].flatMap((x) => posts(x, S0, 3.04)), ...picture(2.1, 4.24, 4.37, 5.7, WIDE - 0.05, 'U'), ...books(4.98, 5.9, 2.36, 0.42, 3.86, 0.8), ...picture(5.1, 5.44, 3.07, 3.5, 3.84), vase(5.7, 3.72, 3.07, 0.9), round('D', 3.8, 3.76, 3.235, [[-0.03, 0], [-0.03, 0.165], [0.03, 0.165], [0.03, 0]], 20, 1), round('P', 3.8, 3.727, 3.235, [[-0.002, 0], [-0.002, 0.148], [0.002, 0.148]], 20, 1), b('K', 3.794, 3.806, 3.722, 3.7249, 3.235, 3.35), b('K', 3.8, 3.88, 3.722, 3.7249, 3.229, 3.241), lamp(2.3, 6.1, 3.6, 3.625, 2.305, 2.33)], 4);
F('desks', [...table(2.7, 4.185, 1.5, 2.42, S0, 0.74), ...table(4.205, 5.69, 1.5, 2.42, S0, 0.74), ...chair(3.5, 1.32, S0, 1), ...chair(4.87, 1.32, S0, 1), ...chair(3.66, 2.62, S0, -1), ...chair(5.1, 2.62, S0, -1), ...[3.42, 4.8].flatMap((x) => [b('K', x, x + 0.52, 2.0, 2.03, S0 + 0.86, S0 + 1.18), b('D', x + 0.22, x + 0.3, 2.03, 2.05, S0 + 0.74, S0 + 0.95), b('D', x + 0.14, x + 0.38, 1.96, 2.12, S0 + 0.74, S0 + 0.755), b('H', x + 0.06, x + 0.46, 1.68, 1.82, S0 + 0.74, S0 + 0.752)]), b('H', 2.86, 3.16, 1.7, 1.91, S0 + 0.74, S0 + 0.765), round('P', 5.45, 1.75, S0 + 0.74, [[0, 0.035], [0.09, 0.04], [0.09, 0.033], [0.02, 0]], 10), b('H', 4.3, 4.6, 2.1, 2.31, S0 + 0.74, S0 + 0.78), lamp(3.0, 5.4, 1.935, 1.975, 3.18, 3.215), b('K', 2.98, 5.42, 1.925, 1.985, 3.215, 3.26), ...[3.2, 5.2].map((x) => b('D', x, x + 0.008, 1.95, 1.958, 3.26, 6.366))], 6);
F('sofa', [b('D', 6.62, 9.02, 3.2, 3.86, S0 + 0.12, S0 + 0.16), ...legs('D', 6.64, 9, 3.22, 3.84, S0, S0 + 0.12), ...[0, 1, 2].map((i) => b('F', 6.64 + 0.79 * i, 7.42 + 0.79 * i, 3.2, 3.84, S0 + 0.16, S0 + 0.42)), ...[0, 1, 2].map((i) => b('F', 6.65 + 0.79 * i, 7.41 + 0.79 * i, 3.68, 3.86, S0 + 0.42, S0 + 0.74)), b('O', 6.72, 7.1, 3.52, 3.66, S0 + 0.42, S0 + 0.72), b('H', 8.5, 8.88, 3.5, 3.65, S0 + 0.42, S0 + 0.7), ...[0, 1, 2, 3, 4].map((i) => b('W', 6.62 + 0.74 * i, 7.34 + 0.74 * i, Y, WIDE - 0.02, 3.28, 3.58)), lamp(6.7, 10.2, 3.6, 3.625, 3.255, 3.28), b('W', 9.2, 10.3, Y, WIDE - 0.02, 1.68, 2.36), ...[9.2, 10.27].map((x) => post(x, S0, 3.28)), vase(9.5, 3.72, 2.36, 0.9), ...books(9.72, 10.2, 2.36, 0.3, 3.86, 1), b('V', 6.9, 9.4, 1.35, 3.1, S0, S0 + 0.012)], 5);
F('low_table', [...table(7.3, 8.9, 1.72, 2.5, S0 + 0.012, 0.36), vase(8.6, 2.1, S0 + 0.372, 1.1), b('H', 7.6, 7.9, 1.95, 2.17, S0 + 0.372, S0 + 0.41), ...table(9.5, 10.0, 1.3, 1.8, S0, 0.45, 'H')], 8);
const SHELF = [4.28, 4.68, 5.08, 5.48, 5.88];
F('library', [...SHELF.map((z) => b('W', 6.36, 10.36, 3.6, WIDE - 0.01, z - 0.025, z)), b('W', 6.36, 10.36, 3.6, WIDE - 0.01, 6.255, 6.28), ...[6.36, 7.35, 8.35, 9.35, 10.33].map((x) => post(x, S1, 6.28, 3.6)), ...SHELF.flatMap((z, i) => [6.4, 7.39, 8.39, 9.39].flatMap((x, k) => (i === 0 && k === 1 ? [] : books(x, x + 0.94, z, 0.38, 3.87, i === 2 && k === 2 ? 0.45 : 0.93)))), lamp(6.4, 10.32, 3.56, 3.585, 6.285, 6.31)], 7);
F('gallery', [...table(7.4, 8.4, 2.1, 2.75, S1, 0.32), b('H', 7.75, 8.05, 2.3, 2.52, S1 + 0.32, S1 + 0.36), b('O', 7.76, 8.03, 2.31, 2.5, S1 + 0.36, S1 + 0.39), b('F', 7.77, 8.04, 2.3, 2.5, S1 + 0.39, S1 + 0.44), b('F', 6.75, 7.2, 2.15, 2.65, S1, S1 + 0.34), b('F', 8.65, 9.1, 2.15, 2.65, S1, S1 + 0.34), b('V', 6.7, 9.3, 1.7, 3.1, S1, S1 + 0.01), ...[0.02, 1.3, 2.6, 3.5].map((y) => b('D', 6.33, 6.36, y, y + 0.03, S1, S1 + 0.98)), b('D', 6.325, 6.365, 0, 3.56, S1 + 0.98, S1 + 1.01), ...table(9.35, 10.3, 1.1, 1.75, S1, 0.72), ...chair(9.8, 0.92, S1, 1, 'H')], 9);
panes('gallery', [6.345, 6.345, 0, 3.56, S1 + 0.01, S1 + 0.98]);
// garden part: kitchen, two rooms, a bath box on every floor
const bath = (z) => [b('P', 18.95, 18.99, 1.73, WIDE - 0.01, z, z + 2.36), b('P', 18.95, 19.56, 1.7, 1.73, z, z + 2.36), b('D', 18.942, 19.565, 1.692, 1.7, z, z + 0.05), b('D', 18.942, 18.95, 1.7, WIDE - 0.02, z, z + 0.05), b('P', 20.2, END - 0.02, 1.68, 1.71, z, z + 2.36), b('D', 18.95, END - 0.02, 1.66, 1.75, z + 2.36, z + 2.38), b('T', 18.99, END - 0.02, WIDE - 0.02, WIDE - 0.01, z, z + 2.36), b('W', 19.86, 20.94, 3.45, WIDE - 0.02, z + 0.78, z + 0.84), bowl('P', 20.4, 3.67, z + 0.84, 0.19), round('D', 20.4, WIDE - 0.025, z + 1.44, [[-0.006, 0], [-0.006, 0.286], [0.004, 0.286]], 28, 1), round('M', 20.4, WIDE - 0.034, z + 1.44, [[-0.006, 0], [-0.006, 0.27], [0.002, 0.27]], 28, 1), lamp(20.1, 20.7, WIDE - 0.05, WIDE - 0.02, z + 1.76, z + 1.79), b('D', 20.26, 20.28, 1.66, 1.68, z + 0.9, z + 1.2)];
F('baths', [0, G1, G2].map(bath).flat(), 4);
F('kitchen', [b('P', 16.9, 18.9, 3.3, WIDE - 0.01, 0.1, 0.86), b('K', 16.95, 18.9, 3.36, WIDE - 0.01, 0, 0.1), b('A', 16.88, 18.92, 3.27, WIDE - 0.01, 0.86, 0.9), ...[17.4, 17.9, 18.4].map((x) => b('D', x, x + 0.008, 3.294, 3.3, 0.12, 0.84)), b('K', 17.55, 18.1, 3.4, 3.82, 0.9, 0.91), b('D', 18.45, 18.8, 3.45, 3.75, 0.898, 0.905), b('M', 18.6, 18.625, 3.78, 3.8, 0.9, 1.2), b('M', 18.6, 18.625, 3.62, 3.8, 1.18, 1.2), b('W', 16.9, 17.5, 3.56, WIDE - 0.01, 1.62, 2.38), b('W', 18.16, 18.92, 3.56, WIDE - 0.01, 1.62, 2.38), b('D', 17.52, 18.14, 3.4, WIDE - 0.01, 1.66, 1.8), b('D', 17.66, 18, 3.6, WIDE - 0.01, 1.8, 2.38), lamp(16.95, 17.48, 3.6, 3.625, 1.595, 1.62), lamp(18.2, 18.88, 3.6, 3.625, 1.595, 1.62), b('T', 16.9, 18.92, WIDE - 0.012, WIDE - 0.004, 0.9, 1.62), ...[16.42, 16.84].map((x) => post(x, 0, 2.38, 3.5)), ...[0.5, 1.0, 1.5, 2.0].map((z) => b('W', 16.42, 16.87, 3.5, WIDE - 0.01, z, z + 0.025)), ...books(16.47, 16.84, 1.525, 0.3, 3.86, 1), vase(16.62, 3.7, 1.025, 0.8), vase(16.62, 3.7, 0.525, 0.9)], 5);
F('dining', [b('P', 16.78, 17.38, 1.5, 2.95, 0, 0.86), b('A', 16.75, 17.41, 1.47, 2.98, 0.86, 0.9), ...table(15.15, 16.72, 1.45, 2.3, 0, 0.74), ...chair(15.55, 1.24, 0, 1, 'H'), ...chair(16.15, 1.24, 0, 1, 'H'), ...chair(15.55, 2.52, 0, -1, 'H'), ...chair(16.15, 2.52, 0, -1, 'H'), vase(16.35, 1.9, 0.74, 0.9), bowl('P', 15.92, 1.88, 0.74, 0.14), b('K', 15.92, 15.93, 1.88, 1.89, 1.72, 2.38), lamp(15.5, 16.35, 1.86, 1.91, 1.68, 1.72), ...picture(15.2, 15.85, 1.0, 1.9, WIDE - 0.05)], 8);
const bed = (z) => [b('W', 16.88, 17.96, 1.8, 3.86, z + 0.18, z + 0.28), ...legs('D', 16.9, 17.94, 1.82, 3.84, z, z + 0.18), b('H', 16.92, 17.92, 1.84, 3.82, z + 0.28, z + 0.46), b('W', 16.88, 17.96, 3.82, 3.86, z + 0.28, z + 0.85), b('P', 17.08, 17.76, 3.42, 3.76, z + 0.46, z + 0.57)];
const desk = (z, x = 18.02) => [...table(x, 18.9, 3.25, 3.86, z, 0.73), b('W', x, 18.9, 3.6, WIDE - 0.01, z + 1.4, z + 1.425), ...books(x + 0.03, 18.86, z + 1.425, 0.32, 3.86, 0.85), ...chair(18.46, 2.96, z, 1), lamp(x + 0.05, 18.85, 3.62, 3.64, z + 1.378, z + 1.4), b('H', x + 0.2, x + 0.5, 3.4, 3.62, z + 0.73, z + 0.745)];
const niche = (z, x0 = 16.3) => [...[x0, x0 + 0.5].flatMap((x) => posts(x, z, z + 2.36)), ...[0.35, 0.8, 1.25, 1.7].flatMap((dz, i) => [b('W', x0, x0 + 0.53, Y, WIDE - 0.01, z + dz, z + dz + 0.025), ...books(x0 + 0.04, x0 + 0.48, z + dz + 0.025, 0.36, 3.87, i % 2 ? 0.9 : 0.5)])];
F('room_1', [...bed(G1), b('F', 16.9, 17.94, 1.82, 2.9, G1 + 0.46, G1 + 0.485), ...desk(G1), ...niche(G1), ...picture(15.2, 15.95, G1 + 0.95, G1 + 1.95, WIDE - 0.05), b('V', 15.05, 16.75, 1.2, 2.9, G1, G1 + 0.01), ...table(15.45, 16.05, 1.74, 2.4, G1 + 0.01, 0.34), vase(15.72, 2.05, G1 + 0.35, 1.25), lamp(17.0, 17.84, 3.845, 3.865, G1 + 1.14, G1 + 1.17), b('W', 16.96, 17.88, 3.8, WIDE - 0.01, G1 + 1.17, G1 + 1.2)], 6);
F('room_2', [...bed(G2), b('O', 16.9, 17.94, 1.82, 2.7, G2 + 0.46, G2 + 0.485), ...desk(G2), ...niche(G2, 15.0), b('F', 15.4, 16.1, 2.95, 3.65, G2 + 0.1, G2 + 0.42), b('F', 15.4, 16.1, 3.55, 3.72, G2 + 0.42, G2 + 0.8), ...legs('D', 15.42, 16.08, 2.97, 3.63, G2, G2 + 0.1), b('O', 15.1, 16.6, 1.3, 2.9, G2, G2 + 0.01), ...picture(16.2, 16.72, G2 + 1.0, G2 + 1.72, WIDE - 0.05), lamp(17.0, 17.84, 3.845, 3.865, G2 + 1.14, G2 + 1.17), b('W', 16.96, 17.88, 3.8, WIDE - 0.01, G2 + 1.17, G2 + 1.2), ...table(15.3, 15.75, 1.75, 2.2, G2 + 0.01, 0.4, 'H')], 7);
F('garage', [lamp(-1.7, 8.2, 3.6, 3.64, 0.42, 0.455)], 1);

// ---- things that are not boxes; the scene builds their shapes
export const tree = { x: 13.75, y: 2.95, z: -0.04 }, car = { x: 4.75, y: 2.3, z: STREET, flat: 0.93 }, people = [{ x: 1.75, y: 1.5, z: S0, h: 1.68, kind: 0 }, { x: 17.95, y: 2.2, z: 0, h: 1.7, kind: 1 }];
/** the same solids for the light calculation and for the clearance test: [x0, x1, y0, y1, z0, z1] */
export const solid = (q) => (q.rings ? [0, 1, 2].flatMap((k) => { const d = q.rings.map((r) => r[k === q.axis ? 0 : 1]), e = Math.max(...d); return k === q.axis ? [q.at[k] + Math.min(...d), q.at[k] + e] : [q.at[k] - e, q.at[k] + e]; }) : Array.isArray(q) ? q.slice(1) : [0, 1, 2].flatMap((k) => { const r = k === 1 ? q.w / 2 : q.h / 2; return [Math.min(q.p[k], q.q[k]) - (k === 0 ? 0 : r), Math.max(q.p[k], q.q[k]) + (k === 0 ? 0 : r)]; }));
