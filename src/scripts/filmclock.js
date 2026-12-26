// The clock of a live film. The build keeps its own time, so its order, its clearances and its slider stay as they are; a table says how far the build is after so many seconds
// on the screen: [[seconds on the screen, time in the build], ...], both growing, soft at both ends. clock.go(T, dt): where the build stands dt seconds after T.
export function filmClock(keys) {
  const n = keys.length, s = keys.map((k) => k[0]), T = keys.map((k) => k[1]), H = s.slice(1).map((x, i) => x - s[i]), D = H.map((h, i) => (T[i + 1] - T[i]) / h); // a monotone cubic through the pairs: no jump of the speed, no way back
  const M = keys.map((_, i) => { if (!i || i === n - 1) return 0; const a = 2 * H[i] + H[i - 1], b = H[i] + 2 * H[i - 1]; return (a + b) / (a / D[i - 1] + b / D[i]); });
  const at = (x) => { x = Math.min(Math.max(x, s[0]), s[n - 1]); let i = 0; while (i < n - 2 && x >= s[i + 1]) i++; const h = H[i], u = (x - s[i]) / h, u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * T[i] + (u3 - 2 * u2 + u) * h * M[i] + (3 * u2 - 2 * u3) * T[i + 1] + (u3 - u2) * h * M[i + 1]; };
  const when = (t) => { let a = s[0], b = s[n - 1]; for (let k = 0; k < 44; k++) { const m = (a + b) / 2; if (at(m) < t) a = m; else b = m; } return b; };
  return { at, when, go: (t, dt) => Math.max(t, at(when(t) + dt)) };
}
