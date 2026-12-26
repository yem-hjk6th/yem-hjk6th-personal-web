// The story of the figure as a function of time: the scan, the ball in the slice, the versions of the mount, the mount on the robot. Lengths in seconds.
// It opens at its end: the mount on the robot stands for FIRST seconds, then the story begins with the scan.
import { clamp, lerp, smooth } from '../printcell/pack.js';

export const STEPS = ['scan', 'free', 'versions', 'robot'], FIRST = 3;
const SCAN = 7.6, OPEN = 2.4, GROW = 1.2, RISE = 1.6, CALM = 0.6, soft = (u) => { u = clamp(u); return u * u * u * (u * (6 * u - 15) + 10); };
export const read = (text) => text.split(/\s+/).length / 4 + 0.6; // time to read a text
const sweep = (t) => { const u = clamp(t / SCAN); return lerp(u, smooth(u), 0.6); };
export const sweepAt = (v) => { let a = 0, b = SCAN; for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if (sweep(m) < v) a = m; else b = m; } return (a + b) / 2; };

// way of the ball in the slice: time, distance from the barrel (left of it negative), height over the tip of the nozzle
const WAY = [[0, -82, 44], [1.7, -46, 20], [3.2, -27.7, 46], [4.2, -27.7, 46], [6, -34, 104], [7.6, -28.5, 141], [9, -28.5, 141], [10.6, -38, 104], [12.2, -60, 74]]; // too close to the barrel, then up between barrel and side plate
export function ballOn(t) { // smooth through all points, at rest where two follow each other
  const n = WAY.length; if (t <= 0) return WAY[0].slice(1); if (t >= WAY[n - 1][0]) return WAY[n - 1].slice(1); let i = 0; while (WAY[i + 1][0] < t) i += 1;
  const a = WAY[i], b = WAY[i + 1], h = b[0] - a[0], u = (t - a[0]) / h, slope = (k, j) => { if (j === 0 || j === n - 1) return 0; const p = WAY[j - 1], q = WAY[j + 1], c = WAY[j]; if ((c[k] - p[k]) * (q[k] - c[k]) <= 0) return 0; return (q[k] - p[k]) / (q[0] - p[0]); };
  return [1, 2].map((k) => { const m0 = slope(k, i) * h, m1 = slope(k, i + 1) * h, u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * a[k] + (u3 - 2 * u2 + u) * m0 + (-2 * u3 + 3 * u2) * b[k] + (u3 - u2) * m1; });
}

export function createCourse(W) {
  const free = SCAN + 2.2, versions = free + OPEN + WAY[WAY.length - 1][0] + 1.8, grow = [], done = []; let t = versions + 0.9;
  W.versions.forEach((v, i) => { grow.push(t); done.push(t + (i ? GROW : RISE)); t += clamp(read(v.text) + 0.2, 4.4, 5); }); // 4 to 5 s each: the text comes with the new parts
  const robot = t, total = robot + 3 + read(W.robot.text) + 1.2, starts = { scan: 0, free, versions, robot }, N = grow.length;
  return {
    total, grow, done, starts,
    /** the moment at which a step has shown everything */
    rest: { scan: SCAN + 0.05, free: free + OPEN + WAY[WAY.length - 1][0], versions: done[N - 1] + 0.05, robot: robot + 3 },
    step: (T) => (T < free ? 'scan' : T < versions ? 'free' : T < robot ? 'versions' : 'robot'),
    /** the ball stands in the open slice */
    open: free + OPEN,
    /** where the way to a version begins */
    toward: (i) => grow[i] - (i ? CALM : 0),
    version: (T) => { let i = 0; while (i < N - 1 && T >= grow[i + 1]) i += 1; return i; },
    /** a rest is for reading; who presses Play has read: the moment at which the story goes on */
    onward(T) { for (const [a, b] of [[SCAN, free], [this.rest.free, versions], ...done.map((d, i) => [d, i < N - 1 ? grow[i + 1] - CALM : robot]), [this.rest.robot, total]]) if (T >= a && T < b) return b; return T; },
    at(T) {
      const s = { view: 'scan', sweep: 1, lit: 1, cut: 0, ball: WAY[WAY.length - 1].slice(1), show: 0, mount: 0, ver: N - 1, grow: 1, tint: 0, gear: 0, place: 0, mark: 0 };
      if (T < free) { s.sweep = sweep(T); s.lit = smooth(T / 0.5) * (1 - smooth((T - SCAN + 0.5) / 0.5)); return s; }
      if (T < versions) { const u = T - free; s.view = 'free'; s.cut = soft((u - 0.7) / 1.5); s.show = smooth((u - 1.9) / 0.5); s.ball = ballOn(u - OPEN); return s; }
      if (T < robot) {
        const u = T - versions, i = this.version(T), g = clamp((T - grow[i]) / GROW), end = i < N - 1 ? grow[i + 1] : robot; s.view = 'versions'; s.cut = 1 - soft(u / 1.1); s.show = 1 - smooth(u / 0.3); s.ver = i;
        if (!i) { s.mount = soft((T - grow[0]) / RISE); s.place = 1; s.mark = smooth((T - done[0]) / 0.4); return s; }
        s.mount = 1; s.grow = soft(g); s.tint = Math.min(smooth((T - grow[i]) / 0.5), 1 - smooth((T - end + CALM) / CALM)); // new parts gold, kept ones gray; before the next change all of it is gold
        if (i === 1 && g < 0.5) { s.place = 1; s.mark = 1 - smooth(g / 0.25); } else s.mark = i === 1 ? smooth((g - 0.75) / 0.25) : 1; return s;
      }
      const u = T - robot; Object.assign(s, { view: 'robot', mount: 1, gear: smooth((u - 1.1) / 1.1), mark: 1 }); return s;
    },
  };
}
