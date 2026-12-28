import { clamp } from '../printcell/pack.js';
/** Values through keys [time, a, b, ...]: a monotone cubic, so nothing overshoots and nothing kinks. (time, out) -> out */
export const track = (keys) => {
  const t = keys.map((k) => k[0]), n = keys.length, d = keys[0].length - 1, H = t.slice(1).map((x, i) => x - t[i]), S = H.map((h, i) => Array.from({ length: d }, (_, c) => (keys[i + 1][c + 1] - keys[i][c + 1]) / h));
  const M = keys.map((_, i) => Array.from({ length: d }, (_, c) => { if (!i || i === n - 1) return 0; const a = S[i - 1][c], b = S[i][c]; if (a * b <= 0) return 0; const w1 = 2 * H[i] + H[i - 1], w2 = H[i] + 2 * H[i - 1]; return (w1 + w2) / (w1 / a + w2 / b); }));
  return (x, out) => { x = clamp(x, t[0], t[n - 1]); let i = 0; while (i < n - 2 && x >= t[i + 1]) i++; const h = H[i], u = (x - t[i]) / h, u2 = u * u, u3 = u2 * u; for (let c = 0; c < d; c++) out[c] = (2 * u3 - 3 * u2 + 1) * keys[i][c + 1] + (u3 - 2 * u2 + u) * h * M[i][c] + (3 * u2 - 2 * u3) * keys[i + 1][c + 1] + (u3 - u2) * h * M[i + 1][c]; return out; };
};
