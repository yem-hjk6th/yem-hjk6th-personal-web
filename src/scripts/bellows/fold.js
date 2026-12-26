// Tachi-Miura polyhedron, rigid folding in closed form. Lengths in mm, angles in radians.
// Flat sheet: u across, v along the tube axis. Folded sheet: x across, y outward, z along the axis; its wide rows lie at y = 0.
// fold = angle between each strip and the axis (delta in the paper): 0 is flat, base width = base * cos(fold).
const RAD = Math.PI / 180;
export const UNIT = { theta: 56 * RAD, m: 37.1, l: 30.9, d: 35, strips: 8, base: 210 }; // model D; d = 210 mm / 6 strips between the outer creases on the mat
const { theta, m, l, d, strips: N } = UNIT, c = d / Math.tan(theta), A1 = l + c / 2, A0 = l - c / 2, HALF = l + m + c / 2;

/** measures of the folded sheet at one fold angle */
export function measures(fold) {
  const s = Math.sin(fold), h = d * Math.cos(fold), q = d * s, wall = 2 * Math.atan(Math.tan(theta) * s), dx = m * Math.cos(wall), drop = m * Math.sin(wall); // wall: angle of the side walls, 90 degrees = upright
  return { h, q, wall, dx, drop, side: A1 + dx, height: 2 * drop + q, length: N * h, base: UNIT.base * Math.cos(fold) };
}

// rows of vertices across the sheet: [u, x and y as multiples: x = a + b*dx, y = e*q - f*drop]
const WIDE = [[-HALF, -A1, -1, 0, 1], [-A1, -A1, 0, 0, 0], [A1, A1, 0, 0, 0], [HALF, A1, 1, 0, 1]];
const NARROW = [[-HALF, -A1, -1, 1, 1], [-A0 - m, -A0, -1, 1, 1], [-A0, -A0, 0, 1, 0], [A0, A0, 0, 1, 0], [A0 + m, A0, 1, 1, 1], [HALF, A1, 1, 1, 1]];

/** one sheet: vertices, facets with their creases. phase 0: the first row is wide; phase 1: it is narrow (the other sheet) */
export function sheet(phase) {
  const verts = [], rows = [], facets = [];
  for (let k = 0; k <= N; k++) { const R = (k + phase) % 2 ? NARROW : WIDE; rows.push(R.map((p) => verts.push({ k, p, u: p[0], v: k * d }) - 1)); }
  // crease codes seen from outside: 1 main, 2 oblique; + mountain, - valley, 0 sheet edge
  for (let k = 0; k < N; k++) {
    const up = (k + phase) % 2 === 0, W = rows[up ? k : k + 1], S = rows[up ? k + 1 : k], wAt = up ? k : k + 1, sAt = up ? k + 1 : k, main = (row, code) => (row === 0 || row === N ? 0 : code);
    const add = (kind, v, e) => { const [a, b, g] = v.map((i) => verts[i]), turn = (b.u - a.u) * (g.v - a.v) - (b.v - a.v) * (g.u - a.u); // outside = +y
      if (turn > 0) { v = [...v].reverse(); e = [...e.slice(0, -1).reverse(), e[e.length - 1]]; } facets.push({ kind, k, v, e }); };
    add('A', [W[1], W[2], S[3], S[2]], [main(wAt, -1), 2, main(sAt, 1), 2]);
    add('B', [W[2], W[3], S[4], S[3]], [main(wAt, 1), -2, main(sAt, -1), 2]);
    add('B', [W[0], W[1], S[2], S[1]], [main(wAt, 1), 2, main(sAt, -1), -2]);
    add('C', [W[3], S[5], S[4]], [0, main(sAt, 1), -2]);
    add('C', [S[0], W[0], S[1]], [0, -2, main(sAt, 1)]);
  }
  return { verts, facets };
}

/** folded positions of a sheet's vertices, xyz triples */
export function fold(S, M, out = new Float64Array(S.verts.length * 3)) {
  S.verts.forEach(({ k, p }, i) => { out[3 * i] = p[1] + p[2] * M.dx; out[3 * i + 1] = p[3] * M.q - p[4] * M.drop; out[3 * i + 2] = k * M.h; });
  return out;
}
