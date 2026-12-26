// What stands in the way: a city block or a tree between the eye and the station, or right in front of the eye, fades out and comes back when the way is
// clear. Every block and tree is there or not, with a margin between the two rules, so that nothing trembles at the limit; the change takes a moment.
import { AX, BLOCKS, C, clamp, D0, D1, grow, lerp, soft, X0, X1 } from './model.js';
import { CITY } from './data.js';
import { TREES } from './site.js';

const NEAR = [45, 60], MARGIN = [3, 9], OUT = 0.4, BACK = 0.65; // m: gone when the eye is closer than / there again beyond; room around a line of sight; s
/** points all over the station: feet, creases, seams and roof edges of the two halves, corners of the low blocks */
const SEEN = []; for (let x = -136; x <= 100; x += 29.5) for (const s of [-1, 1]) for (const [d, z] of [[C.g(x), 1.5], [C.d2(x), C.z2(x)], [D1, C.z1(x)], [D0, C.z0(x)]]) SEEN.push([x, AX + s * d, z]);
const around = (cs, fn, room) => cs.forEach((a, i) => { const b = cs[(i + 1) % cs.length], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / room); for (let k = 0; k < n; k++) fn(lerp(a[0], b[0], k / n), lerp(a[1], b[1], k / n)); });
for (const { h, cs } of BLOCKS) around(cs, (x, y) => SEEN.push([x, y, 1.5], [x, y, h]), 30);
const HOUSES = [[X0, X1, AX - 33, AX + 33], ...BLOCKS.map(({ cs }) => [0, 1].flatMap((k) => { const v = cs.map((c) => c[k]); return [Math.min(...v), Math.max(...v)]; }))];

const LOTS = CITY.map(([h, , p]) => { const cs = []; for (let i = 0; i < p.length; i += 2) cs.push([p[i], p[i + 1]]); const mid = [0, 1].map((k) => cs.reduce((s, c) => s + c[k], 0) / cs.length); return { h, cs, mid, r: Math.max(...cs.map((c) => Math.hypot(c[0] - mid[0], c[1] - mid[1]))), wide: MARGIN.map((m) => grow(cs, m)) }; });
const within = (cs, x, y) => { let on = false; cs.forEach((a, i) => { const b = cs[(i + 1) % cs.length]; if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) on = !on; }); return on; };
/** a tower that stands in a lower block goes with it */
const ROOT = LOTS.map((a, i) => LOTS.findIndex((b, j) => j !== i && b.h < a.h && within(b.cs, ...a.mid)));

function away(cs, x, y) { let d = 1e9; cs.forEach((a, i) => { const b = cs[(i + 1) % cs.length], u = b[0] - a[0], v = b[1] - a[1], t = clamp(((x - a[0]) * u + (y - a[1]) * v) / (u * u + v * v)); d = Math.min(d, Math.hypot(x - a[0] - u * t, y - a[1] - v * t)); }); return within(cs, x, y) ? 0 : d; }
/** does a line from the eye to the station run through the block? */
function between(cs, h, e) {
  const n = cs.length, start = within(cs, e.x, e.y); for (const m of SEEN) {
    const dx = m[0] - e.x, dy = m[1] - e.y; let from = start ? 0 : 2, to = start ? 0 : -1;
    for (let i = 0; i < n; i++) { const a = cs[i], b = cs[i + 1 === n ? 0 : i + 1], u = b[0] - a[0], v = b[1] - a[1], c = dx * v - dy * u; if (c > -1e-9 && c < 1e-9) continue; const x = a[0] - e.x, y = a[1] - e.y, t = (x * v - y * u) / c, w = (x * dy - y * dx) / c; if (w < 0 || w > 1 || t < 0 || t > 1) continue; if (t < from) from = t; if (t > to) to = t; }
    if (to >= 0 && e.z + (m[2] - e.z) * (e.z > m[2] ? to : from) < h) return true;
  } return false;
}
function block({ h, cs, mid, r, wide }, e, far, k, sight) { // k: 0 rule for a block that is there, 1 for one that is gone
  const d = Math.hypot(mid[0] - e.x, mid[1] - e.y); if (d - r < NEAR[k] && Math.hypot(away(cs, e.x, e.y), Math.max(0, e.z - h)) < NEAR[k]) return true;
  const m = MARGIN[k], end = d + r + 2 * m; if (!sight || d - r - 2 * m > far[1] || (end < far[0] && e.z * (1 - end / far[0]) > h + m)) return false; return between(wide[k], h + m * 0.7, e); // most blocks lie far below every line of sight
}
function tree([x, y, h], e, k, sight) { // the trees of the forecourt stand in front of the station and stay; those near the eye go when they cover more than its foot
  const u = x - e.x, v = y - e.y, d = Math.hypot(u, v); if (Math.hypot(d, Math.max(0, e.z - h)) < NEAR[k]) return true; if (!sight || e.z - (e.z - h) * 1.6 < 3 && e.z > h) return false;
  for (const [x0, x1, y0, y1] of HOUSES) { let a = 0, b = 1e9; for (const [p, q, lo, hi] of [[e.x, u, x0, x1], [e.y, v, y0, y1]]) { const s = (lo - p) / (q || 1e-9), t = (hi - p) / (q || 1e-9); a = Math.max(a, Math.min(s, t)); b = Math.min(b, Math.max(s, t)); } if (a < b && a > 1.6 && e.z - (e.z - h) * a > (k ? 2 : 3)) return true; } return false;
}

/** eye: place of the camera; sight: the station stands there and must be seen. dt = 0: at once. Returns whether a block or a tree has changed. */
export function clearing() {
  const n = LOTS.length, all = n + TREES.length, goal = new Uint8Array(all).fill(1), at = new Float32Array(all).fill(1), show = new Float32Array(n + ((4 - (n % 4)) % 4)).fill(1), trees = new Float32Array(TREES.length).fill(1), last = [NaN, 0, 0, 0]; let moving = false;
  return {
    show, trees, root: ROOT, mid: LOTS.map((l) => l.mid),
    step(e, sight, dt) {
      if (e.x !== last[0] || e.y !== last[1] || e.z !== last[2] || sight !== last[3]) {
        last[0] = e.x; last[1] = e.y; last[2] = e.z; last[3] = sight; const far = [1e9, 0]; for (const m of SEEN) { const d = Math.hypot(m[0] - e.x, m[1] - e.y); far[0] = Math.min(far[0], d); far[1] = Math.max(far[1], d); }
        for (let i = 0; i < n; i++) goal[i] = block(LOTS[i], e, far, dt ? 1 - goal[i] : 0, sight) ? 0 : 1; for (let i = 0; i < n; i++) if (ROOT[i] >= 0) goal[i] &= goal[ROOT[i]];
        TREES.forEach((t, i) => { goal[n + i] = tree(t, e, dt ? 1 - goal[n + i] : 0, sight) ? 0 : 1; }); moving = true;
      }
      if (!moving) return false; moving = false; let changed = false;
      for (let i = 0; i < all; i++) { if (at[i] === goal[i]) continue; changed = true; at[i] = dt ? clamp(at[i] + (goal[i] ? dt / BACK : -dt / OUT)) : goal[i]; if (at[i] !== goal[i]) moving = true; }
      if (!changed) return false; for (let i = 0; i < n; i++) show[i] = soft(at[i]); for (let i = 0; i < trees.length; i++) trees[i] = soft(at[n + i]); return true;
    },
  };
}
