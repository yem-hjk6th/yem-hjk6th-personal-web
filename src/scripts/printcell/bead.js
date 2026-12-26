// The deposited bead as one mesh, revealed by time in the shader, and the photo that the trailing cameras add behind the nozzle.
import { BufferAttribute, BufferGeometry, ClampToEdgeWrapping, DataTexture, FloatType, LinearFilter, LinearMipmapLinearFilter, MeshStandardMaterial, NearestFilter, RedFormat } from 'three';
import { below, lerp } from './pack.js';

// cross-section of a flat extruded bead: across -1..1, height 0..1
const PROFILE = [-1, -0.97, -0.86, -0.62, -0.25, 0.25, 0.62, 0.86, 0.97, 1].map((u) => [u, (1 - Math.abs(u) ** 3.2) ** (1 / 2.4)]);

/** x, y, t, w: samples along the line (mm, s, mm); zAt(x): board height; h: bead height */
export function beadGeometry({ x, y, t, w }, zAt, h, from = 0) {
  const keep = []; let last = -9;
  for (let i = from; i < x.length; i++) { // 3 mm steps on straight runs, every sample in the bends
    const a = Math.max(from, i - 1), b = Math.min(x.length - 1, i + 1), bend = Math.abs((x[b] - x[i]) * (y[i] - y[a]) - (y[b] - y[i]) * (x[i] - x[a]));
    if (i === from || i === x.length - 1 || bend > 0.004 || i - last >= 3) { keep.push(i); last = i; }
  }
  const m = PROFILE.length, n = keep.length, pos = new Float32Array(n * m * 3), nor = new Float32Array(n * m * 3), when = new Float32Array(n * m), idx = [];
  keep.forEach((i, k) => {
    const a = Math.max(from, i - 1), b = Math.min(x.length - 1, i + 1), l = Math.hypot(x[b] - x[a], y[b] - y[a]) || 1, nx = -(y[b] - y[a]) / l, ny = (x[b] - x[a]) / l, r = w[i] / 2, z = zAt(x[i]);
    PROFILE.forEach(([u, v], j) => {
      const q = (k * m + j) * 3, p0 = PROFILE[Math.max(0, j - 1)], p1 = PROFILE[Math.min(m - 1, j + 1)];
      pos[q] = x[i] + nx * u * r; pos[q + 1] = y[i] + ny * u * r; pos[q + 2] = z + v * h;
      let s = -(p1[1] - p0[1]) * h, c = (p1[0] - p0[0]) * r; const e = Math.hypot(s, c) || 1; s /= e; c /= e; // slope normal of the profile
      nor[q] = nx * s; nor[q + 1] = ny * s; nor[q + 2] = c; when[k * m + j] = t[i];
    });
    if (k) for (let j = 0; j < m - 1; j++) { const A = (k - 1) * m + j, B = k * m + j; idx.push(A, B, A + 1, A + 1, B, B + 1); }
  });
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3)); g.setAttribute('normal', new BufferAttribute(nor, 3)); g.setAttribute('aWhen', new BufferAttribute(when, 1));
  g.setIndex(new BufferAttribute(n * m > 65535 ? new Uint32Array(idx) : new Uint16Array(idx), 1));
  return g;
}

// straight runs of the path along x: { y, dir, x: rising, t }
export function runs({ x, y, t }) {
  const out = []; let a = 0;
  const flush = (b) => { if (b - a > 100) { const dir = Math.sign(x[b] - x[a]), o = { y: y[(a + b) >> 1], dir, x: [], t: [] }; for (let i = a; i <= b; i++) { const k = dir > 0 ? i : b - (i - a); o.x.push(x[k]); o.t.push(t[k]); } out.push(o); } };
  for (let i = 1; i < x.length; i++) if (Math.abs(x[i] - x[i - 1]) < 0.93) { flush(i - 1); a = i; }
  flush(x.length - 1);
  return out;
}

// When did a camera first see each spot of the board?  Trailing camera A (moving to -x) and B (to +x), each with its own band across the line.
export const SCAN = { near: 14, mid: 16.3, far: 19, A: [-19.3, 4.7], B: [-12.9, 11.6] };
export function scanTimes(lines, box, step = 0.5) {
  const [x0, x1, y0, y1] = box, W = Math.round((x1 - x0) / step), H = Math.round((y1 - y0) / step), d = new Float32Array(W * H).fill(1e6);
  for (const pass of [[SCAN.mid, 0.6], [9.5, 5.5]]) { // main scan line; then the strip nearer to the nozzle for spots no main scan reached
    const add = pass[1] > 1 ? new Float32Array(W * H).fill(1e6) : d;
    for (const l of lines) {
      const s = -l.dir, [lo, hi] = l.dir < 0 ? SCAN.A : SCAN.B, a = l.x[0], b = l.x[l.x.length - 1];
      for (let j = Math.max(0, Math.ceil((l.y + lo - y0) / step)); j < Math.min(H, (l.y + hi - y0) / step); j++) for (let i = 0; i < W; i++) {
        const tip = x0 + (i + 0.5) * step - s * pass[0], c = Math.min(b, Math.max(a, tip)); if (Math.abs(tip - c) > pass[1]) continue;
        const k = Math.min(l.x.length - 2, below(l.x, c)), u = (c - l.x[k]) / (l.x[k + 1] - l.x[k] || 1), T = lerp(l.t[k], l.t[k + 1], u), q = j * W + i;
        if (T < add[q]) add[q] = T;
      }
    }
    if (add !== d) for (let q = 0; q < d.length; q++) if (d[q] > 9e5) d[q] = add[q];
  }
  const m = new DataTexture(d, W, H, RedFormat, FloatType); m.minFilter = m.magFilter = NearestFilter; m.wrapS = m.wrapT = ClampToEdgeWrapping; m.needsUpdate = true;
  return m;
}

const GLSL = /* glsl */`
uniform float uT, uPhotoOn; uniform sampler2D uPhoto, uSeen; uniform vec4 uBox; varying vec3 vMm;
vec4 photoAt(vec2 p, out float since) {
  vec2 q = (p - uBox.xz) / (uBox.yw - uBox.xz); since = max(uT - texture2D(uSeen, q).r, -1.);
  vec4 c = texture2D(uPhoto, q); float inside = step(0., q.x) * step(q.x, 1.) * step(0., q.y) * step(q.y, 1.);
  c.a = smoothstep(.45, .9, c.a) * inside * smoothstep(0., .08, since) * uPhotoOn; return c;
}
const vec3 BLUE = vec3(.366, .578, 1.), GOLD = vec3(.887, .533, .076);
float gray(vec3 c) { return dot(c, vec3(.3, .56, .14)); }
`;
const patch = (m, uniforms, vertex, decl, body) => {
  m.customProgramCacheKey = () => body; // two materials, two programs
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vMm; ${vertex[0]}`).replace('#include <begin_vertex>', `#include <begin_vertex>\nvMm = (modelMatrix * vec4(position, 1.)).xyz; ${vertex[1]}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${GLSL}${decl}`).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${body}`)
      .replace('vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;', 'vec3 outgoingLight = totalDiffuse + totalSpecular * (1. - .88 * ph.a) + totalEmissiveRadiance;'); // the photo already holds its highlights
  };
  return m;
};

// gold while only the robot's log knows about it, then the photo: its light and shade on the bead, in gold; the paper around it in gray
export const beadMaterial = (uniforms) => patch(new MeshStandardMaterial({ color: 0xf2c14e, roughness: 0.36, metalness: 0.08 }), uniforms, ['attribute float aWhen; varying float vWhen;', 'vWhen = aWhen;'], 'varying float vWhen;', /* glsl */`
  float age = uT - vWhen; if (age < 0.) discard;
  float since; vec4 ph = photoAt(vMm.xy, since);
  totalEmissiveRadiance += diffuseColor.rgb * (.05 + .75 * exp(-age * .55)) * (1. - ph.a);
  vec3 laid = GOLD * (.03 + 2.1 * pow(gray(ph.rgb), 1.35));
  diffuseColor.rgb = mix(diffuseColor.rgb, laid * .72, ph.a); totalEmissiveRadiance += laid * .24 * ph.a + BLUE * .30 * exp(-max(since, 0.) * 5.) * ph.a;
`);

// dark board with a 10 / 50 mm grid until a camera has seen the spot
export const boardMaterial = (uniforms) => patch(new MeshStandardMaterial({ color: 0x26272b, roughness: 0.8, metalness: 0.05 }), uniforms, ['', ''], /* glsl */`
float gridLine(vec2 p, float w) { vec2 f = abs(fract(p - .5) - .5), d = fwidth(p); vec2 g = 1. - smoothstep(vec2(0.), d * w + 1e-5, f); return max(g.x, g.y) * (1. - smoothstep(.25, .6, max(d.x, d.y))); }
`, /* glsl */`
  float since; vec4 ph = photoAt(vMm.xy, since); ph.a *= step(.5, abs(normalize(cross(dFdx(vMm), dFdy(vMm))).z)); // on the top face only, not down the edge of the board
  float gr = (gridLine(vMm.xy / 50., 1.1) * .45 + gridLine(vMm.xy / 10., 1.) * .22) * step(-3., vMm.z);
  totalEmissiveRadiance += vec3(.085, .088, .095) * gr * (1. - ph.a);
  vec3 paper = mix(vec3(gray(ph.rgb)), ph.rgb, .16) * .62;
  diffuseColor.rgb = mix(diffuseColor.rgb, paper * .46, ph.a); totalEmissiveRadiance += paper * .13 * ph.a + BLUE * .22 * exp(-max(since, 0.) * 5.) * ph.a;
`);
export const photoFilter = (t) => { t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter; t.generateMipmaps = true; return t; };
