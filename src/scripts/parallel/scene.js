// The bay as a 3D scene: two merged meshes, one for everything solid and one for glass. Every vertex knows its layer, so one draw call moves all
// layers: the shader adds the layer's way, eased per piece. Wood, concrete, tiles and sheet are drawn by a small shader; so is the warm light inside.
import { BufferAttribute, BufferGeometry, Color, CustomBlending, DoubleSide, FramebufferTexture, LineBasicMaterial, LineSegments, Mesh, MeshDepthMaterial, MeshStandardMaterial, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, Scene, ShaderMaterial, Vector2, Vector3 } from 'three';
import { createStage } from '../printcell/stage.js';
import { clamp, lerp, smooth } from '../printcell/pack.js';
import { GROUPS, NAMED } from './groups.js';
import { BY, buildBay, ease, LAYERS, pose, TOTAL } from './parts.js';
export { GROUPS, NAMED };

const RAD = Math.PI / 180, N = LAYERS.length;
const MOVE = /* glsl */ `
attribute vec4 aOff, aLay; uniform vec4 uWay[${N}], uPut[${N}]; uniform float uOwn, uPass;
float soft(float u) { u = pow(clamp(u, 0., 1.), .82); return u * u * u * (u * (6. * u - 15.) + 10.); }
vec3 way(out float see, out float au) { int l = int(aLay.x + .5); vec4 a = uWay[l], b = uPut[l]; au = floor(b.w * .5) / 50.; see = b.w - 2. * floor(b.w * .5); return (a.xyz + aOff.xyz * uOwn) * (1. - soft(a.w - aOff.w)) + b.xyz; }`;
const SURFACE = /* glsl */ `
varying vec3 vP, vM; varying vec4 vTint, vEdge; flat varying vec3 vLay; varying float vSee, vAu; uniform float uDusk, uGlow; uniform vec3 uGold; float rough, metal;
float hh(float n) { return fract(sin(n) * 43758.5453); }
float n3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); float n = dot(i, vec3(1., 57., 113.)); return mix(mix(mix(hh(n), hh(n + 1.), f.x), mix(hh(n + 57.), hh(n + 58.), f.x), f.y), mix(mix(hh(n + 113.), hh(n + 114.), f.x), mix(hh(n + 170.), hh(n + 171.), f.x), f.y), f.z); }
float seam(float x, float pitch, float w, float px) { float f = abs(fract(x / pitch + .5) - .5) * pitch; return clamp((w + px - 2. * f) / (2. * px), 0., 1.) * min(1., 1.4 * w / px); }
vec3 surface() {
  float k = vLay.x, seed = vLay.y, g = vLay.z, px = length(fwidth(vP)) * .6 + 1e-4; vec3 c = vTint.rgb, m = abs(vM), p = vP; rough = .62; metal = 0.;
  if (k < .5) { rough = .46; metal = .42; c *= .94 + .1 * n3(p * vec3(.05, .05, .02) + seed); }
  else if (k < 2.5) { // timber: glued beams (1) and boards of crossed layers (2)
    float n = g > .5 ? 5. : 3., ply = 0., across = 0.; vec3 q = g < .5 ? p : g < 1.5 ? p.yxz : p.zxy, f = g < .5 ? m : g < 1.5 ? m.yxz : m.zxy; rough = .72;
    if (k > 1.5 && m.z < .5) { float t = clamp(vEdge.y / vEdge.w, 0., .999) * n; ply = floor(t); across = mod(ply + (m.x > m.y ? 1. : 0.) + (g > .5 ? 1. : 0.), 2.); c *= mix(1.06, .66, across) * (1. - .5 * seam(t, 1., .16, px / vEdge.w * n)); q = vec3(m.x > m.y ? p.yx : p.xy, p.z); f = vec3(0.); }
    float b = floor(q.y / 4.6 + seed) * step(1.5, k) + seed * 7., lay = floor((q.z + seed) / 3.1), tone = hh(b * 1.7 + ply * 3.1), fine = 1. - smoothstep(.25, 1.4, px);
    float st = n3(vec3(q.x * .035 + tone * 60., q.y * .5 + seed, q.z * .5)), fi = mix(.5, n3(vec3(q.x * .12 + tone * 30., q.yz * 2.6)), fine);
    c *= .74 + .30 * st + .16 * fi + .10 * tone; if (k < 1.5) c *= (.95 + .1 * hh(lay + seed)) * (1. - .22 * seam(q.z + seed, 3.1, .12, px)); else if (m.z > .5) c *= 1. - .3 * seam(q.y + seed * 4.6, 4.6, .14, px);
    c = mix(c, c * vec3(.74, .68, .60) * (.9 + .25 * n3(vec3(q.yz * .9, seed))), smoothstep(.6, .95, f.x)); }
  else if (k < 3.5) { rough = .92; c *= .80 + .28 * n3(p * .045 + seed) + .14 * n3(p * .5); }
  else if (k < 4.5) { rough = .5; vec2 q = vec2(p.x - .23 * (p.y + 15.3), p.y + 15.3); if (m.z > .5) { vec2 i = floor(q / 25.8); c *= (.84 + .22 * hh(i.x * 3.7 + i.y * 11.3)) * (.95 + .1 * n3(p * .16)) * (1. - .55 * max(seam(q.x, 25.8, .7, px), seam(q.y, 25.8, .7, px))); } }
  else if (k < 5.5) { rough = 1.; float w = mix(.5, n3(p * vec3(.35, .35, 1.6)), 1. - smoothstep(.4, 2.2, px)); c *= .78 + .22 * w + .14 * n3(p * .06); }
  else if (k < 6.5) { rough = .4; c *= .9 + .16 * n3(p * .03); c *= 1. - .3 * seam(p.y, 58., .8, px); }
  else if (k < 7.5) { rough = .4; metal = .5; if (m.z > .5) { float r = floor((p.y + 18.) / 16.5); c *= (.90 + .16 * hh(r * 5.3 + floor((p.x + mod(r, 2.) * 26.) / 52.))) * (1. - .5 * max(seam(p.y + 18., 16.5, .6, px), seam(p.x + mod(r, 2.) * 26., 52., .6, px))); } }
  else if (k < 8.5) { rough = .66; float r = floor(p.y / 6.2); if (m.z > .5) c *= (.8 + .3 * hh(r * 2.3 + floor((p.x + hh(r) * 90.) / 74.))) * (.9 + .2 * n3(vec3(p.x * .05, p.y * .8, r))) * (1. - .45 * seam(p.y, 6.2, .22, px)); }
  else if (k < 9.5) { rough = .78; float s = vEdge.y; c *= .82 + .3 * mix(.5, .5 + .5 * sin(p.x * 1.05) * sin((p.y + p.z) * 1.05), 1. - smoothstep(.6, 2.4, px)); }
  else { rough = .8; c *= .92 + .14 * n3(p * .09 + seed); }
  float d = min(min(vEdge.x, vEdge.z - vEdge.x), min(vEdge.y, vEdge.w - vEdge.y)), w = max(.38, px * .9); c *= 1. + .55 * (1. - smoothstep(w * .5, w, d)) * min(1., .75 / px) * step(k, 9.5); // a worn edge catches light
  return c;
}
vec3 lamps(vec3 p, vec3 n) { // four soft lamps under the ceiling of each storey; each lights its own storey only
  float z = p.z < 126.5 ? 57. : p.z < 296.5 ? 262. : 436., e = .055 * smoothstep(-13., 2., p.y) * smoothstep(-34., -8., p.x); for (int i = 0; i < 4; i++) { vec3 l = vec3(45. + 145. * float(i), 124., z) - p; float q = dot(l, l); e += max(0., dot(n, l) / sqrt(q) + .2) / 1.2 / (1. + q / 5200.); }
  float in_ = smoothstep(-75., 10., p.x) * smoothstep(-60., -8., p.y) * smoothstep(-60., 0., p.z); return vec3(1., .69, .41) * e * in_;
}`;
const DUSK = 'mix(vec3(1.), vec3(.17, .19, .225), uDusk)';

// camera: time, point looked at, azimuth, height angle (deg), height of the picture at that point, opening angle (deg), width over height that has to fit
export const track = (keys) => { // monotone cubic through the keys: no overshoot, no kink
  const t = keys.map((k) => k[0]), n = keys.length, d = keys[0].length - 1, H = t.slice(1).map((x, i) => x - t[i]), S = H.map((h, i) => Array.from({ length: d }, (_, c) => (keys[i + 1][c + 1] - keys[i][c + 1]) / h));
  const M = keys.map((_, i) => Array.from({ length: d }, (_, c) => { if (!i || i === n - 1) return 0; const a = S[i - 1][c], b = S[i][c]; if (a * b <= 0) return 0; const w1 = 2 * H[i] + H[i - 1], w2 = H[i] + 2 * H[i - 1]; return (w1 + w2) / (w1 / a + w2 / b); }));
  return (x, out) => { x = clamp(x, t[0], t[n - 1]); let i = 0; while (i < n - 2 && x >= t[i + 1]) i++; const h = H[i], u = (x - t[i]) / h, u2 = u * u, u3 = u2 * u; for (let c = 0; c < d; c++) out[c] = (2 * u3 - 3 * u2 + 1) * keys[i][c + 1] + (u3 - 2 * u2 + u) * h * M[i][c] + (3 * u2 - 2 * u3) * keys[i + 1][c + 1] + (u3 - u2) * h * M[i + 1][c]; return out; };
};
const FIRST = [160, 60, 858, -135, 35.264, Math.log(1880), 1.6, 0.72], LAST = [250, 68, 296, -116, 20, Math.log(985), 14, 0.86], STAIR = [262, 69, 228, -122, 27, Math.log(950), 9, 0.9]; // height of the picture is kept as its logarithm, so that a move closer runs evenly
export const CAM = track([ // the film: in on the stair while the walls and the roof around it are left out, then back for the rest of the bay
  [0, ...FIRST], [0.6, ...FIRST], [5.4, 226, 66, 372, -127, 30.6, Math.log(1330), 5, 0.84], [9.6, 250, 68, 344, -123.6, 28, Math.log(1250), 7.6, 0.88], [11.1, 255, 69, 320, -122.8, 27.5, Math.log(1200), 8.4, 0.89], [12.7, ...STAIR], [14.8, ...STAIR], [18.2, 220, 62, 550, -121.6, 26.8, Math.log(1610), 9.4, 0.9], [25.6, 234, 62, 510, -120.8, 26, Math.log(1500), 10, 0.9], [29.5, 240, 64, 505, -119, 24, Math.log(1385), 11.6, 0.88], [TOTAL, ...LAST],
]);
const WIDE = track([[0, ...FIRST], [1.2, ...FIRST], [15.7, 176, 60, 866, -131.5, 33.5, Math.log(1905), 3, 0.76], [19.4, 212, 60, 560, -128, 31, Math.log(1580), 5.5, 0.9], [25.6, 232, 62, 510, -123, 27, Math.log(1500), 8, 0.9], [29.5, 238, 64, 505, -120.5, 24.4, Math.log(1385), 11, 0.88], [TOTAL, ...LAST]]); // the way back: the whole bay opens, nothing is left out
/** Left out while the ground floor and the stair are built: 1 = the upper half with its walls and the roof, 2 = the walls below. Each is back just before its own step. */
const AROUND = LAYERS.map((l) => (l.up ? 1 : l.group === 'facade' ? 2 : 0)), BACK = [0, 14.5, 16.5], without = (T) => BACK.map((t) => t && smooth((T - 0.5) / 0.9) * (1 - smooth((T - t) / 0.9)));
const MODES = ['whole', ...Object.keys(GROUPS)];

export function createBay(canvas, quality) {
  const stage = createStage(canvas, quality), { scene, camera } = stage, bay = buildBay(), way = new Float32Array(N * 4), put = new Float32Array(N * 4);
  const u = { uWay: { value: way }, uPut: { value: put }, uOwn: { value: 1 }, uDusk: { value: 0 }, uGlow: { value: 0 }, uGold: { value: new Color(0xf0b93a) } };
  const geometry = (b) => { const g = new BufferGeometry(), set = (name, data, n, unit) => g.setAttribute(name, new BufferAttribute(data, n, unit)); set('position', new Float32Array(b.pos), 3); set('normal', new Int8Array(b.nor), 4, true); set('aCol', new Uint8Array(b.col), 4, true); set('aEdge', new Float32Array(b.edge), 4); set('aOff', new Float32Array(b.off), 4); set('aLay', new Uint8Array(b.lay), 4); g.setIndex(new BufferAttribute(b.pos.length / 3 > 65535 ? new Uint32Array(b.idx) : new Uint16Array(b.idx), 1)); return g; };
  const move = (s, pass) => { Object.assign(s.uniforms, u, { uPass: { value: pass } }); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${MOVE}`).replace('#include <project_vertex>', '#include <project_vertex>\nif (uPass < .5 ? see < .999 : uPass < 1.5 ? (see >= .999 || see < .004) : see < .004) gl_Position = vec4(0., 0., 2., 1.);'); };
  function skin(pass, glass, more = {}) { // pass 0: solid layers, 1: layers that have stepped back, 2: both
    const m = new MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, metalness: 0, side: DoubleSide, ...more }); m.customProgramCacheKey = () => `bay-${glass ? 'glass' : 'solid'}`;
    m.onBeforeCompile = (s) => {
      move(s, pass); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aCol, aEdge; varying vec3 vP, vM; varying vec4 vTint, vEdge; flat varying vec3 vLay; varying float vSee, vAu;').replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat see, au; transformed += way(see, au); vP = position; vM = normal; vTint = vec4(pow(aCol.rgb, vec3(2.2)), aCol.a); vEdge = aEdge; vLay = aLay.yzw; vSee = see; vAu = au;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${SURFACE}`);
      if (glass) s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb = vTint.rgb * .25;').replace('#include <opaque_fragment>', `float seen = vSee * vSee, den = vTint.a * mix(1., .27, uDusk); vec3 inside = vec3(.5, .62, .42) * .012 * uGlow, body = mix(vTint.rgb * mix(1.15, .5, uDusk) + inside * step(.6, vTint.a), uGold * .62, vAu); float reach = mix(den, .9, vAu);
        gl_FragColor = vec4((outgoingLight * ${DUSK} * mix(.9, .28, uDusk * vLay.x) + body * reach) * seen, reach * seen);`);
      else s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb = surface();').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rough;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metal;')
        .replace('#include <opaque_fragment>', `vec3 face = normalize(vM) * (gl_FrontFacing ? 1. : -1.); outgoingLight = outgoingLight * ${DUSK} * mix(1., vTint.a * 2.55, uDusk) + diffuseColor.rgb * lamps(vP, face) * uGlow * 2.5; outgoingLight = mix(outgoingLight, uGold * (.62 + .30 * face.z - .20 * face.y - .04 * face.x), vAu * .94); diffuseColor.a = vSee;\n#include <opaque_fragment>`);
    };
    return m;
  }
  const solid = geometry(bay.solid), clear = geometry(bay.clear), add = (g, m, order) => { const o = new Mesh(g, m); o.frustumCulled = false; o.renderOrder = order; scene.add(o); return o; };
  const body = add(solid, skin(0, false), 0); body.castShadow = body.receiveShadow = true; body.customDepthMaterial = new MeshDepthMaterial({ side: DoubleSide }); body.customDepthMaterial.customProgramCacheKey = () => 'bay-depth'; body.customDepthMaterial.onBeforeCompile = (s) => { move(s, 0); s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat see, au; transformed += way(see, au);'); };
  const panes = add(clear, skin(2, true, { transparent: true, depthWrite: false, roughness: 0.08, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor }), 2);
  const veil = add(solid, skin(1, false, { colorWrite: false, transparent: true }), 3), pale = add(solid, skin(1, false, { transparent: true, depthWrite: false }), 4); pale.receiveShadow = false; // layers that step back: depth first, so that only their outside shows
  const zig = breaks(); scene.add(zig);

  const lights = []; scene.traverse((o) => { if (o.isDirectionalLight) lights.push(o); }); const key = lights.find((l) => l.castShadow), rim = lights.find((l) => !l.castShadow); key.shadow.bias = -0.0008; key.shadow.normalBias = 1.2; key.shadow.radius = 2; key.intensity = 3.1; rim.intensity = 2.1; rim.position.set(-1500, 500, 700);
  const K = new Array(8).fill(0), Q = new Array(8).fill(0), at = new Vector3(), view = { target: new Vector3(), az: 0, el: 0, dist: 0, fov: 30, fit: 1 }, p3 = {}, weight = Object.fromEntries(MODES.map((m) => [m, m === 'whole' ? 1 : 0])), V = new Vector3(), open = Object.fromEntries(Object.entries(GROUPS).map(([g, { by }]) => { const keys = Object.keys(by).sort((a, b) => Math.hypot(...by[a]) - Math.hypot(...by[b])); return [g, Object.fromEntries(keys.map((k, i) => [k, i / keys.length]))]; }));
  const part = (g, k, a) => ease(clamp(a * 1.5 - 0.5 * (1 - open[g][k]))); // the outer layers of a group set off first
  let gold = 0, goldBy = new Float32Array(N);
  const NONE = [0, 0, 0], away = (g, l) => (g === 'stair' && (l.group === 'facade' || l.group === 'roof') ? 0 : 0.085); // what the stair does not need
  /** state: { T, apart, w: weights of the modes, gold: number of the part that is touched } */
  function layers(T, apart, w, dt, num, look = w, out = NONE) { // look: which groups are seen in full; the others step back. out: how far the parts around the stair are left out
    const own = w.whole; u.uOwn.value = own;
    LAYERS.forEach((l, i) => {
      pose(l, T, p3); const j = i * 4; way[j] = p3.x * own; way[j + 1] = p3.y * own; way[j + 2] = p3.z * own; way[j + 3] = p3.q; let x = p3.side * own, y = 0, z = p3.up * own, see = (look.whole ?? 0) * (1 - out[AROUND[i]]);
      for (const g in GROUPS) { const k = w[g], by = GROUPS[g].by[l.key]; if (look[g]) see += look[g] * (by ? 1 : away(g, l)); if (!k || !by) continue; const s = part(g, l.key, apart) * k; x += by[0] * s; y += by[1] * s; z += by[2] * s; }
      goldBy[i] = clamp(goldBy[i] + clamp((l.num === num ? 1 : 0) - goldBy[i], -dt * 6, dt * 9)); put[j] = x; put[j + 1] = y; put[j + 2] = z; put[j + 3] = (see > 0.9985 ? 1 : see) + 2 * Math.round(goldBy[i] * 50);
    });
  }
  let copy = null; const { renderer } = stage, size = new Vector2(), over = new Scene(), sheet = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({ uniforms: { map: { value: null }, k: { value: 0 } }, vertexShader: 'varying vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'uniform sampler2D map; uniform float k; varying vec2 v; void main() { gl_FragColor = vec4(texture2D(map, v).rgb, k); }', transparent: true, depthTest: false, depthWrite: false })); sheet.frustumCulled = false; over.add(sheet);
  function keep() { renderer.getDrawingBufferSize(size); if (!copy || copy.image.width !== size.x || copy.image.height !== size.y) { copy?.dispose(); copy = sheet.material.uniforms.map.value = new FramebufferTexture(size.x, size.y); } renderer.copyFramebufferToTexture(copy); }
  const K2 = new Array(8).fill(0), camera_ = (mode, T, out, near) => { if (mode === 'whole') { CAM(T, out); if (near < 1) { WIDE(T, K2); out.forEach((v, i) => { out[i] = lerp(K2[i], v, near); }); } } else { const { cam, thin } = GROUPS[mode], small = stage.size[0] < 520; cam.forEach((v, i) => { out[i] = small && i < 3 ? thin[i] : small && i === 5 ? thin[3] : v; }); } return out; };
  return {
    stage, total: TOTAL, weight,
    pose: () => [...K],
    /** fly: { from: pose, w0: weights at the start, u } while the camera is on its way to another view; near: 1 = the film with its close look at the stair, 0 = the whole bay all the time */
    frame(dt, { T, apart, mode, w = weight, fly = null, gold: num = 0, near = 1 }) {
      const out = without(T).map((v) => { const o = v * near; return o < 0.002 ? 0 : o > 0.998 ? 1 : o; }), half = !fly && w.whole > 0.999 ? out.find((o) => o > 0 && o < 1) : undefined, two = fly && (out.some(Boolean) || (mode !== 'whole' && fly.w0.whole < 0.999)); layers(T, apart, w, dt, num, two ? { [mode]: 1 } : w, half ? out.map(Math.ceil) : out); camera_(mode, T, K, near); if (fly) K.forEach((v, i) => { K[i] = lerp(fly.from[i], v, fly.u); }); // from group to group, and wherever parts are left out in the film: both pictures are drawn and faded into each other, so that nothing pops
      const all = 1 - w.whole; u.uDusk.value = smooth((T - 22.7) / 8) * w.whole; u.uGlow.value = smooth((T - 24.2) / 7) * w.whole; veil.visible = pale.visible = all > 0.0005; zig.material.opacity = 0.5 * w.whole * (1 - Math.max(smooth((T - 12.7) / 3), near * smooth((T - 0.5) / 0.9))); zig.visible = zig.material.opacity > 0.004;
      view.target.set(K[0], K[1], K[2]); view.az = K[3] * RAD; view.el = K[4] * RAD; view.fov = K[6]; view.dist = Math.exp(K[5]) / (2 * Math.tan((K[6] * RAD) / 2)); view.fit = K[7];
      const far = (view.dist * Math.max(1, view.fit / camera.aspect)) / stage.user.zoom; camera.near = Math.max(40, far - 2600); camera.far = far + 2600; at.copy(view.target); const r = Math.min(1500, Math.exp(K[5]) * 0.72 * Math.max(1, view.fit / camera.aspect)); stage.light(at, r); scene.environmentRotation.set(0, 0, (view.az + stage.user.az + 118 * RAD) * 0.8);
      stage.look(view, dt); camera.updateProjectionMatrix(); camera.updateMatrixWorld(); stage.render();
      if (two || half) { keep(); layers(T, apart, w, 0, num, two ? fly.w0 : w, two ? out : out.map(Math.floor)); stage.render(); sheet.material.uniforms.k.value = two ? fly.u : half; renderer.autoClear = false; renderer.render(over, camera); renderer.autoClear = true; }
    },
    /** Place on the screen of a point given in the closed bay, on one layer. */
    project(k, q) { const j = BY[k].i * 4, f = 1 - ease(way[j + 3]); V.set(q[0] + way[j] * f + put[j], q[1] + way[j + 1] * f + put[j + 1], q[2] + way[j + 2] * f + put[j + 2]).project(camera); const [w, h] = stage.size; return { x: (V.x + 1) * 0.5 * w, y: (1 - V.y) * 0.5 * h }; },
    /** Which part lies under a point of the screen? Boxes first, then the triangles of the pieces whose box is hit. */
    pick(x, y) {
      const [w, h] = stage.size; V.set((x / w) * 2 - 1, 1 - (y / h) * 2, -1).unproject(camera); const o = V.toArray(); V.set((x / w) * 2 - 1, 1 - (y / h) * 2, 1).unproject(camera); const d = V.toArray().map((v, i) => v - o[i]); let best = 2, hit = null;
      for (const p of bay.pieces) {
        const j = p.layer * 4, see = put[j + 3] % 2; if (see < 0.9) continue; const f = 1 - ease(way[j + 3] - p.delay), e = [0, 1, 2].map((k) => o[k] - (way[j + k] + p.off[k] * u.uOwn.value) * f - put[j + k]); let a = 0, b = best; for (let k = 0; k < 3 && a < b; k++) { const v = d[k] || 1e-9, s = (p.lo[k] - 0.4 - e[k]) / v, t = (p.hi[k] + 0.4 - e[k]) / v; a = Math.max(a, Math.min(s, t)); b = Math.min(b, Math.max(s, t)); } if (a >= b) continue;
        const { pos, idx } = p.glass ? bay.clear : bay.solid; for (let i = p.from; i < p.to; i += 3) { const t = shot(e, d, pos, idx[i] * 3, idx[i + 1] * 3, idx[i + 2] * 3); if (t > 0 && t < best) { best = t; hit = p; } }
      }
      return hit && LAYERS[hit.layer];
    },
    /** A place on the screen where the part can be seen, near the middle of all such places. */
    find(num) {
      const own = bay.pieces.filter((p) => LAYERS[p.layer].num === num), n = Math.ceil(own.length / 40), hits = [];
      own.forEach((p, i) => { if (i % n) return; const { pos, idx } = p.glass ? bay.clear : bay.solid, step = 3 * Math.ceil((p.to - p.from) / 36); for (let t = p.from; t < p.to; t += step) { const s = this.project(LAYERS[p.layer].key, [0, 1, 2].map((k) => (pos[idx[t] * 3 + k] + pos[idx[t + 1] * 3 + k] + pos[idx[t + 2] * 3 + k]) / 3)); if (this.pick(s.x, s.y)?.num === num) hits.push(s); } });
      const x = hits.reduce((a, s) => a + s.x, 0) / hits.length, y = hits.reduce((a, s) => a + s.y, 0) / hits.length, d = (s) => Math.hypot(s.x - x, s.y - y); return hits.length ? hits.reduce((a, s) => (d(s) < d(a) ? s : a)) : null;
    },
    async warm() { veil.visible = pale.visible = zig.visible = true; await renderer.compileAsync(scene, camera); await renderer.compileAsync(over, camera); },
    dispose() { copy?.dispose(); sheet.geometry.dispose(); [sheet, body, panes, veil, pale, zig].forEach((o) => o.material.dispose()); body.customDepthMaterial.dispose(); stage.dispose(); },
  };
}

function shot(o, d, p, a, b, c) { // ray against one triangle
  const e1 = [p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]], e2 = [p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]], h = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]], det = e1[0] * h[0] + e1[1] * h[1] + e1[2] * h[2]; if (Math.abs(det) < 1e-9) return -1;
  const s = [o[0] - p[a], o[1] - p[a + 1], o[2] - p[a + 2]], u = (s[0] * h[0] + s[1] * h[1] + s[2] * h[2]) / det; if (u < 0 || u > 1) return -1; const q = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]], v = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) / det; if (v < 0 || u + v > 1) return -1; return (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) / det;
}

/** The two break lines of the drawing: between them it leaves floors out. Drawn on the planes they cut, shown while the bay is apart. */
function breaks() {
  const p = [], C = 0.8660254, at = ([x, y], v, y0) => { const X = (x - 640) / C + v; return [X, v, 2072.1 - (X + v) / 2 - y + y0]; }, run = (list, v = 0) => { for (let i = 0; i < list.length - 1; i++) p.push(...at(list[i], v, 0), ...at(list[i + 1], v, 0)); };
  run([[640, 1158], [838, 1044], [853, 1004], [880, 1050], [894, 1010], [1190, 839]]); run([[640, 1211], [840, 1096], [853, 1057], [880, 1103], [894, 1063], [1190, 892]]); run([[640, 1522], [837, 1415], [853, 1368], [880, 1415], [895, 1375], [1190, 1210]]); run([[640, 1577], [837, 1468], [853, 1421], [880, 1468], [895, 1428], [1190, 1263]]);
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); const l = new LineSegments(g, new LineBasicMaterial({ color: 0x8a8f94, transparent: true, opacity: 0.5, depthWrite: false })); l.frustumCulled = false; l.renderOrder = 1; return l;
}
