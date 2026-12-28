// Symbols of materials on cut faces, for the lit look (lit.js; README, "Hatch"). They follow the symbols of American drawings (A/E/C CADD Standard, Appendix D): dots and small triangles for concrete, pairs of slanted lines for steel, and so on. All of them are drawn here, nothing is copied.
// Sizes are inches on paper. A view has a drawing scale, so a symbol keeps its size on the building while the camera moves, and a line keeps the width of its pen.
import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RGBAFormat, RepeatWrapping } from 'three';

/** the number of a material (`fill` in the data). plain: cut, but no structure: an even face with a thinner outline */
export const KIND = { plain: 0, concrete: 1, brick: 2, steel: 3, wood: 4, earth: 5, insulation: 6, precast: 7, block: 8, lumber: 9, blocking: 10, glulam: 11, clt: 12, plywood: 13, gypsum: 14, batt: 15, gravel: 16, grout: 17 };
const NAMES = [[/precast/, 'precast'], [/blocking/, 'blocking'], [/block|cmu/, 'block'], [/brick|masonry/, 'brick'], [/grout|mortar|sand/, 'grout'], [/concrete/, 'concrete'], [/steel/, 'steel'], [/glulam|glued/, 'glulam'], [/clt|cross-lam/, 'clt'], [/plywood/, 'plywood'], [/gypsum|plaster/, 'gypsum'], [/batt|mineral wool/, 'batt'], [/insulation/, 'insulation'], [/gravel|crushed/, 'gravel'], [/earth|soil/, 'earth'], [/lumber/, 'lumber'], [/wood|oak/, 'wood']];
/** the material by its name in the data */
export const kindOf = (mat = '') => KIND[NAMES.find(([r]) => r.test(mat.toLowerCase()))?.[1]] ?? 0;
/** what carries the building gets the heavy outline; touching parts of cast concrete are one piece and get no line between them, and so are the pieces of a plain wall */
export const heavy = (k) => k === 1 || k === 2 || k === 3 || (k > 6 && k < 13), oneCast = (k) => k < 2;

// face: the color of the cut face, before the light of the view (`cut`); on a dark face the lines are light
const FACE = { plain: '#c4beb3', concrete: '#dbd6cb', brick: '#d3b5a4', steel: '#4b525b', wood: '#dcc19a', earth: '#a39480', insulation: '#e3dcc0', precast: '#dbd6cb', block: '#d6d2c8', lumber: '#dcc6a4', blocking: '#dcc6a4', glulam: '#dcc6a4', clt: '#dcc6a4', plywood: '#d9bf97', gypsum: '#e4e1d9', batt: '#e6d9b8', gravel: '#c9c2b4', grout: '#cfcac0' };
const lin = (v) => v ** 2.2, rgb = (hex) => [1, 3, 5].map((i) => lin(parseInt(hex.slice(i, i + 2), 16) / 255));
export const MANY_KINDS = Object.keys(KIND).length;
export const faces = () => Object.keys(KIND).flatMap((k) => rgb(FACE[k]));

/** the scale of a view: inches on paper for one foot, the usual one next to the size on the screen (96 px are one inch) */
const SCALES = [1 / 4, 1 / 2, 1, 1.5, 3, 6];
export const scaleFor = (pxPerFoot) => SCALES.reduce((a, b) => (Math.abs(Math.log((b * 96) / pxPerFoot)) < Math.abs(Math.log((a * 96) / pxPerFoot)) ? b : a));
/** from one scale to another: [the one before, the one after, how much of the second is seen] */
export const toScale = (was, to, p) => (!was || p >= 1 || was[1] === to ? [to, to, 0] : p <= 0 ? was : [was[2] > 0.5 ? was[1] : was[0], to, p]);

// ---- marks that lie about by chance: concrete, gravel, plaster. Worked out once on a tile that repeats; each point of the tile keeps its distance to the next mark, so a line has the same width at every size
export const TILE = 2, REACH = 0.05; // the tile in inches on paper; the greatest distance that is kept
const chance = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const gapOf = (a, b) => { const d = Math.abs(a - b); return Math.min(d, TILE - d); };
/** n places, one after the other, each the farthest from all that are there; size(i): the room a mark takes */
function spread(n, size, r, there = [], tries = 10) { const P = [...there]; for (let i = 0; i < n; i++) { const s = size(i); let best = null, far = -1e9; for (let k = 0; k < tries; k++) { const x = r() * TILE, y = r() * TILE; let d = 1e9; for (const q of P) d = Math.min(d, Math.hypot(gapOf(x, q[0]), gapOf(y, q[1])) - q[2] - s); if (d > far) { far = d; best = [x, y, s]; } } P.push(best); } return P.slice(there.length); }
/** the marks of one material: [x0, y0, x1, y1, half width]: a stroke, or a dot when both ends are the same */
export const MARKS = {
  concrete() { // stones: open triangles of different size, none like the other; between them dots of sand
    const r = chance(7), out = [], T = spread(34, (i) => 0.032 + 0.05 * (1 - i / 34) ** 1.6, r, [], 24);
    for (const [x, y, s] of T) { const a = r() * 6.2832, P = [0, 1, 2].map((k) => { const t = a + k * 2.0944 + (r() - 0.5) * 0.7, l = s * (0.86 + 0.3 * r()); return [x + Math.cos(t) * l, y + Math.sin(t) * l]; }); P.forEach((p, k) => out.push([...p, ...P[(k + 1) % 3], 0])); }
    for (const [x, y, s] of spread(150, (i) => (i < 40 ? 0.0085 : i < 90 ? 0.0055 : 0.003), r, T.map(([x, y, s]) => [x, y, s * 1.15]), 9)) out.push([x, y, x, y, s]); return out;
  },
  gravel() { // pebbles, one beside the other
    const r = chance(11), out = [], size = (i) => 0.082 - 0.056 * Math.min(1, i / 150) ** 0.6; for (const [x, y, s0] of spread(230, size, r, [], 40)) { const n = 9, a = r() * 6.2832, f = 0.68 + 0.24 * r(), b = r() * 6.2832, s = s0 * 1.02, P = Array.from({ length: n }, (_, k) => { const t = (k / n) * 6.2832, l = s * (0.95 + 0.1 * r()), u = Math.cos(t + b) * l, v = Math.sin(t + b) * l * f; return [x + u * Math.cos(a) - v * Math.sin(a), y + u * Math.sin(a) + v * Math.cos(a)]; }); P.forEach((p, k) => out.push([...p, ...P[(k + 1) % n], 0])); } return out;
  },
  fine() { // plaster, gypsum board, mortar: dots only
    const r = chance(5), n = 26, c = TILE / n, out = []; for (let i = 0; i < n * n; i++) { const x = ((i % n) + 0.5 + (r() - 0.5) * 0.9) * c, y = (Math.floor(i / n) + 0.5 + (r() - 0.5) * 0.9) * c; out.push([x, y, x, y, r() < 0.2 ? 0.0045 : 0.0015]); } return out;
  },
};
/** distance to the next mark at n x n points of the tile, as bytes: 255 on the mark, 0 at REACH and beyond */
export function field(marks, n) {
  const F = new Float32Array(n * n).fill(REACH), k = TILE / n; for (const [x0, y0, x1, y1, w] of marks) { const dx = x1 - x0, dy = y1 - y0, l2 = dx * dx + dy * dy, m = REACH + w, i0 = Math.floor((Math.min(x0, x1) - m) / k), i1 = Math.ceil((Math.max(x0, x1) + m) / k), j0 = Math.floor((Math.min(y0, y1) - m) / k), j1 = Math.ceil((Math.max(y0, y1) + m) / k); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const x = (i + 0.5) * k - x0, y = (j + 0.5) * k - y0, t = l2 ? Math.max(0, Math.min(1, (x * dx + y * dy) / l2)) : 0, d = Math.sqrt((x - dx * t) ** 2 + (y - dy * t) ** 2) - w, o = (((j % n) + n) % n) * n + (((i % n) + n) % n); if (d < F[o]) F[o] = Math.max(0, d); } } return Uint8Array.from(F, (d) => Math.round(255 * (1 - d / REACH)));
}
/** the picture with the distances; kinds: the materials that are there, so that nothing is worked out for others */
export function markTexture(kinds, n = 512) { const has = (...l) => l.some((k) => kinds.has(KIND[k])), data = new Uint8Array(n * n * 4); [['concrete', has('concrete', 'precast')], ['gravel', has('gravel')], ['fine', has('gypsum', 'grout')]].forEach(([name, on], c) => { if (on) field(MARKS[name](), n).forEach((v, i) => { data[4 * i + c] = v; }); }); const t = new DataTexture(data, n, n, RGBAFormat); t.wrapS = t.wrapT = RepeatWrapping; t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t; }

/** ink(k, p, face, ft): how much ink lies on a dot of the picture. k: material, p: place in the plane of the cut in feet, face: place along and across the face, its length and thickness in feet, thin: how thick the material is in feet, ft: feet for one dot of the picture */
export const HATCH = /* glsl */ `
  uniform sampler2D tMarks; uniform vec3 uHatch, uFace[${MANY_KINDS}]; uniform float uRatio;
  float every(float x, float p) { return abs(fract(x / p + .5) - .5) * p; } // distance to the next one of many lines
  float mark(float k, vec2 q, vec4 h, float foot, vec4 t) { // distance to the next line of the symbol, in inches on paper; h: the face; foot: inches on paper for one foot; t: the tile. One way out at the end: with a return in every line the compiler on Windows takes twice as long, and the page waits for it
    vec2 m = vec2(q.x + q.y, q.y - q.x) * .70710678, a = h.xy / h.zw; float inch = foot / 12., d;
    if (k < .5) d = 9.;
    else if (k < 1.5 || k > 6.5 && k < 7.5) d = (1. - t.r) * ${REACH};
    else if (k < 2.5) d = every(m.y, .125);
    else if (k < 3.5) d = min(every(m.y, .115), every(m.y - .036, .115));
    else if (k < 4.5) d = h.z > 4. * h.w ? every(h.y + .014 * sin(h.x * 4.) + .008 * sin(h.x * 9.7 + 2.), .05) : every(length(h.xy - h.zw * vec2(.42, -.8)), .055);
    else if (k < 5.5) { vec2 c = q * 4.; d = every((mod(floor(c.x) + floor(c.y), 2.) < .5 ? c.x : c.y) + 1. / 6., 1. / 3.) * .25; }
    else if (k < 6.5) d = min(every(h.x, .094), every(h.y, .094));
    else if (k < 8.5) d = min(every(m.x, .125), every(m.y, .125));
    else if (k < 10.5) { float s = h.z * h.w / length(h.zw), u = abs(a.x - a.y) * s; d = k < 9.5 ? min(u, abs(a.x + a.y - 1.) * s) : u; }
    else if (k < 11.5) d = every(h.z < 3. * h.w ? h.x : h.y, 1.5 * inch); // cut across: the layers lie one on the other over the depth of the beam
    else if (k < 12.5) { float n = clamp(floor(h.w / inch / 2.75) * 2. + 1., 3., 9.), l = a.y * n, w = 5.5 * inch; d = every(a.y, 1. / n) * h.w; if (mod(floor(l), 2.) > .5) d = min(min(d, every(h.x, w)), every(length(vec2((fract(h.x / w) - .5) * w, (fract(l) + .7) * h.w / n)), .05)); }
    else if (k < 13.5) { float i = h.w / inch, n = i < .5 ? 3. : i < .8 ? 5. : 7., l = floor(a.y * n); d = min(every(a.y, 1. / n) * h.w, every((h.x + (mod(l, 2.) < .5 ? h.y : -h.y)) * .70710678, .055)); }
    else if (k > 14.5 && k < 15.5) { float r = h.w * .125, j = floor(h.x / (2. * r)), x = abs(h.x - (j + .5) * 2. * r), y = mod(j, 2.) < .5 ? h.y : h.w - h.y; d = y > h.w - r ? abs(length(vec2(x, y - h.w + r)) - r) : y < r ? length(vec2(x - r, r - y)) : abs(x - r); }
    else d = (1. - (k > 15.5 && k < 16.5 ? t.g : t.b)) * ${REACH};
    return d; }
  vec4 tile(vec2 q) { return texture(tMarks, mat2(.95783, .28735, -.28735, .95783) * q / ${TILE.toFixed(1)}); } // it lies turned, so that a long face does not show how it repeats
  float ink(float k, vec2 p, vec4 face, float thin, float ft) { float a = 0.; vec4 t[2] = vec4[2](tile(p * uHatch.x), tile(p * uHatch.y));
    for (int i = 0; i < (uHatch.z > .002 ? 2 : 1); i++) { // one scale, or two while the first changes into the second
      float foot = i < 1 ? uHatch.x : uHatch.y, e = ft * foot, px = e * uRatio, w = max(.009, 1.2 * px); // e: inches of paper for one dot of the picture, px: for one CSS pixel
      float b = clamp((w * .5 - mark(k, p * foot, face * foot, foot, t[i])) / e + .5, 0., 1.) * smoothstep(1. / 44., 1. / 64., px); a = i < 1 ? b : mix(a, b, uHatch.z); } // too small to be read: an even face
    float px = thin / (ft * uRatio), s = k > 2.5 && k < 3.5 ? 5. : 0.; return a * smoothstep(5. + s, 9. + s, px); }`; // a thin face stays even: a flange of a few pixels is solid, as on a drawing at a small scale
