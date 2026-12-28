// The film of the corner: where every layer is at a time. The two glass walls slide off, each along its own plane, and what hangs between the columns is drawn up out of the picture; only one unit of
// beams, floor and stair stays in sight. It comes down slowly, layer by layer. The next three follow, each as a whole, and with the last one the roof, which waits above. It opens over its timber
// deck, closes, comes down, and the walls slide shut. The foundation is seen only in its own group (groups.js). Scene units, as in corner-parts.js.
import { LAYERS } from './corner-parts.js';
import { CORNER as F, SEATED } from './steps.js';

export const WAIT = 235, SIDE = [590, 266]; // how far the roof waits above its place; how far the front wall slides along the front, and the end wall along the end
const HIGH = 1150, HANGS = { tray: 128, hang: 140, duct: 146, joist: 168, front: 168, side: 168, clt: 262, wood: 284, finish: 300, trim: 316, guard: 316, string: 396, step: 420, rail: 446, pane: 446 }; // above the picture; how far the layers of the first unit hang above their places
const SITS = { frame: [0, 0.42], floor: [0.2, 0.46], flight: [0.46, 0.54] }; // the first unit: when its frame, its floor and its stair set off, how long they take (shares of its time)
const OPENS = { woolR: 88, vaporR: 104, purlin: 186, anchor: 186, sheet: 214, gutter: 214, flash: 214, curb: 326, infill: 326, bracket: 326, skyframe: 346, skyglass: 384 }; // the open roof: insulation, metal and skylight above the deck
const clamp = (x) => (x < 0 ? 0 : x > 1 ? 1 : x), go = (u) => { u = clamp(u); return u * u * u * (u * (6 * u - 15) + 10); }, quick = (u) => 1 - (1 - clamp(u)) ** 3, part = ([at, d], t) => (t - at) / d;
const R = 14, least = (a, b) => { const h = clamp(0.5 + (b - a) / (2 * R)); return b + (a - b) * h - R * h * (1 - h); }; // the smaller of two heights, with a round corner between them

/** For every layer a function (t, out): where it is. */
const FILM = LAYERS.map(({ key, group, spread }) => {
  const n = Number(/[1-5]$/.exec(key)?.[0] ?? 0), kind = key.replace(/[1-5R]$/, '');
  if (group === 'facade') { const end = /[LM]$|^end$/.test(key), far = SIDE[end ? 1 : 0]; return (t, o) => { o[end ? 'v' : 'u'] = far * (go(part(F.walls, t)) - go(part(F.clad, t))); }; }
  if (group === 'ground') return ['slab', 'grid', 'tile'].includes(key) ? null : (t, o) => { o.see = 0; };
  if (key === 'post') return null;
  const drawn = (t) => HIGH * clamp(part(F.walls, t)) ** 2;
  if (!n) { const lift = OPENS[key] ?? 0, comes = [SEATED - 0.45, 0.55]; return (t, o) => { o.up = t < F.unit[0] ? drawn(t) : (WAIT + (HIGH - WAIT) * (1 - quick(part(comes, t)))) * (1 - go(part(F.lands, t))) + (lift ? least(go(part(F.roof, t)) * (384 + R), lift) * (1 - go(part(F.shuts, t))) : 0); o.see = t >= F.unit[0] && t < comes[0] ? 0 : 1; }; }
  const stair = ['string', 'step', 'rail', 'pane'].includes(kind) && !(kind === 'rail' && n === 5), unit = stair ? n - 1 : n - 2; // the end of the handrail on the fifth floor comes with that floor
  if (unit === 0) { const hangs = HANGS[kind], [at, d] = SITS[stair ? 'flight' : kind in { clt: 1, wood: 1, finish: 1, trim: 1, guard: 1 } ? 'floor' : 'frame'], sits = [F.unit[0] + at * F.unit[1], d * F.unit[1]]; return (t, o) => { if (t < F.unit[0]) o.up = hangs * go(part(F.walls, t)); else { o.z = hangs; o.q = (1 + spread) * clamp(part(sits, t)); } }; } // its pieces come one after the other
  const sits = [F.copies[0] + (unit - 1) * F.copies[1], F.copies[1]]; return (t, o) => { o.up = t < F.unit[0] ? drawn(t) : HIGH * (1 - quick(part(sits, t))); o.see = t >= F.unit[0] && t < sits[0] ? 0 : 1; };
});
/** out: z = the way that its pieces go one after the other, with the progress q; u, v, up = the way of the whole layer; see: 0 = not in the picture. */
export function place(l, t, out) { out.z = out.u = out.v = out.up = 0; out.q = 9; out.see = 1; if (t > F.walls[0]) FILM[l.i]?.(t, out); else if (l.group === 'ground') FILM[l.i]?.(t, out); return out; }
