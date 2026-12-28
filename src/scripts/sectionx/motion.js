// How the house is built, as a function of time (s): place of every part, crane, trucks, near neighbour, section cut, daylight, camera.
// Order of the steps after the drawing "Building process simulation" of 2017. Any moment can be drawn on its own; the clearance test samples it.
import { clamp, lerp, smooth } from '../printcell/pack.js';
import { BAY, byId, GARDEN, parts, STREET, tubes, units } from './house.js';
import { CAST, corner, END, FIRST, FOOT, LEN as OPENING, monotone as track, shots, TIMES, view, YARD_X } from './unit/film.js'; // the first two steps: one unit in its layers, and how it is cast

const LEN = { ...OPENING, base: 2.5, hoist: 9.8, walls: 2.2, tubes: 2.1, room: 2.7, house: 2 }, WRITTEN = { base: 5, walls: 5.2, tubes: 3, room: 5.6, house: 4.2 }, PACE = Object.fromEntries(Object.entries(WRITTEN).map(([k, n]) => [k, LEN[k] / n])); // seconds of every step. The times of single parts below are written for the longer steps of WRITTEN; PACE brings all parts of a step to its real length
export const STEPS = {}; let sum = 0; for (const [k, n] of Object.entries(LEN)) { STEPS[k] = [sum, sum + n]; sum += n; } export const TOTAL = sum;
const at = (k, t = 0) => STEPS[k][0] + t * (PACE[k] ?? 1), soft = (u) => { u = clamp(u); return u * u * u * (u * (6 * u - 15) + 10); }, out3 = (u) => 1 - (1 - clamp(u)) ** 3, span = (T, a, b) => clamp((T - a) / (b - a));

/** a heavy camera, a heavy hook: the mean of a track over w seconds before and after each moment, so that its speed has no kinks */
const BELL = Array.from({ length: 15 }, (_, i) => Math.cos(((i - 7) / 16) * Math.PI) ** 4), ALL = BELL.reduce((a, b) => a + b), heavy = (f, w) => { const q = []; return (x, out) => { BELL.forEach((b, i) => { f(x + w * (i - 7) / 8, q); q.forEach((v, c) => { out[c] = (i ? out[c] : 0) + v * b / ALL; }); }); return out; }; };

// ---- the hoisting: two units in full, sixteen in a steady rhythm before a camera that stands still, the last one in full again. The first one is the unit that was cast before; it stands on the street. The second comes by truck.
const H = STEPS.hoist[0], PAIR = [[0.1, 2.9], [3.25, 4.4]].map((q) => q.map((v) => H + v)), BEAT = (k) => (k < 5 ? 0.32 : k < 10 ? 0.24 : 0.17), ROW = [H + 5.05]; for (let k = 2; k < 18; k++) ROW.push(ROW[k - 2] + BEAT(k)); /* the lower row to the street, the upper row back to the courtyard, the rear block in rows of three */ const FAST_END = ROW[16]; export const TRUCK_X = -6.15, TIP = 15.6, CRANE = { x: 30.4, y: 1.95, z: GARDEN + 2.75 };
const middle = [FIRST, 'low_4', 'low_2', 'low_1', 'low_0'].map((id) => byId[id]), queue = [...middle, ...units.filter((p) => !middle.includes(p))]; // the middle of the house first, as in the drawing
export const lifts = queue.map((p, k) => {
  const xc = p.x + BAY / 2, slow = k < 2 || k === units.length - 1, t0 = k < 2 ? PAIR[k][0] : k < 18 ? ROW[k - 2] : FAST_END, t1 = k < 2 ? PAIR[k][1] : k < 18 ? t0 + 1.2 * BEAT(k) : t0 + 1.1;
  return { p, k, xc, slow, pace: [7.15, 3.7][k] / (t1 - t0) || 2.05 / (t1 - t0), yard: k === 0, truck: k === 1, t0, t1, top: k < 2 ? 4.45 : k < 18 ? 1.3 : 3.1, side: k < 18 ? (k > 1 && k < 5 ? -0.2 : 0.2) : 0.42 }; // side: it comes down a little beside its place, away from the neighbor that stands
});
queue.forEach((p, k) => { p.lift = lifts[k]; lifts[k].above = lifts[queue.findIndex((q) => q.x === p.x && Math.abs(q.z0 - p.z1) < 0.01)] ?? null; }); const END_LIFT = lifts[lifts.length - 1].t1;
export const unitAt = (T) => Math.max(1, lifts.filter((l) => T >= l.t0).length); // the unit the crane sets at time T, counted from 1
const YARD = STREET - FOOT, BED = STREET + 1.18, SAG = 0.05; // truck bed (loaded); it rises when the load leaves
const SLOWLY = [0.3, 0.345, 0.915, 0.935, 0.094, 0.475]; // shares of the first lift: raised, sinks from, sinks to, set down from, travels from, to. It goes down between the neighbors in twice the time of the others, so that the gap can be seen
/** way of a load without swing: shift from its final place along the house (x) and up (z) */
function way(l, T, o) {
  const u = span(T, l.t0, l.t1);
  if (l.truck || l.yard) {
    const x0 = TRUCK_X - l.xc, z0 = l.yard ? YARD : BED - (l.p.z0 + 0.006), [u0, u1, u2, u3, u4, u5] = l.yard ? SLOWLY : [0.42, 0.48, 0.885, 0.91, 0.13, 0.66], up = soft(span(u, 0, u0)), down = soft(span(u, u1, u2)), set = smooth(span(u, u3, 1)), go = soft(span(u, u4, u5));
    o.x = lerp(x0, l.side, go); if (u > u2) o.x = l.side * (1 - set); o.z = lerp(z0, l.top, up) - (l.top - 0.26) * down - 0.26 * set;
  } else if (l.slow) { const go = soft(span(u, 0, 0.4)), down = soft(span(u, 0.12, 0.82)), set = smooth(span(u, 0.86, 1)); o.x = lerp(3.4, l.side, go) - l.side * set; o.z = l.top - (l.top - 0.26) * down - 0.26 * set; } else { const e = 1 - (1 - u) ** 2.2, set = smooth(span(u, 0.55, 1)); o.x = l.side * (1 - set); o.z = l.top * (1 - e); }
  return o;
}
/** what hangs on the hook at time T: load centre x, height of the top of the walls, and which unit. After the second unit the empty frame goes up to where the last one will come from, and waits there */
const w0 = { x: 0, z: 0 }, w1 = { x: 0, z: 0 };
function hook(T, o) {
  let k = 0; while (k + 1 < lifts.length && T >= lifts[k + 1].t0) k++; if (k > 0 && k < 18) k = 1; const l = lifts[k], n = lifts[k ? 18 : 1];
  if (T <= l.t1 + 0.001 || k === 18) { way(l, Math.min(T, l.t1), w0); o.x = l.xc + w0.x; o.z = l.p.z1 + w0.z; o.k = T <= l.t1 ? k : -1; if (T > l.t1) o.z += 2.8 * soft(span(T, l.t1 + 0.05, l.t1 + 0.45)); return o; }
  way(l, l.t1, w0); way(n, n.t0, w1); const v = span(T, l.t1 + 0.04, k ? l.t1 + 0.9 : n.t0 - 0.03), u = soft(span(v, 0.12, k ? 1 : 0.86)), up = k ? soft(span(v, 0, 0.7)) : u, arc = k ? 0 : 5.2 * soft(span(v, 0, 0.42)) * (1 - soft(span(v, 0.6, 1))); // the empty frame on its way: up first, then to the next unit
  o.x = lerp(l.xc + w0.x, n.xc + w1.x, u); o.z = lerp(l.p.z1 + w0.z, n.p.z1 + w1.z, up) + arc; o.k = -1; return o;
}
// the load swings behind the tip of the boom: a damped pendulum, driven by the acceleration of the hook, solved once and read by time
const DT = 1 / 240, CALM = 0.014, swing = (() => {
  const n = Math.ceil((LEN.hoist + 1.5) / DT), a = new Float32Array(n), s = { x: 0 }; let th = 0, v = 0, x0 = null, x1 = null;
  for (let i = 0; i < n; i++) { const T = H + i * DT; hook(T, s); const acc = x0 === null ? 0 : (s.x - 2 * x1 + x0) / (DT * DT); x0 = x1 ?? s.x; x1 = s.x; let l = lifts[0]; for (const q of lifts) if (T >= q.t0 - 0.01) l = q; const near = l.slow ? span(T, l.t0 + 0.62 * (l.t1 - l.t0), l.t0 + 0.88 * (l.t1 - l.t0)) : 1, on = T > l.t0 && T < l.t1 && l.slow, w = (2.5 + 4 * near) * l.pace, z = (l.slow ? 0.18 : 0.6) + 0.7 * near, e = (T - l.t0) / (l.t1 - l.t0); v += (-w * w * th - 2 * z * w * v - (on ? CALM * clamp(acc, -20 * l.pace ** 2, 20 * l.pace ** 2) : 0)) * DT; th += v * DT; if (l.slow && e >= 0.97) th = v = 0; a[i] = l.slow ? th * (1 - smooth((e - 0.8) / 0.17)) : th; } // hands steady the load over the last decimeters: it touches down upright
  return a;
})();
const TURN = (l, T) => 0.014 * Math.sin(1.4 * l.pace * (T - l.t0)); // the load turns a little on its ropes
const swingAt = (T) => { const i = clamp((T - H) / DT, 0, swing.length - 1.001), k = Math.floor(i); return lerp(swing[k], swing[k + 1], i - k); };
const release = (T) => { let u = 0; for (const l of lifts) if (l.slow) u = Math.max(u, smooth(span(T, l.t0 - 0.12, l.t0 + 0.08)) * (1 - smooth(span(T, l.t1 - 0.04, l.t1 + 0.12)))); return u; }; // share of the weight on the ropes
/** crane at time T: tip of the boom, hook, lifting frame, weight on the ropes; there = how far it stands on the site (it drives off at the end) */
export function crane(T, o) {
  hook(Math.max(T, H), o); const w = release(T); o.load = w; o.tilt = swingAt(T); o.yaw = o.k >= 0 ? lifts[o.k].slow ? TURN(lifts[o.k], T) * smooth((o.z - lifts[o.k].p.z1 - 0.3) / 2.5) : 0 : 0;
  o.tipZ = TIP - 0.32 * w * clamp((CRANE.x - o.x) / 36); o.tipX = o.x; o.frameZ = o.z + 0.34; o.away = 18 * soft(span(T, at('walls', 0.3), at('walls', 3.9))) + 18 * (1 - soft(span(T, at('base', 0.9), at('base', 3.0)))); o.on = T > at('base', 0.9) && T < at('walls', 3.9); o.stow = Math.max(soft(span(T, END_LIFT + 0.4, END_LIFT + 1.6)), 1 - soft(span(T, at('base', 2.6), H - 0.02))); return o;
}
/** a truck brings the second unit along the street: shift along the street, height of the bed */
export function truck(T, o) {
  const l = lifts[1], come = lifts[0].t0 + 1.3, here = l.t0 - 0.45, go = l.t0 + 0.4, gone = go + 1;
  o.y = T < here ? -30 * (1 - out3(span(T, come, here))) : 32 * span(T, go, gone) ** 2; o.on = T > come && T < gone; o.nod = T > here - 0.2 ? 0.01 * Math.exp(-7 * (T - here + 0.2)) * Math.sin(18 * (T - here + 0.2)) : 0; o.bed = SAG * (1 - Math.exp((way(l, l.t0, w0).z - way(l, Math.max(T, l.t0), w1).z) / SAG)); return o; // the bed rises behind the unit, never into it
}
export const QUICK = PAIR[1][0]; // with the second unit the near house goes: from here on the units are seen from the side
export const neighbour = (T) => smooth(span(T, H - 0.6, H + 0.15)) * (1 - smooth(span(T, QUICK, QUICK + 0.7))); // height of the near house, 1 = full

// ---- all other parts: [start, seconds, from x, y, z]
const plan = (p) => {
  const id = p.id, o = p.order ?? 0, W = (t, d, ...v) => [at('walls', t), d, ...v];
  if (p.step === 'base') return id === 'steps' ? [at('base', 1.3), 0.85, 0, 0, 5] : id === 'store' ? [at('base', 1.0), 0.8, 0, 0, 5] : id === 'infill' ? [at('base', 0.8), 0.8, 0, 0, 4.5] : id === 'footing' ? [at('base', 0.8), 0.85, 0, 0, 4.5] : [at('base', 0.1 + 0.11 * o), 0.72, 0, 0, 5];
  if (p.step === 'beams') return [at('base', 1.15 + 0.08 * o), 0.72, 0, 0, 4]; if (p.step === 'strip') return [at('base', id === 'strip_s' ? 2.1 : 2.25), 0.8, 0, 0, 3];
  if (p.step === 'walls') return { yard_far: W(0, 1.1, 0, 0, 5.5), yard_floor: W(1.2, 0.7, 0, 0, 9.5), back: W(0.35, 0.95, 0.3, 0, 8), garden: W(0.2, 0.95, -0.3, 0, 9), front: W(1.0, 0.9, -7, 0, 0), porch: W(1.75, 1.15, -7.5, 0, 0.05), north: W(2.7, 1.1, 6, 0, 0), yard_near: W(2.35, 1.1, 0, 0, 5.5), yard_roof: W(3.0, 0.8, 0, 0, 5), skylight: W(3.45, 0.85, 0, 0, 5) }[id] ?? W(1.32 + 0.16 * o, 0.75, 0, 0, 10);
  if (p.step === 'rails') return [at('tubes', 1.95 + (id === 'rail_g' ? 0.15 : 0)), 0.8, 0, 0, 1.6];
  if (p.step === 'roof') return { roof_1: [at('room', 1.0), 1.1, 0, 0, 3.2], roof_2: [at('room', 1.25), 1.1, 0, 0, 3.9], roof_3: [at('room', 1.5), 1.15, 0, 0, 4.6], roof_4: [at('room', 1.4), 1.1, 0, 0, 3], roof_5: [at('room', 1.65), 1.1, 0, 0, 3.7], panels: [at('room', 1.9), 1.2, 0, 0, 4.6], parapet: [at('room', 2.7), 0.9, 0, 0, 3.4], entry: [at('room', 3.3), 1, -5, 0, 0.03] }[id];
  return [at('room', 1.15 + 0.3 * o), 1.05, 0, -7.4, 0.012]; // furniture slides in from the open side
};
const STEP = { beams: 'base', strip: 'base', rails: 'tubes', roof: 'room' }; for (const p of parts) if (!p.unit) { const [t, d, x, y, z] = plan(p); Object.assign(p, { at: t, dur: d * PACE[STEP[p.step] ?? p.step], from: [x, y, z] }); }
export const DUG = at('base', 1.1); // by then the pit for the back part is open
export const TREE = { at: at('walls', 1.95), dur: 0.85 * PACE.walls, from: [0, 0, 9] }, CAR = { at: at('room', 2.3), dur: 2.4 * PACE.room, from: [-15, 0, 0] }, FOLK = { at: at('house', 0.2), dur: 0.5, from: [0, 0, 0] };
/** Where a part is: shift from its final place, tilt and turn of a hanging load, gold while it is being set, how far it has appeared. */
export function place(p, T, o) {
  o.x = o.y = o.z = o.tilt = o.yaw = 0; o.gold = 0; o.a = 1; o.on = true;
  if (p.lift) {
    const l = p.lift; if (l.yard && T < l.t0) { o.x = TRUCK_X - l.xc; o.z = YARD; o.on = T > END - 1; return o; }
    if (l.truck && T < l.t0) { const t = truck(T, o); o.y = t.y; o.x = TRUCK_X - l.xc; o.z = BED - p.z0 - 0.006 + Math.min(o.bed, 0); o.on = t.on; return o; }
    if (T < l.t0) { o.on = false; return o; }
    if (T < l.t1) { way(l, T, o); o.a = l.truck || l.yard ? 1 : smooth((T - l.t0) / 0.09); const th = swingAt(T), L = TIP - p.z1 - o.z; o.x += th * L; o.tilt = th; o.yaw = l.slow ? TURN(l, T) * smooth((o.z - 0.3) / 2.5) : 0; o.gold = l.k < 2 ? smooth(((T - l.t0) / (l.t1 - l.t0) - 0.66) / 0.16) : 1; /* the first two hang in the color of concrete and turn gold on the way down into the gap */ } else o.gold = 1 - smooth((T - l.t1) / (l.slow ? 0.45 : BEAT(l.k))); // the next one has come: this one is concrete again
    return o;
  }
  const u = (T - p.at) / p.dur; if (u <= 0) { o.on = false; return o; }
  if (u < 1) { const [x, y, z] = p.from; if (z > 2 && x) { const v = 1 - smooth((u - 0.76) / 0.24); o.x = x * v; o.z = z * (1 - out3(u / 0.76)); o.a = smooth(u / 0.16); o.gold = 1; return o; } /* down in the courtyard, then sideways into the opening */ const side = Math.abs(x) + Math.abs(y) > 0.5, e = 1 - (side ? out3(u / 0.88) : out3(u)), d = side ? 1 - smooth((u - 0.88) / 0.12) : e; o.x = x * e; o.y = y * e; o.z = z * d; o.a = smooth(u / 0.16); o.gold = 1; } else o.gold = 1 - smooth((T - p.at - p.dur - 0.08) / 0.35);
  return o;
}
/** steel tubes: every pair sinks through the holes of the walls */
export const TUBE = tubes.map(([x, foot, top], i) => ({ x, foot, top, at: at('tubes', 0.1 + 0.075 * (i % 12) + (i > 11 ? 0.18 : 0)), dur: 1.25 * PACE.tubes }));
export function tubePlace(t, T, o) { const u = (T - t.at) / t.dur; o.on = u > 0; o.a = smooth(u / 0.12); o.z = 2.7 * (1 - soft(u * 0.94 + 0.06)); o.gold = u < 1 ? 1 : 1 - smooth((T - t.at - t.dur - 0.1) / 0.45); return o; }

// ---- section cut, light, camera
export const cut = (T) => (T <= at('room', 0.05) ? -60 : lerp(-13.5, 24.5, soft(span(T, at('room', 0.05), at('room', 1.9))))); // everything in front of the section plane is gone up to this x
export const SWAP = STEPS.cast[0] + TIMES.join[0], site = (T) => smooth(span(T, SWAP, END + 0.3)); // the street lies in the dark while the unit is made; from SWAP on it comes out
export const lights = (T) => lerp(-6, 27, smooth(span(T, at('house', 0.1), at('house', 2.7)))); // the lamps go on from the street to the garden
export const dusk = (T) => smooth(span(T, at('house', -0.2), at('house', 2.3)));
/** direction to the sun: it stands still, so that the light never flickers, however fast the film runs */
const AZ = -62 * Math.PI / 180, EL = 0.93; export const SUN = [Math.cos(EL) * Math.cos(AZ), Math.cos(EL) * Math.sin(AZ), Math.sin(EL)];

// point looked at (m), azimuth and height angle (deg), distance (m), width / height that has to fit
export const FINAL = [9.5, 1.9, 2.95, -101, 6.5, 31.5, 1.62], TALL = [8, 1.9, 3, -136, 12, 41.5, 0.92]; // a tall picture sees the house at an angle, so that all of it fits
/** cubic spline through the keys: speed and acceleration without a jump */
const spline = (keys) => {
  const t = keys.map((k) => k[0]), n = t.length, h = t.slice(1).map((x, i) => x - t[i]), M = keys[0].slice(1).map((_, c) => { const y = keys.map((k) => k[c + 1]), a = [0], b = [0], m = new Array(n).fill(0); for (let i = 1; i < n - 1; i++) { const p = 2 * (h[i - 1] + h[i]) - h[i - 1] * a[i - 1]; a[i] = h[i] / p; b[i] = (6 * ((y[i + 1] - y[i]) / h[i] - (y[i] - y[i - 1]) / h[i - 1]) - h[i - 1] * b[i - 1]) / p; } for (let i = n - 2; i > 0; i--) m[i] = b[i] - a[i] * m[i + 1]; return m; });
  return (x, out) => { let i = 0; while (i < n - 2 && x >= t[i + 1]) i++; const B = (x - t[i]) / h[i], A = 1 - B, q = h[i] * h[i] / 6; M.forEach((m, c) => { out[c] = A * keys[i][c + 1] + B * keys[i + 1][c + 1] + ((A * A * A - A) * m[i] + (B * B * B - B) * m[i + 1]) * q; }); return out; };
};
const eyeOf = ([x, y, z, az, el, d]) => { const r = Math.PI / 180, c = d * Math.cos(el * r); return [x + c * Math.cos(az * r), y + c * Math.sin(az * r), z + d * Math.sin(el * r)]; };
/** The finished house: one curve for the camera from the whole cut to the studio, along the courtyard to the rooms at the back and up to the top one, without a stop. Its pace is even, measured by how the picture passes: the way of the point looked at and of the camera, against their distance; soft at both ends (ramp: shares of the time at the start and at the end).
 *  keys: the first pose, then point looked at, place of the camera, fit. u: share of the time -> [x, y, z, azimuth, height angle, distance of a 30 degree lens, fit] */
const route = (first, keys, ramp) => {
  const all = [[...first.slice(0, 3), ...eyeOf(first), first[6]], ...keys]; let t = 0; const p = spline(all.map((k, i) => [t += i ? Math.hypot(k[3] - all[i - 1][3], k[4] - all[i - 1][4], k[5] - all[i - 1][5]) : 0, ...k])), q = [], N = 200, done = [[0, 0]], far = () => Math.hypot(q[3] - q[0], q[4] - q[1], q[5] - q[2]);
  const pace = []; let e = null, sum_ = 0; for (let i = 0; i <= N; i++) { p((i / N) * t, q); if (e) pace.push((Math.hypot(q[0] - e[0], q[1] - e[1], q[2] - e[2]) + 0.4 * Math.hypot(q[3] - e[3], q[4] - e[4], q[5] - e[5])) / far()); e = [...q]; }
  for (let i = 0; i < N; i++) { let v = 0, all_ = 0; for (let k = -24; k <= 24; k++) { const g = 1 + Math.cos((k / 25) * Math.PI); v += g * pace[clamp(i + k, 0, N - 1)]; all_ += g; } done.push([sum_ += v / all_, ((i + 1) / N) * t]); } // it changes slowly along the way
  const back = spline(done), rise = (x) => x * x * x * (1 - x / 2), s = [0];
  return (u, out) => {
    u = clamp(u); const [g, h] = ramp, full = 1 - (g + h) / 2, m = u < g ? g * rise(u / g) : u > 1 - h ? full - h * rise((1 - u) / h) : u - g / 2; p(back((m / full) * sum_, s)[0], q); const d = far(), r = 180 / Math.PI;
    out[0] = q[0]; out[1] = q[1]; out[2] = q[2]; out[3] = Math.atan2(q[4] - q[1], q[3] - q[0]) * r; out[4] = Math.asin((q[5] - q[2]) / d) * r; out[5] = d; out[6] = q[6]; return out;
  };
};
const wayWide = route(FINAL, [[8.8, 2, 3.05, 3.1, -23.0, 5.75, 1.59], [8.0, 2.1, 3.15, 4.6, -18.5, 5.2, 1.56], [10.0, 2.1, 3.2, 8.2, -15.9, 4.85, 1.53], [13.0, 2.1, 3.2, 12.6, -14.7, 4.7, 1.5], [16.2, 2.3, 3.7, 17.0, -12.4, 5.0, 1.5], [17.2, 2.6, 5.3, 18.9, -8.6, 6.3, 1.55], [17.3, 2.7, 6.6, 19.2, -4.9, 7.5, 1.6]], [0.2, 0.16]);
const wayTall = route(TALL, [[6.9, 2, 3.1, -11.2, -21.9, 8.4, 0.94], [6.2, 2.1, 3.15, -2.6, -18.2, 6.3, 0.95], [8.6, 2.1, 3.2, 4.6, -15.9, 5.4, 0.95], [12.9, 2.1, 3.2, 12.0, -14.8, 4.9, 0.95], [16.4, 2.3, 3.7, 17.2, -12.6, 5.1, 0.95], [17.2, 2.6, 5.3, 18.9, -9.2, 6.4, 0.95], [17.3, 2.7, 6.6, 19.2, -6.0, 7.6, 0.95]], [0.2, 0.16]);
export const LENS = Math.tan(Math.PI / 12) * 2; export { CAST, corner, END, view }; const WEIGHT = 0.45; // s before and after a moment over which the camera is averaged
export const TOUR = 9.95, LEAD = TOTAL - at('house', 0.95); // the way along the finished house begins with the light, LEAD seconds before the last step ends, and goes on for TOUR seconds after it
/** One track from the casting to the last room of the finished house: [time, point looked at, azimuth, height angle, distance of a 30 degree lens, fit]. The first shots come from the opening, the last ones from the way along the house. */
const film = (slim, keys, way) => {
  const o = corner(slim), a = shots(slim, WEIGHT).map(([t, x, y, z, ...q]) => [t, x + o[0], y + o[1], z + o[2], ...q]), b = keys.map(([t, ...v]) => [t, ...v.slice(0, 5), Math.log(v[5] * LENS), v[6], 30]), build = track([...a, ...b]), from = TOTAL - LEAD;
  return heavy((T, out) => { if (T < from) return build(T, out); way((T - from) / (LEAD + TOUR), out); out[5] = Math.log(out[5] * LENS); out[7] = 30; return out; }, WEIGHT);
};
const wide = film(false, [
  [at('base', 1.8), 3.4, 1.9, 0.5, -112, 22, 33, 1.5], [at('base', 3.8), 3.4, 1.9, 1.0, -129, 22, 33, 1.4], // the unit waits at the left while the foundation is built
  [H + 0.55, 0.2, 1.95, 3.0, -149, 21, 31, 1.3], [H + 1.6, 1.4, 1.95, 3.3, -156, 25, 32, 1.3], [H + 2.75, 2.2, 1.95, 3.1, -159, 27, 32.5, 1.3], // over the street into the gap: both are seen while the first two units are set
  [H + 5.0, 9.2, 1.95, 4.75, -120, 20, 37.5, 1.6], [FAST_END + 0.6, 9.2, 1.95, 4.75, -120, 20, 37.5, 1.6], // from the side: the camera stands still while the house grows
  [at('walls', 2.6), 8.6, 1.95, 3.9, -119, 20.5, 38.5, 1.6], [at('tubes', 1.2), 8.8, 1.95, 4.2, -117, 24, 37, 1.6], [at('tubes', 2.4), 9.0, 1.95, 4.1, -114, 23, 35.5, 1.6],
  [at('room', 2.0), 9.3, 1.9, 3.3, -107, 13, 33, 1.62], [at('room', 4.4), 9.4, 1.9, 3.05, -103, 9, 32.3, 1.62], [at('house', 0.95), ...FINAL],
], wayWide), tall = film(true, [
  [at('base', 2.8), 2.4, 1.9, 0.5, -140, 27, 40.5, 0.95], // one long swing around the unit
  [H + 0.55, 0.0, 1.95, 3.0, -151, 21, 30, 0.95], [H + 1.6, 1.2, 1.95, 3.3, -158, 25, 30.5, 0.95], [H + 2.75, 2.0, 1.95, 3.1, -161, 27, 31.5, 0.95],
  [H + 5.0, 8.6, 1.95, 4.6, -136, 21.5, 40.5, 0.95], [FAST_END + 0.6, 8.6, 1.95, 4.6, -136, 21.5, 40.5, 0.95],
  [at('walls', 2.6), 8.7, 1.95, 3.9, -137, 22, 41, 0.95], [at('tubes', 1.2), 8.7, 1.95, 4.1, -136, 25, 41, 0.95], [at('tubes', 2.4), 8.6, 1.95, 4.0, -135.5, 24, 40.5, 0.95],
  [at('room', 2.0), 8.3, 1.9, 3.4, -136, 17, 41, 0.94], [at('room', 4.4), 8.1, 1.9, 3.1, -136, 13.5, 41.3, 0.93], [at('house', 0.95), ...TALL],
], wayTall);
/** the camera from the casting to TOTAL + TOUR, as [x, y, z, azimuth, height angle, meters over the height, fit, opening angle] */
export const camera = (T, slim, out) => { (slim ? tall : wide)(T, out); out[5] = Math.exp(out[5]); return out; };
// rooms to fly into: [name, zone in the section plane x0, x1, z0, z1, view on a wide figure, view on a tall one]
export const ROOMS = {
  studio: { zone: [0, 10.5, 1.2, 6.4], wide: [5.6, 2.6, 3.35, -115, 6, 10.5, 1.5], tall: [4.6, 2.6, 3.2, -118, 7, 11, 0.95] },
  court: { zone: [10.5, 14.7, -1.6, 8.2], wide: [12.7, 2.6, 3.4, -104, 5, 11.5, 1.2], tall: [12.7, 2.6, 3.5, -106, 7, 13, 0.75] },
  room: { zone: [14.7, 21, 5.4, 7.9], wide: [17.3, 2.7, 6.55, -76, 7, 6.8, 1.6], tall: [17.2, 2.7, 6.5, -78, 8, 7, 0.95] },
};
export const byStep = (T) => Object.keys(STEPS).find((k) => T < STEPS[k][1]) ?? 'house';
export { byId };
