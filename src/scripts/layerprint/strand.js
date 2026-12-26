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

/** every: take every so many samples; light: { data: Uint8Array (rings, M, 12), step } computed ahead, one ring for every `step` samples; without it the outline is the coarse one */
export function strandGeometry(p, { every = 1, light = null } = {}) {
  const at = light ? [0] : []; for (let i = 0; i < p.n - 1; i += every) at.push(i); at.push(p.n - 1);
  const outline = light ? ROUND : COARSE, m = outline.length, n = at.length, pos = new Float32Array(n * m * 3), off = new Float32Array(n * m * 3), nor = new Int8Array(n * m * 4), run = new Float32Array(n * m * 3), idx = new Uint32Array((n - 1) * m * 6), [lit, far] = [0, 1].map(() => light && [0, 1, 2].map(() => new Uint8Array(n * m * 4))), wall = new Int8Array(n * m * 4); let e = 0;
  const last = light && light.data.length / (M * 12) - 1;
  at.forEach((i, k) => {
    const a = p.a[i], r = p.r[i], cap = k ? 1 : light ? 0 : 0.05, w = light && Math.min(last, i / light.step), i0 = light && Math.min(last - 1, Math.floor(w)), f = light && (i === p.n - 1 ? 1 : w - i0);
    outline.forEach(([side, c, s, j0, j1, g], j) => {
      const v = k * m + j, x = (side * a + r * c) * cap, y = r * s * 1.03 * cap;
      for (let d = 0; d < 3; d++) { const b = p.B[i * 3 + d], h = p.U[i * 3 + d]; pos[v * 3 + d] = p.C[d][i]; off[v * 3 + d] = b * x + h * y; nor[v * 4 + d] = 127 * (b * c + h * s); wall[v * 4 + d] = 127 * b * side; }
      run[v * 3] = p.s[i]; run[v * 3 + 1] = p.u[i]; run[v * 3 + 2] = p.drop[i];
      if (light) for (let q = 0; q < 12; q++) { const L = (i, o) => light.data[(i * M + o) * 12 + q], A = L(i0, j0) * (1 - g) + L(i0, j1) * g, Z = L(i0 + 1, j0) * (1 - g) + L(i0 + 1, j1) * g; lit[q >> 2][v * 4 + (q & 3)] = A + (Z - A) * f; }
      if (k) { const l = (j + 1) % m, o = (k - 1) * m, h = k * m; idx.set([o + j, h + j, o + l, o + l, h + j, h + l], e); e += 6; }
    });
    if (light) for (let q = 0; q < 24; q++) { const b = q >> 3, c = q & 3, v = (k * m + ((q >> 2) & 1) * SEEN.length) * 4 + c; let a = 0; SEEN.forEach((w, j) => { a += (w * lit[b][v + j * 4]) / WHOLE; }); SEEN.forEach((w, j) => { far[b][v + j * 4] = a; }); }
  });
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(pos, 3)); g.setAttribute('aOff', new BufferAttribute(off, 3)); g.setAttribute('normal', new BufferAttribute(nor, 4, true)); g.setAttribute('aRun', new BufferAttribute(run, 3)); g.setIndex(new BufferAttribute(idx, 1));
  if (light) { lit.forEach((b, k) => g.setAttribute(`aLit${k}`, new BufferAttribute(b, 4, true))); far.forEach((b, k) => g.setAttribute(`aFar${k}`, new BufferAttribute(b, 4, true))); g.setAttribute('aWall', new BufferAttribute(wall, 4, true)); } // seen from far, a bead is thinner than a pixel: there its two sides are smooth walls with the mean light
  Object.assign(g.userData, { rings: at, m }); return g;
}
