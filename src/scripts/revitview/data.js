// The model as the kit uses it: lengths in feet, every element with a number, its box, its level and grid, and questions such as { disc: 'P', level: 'Level 2' }.
import { FEET } from './format.js';

/** The language of colors. After the tables US owners publish (FIU, GSA, Port Authority of NY and NJ); red and green are kept for the two parts of a clash, so hot water is orange and fire protection rose. */
export const DISC = {
  A: { name: 'Architecture', color: '#cfccc2' }, S: { name: 'Structure', color: '#9aa1aa' }, P: { name: 'Plumbing', color: '#4fc9e2' }, M: { name: 'Mechanical', color: '#4f93ff' }, E: { name: 'Electrical', color: '#ffe17a' }, FP: { name: 'Fire protection', color: '#e37fa6' },
};
export const SYS = {
  SA: { name: 'Supply air', color: '#4f93ff' }, RA: { name: 'Return air', color: '#ab8cff' }, EA: { name: 'Exhaust air', color: '#93b65c' }, OA: { name: 'Outdoor air', color: '#7fb4ff' },
  CW: { name: 'Domestic cold water', color: '#4fd0e8' }, HW: { name: 'Domestic hot water', color: '#ff9f5a' }, HWR: { name: 'Hot water return', color: '#ffc79a' }, SAN: { name: 'Sanitary', color: '#b98d62' }, V: { name: 'Vent', color: '#d9c39c' }, ST: { name: 'Storm', color: '#7f9f8f' }, G: { name: 'Gas', color: '#d8d36a' },
  FP: { name: 'Fire protection', color: '#e37fa6' }, PWR: { name: 'Power', color: '#ffe17a' }, LTG: { name: 'Lighting', color: '#fff0b3' }, CT: { name: 'Cable tray', color: '#c9b458' }, LV: { name: 'Low voltage', color: '#e8c9ff' },
};
export const TYPE_COLORS = ['#6f9fd8', '#d9a45f', '#7fb77e', '#b58bd0', '#d8c667', '#6fb9b6', '#c98a8f', '#a3a8b3']; // unit types, in the order of the data
export const CLASH = { one: '#ff4036', two: '#2bd964' }; // item 1 and item 2 of a clash; red appears nowhere else
/** the squares in front of a clash, as VDC people know them: New red, Active orange, Reviewed blue, Approved green, Resolved yellow. Proposed: a change is drawn, but not tested yet */
export const STATUS = { New: '#ff4036', Active: '#ff9c33', Proposed: '#ff9c33', Reviewed: '#56b4ff', Approved: '#2bd964', Resolved: '#f3dc4e' };
export const CANVAS = '#222933';
/** status of a clash in a state of the panel { status }: by its own id, by its issue, for all ('*'), or as the model has it */
export const statusOf = (c, s) => s.status?.[c.id] ?? s.status?.[c.issue] ?? s.status?.['*'] ?? c.status;
export const retested = (c, s) => statusOf(c, s) === 'Resolved' || Boolean(s.tested); // the second test has run and this clash was not found again, although its status may wait for an engineer (panel: { tested: 1 })

const as = (v) => (Array.isArray(v) ? v : [v]);
export const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

export async function load(url, signal) { const r = await fetch(url, { signal }); if (!r.ok) throw new Error(`${url}: ${r.status}`); return prepare(await r.json()); }

/** raw: the JSON of tools/ifc2rv.py */
export function prepare(raw) {
  if (raw.format !== 'revitview/1') throw new Error('revitview: not a model of this kit'); const k = FEET[raw.unit ?? 'ft'], pt = (p) => p.map((v) => v * k);
  const blocks = Object.fromEntries(Object.entries(raw.blocks ?? {}).map(([n, list]) => [n, { s: list.map((q) => ({ ...q, m: q.m.map((v) => v * k) })), box: null }])); for (const B of Object.values(blocks)) B.box = bounds([{ s: B.s }]);
  const shape = (s) => (s.u ? { ...s, at: pt(s.at), block: blocks[s.u] } : s.b ? { b: s.b.map(pt), v: s.v?.map(pt), k: s.k } : s.t ? { t: s.t.map(pt), r: Array.isArray(s.r) ? pt(s.r) : s.r * k, R: (s.R ?? 0) * k, k: s.k } : s.p ? { p: s.p.map(pt), v: pt(s.v), k: s.k } : { m: pt(s.m), i: s.i, k: s.k });
  const levels = (raw.levels ?? []).map((l) => ({ ...l, z: l.z * k })).sort((a, b) => a.z - b.z), grids = (raw.grids ?? []).map((g) => ({ ...g, a: pt(g.a), b: pt(g.b) }));
  const types = Object.fromEntries(Object.entries(raw.types ?? {}).map(([n, t], i) => [n, { color: TYPE_COLORS[i % TYPE_COLORS.length], ...(typeof t === 'string' ? { color: t } : t) }]));
  const elements = raw.elements.map((e, i) => ({ ...e, i, s: e.s.map(shape), s2: e.s2?.map(shape), ...(e.lights && { lights: e.lights.map((l) => ({ ...l, at: pt(l.at), box: pt(l.box) })) }) })), byId = new Map(elements.map((e) => [e.id, e])); for (const e of elements) e.box = bounds([e]);
  for (const e of elements.filter((x) => x.s2)) { const g = { ...e, id: `${e.id}~old`, i: elements.length, ghost: true, s2: undefined, lights: undefined, old: e }; g.box = bounds([g]); e.twin = g; elements.push(g); } // a part that moves leaves a faint copy in its old place (steps.js: move)
  const M = { ...raw, schedule: raw.schedule && inFeet(raw.schedule, raw.unit ?? 'ft'), unit: 'ft', metric: raw.metric ?? raw.unit !== 'ft', levels, grids, types, elements, byId, feet: k };
  M.box = raw.box ? pt(raw.box) : bounds(elements.filter((e) => !e.far && !e.ghost)); M.pick = (q) => pick(M, q); M.level = (z, slack = 0.5) => levels.filter((l) => l.z <= z + slack).pop() ?? levels[0]; M.cross = (p) => crossing(grids, p);
  M.clashes = (raw.clashes ?? []).map((c) => { const at = pt(c.at), lv = c.level ?? M.level(at[2])?.name, g = c.grid ?? M.cross(at); return { status: 'New', ...c, at, level: lv, grid: g, distance: (c.distance ?? 0) * k, A: byId.get(c.a), B: byId.get(c.b) }; }); M.retest = M.clashes.some((c) => c.now); // retest: the data knows the second test, so a resolved pair shows no overlap any more
  return M;
}

/** lengths of a story in the unit of its model -> feet. Points, steps and boxes are lists of numbers (`at: 1.2` in a move is a time and stays), single lengths have names of their own; sheets measure paper in inches under other names (on, size, scale, widths) */
const PLACES = new Set(['at', 'a', 'b', 'off', 'box', 'see', 'section', 'from', 'by', 'inside', 'touches', 'round', 'pts', 'to', 'look', 'site', 'stand', 'stage', 'narrow']), SINGLE = new Set(['round', 'past', 'air', 'lift', 'mast', 'jib', 'back', 'foot', 'reach', 'gap', 'floor', 'eye']);
export function inFeet(story, unit = story.unit ?? 'ft') { const k = FEET[unit], all = (v) => (typeof v === 'number' ? v * k : Array.isArray(v) ? v.map(all) : v), walk = (o) => (Array.isArray(o) ? o.map(walk) : o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).map(([n, v]) => [n, (typeof v === 'number' ? SINGLE.has(n) : PLACES.has(n) && Array.isArray(v) && v.flat(3).every((x) => typeof x === 'number')) ? all(v) : walk(v)])) : o); return { ...walk(story), unit: 'ft' }; }
/** length of a pipe, duct or conduit along its line, in feet; run 2: its second route */
export const lengthOf = (e, run = 1) => (run === 2 && e.s2 ? e.s2 : e.s).reduce((s, q) => s + (q.t ? q.t.slice(1).reduce((l, p, i) => l + Math.hypot(...p.map((v, a) => v - q.t[i][a])), 0) : 0), 0);

/** smallest box around some elements: [x0, x1, y0, y1, z0, z1]; run 2: around their second route */
export function bounds(list, run = 0) {
  const o = [1e9, -1e9, 1e9, -1e9, 1e9, -1e9], put = (p, r = 0) => { for (let a = 0; a < 3; a++) { o[2 * a] = Math.min(o[2 * a], p[a] - r); o[2 * a + 1] = Math.max(o[2 * a + 1], p[a] + r); } };
  for (const e of list) for (const s of run === 2 ? e.s2 ?? e.s : run === 1 ? e.s : [...e.s, ...(e.s2 ?? [])]) {
    if (s.u) { const b = s.block.box, a = ((s.r ?? 0) * Math.PI) / 180; for (const x of [b[0], b[1]]) for (const y of [b[2], b[3]]) { const q = s.m ? -x : x; put([q * Math.cos(a) - y * Math.sin(a) + s.at[0], q * Math.sin(a) + y * Math.cos(a) + s.at[1], b[4] + s.at[2]]); put([q * Math.cos(a) - y * Math.sin(a) + s.at[0], q * Math.sin(a) + y * Math.cos(a) + s.at[1], b[5] + s.at[2]]); } } else if (s.b) for (const b of s.b) { put([b[0], b[2], b[4]]); put([b[1], b[3], b[5]]); } else if (s.t) for (const p of s.t) put(p, Array.isArray(s.r) ? Math.max(...s.r) / 2 : s.r); else if (s.p) for (const p of s.p) { put(p); put(p.map((v, a) => v + s.v[a])); } else for (let i = 0; i < s.m.length; i += 3) put(s.m.slice(i, i + 3));
  }
  return o;
}

/** elements that answer a question: 'all', an id, a list of ids, a function, or { field: value or list, not: {...}, inside: box, touches: box } */
export function pick(M, q) {
  const real = M.real ??= M.elements.filter((e) => !e.ghost); if (!q || q === 'all') return real; if (typeof q === 'function') return real.filter(q); if (typeof q === 'string') return M.byId.has(q) ? [M.byId.get(q)] : [];
  if (Array.isArray(q)) return [...new Set(q.flatMap((x) => pick(M, x)))]; const { not, inside, touches, ...want } = q, tests = Object.entries(want).map(([f, v]) => [f, new Set(as(v))]), out = not ? new Set(pick(M, not)) : null;
  return real.filter((e) => tests.every(([f, s]) => s.has(e[f])) && !out?.has(e) && (!inside || [0, 1, 2].every((a) => e.box[2 * a] >= inside[2 * a] - 0.02 && e.box[2 * a + 1] <= inside[2 * a + 1] + 0.02)) && (!touches || [0, 1, 2].every((a) => e.box[2 * a + 1] > touches[2 * a] && e.box[2 * a] < touches[2 * a + 1])));
}

/** nearest crossing of two grid lines, as a clash list names it: B-4 */
function crossing(grids, p) {
  const far = (g) => { const d = [g.b[0] - g.a[0], g.b[1] - g.a[1]], l = Math.hypot(...d); return Math.abs((p[0] - g.a[0]) * d[1] - (p[1] - g.a[1]) * d[0]) / l; }, near = (list) => list.reduce((a, g) => (!a || far(g) < far(a) ? g : a), null);
  const flat = (g) => Math.abs(g.b[0] - g.a[0]) > Math.abs(g.b[1] - g.a[1]), u = near(grids.filter((g) => /^[A-Z]/i.test(g.name))), v = near(grids.filter((g) => /^\d/.test(g.name))); if (u && v) return `${u.name}-${v.name}`;
  const a = near(grids.filter(flat)), b = near(grids.filter((g) => !flat(g))); return [a, b].filter(Boolean).map((g) => g.name).join('-');
}

/** color of an element: by 'disc', 'sys' (then discipline) or 'type' (unit types) */
export function colorOf(M, e, by = 'sys') { return rgb((by === 'type' && M.types[e.utype]?.color) || (by !== 'disc' && e.color) || (by !== 'disc' && SYS[e.sys]?.color) || DISC[e.disc]?.color || '#b9bcc2'); }
