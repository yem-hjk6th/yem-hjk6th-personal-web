// The closed path that the nozzle follows: a square with round corners, driven clockwise. Units: mm, angles in radians.
export const HALF = 92, ROUND = 34, Q = Math.PI / 2;
const RUN = 2 * (HALF - ROUND), ARC = Q * ROUND;
export const LOOP = 4 * (RUN + ARC); // length of one round
const SECTOR = Math.PI / 4 + 1e-9; // each camera pair covers a quarter turn: 45 degrees to either side
/** directions in which the camera pairs look back, for the four steps */
export const PAIRS = [[0], [0, 2 * Q], [0, 2 * Q], [0, Q, 2 * Q, 3 * Q]];

/** point at arc length s: x, y, the direction of travel and the direction in which the fresh bead lies */
export function at(s) {
  s = ((s % LOOP) + LOOP) % LOOP; const k = Math.floor(s / (RUN + ARC)); let u = s - k * (RUN + ARC), x, y, h; const c = HALF - ROUND;
  if (u < RUN) { x = c - u; y = -HALF; h = Math.PI; } else { const a = (u - RUN) / ROUND; x = -c - ROUND * Math.sin(a); y = -c - ROUND * Math.cos(a); h = Math.PI - a; }
  for (let i = 0; i < k; i++) { [x, y] = [y, -x]; h -= Q; } // the other three sides: the same, turned
  return { x, y, travel: h, trail: h + Math.PI };
}
export const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
/** which pair (index into the list of its directions) has the fresh bead in its quarter; -1: none */
export function sees(pairs, trail) { let best = -1, d = SECTOR; pairs.forEach((p, i) => { const e = Math.abs(wrap(trail - p)); if (e <= d) { d = e; best = i; } }); return best; }
/** share of the path on which one of the pairs has the fresh bead in its quarter */
export function share(pairs, n = 7200) { let k = 0; for (let i = 0; i < n; i++) if (sees(pairs, at(((i + 0.5) / n) * LOOP).trail) >= 0) k++; return k / n; }
/** stations for a mesh or a drawing: dense in the bends */
export function stations() { const out = []; for (let k = 0; k < 4; k++) { const o = k * (RUN + ARC); for (let i = 0; i < 12; i++) out.push(o + (RUN * i) / 12); for (let i = 0; i < 22; i++) out.push(o + RUN + (ARC * i) / 22); } out.push(LOOP); return out; }
/** the loop as an SVG path (y down) and the stretches [start, length] on which a pair sees the fresh bead */
export const OUTLINE = (() => { const h = HALF, c = HALF - ROUND, a = `A${ROUND} ${ROUND} 0 0 1`; return `M${c} ${h}H${-c}${a} ${-h} ${c}V${-c}${a} ${-c} ${-h}H${c}${a} ${h} ${-c}V${c}${a} ${c} ${h}Z`; })();
export function seen(pairs, n = 7200) {
  const on = Array.from({ length: n }, (_, i) => sees(pairs, at(((i + 0.5) / n) * LOOP).trail) >= 0), out = []; if (on.every(Boolean)) return [[0, LOOP]];
  for (let i = 0; i < n; i++) if (on[i] && !on[(i + n - 1) % n]) { let k = 0; while (on[(i + k) % n]) k++; out.push([(i / n) * LOOP, (k / n) * LOOP]); } return out;
}
