// The two loops of the sound figures, computed at 22,050 samples per second. Loop gain, loop lengths and onsets of the string are those of the
// course example (read off the page's own recording: 219, 261, 332, 437, 332 and 390 Hz, gain 0.996); delays and gains of the four combs are those of the homework.
export const FS = 22050, G = 0.996, NOTES = [[0, 100], [0.42, 84], [0.84, 66], [1.26, 50], [1.68, 66], [2.1, 56]], COMBS = [[90, 0.8], [100, 0.75], [110, 0.73], [120, 0.77]], MIX = 0.2349;
export const delay = (ms) => Math.floor((ms * FS) / 1000); // samples
export const pitch = (N) => FS / (N + 0.5); // the mean of two neighbors adds half a sample to every round

/** one string: bursts of N random values (mean 0) at the given samples, then y[n] = x[n] + g (y[n - N] + y[n - N - 1]) / 2 */
export function string(N, g, starts, length, seed = 11) {
  const y = new Float32Array(length); let s = seed; const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 2147483648 - 1; };
  for (const a of starts) { for (let i = 0; i < 8; i++) rnd(); const b = Array.from({ length: N }, rnd), m = b.reduce((u, v) => u + v, 0) / N; for (let i = 0; i < N && a + i < length; i++) y[a + i] += b[i] - m; }
  for (let n = N; n < length; n++) y[n] += (g / 2) * (y[n - N] + (n > N ? y[n - N - 1] : 0));
  return y;
}
/** a feedback comb: v[n] = x[n] + g v[n - D] */
export function comb(x, D, g) { const v = Float32Array.from(x); for (let n = D; n < v.length; n++) v[n] += g * v[n - D]; return v; }
/** the largest absolute value of every piece of `w` samples */
export function peaks(x, w) { const out = new Float32Array(Math.ceil(x.length / w)); for (let i = 0; i < x.length; i++) { const k = Math.floor(i / w), a = Math.abs(x[i]); if (a > out[k]) out[k] = a; } return out; }
/** scaled to a largest value of 1, with a soft end */
export function finish(x, tail = 0.25) { let p = 0; for (const v of x) p = Math.max(p, Math.abs(v)); const n = Math.round(tail * FS), out = new Float32Array(x.length); for (let i = 0; i < x.length; i++) out[i] = (x[i] / (p || 1)) * Math.min(1, (x.length - 1 - i) / n); return out; }
/** strength of harmonic 1 (the pitch itself), 2, ... of a string around sample n: a Hann window over four rounds; none above half the sample rate */
export function overtones(y, n, N, out) {
  const P = N + 0.5, M = Math.round(4 * P), a = Math.max(0, Math.min(y.length, Math.max(n, M)) - M);
  for (let k = 0; k < out.length; k++) { if (2 * (k + 1) > P) { out[k] = 0; continue; } const w = (2 * Math.PI * (k + 1)) / P, c = 2 * Math.cos(w); let u = 0, v = 0; for (let i = 0; i < M; i++) { const t = y[a + i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / M)) + c * u - v; v = u; u = t; } out[k] = (Math.sqrt(Math.max(0, u * u + v * v - c * u * v)) * 4) / M; }
  return out;
}
