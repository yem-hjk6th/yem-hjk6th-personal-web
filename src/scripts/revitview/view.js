// The picture of the model: flat colors by the direction of a face, thin lines on edges, heavier ones on outlines and cuts, parallel projection.
// One table holds the look of every element (color, shown, glass, route, place); all steps and buttons only write into that table.
import { Color, DataTexture, DepthTexture, FloatType, Group, Matrix4, Mesh, NearestFilter, OrthographicCamera, RGBAFormat, Scene, ShaderMaterial, Vector3, Vector4, WebGLRenderer, WebGLRenderTarget } from 'three';
import { builder, dot, lineRoom } from './shapes.js';
import { cutter } from './cut.js';
import { CANVAS, rgb } from './data.js';
import { createLit } from './lit.js';
import { ownColor } from './skins.js';
import { KIND, heavy as carries, kindOf, oneCast } from './hatch.js';

export const SLOT = { r: 0, g: 1, b: 2, show: 3, glass: 4, route: 5, grow: 6, pick: 7, x: 8, y: 9, z: 10, cut: 11, thin: 12, faint: 13, full: 14, least: 15, own: 16, calm: 17, turn: 18, wide: 19 }, WIDE = 20; // numbers per element in the table: color, shown, glass, 0 first or 1 second route, how much of a run is there (below 0: that share is gone from its start), marked, step from its place, cut by the box, own strength as glass, fainter edges as glass, stays shaded on a line drawing, smallest half width of a pipe in px; only in the lit look: shows its material and not the paint, steps back (less color), turned about its middle, longer from west to east after that
const FILL = { concrete: 1, masonry: 2, brick: 2, steel: 3, wood: 4, earth: 5, soil: 5, insulation: 6 }; // hatch in the cut, by the name of the material
const HEAD = /* glsl */ `
  uniform sampler2D tLook; uniform vec3 uEye, uB0, uB1, uCanvas, uInk; uniform vec4 uCam; uniform float uPass, uLine, uFeet, uGlass, uPoche;
  vec3 eyeAt(vec3 p) { return uCam.w > .5 ? normalize(uCam.xyz - p) : uEye; }
  vec4 look(int i, int k) { return texelFetch(tLook, ivec2((i & 63) * 5 + k, i >> 6), 0); }
  uniform vec2 uGrain; float grain(vec2 p) { ivec2 q = ivec2(p + uGrain) & 3; int m[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5); return (float(m[q.x + 4 * q.y]) + .5) / 16.; }
  bool past(float s, float g) { return g < 0. ? s < -g : s > g + 1e-4; } // the part of a run that is not there: behind the share g, or before -g
  bool gone(vec3 p, float on) { return on > .5 && (any(lessThan(p, uB0 - .002)) || any(greaterThan(p, uB1 + .002))); }`;
// A line is hidden when a face lies in front of its middle. The faces are drawn first into a picture of their own that keeps depth and slope (feet deeper per pixel of a foot); at every pixel of a line
// the face found there is carried on by its slope to the middle of the line: so an edge is not hidden by its own faces, and a joist does not shine through a thin floor.
const SLOPE = /* glsl */ `vec4 slope() { vec2 v = floor(clamp(vec2(dFdx(gl_FragCoord.z), dFdy(gl_FragCoord.z)) * uSteep / 64. + .5, 0., 1.) * 65535. + .5), h = floor(v / 256.); return vec4(h.x, v.x - h.x * 256., h.y, v.y - h.y * 256.) / 255.; }`;
const HIDE = /* glsl */ `
  uniform highp sampler2D tDepth; uniform sampler2D tSlope; uniform float uTol, uRatio, uSteep; varying vec2 vO; varying float vT;
  bool hidden() { ivec2 c = ivec2(gl_FragCoord.xy); float d = texelFetch(tDepth, c, 0).r, z = gl_FragCoord.z - uTol - vT; if (d > .9999) return false; vec4 t = floor(texelFetch(tSlope, c, 0) * 255. + .5); vec2 g = ((t.xz * 256. + t.yw) / 65535. - .5) * 64. / uSteep; return z > d - dot(g, vO * uRatio); }`;
const FACE_V = HEAD + /* glsl */ `
  attribute vec3 aN, aO; attribute vec4 aP; uniform float uLeast;
  #ifdef ROUTES
  attribute vec3 aB, aNB, aOB;
  #endif
  flat varying vec4 vC, vK; flat varying float vP; varying vec3 vN, vW; varying float vS;
  void main() {
    int id = int(aP.z + .5); vec4 c = look(id, 0); gl_Position = vec4(2., 2., 2., 1.); if (c.a < .004) return; vec4 g = look(id, 1); float solid = c.a * (1. - g.x), glass = c.a * smoothstep(0., .6, g.x); if ((uPass < .5 ? solid : glass) < .004) return; vec4 o = look(id, 2), t = look(id, 3);
    float round = mod(aP.w, 2.), r = round > .5 ? max(aP.x, (t.w < 0. ? -t.w / uFeet : max(uLeast, t.w / uFeet))) : aP.x; vec3 p = position + aO * r, n = aN;
    #ifdef ROUTES
    p = mix(p, aB + aOB * r, g.y); n = mix(aN, aNB, g.y);
    #endif
    p += o.xyz; vN = n; vW = p; vS = aP.y; vP = round > .5 ? 1. - smoothstep(1.4, 3.2, aP.x * uFeet) : 0.; vC = vec4(c.rgb, uPass < .5 ? solid : glass * (t.x > 0. ? t.x : uGlass)); vK = vec4(g.z, g.w, o.w, t.z); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
  }`;
const FACE_F = HEAD + /* glsl */ `
  flat varying vec4 vC, vK; flat varying float vP; varying vec3 vN, vW; varying float vS;
  #ifdef DEEP
  uniform float uSteep; ${SLOPE}
  #endif
  void main() {
    #ifdef DEEP
    vec4 deep = slope(); if (gone(vW, vK.z) || past(vS, vK.x) || vC.a < .996 && vC.a < grain(gl_FragCoord.xy)) discard; gl_FragColor = deep; return;
    #endif
    float line = uLine * (1. - vK.w); if (gone(vW, vK.z) || past(vS, vK.x)) discard; vec3 n = normalize(vN), q = n * n; float shade = q.x * .80 + q.y * .92 + q.z * (n.z > 0. ? 1.06 : .62);
    vec3 c = mix(vC.rgb * shade, mix(uCanvas, uInk, vP * .75), line); c = mix(c, vec3(.35, .72, 1.), vK.y * .45);
    if (uPass < .5) { if (vC.a < .996 && vC.a < grain(gl_FragCoord.xy)) discard; gl_FragColor = vec4(c, 1.); } else gl_FragColor = vec4(mix(vC.rgb * shade, vec3(.35, .72, 1.), vK.y * .6), vC.a * (1. - line));
  }`;
const LINE_V = HEAD + /* glsl */ `
  attribute vec3 a0, a1, o0, o1, n0, n1; attribute vec4 aQ; attribute vec2 aK; uniform vec2 uPx; uniform float uLeast, uDeep, uThin, uBold; varying vec2 vO; varying float vT;
  #ifdef ROUTES
  attribute vec3 b0, b1, ob0, ob1;
  #endif
  flat varying vec4 vC; flat varying vec2 vK; varying vec3 vW; varying float vS;
  vec3 out3(vec3 a, vec3 o, float r) { if (aK.x < 2.5) return a + o * r; vec3 s = cross(uEye, o); return a + s / max(length(s), 1e-4) * r * aK.y; }
  void main() {
    int id = int(aQ.x + .5); vec4 c = look(id, 0); gl_Position = vec4(2., 2., 2., 1.); if (c.a < .004) return; vec4 g = look(id, 1); float solid = c.a * (1. - g.x), glass = c.a * smoothstep(0., .6, g.x), on = uPass < .5 ? solid : glass; if (on < .004) return; vec4 o = look(id, 2), t = look(id, 3); float r = aK.x > 1.5 ? max(aQ.y, (t.w < 0. ? -t.w / uFeet : max(uLeast, t.w / uFeet))) : aQ.y;
    float f0 = dot(n0, uEye), f1 = dot(n1, uEye); bool e0 = f0 > .002, e1 = f1 > .002, round = aK.x > 1.5, edge = aK.x > 2.5 || (!round && e0 != e1); if (aK.x > .5 && aK.x < 1.5 && !edge) return; if (aK.x < 2.5 && !e0 && !e1) return;
    vec3 p = out3(a0, o0, r), q = out3(a1, o1, r);
    #ifdef ROUTES
    p = mix(p, out3(b0, ob0, r), g.y); q = mix(q, out3(b1, ob1, r), g.y);
    #endif
    p += o.xyz; q += o.xyz; if (aK.x > 2.5 && (length(cross(uEye, o0)) < .04 || length(cross(uEye, o1)) < .04)) return;
    float small = round ? smoothstep(1.4, 3.2, aQ.y * uFeet) : 1.; if (small < .02) return; // a pipe two pixels wide is a stroke of its color, not two lines
    vec4 P = projectionMatrix * viewMatrix * vec4(p, 1.), Q = projectionMatrix * viewMatrix * vec4(q, 1.); vec2 d = (Q.xy - P.xy) / uPx; float l = length(d); if (l < .05) return; d /= l; float w = (edge && !round ? uBold : uThin) * .5; vec2 s = vec2(-d.y, d.x) * position.y * w + d * (position.x * 2. - 1.) * w * .8;
    gl_Position = position.x < .5 ? P : Q; gl_Position.xy += s * uPx; vO = s; vT = round ? r * .5 * uDeep : 0.; vW = position.x < .5 ? p : q; vS = position.x < .5 ? aQ.z : aQ.w; vK = vec2(g.z, o.w);
    float a = uPass < .5 ? solid * (edge ? 1. : .62) : glass * (edge ? mix(.30, .95, uLine) : mix(.15, .55, uLine)) * mix(1., .35, step(.001, t.y)); vC = vec4(uPass < .5 ? uInk : mix(uInk, c.rgb, .35 * (1. - uLine)), a * small);
  }`;
const LINE_F = HEAD + HIDE + /* glsl */ `flat varying vec4 vC; flat varying vec2 vK; varying vec3 vW; varying float vS; void main() { if (gone(vW, vK.y) || past(vS, vK.x) || hidden()) discard; gl_FragColor = vC; }`;
const POCHE = /* glsl */ `
  float h1(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float stripe(vec2 p, float w) { float d = abs(fract(p.x + p.y) - .5) * 2.; return 1. - smoothstep(w, w + fwidth(p.x + p.y) * 2.2, d); }
  float stones(vec2 p) { vec2 c = floor(p), f = fract(p) - .5; float a = 0., e = fwidth(p.x) + fwidth(p.y); for (int i = 0; i < 2; i++) { vec2 s = c * 1.7 + float(i) * 19.3, o = vec2(h1(s), h1(s + 7.)) - .5, d = f - o * .7; float k = h1(s + 3.); if (k > .74) { float an = h1(s + 5.) * 6.28; d = mat2(cos(an), -sin(an), sin(an), cos(an)) * d; float t = max(abs(d.x) * .866 + d.y * .5, -d.y) - .15; a = max(a, 1. - smoothstep(.0, e, abs(t))); } else a = max(a, 1. - smoothstep(.03, .03 + e, length(d))); } return a; }
  float hatch(vec2 p, float k) { if (k < .5) return 0.; if (k < 1.5) return stones(p * 1.15) * .8; if (k < 2.5) return stripe(p * vec2(1., -1.), .16) * .8; if (k < 3.5) return max(stripe(p * 2., .3), 0.) * .9; if (k < 4.5) return stripe(vec2(p.y * 2.4, 0.), .12) * .6; if (k < 5.5) return max(stripe(p, .14), stripe(p * vec2(1., -1.), .14)) * .5; return stripe(vec2(sin(p.y * 3.) * .3, p.x), .12) * .6; }`;
const CUT_V = HEAD + /* glsl */ `attribute vec4 aP; flat varying vec4 vC; flat varying float vF; varying vec2 vUV; varying vec3 vW; uniform float uNear;
  void main() { int id = int(aP.z + .5); vec4 c = look(id, 0), g = look(id, 1); float solid = c.a * (1. - g.x), glass = c.a * smoothstep(0., .6, g.x), a = uPass < .5 ? solid : glass * uPoche; if (a < .004) { gl_Position = vec4(2., 2., 2., 1.); return; } vec3 p = position + look(id, 2).xyz; vW = p; int ax = int(aP.y) >> 1; vUV = ax == 0 ? p.yz : ax == 1 ? p.zx : p.xy; vF = aP.x; vC = vec4(c.rgb, a); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); gl_Position.z -= uNear * .5; }`;
const CUT_F = HEAD + /* glsl */ `flat varying vec4 vC; flat varying float vF; varying vec2 vUV; varying vec3 vW;
  #ifdef DEEP
  uniform float uSteep; ${SLOPE}
  #endif
  ${POCHE}
  void main() {
    #ifdef DEEP
    vec4 deep = slope(); if (gone(vW, 1.) || vC.a < .996 && vC.a < grain(gl_FragCoord.xy)) discard; gl_FragColor = deep; return;
    #endif
    if (gone(vW, 1.)) discard; float s = log2(uFeet / 15.), k = floor(s), f = smoothstep(.35, .65, s - k); vec2 p = vUV * exp2(k); float a = mix(hatch(p, vF), hatch(p * 2., vF), f); vec3 base = mix(mix(uCanvas, vC.rgb, vF < .5 || vF > 2.5 && vF < 3.5 ? .62 : .26), mix(uCanvas, vC.rgb, .2), uLine);
    if (uPass < .5) { if (vC.a < .996 && vC.a < grain(gl_FragCoord.xy)) discard; gl_FragColor = vec4(mix(base, uInk, a * .72), 1.); } else gl_FragColor = vec4(mix(vC.rgb, uInk, a * .4), vC.a * (1. + a)); }`;
const FREE_V = /* glsl */ `attribute vec3 a0, a1; attribute vec4 aQ, aC; uniform vec2 uPx; uniform float uTol; varying vec4 vC; varying float vD; flat varying float vH; varying vec2 vO; varying float vT;
  void main() { gl_Position = vec4(2., 2., 2., 1.); vec4 P = projectionMatrix * viewMatrix * vec4(a0, 1.), Q = projectionMatrix * viewMatrix * vec4(a1, 1.); if (min(P.w, Q.w) < .01) return; P /= P.w; Q /= Q.w; vec2 d = (Q.xy - P.xy) / uPx; float l = length(d); if (l < .02 || aC.a < .004) return; d /= l; float w = aQ.x * .5; gl_Position = position.x < .5 ? P : Q; vO = vec2(-d.y, d.x) * position.y * w + d * (position.x * 2. - 1.) * w * aQ.z; gl_Position.xy += vO * uPx; vT = aQ.w * uTol; vC = aC; vD = position.x * l; vH = aQ.y; }`;
const FREE_F = HIDE + /* glsl */ `varying vec4 vC; varying float vD; flat varying float vH; void main() { if (vH > .5) { float d = mod(vD, vH < 1.5 ? 30. : 9.); if (vH < 1.5 ? (d > 18. && d < 22. || d > 26.) : d > 5.) discard; } if (hidden()) discard; gl_FragColor = vC; }`;

const used = new Set(); if (typeof document !== 'undefined') document.addEventListener('astro:after-swap', () => { for (const r of used) r.forceContextLoss(); used.clear(); }); // a page that was left gives its graphics memory back at once

/** camera: { at: [x, y, z], az, el, h, k }: the point in the middle, directions in radians (az 0 looks from the east), the height of the picture in feet, and how near the eye is: 1 / its distance from that point; 0 or nothing: a parallel picture. x, y: how many feet that point stands to the right of the middle of the picture and above it; so the eye can stand to one side and upright lines stay upright */
export const basis = ({ az, el }) => { const ce = Math.cos(el), d = [ce * Math.cos(az), ce * Math.sin(az), Math.sin(el)], r = [-Math.sin(az), Math.cos(az), 0]; return { d, r, u: [d[1] * r[2] - d[2] * r[1], d[2] * r[0] - d[0] * r[2], d[0] * r[1] - d[1] * r[0]] }; };
const DIR = { top: [-90, 90], front: [-90, 0], back: [90, 0], right: [0, 0], left: [180, 0], iso: [-58, 28] }, RAD = Math.PI / 180;
/** 'top', 'front' (from the south), 'back', 'left' (from the west), 'right', 'iso' or [az, el] in degrees -> { az, el } in radians; az -90 looks from the south, 0 from the east */
export const aim = (dir = 'iso') => { const [az, el] = Array.isArray(dir) ? dir : DIR[dir]; return { az: az * RAD, el: el * RAD }; };
export const ALL = [-1e4, 1e4, -1e4, 1e4, -1e4, 1e4]; // a section box that cuts nothing
/** the camera that shows a box; room: [width, height] of the free picture, pad: share of air around it */
export function fit(box, az, el, room, pad = 0.08) {
  const B = basis({ az, el }), a = [1e9, 1e9], b = [-1e9, -1e9]; for (let i = 0; i < 8; i++) { const p = [box[i & 1], box[2 + ((i >> 1) & 1)], box[4 + ((i >> 2) & 1)]], q = [B.r, B.u].map((v) => v[0] * p[0] + v[1] * p[1] + v[2] * p[2]); for (const k of [0, 1]) { a[k] = Math.min(a[k], q[k]); b[k] = Math.max(b[k], q[k]); } }
  const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], c = [0, 1, 2].map((k) => (box[2 * k] + box[2 * k + 1]) / 2), z = B.d[0] * c[0] + B.d[1] * c[1] + B.d[2] * c[2]; return { at: [0, 1, 2].map((k) => B.r[k] * m[0] + B.u[k] * m[1] + B.d[k] * z), az, el, h: Math.max(b[1] - a[1], ((b[0] - a[0]) * room[1]) / room[0]) * (1 + 2 * pad) };
}

// The parts are drawn in heaps of neighbors: what lies outside the picture or the section box costs nothing, and a large model can be built bit by bit while the page goes on.
const HEAP = 96, middle = (e, a) => e.box[2 * a] + e.box[2 * a + 1];
function heaps(L) { if (L.length <= HEAP) return L.length ? [L] : []; const wide = [0, 1, 2].map((a) => { let lo = 1e9, hi = -1e9; for (const e of L) { const v = middle(e, a); lo = Math.min(lo, v); hi = Math.max(hi, v); } return hi - lo; }), a = wide.indexOf(Math.max(...wide)), S = [...L].sort((p, q) => middle(p, a) - middle(q, a)), h = S.length >> 1; return [...heaps(S.slice(0, h)), ...heaps(S.slice(h))]; }
/** the lens of a picture: parallel, or seen by an eye at 1 / k feet from the point in the middle; there things have the same size as in the parallel picture, behind it they get smaller */
const LENS = new Matrix4(), lens = (camera, k, D) => { camera.updateProjectionMatrix(); if (k) camera.projectionMatrix.multiply(LENS.set(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1 + D * k, D * D * k, 0, 0, -k, 1 - k * D)); };
const flat = (T, from, to) => { const f = new Float32Array((to - from) * 9); for (let i = from, k = 0; i < to; i++) for (const p of T[i]) { f[k++] = p[0]; f[k++] = p[1]; f[k++] = p[2]; } return f; };

/** lazy: true builds nothing yet; await build() and warm() do it in small bites */
export function createView(canvas, M, { dpr = 2, ink = '#e9edf2', canvasColor = CANVAS, least = 0.9, lazy = false, lit = null, lines = true, phone = false, film = false } = {}) { // lines: false when only the lit look is shown; then the thin lines of the other look are not built
  const renderer = new WebGLRenderer({ canvas, antialias: !lit, powerPreference: 'high-performance' }); used.add(renderer); renderer.setClearColor(new Color(canvasColor), 1); renderer.autoClear = false;
  const scene = new Scene(), camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 2000), all = new Group(); scene.add(all); let W = 0, H = 0;
  const n = M.elements.length, moves = M.elements.some((e) => e.s2), rows = Math.ceil(n / 64), blank = () => { const t = new DataTexture(new Float32Array(320 * rows * 4), 320, rows, RGBAFormat, FloatType); t.minFilter = t.magFilter = NearestFilter; t.needsUpdate = true; return t; }, vec = (hex) => new Vector3(...rgb(hex));
  const U = { tLook: { value: blank() }, uEye: { value: new Vector3() }, uCam: { value: new Vector4() }, uB0: { value: new Vector3() }, uB1: { value: new Vector3() }, uCanvas: { value: vec(canvasColor) }, uInk: { value: vec(ink) }, uLine: { value: 0 }, uFeet: { value: 1 }, uGlass: { value: 0.07 }, uLeast: { value: 0 }, uPx: { value: [1, 1] }, uNear: { value: 0 }, uDeep: { value: 0 }, uTol: { value: 0 }, uRatio: { value: 1 }, uSteep: { value: 1 }, tDepth: { value: null }, tSlope: { value: null }, uThin: { value: 1 }, uBold: { value: 1.8 }, uPoche: { value: 0.4 }, uGrain: { value: [0, 0] } };
  const defines = moves ? { ROUTES: 1 } : {}, stuff = (vertexShader, fragmentShader, pass, more = {}) => new ShaderMaterial({ vertexShader, fragmentShader, uniforms: { ...U, uPass: { value: pass } }, defines, side: 2, transparent: pass > 0, depthWrite: pass === 0, ...more });
  const put = (g, m, order) => { const o = new Mesh(g, m); o.frustumCulled = false; o.renderOrder = order; all.add(o); return o; }, named = lit?.hatch ? new Map(Object.entries(lit.hatch).flatMap(([k, q]) => (k in KIND ? M.pick(q).map((e) => [e.i, KIND[k]]) : []))) : null, fillOf = (e) => named?.get(e.i) ?? e.fill ?? (named ? kindOf(e.mat) : FILL[Object.keys(FILL).find((k) => new RegExp(k, 'i').test(e.mat ?? ''))] ?? 0), cut = cutter(90000, Boolean(named)), heavy = lineRoom(6000), free = lineRoom(1200), LINE = { transparent: true, depthWrite: false, depthTest: false }, DEEP = { defines: { ...defines, DEEP: 1 } };
  const before = new Scene(), early = (g, m) => { const o = put(g, m, 0); before.add(o); return o; }, poche = put(cut.geometry, stuff(CUT_V, CUT_F, 0), 1), seen = early(cut.geometry, stuff(CUT_V, CUT_F, 0, DEEP)), clear5 = put(cut.geometry, stuff(CUT_V, CUT_F, 1), 5); let depth = null, flatOnes = null, cutKey = '', cutLines = [], dead = false, last = null, pace = 1; // pace: share of the resolution in which a moving picture of the lit look is worked out
  const L = lit && createLit({ renderer, U, HEAD, SLOPE, POCHE, cut, camera, lens, canvas, film, lit: lit && { ...lit, map: lit.map ?? (phone ? 1024 : 2048), ...(named && { kinds: new Set(M.elements.map(fillOf)) }) }, lights: M.elements.flatMap((e) => (e.lights ?? []).map((l) => ({ ...l, i: e.i }))) }), ahead = new Scene(); if (L) L.ahead(ahead, { free: stuff(FREE_V, FREE_F, 0, LINE), pens: free.geometry, cuts: heavy.geometry }); // the lit look (lit.js)
  const plain = new Set(phone && lit?.phoneNoShadow ? M.pick(lit.phoneNoShadow).map((e) => e.i) : []); // parts that throw no shadow on a phone
  const face = stuff(FACE_V, FACE_F, 0), deep = stuff(FACE_V, FACE_F, 0, DEEP), edge = stuff(LINE_V, LINE_F, 0, LINE), glass = stuff(FACE_V, FACE_F, 1, { polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 4 }), rim = stuff(LINE_V, LINE_F, 1, LINE), stock = [], parts = [], count = { corners: 0, triangles: 0, lines: 0 }, todo = [...heaps(M.elements.filter((e) => e.s2 || e.ghost)), ...heaps(M.elements.filter((e) => !e.s2 && !e.ghost))];
  function* heap(list) { // one heap of parts: its faces and lines, and the triangles for the cut; it can wait after every part
    const moving = list.some((e) => e.s2), B = builder(moving, Boolean(L), lines), ids = []; for (const e of list) { const from = B.F.idx.length; const fitting = /Pipes/.test(e.cat) ? 0.16 : /Conduit/.test(e.cat) ? 0.1 : 0, [a, b] = B.element(e, e.i, e.coarse ? { sides: 8, bends: 3 } : { socket: fitting }); parts[e.i] = { i: e.i, join: e.join, box: e.box, tri: flat(B.tri, a, b), triB: e.s2 ? flat(B.triB, a, b) : null, fill: fillOf(e) }; if (named) { const p = parts[e.i]; p.heavy = carries(p.fill); if (oneCast(p.fill)) p.cast = 1 + p.fill; } ids.push([e.i, from, B.F.idx.length]); yield; }
    const { faces, lines: thin, count: c } = B.done(); for (const k of Object.keys(count)) count[k] += c[k]; stock.push({ list, faces, lines: thin, solid: lines ? [put(faces, face, 0), early(faces, deep), put(thin, edge, 2)] : [], glass: lines ? [put(faces, glass, 4), put(thin, rim, 6)] : [], lit: L?.add(faces, ids, moving) });
  }
  const pens = put(free.geometry, stuff(FREE_V, FREE_F, 0, LINE), 3), cuts = put(heavy.geometry, stuff(FREE_V, FREE_F, 0, LINE), 7);
  const pen = (room) => { let k = 0; return { line(a, b, { w = 1, dash = 0, end = 0, near = 1, color = [1, 1, 1], a: alpha = 1 } = {}) { if (k >= room.max) return; room.at.a0.setXYZ(k, a[0], a[1], a[2]); room.at.a1.setXYZ(k, b[0], b[1], b[2]); room.at.aQ.setXYZW(k, w, dash, end, near); room.at.aC.setXYZW(k, color[0], color[1], color[2], alpha); k++; }, done() { room.geometry.instanceCount = k; for (const v of Object.values(room.at)) { v.clearUpdateRanges(); if (!k) continue; v.addUpdateRange(0, k * v.itemSize); v.needsUpdate = true; } } }; };
  const tint = new Color(), looks = U.tLook.value, m4 = new Matrix4(), v3 = (a) => new Vector3(...a);

  /** a state: everything that decides one picture of the model. steps.js moves its numbers. */
  const state = () => { const el = new Float32Array(320 * rows * 4); for (let i = 0; i < n; i++) { el[i * WIDE + SLOT.own] = lit ? ownColor(M.elements[i]) : 0; el[i * WIDE + SLOT.show] = M.elements[i].ghost ? 0 : 1; el[i * WIDE + SLOT.grow] = 1; el[i * WIDE + SLOT.cut] = 1; } return { el, box: [...ALL], cam: { at: [0, 0, 0], az: -0.9, el: 0.6, h: 60 }, line: 0, frame: 0, grids: 1, levels: 1, thin: 1, bold: 1.8, heavy: 2.6 }; };
  const place = (S, room) => { const { d, r, u } = basis(S.cam), s = room.h / S.cam.h, c = [room.x + room.w / 2 + (S.cam.x ?? 0) * s, room.y + room.h / 2 - (S.cam.y ?? 0) * s], t = S.cam.at, k = S.cam.k ?? 0; return { s, k, c, d, r, u, room, to: (p) => { const q = [p[0] - t[0], p[1] - t[1], p[2] - t[2]], z = q[0] * d[0] + q[1] * d[1] + q[2] * d[2], f = k ? s / Math.max(0.02, 1 - k * z) : s; return [c[0] + (q[0] * r[0] + q[1] * r[1] + q[2] * r[2]) * f, c[1] - (q[0] * u[0] + q[1] * u[1] + q[2] * u[2]) * f, z]; }, back: (x, y) => { const a = (x - c[0]) / s, b = (c[1] - y) / s; return [0, 1, 2].map((k) => t[k] + r[k] * a + u[k] * b); } }; };

  const target = (many = false) => { const w = canvas.width, h = canvas.height, was = many ? depth : flatOnes; if (was?.width === w && was?.height === h) return was; was?.dispose(); const t = new WebGLRenderTarget(w, h, { minFilter: NearestFilter, magFilter: NearestFilter, depthTexture: new DepthTexture(w, h, FloatType), count: many ? 3 : 1 }); if (many) depth = t; else flatOnes = t; return t; }; // many: color and direction too, for the lit look

  /** draws a state into a part of the canvas. room: the free picture { x, y, w, h } in CSS pixels, where the camera's point is the middle; area: what may be painted (all of the canvas when left out); lines(pen, place): grids, levels and other lines; paper, pencil: other colors than those of the canvas, for a sheet; still: in full, whatever the time */
  function draw(S, room, { area = { x: 0, y: 0, w: W, h: H }, clear = true, lines = null, scale = 1, paper = null, pencil = null, still = false } = {}) {
    const args = [S, room, { area, clear, lines, scale, paper, pencil, still }], bright = L && S.line < 0.5, same = Boolean(bright && last && alike(last, args)), q0 = bright && !same && !still ? pace : 1, ratio = renderer.getPixelRatio() * q0, P = place(S, room), D = P.k ? Math.min(600, Math.max(60, (S.cam.deep ?? 2) / P.k)) : 600, T = looks.image.data; T.set(S.el); looks.needsUpdate = true; const sheet = paper ?? canvasColor, rgbInk = rgb(pencil ?? ink); U.uCanvas.value.set(...rgb(sheet)); U.uInk.value.set(...rgbInk); renderer.setClearColor(tint.set(sheet), 1); U.uEye.value.set(...P.d); if (P.k) U.uCam.value.set(...S.cam.at.map((v, i) => v + P.d[i] / P.k), 1); else U.uCam.value.set(0, 0, 0, 0); U.uB0.value.set(S.box[0], S.box[2], S.box[4]); U.uB1.value.set(S.box[1], S.box[3], S.box[5]); U.uLine.value = S.line; U.uFeet.value = P.s; U.uLeast.value = (S.least ?? least) / P.s; U.uPx.value = [2 / area.w, 2 / area.h]; U.uNear.value = (2 * 1.6) / P.s / (2 * D); U.uDeep.value = 1 / (2 * D); U.uTol.value = Math.max(0.004, 0.08 / P.s) / (2 * D); U.uRatio.value = ratio; U.uSteep.value = 2 * D * P.s * ratio; U.uThin.value = S.thin * scale; U.uBold.value = S.bold * scale; U.uGlass.value = S.glass ?? 0.08; U.uPoche.value = S.poche ?? 0.4;
    // what lies outside the section box or the picture is not drawn at all; a heap without a solid part or without glass leaves out that pass
    const boxed = S.box.some((v) => Math.abs(v) < 9e3), air = 0.02 + (S.least ?? least) / P.s, [mx, my] = P.c, q = [0, 0, 0], e2 = [0, 0, 0]; let anySolid = false, anyGlass = false;
    const turned = (o) => T[o + SLOT.turn] !== 0 || T[o + SLOT.wide] !== 0, gone = (e, o) => { const b = e.box, far = turned(o) ? (Math.hypot(b[1] - b[0], b[3] - b[2]) / 2) * (1 + Math.abs(T[o + SLOT.wide])) : 0; for (let a = 0; a < 3; a++) { const s = T[o + SLOT.x + a], m = (b[2 * a] + b[2 * a + 1]) / 2 + s, round = far && a < 2, l = round ? m - far : b[2 * a] + s, h = round ? m + far : b[2 * a + 1] + s; if (boxed && T[o + SLOT.cut] > 0.5 && (l > S.box[2 * a + 1] + air || h < S.box[2 * a] - air)) return 1; q[a] = (l + h) / 2 - S.cam.at[a]; e2[a] = (h - l) / 2 + air; } if (P.k) { const z = dot(q, P.d), dz = reach(P.d), f0 = P.s / Math.max(0.02, 1 - P.k * (z - dz)), f1 = P.s / Math.max(0.02, 1 - P.k * (z + dz)), a = dot(q, P.r), b = dot(q, P.u), ra = reach(P.r), rb = reach(P.u), low = (v) => v * (v > 0 ? f0 : f1), high = (v) => v * (v > 0 ? f1 : f0); return P.k * (z - dz) > 0.98 || mx + high(a + ra) + 3 < area.x || mx + low(a - ra) - 3 > area.x + area.w || my - low(b - rb) + 3 < area.y || my - high(b + rb) - 3 > area.y + area.h ? 2 : 0; } const x = mx + dot(q, P.r) * P.s, y = my - dot(q, P.u) * P.s, w = reach(P.r) * P.s + 3, h = reach(P.u) * P.s + 3; return x + w < area.x || x - w > area.x + area.w || y + h < area.y || y - h > area.y + area.h ? 2 : 0; }, reach = (v) => Math.abs(v[0]) * e2[0] + Math.abs(v[1]) * e2[1] + Math.abs(v[2]) * e2[2];
    const reachBox = bright && [1e9, -1e9, 1e9, -1e9, 1e9, -1e9]; let mark = 17; const stir = (v) => { mark = Math.imul(mark, 16777619) ^ Math.round(v * 2048); }; S.box.forEach((v) => stir(Math.max(-1e4, Math.min(1e4, v)))); // mark: changes when something changes that throws a shadow
    if (bright) for (const Q of stock) { L.choose(Q.lit, Q.list.map((e) => { const o = e.i * WIDE; if (!e.s2) T[o + SLOT.route] = 0; if (T[o + SLOT.show] < 0.004) return 0; const g = gone(e, o); if (g === 1) return 0; const pane = L.pane(e), solid = !pane && T[o + SLOT.glass] < 0.996, dark = solid && e.cast !== 0 && !plain.has(e.i) && T[o + SLOT.show] * (1 - T[o + SLOT.glass]) >= 0.5; if (solid) { anySolid = true; if (dark) { stir(e.i); for (const k of [SLOT.route, SLOT.grow, SLOT.x, SLOT.y, SLOT.z, SLOT.cut, SLOT.turn, SLOT.wide]) stir(T[o + k]); } if (e.cast !== 0) for (let k = 0; k < 6; k++) { const v = Math.min(Math.max(e.box[k] + T[o + SLOT.x + (k >> 1)], S.box[k & 6]), S.box[k | 1]); reachBox[k] = k & 1 ? Math.max(reachBox[k], v) : Math.min(reachBox[k], v); } } return (g ? 0 : (solid ? 1 : 0) | (pane || T[o + SLOT.glass] > 0.004 ? 2 : 0)) | (dark ? 4 : 0); })); }
    if (bright) for (const e of M.elements) { const o = e.i * WIDE; if (!turned(o)) continue; const [x, y] = [0, 2].map((k) => (e.box[k] + e.box[k + 1]) / 2), c = Math.cos(T[o + SLOT.turn]), s = Math.sin(T[o + SLOT.turn]); T[o + SLOT.x] += x - (x * c - y * s) * (1 + T[o + SLOT.wide]); T[o + SLOT.y] += y - (x * s + y * c); } // the graphics card turns a part about the origin of the model; so that it turns about its own middle, the way of that middle is taken off here
    else for (const Q of stock) { let a = false, b = false; for (const e of Q.list) { const o = e.i * WIDE; if (!e.s2) T[o + SLOT.route] = 0; if (T[o + SLOT.show] < 0.004) continue; if (gone(e, o)) { T[o + SLOT.show] = 0; continue; } if (T[o + SLOT.glass] < 0.996) a = true; if (T[o + SLOT.glass] > 0.004) b = true; } for (const m of Q.solid) m.visible = a; for (const m of Q.glass) m.visible = b; anySolid ||= a; anyGlass ||= b; }
    // the camera's point lies in the middle of the room, not of the canvas
    const cx = (area.x + area.w / 2 - P.c[0]) / P.s, cy = (P.c[1] - (area.y + area.h / 2)) / P.s, w = area.w / P.s / 2, h = area.h / P.s / 2; Object.assign(camera, { left: cx - w, right: cx + w, top: cy + h, bottom: cy - h, near: 0, far: 2 * D }); lens(camera, P.k, D); camera.position.set(S.cam.at[0] + P.d[0] * D, S.cam.at[1] + P.d[1] * D, S.cam.at[2] + P.d[2] * D); camera.quaternion.setFromRotationMatrix(m4.makeBasis(v3(P.r), v3(P.u), v3(P.d)));
    const sides = [0, 1, 2, 3, 4, 5].filter((k) => Math.abs(S.box[k]) < 9e3 && P.d[k >> 1] * (k & 1 ? 1 : -1) > 1e-3), hv = pen(heavy), E = S.el, cutting = sides.length > 0; poche.visible = seen.visible = cutting && anySolid; clear5.visible = cutting && anyGlass; cuts.visible = cutting;
    if (sides.length) {
      const live = parts.filter(({ i, box: b }) => sides.some((k) => b[k & 6] < S.box[k] && b[k | 1] > S.box[k]) && T[i * WIDE + 3] > 0.01 && E[i * WIDE + 11] > 0.5 && Math.abs(E[i * WIDE + 8]) + Math.abs(E[i * WIDE + 9]) + Math.abs(E[i * WIDE + 10]) < 1e-4).map((p) => { const u = E[p.i * WIDE + 5]; return p.triB && u > 1e-3 ? { ...p, u, tri: u > 0.999 ? p.triB : p.tri.map((v, k) => v + (p.triB[k] - v) * u) } : p; });
      const key = [S.box, sides, live.map((p) => (p.u ? `${p.i}/${p.u}` : p.i))].join('|'); if (key !== cutKey) { cutKey = key; cutLines = []; cut.run(live, S.box, sides, (a, b, i, _, wide = 1, joint = false) => cutLines.push([a, b, i, wide, joint])); } // worked out again only when the box or a part has moved
      const far = Math.min(1, Math.max(0, (P.s - 5) / 9)); for (const [a, b, i, wide, joint] of cutLines) { const main = named && bright && carries(parts[i].fill); if (bright && (wide * P.s < (main ? 2 : 7) || M.elements[i].s[0].t)) continue; // a sheet of paint or tile has no outline of its own, and a pipe is seen without one
        const g = E[i * WIDE + 4], on = E[i * WIDE + 3]; if (joint && E[i * WIDE + SLOT.own] > 0.5) continue; hv.line(a, b, bright ? { w: main ? Math.min(2, 0.9 + 0.045 * P.s, 1 + 0.1 * wide * P.s) * (lit.pen ?? 1) : 1.15, end: 1, near: 2.2, color: DARK, a: g > 0.5 ? 0 : on * (main ? 0.96 : 0.9) * far } : { w: (g > 0.5 ? 1.2 : S.heavy) * scale, end: 1, near: 2.2, color: rgbInk, a: on * (1 - g * 0.62) }); }
    }
    hv.done(); const fr = pen(free); lines?.(fr, P); if (S.frame > 0.01) boxLines(fr, S); fr.done(); pens.visible = free.geometry.instanceCount > 0;
    const k = renderer.getPixelRatio(), x0 = Math.round(area.x * k), y0 = Math.round(area.y * k), px = P.px = [x0, y0, Math.min(canvas.width, Math.round((area.x + area.w) * k)) - x0, Math.min(canvas.height, Math.round((area.y + area.h) * k)) - y0], v = [x0, canvas.height - y0 - px[3], px[2], px[3]], at = v.map((c) => c / k), G = target(Boolean(bright)); // px: the area in whole pixels of the canvas, from its top left corner
    { const near = U.uNear.value; if (bright) { last = same ? last : keep(args); L.draw({ S, P, D, area: v, q: q0, mark, G, box: reachBox[0] > 1e8 ? [0, 1, 0, 1, 0, 1] : reachBox, cutting: cutting && anySolid, same, ratio, forward: (to) => { L.pens.visible = pens.visible; L.cuts.visible = cuts.visible; renderer.setRenderTarget(to); renderer.render(ahead, camera); } }); return P; } last = null; G.viewport.set(...v); G.scissor.set(...v); G.scissorTest = true; U.tDepth.value = U.tSlope.value = null; U.uNear.value = 0; renderer.setRenderTarget(G); renderer.clear(); renderer.render(before, camera); renderer.setRenderTarget(null); renderer.setClearColor(tint.set(sheet), 1); U.uNear.value = near; U.tDepth.value = G.depthTexture; U.tSlope.value = G.texture; }
    renderer.setViewport(...at); renderer.setScissor(...at); renderer.setScissorTest(v[2] < canvas.width || v[3] < canvas.height); if (clear) renderer.clear(); renderer.render(scene, camera); return P;
  }
  /** the lit look: is this the picture that is shown already? then it is only made finer */
  const keep = ([S, room, o]) => [{ ...S, el: S.el.slice(), box: [...S.box], cam: { ...S.cam, at: [...S.cam.at] } }, { ...room }, { ...o, area: { ...o.area } }], flat4 = (S) => [S.cam.az, S.cam.el, S.cam.h, S.cam.k ?? 0, S.cam.x ?? 0, S.cam.y ?? 0, ...S.cam.at, ...S.box, S.line, S.frame, S.grids, S.levels, S.heavy, S.glass, S.poche, S.ground, S.plate, ...Object.values(S.light ?? {}).flat(), ...(S.hatch ?? [])], alike = ([A, a, x], [B, b, y]) => { if (['x', 'y', 'w', 'h'].some((k) => a[k] !== b[k] || x.area[k] !== y.area[k])) return false; const p = flat4(A), q = flat4(B); if (p.length !== q.length || p.some((v, i) => v !== q[i])) return false; for (let i = 0; i < A.el.length; i++) if (A.el[i] !== B.el[i]) return false; return true; };
  const BLUE = rgb('#6db3ff'), DARK = rgb('#14161a');
  function boxLines(p, S) { const b = S.box; for (let a = 0; a < 3; a++) for (const i of [0, 1]) for (const j of [0, 1]) { const u = (a + 1) % 3, v = (a + 2) % 3, q = [0, 0, 0], r = [0, 0, 0]; q[u] = r[u] = b[2 * u + i]; q[v] = r[v] = b[2 * v + j]; q[a] = b[2 * a]; r[a] = b[2 * a + 1]; p.line(q, r, { w: 1.25, color: BLUE, a: S.frame, near: 3, end: 1 }); } }

  /** builds as much as fits in the time; true when all is there */
  let work = null; const some = (ms) => { const t = performance.now(); while (work ?? todo.length) { work ??= heap(todo.shift()); if (work.next().done) work = null; if (performance.now() - t > ms) break; } return !work && !todo.length; }, pause = () => new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r(); }; c.port2.postMessage(0); }); // no timer: those wait longer and longer
  /** every shader is asked for its variables while the graphics process has nothing else to do. At the first picture the answer would wait for all that was sent before, and the page with it (0.25 s) */
  async function meet() { const L = renderer.info.programs; for (let n = 0; n < 300 && !dead && !L.every((p) => p.isReady()); n++) await new Promise((r) => setTimeout(r, 10)); let t = performance.now(); for (const p of [...L]) { if (dead) return; p.getUniforms(); p.getAttributes(); if (performance.now() - t > 12) { await pause(); t = performance.now(); } } }
  /** the shaders are made ready beside the work of the page, then every heap goes to the graphics card, a few at a time */
  async function warm() {
    if (dead) return; if (!lines) { T0(); const beside = renderer.extensions.has('KHR_parallel_shader_compile'); await Promise.all(L.warm((s) => (beside ? renderer.compileAsync(s, camera) : (renderer.compile(s, camera), pause())), target(true))); await meet(); let t = performance.now(); for (const Q of stock) { if (performance.now() - t > 12) { await pause(); t = performance.now(); } if (dead) return; T0(); L.load(Q.lit, target(true)); } if (!dead) L.slit(target(true)); return; }
    T0(); renderer.setRenderTarget(target()); const beside = renderer.extensions.has('KHR_parallel_shader_compile'), make = (s) => (beside ? renderer.compileAsync(s, camera) : (renderer.compile(s, camera), pause())), a = make(before); renderer.setRenderTarget(null); await Promise.all([a, make(scene), ...(L ? L.warm(make, target(true)) : [])]); await meet(); const show = (Q, on) => { for (const m of [...Q.solid, ...Q.glass]) m.visible = on; };
    let t = performance.now(); for (const Q of stock) { if (performance.now() - t > 12) { await pause(); t = performance.now(); } if (dead) return; T0(); for (const o of stock) show(o, o === Q); poche.visible = seen.visible = clear5.visible = cuts.visible = pens.visible = false; renderer.setRenderTarget(target()); renderer.render(before, camera); renderer.setRenderTarget(null); renderer.setViewport(0, 0, 1, 1); renderer.render(scene, camera); }
  }
  const T0 = () => { looks.image.data.fill(0); looks.needsUpdate = true; U.tDepth.value = U.tSlope.value = null; }; // nothing shown
  if (!lazy) some(Infinity);

  return {
    renderer, camera, parts, count, state, warm, async build(signal) { while (!some(16)) { await pause(); if (signal?.aborted || dead) throw new Error('left'); } }, place, draw, get size() { return [W, H]; },
    /** triangles in the last lit picture: seen, throwing a shadow, as glass (for measuring) */
    get drawn() { const n = { seen: 0, shadow: 0, glass: 0 }; for (const { lit: Q } of stock) if (Q) { if (Q.meshes[0].visible) n.seen += Q.solid.drawRange.count / 3; if (Q.meshes[1].visible) n.shadow += Q.cast.drawRange.count / 3; if (Q.meshes[2].visible) n.glass += Q.glass.drawRange.count / 3; } return n; }, get drawnParts() { return stock.flatMap(({ lit: Q }) => (Q ? Q.ids.map(([i, a, b], k) => [i, (b - a) / 3, Q.bits?.[k] ?? 0]) : [])); },
    /** share of the resolution for a moving picture of the lit look, 0.5 to 1 */
    get pace() { return pace; }, set pace(v) { pace = v; }, fresh() { last = null; L?.fresh(); },
    /** resolves when the graphics card has finished what it was given */
    done: () => new Promise((r) => { const g = renderer.getContext(), s = g.fenceSync(g.SYNC_GPU_COMMANDS_COMPLETE, 0); g.flush(); const look = () => { if (!dead && g.clientWaitSync(s, 0, 0) === g.TIMEOUT_EXPIRED) pause().then(look); else { g.deleteSync(s); r(); } }; pause().then(look); }),
    /** the lit look gets finer while nothing moves: true as long as there is more to do */
    more: () => Boolean(L && last && !L.done()), again() { if (last) draw(...last); },
    /** a picture of a film and how it was taken (film.js: lensOf), given to the graphics card; lay: this one lies on the model from now on, S.plate says how much of it; drop: it is not needed any more */
    still: (p) => (dead ? null : L.still(p)), lay(q) { if (!dead && L.lay(q)) last = null; }, drop(q) { if (dead) return; L.drop(q); last = null; },
    resize(w, h) { if (!w || !h) return; W = w; H = h; last = null; renderer.setPixelRatio(lit ? Math.min(dpr, devicePixelRatio || 1) : Math.min(dpr, Math.max(devicePixelRatio || 1, Math.min(2, Math.sqrt(4.4e6 / (w * h)))))); renderer.setSize(w, h, false); },
    clear() { last = null; renderer.setScissorTest(false); renderer.setClearColor(tint.set(canvasColor), 1); renderer.clear(); },
    calmer() { last = null; dpr = Math.max(1, renderer.getPixelRatio() * 0.75); renderer.setPixelRatio(dpr); renderer.setSize(W, H, false); },
    dispose() { dead = true; L?.dispose(); for (const Q of stock) { Q.faces.dispose(); Q.lines?.dispose(); } cut.geometry.dispose(); heavy.geometry.dispose(); free.geometry.dispose(); [...all.children, ...before.children].forEach((o) => o.material.dispose()); looks.dispose(); depth?.dispose(); flatOnes?.dispose(); renderer.dispose(); if (!canvas.isConnected) { renderer.forceContextLoss(); used.delete(renderer); } }, // still on the page: its memory goes back after the change of pages (above)
  };
}
