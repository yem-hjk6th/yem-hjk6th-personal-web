// The film: when each change of the untangling happens. The changes come in the true order; a strand waits until its last change has come to rest.
import { smooth } from '../printcell/pack.js';
import { crosses, lengthOf, nearestLine, twoOpt } from './route.js';

const NEXT = 0.075; // s: a strand that is called again at once
export const OPEN = 2, HOLD = 4.2, RUN = 8, REST = 3.2, GLOW = 0.9, LAP = 9; // s: the finished line at the very start, the tangled line stands (time to read), the changes, the last look; the bead of light starts, one way round
const BACK = 1.8; // s: at the end of the untangling the camera comes down to its first place
const key = (a, b) => (a < b ? a * 4096 + b : b * 4096 + a);
export function plan(P) {
  const first = nearestLine(P), last = first.slice(), list = []; twoOpt(P, last, (...m) => list.push(m)); const n = list.length;
  const speed = (u) => 0.12 + smooth(u / 0.4) * smooth((1 - u) / 0.22), when = []; let sum = 0, all = 0; for (let i = 0; i < 2000; i++) all += speed((i + 0.5) / 2000);
  for (let i = 0; i < 2000 && when.length < n; i++) { sum += speed((i + 0.5) / 2000); while (when.length < n && (sum / all) * n >= when.length + 0.5) when.push((RUN * (i + 1)) / 2000); }
  const ready = new Map(); let before = 0;
  const moves = list.map(([a, b, c, d], i) => { // the first few one by one, then more and more at the same time
    const called = Math.max(ready.get(key(a, b)) ?? 0, ready.get(key(c, d)) ?? 0), pre = called > when[i] - 0.05 ? NEXT : crosses(P, a, b, c, d) ? 0.1 : 0.17, st = Math.max(when[i] - pre, called), sw = Math.max(st + pre, before + 0.008); before = sw; ready.set(key(a, c), sw + 0.02); ready.set(key(b, d), sw + 0.02); return [a, b, c, d, HOLD + sw - pre, HOLD + sw, HOLD + sw + 0.36];
  });
  const tangle = Math.max(...moves.map((m) => m[6])) + REST, line = GLOW + LAP + 2.6;
  return { P, first, last, moves, tangle, line, total: tangle + line, l0: lengthOf(P, first), l1: lengthOf(P, last) }; // the film: the untangling up to `tangle`, then the finished line with the light; before 0 the finished line stands for a moment, once
}
/** the bead of light, t seconds after the untangling: place along the line, brightness */
export const headAt = (t, l) => (t < GLOW ? -1 : (l * (t - GLOW)) / LAP), lit = (t) => smooth((t - GLOW) / 0.4) * (1 - smooth((t - GLOW - LAP) / 0.9));
/** the camera at a time of the film: [how far up from the first place to the high one, a slow turn (rad)]; the turn is 0 where one part passes into the next */
export const camera = (C, T) => (T < 0 ? [0, 0] : T < C.tangle ? [1 - smooth((T - C.tangle + BACK) / BACK), 0.05 * Math.sin((2 * Math.PI * T) / C.tangle)] : [0, 0.05 * Math.sin((2 * Math.PI * (T - C.tangle)) / C.line)]);
