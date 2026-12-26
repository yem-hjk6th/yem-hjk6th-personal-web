// The large panel in its own frame (mm, centre of the pattern at 0, 0, mesh at z = 0): the Hilbert curve of the robot program,
// the distance to it, and the week in which the growth reaches a place. Every function exists twice, for JavaScript and for the shaders.
import { DataTexture, FloatType, LinearFilter, NearestFilter, RedFormat, RGBAFormat, UnsignedByteType, Vector4 } from 'three';

export const N = 32, SIZE = 352.6, PITCH = SIZE / (N - 1), HALF = SIZE / 2, ROUND = 3.1; // program of 12 May 2025: 32 x 32 points on 352.6 mm
export const RAIL = 5, LAYER = 2, LAYERS = 4, TOP = LAYER * LAYERS, INSIDE = 355.6 / 2, OUTSIDE = 406.4 / 2; // strand width; frame of the CAD file

export function hilbert(n, k) { // position of step k on a curve through n x n points
  let x = 0, y = 0, t = k;
  for (let s = 1; s < n; s *= 2) { const rx = 1 & (t >> 1), ry = 1 & (t ^ rx); if (!ry) { if (rx) { x = s - 1 - x; y = s - 1 - y; } [x, y] = [y, x]; } x += s * rx; y += s * ry; t >>= 2; }
  return [x, y];
}
export const order = Array.from({ length: N * N }, (_, k) => { const [a, b] = hilbert(N, k); return [N - 1 - b, a]; }); // starts and ends on the side away from the robot, as in the program
const links = new Uint8Array(N * N); // which neighbours a point is joined to: 1 +x, 2 -x, 4 +y, 8 -y
for (let k = 0; k < order.length - 1; k++) { const [a, b] = order[k], [c, d] = order[k + 1], bit = c > a ? 1 : c < a ? 2 : d > b ? 4 : 8, back = bit === 1 ? 2 : bit === 2 ? 1 : bit === 4 ? 8 : 4; links[b * N + a] |= bit; links[d * N + c] |= back; }

// distance to the centre line, direction away from it, coordinate along it
export const near = { d: 0, gx: 0, gy: 0, s: 0 };
function node(qx, qy, b, px, py) {
  const r = b & 1, l = b & 2, u = b & 4, dn = b & 8; let d, gx = 0, gy = 0, s;
  if (r && l) { d = Math.abs(qy); gy = Math.sign(qy); s = px; } else if (u && dn) { d = Math.abs(qx); gx = Math.sign(qx); s = py; } else if ((r || l) && (u || dn)) {
    const sx = r ? 1 : -1, sy = u ? 1 : -1, wx = qx * sx, wy = qy * sy;
    if (wx < ROUND && wy < ROUND) { const cx = wx - ROUND, cy = wy - ROUND, m = Math.hypot(cx, cy) || 1e-6, o = m > ROUND ? 1 : -1; d = Math.abs(m - ROUND); gx = (cx / m) * o * sx; gy = (cy / m) * o * sy; s = Math.atan2(cy, cx) * ROUND + px * 0 + 7; } else if (wx >= ROUND && (wy < ROUND || Math.abs(wy) < Math.abs(wx))) { d = Math.abs(qy); gy = Math.sign(qy); s = px; } else { d = Math.abs(qx); gx = Math.sign(qx); s = py; }
  } else { const wx = qx * (r ? 1 : -1); if (wx > 0) { d = Math.abs(qy); gy = Math.sign(qy); } else { d = Math.hypot(qx, qy); gx = qx / (d || 1); gy = qy / (d || 1); } s = px; }
  if (d < near.d) { near.d = d; near.gx = gx; near.gy = gy; near.s = s; }
}
export function rail(x, y) {
  const i = Math.max(0, Math.min(N - 2, Math.floor((x + HALF) / PITCH))), j = Math.max(0, Math.min(N - 2, Math.floor((y + HALF) / PITCH))); near.d = 1e3;
  for (let a = 0; a < 2; a++) for (let c = 0; c < 2; c++) node(x + HALF - (i + a) * PITCH, y + HALF - (j + c) * PITCH, links[(j + c) * N + i + a], x, y);
  return near;
}

// seeded random numbers and value noise
export const seeded = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const table = new Float32Array(65536); { const r = seeded(7); for (let i = 0; i < 65536; i++) table[i] = r(); }
export function noise(x, y) { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), T = (m, n) => table[((n & 255) << 8) | (m & 255)]; const p = T(i, j), q = T(i + 1, j), r = T(i, j + 1), s = T(i + 1, j + 1); return p + (q - p) * a + (r - p) * b + (p - q - r + s) * a * b; }
export const fbm = (x, y) => (noise(x, y) * 4 + noise(x * 2.03 + 11, y * 2.03 + 5) * 2 + noise(x * 4.1 + 23, y * 4.1 + 17)) / 7;

// week of arrival at the mesh: a dozen colonies under the mesh, each spreading at its own speed
const G = 160, map = new Float32Array(G * G), from = new Uint8Array(G * G), EDGE = INSIDE;
const colonies = [[118, 92, 0.1, 74], [36, 30, 0.42, 66], [150, -40, 0.62, 62], [70, -120, 0.35, 70], [-30, 128, 0.3, 72], [-110, 60, 0.45, 70], [-40, -60, 0.2, 76], [-150, 150, 0.5, 60], [-140, -100, 0.32, 74], [10, -160, 0.6, 62], [150, 160, 0.72, 58], [160, -150, 0.55, 62], [-160, 0, 0.75, 60]];
for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
  const x = ((i + 0.5) / G * 2 - 1) * EDGE, y = ((j + 0.5) / G * 2 - 1) * EDGE, wx = x + (fbm(x / 26, y / 26) - 0.5) * 46, wy = y + (fbm(x / 26 + 40, y / 26 + 9) - 0.5) * 46; let t = 9;
  colonies.forEach(([a, b, t0, v], c) => { const u = t0 + Math.hypot(wx - a, wy - b) / v; if (u < t) { t = u; from[j * G + i] = c; } });
  map[j * G + i] = t + (fbm(x / 9 + 3, y / 9 + 70) - 0.5) * 0.35;
}
export function arrival(x, y) { const u = Math.max(0, Math.min(G - 1.001, ((x / EDGE + 1) / 2) * G - 0.5)), v = Math.max(0, Math.min(G - 1.001, ((y / EDGE + 1) / 2) * G - 0.5)), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * G + i; return (map[k] * (1 - a) + map[k + 1] * a) * (1 - b) + (map[k + G] * (1 - a) + map[k + G + 1] * a) * b; }

/** direction in which the growth runs at a place: away from the middle of its colony */
export function heading(x, y) { const i = Math.max(0, Math.min(G - 1, (((x / EDGE + 1) / 2) * G) | 0)), j = Math.max(0, Math.min(G - 1, (((y / EDGE + 1) / 2) * G) | 0)), c = colonies[from[j * G + i]]; return Math.atan2(y - c[1], x - c[0]); }

// the noise of the shaders: every texel holds the four corner values of one cell, so that one look-up is enough
function noiseTexture() {
  const f = Math.fround, part = (v) => f(v - Math.floor(v)), hash = (x, y) => { let a = part(f(x * f(0.1031))), b = part(f(y * f(0.113))); const d = f(f(a * f(b + f(33.33))) + f(b * f(a + f(33.33)))); a = f(a + d); b = f(b + d); return part(f(f(f(f(a + b) * a) * f(19.19)) + f(b * f(7.7)))); };
  const v = new Uint8Array(65536), out = new Uint8Array(65536 * 4), at = (i, j) => v[((j & 255) << 8) | (i & 255)]; for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) v[(j << 8) | i] = Math.min(255, hash(i < 128 ? i : i - 256, j < 128 ? j : j - 256) * 256);
  for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) out.set([at(i, j), at(i + 1, j), at(i, j + 1), at(i + 1, j + 1)], ((j << 8) | i) * 4);
  const t = new DataTexture(out, 256, 256, RGBAFormat, UnsignedByteType); t.minFilter = t.magFilter = NearestFilter; t.needsUpdate = true; return t;
}

export function fieldUniforms() {
  const n = new DataTexture(links, N, N, RedFormat, UnsignedByteType); n.minFilter = n.magFilter = NearestFilter; n.unpackAlignment = 1; n.needsUpdate = true;
  const full = new Float32Array(G * G * 4); for (let i = 0; i < G * G; i++) full.set([map[i], ...colonies[from[i]].slice(0, 2), 1], i * 4);
  const t = new DataTexture(full, G, G, RGBAFormat, FloatType); t.minFilter = t.magFilter = LinearFilter; t.needsUpdate = true; // linear filtering of float textures: see scene.js for the fallback
  return { uNode: { value: n }, uArrive: { value: t }, uWeek: { value: 0 }, uPool: { value: new Vector4(0, 0, 300, 600) }, uFibre: { value: null }, uSlope: { value: null }, uNoise: { value: noiseTexture() }, uMapA: { value: null }, uMapB: { value: null } };
}
export const FIELD = /* glsl */ `
uniform sampler2D uNode, uArrive, uNoise; uniform float uWeek; uniform vec4 uPool;
const float PITCH = ${PITCH.toFixed(5)}, HALF = ${HALF.toFixed(3)}, ROUND = ${ROUND.toFixed(3)}, INSIDE = ${INSIDE.toFixed(3)};
vec4 cell(vec2 i) { return texelFetch(uNoise, ivec2(i) & 255, 0); }
float vn(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3. - 2. * f); vec4 c = cell(i); c.xy = mix(c.xz, c.yw, f.x); return mix(c.x, c.y, f.y); }
float fb(vec2 p) { return (vn(p) * 4. + vn(p * 2.03 + 11.) * 2. + vn(p * 4.1 + 23.)) / 7.; }
vec3 vnd(vec2 p) { vec2 i = floor(p), f = p - i, u = f * f * (3. - 2. * f), du = 6. * f * (1. - f); vec4 q = cell(i); float a = q.x, b = q.y, c = q.z, d = q.w, k = a - b - c + d; return vec3(a + (b - a) * u.x + (c - a) * u.y + k * u.x * u.y, du * vec2(b - a + k * u.y, c - a + k * u.x)); } // noise with its slope
struct Rail { float d; vec2 g; float s; vec2 t; }; // distance to the centre line, direction away from it, coordinate along it, direction of that coordinate
void node(vec2 q, vec2 p, int b, inout Rail o) {
  bool r = (b & 1) != 0, l = (b & 2) != 0, u = (b & 4) != 0, n = (b & 8) != 0; float d, s; vec2 g, e = vec2(1., 0.);
  if (r && l) { d = abs(q.y); g = vec2(0., sign(q.y)); s = p.x; } else if (u && n) { d = abs(q.x); g = vec2(sign(q.x), 0.); s = p.y; e = e.yx; }
  else if ((r || l) && (u || n)) {
    vec2 k = vec2(r ? 1. : -1., u ? 1. : -1.), w = q * k;
    if (w.x < ROUND && w.y < ROUND) { vec2 c = w - ROUND; float m = max(length(c), 1e-5); d = abs(m - ROUND); g = c / m * (m > ROUND ? 1. : -1.) * k; s = atan(c.y, c.x) * ROUND + 7.; e = vec2(-c.y, c.x) / m * k; }
    else if (w.x >= ROUND && (w.y < ROUND || abs(w.y) < abs(w.x))) { d = abs(q.y); g = vec2(0., sign(q.y)); s = p.x; } else { d = abs(q.x); g = vec2(sign(q.x), 0.); s = p.y; e = e.yx; }
  } else { float w = q.x * (r ? 1. : -1.); if (w > 0.) { d = abs(q.y); g = vec2(0., sign(q.y)); } else { d = length(q); g = q / max(d, 1e-5); } s = p.x; }
  if (d < o.d) { o.d = d; o.g = g; o.s = s; o.t = e; }
}
Rail rail(vec2 p) {
  Rail o; o.d = 1e3; o.g = o.t = vec2(1., 0.); o.s = 0.; vec2 c = (p + HALF) / PITCH, i = clamp(floor(c), 0., ${(N - 2).toFixed(1)});
  for (int a = 0; a < 2; a++) for (int e = 0; e < 2; e++) { vec2 k = i + vec2(a, e); node(p + HALF - k * PITCH, p, int(texelFetch(uNode, ivec2(k), 0).r * 255. + .5), o); }
  return o;
}
float arrival(vec2 p) { return texture2D(uArrive, p / INSIDE * .5 + .5).r; }
float pool(vec2 p) { float k = 1. - smoothstep(uPool.z, uPool.w, length(p - uPool.xy)); return k * k; } // the lit place; outside it the picture ends in the black of the page
// threads that run away from the middle of the colony and fork as they spread: twice as many at twice the distance
float rays(vec2 p, float fine) {
  vec2 v = p - texelFetch(uArrive, ivec2(clamp((p / INSIDE * .5 + .5) * 160., 0., 159.)), 0).yz; float r = max(length(v), 1.), a = atan(v.y, v.x) + (vn(p * .16) - .5) * 9. / (r + 14.) + (vn(p * .62 + 5.) - .5) * 2.2 / (r + 6.), l = log2(r), b = floor(l), w = exp2(b) * fine;
  return mix(vn(vec2(a * w, r * .30 + b * 7.)), vn(vec2(a * w * 2., r * .30 + b * 7. + 7.)), smoothstep(.15, .85, l - b));
}
`;
