// The corner bay in its closed place, part by part, and the distance over which the drawing pulls every layer apart.
// Units: pixels of the drawing. x runs along the long side, y into the depth, z up; z = 0 is the ground floor. The drawing is a true isometric,
// so sizes and gaps are read from it; how the layers sit once they are closed is worked out from their thickness.
export const LIFT = 682.8; // the upper half floats this far above the lower one: the floors between the two break lines are left out
const LOW = 0.23, UP = -0.126; // neither end wall is square to the long side: x over y, lower and upper half
export const roofAt = (x, y) => 628.5 - 0.078 * x + 0.1055 * y; // top of the roof beams

// key: [number in the legend, group, upper half?, exploded by x, y, z, sets off (s), travels (s), first to last piece (s)]
const TABLE = {
  foot: [39, 'ground', 0, 0, 0, 0, 0, 1, 0], pipe: [38, 'ground', 0, 0, 0, 0, 0, 1, 0], mat: [40, 'ground', 0, 0, 0, 0, 0, 1, 0],
  mud: [37, 'ground', 0, 0, 0, 13.4, 0.7, 1.4, 0], vapor: [11, 'ground', 0, 0, 0, 28.8, 1.0, 1.6, 0], wool: [12, 'ground', 0, 0, 0, 41.8, 1.35, 1.7, 0], slab: [36, 'ground', 0, 0, 0, 51.1, 1.7, 1.8, 0], grid: [35, 'ground', 0, 0, 0, 66, 2.1, 2.0, 0.4], tile: [34, 'ground', 0, 0, 0, 121.8, 2.7, 2.1, 0],
  box1: [27, 'stair', 0, 0, 0, 121.8, 3.0, 2.2, 0.9], tread1: [26, 'stair', 0, 0, 0, 121.8, 3.2, 2.2, 0.9], rail1: [25, 'stair', 0, 0, 0, 121.8, 3.7, 2.2, 0.9], pane1: [28, 'stair', 0, 0, 0, 121.8, 3.7, 2.2, 0.9],
  post: [14, 'frame', 0, 0, 0, 0, 0, 1, 0], tray: [23, 'frame', 0, 0, 0, 224, 5.2, 2.4, 0], hang: [22, 'frame', 0, 0, 0, 224, 5.2, 2.4, 0], duct: [15, 'frame', 0, 0, 0, 250, 5.2, 2.4, 0],
  joist: [33, 'frame', 0, 0, 0, 293, 5.5, 2.4, 0.5], slide: [33, 'frame', 0, 0, 0, 293, 5.6, 2.2, 0], clt: [32, 'stair', 0, 0, 0, 319.8, 6.4, 2.4, 0.3], wood: [31, 'stair', 0, 0, 0, 350.2, 7.1, 2.4, 0.3], finish: [30, 'stair', 0, 0, 0, 381.8, 7.8, 2.4, 0.3], trim: [29, 'stair', 0, 0, 0, 417, 8.6, 2.3, 0],
  box2: [27, 'stair', 0, 0, 0, 472, 9.0, 2.5, 1.3], tread2: [26, 'stair', 0, 0, 0, 472, 9.2, 2.5, 1.3], rail2: [25, 'stair', 0, 0, 0, 472, 9.8, 2.5, 1.3], pane2: [28, 'stair', 0, 0, 0, 472, 9.8, 2.5, 1.3], guard: [28, 'stair', 0, 0, 0, 472, 9.8, 2.5, 0.5],
  postU: [14, 'frame', 1, 0, 0, 0, 12.2, 3.8, 0], beamU: [33, 'frame', 1, 0, 0, 0, 0, 1, 0], joistU: [33, 'frame', 1, 0, 0, 0, 0, 1, 0], floorU: [32, 'stair', 1, 0, 0, 0, 0, 1, 0], guardU: [28, 'stair', 1, 0, 0, 0, 0, 1, 0], trayU: [23, 'frame', 1, 0, 0, 0, 0, 1, 0], hangU: [22, 'frame', 1, 0, 0, 0, 0, 1, 0], ductU: [15, 'frame', 1, 0, 0, 0, 0, 1, 0],
  attic: [16, 'facade', 1, 0, 0, 0, 0, 1, 0], fins: [17, 'facade', 1, 0, 0, 0, 0, 1, 0], paneF: [21, 'facade', 1, 0, 0, 0, 0, 1, 0],
  end: [16, 'facade', 0, 0, 0, 120.4, 14.6, 2.4, 0.8], paneE: [21, 'facade', 0, 0, 0, 120.4, 14.6, 2.4, 0.8],
  steel: [18, 'facade', 0, 0, 0, 49.8, 14.2, 2.0, 0.9], angle: [3, 'facade', 0, 0, 0, 49.8, 14.6, 2.0, 0.9], frame: [19, 'facade', 0, 0, -98, 46.5, 15.6, 2.5, 0.9], window: [20, 'facade', 0, 0, -207, 44.5, 17.0, 2.6, 0.9], glass: [21, 'facade', 0, 0, -315.2, 45.2, 18.2, 2.8, 0.9], door: [41, 'facade', 0, 0, -315.2, 45.2, 18.2, 2.8, 0.9],
  steelL: [18, 'facade', 1, -96, 0, 68.8, 15.4, 2.3, 0], angleL: [3, 'facade', 1, -96, 0, 68.8, 15.4, 2.3, 0], frameL: [19, 'facade', 1, -200, 0, 64, 16.6, 2.6, 0], finsL: [24, 'facade', 1, -200, 0, 64, 16.6, 2.6, 0], windowL: [20, 'facade', 1, -310, 0, 68.5, 17.8, 2.8, 0.6], glassL: [21, 'facade', 1, -416.5, 0, 69.5, 18.8, 3.0, 0.6],
  deck: [13, 'roof', 1, 0, 0, 65.6, 19.6, 2.0, 0], woolR: [12, 'roof', 1, 0, 0, 112.6, 20.4, 2.0, 0], vaporR: [11, 'roof', 1, 0, 0, 144.4, 21.1, 2.0, 0], purlin: [9, 'roof', 1, 0, 0, 173.6, 21.8, 2.1, 0], anchor: [10, 'roof', 1, 0, 0, 173.6, 21.8, 2.1, 0], gutter: [8, 'roof', 1, 0, 0, 239, 22.7, 2.1, 0], flash: [7, 'roof', 1, 0, 0, 233, 23.1, 2.1, 0], sheet: [6, 'roof', 1, 0, 0, 263.5, 23.6, 2.1, 0],
  curb: [4, 'roof', 1, 0, 0, 318.5, 24.4, 2.2, 0], infill: [5, 'roof', 1, 0, 0, 318.5, 24.4, 2.2, 0], bracket: [3, 'roof', 1, 0, 0, 318.5, 24.6, 2.2, 0.2], skyframe: [2, 'roof', 1, 0, 0, 456.5, 25.0, 2.3, 0], skyglass: [1, 'roof', 1, 0, 0, 506.8, 25.6, 2.4, 0.6],
};
export const LAYERS = Object.entries(TABLE).map(([key, [num, group, up, x, y, z, at, travel, spread]], i) => ({ key, i, num, group, up: !!up, by: [x, y, z], at, travel, spread, moves: !!(x || y || z), dips: key === 'tray' || key === 'hang' || key === 'duct', slides: group === 'facade' && !!(x || y) }));
export const BY = Object.fromEntries(LAYERS.map((l) => [l.key, l]));
export const TOTAL = 30, LAND = [12.2, 3.8], SINK = [1.7, 1.8]; // the whole build in seconds; the upper half comes down as one, and the walls sink with their half before they slide in
const DIP = [5.2, 2.7, 10.6, 2.0, -34]; // the lower ceiling comes in under the joists, waits a little low and is lifted into place once the floor and the stair are in

const clamp = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const ease = (u) => { u = clamp(u) ** 0.82; return u * u * u * (u * (6 * u - 15) + 10); }; // sets off gently, lands softly; the vertex shader has the same curve
/** Where a layer is at time T: what is left of its own way (0..1 per piece, from the progress q) and the way it shares with its half. */
export function pose(l, T, out) {
  out.q = l.moves ? (T - l.at) / l.travel : 9; out.x = l.by[0]; out.y = l.by[1]; out.z = l.by[2]; out.up = l.up ? LIFT * (1 - ease((T - LAND[0]) / LAND[1])) : 0;
  if (l.dips) { out.q = (T - DIP[0]) / 1.2; out.z = 0; out.up = l.by[2] + (DIP[4] - l.by[2]) * ease((T - DIP[0]) / DIP[1]) - DIP[4] * ease((T - DIP[2]) / DIP[3]); }
  if (l.slides) { const [t, d] = l.up ? LAND : SINK; out.up += l.by[2] * (1 - ease((T - t) / d)); out.z = 0; }
  if (l.key === 'slide') out.side = 112 * (ease((T - 5.4) / 1.5) - ease((T - 8) / 1.8)); else out.side = 0;
  if (l.key === 'postU') out.q = (T - LAND[0]) / LAND[1];
  return out;
}
const tmp = {};
/** Offset of one piece from its closed place at time T. */
export function offset(p, T, out) { const l = LAYERS[p.layer]; pose(l, T, tmp); const f = 1 - ease(tmp.q - p.delay); out[0] = (tmp.x + p.off[0]) * f + tmp.side; out[1] = (tmp.y + p.off[1]) * f; out[2] = (tmp.z + p.off[2]) * f + tmp.up; return out; }

// materials: 0 metal, 1 glulam, 2 cross-laminated board, 3 concrete, 4 tiles, 5 mineral wool, 6 membrane, 7 roof sheet, 8 floor boards, 9 rubber mat, 10 plain
const STYLE = {
  foot: [3, 0x8c8a85], pipe: [10, 0x6b7276], mat: [9, 0x3a4044], mud: [3, 0x7b7166], vapor: [6, 0x49545c], wool: [5, 0xd8cda6], slab: [3, 0xa5a49f], slide: [1, 0xc99d70], grid: [0, 0xb4babf], tile: [4, 0x868b8e],
  box1: [1, 0xbb9067], tread1: [1, 0xdfc6a3], rail1: [0, 0xd3d7da], pane1: [0, 0xd3d7da], post: [1, 0xcfa47a], tray: [2, 0xc4b191], hang: [0, 0xd3d7da], duct: [0, 0xb9bec3], joist: [1, 0xc99d70], clt: [2, 0xd9b78c], wood: [8, 0xa78560], finish: [10, 0x6a645d], trim: [0, 0xc3c8cc],
  box2: [1, 0xbb9067], tread2: [1, 0xdfc6a3], rail2: [0, 0xd3d7da], pane2: [0, 0xd3d7da], guard: [0, 0xd3d7da], postU: [1, 0xcfa47a], beamU: [1, 0xc99d70], joistU: [1, 0xc99d70], floorU: [2, 0xd9b78c], guardU: [0, 0xd3d7da], trayU: [2, 0xc4b191], hangU: [0, 0xd3d7da], ductU: [0, 0xb9bec3],
  attic: [0, 0xa3a9ae], fins: [0, 0xa9afb4], end: [0, 0xa3a9ae], steel: [0, 0x8f979e], angle: [0, 0xd3d7da], frame: [0, 0xa3a9ae], window: [0, 0xc6cbce], door: [0, 0xe2e4e5], steelL: [0, 0x8f979e], angleL: [0, 0xd3d7da], frameL: [0, 0xa3a9ae], finsL: [0, 0xa9afb4], windowL: [0, 0xc6cbce],
  deck: [2, 0xd9b78c], woolR: [5, 0xd8cda6], vaporR: [6, 0x49545c], purlin: [0, 0xb4babf], anchor: [0, 0xe0e3e5], gutter: [0, 0x9aa1a6], flash: [0, 0xccd1d4], sheet: [7, 0x8d959b], curb: [0, 0xa0a7ac], infill: [5, 0xd8cda6], bracket: [0, 0xe0e3e5], skyframe: [0, 0xbcc2c6],
};

const EVENING = { skyframe: 0.45, pipe: 2.2, mat: 2.5 }; // share of the evening light, against 1 for all other layers: the frame looks straight into the sky, pipe and mat lie in the dark
const PANES = { pane1: [0x7d908c, 0.24], pane2: [0x7d908c, 0.24], guard: [0x7d908c, 0.24], guardU: [0x7d908c, 0.24], skyglass: [0x2d3b3d, 0.55] }, GREEN = [0x33483f, 0.8]; // colour and density

// glass panes per module of the four walls: left, right, bottom, top, read from the drawing
const V = (s) => s.split('|').map((m) => m.split(' ').map((c) => c.split(',').map(Number)));
const ATTIC = V('8,33,232,239 8,33,247,287 8,33,293,299 12,31,305,322 13,28,328,354|9,34,234,266 13,30,271,278 15,27,284,327 9,34,332,338 15,27,343,352|9,34,234,266 9,34,270,277 12,30,283,299 13,28,304,311 17,25,316,348|9,33,232,239 11,31,246,288 8,35,294,310 9,33,317,346|8,33,232,238 12,28,246,285 13,29,293,310 14,28,315,321 9,32,325,344|8,34,235,266 9,32,271,288 9,32,292,300 10,31,304,310 9,32,318,341|8,34,235,277 12,29,283,296 15,27,304,310 12,29,315,321 9,32,328,338|16,27,235,277 8,33,281,288 11,31,293,310 11,30,315,321 11,30,328,335|14,26,231,247 11,29,256,299 8,34,303,311 8,34,315,322 11,30,327,334|14,27,231,237 15,26,246,288 13,28,294,310 13,28,315,321 13,28,326,333|14,26,234,265 10,30,270,276 9,31,282,299 8,33,307,326|13,27,233,249 13,27,256,299 14,26,303,310 13,27,314,320|14,27,231,238 7,33,245,276 11,29,283,320');
const LEFT = V('9,27,28,67 7,29,71,222 12,31,238,283 13,27,291,347 13,27,355,370|9,28,28,67 9,28,70,220 14,30,239,297 13,28,305,315 7,33,320,360|10,28,28,66 10,28,71,222 14,29,236,246 16,30,254,311 10,31,316,330 7,33,332,356 10,32,364,381|11,31,28,65 11,31,69,223 9,33,236,297 8,33,304,349 11,30,354,380|13,31,27,65 13,31,70,222 15,26,238,295 15,26,301,314 13,28,316,329 14,29,332,356 13,28,363,391|14,39,28,65 14,39,68,221 10,33,234,247 13,27,253,296 15,27,303,327 15,26,335,390');
const GROUND = V('10,31,3,99 9,32,108,130 9,32,137,144|12,31,2,73 5,33,85,129 11,30,133,144|8,32,0,77 15,26,83,105 12,27,114,144|7,33,3,99 12,27,108,130 15,26,134,144|15,25,-3,19 11,29,21,43 7,33,51,126|14,25,0,76 9,30,85,128 9,31,132,144|13,27,1,75 8,32,85,129 10,29,132,145|12,27,2,99 15,24,112,144|12,28,-2,42 13,26,46,68 14,26,77,144|11,28,2,98 12,27,109,144|10,29,-4,18 10,28,21,43 9,29,51,125|9,30,0,76 9,30,84,128 10,28,132,143|8,31,3,99 6,32,109,144');
const END = V('9,28,-2,38 10,27,52,145|14,23,3,99 11,29,108,126 9,27,134,146|10,30,3,101 11,25,110,144|9,29,2,77 9,27,86,122 8,27,133,144|10,28,-3,14 11,23,28,127 10,23,135,147|9,29,2,99 11,27,109,144');

export function buildBay({ hulls = false } = {}) {
  const buffer = () => ({ pos: [], nor: [], col: [], edge: [], off: [], lay: [], idx: [] }), solid = buffer(), clear = buffer(), pieces = []; let b = solid, now = null, tint = [], kind = 0;
  /** A new piece of a layer: d = its place in the order of arrival (0..1), o = extra way of its own, g = direction of the wood fibre, s = seed. */
  const P = (key, { d = 0, o = [0, 0, 0], g = 0, s = pieces.length % 251, glass = false } = {}) => { const l = BY[key], [k, c] = glass ? [key === 'skyglass' ? 1 : 0, (PANES[key] ?? GREEN)[0]] : STYLE[key]; b = glass ? clear : solid; kind = k; tint = [(c >> 16) & 255, (c >> 8) & 255, c & 255, glass ? (PANES[key] ?? GREEN)[1] * 255 : (EVENING[key] ?? 1) * 100]; now = { key, layer: l.i, delay: (d * l.spread) / l.travel, off: o, grain: g, seed: s, glass, from: b.idx.length, to: 0, lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9], hulls: [] }; pieces.push(now); };
  const vert = (p, n, s, t, a, c) => { b.pos.push(...p); b.nor.push(n[0] * 127, n[1] * 127, n[2] * 127, 0); b.col.push(...tint); b.edge.push(s, t, a, c); b.off.push(...now.off, now.delay); b.lay.push(now.layer, kind, now.seed, now.grain); for (let k = 0; k < 3; k++) { now.lo[k] = Math.min(now.lo[k], p[k]); now.hi[k] = Math.max(now.hi[k], p[k]); } };
  const sub = (p, q) => [p[0] - q[0], p[1] - q[1], p[2] - q[2]], len = (p) => Math.hypot(...p), cross = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]], dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
  /** One flat face p0..p3; mid: a point behind it (turns the face outward); ns: a normal per corner for round parts; seam: sides 0..3 without an edge */
  function quad(p, mid = null, ns = null, seam = 0) {
    let n = cross(sub(p[2], p[0]), sub(p[3], p[1])); const l = len(n); if (l < 1e-6) return; n = n.map((v) => v / l); if (mid && dot(n, sub(p[0], mid)) < 0) { p = [p[1], p[0], p[3], p[2]]; if (ns) ns = [ns[1], ns[0], ns[3], ns[2]]; n = n.map((v) => -v); seam = (seam & 5) | ((seam & 2) << 2) | ((seam & 8) >> 2); }
    let a = (len(sub(p[1], p[0])) + len(sub(p[2], p[3]))) / 2, c = (len(sub(p[3], p[0])) + len(sub(p[2], p[1]))) / 2; const s0 = seam & 8 ? 1e3 : 0, t0 = seam & 1 ? 1e3 : 0, A = a + s0 + (seam & 2 ? 1e3 : 0), C = c + t0 + (seam & 4 ? 1e3 : 0), i = b.pos.length / 3; a += s0; c += t0;
    vert(p[0], ns?.[0] ?? n, s0, t0, A, C); vert(p[1], ns?.[1] ?? n, a, t0, A, C); vert(p[2], ns?.[2] ?? n, a, c, A, C); vert(p[3], ns?.[3] ?? n, s0, c, A, C); b.idx.push(i, i + 1, i + 2, i, i + 2, i + 3); now.to = b.idx.length;
  }
  const f = (v, ...a) => (typeof v === 'function' ? v(...a) : v);
  /** A block between x0..x1 (numbers or functions of y), y0..y1 and z0..z1 (numbers or functions of x and y). */
  function box(x0, x1, y0, y1, z0, z1, seam = {}) {
    const c = (i, j, k) => { const y = j ? y1 : y0, x = f(i ? x1 : x0, y); return [x, y, f(k ? z1 : z0, x, y)]; }, q = [c(0, 0, 0), c(1, 0, 0), c(1, 1, 0), c(0, 1, 0), c(0, 0, 1), c(1, 0, 1), c(1, 1, 1), c(0, 1, 1)], mid = [0, 1, 2].map((k) => q.reduce((s, p) => s + p[k], 0) / 8), flat = (seam.y0 ? 1 : 0) | (seam.x1 ? 2 : 0) | (seam.y1 ? 4 : 0) | (seam.x0 ? 8 : 0);
    quad([q[4], q[5], q[6], q[7]], mid, null, flat); quad([q[0], q[1], q[2], q[3]], mid, null, flat); if (!seam.y0) quad([q[0], q[1], q[5], q[4]], mid); if (!seam.x1) quad([q[1], q[2], q[6], q[5]], mid); if (!seam.y1) quad([q[2], q[3], q[7], q[6]], mid); if (!seam.x0) quad([q[3], q[0], q[4], q[7]], mid); if (hulls) now.hulls.push(q);
  }
  /** A thin face with two sides, for folded sheet and panes. */
  function face(p) { const n = cross(sub(p[2], p[0]), sub(p[3], p[1])), l = len(n) || 1; quad(p); if (hulls) now.hulls.push([...p.map((q) => q.map((v, k) => v - (n[k] / l) * 0.1)), ...p.map((q) => q.map((v, k) => v + (n[k] / l) * 0.1))]); }
  /** A bar of square section between two points (upright faces). */
  function bar(p, q, w, h = w) { const d = sub(q, p), l = Math.hypot(d[0], d[1]) || 1, sx = (-d[1] / l) * w / 2, sy = (d[0] / l) * w / 2, r = (e, s, t) => [e[0] + sx * s, e[1] + sy * s, e[2] + t * h / 2], k = [r(p, -1, -1), r(q, -1, -1), r(q, 1, -1), r(p, 1, -1), r(p, -1, 1), r(q, -1, 1), r(q, 1, 1), r(p, 1, 1)], mid = [0, 1, 2].map((a) => (p[a] + q[a]) / 2); for (const e of [[4, 5, 6, 7], [0, 1, 2, 3], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]]) quad(e.map((i) => k[i]), mid); if (hulls) now.hulls.push(k); }

  // ---- columns ----
  const COL = [['A', 0, 0], ['F', 118.9, 0], ['G', 300.8, 0], ['H', 464.5, 0], ['B', -19, 147.5], ['C', 100, 147.5], ['D', 282, 147.5], ['E', 446, 147.5]], K = 8.65, rowX = (y) => (UP * 147.5 * y) / 147.5, NOTCH = [118.9, 300.8, 464.5];
  COL.forEach(([, x, y], i) => {
    P('foot'); box(x - 26.25, x + 26.25, y ? y - 26.25 : -14.6, y + 26.25, -75.2, -53.2); // the front row ends behind the mat
    P('post', { g: 2, s: i * 31 }); box(x - 8.4, x + 8.4, y - 8.4, y + 8.4, -53.2, 524.8);
    const e = 648 - 0.04 * x + 0.0626 * y - roofAt(x, y); P('postU', { g: 2, s: i * 31, o: [0, 0, e] }); box(x - K, x + K, y - K, y + K, 248 - e, (a, c) => roofAt(a, c) - 0.2);
  });

  // ---- ground: pipe, mat and the layers of the floor ----
  const E = (y) => -15.3 + LOW * (y + 15.3), F0 = -15.3, F1 = 218.6, XR = 510.3, floor = (key, z0, z1, x1 = XR) => { P(key); box(E, x1, F0, F1, z0, z1); };
  floor('mud', -23.2, -18.6); floor('vapor', -18.6, -18); floor('wool', -18, -13); floor('slab', -13, -8.5); floor('tile', -2.5, 0);
  [-11, 32, 75, 118, 161, 204].forEach((y, i) => { P('grid', { d: 0 }); box(E(y) + 1, XR - 1, y - 1.6, y + 1.6, -8.5, -2.7); });
  for (let i = 0; i < 8; i++) { const x = 10 + i * 63; P('grid', { d: 0 }); box((y) => Math.max(E(y) + 1, x - 1.6 + UP * (y - F0)), (y) => Math.max(E(y) + 1.2, x + 1.6 + UP * (y - F0)), F0 + 1, F1 - 1, -8.4, -4.2); }
  const fall = (x) => 0.0237 * Math.max(0, x + 37.8); // mat and pipe fall towards the right, as drawn
  { // the mat runs down the edge of the slabs and out over the pipe
    P('mat'); const pts = [[-16.6, -13.6], [-16.6, -40.5], [-17.5, -43.8], [-21.4, -45.8], [-36, -45.9], [-50.3, -45.9], [-56, -47.7], [-59.4, -51.8], [-60.5, -55.5], [-60.5, -67]], nm = pts.map((_, i) => { const p = pts[Math.max(0, i - 1)], q = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(q[0] - p[0], q[1] - p[1]); return [0, (q[1] - p[1]) / l, -(q[0] - p[0]) / l]; }); let run = 0;
    for (let i = 0; i < pts.length - 1; i++) { const [p, q] = [pts[i], pts[i + 1]], n = nm[i], m = nm[i + 1], X = [-37.8, 553.6], at = (x, r, u, k) => [x, r[0] + u[1] * k, r[1] + u[2] * k - fall(x)]; quad([at(X[0], p, n, 0), at(X[1], p, n, 0), at(X[1], q, m, 0), at(X[0], q, m, 0)], null, [n, n, m, m], (i ? 1 : 0) | (i < pts.length - 2 ? 4 : 0)); const h = [n, m].map((v) => v.map((w) => -w)); quad([at(X[0], q, m, -1.6), at(X[1], q, m, -1.6), at(X[1], p, n, -1.6), at(X[0], p, n, -1.6)], null, [h[1], h[1], h[0], h[0]], (i ? 4 : 0) | (i < pts.length - 2 ? 1 : 0)); if (hulls) now.hulls.push([at(X[0], p, n, 0), at(X[1], p, n, 0), at(X[1], q, m, 0), at(X[0], q, m, 0), at(X[0], p, n, -1.6), at(X[1], p, n, -1.6), at(X[1], q, m, -1.6), at(X[0], q, m, -1.6)]); run += 1; }
    const end = 553.6, e = fall(end); quad([[-37.8, -60.5, -67], [end, -60.5, -67 - e], [end, -58.9, -67 - e], [-37.8, -58.9, -67]], [0, -59.7, -60]); quad([[-37.8, -16.6, -13.6], [end, -16.6, -13.6 - e], [end, -15, -13.6 - e], [-37.8, -15, -13.6]], [0, -16, -20]);
  }
  { // drain pipe: along the end of the building, round the corner and under the mat
    P('pipe'); const R = 8.6, path = [[-83, 231], [-45.5, -14]]; for (let i = 1; i <= 6; i++) { const a = (i / 6) * 1.42; path.push([-45.5 + 27 * (1 - Math.cos(a)) + 2.5 * Math.sin(a), -14 - 27.5 * Math.sin(a)]); } path.push([556, -42.4]);
    const N = 14, ring = path.map((p, i) => { const q = path[Math.max(0, i - 1)], r = path[Math.min(path.length - 1, i + 1)], l = Math.hypot(r[0] - q[0], r[1] - q[1]), d = [(r[0] - q[0]) / l, (r[1] - q[1]) / l]; return Array.from({ length: N + 1 }, (_, k) => { const a = (k / N) * 2 * Math.PI, n = [-d[1] * Math.cos(a), d[0] * Math.cos(a), Math.sin(a)]; return [[p[0] + n[0] * R, p[1] + n[1] * R, -63.4 - fall(p[0]) + n[2] * R], n]; }); });
    for (let i = 0; i < ring.length - 1; i++) { for (let k = 0; k < N; k++) { const q = [ring[i][k], ring[i + 1][k], ring[i + 1][k + 1], ring[i][k + 1]]; quad(q.map((v) => v[0]), [(path[i][0] + path[i + 1][0]) / 2, (path[i][1] + path[i + 1][1]) / 2, -63.4 - (fall(path[i][0]) + fall(path[i + 1][0])) / 2], q.map((v) => v[1]), 15); } if (hulls) now.hulls.push([...[i, i + 1].flatMap((j) => [0, 3, 7, 10].map((k) => ring[j][k][0]))]); }
    for (const [i, s] of [[0, 1], [path.length - 1, -1]]) for (let k = 0; k < N; k++) quad([[path[i][0], path[i][1], -63.4 - fall(path[i][0])], ring[i][k][0], ring[i][k + 1][0], ring[i][k + 1][0]].slice(0, 4), [path[i][0] + (path[i ? i - 1 : 1][0] - path[i][0]) * 0.1, path[i][1] + (path[i ? i - 1 : 1][1] - path[i][1]) * 0.1, -63.4 - fall(path[i][0])], null, 15);
  }

  // ---- first floor: joists, board, planks, finish, edge trim ----
  const hole = (y) => 62.5 + LOW * (y - F0), beamY = (x, y0, y1, z0, z1) => box((y) => x - 6.35 + UP * y, (y) => x + 6.35 + UP * y, y0, y1, z0, z1);
  P('joist', { d: 0 }); box((y) => -8 + 0.262 * y, (y) => 5.5 + 0.262 * y, 8.6, 215, 102, 116); [[8.65, 110.2], [127.6, 292.1], [473.2, 510.3]].forEach(([a, c], i) => { P(i === 2 ? 'slide' : 'joist', { d: i === 2 ? 0 : 0.3 + i * 0.35 }); box(a, c, -6.4, 6.4, 108.8, 116); }); [[36, 91.3], [108.7, 273.3], [290.7, 437.3], [454.7, 506]].forEach(([a, c], i) => { P('joist', { d: 0.15 + i * 0.28 }); box(a, c, 141.1, 153.9, 108.8, 116); });
  [118.9, 300.8, 464.5].forEach((x, i) => { P(i === 2 ? 'slide' : 'joist', { g: 1, d: i === 2 ? 0 : 0.3 + i * 0.35 }); beamY(x, 8.65, 138.8, 105, 116); P('joist', { g: 1, d: 0.3 + i * 0.35 }); beamY(x, 156.2, 214, 105, 116); });
  const cShape = (key, z0, z1) => { [[E, hole, F0, 164, { y1: 1 }, 0], [E, hole, 164, F1, { y0: 1, x1: 1 }, 0], [hole, 452, 164, F1, { x0: 1, x1: 1 }, 0.5], [452, 508, 164, F1, { x0: 1, y0: 1 }, 1], [452, 508, 92, 164, { y1: 1 }, 1]].forEach(([a, c, y0, y1, seam, d]) => { P(key, { d: 0, s: 7 }); box(a, c, y0, y1, z0, z1, seam); }); };
  cShape('clt', 116, 125); cShape('wood', 125, 127); cShape('finish', 127, 128);
  P('trim'); for (const [p, q, z] of [[F0, -6.2, 105], [-6.2, 6.2, 116.3], [6.2, 108, 105], [108, 163.4, 116.3]]) { box((y) => hole(y) + 0.4, (y) => hole(y) + 1.8, p, q, z, 129.4); box((y) => hole(y) + 1.8, (y) => hole(y) + 7, p, q, z, z + 1.3); } box((y) => hole(y) - 6, (y) => hole(y) + 0.4, F0, 163.4, 128.1, 129.4); P('trim'); box((y) => hole(y) + 1.8, 451, 162.2, 163.6, 116.3, 129.4); box((y) => hole(y) - 2, 451, 163.6, 169, 128.1, 129.4);

  // ---- stairs: boxes of two steps along the front, treads behind them ----
  const G = 10.85, FY = -9.6, MID = 31, BY1 = 91, sk = (x) => (y) => x + LOW * (y - FY), RAIL = -8;
  function stair(n, z, rise, n1, x1, mid, xEnd) {
    const h = rise / (2 * n1), fl = [[x1, z, x1 + (n1 - 1) * G + mid], [x1 + (n1 - 1) * G + mid, z + n1 * h, xEnd]], all = 2 * n1, ord = (k) => (k / all) * 0.92, B = `box${n}`, T = `tread${n}`;
    const front = (key, a, c, z0, z1, o, square) => { // the front part keeps clear of the columns that stand in it
      const right = square ? c : sk(c), hit = NOTCH.filter((x) => x + 9.2 > a && x - 9.2 < c + (square ? 0 : 4.4)); P(key, o); if (!hit.length) { box(sk(a), right, FY, MID, z0, z1); return; } box(sk(a), right, 9.2, MID, z0, z1); let from = sk(a), x0 = a + 4.4; for (const x of hit) { if (x - 9.2 > x0 + 0.5) box(from, x - 9.2, FY, 9.2, z0, z1); from = x + 9.2; x0 = from; } if (c > x0 + 0.5) box(from, right, FY, 9.2, z0, z1);
    };
    fl.forEach(([u, zb, stop], e) => {
      for (let j = 0; j < n1 / 2; j++) { const k = e * n1 + 2 * j, last = j === n1 / 2 - 1, top = zb + 2 * (j + 1) * h; front(B, u + 2 * j * G, last ? u + (n1 - 1) * G : u + (2 * j + 2) * G, Math.max(z, top - 21.3), last ? top - 0.01 : top, { d: ord(k), g: 1 }); }
      for (let k = 1; k < n1; k++) { const a = u + (k - 1) * G, top = zb + k * h; P(T, { d: ord(e * n1 + k), g: 1 }); box(sk(a - 0.9), sk(a + G + 0.4), MID + 0.3, BY1, top - 1.9, top); box(sk(a + 0.5), sk(a + 1.7), MID + 0.3, BY1, top - h, top - 1.9); }
      const a = u + (n1 - 1) * G, top = zb + n1 * h, d = ord(e * n1 + n1); front(T, a, stop, top - 2, top, { d, g: 0 }, e === 1); P(T, { d, g: 0 }); box(sk(a), e ? stop : sk(stop), MID, BY1, top - 2, top, { y0: 1 }); front(B, a + 0.6, stop, top - 9.6, top - 2, { d, g: 0 }, e === 1); P(B, { d, g: 0 }); box(sk(a + 0.6), e ? stop : sk(stop), MID, BY1, top - 9.6, top - 2, { y0: 1 });
      for (const y of [MID + 5, BY1 - 7]) { P(B, { d: ord(e * n1), g: 0 }); const low = (x, yy) => zb + ((x - LOW * (yy - FY) - u) / G) * h; box(sk(u + (e ? -4 : 12)), sk(a + 2), y - 3, y + 3, (x, yy) => Math.max(zb + (e ? -9.6 : 0), low(x, yy) - 13), (x, yy) => Math.max(zb + (e ? -8 : 0.6), low(x, yy) - 1.6)); } // the beams under the treads
    });
    // hand rail along the front, in steel; glazed rail along the back
    const line = (x) => { const [e, zb] = x < fl[1][0] ? [fl[0], fl[0][1]] : [fl[1], fl[1][1]]; return zb + Math.min(n1 - 1, Math.max(0, (x - e[0]) / G)) * h + h; }, bend = [x1 + 1, x1 + (n1 - 1) * G, fl[1][0], fl[1][0] + (n1 - 1) * G, xEnd - 1];
    const free = (a, c) => { let list = [[a, c]]; for (const x of NOTCH) list = list.flatMap(([p, q]) => (x + 9.6 <= p || x - 9.6 >= q ? [[p, q]] : [[p, x - 9.6], [x + 9.6, q]].filter(([r, s]) => s - r > 1))); return list; };
    const order = (x) => 0.92 * Math.min(1.08, Math.max(0, (x - x1) / (xEnd - x1)));
    for (let i = 0; i < 4; i++) for (const [a, c] of free(bend[i], bend[i + 1])) { P(`rail${n}`, { d: order(c + 12) }); bar([a, RAIL, line(a) + 32], [c, RAIL, line(c) + 32], 2.6, 2.4); }
    for (let x = x1 + 3; x < xEnd; x += G) { if (NOTCH.some((c) => Math.abs(c - x) < 10.6)) continue; P(`rail${n}`, { d: order(x + 8) }); const k = Math.floor((x - (x < fl[1][0] ? x1 : fl[1][0])) / G), foot = (x < fl[1][0] ? z : fl[1][1]) + h * Math.min(n1, 2 * (Math.floor(k / 2) + 1)); box(x - 0.8, x + 0.8, RAIL - 0.8, RAIL + 0.8, foot, line(x) + 31); }
    const gy = BY1 - 1, gx = LOW * (gy - FY), stops = [bend[0] - 13, bend[1], bend[2], bend[3], bend[3] + 14];
    for (let i = 0; i < 4; i++) { const a = stops[i], c = stops[i + 1], m = Math.max(1, Math.round((c - a) / (4 * G))); for (let k = 0; k < m; k++) { const p = a + ((c - a) * k) / m, q = a + ((c - a) * (k + 1)) / m; P(`pane${n}`, { d: order(q), glass: true }); face([[p + gx + 1, gy, line(p) - 3], [q + gx - 1, gy, line(q) - 3], [q + gx - 1, gy, line(q) + 31], [p + gx + 1, gy, line(p) + 31]]); P(`pane${n}`, { d: order(q) }); bar([p + gx, gy, line(p) + 32], [q + gx, gy, line(q) + 32], 1.8, 1.8); box(p + gx - 0.8, p + gx + 0.8, gy - 0.8, gy + 0.8, line(p) - 1.5, line(p) + 31.2); if (i === 3 && k === m - 1) box(q + gx - 0.8, q + gx + 0.8, gy - 0.8, gy + 0.8, line(q) - 1.5, line(q) + 31.2); } }
  }
  stair(1, 0, 128, 12, 98, 82.6, 547); stair(2, 128, 170, 16, 67.8, 59.8, 547);
  { // glazed rail around the opening of the first floor, and the one of the top floor
    const run = (key, p, q, m, d) => { for (let k = 0; k < m; k++) { const a = p.map((v, i) => v + ((q[i] - v) * k) / m), c = p.map((v, i) => v + ((q[i] - v) * (k + 1)) / m); P(key, { d, glass: true }); face([[a[0], a[1], a[2] + 2], [c[0], c[1], c[2] + 2], [c[0], c[1], c[2] + 31.5], [a[0], a[1], a[2] + 31.5]]); P(key, { d }); bar([a[0], a[1], a[2] + 32.4], [c[0], c[1], c[2] + 32.4], 1.8, 1.8); for (const e of k === m - 1 ? [a, c] : [a]) box(e[0] - 0.9, e[0] + 0.9, e[1] - 0.9, e[1] + 0.9, e[2], e[2] + 31.5); } };
    run('guard', [66.5, 97, 128], [83.4, 170.6, 128], 1, 0); run('guard', [83.4, 170.6, 128], [446, 170.6, 128], 6, 0); run('guardU', [-30, 96.8, 297.8], [424, 96.8, 297.8], 6, 0);
  }

  // ---- hung ceilings with strings and ducts ----
  const tray = (key, a, c, y0, y1, z, hgt, walls, gaps = [], o) => { P(key, { o }); box(a, c, y0, y1, z, z + 3); const w = 1.6, cut = (p, q) => { let l = [[p, q]]; for (const x of gaps) l = l.flatMap(([r, s]) => (x + 7.5 <= r || x - 7.5 >= s ? [[r, s]] : [[r, x - 7.5], [x + 7.5, s]].filter(([m, n]) => n - m > 1))); return l; }; if (walls.y0) for (const [p, q] of cut(f(a, y0), f(c, y0))) box(p, q, y0, y0 + w, z + 3, z + hgt); if (walls.y1) for (const [p, q] of cut(f(a, y1), f(c, y1))) box(p, q, y1 - w, y1, z + 3, z + hgt); if (walls.x0) box((y) => f(a, y), (y) => f(a, y) + w, y0 + w, y1 - w, z + 3, z + hgt); if (walls.x1) box((y) => f(c, y) - w, (y) => f(c, y), y0 + w, y1 - w, z + 3, z + hgt); };
  const under = (x) => (y) => x + LOW * (y + 8); // the tray stays 2 under the joists, its sides stand up beside them
  tray('tray', under(8), under(67), -8, 163, 69, 35, { y0: 1, x0: 1, x1: 1 }, [], [0, 0, 11.8]); tray('tray', under(10), 452, 165, 202, 69, 35, { y0: 1, x0: 1, y1: 1 }, [], [0, 0, 11.8]); tray('tray', 453, 509, 93, 202, 69, 35, { y0: 1, x0: 1 }, [], [0, -25, 11.8]);
  const string = (key, x, y, z, l, o) => { P(key, { o }); box(x - 5.5, x + 5.5, y - 5.5, y + 5.5, z, z + 1.2); box(x - 0.8, x + 0.8, y - 0.8, y + 0.8, z + 1.2, z + l); box(x - 2, x + 2, y - 2, y + 2, z + 1.2, z + 5); }; string('hang', 46, 148, 72, 33, [0, 0, 11.8]); string('hang', 40, 40, 72, 33, [0, 0, 11.8]); string('hang', 428, 184, 72, 33, [0, 0, 11.8]); string('hang', 480, 120, 72, 33, [0, -25, 11.8]);
  const duct = (key, z) => { P(key); box(372, 500, 192, 201, z, z + 8); box(491, 500, 150, 192, z, z + 8); box(500, 578, 150, 159, z, z + 8); box((y) => 362, 372, 190.5, 202.5, z - 1.5, z + 6); }; duct('duct', 76);
  const U = (x, y0 = 92) => (y) => x + UP * (y - y0); tray('trayU', U(-31), 505, 92, 222, 456, 35, { y0: 1, x0: 1, y1: 1 }); [[24, 157], [28, 112], [189, 112], [353, 112], [270, 200]].forEach(([x, y]) => string('hangU', x, y, 459, 43)); duct('ductU', 464);

  // ---- upper half: roof beams, top floor ----
  const beamX = (x0, x1, y, w = 11, h = 9.5, dz = 0) => { P('beamU'); box(x0, x1, y - w / 2, y + w / 2, (a, c) => roofAt(a, c) - dz - h, (a, c) => roofAt(a, c) - dz); };
  beamX(8.65, 110.2, 0); beamX(127.6, 292.1, 0); beamX(309.5, 455.8, 0); beamX(473.2, 517, 0); beamX(-40.8, -27.7, 147.5); beamX(-10.3, 91.3, 147.5); beamX(108.7, 273.3, 147.5); beamX(290.7, 437.3, 147.5); beamX(454.7, 497, 147.5); beamX(-41, 500, 91.5, 8, 5, 4.6);
  [0, 118.9, 300.8, 464.5].forEach((x, i) => { P('beamU', { g: 1 }); const k = (COL[4 + i][1] - x) / 147.5; box((y) => x + k * y - 5.5, (y) => x + k * y + 5.5, 8.65, 138.8, (a, c) => roofAt(a, c) - 9.5, roofAt); for (const [a, c] of [[i < 3 ? 8.65 : 97.5, 138.8], [156.2, 219]]) { P('joistU', { g: 1 }); box((y) => x + k * y - 6.35, (y) => x + k * y + 6.35, a, c, 280.1, 291.3); } }); // the last one ends behind the stair
  [[-34.4, -27.7], [-10.3, 91.3], [108.7, 273.3], [290.7, 437.3], [454.7, 503]].forEach(([a, c]) => { P('joistU'); box(a, c, 141.1, 153.9, 280.1, 291.3); });
  P('floorU', { s: 7 }); box(U(-33.3, 88), 340, 88, 222, 291.3, 297.8); P('floorU', { s: 7 }); box(340, 505, 91.6, 222, 291.3, 297.8, { x0: 1 }); // steps back beside the stair

  // ---- walls: folded sheet around every pane, window frames, glass ----
  /** at(s, h, d): point along the wall, height, distance outward. Each pane sits at the back of its own funnel of four folded faces. */
  function wall(at, start, pitch, cells, { h0, top, deep, metal, frame, glass, inset = 1, order = (i) => i / cells.length, own }) {
    cells.forEach((list, i) => {
      const s0 = start + i * pitch, s1 = s0 + pitch, d = order(i), mids = list.slice(1).map((c, k) => (list[k][3] + c[2]) / 2), tops = (s) => f(top, s);
      list.forEach(([a, c, lo, hi], k) => {
        lo = Math.max(lo, (k ? mids[k - 1] : h0 + inset) + 1.5); hi = Math.min(hi, (k < list.length - 1 ? mids[k] : Math.min(tops(s0), tops(s1)) - inset) - 1.5);
        const z0 = k ? () => mids[k - 1] : () => h0, z1 = k < list.length - 1 ? () => mids[k] : tops, y0 = s0 + a, y1 = s0 + c, w = 1.4, B = [[y0 - w, lo - w], [y1 + w, lo - w], [y1 + w, hi + w], [y0 - w, hi + w]], S = [s0 + inset, s1 - inset], e0 = k ? Math.min(inset, Math.max(0, lo - w - mids[k - 1])) : inset, e1 = k < list.length - 1 ? Math.min(inset, Math.max(0, mids[k] - hi - w)) : inset, M = [[S[0], z0(S[0]) + e0], [S[1], z0(S[1]) + e0], [S[1], z1(S[1]) - e1], [S[0], z1(S[0]) - e1]], O = [[s0, z0(s0)], [s1, z0(s1)], [s1, z1(s1)], [s0, z1(s0)]];
        P(metal, { d }); for (let e = 0; e < 4; e++) { const g = (e + 1) % 4; face([at(...M[e], deep), at(...M[g], deep), at(...B[g], 0), at(...B[e], 0)]); quad([at(...O[e], deep), at(...O[g], deep), at(...M[g], deep), at(...M[e], deep)]); }
        const fr = own?.(i, k) ?? frame; if (fr) { P(fr, { d }); const ring = (p, q, r, s) => { const c8 = [0.2, 2.6].flatMap((m) => [at(p, r, m), at(q, r, m), at(q, s, m), at(p, s, m)]), mid = [0, 1, 2].map((x) => c8.reduce((t, v) => t + v[x], 0) / 8); for (const e of [[4, 5, 6, 7], [0, 1, 2, 3], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]]) quad(e.map((x) => c8[x]), mid); if (hulls) now.hulls.push(c8); }, g = 1.7; ring(y0 - w, y1 + w, lo - w, lo + g); ring(y0 - w, y1 + w, hi - g, hi + w); ring(y0 - w, y0 + g, lo + g, hi - g); ring(y1 - g, y1 + w, lo + g, hi - g); }
        P(own?.(i, k) ?? glass, { d, glass: true }); const g = own?.(i, k) || frame ? 1.9 : 0; face([at(y0 + g, lo + g, 1.4), at(y1 - g, lo + g, 1.4), at(y1 - g, hi - g, 1.4), at(y0 + g, hi - g, 1.4)]);
      });
    });
  }
  const plate = (key, p, d) => { P(key, { d }); const n = p.length / 2, mid = [0, 1, 2].map((k) => p.reduce((s, v) => s + v[k], 0) / p.length); for (let i = 0; i < n; i++) quad([p[i], p[(i + 1) % n], p[n + ((i + 1) % n)], p[n + i]], mid); quad(p.slice(0, 4), mid); quad(p.slice(4, 8), mid); if (hulls) now.hulls.push(p); };
  const block = (key, at, s0, s1, h0, h1, d0, d1, d) => { const h = (v, s) => f(v, s); plate(key, [at(s0, h(h0, s0), d0), at(s1, h(h0, s1), d0), at(s1, h(h1, s1), d0), at(s0, h(h1, s0), d0), at(s0, h(h0, s0), d1), at(s1, h(h0, s1), d1), at(s1, h(h1, s1), d1), at(s0, h(h1, s0), d1)], d); };
  /** Half-round fin standing on the wall: s, radius, foot, head */
  function fin(key, at, s, z0, z1, d, joint, cut = Infinity) { const r = 8.6, q = 12 / 8.6, N = 9, A = s + r > cut ? Math.acos((s - cut) / r) : Math.PI, e = Math.min(s + r, cut), pt = (k, z) => { const a = (k / N) * A; return at(s - r * Math.cos(a), z, r * q * Math.sin(a)); }, o = at(s, 0, 0), nr = (k) => { const a = (k / N) * A, p = at(s - q * Math.cos(a), 0, Math.sin(a)), l = Math.hypot(p[0] - o[0], p[1] - o[1]); return [(p[0] - o[0]) / l, (p[1] - o[1]) / l, 0]; }; for (const [a, c] of [[z0, joint - 0.5], [joint + 0.5, z1]]) { P(key, { d }); for (let k = 0; k < N; k++) quad([pt(k, a), pt(k + 1, a), pt(k + 1, c), pt(k, c)], at(s, (a + c) / 2, 0), [nr(k), nr(k + 1), nr(k + 1), nr(k)], (k ? 8 : 0) | (k < N - 1 ? 2 : 0)); for (const z of [a, c]) for (let k = 1; k < N - 1; k += 2) quad([pt(0, z), pt(k, z), pt(k + 1, z), pt(Math.min(N, k + 2), z)], at(s, (a + c) / 2, 0), null, 15); quad([pt(0, a), at(e, a, 0), at(e, c, 0), pt(0, c)], at(s - r / 2, (a + c) / 2, 2)); if (e < s + r) { quad([at(e, a, 0), pt(N, a), pt(N, c), at(e, c, 0)], at(s - r / 2, (a + c) / 2, 1)); for (const z of [a, c]) quad([pt(0, z), pt(N, z), at(e, z, 0), at(e, z, 0)], at(s - r / 2, (a + c) / 2, 1), null, 15); } if (hulls) now.hulls.push([...[a, c].flatMap((z) => [at(s - r, z, 0), at(e, z, 0), at(Math.min(e, s + r * 0.75), z, r * q * 0.75), at(Math.min(e, s + r * 0.3), z, r * q), at(s - r * 0.3, z, r * q), at(s - r * 0.75, z, r * q * 0.75)])]); } }
  const angle = (key, at, s, h, d) => { P(key, { d }); const c8 = (p, q, r, t, m, n) => { const v = [m, n].flatMap((x) => [at(p, r, x), at(q, r, x), at(q, t, x), at(p, t, x)]), mid = [0, 1, 2].map((k) => v.reduce((a, c) => a + c[k], 0) / 8); for (const e of [[4, 5, 6, 7], [0, 1, 2, 3], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]]) quad(e.map((x) => v[x]), mid); if (hulls) now.hulls.push(v); }; c8(s - 7, s + 7, h, h + 12, 2, 3); c8(s - 7, s + 7, h - 1.2, h, 2, 8); for (const [x, z] of [[-3.4, 3.4], [3.4, 3.4], [-3.4, 8.4], [3.4, 8.4]]) c8(s + x - 1.1, s + x + 1.1, h + z - 1.1, h + z + 1.1, 3, 3.9); };

  const front = (y0) => (s, h, d) => [s, y0 - d, h], atticTop = (s) => 620.8 - 0.0713 * s, up = (l, z) => l.map((m) => m.map(([a, c, p, q]) => [a, c, p + z, q + z]));
  { // upper front wall, in its place in the drawing
    const at = front(-10.6), hi = up(ATTIC, 248); wall(at, 8.5, 40.35, hi, { h0: 477, top: atticTop, deep: 9, metal: 'attic', frame: null, glass: 'paneF' }); block('attic', at, 0.5, 8.5, 477, atticTop, 0, 9.2, 0); block('attic', at, 533.05, 538.6, 477, atticTop, 0, 9.2, 0); block('attic', at, 0.5, 538.6, 471.5, 477, 0, 10, 0); block('attic', at, 0.5, 538.6, atticTop, (s) => atticTop(s) + 3.4, 0, 10, 0);
    for (let i = 0; i < 13; i++) { const s = 18.1 + i * 43.58, a = i ? s - 21.79 : 0.5, c = i < 12 ? s + 21.79 : 538; fin('fins', at, s, 281.5, 471.4, 0, 321, 538.6); P('paneF', { glass: true }); face([at(a, 290, 0.1), at(c, 290, 0.1), at(c, 472, 0.1), at(a, 472, 0.1)]); }
  }
  { // upper end wall, pulled out to the left
    const at = (s, h, d) => [-28.5 + UP * (s + 16) - d, s, h], hi = up(LEFT, 240), lo = hi.map((m) => m.slice(0, 2)), hiA = hi.map((m) => m.slice(2)), top = (s) => 610.5 + 0.133 * (s + 16), PL = (i) => Math.min(-14.05 + 41.49 * i, 224.6);
    for (let i = 0; i < 7; i++) block('steelL', at, PL(i) - 1.9, PL(i) + 1.9, 286, (s) => top(s) - 3, -4.4, -0.6, 0); for (const [a, c] of [[286, 289.6], [476, 479.6], [(s) => top(s) - 3.6, top]]) block('steelL', at, -17.9, 226.5, a, c, -4.4, -0.6, 0);
    for (let i = 1; i < 7; i++) for (const h of [286, 476]) angle('angleL', (s, z, d) => at(s, z, d > 4 ? -4.2 : (d - 3) * 0.6), 9.8 + 41.49 * (i - 1), h, 0);
    wall(at, -14.5, 41, hiA, { h0: 477, top: (s) => top(s) - 2.4, deep: 9, metal: 'frameL', frame: 'windowL', glass: 'glassL', order: (i) => i / 6 }); block('frameL', at, -16, 230, 471.5, 477, 0, 10, 0); block('frameL', at, -16, 230, (s) => top(s) - 2.4, top, 0, 10, 0);
    lo.forEach((m, i) => m.forEach(([a, c, p, q]) => { const s0 = -14.5 + 41 * i, d = i / 6; P('windowL', { d }); const ring = (u0, u1, r, s) => { const v = [0.2, 2.6].flatMap((x) => [at(u0, r, x), at(u1, r, x), at(u1, s, x), at(u0, s, x)]), mid = [0, 1, 2].map((k) => v.reduce((t, w) => t + w[k], 0) / 8); for (const e of [[4, 5, 6, 7], [0, 1, 2, 3], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]]) quad(e.map((x) => v[x]), mid); if (hulls) now.hulls.push(v); }; ring(s0 + a - 1.4, s0 + c + 1.4, p - 1.4, p + 1.7); ring(s0 + a - 1.4, s0 + c + 1.4, q - 1.7, q + 1.4); ring(s0 + a - 1.4, s0 + a + 1.7, p + 1.7, q - 1.7); ring(s0 + c - 1.7, s0 + c + 1.4, p + 1.7, q - 1.7); P('glassL', { d, glass: true }); face([at(s0 + a + 1.9, p + 1.9, 1.4), at(s0 + c - 1.9, p + 1.9, 1.4), at(s0 + c - 1.9, q - 1.9, 1.4), at(s0 + a + 1.9, q - 1.9, 1.4)]); }));
    for (let i = 0; i < 5; i++) fin('finsL', (s, h, d) => at(s, h, d + 2.8), 23.9 + 42.56 * i, 272, 471.4, i / 5, 311);
  }
  { // ground floor: front wall pulled out to the right, end wall lifted with the floor
    const at = front(-19.6); for (let i = 0; i < 13; i++) { block('steel', at, 59.7 + 40.3 * i, 63.1 + 40.3 * i, -8.5, 143, -3.9, -0.5, i / 13); if (i < 12) angle('angle', (s, h, d) => at(s, h, d * 0.56 - 5), 91 + 40.3 * i, -8.4, i / 13); }
    wall(at, 62.4, 40.3, GROUND, { h0: -12.5, top: 147.4, deep: 9, metal: 'frame', frame: 'window', glass: 'glass', own: (i, k) => (i === 1 && !k ? 'door' : undefined) });
    const side = (s, h, d) => [-19.6 + LOW * (s + 15.5) - d, s, h]; wall(side, -15.5, 36.8, END, { h0: -12.5, top: 149, deep: 6.5, metal: 'end', frame: null, glass: 'paneE', order: (i) => i / 6 }); block('end', side, 205.3, 218.7, -12.5, 149, 0, 6.5, 1);
  }

  // ---- roof ----
  const RL = (y) => -33 - 0.121 * (y - 90), RR = (y) => 512 - 0.125 * (y + 18), RI = (y) => 424 - 0.148 * (y - 90), on = (dz) => (x, y) => roofAt(x, y) + dz;
  const ell = (key, z0, z1) => { P(key, { s: 7, g: 1 }); box(RL, RI, 90, 222, on(z0), on(z1), { x1: 1 }); P(key, { s: 7, g: 1 }); box(RI, RR, 90, 222, on(z0), on(z1), { x0: 1, y0: 1 }); P(key, { s: 7, g: 1 }); box(RI, RR, -18, 90, on(z0), on(z1), { y1: 1 }); };
  ell('deck', 0, 9); ell('woolR', 9, 14.6); ell('vaporR', 14.6, 15.1); ell('sheet', 19.2, 20.2);
  const long = (y, x1 = 0) => { P('purlin'); box(RL(y) + 1, x1 || RR(y) - 1, y - 1.6, y + 1.6, on(15.1), on(17.2)); }; [92, 134.5, 177, 219.5].forEach((y) => long(y, y === 92 ? 422 : 0)); for (let i = 0; i < 9; i++) { P('purlin'); const x = -30 + 57.3 * i; box((y) => x - 0.121 * (y - 90) - 1.6, (y) => x - 0.121 * (y - 90) + 1.6, 90.6, 221, on(17.2), on(19.1)); }
  P('purlin'); box((y) => RI(y) + 1, (y) => RI(y) + 4.2, -17, 90, on(17.2), on(19.1)); P('purlin'); box((y) => RR(y) - 5, (y) => RR(y) - 1.8, -17, 221, on(17.2), on(19.1)); for (let y = -8; y < 215; y += 32) { P('anchor', { d: 1 }); box((c) => RR(c) - 9, (c) => RR(c) - 5.2, y - 2.6, y + 2.6, on(17.2), on(19)); } for (const y of [-15, 30, 62]) { P('purlin'); box(RI(y) + 1, RR(y) - 1, y - 1.6, y + 1.6, on(15.1), on(17.2)); }
  for (let i = 0; i < 9; i++) for (const y of [113, 156, 199]) { const x = -30 + 57.3 * i - 0.121 * (y - 90); P('anchor', { d: i / 9 }); box(x - 3.2, x + 3.2, y - 2.6, y + 2.6, on(15.2), on(17.1)); } for (let i = 0; i < 8; i++) for (const y of [92, 134.5]) { const x = -1.5 + 57.3 * i - 0.121 * (y - 90); if (x > 415 && y < 100) continue; P('anchor', { d: i / 9 }); box(x - 2.6, x + 2.6, y - 3.2, y + 3.2, on(17.3), on(19)); }
  { // flashing round the edge, gutter along the left and the inner right edge
    const strip = (key, a, c, y0, y1, z0, z1) => { P(key); box(a, c, y0, y1, on(z0), on(z1)); }; strip('flash', (y) => RL(y) - 1.4, (y) => RL(y) - 0.2, 88.6, 223.4, 15.6, 21.6); strip('flash', (y) => RL(y) - 0.2, (y) => RR(y) + 0.2, 222.2, 223.4, 15.6, 21.6); strip('flash', (y) => RR(y) + 0.2, (y) => RR(y) + 1.4, -19.4, 223.4, 15.6, 21.6); strip('flash', (y) => RI(y), (y) => RR(y) + 0.2, -19.4, -18.2, 15.6, 21.6); strip('flash', (y) => RL(y) - 0.2, (y) => 419, 88.6, 89.8, 15.6, 21.6);
    P('gutter', { o: [0, 0, 24] }); box((y) => RL(y) - 8.4, (y) => RL(y) - 1.6, 97, 224, on(-11), on(-10)); box((y) => RL(y) - 8.4, (y) => RL(y) - 7.4, 97, 224, on(-10), on(3)); box((y) => RL(y) - 2.6, (y) => RL(y) - 1.6, 97, 224, on(-10), on(3)); P('gutter'); box(RI, RR, -26.4, -19.6, on(5), on(6)); box(RI, RR, -26.4, -25.4, on(6), on(15)); box(RI, RR, -20.6, -19.6, on(6), on(15));
  }
  { // skylight: channel with its infill, angles, frame, six panes
    const web = (key, a, c, y0, y1, z0, z1) => { P(key, { s: 3 }); box(a, c, y0, y1, on(z0), on(z1)); }; const xe = 418;
    web('curb', -38.9, xe, 87.2, 88.4, 0.4, 17.4); web('curb', -38.9, xe, 83, 87.2, 16.2, 17.4); web('curb', -38.9, xe, 83, 87.2, 0.4, 1.6); web('infill', -37.9, xe, 83.4, 87.1, 1.7, 16.1); const r = (d) => (y) => RI(y) - d; web('curb', r(1.6), r(0.4), -24, 83, 0.4, 17.4); web('curb', r(5.8), r(1.6), -24, 83, 16.2, 17.4); web('curb', r(5.8), r(1.6), -24, 83, 0.4, 1.6); web('infill', r(5.4), r(1.7), -23.5, 83, 1.7, 16.1);
    const at = (s, h, d) => [s, 83 - d, roofAt(s, 83 - d) + h]; [95, 223, 352].forEach((s, i) => angle('bracket', (a, h, d) => at(a, h, d - 1.9), s, -1.2, i / 3)); angle('bracket', (a, h, d) => { const y = a, x = RI(y) - 5.8 - d + 1.9; return [x, y, roofAt(x, y) + h]; }, 33, -1.2, 1);
    const L0 = (y) => -39.4 - 0.121 * (y - 90), L1 = (y) => RI(y) - 10, Y0 = -27.9, Y1 = 80.9, B = 10, z0 = 0.8, z1 = 6.8, S = (key, a, c, y0, y1) => { P(key); box(a, c, y0, y1, on(z0), on(z1)); }; S('skyframe', L0, L1, Y0, Y0 + B); S('skyframe', L0, L1, Y1 - B, Y1); S('skyframe', L0, (y) => L0(y) + B, Y0 + B, Y1 - B); S('skyframe', (y) => L1(y) - B, L1, Y0 + B, Y1 - B); for (let i = 1; i < 6; i++) S('skyframe', (y) => L0(y) + 74.4 * i - 1.8, (y) => L0(y) + 74.4 * i + 1.8, Y0 + B, Y1 - B);
    for (let i = 0; i < 6; i++) { const wide = (y) => L1(y) - L0(y) - 21.1, a = (y) => L0(y) + 14.9 + (wide(y) * i) / 6 + 0.8, c = (y) => L0(y) + 14.9 + (wide(y) * (i + 1)) / 6 - 0.8; P('skyglass', { d: i / 6, glass: true }); const y0 = -21.4, y1 = 76.5, z = 7.6, p = (x, y) => [x(y), y, roofAt(x(y), y) + z]; face([p(a, y0), p(c, y0), p(c, y1), p(a, y1)]); }
  }
  return { solid, clear, pieces };
}
