// The measured print bed as plain numbers: the touched points, the surface through them, the two versions of one print program, and the clock of the figure.
// bed.json comes from the readings. Units: mm; x and y in the axes of the robot, moved to the middle of the plate.
// Heights are counted from the plane in which the nozzle moves in the flat program: gap = distance from that plane down to the bed.
import { clamp, lerp, smooth } from '../printcell/pack.js';
import D from './bed.json';

export const MID = [(D.plate[0] + D.plate[1]) / 2, (D.plate[2] + D.plate[3]) / 2], SIZE = [D.plate[1] - D.plate[0], D.plate[3] - D.plate[2]], ZERO = 1.1; // a gap of 1.1 mm is height 0 in the scene
const plane = (X) => D.plane[0] + D.plane[1] * (X - D.plane[2]);
/** height of the fitted surface over the scene's zero, mm; x, y in the scene */
export function height(x, y) {
  const u = (x + MID[0] - D.x0) / D.scale, v = (y + MID[1] - D.y0) / D.scale; let k = 0, z = 0;
  for (let d = 0; d <= 3; d++) for (let i = 0; i <= d; i++) z += D.fit[k++] * u ** (d - i) * v ** i;
  return z - plane(x + MID[0]) + ZERO;
}
const spot = (X, Y, Z) => ({ x: X - MID[0], y: Y - MID[1], z: Z - plane(X) + ZERO });
/** the 31 touches in their order; `pin`: number of its pin. The first and the last one are the same place: the last reading counts */
export const TOUCH = D.touch.map(([id, X, Y, Z], i, all) => ({ id, ...spot(X, Y, Z), pin: i === all.length - 1 ? 0 : i, tape: id === 'P06' }));
export const PINS = TOUCH.slice(0, -1).map((t, i) => ({ ...t, z: i ? t.z : TOUCH[TOUCH.length - 1].z })), MORE = D.more.map(([X, Y]) => ({ x: X - MID[0], y: Y - MID[1] }));
export const LOW = Math.min(...PINS.map((p) => p.z)), HIGH = Math.max(...PINS.map((p) => p.z)); // lowest and highest touched place

// ---- the measured part: the outline around all touched places. Outside of it the surface runs on softly and is only drawn
const hull = (() => { const p = [...PINS, ...MORE].map(({ x, y }) => [x, y]).sort((a, b) => a[0] - b[0] || a[1] - b[1]), half = (q) => { const o = []; for (const c of q) { while (o.length > 1) { const [a, b] = o.slice(-2); if ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0) break; o.pop(); } o.push(c); } return o.slice(0, -1); }; return [...half(p), ...half([...p].reverse())]; })();
export function outline(x, y) { // -> [distance outside of the outline (0 inside), nearest point on it]
  let inside = true, best = 1e9, at = [x, y];
  hull.forEach((a, i) => { const b = hull[(i + 1) % hull.length], ex = b[0] - a[0], ey = b[1] - a[1], u = clamp(((x - a[0]) * ex + (y - a[1]) * ey) / (ex * ex + ey * ey)), px = a[0] + u * ex, py = a[1] + u * ey, d = Math.hypot(x - px, y - py); if (ex * (y - a[1]) - ey * (x - a[0]) < 0) inside = false; if (d < best) { best = d; at = [px, py]; } });
  return inside ? [0, [x, y]] : [best, at];
}
const RUN = 30; // mm: how far the shape goes on beyond the last touched place
export function shape(x, y) { const [d, [px, py]] = outline(x, y); if (!d) return height(x, y); const k = (RUN * (1 - Math.exp(-d / RUN))) / d; return height(px + (x - px) * k, py + (y - py) * k); }

// ---- the path of the program: one point every STEP mm. flat, bed: height of the nozzle over the scene's zero in the two versions
export const STEP = 3, CORNERS = []; // CORNERS: the first turns of the path, mm along it; the first lap ends with the fifth
export const PATH = (() => {
  const out = []; let s = 0;
  D.path.forEach(([X, Y, Z0, Z1], i) => { if (!i) { CORNERS.push(0); return; } const [x, y, a, b] = D.path[i - 1], l = Math.hypot(X - x, Y - y), n = Math.max(1, Math.round(l / STEP)); for (let k = i === 1 ? 0 : 1; k <= n; k++) { const u = k / n, px = lerp(x, X, u), p = spot(px, lerp(y, Y, u), 0); out.push({ x: p.x, y: p.y, s: s + l * u, flat: lerp(a, Z0, u) - plane(px) + ZERO, bed: lerp(b, Z1, u) - plane(px) + ZERO, floor: height(p.x, p.y) }); } s += l; if (CORNERS.length < 5) CORNERS.push(s); });
  return out;
})();
export const LENGTH = PATH[PATH.length - 1].s;
export function onPath(s) { let a = 0, b = PATH.length - 2; while (a < b) { const m = (a + b + 1) >> 1; if (PATH[m].s <= s) a = m; else b = m - 1; } const p = PATH[a], q = PATH[a + 1], u = clamp((s - p.s) / (q.s - p.s)); return Object.fromEntries(Object.keys(p).map((k) => [k, lerp(p[k], q[k], u)])); }
/** the gap of both versions along the path; low, high: range of the chart */
export const GAPS = { low: 1.05, high: 1.45, ...Object.fromEntries(['flat', 'bed'].map((k) => { const g = PATH.map((p) => p[k] - p.floor); return [k, { all: g, min: Math.min(...g), max: Math.max(...g), at: (s) => { const p = onPath(s); return p[k] - p.floor; } }]; })) };
/** by how much the gap changes along the path; f: 0 = flat program, 1 = the one that follows the bed */
export function swing(f) { let a = 9, b = 0; for (const p of PATH) { const g = lerp(p.flat, p.bed, f) - p.floor; if (g < a) a = g; if (g > b) b = g; } return b - a; }

// ---- the clock, every step under 5 s. bed: a hand pulls the sheet, then the shape sinks to its true size; touch: one place after the other; flat, follow: the nozzle on the path
export const STEPS = ['bed', 'touch', 'flat', 'follow'], TIMES = 150; // TIMES: how much larger the heights are drawn than they are
const HOLD = 1.8, SINK = 1, TRUE = 1.8, LEAD = 0.35, LAST = 0.42, FLY = 1, RUNS = 2.6, BEND = 1.3, REST = 0.9, QUICK = 0.09;
const beat = TOUCH.map((p, i) => Math.max(QUICK, [0.6, 0.4, 0.3, 0.23, 0.18, 0.15, 0.13, 0.11][i] ?? 0, i ? Math.hypot(p.x - TOUCH[i - 1].x, p.y - TOUCH[i - 1].y) / 1500 : 0)); /* the first ones slowly, then quick; a long way takes longer */ let t = 0; const at = beat.map((d) => (t += d) - d);
export const TOUCHES = { at, beat, down: at.map((a, i) => a + 0.6 * beat[i]), total: t }; // s after the start of the step: a touch begins, how long it takes, the nozzle is down
const TOP = (() => { let k = 0; PATH.forEach((p, i) => { if (p.s > 1000 && p.s < 1900 && GAPS.flat.all[i] > GAPS.flat.all[k]) k = i; }); return PATH[k].s; })(); // second turn of the spiral, where the gap is largest
const from = { bed: 0 }; from.touch = HOLD + SINK + TRUE; from.flat = from.touch + LEAD + TOUCHES.total + LAST; from.follow = from.flat + FLY + RUNS + REST;
export const COURSE = {
  from, total: from.follow + BEND + RUNS + REST, rest: { bed: HOLD, touch: from.flat - 0.02, flat: from.follow - 0.05, follow: from.follow + BEND + RUNS + 0.1 }, top: TOP, end: Math.min(LENGTH, TOP + 1650), lead: LEAD,
  step: (T) => STEPS.reduce((k, n) => (T >= from[n] - 1e-6 ? n : k), 'bed'),
  /** the picture at the time T */
  at(T) {
    const id = this.step(T), q = T - from[id], o = { id, times: TIMES, pins: 1, lines: 1, known: 99, touch: -1, path: 0, s: 0, follow: 0, tool: 1, pull: 0 };
    if (id === 'bed') { o.pull = 17 * Math.sin(clamp((q - 0.1) / 1.5) * 2 * Math.PI) ** 2; o.times = lerp(TIMES, 1, smooth((q - HOLD) / SINK)); o.tool = 1 - smooth((q - HOLD + 0.25) / 0.45); o.pins = o.lines = 1 - smooth((q - HOLD - SINK - TRUE + 0.4) / 0.35); }
    if (id === 'touch') { o.known = q - LEAD; o.tool = smooth(q / 0.3); o.touch = clamp(o.known, 0, TOUCHES.total); }
    if (id === 'flat') { o.pins = 1 - smooth(q / 0.35); o.tool = 1 - smooth(q / 0.3); o.path = smooth((q - 0.3) / 0.6); o.s = TOP * smooth2((q - FLY) / RUNS); }
    if (id === 'follow') { o.pins = 0; o.path = 1; o.follow = smooth(q / (BEND - 0.2)); o.s = lerp(TOP, this.end, smooth2((q - BEND) / RUNS)); }
    return o;
  },
};
function smooth2(u) { u = clamp(u); const e = 0.12; return u < e ? (u * u) / (2 * e * (1 - e)) : u > 1 - e ? 1 - ((1 - u) * (1 - u)) / (2 * e * (1 - e)) : (u - e / 2) / (1 - e); } // even speed with a soft start and end
// How much of its height the ground has already got at the time t of the touches: every touch lifts what lies around it, softly less with the distance; after the
// last one the whole shape stands. The same rule moves the ground in the shader of scene.js (KNOWN).
export const REACH = [30, 135], RISE = [0.32, 0.004], SETTLE = [TOUCHES.total - 0.4, 0.85]; // mm: full, nothing; s, s per mm; s: begin and length of the last part
export function known(x, y, t) { let p = 1; for (let i = 0; i < TOUCH.length && TOUCHES.down[i] - RISE[0] < t; i++) { const d = Math.hypot(x - TOUCH[i].x, y - TOUCH[i].y); p *= 1 - (1 - smooth((d - REACH[0]) / (REACH[1] - REACH[0]))) * smooth((t - TOUCHES.down[i] + RISE[0]) / (RISE[0] + RISE[1] * d)); } return 1 - p * (1 - smooth((t - SETTLE[0]) / SETTLE[1])); }
const calm = (i) => clamp((TOUCHES.beat[i] - QUICK) / 0.3), u0 = (t, i) => clamp((t - TOUCHES.at[i]) / TOUCHES.beat[i]); // 1: a slow touch, high up and down; 0: a quick one, low and on the way
/** the nozzle while it touches: place, height over the ground it touches (0 = down), how firmly it holds the paper, how clear the paper is (a white sheet that jumps fast would flicker); t: s since the first touch began */
export function touching(t) {
  let i = 0; while (i < TOUCH.length - 1 && t >= TOUCHES.at[i + 1]) i++;
  const d = TOUCHES.beat[i], c = calm(i), high = i ? lerp(0.3 + 0.7 * calm(i - 1), 0.3 + 0.7 * c, smooth(u0(t, i) / 0.4)) : 1, u = u0(t, i), p = TOUCH[i], o = TOUCH[Math.max(0, i - 1)], go = smooth(u / lerp(0.78, 0.42, c)), down = smooth((u - lerp(0.5, 0.36, c)) / lerp(0.28, 0.24, c)), up = i === TOUCH.length - 1 ? smooth((t - TOUCHES.total + 0.3 * d) / 0.4) : smooth((u - 0.8) / 0.2);
  return { i, x: lerp(o.x, p.x, go), y: lerp(o.y, p.y, go), z: lerp(o.z, p.z, go), lift: i ? high * (1 - down + up * down) : lerp(1.6, 0, down) + up, hold: down * (1 - up), clear: 0.45 + 0.55 * (i === TOUCH.length - 1 ? lerp(calm(i - 1), 1, smooth(u / 0.6)) : lerp(calm(Math.max(0, i - 1)), c, smooth(u))), count: u >= 0.6 ? i + 1 : i };
}
