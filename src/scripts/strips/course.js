// The eight measured states of the six strips and the 57 measured changes (strips.json, from the measurements), the clock that runs through the states,
// and the floor plan of the changes. What lies between two states was not recorded; it is filled in here. No three.js in this file. Units: mm, 1/mm, s.
import data from './strips.json';
import { clamp, lerp } from '../printcell/pack.js';

export const { length: LONG, width: WIDE, thickness: THICK, states: STATES, changes: CHANGES } = data, LAST = STATES.length - 1, BOX = 304;
export const PLACE = THICK.map((_, i) => 46 * i - 133); // clamps in a row that stays inside the box however the strips bend
export const soft = (u) => { u = clamp(u); return u * u * u * (u * (6 * u - 15) + 10); };
export const inBox = (i) => STATES[i].rh === null; // measured just out of the wet chamber
export const tip = (k, s = LONG) => (Math.abs(k) < 1e-7 ? 0 : (1 - Math.cos(s * k)) / k); // how far the free end is off the straight line, + = to the left, the wood on the inside

// ---- the clock: at every state a rest, then the way to the next one; longer where the wet chamber comes or goes
const REST = [2.2, 1.9, 2, 2, 2, 2.7, 3, 4], way = (i) => (inBox(i) === inBox(i + 1) ? 1.6 : 2.4), BEGIN = [];
export const TOTAL = REST.reduce((t, r, i) => { BEGIN[i] = t; return t + r + (i < LAST ? way(i) : 0); }, 0);
/** seconds -> place on the bar: whole numbers are measured states, what is between them is the way */
export function barAt(T) { let i = LAST; while (i && BEGIN[i] > T) i -= 1; return i === LAST ? LAST : i + clamp((T - BEGIN[i] - REST[i]) / way(i)); }
/** the end of the rest at state i, when the strips start to move */
export const leaves = (i) => BEGIN[i] + REST[i];
export function timeAt(s, rested = 0) { const i = Math.min(LAST, Math.floor(s)), u = s - i; return u > 0 ? BEGIN[i] + REST[i] + u * way(i) : BEGIN[i] + rested; }

// ---- the six strips at a place on the bar
const damp = STATES.map((q) => THICK.map((_, j) => (q.mc ? clamp((q.mc[j] - 8) / 21) ** 0.7 : 0))); // how dark the wood is: from the moisture measured in each strip
export function pose(s) {
  const i = Math.min(LAST, Math.floor(s)), n = Math.min(LAST, i + 1), u = s - i, a = STATES[i], b = STATES[n], A = inBox(i), B = inBox(n), v = A === B ? u : clamp((u - 0.3) / 0.7); // first the chamber, then the wood
  const go = THICK.map((_, j) => soft(v * 1.1 - j * 0.02)), k = THICK.map((_, j) => lerp(a.k[j], b.k[j], go[j])), most = (f) => k.map((now, j) => f(now, ...STATES.slice(0, i + 1).map((q) => q.k[j])));
  return { k, wet: THICK.map((_, j) => lerp(damp[i][j], damp[n][j], go[j])), left: most(Math.max), right: most(Math.min), box: A && B ? 1 : B ? soft(u / 0.5) : A ? 1 - soft((u - 0.08) / 0.5) : 0, mist: A && B ? 1 : B ? soft((u - 0.35) / 0.6) : A ? 1 - soft(u / 0.24) : 0 };
}

// ---- floor plan: thickness from left to right, change of moisture (without its sign) from front to back; strips that would touch stand a little apart
export const PLAN = { wide: 220, deep: 26, x: (t) => (t - 5.5) * 220, y: (m) => 130 + m * 26, ticks: { t: [4, 5, 6, 7], m: [0, 8, 16, 24] }, side: [3.72, 7.46], ends: [-0.6, 25.4] };
const APART = { 0: [0.9, -2.7], 2: [14.1, -2.2], 3: [7.2, -4.5], 4: [-12.7, 1.7], 23: [-12.7, -7.2], 24: [-0.4, 0.3], 25: [12.7, 1], 26: [1.4, -1.7], 27: [-3.4, 1.2], 30: [3.2, -1.3], 31: [3.6, -3], 34: [-3.5, -1.7], 37: [-1.9, 3.2], 38: [-5.7, -3.1], 40: [10.7, 16.8], 42: [8.5, -18.7], 44: [-7.2, -18.7], 51: [-3.1, -0.9], 54: [-19.8, 18.7], 56: [6.6, -0.3] }; // mm; at most 3% of an axis, only as far as nothing touches
export const SPOTS = CHANGES.map((c, n) => [PLAN.x(c.t) + (APART[n]?.[0] ?? 0), PLAN.y(Math.abs(c.dmc)) + (APART[n]?.[1] ?? 0)]);
export const BY_BEND = CHANGES.map((_, n) => n).sort((a, b) => CHANGES[a].dk - CHANGES[b].dk); // from the smallest bend to the largest
export const ORDER = [...CHANGES.keys()].sort((a, b) => (CHANGES[b].run === 'b3-2') - (CHANGES[a].run === 'b3-2') || a - b); // the strips as they are drawn: the first six are the ones in the clamps
// The strips leave the clamps one after the other, those for the back of the plan first; each lands and then bends.
const LIFT = 0.7, SPAN = 1.9, FLY = 1.2, BEND = 1.3, turn = [...CHANGES.keys()].sort((a, b) => SPOTS[b][1] - SPOTS[a][1]), rank = turn.reduce((o, n, r) => { o[n] = r / (turn.length - 1); return o; }, []);
export const SPREAD = LIFT + SPAN + FLY + BEND; // s, until the last one has its bend
export function flight(n, t) { const from = LIFT + rank[n] * SPAN; return { u: clamp((t - from) / FLY), bend: soft((t - from - FLY * 0.8) / BEND), out: t > from }; }

/** Two changes alike in thickness and moisture; one of them bends twice as much as the other (batch 4, first run, strips 2 and 4). */
export const PAIR = [2, 4].map((n) => CHANGES.findIndex((c) => c.run === 'b4-1' && c.strip === n));

// ---- numbers in words, for the page as it is built and for the live figure. W: the words of the figure in projects.yaml
export const mm = (k, W) => { const r = 1 / Math.max(1e-9, Math.abs(k)); return r > 5000 ? W.flat : r < 1000 ? `${Math.round(r)} mm` : `${(r / 1000).toFixed(1)} m`; };
/** what was measured in a state: the air, the wood of all six strips, the tightest bend */
export function stateLine(i, W) {
  const { rh, mc, k } = STATES[i], a = mc && Math.round(Math.min(...mc)), b = mc && Math.round(Math.max(...mc)), part = (name, v, more = '') => `<span><b>${name}</b> ${v}${more && `<i> ${more}</i>`}</span>`;
  return [part(W.air, ...(rh === null ? [W.chamber] : [`${rh}%`, W.humidity])), part(W.wood, mc ? `${a}–${b}%` : W.below, W.moisture), part(W.radius, mm(Math.max(...k.map(Math.abs)), W))].join(' ');
}
export const stripLine = (i, j, W) => { const { mc, k } = STATES[i]; return `${W.strip} ${j + 1}: ${THICK[j].toFixed(1)} mm ${W.thick}, ${mc ? `${Math.round(mc[j])}% ${W.moisture}` : `${W.moisture} ${W.below}`}, ${Math.abs(k[j]) < 2e-4 ? W.flat : `${W.bend} ${mm(k[j], W)}`}`; };
export const changeLine = (n, W) => { const c = CHANGES[n]; return `${(c.t + 1e-6).toFixed(1)} mm ${W.thick}, ${Math.abs(c.dmc).toFixed(Math.abs(c.dmc) < 1 ? 1 : 0)} ${W.points}, ${W.bend} ${mm(c.dk, W)}`; };
/** a strip as a small SVG arc from its foot at 0,0; k: curvature, f: units per mm */
export function arc(k, f) { const a = Math.abs(k), t = tip(k), z = a < 1e-6 ? LONG : Math.sin(a * LONG) / a, r = f / Math.max(a, 1e-5), n = (v) => +v.toFixed(2); return `M0 0A${n(r)} ${n(r)} 0 0 ${k > 0 ? 0 : 1} ${n(-t * f)} ${n(-z * f)}`; }
