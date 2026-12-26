// The station as a 3D scene. All parts stand still; how far the story has come is decided in the shaders: the outline runs from the cup to the roof, the shell
// grows back from the outline, the halves meet, the glass rises, the lattice spreads from the two feet. The square mirrors everything once more, turned over.
import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, CustomBlending, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, Matrix4, MaxEquation, Mesh, OneFactor, PlaneGeometry, Quaternion, ShaderMaterial, ShapeUtils, Vector2, Vector3 } from 'three';
import { createStage } from '../printcell/stage.js';
import { CUP, HALF } from './data.js';
import { AHEAD, build, clamp, D, GAP, H, lerp, panes, RIM, soft, state } from './model.js';
import { crop, pose, RENDER, SWING } from './views.js';

const f1 = (v) => Number(v).toFixed(3), RAD = Math.PI / 180;
const NOISE = /* glsl */ `
float hh(vec2 p) { return fract(sin(dot(p, vec2(41.31, 289.17))) * 43758.5453); }
float soft(float u) { u = clamp(u, 0., 1.); return u * u * (3. - 2. * u); }
float line(float d, float w, float px) { return (1. - smoothstep(w - px * .5, w + px * .9, d)) * min(1., 2.4 * w / px); }
float every(float x, float s) { return abs(fract(x / s + .5) - .5) * s; }`;
const OUT = /* glsl */ `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>`;
// what the square gives back of a point: more at a flat angle, less the higher the point stands
const MIRROR = /* glsl */ `
vec3 mirrored(vec3 c, vec3 p) { if (uFlip > 0.) return c; vec3 v = normalize(uEye - p); vec2 g = uEye.xy + (p.xy - uEye.xy) * (uEye.z / (uEye.z - p.z * 1.)) ; float f = pow(1. - clamp(abs(v.z), 0., 1.), 5.); return c * (.05 + .42 * f) * exp(-p.z / 15.); }`;

const FILL = '(uAu * vec3(1., .74, .7))'; // the thin veil of gold inside an outline

export function createLanling(canvas, quality) {
  const stage = createStage(canvas, quality), { scene, renderer, camera } = stage; renderer.shadowMap.enabled = false;
  const fit = stage.resize; stage.resize = (w, h) => { fit(w, h); camera.clearViewOffset(); camera.updateProjectionMatrix(); };
  const U = { uDepth: { value: 1 }, uGap: { value: 0 }, uShell: { value: 1 }, uBorn: { value: 1 }, uFill: { value: 0 }, uGlass: { value: 1 }, uLight: { value: 1 }, uLat: { value: 1 }, uSeam: { value: 1 }, uNight: { value: 1 }, uAu: { value: new Color(0xf2ab22) }, uSize: { value: new Vector2(1, 1) }, uPix: { value: 0.001 } };
  const eye = new Vector3(), under = new Vector3(), twice = []; // the eye, and the eye as the square sees it
  const mat = (o, uniforms = {}, flip = false) => new ShaderMaterial({ side: DoubleSide, ...o, uniforms: { ...U, uFlip: { value: flip ? -1 : 1 }, uEye: { value: flip ? under : eye }, ...uniforms } });
  const add = (G, make, order = 0, both = true) => { const a = new Mesh(G, make(false)); a.frustumCulled = false; a.renderOrder = order; scene.add(a); if (!both) return a; const b = new Mesh(G, make(true)); b.frustumCulled = false; b.renderOrder = order - 20; scene.add(b); twice.push(b); return a; };
  const geometry = (o) => { const G = new BufferGeometry(); for (const [k, [a, n]] of Object.entries(o)) G.setAttribute(k, new BufferAttribute(new Float32Array(a), n)); return G; };

  // ---- shell, roof, ends, bars of the glass front, people
  const M = build();
  const SOLID = {
    vertexShader: /* glsl */ `attribute vec3 aFlat, aBar; attribute vec4 aTag; uniform float uDepth, uGap, uFlip; varying vec3 vP, vN, vF, vE; varying vec4 vT;
void main() { vec3 p = position; float part = floor(aTag.x + .1), side = fract(aTag.x) > .1 ? 1. : -1.; p.y *= uDepth; if (part < 7.5) p.x += side * uGap * ${f1(GAP)}; vP = p; vec3 k = vec3(uDepth, 1., uDepth); vN = normal * k + vec3(0., 1e-5, 0.); vF = aFlat * k + vec3(0., 1e-5, 0.); vE = aBar; vT = vec4(part, aTag.yzw); gl_Position = projectionMatrix * viewMatrix * vec4(p.xy, p.z * uFlip, 1.); }`,
    fragmentShader: /* glsl */ `uniform vec3 uEye, uAu; uniform float uShell, uBorn, uFill, uGlass, uLight, uLat, uNight, uFlip, uDepth, uSeam; varying vec3 vP, vN, vF, vE; varying vec4 vT; ${NOISE} ${MIRROR}
const vec3 WARM = vec3(1., .69, .40);
vec3 dusk(vec3 n) { // cool light from above and from the square, the last of the sunset low on the left
  float up = .5 + .5 * n.z, front = max(0., dot(n, normalize(vec3(-.30, -.80, .52)))), west = max(0., dot(n, normalize(vec3(-.95, -.22, .20))));
  return (vec3(.030, .039, .062) + vec3(.13, .16, .235) * up * up + vec3(.54, .585, .69) * front + vec3(.32, .20, .12) * west) * mix(1.7, 1., uNight);
}
void main() {
  float part = floor(vT.x + .5); if (part > 7.5 && (uGlass < .001 || vP.z > uGlass * ${f1(H)})) discard;
  vec3 V = normalize(uEye - vP), N = normalize(vN), F = normalize(vF); float lat = part < 3.5 ? smoothstep(0., .05, uLat * 1.06 - vT.y) : 0.; N = normalize(mix(N, F, lat * .85)); bool back = dot(F, V) < 0.; if (back && part < 11.5) { N = -N; F = -F; }
  vec3 c = vec3(0.), L = dusk(N); float glow = uLight * mix(.45, 1., uNight), low = exp(-vP.z / 6.5);
  if (part < 3.5) {
    vec3 white = vec3(.90, .905, .91) * (1. + (vT.z - .5) * .07 * lat); vec3 e = vE; float d = min(min(e.x, e.y), e.z), px = max(max(fwidth(e.x), fwidth(e.y)), max(fwidth(e.z), 1e-4));
    if (back) c = white * vec3(.10, .085, .07) * (.4 + glow);
    else if (part < .5) { // front: a plain white skin with fine joints
      float wash = exp(-length((vP.xz - vec2(vP.x > 0. ? 44. : -44., 3.)) / vec2(17., 9.))); c = white * (L * .94 + WARM * .34 * wash * glow);
      c = mix(c, c * vec3(.30, .34, .42), .85 * lat * line(d, .055, px));
    } else if (part < 1.5) { // sides of the feet: deep bars in front of panes
      c = white * (L * .62 + WARM * glow * (.10 + .30 * low));
      if (lat > .01) {
        vec3 dx = dFdx(vP), dy = dFdy(vP), ex = dFdx(e), ey = dFdy(e), q = -(V - F * dot(V, F)) / max(dot(V, F), .16); float xx = dot(dx, dx), xy = dot(dx, dy), yy = dot(dy, dy), k = 1. / max(xx * yy - xy * xy, 1e-12), qx = dot(q, dx), qy = dot(q, dy); vec3 g = ((qx * yy - qy * xy) * ex + (qy * xx - qx * xy) * ey) * k;
        float w = .15 * lat, deep = .62 * lat; vec3 t = mix(vec3(99.), (e - w) / max(-g, 1e-3), step(g, vec3(-1e-3))); float at = min(min(t.x, t.y), t.z), bar_ = line(d, w, px), wall = 1. - smoothstep(deep * .92, deep * 1.04, at);
        vec3 bar = white * (L * .74 + WARM * glow * .10 * low), pane = white * L * .30 + WARM * glow * (.10 + .34 * low + .10 * vT.z + 1.15 * vT.w), side = white * (L * .20 + WARM * glow * (.13 + .30 * low + .5 * vT.w)) * (.55 + .45 * clamp(at / deep, 0., 1.)); c = mix(c, mix(mix(pane, side, wall), bar, bar_), lat);
      }
    } else if (part < 2.5) { c = white * (L * .80 + WARM * glow * .30 * low); c = mix(c, c * vec3(.30, .33, .40), .85 * lat * line(d, .055, px)); }
    else { // inside of the arch: the light of the hall falls on it
      float a = clamp((vP.y - (vP.y > ${f1(D / 2)} ? ${f1(D)} : 0.)) * (vP.y > ${f1(D / 2)} ? -1. : 1.) / 4. + .8, 0., 1.); c = white * (L * .50 + WARM * glow * (.22 + .62 * a * a)); c = mix(c, c * vec3(.42, .34, .28), .85 * lat * line(d, .06, px)); }
    float edge = uLat * 1.06 - vT.y; c = mix(c, uAu * 1.05, part < 3.5 && uLat > 0. && uLat < 1. ? (line(d, .08, px) * exp(-max(edge, 0.) * 11.) + .10 * exp(-abs(edge) * 26.)) * step(0., edge) * (1. - smoothstep(.93, 1., uLat)) : 0.);
  } else if (part < 4.5) { // roof: plain in the model; a little sky on it
    float f = pow(1. - max(V.z, 0.), 4.), y = vP.y / ${f1(D)}; c = (vec3(.062, .076, .105) + vec3(.105, .130, .176) * f * (1. - .55 * y)) * mix(2.2, 1., uNight); float s = every(vP.y, 4.548), q = fwidth(vP.y); c *= 1. - .28 * lat * line(s, .05, q) * step(.2, vP.y) - .16 * line(every(vP.x, 8.), .05, fwidth(vP.x)); c += vec3(.14, .16, .20) * line(vP.y, .10, q); c = mix(c, uAu * .8, .75 * uSeam * line(abs(vP.x), .10, fwidth(vP.x)));
  } else if (part < 5.5) { // edge of the roof at the ends, with its small triangles
    float y = vP.y / ${f1(D)} * 20., z = (vP.z - ${f1(H - RIM)}) / ${f1(RIM)}, a = abs(fract(y * .5) * 2. - 1.), q = abs(a - z) * ${f1(RIM)} * .8; c = vec3(.86) * L * .85; c = mix(c, c * vec3(.42, .38, .36), .8 * line(q, .06, max(fwidth(vP.y), fwidth(vP.z))));
  } else if (part < 6.5) { float s = every(vP.z, 1.9); c = vec3(.88) * (L * .55 + WARM * glow * (.16 + .30 * low)); c *= 1. - .35 * line(s, .04, fwidth(vP.z)); }
  else if (part < 7.5) c = vec3(.5) * (L * .30 + WARM * glow * .22);
  else if (part < 8.5) c = vec3(.90) * (vT.y > .5 ? L * .46 + WARM * glow * .16 : L * .74 + WARM * glow * .20);
  else if (part < 9.5) c = vT.y > .5 ? vec3(.62, .44, .27) * (L * 1.1 + .16 * glow) : back ? vec3(.80, .62, .42) * WARM * (.10 + .75 * glow) : vec3(.36, .33, .30) * L * .8;
  else if (part < 10.5) c = vec3(.62) * (L * .36 + WARM * glow * .16);
  else { if (min(glow, uBorn) < hh(floor(gl_FragCoord.xy * .5)) + .02) discard; c = vec3(.012, .012, .014) + vec3(.05, .055, .07) * L * (.4 + .6 * pow(1. - abs(dot(N, V)), 2.)); }
  gl_FragColor = vec4(mirrored(c, vP) * (uFill > 0. ? vec3(uShell / max(uBorn, 1e-3)) : uShell * mix(vec3(1., .78, .46), vec3(1.), uBorn) * mix(vec3(1., .91, .74), vec3(1.), uShell / max(uBorn, 1e-3))), 1.); ${OUT} // where the station is dimmed or leaves, its light is warm: gold in front of a cold gray would turn mauve
  if (uFill > 0.) { // what is being added comes in gold: the front is at first the filling of the outline itself and turns white, the parts behind it rise warm out of the dark. Mixed as seen on the screen, so no mauve and no olive on the way
    vec4 a = vec4(${FILL} * uFill * mix(.5, 1.2, smoothstep(12., 44., vP.z)), 1.); a.rgb = toneMapping(a.rgb); a = linearToOutputTexel(a);
    gl_FragColor.rgb = uFlip > 0. && part < 1.5 && !back ? mix(a.rgb, gl_FragColor.rgb, vec3(uBorn, pow(uBorn, .93), uBorn)) : gl_FragColor.rgb * uBorn * mix(vec3(1., .90, .76), vec3(1.), uBorn); } }`,
  };
  const solid = add(geometry({ position: [M.pos, 3], normal: [M.nor, 3], aFlat: [M.flat, 3], aBar: [M.bar, 3], aTag: [M.tag, 4] }), (f) => mat(SOLID, {}, f), 0);

  // ---- glass: the hall behind it is found by following the view: vault, back wall with a gallery, floor
  const P = panes();
  const PANE = {
    vertexShader: /* glsl */ `attribute float aKind; uniform float uFlip; varying vec3 vP, vN; varying float vK; void main() { vP = position; vN = normal; vK = aKind; gl_Position = projectionMatrix * viewMatrix * vec4(position.xy, position.z * uFlip, 1.); }`,
    fragmentShader: /* glsl */ `uniform vec3 uEye, uAu; uniform float uShell, uGlass, uLight, uNight, uFlip, uPix; varying vec3 vP, vN; varying float vK; ${NOISE} ${MIRROR}
const float DEEP = 30.;
float vault(float x) { x = abs(x); return 15.6 - .010243 * x * x + 9.306e-6 * x * x * x; }
vec3 rear(float x, float z, float px) { // gates and shops below, a gallery, a wall of thin wood slats washed with light
  vec3 c; if (z < 5.1) { float bay = floor((x + 3.2) / 6.4), r = hh(vec2(bay, 3.)); c = vec3(1., .74, .46) * (.62 + .30 * r) * (.66 + .34 * smoothstep(0., 4.6, z)); c = mix(c, vec3(.16, .085, .04), .85 * line(every(x + 3.2, 6.4), .22, px)); c = mix(c, vec3(.30, .17, .085), .5 * line(every(x, 1.6), .05, px) * step(z, 3.4)); c = mix(c, vec3(1., .86, .66) * 1.15, line(abs(z - 4.85), .10, px)); }
  else if (z < 6.) c = vec3(.40, .25, .14);
  else { float w = z - 6.; c = vec3(1., .66, .36) * (.30 + .74 * exp(-w / 4.2)); c *= 1. - .30 * line(every(x, .8), .16, px); if (w < 1.15) c = mix(c, vec3(.66, .50, .34), .28 + .5 * line(1.15 - w, .05, px)); }
  return c * (1. - .30 * smoothstep(16., 40., abs(x)));
}
vec3 hall(vec3 p, vec3 d) { // p on the glass, d into the hall; y runs inward
  float way = length(uEye - vP), tb = DEEP / max(d.y, 1e-3), tf = d.z < 0. ? -p.z / d.z : 1e4, t = min(tb, tf); vec3 q = p + d * t, c;
  if (vault(q.x) < q.z) { float a = 0., b = t; for (int i = 0; i < 9; i++) { float m = (a + b) * .5; vec3 s = p + d * m; if (vault(s.x) > s.z) a = m; else b = m; } q = p + d * b; float px = (way + b) * uPix, s = q.x * (1. + q.x * q.x * 6.e-5), g = max(px / max(.12, abs(d.z)), px), y = q.y;
    c = vec3(1., .72, .45) * (.30 + .50 * exp(-q.z / 5.5) + .22 * exp(-y / 7.)); float l = max(line(every(s + y * .5, 3.3), .09, g), max(line(every(s - y * .5, 3.3), .09, g), line(every(y, 3.3), .09, g))); c *= 1. - .42 * l; c += vec3(1., .86, .66) * 1.1 * line(every(s, 11.), .13, g) * step(1., y); c *= mix(1., .72, y / DEEP); }
  else if (tf < tb) { float px = (way + t) * uPix; vec3 r = rear(q.x, max(.1, (DEEP - q.y) / max(d.y, 1e-3) * -d.z), px * 2.); float f = pow(1. - clamp(-d.z, 0., 1.), 4.); c = vec3(.34, .215, .125) * (.75 + .35 * smoothstep(0., DEEP, q.y)); c *= 1. - .16 * max(line(every(q.x, 3.2), .04, px * 1.2), line(every(q.y, 3.2), .04, px * 3.)); c += r * (.10 + .55 * f); }
  else c = rear(q.x, q.z, (way + t) * uPix);
  return c;
}
vec3 floors(vec3 p, vec3 d, float k) { // the ends: rooms on three floors; p.x runs along the glass
  float lo = k < 1.5 ? 0. : k < 2.5 ? 6.2 : 11.7, hi = k < 1.5 ? 5.4 : k < 2.5 ? 10.8 : 16.6, tz = d.z > 0. ? (hi - p.z) / d.z : (lo - p.z) / d.z, tb = 7. / max(d.y, 1e-3), t = min(tz, tb); vec3 q = p + d * t; float px = (length(uEye - vP) + t) * uPix, r = hh(vec2(floor(q.x / 5.2), k)); vec3 c = tb < tz ? vec3(1., .72, .44) * (.40 + .22 * r + .25 * (q.z - lo) / (hi - lo)) : d.z > 0. ? vec3(1., .80, .56) * (.42 + .9 * line(every(q.x, 2.6), .22, px * 2.)) : vec3(.40, .26, .16);
  return c * (1. - .4 * line(every(p.x, 1.3), .05, px)) * (.75 + .3 * r);
}
void main() {
  if (uGlass < .001 || vP.z > uGlass * ${f1(H)}) discard; vec3 n = normalize(vN), v = normalize(vP - uEye); if (dot(n, v) > 0.) { gl_FragColor = vec4(0., 0., 0., 1.); return; }
  vec3 d, p, c; if (vK < .5) { p = vec3(vP.x, 0., vP.z); d = vec3(v.x, abs(v.y), v.z); c = hall(p, d); } else { p = vec3(vP.y, 0., vP.z); d = vec3(v.y, abs(v.x), v.z); c = floors(p, d, vK) * .85; }
  float f = pow(1. - clamp(d.y, 0., 1.), 4.); c = c * uLight * mix(.5, 1., uNight) * (1. - .55 * f) * 1.12 + vec3(.020, .027, .042) * (1. - .7 * uLight) + vec3(.16, .20, .30) * f * .55;
  float top = uGlass * ${f1(H)} - vP.z; c = mix(c, uAu, uGlass < 1. ? exp(-top * 2.6) : 0.);
  gl_FragColor = vec4(mirrored(c, vP) * uShell, 1.); ${OUT} }`,
  };
  add(geometry({ position: [P.pos, 3], normal: [P.nor, 3], aKind: [P.tag, 1] }), (f) => mat(PANE, {}, f), 1);

  // ---- the square: no edge, only the light that falls on it
  const floor = new Mesh(new PlaneGeometry(1400, 1400), mat({ vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }', fragmentShader: /* glsl */ `uniform vec3 uEye; uniform float uLight, uShell, uPix; varying vec2 vP; ${NOISE}
float seg(vec2 p, vec2 a, vec2 b) { vec2 q = p - a, e = b - a; return length(q - e * clamp(dot(q, e) / dot(e, e), 0., 1.)); }
void main() { vec2 p = vP; float away = length((p - vec2(0., 18.)) / vec2(1.25, 1.)), pool = pow(max(0., 1. - away / 120.), 1.8); float hall = min(seg(p, vec2(-34., 1.), vec2(34., 1.)), seg(p, vec2(-34., ${f1(D - 1)}), vec2(34., ${f1(D - 1)}))), foot = min(length((vec2(abs(p.x), abs(p.y - ${f1(D / 2)})) - vec2(57., ${f1(D / 2)})) / vec2(1.4, 1.)), 1e3), ends = abs(abs(p.x) - 62.) + max(0., abs(p.y - ${f1(D / 2)}) - 12.);
  float dist = length(uEye - vec3(p, 0.)), px = dist * uPix, py = px * dist / max(uEye.z, 1.); float joint = max(line(every(p.x, 4.8), .05, px), line(every(p.y + 1.2, 4.8), .05, py)), stone = .90 + .10 * hh(floor((p + vec2(2.4, 3.6)) / 4.8));
  vec3 c = vec3(.0065, .0085, .0135) * pool + (vec3(1., .60, .30) * (.125 * exp(-hall / 13.) + .045 * exp(-foot / 9.) + .05 * exp(-ends / 7.))) * uLight * pow(max(0., 1. - away / 150.), 1.2); c *= stone * (1. - .45 * joint); gl_FragColor = vec4(c * uShell, 1.); ${OUT} }`, blending: AdditiveBlending, transparent: true, depthWrite: false }));
  floor.renderOrder = -10; scene.add(floor);

  // ---- outlines in gold: one closed curve that is the cup at 0 and the left half of the roof at 1, drawn once for each side
  const n = CUP.length / 2, CURVE = (() => {
    const c = [], a = [], b = [], s = [], e = [], o = [], z = [], at = (k) => (k + n) % n, half = (k) => HALF.slice(3 * k, 3 * k + 3).map((v) => v / 100); for (const side of [1, -1]) for (let k = 0; k < n; k++) { const q = at(k + 1), i = at(k - 1), j = at(k + 2); e.push(CUP[2 * i] / 100, CUP[2 * i + 1] / 100, CUP[2 * j] / 100, CUP[2 * j + 1] / 100); o.push(...half(i)); z.push(...half(j)); c.push(CUP[2 * k] / 100, CUP[2 * k + 1] / 100, CUP[2 * q] / 100, CUP[2 * q + 1] / 100); a.push(...half(k)); b.push(...half(q)); s.push(side, k / n); }
    const G = new InstancedBufferGeometry(); G.setAttribute('position', new BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]), 3)); G.setIndex([0, 1, 2, 0, 2, 3]); for (const [k, v, w] of [['aCup', c, 4], ['aA', a, 3], ['aB', b, 3], ['aS', s, 2], ['aCups', e, 4], ['aO', o, 3], ['aZ', z, 3]]) G.setAttribute(k, new InstancedBufferAttribute(new Float32Array(v), w)); G.instanceCount = 2 * n; return G;
  })();
  const OVER = /* glsl */ `uniform vec3 uEye; uniform float uShell; float onRoof(vec3 p) { // 1 where the blue roof is behind this point: gold light would turn purple there
  if (uEye.z < ${f1(H + 0.1)} || p.z > uEye.z - .1) return 0.; vec2 q = uEye.xy + (p.xy - uEye.xy) * (uEye.z - ${f1(H)}) / (uEye.z - p.z); return smoothstep(0., .25, uShell) * smoothstep(-.5, .4, q.y) * (1. - smoothstep(${f1(D + 0.5)}, ${f1(D + 14)}, q.y)) * (1. - smoothstep(79.6, 80.5, abs(q.x))); }`;
  const PLACE = /* glsl */ `uniform float uMorph, uDepth, uGap, uAhead, uApart;
vec3 put(vec2 c, vec3 h, float s) { vec3 p = mix(vec3(c.x, 0., c.y), vec3(h.x, h.y * uDepth, h.z), uMorph); return vec3((p.x - uGap * ${f1(GAP)} * uMorph - uApart) * -s, p.y - uAhead, p.z); }`;
  const wire = (u, glow, soft_ = glow) => new Mesh(CURVE, mat({
    vertexShader: /* glsl */ `attribute vec4 aCup, aCups; attribute vec3 aA, aB, aO, aZ; attribute vec2 aS; uniform vec2 uSize; uniform float uWide; ${PLACE} ${OVER} varying vec3 vL; varying vec2 vS, vC; varying float vO, vZ;
vec2 seen(vec2 c, vec3 h) { vec4 a = projectionMatrix * viewMatrix * vec4(put(c, h, aS.x), 1.); return a.xy / a.w * uSize * .5; } vec2 way(vec2 a, vec2 b) { vec2 e = b - a; float l = length(e); return l > 1e-4 ? e / l : vec2(0.); }
void main() { vec3 P = put(aCup.xy, aA, aS.x), Q = put(aCup.zw, aB, aS.x); vec4 a = projectionMatrix * viewMatrix * vec4(P, 1.), b = projectionMatrix * viewMatrix * vec4(Q, 1.); vO = 1. - onRoof(position.x < .5 ? P : Q); vZ = position.x < .5 ? P.z : Q.z; vec2 p = a.xy / a.w * uSize * .5, q = b.xy / b.w * uSize * .5, e = q - p; float l = length(e); e = l > 1e-4 ? e / l : vec2(1., 0.); float r = uWide * ${glow ? '7.' : '1.'} + 1.5; vec2 o = position.x < .5 ? p - e * r : q + e * r; o += vec2(-e.y, e.x) * position.y * r; vC = vec2(dot(o - p, way(seen(aCups.xy, aO), p) + e), dot(q - o, way(q, seen(aCups.zw, aZ)) + e)); /* two pieces meet on the line that halves their angle: where they overlapped, a faint line had beads */ vL = vec3(position.x < .5 ? -r : l + r, position.y * r, l); vS = aS; vec4 z = position.x < .5 ? a : b; gl_Position = vec4(o / (uSize * .5) * z.w, z.z - 1.6e-4 * z.w, z.w); }`,
    fragmentShader: /* glsl */ `uniform vec3 uAu; uniform float uWide, uShow, uDraw, uTouch, uLegs; varying vec3 vL; varying vec2 vS, vC; varying float vO, vZ; void main() { float show = uShow * mix(smoothstep(${f1(H - 6)}, ${f1(H + 1)}, vZ), 1., uLegs); ${soft_ ? '' : 'if (min(vC.x, vC.y) < 0.) discard; '}if (show < .003 || abs(fract(vS.y + .5) - .5) * 2. > uDraw + .002) discard; float d = length(vec2(vL.x - clamp(vL.x, 0., vL.z), vL.y)); ${glow ? 'float g = exp(-d / (uWide * 1.7)) * (.15 + .5 * uTouch * exp(-abs(fract(vS.y + .5) - .5) * 26.)) * show; g *= 1. - smoothstep(uWide * 5., uWide * 7., d); gl_FragColor = vec4(uAu * g * vO, 1.);' : `float g = (1. - smoothstep(uWide * .5 - .6, uWide * .5 + .6, d)) * show; if (g < .004) discard; gl_FragColor = ${soft_ ? 'vec4(uAu * g * vO, 1.)' : 'vec4(uAu * 1.12, g)'};`} ${OUT} }`,
    transparent: true, depthWrite: false, ...(soft_ ? { blending: CustomBlending, blendEquation: MaxEquation, blendSrc: OneFactor, blendDst: OneFactor } : {}),
  }, u));
  const lines = []; function outline(wide, glow = true) {
    const u = { uMorph: { value: 0 }, uAhead: { value: 0 }, uApart: { value: 0 }, uWide: { value: wide }, uShow: { value: 1 }, uDraw: { value: 1 }, uGap: { value: 0 }, uTouch: { value: 0 }, uLegs: { value: 1 } }, o = { u, wide, meshes: [] };
    for (const g of glow ? [true, false] : [false]) { const m = wire(u, g, g || !glow); m.frustumCulled = false; m.renderOrder = 10 + (g ? 0 : 1); scene.add(m); o.meshes.push(m); } lines.push(o); return o;
  }
  const cups = outline(3), roof = outline(2), between = [0.2, 0.4, 0.6, 0.8].map((m) => Object.assign(outline(1.2, false), { m }));
  // the inside of the curve: a thin veil of gold, cut into triangles again whenever the curve has moved
  const veilG = new BufferGeometry(); veilG.setAttribute('position', new BufferAttribute(new Float32Array(n * 6), 3)); veilG.setIndex(new BufferAttribute(new Uint16Array(n * 6), 1));
  const veil = new Mesh(veilG, mat({ transparent: true, depthWrite: false, blending: CustomBlending, blendEquation: MaxEquation, blendSrc: OneFactor, blendDst: OneFactor, vertexShader: `varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`,
    fragmentShader: `uniform vec3 uAu; uniform float uShow, uFoot; varying vec3 vP; ${OVER} void main() { gl_FragColor = vec4(${FILL} * uShow * (1. - onRoof(vP)) * mix(uFoot, 1.2, smoothstep(mix(20., 12., uFoot * 2.), 44., vP.z)), 1.); ${OUT} }` }, { uShow: { value: 0 }, uFoot: { value: 0.5 } })); veil.frustumCulled = false; veil.renderOrder = 9; scene.add(veil);
  let cut = -1; const flat = Array.from({ length: n }, () => new Vector2());
  function fill(m, depth, gap, ahead, apart) {
    const p = veilG.attributes.position; for (let k = 0; k < n; k++) { const x = lerp(CUP[2 * k], HALF[3 * k], m) / 100 - gap * GAP * m - apart, y = (HALF[3 * k + 1] / 100) * depth * m - ahead, z = lerp(CUP[2 * k + 1], HALF[3 * k + 2], m) / 100; flat[k].set(x, z); p.setXYZ(k, x, y, z); p.setXYZ(n + k, -x, y, z); } p.needsUpdate = true;
    if (cut !== m) { cut = m; const t = ShapeUtils.triangulateShape([...flat], []), i = veilG.index; let q = 0; for (const [a, b, c] of t) { if (q + 6 > i.count) break; i.setX(q++, a); i.setX(q++, b); i.setX(q++, c); i.setX(q++, a + n); i.setX(q++, c + n); i.setX(q++, b + n); } i.needsUpdate = true; veilG.setDrawRange(0, q); }
  }

  // ---- camera
  const st = {}, view = { target: new Vector3(), az: 0, el: 0, dist: 0, fov: 26, fit: 1.6 }, K = new Array(7).fill(0), there = { pos: new Vector3(...RENDER.pos), quat: new Quaternion().setFromRotationMatrix(new Matrix4().lookAt(new Vector3(0, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1))) }, V = new Vector3(), TURN = new Quaternion(), UPWARD = new Vector3(0, 0, 1), MIDDLE = new Vector3(0, D / 2, 0); let off = false;
  const api = {
    stage, state: st, pose: () => [...K], slim: () => camera.aspect < 1.2, look: { cupWide: 3, roofWide: 2, between: 0.2, veil: 0.12 },
    /** draws the place s on the slider. at: a named place of the camera; fly: { from: pose, u }; place: 0..1 on the way to the place of the render, where the gold goes; apart: half the distance of the cups;
     *  touch: 0..1 light where they meet; sway: -1..1, the slow swing of the finished station; fade: 0..1 of the station; bare: 0..1 station dimmed; night: 1 dusk, 0 day; cups: how much of the two cups is there above the finished station, otherwise by the place on the slider */
    frame(dt, s, { at = null, fly = null, place = 0, apart = 0, touch = 0, sway = 0, fade = 1, bare = 0, night = 1, cups: c = null } = {}) {
      state(s, st); c ??= st.cups; const [w, h] = stage.size, ratio = renderer.getPixelRatio(), px = ratio * clamp(w / 1100, 0.62, 1.25), L = api.look, gold = 1 - soft(place * 1.4);
      U.uDepth.value = Math.max(st.depth, 1e-4); U.uGap.value = st.gap; U.uShell.value = st.shell * fade * (1 - 0.86 * bare); U.uBorn.value = st.shell * fade; U.uFill.value = st.shell < 1 ? L.veil : 0; U.uGlass.value = st.glass; U.uLight.value = st.light; U.uLat.value = st.lattice; U.uNight.value = night; U.uSize.value.set(w * ratio, h * ratio);
      const show = st.shell * fade > 0.004; scene.traverse((o) => { if (o === floor || o === solid) o.visible = show; });
      const set = (o, show_, wide, m, ahead, away = 0, depth = st.gap) => { const u = o.u; u.uShow.value = show_; u.uWide.value = wide * px; u.uMorph.value = m; u.uAhead.value = ahead; u.uApart.value = away; u.uGap.value = depth; o.meshes.forEach((q) => { q.visible = show_ > 0.003; }); };
      const story = s < 3.86 && !(c > 0), m = soft(s), v = veil.material.uniforms.uShow, ahead = AHEAD * (story ? 1 - m : 1); // the cups always stand in front of the station, never in it
      if (story) { const dim = gold * (1 - 0.55 * soft(s - 2)); set(cups, dim, lerp(L.cupWide * lerp(1, 0.75, m), L.roofWide, soft(s - 2)), m, ahead, apart); set(roof, 0, 0, 1, 0); between.forEach((o) => set(o, 0, 0, 1, 0)); fill(m, Math.max(st.depth, 1e-4), st.gap, ahead, apart); v.value = show ? 0 : L.veil; }
      else { set(cups, c * gold, L.cupWide, 0, ahead, apart, 0); set(roof, lerp(0.45, 0.72, c) * gold * fade, L.roofWide, 1, 0, 0, 0); between.forEach((o) => set(o, L.between * c * gold * fade * (0.6 + 0.5 * o.m) * (1 + 1.2 * bare), 1.2, o.m, ahead * (1 - o.m), apart * (1 - o.m), 0)); fill(0, 1, 0, ahead, apart); v.value = L.veil * c * gold; }
      veil.visible = v.value > 0.002; veil.material.uniforms.uFoot.value = story ? 0.5 : 0.5 * (1 - fade) ** 2; cups.u.uTouch.value = touch; const legs = story ? 1 : Math.max(bare, soft((0.55 - fade) / 0.55)); cups.u.uLegs.value = legs; between.forEach((o) => { o.u.uLegs.value = legs; }); /* above the finished station the cups end at its roof: their legs would cross the glass hall */ U.uSeam.value = story ? 0 : c * gold;

      pose(s, at, api.slim(), sway, K); if (fly) K.forEach((v, i) => { K[i] = lerp(fly.from[i], v, fly.u); }); const u = stage.user, a0 = K[3] * RAD, e0 = K[4] * RAD; u.el = clamp(u.el, 0.015 - e0, 1.2 - e0);
      const turned = Math.max(soft((1 - Math.cos(u.az)) * 1.6), soft(u.el * 1.2)); // turned away from the chosen view, the whole building stays in the picture
      const mid = Math.max(turned, soft(place * 1.8)); view.target.set(lerp(K[0], 0, mid), lerp(K[1], D / 2, mid), K[2]); view.az = a0; view.el = e0; view.dist = K[5] * (1 + 0.1 * turned + 0.3 * soft((u.el - 0.3) * 1.3)); view.fit = K[6]; stage.look(view, dt);
      if (place > 0) { const near = camera.near, hh = Math.tan((camera.fov * RAD) / 2), ww = hh * camera.aspect, c = crop(camera.aspect), f = RENDER.f, B = [-ww, ww, hh, -hh], G = [(c.u0 - RENDER.cx) / f, (c.u1 - RENDER.cx) / f, (RENDER.cy - c.v0) / f, (RENDER.cy - c.v1) / f].map((v, i) => near * lerp(B[i], v, place)); camera.position.lerp(there.pos, place); camera.quaternion.slerp(there.quat, place); if (sway) { TURN.setFromAxisAngle(UPWARD, SWING.square * RAD * sway * place); camera.position.sub(MIDDLE).applyQuaternion(TURN).add(MIDDLE); camera.quaternion.premultiply(TURN); } camera.projectionMatrix.makePerspective(G[0], G[1], G[2], G[3], near, camera.far, camera.coordinateSystem); camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert(); off = true; } else if (off) { off = false; camera.updateProjectionMatrix(); }
      eye.copy(camera.position); under.copy(eye); under.z *= -1; for (const b of twice) b.visible = show && eye.z > 0; U.uPix.value = (2 / camera.projectionMatrix.elements[5]) / Math.max(1, h * ratio); stage.render();
    },
    project(q) { V.set(...q).project(camera); const [w, h] = stage.size; return { x: (V.x + 1) * 0.5 * w, y: (1 - V.y) * 0.5 * h, z: V.z }; },
    async warm() { const seen = []; scene.traverse((q) => { if (q.isMesh) { seen.push([q, q.visible]); q.visible = true; } }); await renderer.compileAsync(scene, camera); for (const [q, v] of seen) q.visible = v; },
    dispose() { stage.dispose(); },
  };
  return api;
}
