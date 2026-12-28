// Each printed part is one unbroken bead. It is built once as a closed tube along its path; how far it is printed, how a hanging stretch sinks and how
// the light on it changes while later laps cover it is worked out in the vertex shader. Units: mm, z up, origin at the middle of the part's foot.
import { BufferAttribute, BufferGeometry } from 'three';

// outline of a pressed bead: flat above and below, round at both sides. [side (1 out, -1 in), cos, sin]. The light was computed for a coarse outline, closer together where two beads meet; the bead is drawn with a finer one.
const LIGHT = [-90, -70, -48, -18, 18, 48, 70, 90], FINE = [-90, -76, -61, -44, -27, -9, 9, 27, 44, 61, 76, 90], ring = (A) => [1, -1].flatMap((side) => A.map((d, i) => { const a = (d * Math.PI) / 180, q = Math.max(0, LIGHT.findIndex((x) => x >= d) - 1), at = side > 0 ? q : q + LIGHT.length; return [side, side * Math.cos(a), side * Math.sin(a), at, at + 1, (d - LIGHT[q]) / (LIGHT[q + 1] - LIGHT[q])]; }));
const COARSE = ring(LIGHT), ROUND = ring(FINE);
const SEEN = FINE.map((d) => Math.cos((d * Math.PI) / 180)), WHOLE = SEEN.reduce((a, b) => a + b); // how much of one side of a bead each of its points stands for, seen from the side
export const M = COARSE.length; // points of the coarse outline
export const LEVELS = [0.9, 1.25, 2.25, 4, 8]; // the light was computed for these ages of a bead (laps printed since), and for the finished part

/** arrays of one print from the path file, with the frame of the bead at every sample: B sideways (outwards), U up from the layer below */
export function strandPath(D, head, name) {
  const g = (k) => D[`${name}.${k}`], u = g('u')[0], n = u.length, C = g('c'), X = g('x'), a = g('a')[0], r = g('r')[0], drop = g('drop')?.[0] ?? new Float32Array(n), tilt = g('tilt')?.[0] ?? new Float32Array(n), s = new Float32Array(n), B = new Float32Array(n * 3), U = new Float32Array(n * 3);
  { let i = 1; while (u[i] < 1 - 1e-4) i++; C[2][i] = C[2][i - 1]; a[i] = a[i - 1]; r[i] = r[i - 1]; } // the first lap ends where it began; the thin beginning of the second one lies on it
  for (let i = 0; i < n; i++) {
    const p = Math.max(0, i - 1), q = Math.min(n - 1, i + 1), T = C.map((c) => c[q] - c[p]), l = Math.hypot(...T); if (i) s[i] = s[i - 1] + Math.hypot(C[0][i] - C[0][p], C[1][i] - C[1][p], C[2][i] - C[2][p]);
    const th = head.start + 2 * Math.PI * u[i], st = Math.sin(tilt[i]), A = [st * Math.cos(th), st * Math.sin(th), Math.cos(tilt[i])], [x, y, z] = T.map((v) => v / l), d = A[0] * x + A[1] * y + A[2] * z, v = [A[0] - d * x, A[1] - d * y, A[2] - d * z], m = Math.hypot(...v), [a0, a1, a2] = v.map((k) => k / m);
    U.set([a0, a1, a2], i * 3); B.set([y * a2 - z * a1, z * a0 - x * a2, x * a1 - y * a0], i * 3);
  }
  return { name, n, u, s, C, X, a, r, drop, tilt, B, U, q: g('q'), ...head.modes[name] };
}

/** every: take every so many samples; light: { data: Uint8Array (rings, M, 12), step } computed ahead, one ring for every `step` samples; without it the outline is the coarse one. Run in slices (../slices.js) */
export function* strandGeometry(p, { every = 1, light = null } = {}) {
  const at = light ? [0] : []; for (let i = 0; i < p.n - 1; i += every) at.push(i); at.push(p.n - 1);
  const outline = light ? ROUND : COARSE, m = outline.length, n = at.length, pos = new Float32Array(n * m * 3), off = new Float32Array(n * m * 3), nor = new Int8Array(n * m * 4), run = new Float32Array(n * m * 3), idx = new Uint32Array((n - 1) * m * 6), [lit, far] = [0, 1].map(() => light && [0, 1, 2].map(() => new Uint8Array(n * m * 4))), wall = new Int8Array(n * m * 4); let e = 0;
  const last = light && light.data.length / (M * 12) - 1;
  for (let k = 0; k < n; k++) {
    if (!(k % 256)) yield; const i = at[k], a = p.a[i], r = p.r[i], cap = k ? 1 : light ? 0 : 0.05, w = light && Math.min(last, i / light.step), i0 = light && Math.min(last - 1, Math.floor(w)), f = light && (i === p.n - 1 ? 1 : w - i0);
    outline.forEach(([side, c, s, j0, j1, g], j) => {
      const v = k * m + j, x = (side * a + r * c) * cap, y = r * s * 1.03 * cap;
      for (let d = 0; d < 3; d++) { const b = p.B[i * 3 + d], h = p.U[i * 3 + d]; pos[v * 3 + d] = p.C[d][i]; off[v * 3 + d] = b * x + h * y; nor[v * 4 + d] = 127 * (b * c + h * s); wall[v * 4 + d] = 127 * b * side; }
      run[v * 3] = p.s[i]; run[v * 3 + 1] = p.u[i]; run[v * 3 + 2] = p.drop[i];
      if (light) for (let q = 0; q < 12; q++) { const L = (i, o) => light.data[(i * M + o) * 12 + q], A = L(i0, j0) * (1 - g) + L(i0, j1) * g, Z = L(i0 + 1, j0) * (1 - g) + L(i0 + 1, j1) * g; lit[q >> 2][v * 4 + (q & 3)] = A + (Z - A) * f; }
      if (k) { const l = (j + 1) % m, o = (k - 1) * m, h = k * m; idx.set([o + j, h + j, o + l, o + l, h + j, h + l], e); e += 6; }
    });
    if (light) for (let q = 0; q < 24; q++) { const b = q >> 3, c = q & 3, v = (k * m + ((q >> 2) & 1) * SEEN.length) * 4 + c; let a = 0; SEEN.forEach((w, j) => { a += (w * lit[b][v + j * 4]) / WHOLE; }); SEEN.forEach((w, j) => { far[b][v + j * 4] = a; }); }
  }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(pos, 3)); g.setAttribute('aOff', new BufferAttribute(off, 3)); g.setAttribute('normal', new BufferAttribute(nor, 4, true)); g.setAttribute('aRun', new BufferAttribute(run, 3)); g.setIndex(new BufferAttribute(idx, 1));
  if (light) { lit.forEach((b, k) => g.setAttribute(`aLit${k}`, new BufferAttribute(b, 4, true))); far.forEach((b, k) => g.setAttribute(`aFar${k}`, new BufferAttribute(b, 4, true))); g.setAttribute('aWall', new BufferAttribute(wall, 4, true)); } // seen from far, a bead is thinner than a pixel: there its two sides are smooth walls with the mean light
  Object.assign(g.userData, { rings: at, m }); return g;
}

/** Where a plane through the axis of the part cuts the bead, taken from the drawn tube itself. [ex, ey]: direction of the plane.
 *  -> one entry for each cut end: lap u, middle of the bead and outline, both as [mm from the axis, height] in the plane */
export function cutEnds(p, g, [ex, ey]) {
  const { m, rings } = g.userData, pos = g.attributes.position.array, off = g.attributes.aOff.array, ends = [];
  const point = (k, j, f = 1) => { const v = (k * m + j) * 3; return [0, 1, 2].map((d) => pos[v + d] + f * off[v + d]); };
  const cross = (A, Z) => { const [a, z] = [A, Z].map(([x, y]) => x * ey - y * ex); if (a > 0 === z > 0) return null; const w = a / (a - z), [r0, r1] = [A, Z].map(([x, y]) => x * ex + y * ey); return [r0 + (r1 - r0) * w, A[2] + (Z[2] - A[2]) * w, w]; };
  for (let k = 1; k < rings.length; k++) {
    const c = cross(point(k - 1, 0, 0), point(k, 0, 0)); if (!c) continue; const line = [];
    for (let j = 0; j < m; j++) for (const o of [0, 1, -1, 2, -2, 3, -3, 4, -4]) { const q = k + o, e = q > 0 && q < rings.length && cross(point(q - 1, j), point(q, j)); if (e && e[0] > 0 === c[0] > 0) { line.push([e[0], e[1]]); break; } } // the bead may cross the plane at a slant: its sides then cross it a few rings earlier or later
    const [u0, u1] = [k - 1, k].map((q) => p.u[rings[q]]), z = line.map((q) => q[1]); if (line.length === m && Math.max(...z) - Math.min(...z) > 1) ends.push({ u: u0 + (u1 - u0) * c[2], mid: [c[0], c[1]], line });
  }
  return ends;
}

/** the cut ends as flat faces in the plane: gold with a dark outline `rim` mm wide, so that single beads are seen where they lie on each other */
export function endFaces(ends, [ex, ey], rim, colors) {
  const at = [], tint = [], mean = (l) => [0, 1].map((d) => l.reduce((s, q) => s + q[d], 0) / l.length);
  const face = (l, color, front) => { const c = mean(l); l.forEach((q, i) => [c, q, l[(i + 1) % l.length]].forEach(([r, z]) => { at.push(ex * r + ey * front, ey * r - ex * front, z); tint.push(...color); })); };
  const inner = (l) => { const c = mean(l), n = l.length; return l.map((q, i) => { const a = l[(i + n - 1) % n], b = l[(i + 1) % n], s = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, v = [(b[1] - a[1]) / s, (a[0] - b[0]) / s], w = v[0] * (q[0] - c[0]) + v[1] * (q[1] - c[1]) < 0 ? -rim : rim; return [q[0] - v[0] * w, q[1] - v[1] * w]; }); };
  for (const { line } of ends) { face(line, colors[1], 0.03); face(inner(line), colors[0], 0.06); }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3)); g.setAttribute('color', new BufferAttribute(new Float32Array(tint), 3)); return g;
}
