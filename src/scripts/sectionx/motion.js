// How the house is built, as a function of time (s): place of every part, crane, trucks, near neighbour, section cut, daylight, camera.
// Order of the steps after the drawing "Building process simulation" of 2017. Any moment can be drawn on its own; the clearance test samples it.
import { clamp, lerp, smooth } from '../printcell/pack.js';
import { BAY, byId, GARDEN, parts, STREET, tubes, units } from './house.js';
import { corner, END, FIRST, FOOT, LEN as OPENING, TIMES, view, YARD_X } from './unit/film.js'; // the first two steps: one unit in its layers, and how it is cast

const LEN = { ...OPENING, base: 7.5, hoist: 22.6, walls: 4.6, tubes: 7.5, room: 5.6, house: 4.2 }, SLOW = { base: LEN.base / 4.2, tubes: LEN.tubes / 3 }; // SLOW: the foundation and the steel tubes run slower than the times written below, all of their parts and the camera by the same factor
export const STEPS = {}; let sum = 0; for (const [k, n] of Object.entries(LEN)) { STEPS[k] = [sum, sum + n]; sum += n; } export const TOTAL = sum;
const at = (k, t = 0) => STEPS[k][0] + t * (SLOW[k] ?? 1), soft = (u) => { u = clamp(u); return u * u * u * (u * (6 * u - 15) + 10); }, out3 = (u) => 1 - (1 - clamp(u)) ** 3, span = (T, a, b) => clamp((T - a) / (b - a));

// ---- the hoisting: two units in full, sixteen in quick time, the last one in full again. The first one is the unit that was cast before; it stands on the street. The second comes by truck.
const H = STEPS.hoist[0], ROW = 0.4, PAIR = [[0.45, 7.6], [9.75, 13.45]].map((q) => q.map((v) => H + v)), FAST = H + 13.7, FAST_END = FAST + ROW * 16; export const TRUCK_X = -6.15, TIP = 15.6, CRANE = { x: 30.4, y: 1.95, z: GARDEN + 2.75 };
const middle = [FIRST, 'low_4', 'low_2', 'low_1', 'low_0'].map((id) => byId[id]), queue = [...middle, ...units.filter((p) => !middle.includes(p))]; // the middle of the house first, as in the drawing
export const lifts = queue.map((p, k) => {
  const xc = p.x + BAY / 2, slow = k < 2 || k === units.length - 1, t0 = k < 2 ? PAIR[k][0] : k < 18 ? FAST + ROW * (k - 2) : FAST_END, t1 = k < 2 ? PAIR[k][1] : k < 18 ? t0 + 0.3 : t0 + 2.05;
  return { p, k, xc, slow, yard: k === 0, truck: k === 1, t0, t1, top: k < 2 ? 4.45 : k < 18 ? 2.6 : 3.1, side: k < 18 ? (k > 1 && k < 5 ? -0.2 : 0.2) : 0.42 }; // side: it comes down a little beside its place, away from the neighbor that stands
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
/** what hangs on the hook at time T: load centre x, height of the top of the walls, and which unit */
const w0 = { x: 0, z: 0 }, w1 = { x: 0, z: 0 };
function hook(T, o) {
  let k = 0; while (k + 1 < lifts.length && T >= lifts[k + 1].t0) k++; const l = lifts[k], n = lifts[k + 1];
  if (T <= l.t1 + 0.001 || !n) { way(l, Math.min(T, l.t1), w0); o.x = l.xc + w0.x; o.z = l.p.z1 + w0.z; o.k = T <= l.t1 ? k : -1; if (!n && T > l.t1) o.z += 2.8 * soft(span(T, l.t1 + 0.12, l.t1 + 1.15)); return o; }
  way(l, l.t1, w0); way(n, n.t0, w1); const a = l.t1 + (l.slow ? 0.22 : 0), v = span(T, a, n.t0 - (n.truck ? 0.12 : 0)), u = n.truck ? soft(span(v, 0.12, 0.86)) : soft(v), arc = l.slow && n.truck ? 5.2 * soft(span(v, 0, 0.42)) * (1 - soft(span(v, 0.6, 1))) : (l.slow ? 1.2 : 0.3) * Math.sin(Math.PI * u); // empty frame on its way to the next unit
  o.x = lerp(l.xc + w0.x, n.xc + w1.x, u); o.z = lerp(l.p.z1 + w0.z, n.p.z1 + w1.z, u) + arc; o.k = -1; return o;
}
// the load swings behind the tip of the boom: a damped pendulum, driven by the acceleration of the hook, solved once and read by time
const DT = 1 / 240, swing = (() => {
  const n = Math.ceil((LEN.hoist + 1.5) / DT), a = new Float32Array(n), s = { x: 0 }; let th = 0, v = 0, x0 = null, x1 = null;
  for (let i = 0; i < n; i++) { const T = H + i * DT; hook(T, s); const acc = x0 === null ? 0 : (s.x - 2 * x1 + x0) / (DT * DT); x0 = x1 ?? s.x; x1 = s.x; let l = lifts[0]; for (const q of lifts) if (T >= q.t0 - 0.01) l = q; const near = l.slow ? span(T, l.t0 + 0.62 * (l.t1 - l.t0), l.t0 + 0.88 * (l.t1 - l.t0)) : 1, on = T > l.t0 && T < l.t1 && l.slow, w = 2.5 + 4 * near, z = (l.slow ? 0.18 : 0.6) + 0.7 * near, e = (T - l.t0) / (l.t1 - l.t0); v += (-w * w * th - 2 * z * w * v - (on ? 0.026 * clamp(acc, -20, 20) : 0)) * DT; th += v * DT; if (l.slow && e >= 0.97) th = v = 0; a[i] = l.slow ? th * (1 - smooth((e - 0.8) / 0.17)) : th; } // hands steady the load over the last decimeters: it touches down upright
  return a;
})();
const swingAt = (T) => { const i = clamp((T - H) / DT, 0, swing.length - 1.001), k = Math.floor(i); return lerp(swing[k], swing[k + 1], i - k); };
const release = (T) => { let u = 0; for (const l of lifts) if (l.slow) u = Math.max(u, smooth(span(T, l.t0 - 0.3, l.t0 + 0.12)) * (1 - smooth(span(T, l.t1 - 0.06, l.t1 + 0.2)))); return T > FAST - 0.1 && T < FAST_END ? 0.5 : u; }; // share of the weight on the ropes
/** crane at time T: tip of the boom, hook, lifting frame, weight on the ropes; there = how far it stands on the site (it drives off at the end) */
export function crane(T, o) {
  hook(Math.max(T, H), o); const w = release(T); o.load = w; o.tilt = swingAt(T); o.yaw = o.k >= 0 ? lifts[o.k].slow ? 0.022 * Math.sin(2.1 * (T - lifts[o.k].t0)) * smooth((o.z - lifts[o.k].p.z1 - 0.3) / 2.5) : 0 : 0;
  o.tipZ = TIP - 0.32 * w * clamp((CRANE.x - o.x) / 36); o.tipX = o.x; o.frameZ = o.z + 0.34; o.away = 18 * soft(span(T, at('walls', 0.5), at('walls', 2.6))) + 18 * (1 - soft(span(T, at('base', 0.9), at('base', 3.0)))); o.on = T > at('base', 0.9) && T < at('walls', 2.6); o.stow = Math.max(soft(span(T, END_LIFT + 0.95, END_LIFT + 2)), 1 - soft(span(T, at('base', 2.6), H - 0.02))); return o;
}
/** a truck brings the second unit along the street: shift along the street, height of the bed */
export function truck(T, o) {
  const l = lifts[1], come = lifts[0].t0 + 5.6, here = l.t0 - 0.9, go = l.t0 + 0.9, gone = go + 2;
  o.y = T < here ? -30 * (1 - out3(span(T, come, here))) : 32 * span(T, go, gone) ** 2; o.on = T > come && T < gone; o.nod = T > here - 0.25 ? 0.012 * Math.exp(-5 * (T - here + 0.25)) * Math.sin(16 * (T - here + 0.25)) : 0; o.bed = SAG * smooth(span(T, l.t0 - 0.2, l.t0 + 0.12)); return o;
}
export const QUICK = FAST - 0.35; // from here on the units follow in quick time and the near house is hidden
export const neighbour = (T) => smooth(span(T, H - 0.95, H + 0.2)) * (1 - smooth(span(T, QUICK, FAST + 0.9))); // height of the near house, 1 = full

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
const PACE = { base: SLOW.base, beams: SLOW.base, strip: SLOW.base, rails: SLOW.tubes }; for (const p of parts) if (!p.unit) { const [t, d, x, y, z] = plan(p); Object.assign(p, { at: t, dur: d * (PACE[p.step] ?? 1), from: [x, y, z] }); }
export const DUG = at('base', 1.1); // by then the pit for the back part is open
export const TREE = { at: at('walls', 1.95), dur: 0.85, from: [0, 0, 9] }, CAR = { at: at('room', 2.6), dur: 1.7, from: [-15, 0, 0] }, FOLK = { at: STEPS.house[0] + 0.2, dur: 0.5, from: [0, 0, 0] };
/** Where a part is: shift from its final place, tilt and turn of a hanging load, gold while it is being set, how far it has appeared. */
export function place(p, T, o) {
  o.x = o.y = o.z = o.tilt = o.yaw = 0; o.gold = 0; o.a = 1; o.on = true;
  if (p.lift) {
    const l = p.lift; if (l.yard && T < l.t0) { o.x = TRUCK_X - l.xc; o.z = YARD; o.on = T > END - 1; return o; }
    if (l.truck && T < l.t0) { const t = truck(T, o); o.y = t.y; o.x = TRUCK_X - l.xc; o.z = BED - p.z0 - 0.006 + Math.min(o.bed, 0); o.on = t.on; return o; }
    if (T < l.t0) { o.on = false; return o; }
    if (T < l.t1) { way(l, T, o); o.a = l.truck || l.yard ? 1 : smooth((T - l.t0) / 0.09); const th = swingAt(T), L = TIP - p.z1 - o.z; o.x += th * L; o.tilt = th; o.yaw = l.slow ? 0.022 * Math.sin(2.1 * (T - l.t0)) * smooth((o.z - 0.3) / 2.5) : 0; o.gold = l.k < 2 ? smooth(((T - l.t0) / (l.t1 - l.t0) - 0.66) / 0.16) : 1; /* the first two hang in the color of concrete and turn gold on the way down into the gap */ } else o.gold = 1 - smooth((T - l.t1 - 0.1) / (l.slow ? 0.8 : 0.9));
    return o;
  }
  const u = (T - p.at) / p.dur; if (u <= 0) { o.on = false; return o; }
  if (u < 1) { const [x, y, z] = p.from; if (z > 2 && x) { const v = 1 - smooth((u - 0.76) / 0.24); o.x = x * v; o.z = z * (1 - out3(u / 0.76)); o.a = smooth(u / 0.16); o.gold = 1; return o; } /* down in the courtyard, then sideways into the opening */ const side = Math.abs(x) + Math.abs(y) > 0.5, e = 1 - (side ? out3(u / 0.88) : out3(u)), d = side ? 1 - smooth((u - 0.88) / 0.12) : e; o.x = x * e; o.y = y * e; o.z = z * d; o.a = smooth(u / 0.16); o.gold = 1; } else o.gold = 1 - smooth((T - p.at - p.dur - 0.12) / 0.6);
  return o;
}
/** steel tubes: every pair sinks through the holes of the walls */
export const TUBE = tubes.map(([x, foot, top], i) => ({ x, foot, top, at: at('tubes', 0.1 + 0.075 * (i % 12) + (i > 11 ? 0.18 : 0)), dur: 1.25 * SLOW.tubes }));
export function tubePlace(t, T, o) { const u = (T - t.at) / t.dur; o.on = u > 0; o.a = smooth(u / 0.12); o.z = 2.7 * (1 - soft(u * 0.94 + 0.06)); o.gold = u < 1 ? 1 : 1 - smooth((T - t.at - t.dur - 0.15) / 0.7); return o; }

// ---- section cut, light, camera
export const cut = (T) => (T <= at('room', 0.05) ? -60 : lerp(-13.5, 24.5, soft(span(T, at('room', 0.05), at('room', 1.9))))); // everything in front of the section plane is gone up to this x
export const SWAP = STEPS.cast[0] + TIMES.join[0], site = (T) => smooth(span(T, SWAP, END + 0.7)); // the street lies in the dark while the unit is made; from SWAP on it comes out
export const lights = (T) => lerp(-6, 27, smooth(span(T, STEPS.house[0] + 0.1, STEPS.house[0] + 2.1))); // the lamps go on from the street to the garden
export const dusk = (T) => smooth(span(T, STEPS.house[0] - 0.2, STEPS.house[0] + 1.9));
/** direction to the sun: it stands still, so that the light never flickers, however fast the film runs */
const AZ = -62 * Math.PI / 180, EL = 0.93; export const SUN = [Math.cos(EL) * Math.cos(AZ), Math.cos(EL) * Math.sin(AZ), Math.sin(EL)];

const track = (keys) => { // monotone cubic through the keys: no overshoot, no kink
  const t = keys.map((k) => k[0]), n = keys.length, d = keys[0].length - 1, h = t.slice(1).map((x, i) => x - t[i]), S = h.map((q, i) => Array.from({ length: d }, (_, c) => (keys[i + 1][c + 1] - keys[i][c + 1]) / q));
  const M = keys.map((_, i) => Array.from({ length: d }, (_, c) => { if (!i || i === n - 1) return 0; const a = S[i - 1][c], b = S[i][c]; if (a * b <= 0) return 0; const p = 2 * h[i] + h[i - 1], q = h[i] + 2 * h[i - 1]; return (p + q) / (p / a + q / b); }));
  return (x, out) => { x = clamp(x, t[0], t[n - 1]); let i = 0; while (i < n - 2 && x >= t[i + 1]) i++; const q = h[i], u = (x - t[i]) / q, u2 = u * u, u3 = u2 * u; for (let c = 0; c < d; c++) out[c] = (2 * u3 - 3 * u2 + 1) * keys[i][c + 1] + (u3 - 2 * u2 + u) * q * M[i][c] + (3 * u2 - 2 * u3) * keys[i + 1][c + 1] + (u3 - u2) * q * M[i + 1][c]; return out; };
};
// point looked at (m), azimuth and height angle (deg), distance (m), width / height that has to fit
export const FINAL = [9.5, 1.9, 2.95, -96, 6.5, 31.5, 1.62], TALL = [8, 1.9, 3, -136, 12, 41.5, 0.92]; // a tall picture sees the house at an angle, so that all of it fits
const K = (T, ...v) => [T, ...v], LENS = Math.tan(Math.PI / 12) * 2, start = (slim) => { const v = view(END, slim, []), o = corner(slim); return K(END, v[0] + o[0], v[1] + o[1], v[2] + o[2], v[3], v[4], v[5] / LENS, v[6]); }; // where the camera of the casting comes to rest
export { corner, END, LENS, view };
export const wide = track([
  start(false), K(at('base', 1.5), 5.2, 1.9, -0.3, -116, 25, 36, 1.5), K(at('base', 3.2), 5.4, 1.9, -0.2, -118, 25, 36.5, 1.5), // the unit waits at the left while the foundation is built
  K(H + 0.35, -4.7, 1.95, 1.3, -146, 12, 17.5, 1.25), K(H + 1.05, -4.4, 1.95, 2.3, -147, 12, 19, 1.25), K(H + 2, -2.4, 1.95, 5.0, -150, 14, 23, 1.25), K(H + 3.4, 2.4, 1.95, 5.0, -152, 24, 24, 1.25), K(H + 5.4, 5.6, 1.95, 3.7, -168, 35, 23, 1.25), K(H + 7.5, 5.8, 1.95, 3.2, -169, 36, 23.5, 1.25), K(H + 9.7, 0.2, 1.95, 2.9, -150, 25, 31, 1.3), K(H + 11.3, 3.6, 1.95, 4.7, -153, 27, 28, 1.3), K(H + 12.9, 7.0, 1.95, 3.7, -158, 33, 25.5, 1.3),
  K(FAST + 1.6, 7.5, 1.95, 4.2, -122, 20, 36, 1.6), K(FAST_END - 0.4, 9.5, 1.95, 4.5, -116, 18, 36, 1.6), K(STEPS.hoist[1] - 0.5, 11.5, 1.95, 4.8, -112, 17, 34, 1.55),
  K(at('walls', 2.4), 7.9, 1.95, 3.3, -124, 20, 40, 1.6), K(at('tubes', 0.6), 8.5, 1.95, 4.2, -122, 27, 37, 1.6), K(at('tubes', 2.6), 9, 1.95, 4.2, -114, 25, 35, 1.6),
  K(at('room', 1.6), 9.4, 1.9, 3.2, -108, 13, 33, 1.62), K(at('room', 4.6), 9.4, 1.9, 3.1, -101, 10, 32.5, 1.62), K(TOTAL, ...FINAL),
]);
export const tall = track([
  start(true), K(at('base', 1.5), 6.8, 1.9, -0.6, -132, 30, 36, 0.95), K(at('base', 3.2), 7.8, 1.9, 0, -136, 29, 37, 0.95),
  K(H + 0.35, -4.9, 1.95, 1.8, -148, 13, 17, 0.95), K(H + 1.05, -4.6, 1.95, 2.8, -149, 13, 18.5, 0.95), K(H + 2, -2.6, 1.95, 5.0, -152, 15, 22, 0.95), K(H + 3.4, 2.4, 1.95, 5.0, -154, 25, 23, 0.95), K(H + 5.4, 5.6, 1.95, 3.8, -169, 36, 22, 0.95), K(H + 7.5, 5.8, 1.95, 3.4, -170, 37, 22.5, 0.95), K(H + 9.7, 0.4, 1.95, 3.0, -154, 27, 30, 0.95), K(H + 11.3, 3.6, 1.95, 4.7, -155, 28, 27, 0.95), K(H + 12.9, 7.0, 1.95, 3.7, -160, 34, 24.5, 0.95),
  K(FAST + 1.6, 7.4, 1.95, 4.0, -138, 22, 37, 0.95), K(FAST_END - 0.4, 8.8, 1.95, 4.4, -136, 21, 40, 0.95), K(STEPS.hoist[1] - 0.5, 9.2, 1.95, 4.5, -136, 21, 40.5, 0.95),
  K(at('walls', 2.4), 8.6, 1.95, 3.5, -138, 22, 41, 0.95), K(at('tubes', 0.6), 8.7, 1.95, 4.1, -137, 27, 41, 0.95), K(at('tubes', 2.6), 8.7, 1.95, 4.0, -135, 25, 40, 0.95),
  K(at('room', 1.6), 8.4, 1.9, 3.4, -136, 18, 41, 0.95), K(at('room', 4.6), 8.1, 1.9, 3.1, -136, 14, 41, 0.93), K(TOTAL, ...TALL),
]);
// the finished house: a slow way along the rooms and back, share of the way -> pose
export const tourWide = track([K(0, ...FINAL), K(0.09, ...FINAL), K(0.34, 6.2, 2.1, 3.3, -107, 5, 17.5, 1.55), K(0.5, 11.6, 2.1, 3.5, -97, 4, 17, 1.5), K(0.7, 16.6, 2.1, 3.9, -82, 5, 17.5, 1.5), K(0.93, 10.2, 1.9, 3.1, -92, 6.5, 30.5, 1.62), K(1, ...FINAL)]);
export const tourTall = track([K(0, ...TALL), K(0.09, ...TALL), K(0.3, 4.6, 2.1, 3.3, -116, 7, 16.5, 0.95), K(0.48, 11.4, 2.1, 3.5, -101, 5, 16.5, 0.95), K(0.68, 16.8, 2.1, 3.9, -84, 6, 16, 0.95), K(0.93, 8.3, 1.9, 3.1, -131, 11.5, 39.5, 0.92), K(1, ...TALL)]);
// rooms to fly into: [name, zone in the section plane x0, x1, z0, z1, view on a wide figure, view on a tall one]
export const ROOMS = {
  studio: { zone: [0, 10.5, 1.2, 6.4], wide: [5.6, 2.6, 3.35, -115, 6, 10.5, 1.5], tall: [4.6, 2.6, 3.2, -118, 7, 11, 0.95] },
  court: { zone: [10.5, 14.7, -1.6, 8.2], wide: [12.7, 2.6, 3.4, -104, 5, 11.5, 1.2], tall: [12.7, 2.6, 3.5, -106, 7, 13, 0.75] },
  room: { zone: [14.7, 21, 5.4, 7.9], wide: [17.3, 2.7, 6.55, -76, 7, 6.8, 1.6], tall: [17.2, 2.7, 6.5, -78, 8, 7, 0.95] },
};
export const byStep = (T) => Object.keys(STEPS).find((k) => T < STEPS[k][1]) ?? 'house';
export { byId };
