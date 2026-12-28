// The timber structure of the whole building. It is there when the plain volumes of the opening (massing.js) turn into it. Only the egress stair of the volume
// for tourists is put together, later, in its own step. The facade has its own file (shell.js), and so has the corner that is pulled out (corner.js).
// Scene units: 10.6 per foot, as in the corner. x runs to the west, away from the river, y to the south, away from the bridge, z up; z = 0 is the ground floor.
import { builder } from './build.js';
import { BAR, BEAMS, BENT, COLUMNS, FLOORS, PASSAGE, RIBS, ROOFS, SHAFTS, STAIRS, STRINGS } from './building-model.js';
import { CORE, CORNER, DUSK, STEPS } from './steps.js';

export const FT = 10.6;
export const BAND = [28, 58]; // the mixing bar: from the third floor up to its roof deck (feet)
export { BAR };
/** Outlines of the three volumes below the bar: tourists, commuters, residents. */
export const UNDER = [[[-41, -74.6], [46, -74.6], [43.5, -42.5], [-33.6, -42.5]], [[-30.5, -29.2], [39.3, -28.8], [29.3, 35.7], [-15, 35.7]], [[-10.6, 55], [49, 54.7], [42, 100], [0.2, 100]]];
/** The corner that is pulled out (feet): its place in the building, the two planes of the cut, and how far it goes out. */
export const PLACE = [-39.36, -72.98], CUT = [10.84, -52.43], OUT = [-45, 0];

export const CLOSE = 0.62; // how long a part of the facade is on its way (s)
export const OWN = 3; // the core of the egress stair among the shafts: volume for tourists
const clamp = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);

// what the layers are: all pieces of a layer share its color and step back together
const KEYS = ['ground', 'core', 'post', 'beam', 'rib', 'floor', 'roof', 'show', 'stair', 'side', 'other'], SHELL = ['sheet', 'panel', 'fin', 'closed', 'pane', 'rail', 'light'];
const CORE_OF = ['pit', 'curb', 'deck', 'wall0', 'wall1', 'wall2', 'wall3']; // around the egress stair: floor, foot of the walls, landing on the second floor, four walls
/** The egress stair: how each kind of part comes in: straight down from so many feet, or toward the wall and then down onto what carries it: sets off (s after CORE), from where (feet), how long the two ways take. */
const EGRESS = { tenon: { travel: 0.4 }, tread: { travel: 0.4, fall: 2.2 }, beams1: { travel: 0.45, fall: 4 }, beams2: { travel: 0.45, fall: 4 }, bearer1: { travel: 0.5, way: [0.32, 0, 1.5, 0.45, 0.32, 0.18] }, bearer2: { travel: 0.46, way: [1.36, 0, -1.5, 0.7, 0.3, 0.16] }, slab1: { travel: 0.46, way: [0.8, 4, 0, 0.8, 0.3, 0.16] }, slab2: { travel: 0.46, way: [0.92, 4, 0, 0.8, 0.3, 0.16] } }; // travel: both ways together
export const LAYERS = [...KEYS, ...CORE_OF, ...Object.keys(EGRESS), ...SHELL].map((key, i) => { const shell = SHELL.includes(key), e = EGRESS[key], still = !shell && !e; return { key, i, shell, travel: shell ? CLOSE : e?.travel ?? 0.3, fall: (e?.fall ?? 0) * FT, spread: 1, still, floor: key === 'ground' || key === 'pit' || key === 'curb', stair: Boolean(e), way: e?.way, core: CORE_OF.includes(key), wall: key.startsWith('wall') ? Number(key[4]) : -1 }; });
export const BY = Object.fromEntries(LAYERS.map((l) => [l.key, l]));

const PALE = [1, 0xe3cda9], STYLE = { ground: [13, 0x5a5c5e], core: [11, 0xdabf98], post: [1, 0xcfa47a], beam: [1, 0xbd9067], rib: [1, 0xbd9067], floor: [12, 0xd9b78c], roof: [12, 0xd9b78c], show: PALE, stair: PALE, side: [1, 0xbd9067], other: PALE, tread: PALE, tenon: [1, 0xeedcc0], bearer: PALE, beams: PALE, slab: PALE }; STYLE.wall = STYLE.curb = STYLE.core; STYLE.deck = [12, 0xdabf98]; STYLE.pit = STYLE.ground; // spruce, as in the corner: CLT light, columns and beams a little warmer
const style = (key) => [...STYLE[key.replace(/\d$/, '')], 100];

/** Height over a point in plan of a surface that lies d above the underside of a roof. */
export const over = ([h, a, c, , , , , w = 0], d = 0) => (x, y) => h + a * x + c * y + w * x * y + d;
/** A layer of a roof from lo to hi above its underside. The one with a twist is laid in fields of 16 ft, so that it stays on what is below it. */
export function lay(plate, r, lo, hi) {
  if (!r[7]) { plate(r[5], over(r, lo), over(r, hi), { holes: r[6] }); return; } const M = 16, line = r[5], span = [0, 1].map((k) => [Math.floor(Math.min(...line.map((p) => p[k])) / M), Math.floor(Math.max(...line.map((p) => p[k])) / M)]);
  const clip = (L, k, v, s) => L.flatMap((p, i) => { const q = L[(i + 1) % L.length], a = (p[k] - v) * s, b = (q[k] - v) * s, m = [0, 1].map((j) => (j === k ? v : p[j] + ((q[j] - p[j]) * a) / (a - b))); return [...(a >= 0 ? [p] : []), ...(a * b < 0 ? [m] : [])]; });
  for (let i = span[0][0]; i <= span[0][1]; i++) for (let j = span[1][0]; j <= span[1][1]; j++) { let L = line; for (const [k, v, s] of [[0, i * M, 1], [0, (i + 1) * M, -1], [1, j * M, 1], [1, (j + 1) * M, -1]]) L = clip(L, k, v, s); if (L.length > 2) plate(L, over(r, lo), over(r, hi), { cut: (p, q) => [0, 1].some((k) => p[k] === q[k] && p[k] % M === 0) }); }
}

const FOOT = 0.45, HOLDS = 4.77; // the walls of the core around the egress stair that face the reader are cut away: height of what is left of them, and where a wall holds the tenons of the lower flight (feet)

/** The geometry, made in slices (`yield`), so that the page never stands still for it. */
export function* layBuilding({ hulls = false } = {}) {
  const b = builder({ by: BY, style, hulls }), { quad, block, box, plate, board } = b; b.scale(FT);
  const P = (key, g = 0, s, at = -9, o) => b.P(key, { d: at, g, s, o }); // at: when it sets off (s)
  /** A straight part between two ends: middle of each in plan, width, underside and top, also at the far end if it slopes. */
  const bar = ([x0, y0, x1, y1, w, a0, a1, b0 = a0, b1 = a1]) => { const l = Math.hypot(x1 - x0, y1 - y0) || 1, nx = (-(y1 - y0) / l) * w / 2, ny = ((x1 - x0) / l) * w / 2; block([[x0 - nx, y0 - ny, a0], [x1 - nx, y1 - ny, b0], [x1 + nx, y1 + ny, b0], [x0 + nx, y0 + ny, a0], [x0 - nx, y0 - ny, a1], [x1 - nx, y1 - ny, b1], [x1 + nx, y1 + ny, b1], [x0 + nx, y0 + ny, a1]]); };
  const grain = ([x0, y0, x1, y1]) => (Math.abs(x1 - x0) > Math.abs(y1 - y0) ? 0 : 1);

  // ---- ground floor, columns ----
  for (const [n, t, [z], line] of FLOORS) if (n === 1) { P('ground'); plate(line, z - t, z); }
  COLUMNS.forEach(([u, v, foot, a, c], i) => { P('post', 2, i * 31); box(u - 0.825, u + 0.825, v - 0.835, v + 0.835, foot, (x, y) => a + (c - a) * clamp((y - v + 0.835) / 1.67)); });

  // ---- cores and shafts: four walls a floor, with their doors ----
  const wall = (p, q, r, s, z0, z1, z2, door, on = 0) => { // p to q outside, s to r inside; z1, z2: head at the two ends; door: from, to as a share of the length, height of its head; on: the wall goes on at its beginning (8), at its end (2)
    const at = (a, c, t, z) => [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t, z], head = (t) => z1 + (z2 - z1) * t, mid = [(p[0] + r[0]) / 2, (p[1] + r[1]) / 2, (z0 + z1) / 2], [t0, t1, h] = door ?? [1, 1, z0];
    for (const [a, c] of [[p, q], [s, r]]) { if (door) for (const [m, n] of [[0, t0], [t1, 1]]) quad([at(a, c, m, z0), at(a, c, n, z0), at(a, c, n, h), at(a, c, m, h)], mid, null, 4); quad([at(a, c, 0, h), at(a, c, 1, h), at(a, c, 1, head(1)), at(a, c, 0, head(0))], mid, null, (door ? 1 : 0) | on); }
    quad([at(p, q, 0, z1), at(p, q, 1, z2), at(s, r, 1, z2), at(s, r, 0, z1)], mid, null, on); for (const t of [0, 1]) if (!(on & (t ? 2 : 8))) quad([at(p, q, t, z0), at(s, r, t, z0), at(s, r, t, head(t)), at(p, q, t, head(t))], mid);
    if (door) { for (const [t, o] of [[t0, 0], [t1, 1]]) quad([at(p, q, t, z0), at(s, r, t, z0), at(s, r, t, h), at(p, q, t, h)], at(p, q, o, z0)); quad([at(p, q, t0, h), at(p, q, t1, h), at(s, r, t1, h), at(s, r, t0, h)], [mid[0], mid[1], h + 1]); }
  };
  yield;
  SHAFTS.forEach(({ o, i, z, top, doors, gaps, skip }, n) => z.forEach((z0, k) => { for (let e = 0; e < 4; e++) {
    if (skip.includes(e)) continue; const f = (e + 1) % 4, end = k === z.length - 1, gap = gaps.find((g) => g[0] === e && g[1] === k), door = doors.find((d) => d[0] === e && d[1] === k), mix = (a, c, t) => [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t], [t0, t1] = gap ? gap.slice(2) : [0, 1];
    P(n === OWN ? `wall${e}` : 'core', 0, z0 * 3 + e * 17); wall(mix(o[e], o[f], t0), mix(o[e], o[f], t1), mix(i[e], i[f], t1), mix(i[e], i[f], t0), z0, end ? top[e] : z[k + 1], end ? top[f] : z[k + 1], door?.slice(2)); } }));
  const foot = (e, a, c, h0 = FOOT, h1 = FOOT, on = 0) => { const { o, i } = SHAFTS[OWN], f = (e + 1) % 4, m = (p, t) => [p[e][0] + (p[f][0] - p[e][0]) * t, p[e][1] + (p[f][1] - p[e][1]) * t]; P('curb', 0, e * 17); wall(m(o, a), m(o, c), m(i, c), m(i, a), 0, h0, h1, undefined, on); }; // what is left of a wall that is cut away: its foot
  P('pit'); plate(SHAFTS[OWN].i, -0.3, 0.05); { const [, , a, c] = SHAFTS[OWN].doors.find((d) => !d[0] && !d[1]); foot(0, 0, a); foot(0, c, 1); foot(1, 0, 1); foot(2, 0, 0.62, FOOT, FOOT, 2); foot(3, 0.658, 1, FOOT, FOOT, 8); }
  PASSAGE.forEach(([p, q, t, z0, z1], k) => { const a = (r) => [r[0] + t[0], r[1] + t[1]]; P('core', 0, k * 9); wall(p, q, a(q), a(p), z0, z1, z1); });

  // ---- beams and floors ----
  yield; BEAMS.forEach((list) => { for (const q of list) { P('beam', grain(q)); bar(q); } }); for (const [, z0, z1, line] of BENT) { P('beam'); plate(line, z0, z1); }
  yield; for (const q of RIBS) { P('rib', grain(q)); bar(q); }
  for (const [n, t, [z, a = 0, c = 0], line, holes = []] of FLOORS) { if (n < 2) continue; if (n % 2) yield; const top = (x, y) => z + a * x + c * y; P('floor', 0, 7); plate(line, (x, y) => top(x, y) - t, top, { holes }); }
  ROOFS.forEach((r) => { P('roof', 0, 7); lay(plate, r, 0, r[3]); });

  // ---- stairs ----
  yield; const flight = (key, { steps, land }) => { for (const q of steps) { P(key, grain(q)); bar(q); } for (const [z0, z1, line] of land) { P(key); plate(line, z0, z1); } };
  flight('show', STAIRS.show); flight('side', STAIRS.long); flight('stair', STAIRS.other); flight('other', STAIRS.egressc); flight('other', STAIRS.egressr);
  for (const [, a, d, o, line] of STRINGS) { P('side'); board(line, a, d, o); }

  // ---- the egress stair for tourists: the model of 2020 has its treads and landings; tenons, stringers, risers and the beam of the landing follow the detail drawings of 2020 ----
  yield; const climb = (z, n) => CORE + (n > 1 ? 0.88 : 0.8) + (1.35 * z) / 12.2, H = 0.42, T = 0.55, tenon = (u, y, z, to, at) => { P('tenon', 1, u * 7, at, [0, -to * 1.3 * FT, 0]); const [a, c] = to < 0 ? [y - 0.33, y + 0.42] : [y - 0.42, y + 0.33]; box(u - T / 2, u + T / 2, a, c, z - T, z); }; // to: -1 = into the wall at small y
  for (const q of STAIRS.egresst.steps) if (q[4] > 4) { P('deck'); bar(q); }
  for (const [n, s] of [[1, 1], [2, -1]]) { // two flights of 13 treads; s: the side of a tread that shows its edge
    const t = STAIRS.egresst.steps.slice(n * 13 - 13, n * 13).map(([x0, y0, x1, y1, w, a, c]) => (y0 < y1 ? [x0, y0, x1, y1, w, a, c] : [x1, y1, x0, y0, w, a, c])), edge = (q, v, e = s) => q[0] + ((q[2] - q[0]) * (v - q[1])) / (q[3] - q[1]) + (e * q[4]) / 2, [, y0, , y1] = t[0], z = (i) => t[i][5];
    t.forEach((q, i) => { P('tread', 1, undefined, climb(z(i), n)); bar(q); }); for (let i = 1; i < 13; i++) { P('tread', 1, undefined, climb(z(i), n) - 0.05); bar([edge(t[i], y0) - 0.07 * s, y0, edge(t[i], y1) - 0.07 * s, y1, 0.14, t[i - 1][6], z(i)]); }
    const wall = n > 1 ? 1 : -1, face = n > 1 ? y1 - 0.06 : y0 + 0.07; for (const v of [y0 + 0.02, y1 - 0.3]) { // a stringer steps up under the treads, below as above
      const bears = v < (y0 + y1) / 2 === n < 2, u = (i) => edge(t[i], v) - 0.14 * s, end = edge(t[12], v, -s), low = edge(t[0], v), line = [...(n > 1 ? [[low, z(0) - H], [low, z(0)], [u(1), z(0)]] : [[u(1), 0]]), [u(1), z(1)]], back = [[u(1) - H * s, n > 1 ? z(0) - H : 0], [u(1) - H * s, z(1) - H]]; for (let i = 2; i < 13; i++) { line.push([u(i), z(i - 1)], [u(i), z(i)]); back.push([u(i) - H * s, z(i - 1) - H], [u(i) - H * s, z(i) - H]); }
      P(bears ? `bearer${n}` : `beams${n}`, 0, 5, CORE + (bears ? EGRESS[`bearer${n}`].way[0] : n > 1 ? 1.34 : 0.36)); board([...line, [end, z(12)], [end, z(12) - H], ...back.reverse()], [0, v], [1, 0], [0, 0.28]);
      if (bears) for (const k of [2, 5, 8, 11]) tenon(u(k) - (H + T / 2 + 0.02) * s, face, z(k) - H, wall, CORE + 0.05 + 0.012 * k + (n > 1 ? 0.1 : 0)); // where a step of the stringer turns up, a tenon carries it
    }
  }
  for (const [z0, z1, [a, c, d, e]] of STAIRS.egresst.land) { // the landing: a beam on two tenons, then two panels, side by side
    const mix = (p, q, k) => [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k], m = mix(a, c, 0.5), n = mix(e, d, 0.5), w = 0.4, x = (v) => a[0] + ((c[0] - a[0]) * (v - a[1])) / (c[1] - a[1]) - w / 2 - 0.05, y0 = a[1] + 0.45, y1 = c[1] - 0.45;
    P('beams1', 1, undefined, CORE + 0.32); bar([x(a[1] + 0.02), a[1] + 0.02, x(c[1] - 0.02), c[1] - 0.02, w, z0 - 0.85, z0 - 0.02]); tenon(x(y0), a[1], z0 - 0.85, -1, CORE + 0.12); tenon(x(y1), c[1], z0 - 0.85, 1, CORE + 0.16);
    P('slab1', 1, 3, CORE + EGRESS.slab1.way[0]); plate([a, m, n, e], z0, z1); P('slab2', 1, 9, CORE + EGRESS.slab2.way[0]); plate([m, c, d, n], z0, z1);
  }
  foot(3, 0.303, 0.658, HOLDS, FOOT, 10); foot(3, 0, 0.303, HOLDS, HOLDS, 2); foot(2, 0.62, 1, FOOT, HOLDS, 8); // the wall that carries the lower flight is cut along it, at half the height of its tenons, so that one sees what they sit in
  return { solid: b.solid, clear: b.clear, pieces: b.pieces };
}
const soft = (u) => { u = clamp(u); return u * u * (3 - 2 * u); };
/** Parts of the egress stair that go toward the wall and then down: what is left of their way at time t (scene units). */
export function carry(l, t, out) { const [at, x, y, z, along, down] = l.way, a = 1 - soft((t - CORE - at) / along), b = 1 - soft((t - CORE - at - along) / down); out[0] = x * FT * a; out[1] = y * FT * a; out[2] = z * FT * b; return out; }

/** How much of the building is seen around the corner that is pulled out: it steps back while the camera flies there, and stands dim when the corner comes home. */
export const around = (t) => 1 - soft((t - CORNER.leaves[0]) / CORNER.leaves[1]) + 0.45 * soft((t - STEPS.egress - 0.3) / 0.45) + 0.55 * soft((t - DUSK) / 0.6);
/** What is seen of a layer at time t (0..1), and how far it stands free in front of everything else (0..1). In the step of the egress stair its core
 *  stands free, the facade is gone, and the other timber is a shadow. */
export function shown(l, t, out) {
  const deep = soft((t - CORE + 0.45) / 0.5) * (1 - soft((t - DUSK) / 0.5)), see = around(t);
  out.see = l.stair ? 0 : l.key === 'curb' ? 0 : l.shell ? see * (1 - deep) : see + ((l.floor ? 0.26 : 0.16) - see) * deep; out.free = l.core || l.stair ? soft((t - CORE + 0.4) / 0.45) * (1 - soft((t - DUSK) / 0.4)) : 0;
  return out;
}
