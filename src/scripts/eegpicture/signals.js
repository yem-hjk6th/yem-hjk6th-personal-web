// 62 electrodes on a head and three band strengths for each, all synthetic: smooth over the head and over time, and periodic in time, so the picture can run without a seam.
export const E = 62, T = 256;
const ROWS = 'FP1 FPZ FP2 AF3 AF4 F7 F5 F3 F1 FZ F2 F4 F6 F8 FT7 FC5 FC3 FC1 FCZ FC2 FC4 FC6 FT8 T7 C5 C3 C1 CZ C2 C4 C6 T8 TP7 CP5 CP3 CP1 CPZ CP2 CP4 CP6 TP8 P7 P5 P3 P1 PZ P2 P4 P6 P8 PO7 PO5 PO3 POZ PO4 PO6 PO8 CB1 O1 OZ O2 CB2'.split(' ');
const D = Math.PI / 180, MID = { FP: 72, AF: 54, F: 36, FC: 18, C: 0, CP: -18, P: -36, PO: -54, O: -72 }, RING = { FP: 18, AF: 36, F: 54, FC: 72, C: 90, CP: 108, P: 126, PO: 144, O: 162 };
const dir = (polar, az) => [Math.sin(polar) * Math.sin(az), Math.sin(polar) * Math.cos(az), Math.cos(polar)]; // x right, y front, z up; az from the front, positive to the right
/** unit directions from the middle of the head, by the 10-20 system: a row runs from the midline to the ring on a great circle */
export const PLACES = ROWS.map((name) => {
  if (name.startsWith('CB')) return dir(88 * D, (name === 'CB1' ? -153 : 153) * D);
  const [, row0, tail] = name.match(/^([A-Z]+?)(Z|\d)$/), row = { T: 'C', FT: 'FC', TP: 'CP' }[row0] ?? row0, m = MID[row] * D, mid = [0, Math.sin(m), Math.cos(m)]; if (tail === 'Z') return mid;
  const k = +tail, side = k % 2 ? -1 : 1, ring = dir(72 * D, side * RING[row] * D); if (row === 'FP' || row === 'O') return ring; const u = row === 'AF' || row === 'PO' ? { 1: 0.5, 2: 0.75, 3: 1 }[row === 'AF' ? 1 : Math.ceil(k / 2) - 1] : Math.ceil(k / 2) / 4;
  const c = mid[0] * ring[0] + mid[1] * ring[1] + mid[2] * ring[2], a = Math.acos(c), s = Math.sin(a), p = Math.sin((1 - u) * a) / s, q = Math.sin(u * a) / s; return [0, 1, 2].map((i) => mid[i] * p + ring[i] * q);
});
/** strength of the bands, 0..255: three bytes and one spare per place in time, row by row; made in slices (../slices.js) */
export function* bands(seed = 11) {
  let s = seed; const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }, wave = (low, high) => { const P = Array.from({ length: high - low + 1 }, (_, i) => [low + i, rnd() * 6.283, (0.5 + rnd()) / Math.sqrt(low + i)]), n = Math.sqrt(P.reduce((a, p) => a + p[2] ** 2 / 2, 0)); return (t) => P.reduce((a, [f, ph, w]) => a + w * Math.sin((t / T) * 6.283 * f + ph), 0) / n; };
  const out = new Uint8Array(E * T * 4);
  for (let b = 0; b < 3; b++) {
    const modes = Array.from({ length: 5 }, () => { const v = [rnd() - 0.5, rnd() - 0.5, rnd() - 0.5], n = Math.hypot(...v); return { v: v.map((x) => (x / n) * (1.6 + rnd() * 1.6)), ph: rnd() * 6.283, f: wave(1 + b, 6 + b * 4) }; }), bias = [(p) => 0.35 * p[1], (p) => -0.6 * p[1], (p) => 0.35 * Math.abs(p[0]) - 0.1][b]; // slow waves rather at the front, alpha at the back, fast ones at the sides
    for (const [e, p] of PLACES.entries()) { yield; const own = wave(3 + b * 3, 16 + b * 10), w = modes.map((m) => Math.sin(m.v[0] * p[0] + m.v[1] * p[1] + m.v[2] * p[2] + m.ph)); for (let t = 0; t < T; t++) { let a = 0; for (let m = 0; m < 5; m++) a += w[m] * modes[m].f(t); a = 0.36 + bias(p) * 0.45 + a * 0.2 + own(t) * 0.085; out[(e * T + t) * 4 + b] = Math.round(255 * Math.min(1, Math.max(0, a)) ** 1.25); } }
  }
  for (let i = 3; i < out.length; i += 4) out[i] = 255; return out;
}
