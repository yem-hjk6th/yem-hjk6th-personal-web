// Boxes, rods and round bodies of the unit as triangles, and one shader for all its materials (the house next door has its own, with light computed before).
import { BufferAttribute, BufferGeometry, Color, DoubleSide, FrontSide, MeshStandardMaterial, ShaderChunk, ShaderMaterial, Vector2, Vector3, Vector4 } from 'three';

// name -> [kind in the shader, color]
export const MAT = {
  concrete: [1, 0xc8c4bc], wood: [2, 0xb48a58], steel: [3, 0xa9afb6], lamp: [4, 0xffd9a3], foam: [5, 0xa3b8a4], bitumen: [6, 0x33363b], foil: [7, 0xb4bac1], fabric: [8, 0xd2ccbf],
  sand: [9, 0xb5a588], mortar: [10, 0xa39e95], gypsum: [11, 0xe6e2da], alu: [12, 0x6f757b], facing: [13, 0xdad5ca], zinc: [3, 0xa2a8ae], cored: [14, 0xc8c4bc], floor: [15, 0xb98f5c], plain: [0, 0xdedad2], dark: [0, 0x25272a], pvc: [0, 0xe2e0da], form: [12, 0x666c72], formd: [12, 0x565c62], cushion: [8, 0x7b7a77], cloth: [8, 0xdcd8ce], oak: [2, 0xc39a68],
  render: [10, 0xc6beb0], rebar: [3, 0x8d9299], tube: [3, 0xb9bfc6],
};
const rgb = (h) => [(h >> 16) & 255, (h >> 8) & 255, h & 255];

export function builder() {
  const pos = [], nor = [], col = [], pq = [];
  const vert = (p, n, c, k, q) => { pos.push(...p); nor.push(...n); col.push(...c, k); pq.push(...q); };
  const g = {
    pos, get tris() { return pos.length / 9; },
    tri(ps, ns, m, qs) { const [k, h] = MAT[m], c = rgb(h); ps.forEach((p, i) => vert(p, ns[i] ?? ns[0], c, k, qs?.[i] ?? [0, 0, 9, 9])); },
    face(m, a, s, c, u0, u1, v0, v1) {
      const [k, h] = MAT[m], C = rgb(h), U = a === 0 ? 1 : 0, V = a === 2 ? 1 : 2, at = (u, v) => { const p = [0, 0, 0]; p[a] = c; p[U] = u; p[V] = v; return p; }, n = [0, 0, 0]; n[a] = s;
      const P = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]], flip = (a === 1 ? -1 : 1) * s < 0; for (const i of flip ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]) vert(at(...P[i]), n, C, k, [P[i][0] - u0, P[i][1] - v0, u1 - u0, v1 - v0]);
    },
    box([m, x0, x1, y0, y1, z0, z1]) { for (const s of [-1, 1]) { g.face(m, 0, s, s < 0 ? x0 : x1, y0, y1, z0, z1); g.face(m, 1, s, s < 0 ? y0 : y1, x0, x1, z0, z1); g.face(m, 2, s, s < 0 ? z0 : z1, x0, x1, y0, y1); } },
    /** thin bar from p to q: four sides, no ends */
    rod(m, p, q, w, h = w, ends = false) {
      const [k, hx] = MAT[m], c = rgb(hx), d = q.map((v, i) => v - p[i]), L = Math.hypot(...d), t = d.map((v) => v / L), y = Math.abs(t[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], z = cr(t, y), l = Math.hypot(...z), up = z.map((v) => v / l), sd = cr(up, t);
      const at = (e, i, j) => [0, 1, 2].map((a) => (e ? q : p)[a] + (sd[a] * i * w) / 2 + (up[a] * j * h) / 2), neg = (v) => v.map((x) => -x), quad = (P, n) => { for (const i of [0, 1, 2, 0, 2, 3]) vert(P[i], n, c, k, [i === 1 || i === 2 ? L : 0, i > 1 ? 1 : 0, L, 1]); };
      quad([at(0, -1, 1), at(1, -1, 1), at(1, 1, 1), at(0, 1, 1)], up); quad([at(0, 1, -1), at(1, 1, -1), at(1, -1, -1), at(0, -1, -1)], neg(up)); quad([at(0, 1, 1), at(1, 1, 1), at(1, 1, -1), at(0, 1, -1)], sd); quad([at(0, -1, -1), at(1, -1, -1), at(1, -1, 1), at(0, -1, 1)], neg(sd));
      if (ends) { quad([at(0, -1, -1), at(0, -1, 1), at(0, 1, 1), at(0, 1, -1)], neg(t)); quad([at(1, -1, -1), at(1, 1, -1), at(1, 1, 1), at(1, -1, 1)], t); }
    },
    /** round body around an axis (0 x, 1 y, 2 z): rings [distance along the axis, radius] */
    lathe(m, at, axis, rings, n = 14) {
      const U = (axis + 1) % 3, V = (axis + 2) % 3, P = (r, i) => { const a = (i / n) * 2 * Math.PI, p = [...at]; p[axis] += r[0]; p[U] += Math.cos(a) * r[1]; p[V] += Math.sin(a) * r[1]; return p; };
      const N = (k, i) => { const A = rings[k], B = rings[k + 1], d = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1, a = (i / n) * 2 * Math.PI, v = [0, 0, 0]; v[axis] = -(B[1] - A[1]) / d; v[U] = (Math.cos(a) * (B[0] - A[0])) / d; v[V] = (Math.sin(a) * (B[0] - A[0])) / d; return v; };
      for (let k = 0; k + 1 < rings.length; k++) for (let i = 0; i < n; i++) { const j = (i + 1) % n, a = P(rings[k], i), b = P(rings[k], j), e = P(rings[k + 1], j), f = P(rings[k + 1], i), n0 = N(k, i), n1 = N(k, j); if (rings[k][1] > 1e-6) g.tri([a, b, e], [n0, n1, n1], m); if (rings[k + 1][1] > 1e-6) g.tri([a, e, f], [n0, n1, n0], m); }
    },
    pipe(m, p, q, r, n = 8) { const axis = [0, 1, 2].reduce((b, i) => (Math.abs(q[i] - p[i]) > Math.abs(q[b] - p[b]) ? i : b), 0), s = Math.min(p[axis], q[axis]), L = Math.abs(q[axis] - p[axis]), at = [...p]; at[axis] = s; g.lathe(m, at, axis, [[0, 0], [0, r], [L, r], [L, 0]], n); },
    geometry() {
      const n = pos.length / 3, G = new BufferGeometry(), C = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) C[i * 4 + k] = col[i * 4 + k]; C[i * 4 + 3] = col[i * 4 + 3] * 16; }
      G.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); G.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3)); G.setAttribute('aC', new BufferAttribute(C, 4, true)); G.setAttribute('aQ', new BufferAttribute(new Float32Array(pq), 4)); return G;
    },
  };
  return g;
}

const HEAD = /* glsl */ `
varying vec4 vC, vQ; varying vec3 vP, vW, vNw; uniform float uGold, uSky, uDim, uAmp, uWet, uLamp, uRoom; uniform vec3 uAu, uO; uniform vec4 uRect; uniform vec2 uHi, uLo; uniform int uAxis;
float corner(vec2 a) { vec2 k = sqrt(1. + a * a); return (a.x / k.x * atan(a.y / k.x) + a.y / k.y * atan(a.x / k.y)) / 6.2831853; }
/** share of the half space that a plate (uRect) at height h covers, seen from a face that looks at it */
float plate(vec2 q, float h) { vec4 d = vec4(uRect.yw - q, q - uRect.xz) / max(h, .004); return clamp(corner(d.xy) + corner(d.zy) + corner(d.xw) + corner(d.zw), 0., 1.); }
/** how much of the sky a point sees: the next layer on either side covers a part of it, and so do the walls of the closed room */
float open_() {
  float s = vNw[uAxis], see = 1.; vec3 r = vW - uO; vec2 q = uAxis == 0 ? r.yz : uAxis == 1 ? r.xz : r.xy; if (abs(s) > .5) see = 1. - (s > 0. ? uHi.y * plate(q, uHi.x - r[uAxis]) : uLo.y * plate(q, r[uAxis] - uLo.x));
  vec3 a = step(vec3(-.6, -.62, .601), vP) * step(vP, vec3(2.095, 3.795, 3.05)); float in_ = a.x * a.y * a.z * uRoom, dx = 2.1 - vP.x, way = vNw.x > .5 ? .75 : vNw.x < -.5 ? .03 : .5 * (1. - dx / sqrt(dx * dx + 8.)); if (vP.y < -.02 && vNw.y < .5) in_ = 0.;
  return mix(see, min(see, .13 + way), in_);
}
/** warm light in the room, from a lamp under the ceiling */
vec3 warm() { vec3 d = vec3(.98, 1.62, 2.86) - vP; float r = length(d), c = d.z / r; return vec3(1., .584, .254) * uLamp * 26. * pow(r, -1.6) * smoothstep(.219, .991, c) * max(0., dot(vNw, d / r)) * step(.604, vP.z) * step(vP.z, 2.94); }
float hh(vec2 p) { return fract(sin(dot(p, vec2(41.31, 289.17))) * 43758.5453); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hh(i), hh(i + vec2(1., 0.)), f.x), mix(hh(i + vec2(0., 1.)), hh(i + 1.), f.x), f.y); }
float dotAt(vec2 q, float r, float px) { return (1. - smoothstep(r - px * .5, r + px * .7, length(q))) * min(1., 1.6 * r / px); }
float lineAt(float d, float w, float px) { return (1. - smoothstep(w, w + px * 1.2, d)) * min(1., 2. * w / px); }
float fine(float f, float px) { return 1. - smoothstep(.25, .8, f * px); } // fades out a pattern of f per meter that the pixels cannot show
vec3 skin(int k, vec3 c, out float rough, out float metal, out float lamp) {
  vec2 p = vQ.xy, s = vQ.zw, w = fwidth(p); vec3 nn = abs(normalize(cross(dFdx(vP), dFdy(vP)))); float px = max(max(w.x, w.y), 1e-4), id = hh(floor(((nn.y > .5 ? vP.xz : nn.z > .5 ? vP.xy : vP.yz) - p) * 7.3 + .5) + s); rough = .82; metal = 0.; lamp = 0.;
  vec2 e = min(p, s - p); float big = step(.5, min(s.x, s.y));
  if (k == 1 || k == 14) { // concrete: clouds, holes of the form ties, edge; round cores in the ends of slabs and in the tops of walls
    c *= .87 + .17 * vn(p * 1.35 + id * 31.) + .07 * vn(p * 7. + id * 17.) - .05 * smoothstep(.62, .9, vn(p * vec2(2.6, .7) + id * 7.)) + .05 * fine(60., px) * (vn(p * 60.) - .5);
    if (k == 14 && s.y < .3 && s.x > 1.9 && nn.x < .5) c *= 1. - .86 * dotAt(vec2((fract(p.x / .149) - .5) * .149, p.y - s.y * .5), .046, px);
    c *= 1. - .5 * lineAt(min(e.x, e.y), .004, px) * big;
    if (min(s.x, s.y) > 1.2) { vec2 g = s / vec2(2., max(1., floor(s.y / .95 + .5))), q = (fract(p / g) - .5) * g; c *= 1. - .66 * dotAt(q, .024, px) * step(.5, nn.y); }
  } else if (k == 2) { vec2 q = s.x > s.y ? p : p.yx; c *= .86 + .20 * vn(vec2(q.x * 1.1, q.y * 21.) + id * 9.) + .10 * vn(vec2(q.x * 4., q.y * 70.)) * fine(40., px); }
  else if (k == 15) { vec2 q = s.x > s.y ? p : p.yx; float r = q.y / .15, n = floor(r), o = hh(vec2(n, 3.)) * 1.2, b = hh(vec2(n, floor((q.x + o) / 1.2) + 5.)), t = 1. - .55 * lineAt(min(fract(r), 1. - fract(r)) * .15, .0028, px) - .5 * lineAt(abs(fract((q.x + o) / 1.2 + .5) - .5) * 1.2, .0028, px); c *= t * (.76 + .30 * b + .16 * vn(vec2(q.x * 1.3 + b * 9., q.y * 24.)) + .08 * vn(vec2(q.x * 5., q.y * 80.)) * fine(40., px)); rough = .62; }
  else if (k == 3) { rough = .36; metal = .72; }
  else if (k == 12) { // painted steel plate: soft clouds, worn bright edges, a little dry concrete
    c *= .86 + .22 * vn(p * vec2(.9, 2.3) + id * 7.) + .08 * fine(34., px) * (vn(p * 34.) - .5); c += .13 * lineAt(min(e.x, e.y), .005, px) * step(.04, min(s.x, s.y)); c = mix(c, vec3(.30, .29, .27), (nn.z > .5 ? .07 : .15) * smoothstep(.60, .92, vn(p * vec2(3.1, 5.7) + id * 23.)) * big); rough = .5; metal = .3; }
  else if (k == 4) { lamp = 1.; }
  else if (k == 5) { // insulation board: 2 x 3 boards on a floor or roof, small cells, soft edge
    c *= .93 + .10 * vn(p * 2.1 + id * 11.) + .10 * fine(90., px) * (vn(p * 90.) - .5) + .06 * fine(30., px) * (vn(p * 30.) - .5); rough = .9;
    if (nn.z > .5 && min(s.x, s.y) > 1.2) { vec2 g = abs(fract(p / s * vec2(3., 2.) + .5) - .5) * s / vec2(3., 2.); float ed = step(.2, e.x) * step(.2, e.y); c *= 1. - .62 * max(lineAt(g.x, .0045, px) * step(.3, e.x), lineAt(g.y, .0045, px) * step(.3, e.y)); }
    c *= 1. - .3 * lineAt(min(e.x, e.y), .004, px) * big;
  } else if (k == 6) { // bitumen or plastic sheet with ribs
    float pitch = nn.z > .5 ? .155 : .105, q = nn.z > .5 ? p.y : p.x, r = abs(fract(q / pitch) - .5) * pitch; c *= .82 + .3 * vn(p * 3.1 + id * 5.); c = mix(c, c * 2.6 + .02, lineAt(pitch * .5 - r, .008, px) * big); c += .02 * smoothstep(.35, .75, vn(p * vec2(1.3, .8) + id * 3.)) * big; rough = .48; }
  else if (k == 7) { float r = abs(fract(p.y / .155) - .5) * .155; c *= .9 + .16 * vn(p * vec2(2.2, 5.) + id * 5.) + .1 * vn(p * vec2(9., 14.)); c *= 1. - .4 * lineAt(.0775 - r, .004, px) * big * step(.5, nn.z); rough = .34; metal = .55; }
  else if (k == 8) { c *= .9 + .16 * vn(p * 23. + vP.xy * 19.) * fine(12., px); rough = .95; }
  else if (k == 9) { // sand and gravel
    c *= .78 + .20 * vn(p * 3.3) + .34 * (vn(p * 11.) - .5) + .42 * fine(12., px) * (vn(p * 23. + 7.) - .5) + .5 * fine(26., px) * (vn(p * 47.) - .5) + .7 * fine(62., px) * (vn(p * 90. + 3.) - .5); rough = .97; }
  else if (k == 10) { c *= .90 + .14 * vn(p * 1.7 + id * 13.) + .14 * fine(48., px) * (vn(p * 48.) - .5) + .12 * fine(120., px) * (vn(p * 120.) - .5); rough = .93; c *= 1. - .25 * lineAt(min(e.x, e.y), .004, px) * big; }
  else if (k == 11) { c *= .97 + .04 * vn(p * 2.); rough = .9; }
  else if (k == 13) { vec2 g = abs(fract(p / s * vec2(3., 2.) + .5) - .5) * s / vec2(3., 2.); c *= .95 + .07 * hh(floor(p / s * vec2(3., 2.)) + 2.) + .03 * vn(p * 3.); c *= 1. - .6 * max(lineAt(g.x, .004, px) * step(.2, e.x), lineAt(g.y, .004, px) * step(.2, e.y)); rough = .7; }
  return c;
}`;

// soft edge of the shadow: 14 places on a disc instead of 5
const SOFT = ShaderChunk.shadowmap_pars_fragment.replace(/shadow = \(\s*texture\( shadowMap[\s\S]*?\) \* 0\.2;/, 'shadow = 0.; for (int i = 0; i < 14; i++) shadow += texture(shadowMap, vec3(shadowCoord.xy + vogelDiskSample(i, 14, phi) * radius, shadowCoord.z)); shadow /= 14.;');
/** what all parts of one figure share */
export const common = () => ({ uAu: { value: new Color(0xf2ab22) }, uSky: { value: 0.62 }, uDim: { value: 1 }, uLamp: { value: 0 }, uRoom: { value: 0 }, uO: { value: new Vector3() } }); // uO: corner of the unit in the coordinates of the house
/** the material of a part; gold: 0 .. 1; uHi, uLo: place and closeness of the next layers along the direction uAxis */
export function skin(shared, { side = FrontSide, clip = null } = {}) {
  const u = { ...shared, uGold: { value: 0 }, uAmp: { value: 1 }, uWet: { value: 0 }, uAxis: { value: 2 }, uRect: { value: new Vector4(0, 1, 0, 1) }, uHi: { value: new Vector2(99, 0) }, uLo: { value: new Vector2(-99, 0) } }, m = new MeshStandardMaterial({ color: 0xffffff, roughness: 0.82, metalness: 0, side, shadowSide: DoubleSide, clippingPlanes: clip, clipShadows: !!clip }); m.userData.u = u; m.customProgramCacheKey = () => 'unit-1';
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aC, aQ; varying vec4 vC, vQ; varying vec3 vP, vW, vNw;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvC = aC; vQ = aQ; vP = position; vW = (modelMatrix * vec4(position, 1.)).xyz; vNw = mat3(modelMatrix) * normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${HEAD}`).replace('#include <shadowmap_pars_fragment>', SOFT)
      .replace('#include <color_fragment>', 'int kind = int(vC.a * 15.9375 + .5); float rf, mf, lampOn; vec3 own = skin(kind, vC.rgb * vC.rgb * (.4 + .6 * vC.rgb), rf, mf, lampOn); own *= 1. - .6 * uWet; rf = mix(rf, .34, uWet); float lum = dot(own, vec3(.3, .6, .1)); own = mix(own, uAu * (.03 + 1.12 * lum * uAmp), uGold); diffuseColor.rgb = own;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rf;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = mf * (1. - uGold * .5);')
      .replace('#include <aomap_fragment>', 'float see = open_(); reflectedLight.indirectDiffuse *= uSky * see; reflectedLight.indirectSpecular *= mix(1., see, .8); if (uLamp > 0.) reflectedLight.directDiffuse += warm() * diffuseColor.rgb * RECIPROCAL_PI;')
      .replace('#include <opaque_fragment>', 'if (lampOn > .5) outgoingLight = vec3(2.4, 1.75, 1.0) * 1.3; outgoingLight *= uDim;\n#include <opaque_fragment>');
  };
  return m;
}

/** clear body: glass pane, or the volume of the concrete as clear acrylic; the edges catch light */
export function clear({ tint = 0x9fb4bd, body = 0.1, edge = 0.3, sheen = 0.5, wide = 0.012, slope = 0.8 } = {}) {
  return new ShaderMaterial({ transparent: true, depthWrite: false, side: DoubleSide, uniforms: { uTint: { value: new Color(tint) }, uBody: { value: body }, uEdge: { value: edge }, uSheen: { value: sheen }, uWide: { value: wide }, uSlope: { value: slope }, uGold: { value: 0 }, uA: { value: 1 }, uAu: { value: new Color(0xf2ab22) } },
    vertexShader: 'attribute vec4 aQ; varying vec4 vQ; varying vec3 vN, vW; void main() { vQ = aQ; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `varying vec4 vQ; varying vec3 vN, vW; uniform vec3 uTint, uAu; uniform float uBody, uEdge, uSheen, uWide, uSlope, uGold, uA;
      void main() { vec3 v = isOrthographic ? vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]) : normalize(cameraPosition - vW), n = normalize(vN); if (dot(n, v) < 0.) n = -n; float f = .04 + .96 * pow(1. - max(dot(n, v), 0.), 5.);
        vec2 e = min(vQ.xy, vQ.zw - vQ.xy), g = vQ.xy / vQ.zw; float px = max(length(fwidth(vQ.xy)) * .7, 1e-4), thin = step(min(vQ.z, vQ.w), .06), rim = max(thin, (1. - smoothstep(uWide, uWide + px, min(e.x, e.y))) * min(1., 2. * uWide / px)), plate = 1. - thin;
        float d = (g.x * vQ.z + g.y * vQ.w) / (vQ.z + vQ.w), wall = plate * uSlope * (smoothstep(.15, .95, d) * .9 + .35 * smoothstep(.40, .47, d) * (1. - smoothstep(.60, .67, d)));
        vec3 t = mix(uTint, uAu, uGold); float a = clamp(uBody * (.45 + 1.3 * wall) + uEdge * rim * .8, 0., .96); vec3 c = t * (.55 + .6 * wall + .5 * rim) + vec3(f * uSheen); gl_FragColor = vec4(c, a * uA);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` });
}
