// A point under the hand: it follows its goal in small steps, and after every step the line is repaired. The changes go to the net as events in time,
// so that the strands swing over as in the film. Until somebody takes a point, one of them walks a figure of eight.
import { clamp } from '../printcell/pack.js';
import { crosses } from './route.js';
import { createMender } from './mend.js';

const PACE = 13, STEP = 0.12, PULL = 0.07, SWING = 0.34, LOOP = 11; // units per second at most, units per repair; s: strands bend, swing over, one walk
const key = (a, b) => (a < b ? a * 4096 + b : b * 4096 + a);
export function createHand(P, net, home, line, start) {
  const n = line.length, was = new Set(line.map((a, i) => key(a, line[(i + 1) % n]))); let mender, ready, last, t, walk, lap;
  const tint = new Float32Array(n), H = { tint, p: start, goal: null, own: false, fresh: 0, count: 0 };
  const swap = (a, b, c, d) => { const st = Math.max(t, ready.get(key(a, b)) ?? 0, ready.get(key(c, d)) ?? 0), sw = Math.max(st + PULL, last + 0.002); last = sw; ready.delete(key(a, b)); ready.delete(key(c, d)); ready.set(key(a, c), sw + 0.01); ready.set(key(b, d), sw + 0.01); net.push(a, b, c, d, st, sw, sw + SWING); };
  const look = () => { const o = mender.order; H.fresh = 0; H.count = 0; for (let i = 0; i < n; i++) { const a = o[i], b = o[(i + 1) % n]; if (!was.has(key(a, b))) H.fresh++; for (let j = 0; j < i; j++) if (crosses(P, a, b, o[j], o[j + 1])) H.count++; } };
  /** the points and the line of the files */
  H.reset = (own = false) => { P.set(home); net.quiet = true; net.set(line); mender = createMender(P, line); ready = new Map(); last = t = walk = lap = 0; H.p = start; H.goal = null; H.own = own; H.fresh = H.count = 0; tint.fill(0); };
  H.take = (p) => { H.own = true; H.p = p; H.goal = [P[2 * p], P[2 * p + 1]]; };
  H.to = (x, y) => { H.goal = [clamp(x, 0, 10), clamp(y, 0, 10)]; };
  H.next = () => mender.next(H.p);
  H.walk = () => { H.own = false; walk = 0; };
  /** walking: the point moves by itself (not while the figure is paused) */
  H.tick = (dt, walking) => {
    t += dt; const p = H.p; if (!H.own && walking) { walk += dt * Math.min(1, 0.15 + walk); const a = (2 * Math.PI * walk) / LOOP; H.goal = [home[2 * p] + 1.9 * Math.sin(a), home[2 * p + 1] + 1.15 * Math.sin(2 * a)]; }
    if (H.goal && (H.own || walking)) {
      const dx = H.goal[0] - P[2 * p], dy = H.goal[1] - P[2 * p + 1], l = Math.hypot(dx, dy), go = Math.min(l * (1 - Math.exp(-dt * 18)), PACE * dt); if (l < 1e-4) { if (H.own) H.goal = null; } else { const f = l < 2e-3 ? 1 : go / l, m = Math.max(1, Math.ceil(go / STEP)); for (let i = 0; i < m; i++) { P[2 * p] += (dx * f) / m; P[2 * p + 1] += (dy * f) / m; mender.mend(p, swap); } }
    }
    net.run(t); let glow = false; for (let k = 0; k < n; k++) { const to = was.has(key(net.ends[4 * k], net.ends[4 * k + 2])) ? 0 : 1; if (tint[k] !== to) { glow = true; tint[k] = Math.abs(to - tint[k]) < 0.01 ? to : tint[k] + (to - tint[k]) * (1 - Math.exp(-dt / 0.14)); } } // strands that the finished line does not have, in a lighter gold
    if ((lap += dt) > 0.2) { lap = 0; look(); } return glow || H.goal !== null || net.busy();
  };
  H.look = look; H.order = () => mender.order;
  return H;
}
