// One closed line through all points: always on to the nearest free point, then 2-opt: two strands change partners whenever that makes the line shorter.
// Only numbers here, no drawing. Run on the 550 points of the project it ends, strand for strand, on the route that was stored in March 2025.
export const away = (P, a, b) => Math.hypot(P[2 * a] - P[2 * b], P[2 * a + 1] - P[2 * b + 1]);

export function nearestLine(P) {
  const n = P.length / 2, free = new Uint8Array(n).fill(1), t = [0]; free[0] = 0;
  while (t.length < n) { const a = t[t.length - 1]; let best = -1, far = Infinity; for (let b = 0; b < n; b++) if (free[b]) { const d = away(P, a, b); if (d < far) { far = d; best = b; } } free[best] = 0; t.push(best); }
  return t;
}

/** changes the order t in place; move(a, b, c, d) for every change: the strands a-b and c-d become a-c and b-d */
export function twoOpt(P, t, move, rounds = 60) {
  const n = t.length; let on = true;
  while (on && rounds-- > 0) {
    on = false;
    for (let i = 1; i < n - 1; i++) for (let j = i + 1; j < n; j++) {
      const a = t[i - 1], b = t[i], c = t[j], d = t[(j + 1) % n]; if (a === d) continue;
      if (away(P, a, c) + away(P, b, d) < away(P, a, b) + away(P, c, d) - 1e-9) { for (let u = i, v = j; u < v; u++, v--) { const q = t[u]; t[u] = t[v]; t[v] = q; } on = true; move(a, b, c, d); }
    }
  }
  return t;
}

const side = (P, a, b, c) => (P[2 * b] - P[2 * a]) * (P[2 * c + 1] - P[2 * a + 1]) - (P[2 * b + 1] - P[2 * a + 1]) * (P[2 * c] - P[2 * a]);
export const crosses = (P, a, b, c, d) => a !== c && a !== d && b !== c && b !== d && side(P, a, b, c) * side(P, a, b, d) < 0 && side(P, c, d, a) * side(P, c, d, b) < 0;
/** where the lines a-b and c-d meet: [x, y, inside both strands] */
export function meet(P, a, b, c, d) {
  const ax = P[2 * a], ay = P[2 * a + 1], ux = P[2 * b] - ax, uy = P[2 * b + 1] - ay, vx = P[2 * d] - P[2 * c], vy = P[2 * d + 1] - P[2 * c + 1], q = ux * vy - uy * vx; if (Math.abs(q) < 1e-9) return null;
  const s = ((P[2 * c] - ax) * vy - (P[2 * c + 1] - ay) * vx) / q, r = ((P[2 * c] - ax) * uy - (P[2 * c + 1] - ay) * ux) / q; return [ax + s * ux, ay + s * uy, s > 0 && s < 1 && r > 0 && r < 1];
}

export const lengthOf = (P, t) => t.reduce((s, a, i) => s + away(P, a, t[(i + 1) % t.length]), 0);
