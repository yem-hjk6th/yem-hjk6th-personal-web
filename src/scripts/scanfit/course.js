// The story of the figure as a function of time: the scan, the ball in the slice, the versions of the mount, the mount on the robot. Lengths in seconds.
// Each step takes 4 to 5 s, the whole round less than 20. It opens at its end: a slow turn round the mount on the robot, FIRST seconds long, then the story begins with the scan.
import { clamp, lerp, smooth } from '../printcell/pack.js';

export const STEPS = ['scan', 'free', 'versions', 'robot'], FIRST = 3.1;
const SCAN = 3.4, OPEN = 1.25, GROW = 0.6, RISE = 0.7, GAP = 0.25, CALM = 0.4, TURN = 0.24, soft = (u) => { u = clamp(u); return u * u * u * (u * (6 * u - 15) + 10); };
const sweep = (t) => { const u = clamp(t / SCAN); return lerp(u, smooth(u), 0.6); };
export const sweepAt = (v) => { let a = 0, b = SCAN; for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if (sweep(m) < v) a = m; else b = m; } return (a + b) / 2; };

// way of the ball in the slice: time, distance from the barrel (left of it negative), height over the tip of the nozzle
const WAY = [[0, -27.7, 46], [1.2, -27.7, 46], [2.3, -60, 74]]; // too close to the barrel, then out to where it fits
export function ballOn(t) { // smooth through all points, at rest where two follow each other
  const n = WAY.length; if (t <= 0) return WAY[0].slice(1); if (t >= WAY[n - 1][0]) return WAY[n - 1].slice(1); let i = 0; while (WAY[i + 1][0] < t) i += 1;
  const a = WAY[i], b = WAY[i + 1], h = b[0] - a[0], u = (t - a[0]) / h, slope = (k, j) => { if (j === 0 || j === n - 1) return 0; const p = WAY[j - 1], q = WAY[j + 1], c = WAY[j]; if ((c[k] - p[k]) * (q[k] - c[k]) <= 0) return 0; return (q[k] - p[k]) / (q[0] - p[0]); };
  return [1, 2].map((k) => { const m0 = slope(k, i) * h, m1 = slope(k, i + 1) * h, u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * a[k] + (u3 - 2 * u2 + u) * m0 + (-2 * u3 + 3 * u2) * b[k] + (u3 - u2) * m1; });
}

export function createCourse(W) {
  const free = SCAN + 0.5, versions = free + OPEN + WAY[WAY.length - 1][0] + 1.3, grow = [], done = []; let t = versions + 0.3;
  W.versions.forEach((_, i) => { grow.push(t); done.push(t + (i ? GROW : RISE)); t = done[i] + GAP; }); // one run through all of them; a version that the visitor chose rests with its own text
  const robot = t + GAP, total = robot + 1.4 + FIRST, starts = { scan: 0, free, versions, robot }, N = grow.length;
  return {
    total, grow, done, starts,
    /** the moment at which a step has shown everything */
    rest: { scan: SCAN + 0.05, free: free + OPEN + WAY[WAY.length - 1][0], versions: done[N - 1] + 0.05, robot: robot + 1.3 },
    step: (T) => (T < free ? 'scan' : T < versions ? 'free' : T < robot ? 'versions' : 'robot'),
    /** the ball stands in the open slice */
    open: free + OPEN,
    version: (T) => { let i = 0; while (i < N - 1 && T >= grow[i + 1]) i += 1; return i; },
    /** a rest is for reading; who presses Play has read: the moment at which the story goes on */
    onward(T) { for (const [a, b] of [[SCAN, free], [this.rest.free, versions], ...done.map((d, i) => [d, i < N - 1 ? grow[i + 1] : robot]), [this.rest.robot, total]]) if (T >= a && T < b) return b; return T; },
    at(T) {
      const s = { view: 'scan', sweep: 1, lit: 1, cut: 0, ball: WAY[WAY.length - 1].slice(1), show: 0, mount: 0, ver: N - 1, grow: 1, tint: 0, gear: 0, place: 0, mark: 0, turn: 0 };
      if (T < free) { s.sweep = sweep(T); s.lit = smooth(T / 0.3) * (1 - smooth((T - SCAN + 0.3) / 0.3)); return s; }
      if (T < versions) { const u = T - free; s.view = 'free'; s.cut = soft((u - 0.05) / 1.1); s.show = smooth((u - 0.95) / 0.3); s.ball = ballOn(u - OPEN); return s; }
      if (T < robot) {
        const u = T - versions, i = this.version(T), g = clamp((T - grow[i]) / GROW); s.view = 'versions'; s.cut = 1 - soft(u / 0.8); s.show = 1 - smooth(u / 0.2); s.ver = i;
        if (!i) { s.mount = soft((T - grow[0]) / RISE); s.place = 1; s.mark = smooth((T - done[0] + 0.3) / 0.3); return s; }
        s.mount = 1; s.grow = soft(g); s.tint = 1 - smooth((T - robot + CALM) / CALM); // new parts gold, kept ones gray; at the end all of it is gold. From one version to the next the pictures cross-fade (mount.js)
        if (i === 1 && g < 0.5) { s.place = 1; s.mark = 1 - smooth(g / 0.25); } else s.mark = i === 1 ? smooth((g - 0.75) / 0.25) : 1; return s;
      }
      const u = T - robot; Object.assign(s, { view: 'robot', mount: 1, gear: smooth((u - 0.15) / 0.85), mark: 1, turn: TURN * smooth((T - total + FIRST) / FIRST) }); return s;
    },
  };
}
