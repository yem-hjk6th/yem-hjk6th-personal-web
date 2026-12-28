// The building as a 3D scene: the plain volumes of the opening (massing.js), one merged mesh for all timber, one for the metal of the facade and one for its glass
// (build.js, skin.js). The facade and the corner that is pulled out (corner.js) join the same scene later, shortly before the film needs them.
import { BufferGeometry, FramebufferTexture, Mesh, PlaneGeometry, Scene, ShaderMaterial, Vector2, Vector3, Vector4 } from 'three';
import { openStage } from '../printcell/stage.js';
import { clamp, lerp, smooth } from '../printcell/pack.js';
import { around, BAR, BY, carry, CUT, FT, LAYERS, layBuilding, OUT, OWN, PLACE, shown, UNDER } from './building.js';
import { SHAFTS } from './building-model.js';
import { createMassing } from './massing.js';
import { createSkin } from './skin.js';
import { letters, sign } from './words.js';
import { inSlices, rest } from '../slices.js';
import { CORE, CORNER, DUSK, GOES, STEPS, TOTAL, TURN } from './steps.js';
import { track } from './track.js';

const RAD = Math.PI / 180, N = LAYERS.length, FADE = 0.3;
const VOLUMES = [...UNDER, [[-41.4, -75], [48.2, -75], [43.5, -43.6], [-45.4, -43.6]], [[-31, -31.3], [39.9, -31.2], [29.6, 35.4], [-15.2, 35.4]], [[-10.6, 55], [49.6, 54.7], [42.1, 99.9], [0.6, 99.9]]]; // the three volumes below the mixing bar, then above it
const list = (name, L) => `const vec2 ${name}[${L.length}] = vec2[${L.length}](${L.map(([x, y]) => `vec2(${(x * FT).toFixed(1)}, ${(y * FT).toFixed(1)})`).join(', ')});`;
const LAMPS = /* glsl */ `
uniform float uShade; float bar_; // bar_: how far inside the mixing bar the point lies
${list('PLAN', BAR)}
${list('BLOCK', VOLUMES.flat())}
float within(vec2 p) { // how far inside the outline of the mixing bar (0: outside)
  float d = 1e9; bool in_ = false; for (int i = 0, j = ${BAR.length - 1}; i < ${BAR.length}; j = i++) { vec2 a = PLAN[i], e = PLAN[j] - a, w = p - a, q = w - e * clamp(dot(w, e) / dot(e, e), 0., 1.); d = min(d, dot(q, q)); if ((a.y > p.y) != (PLAN[j].y > p.y) && p.x < e.x * (p.y - a.y) / (abs(e.y) < .01 ? .01 : e.y) + a.x) in_ = !in_; } return in_ ? sqrt(d) : 0.;
}
float block_(vec2 p, int o) { float best = 0.; for (int k = 0; k < 3; k++) { float d = 1e9; for (int i = 0; i < 4; i++) { vec2 a = BLOCK[o + k * 4 + i], e = BLOCK[o + k * 4 + (i + 1) % 4] - a, w = p - a; d = min(d, (e.x * w.y - e.y * w.x) / length(e)); } best = max(best, d); } return best; }
float deep(vec3 p) { return uShade < .002 ? 0. : smoothstep(0., 190., bar_) * (1. - smoothstep(540., 600., p.z)); } // little daylight reaches a point far inside, under the floors
vec3 lamps(vec3 p, vec3 n) { // warm light on every floor inside the walls, from the ground up; what is left of it falls on the edges of the panels around the panes
  if (uGlow + uBar < .002) return vec3(0.); float z = p.z / ${FT}, on = uGlow * smoothstep(0., 1., uGlow * 2. - z / 96.); vec3 warm = vec3(1., .69, .41) * on;
  if (uBar > .002) return vLay.x > .5 && z > 28.1 && z < 57.6 ? vec3(1., .66, .33) * uBar * smoothstep(0., 24., bar_) * (.05 + .05 * abs(n.z)) : vec3(0.);
  if (vLay.x < .5) return warm * .05 * pow(vEdge.y / vEdge.w, 2.); if (vLay.x > 13.5 || (vLay.x > 2.5 && vLay.x < 10.5)) return vec3(0.);
  vec2 g = fract(p.xy / 148.) - .5; return warm * (.05 + .13 * max(n.z, 0.)) * (1.3 - 1.6 * dot(g, g)) * smoothstep(0., 24., z > 27.4 && z < 57.6 ? bar_ : block_(p.xy, z < 40. ? 0 : 12));
}`;
// CLT: panels of slightly different tone, in them the boards with their grain, joints and knots; a wall has them upright (11), with five layers at a cut edge, a floor lying, with three layers at its edge (12)
const PLACES = /* glsl */ `
  own = k > 10.5; bar_ = uShade < .002 && uGlow < .002 ? 0. : within(p.xy); vec2 s = k > 11.5 ? p.xy : m.x > m.y ? p.yz : p.xz; float board = floor(s.x / 6.4 + seed);
  if (k > 13.5) A = p * vec3(.05, .05, .02) + seed; else if (k > 12.5) A = p * .02; else if (own) { A = vec3(s.x * 1.1, s.y * .024, seed + board); B = vec3(s.x * .17 + board * 2.7, s.y * .012, seed); }`;
const BOARDS = /* glsl */ `
  c *= 1. - .62 * uShade * deep(p);
  if (k > 13.5) { rough = .46; metal = .42; c *= (.94 + .1 * na) * (vEdge.z < 60. ? 1. : 1. - .35 * seam(vEdge.x, 42.4, .7, px)); }
  else if (k > 12.5) { rough = .9; c *= .94 + .1 * na; }
  else if (own) {
    rough = .78; bool lying = m.z > .5; float r = floor(s.x / 42. + seed), near = 1. - smoothstep(1.2, 3.2, px), thin = lying ? vEdge.w : vEdge.z, t = lying ? vEdge.y / vEdge.w : vEdge.x / vEdge.z;
    c *= .92 + .09 * hh(r * 1.7 + seed) + near * (.11 * (hh(board * 2.3 + r) - .5) + .16 * (na - .5)) + .1 * (nb - .5);
    if (k < 11.5 && thin < 13.) c *= mix(1.05, .7, mod(floor(t * 5.), 2.)) * (1. - .3 * seam(t * 5., 1., .12, px * 5. / thin)); // the cut edge of a wall
    else if (k < 11.5 || lying) {
      float a = fract(s.x / 6.4 + seed), v = s.y / 41. + hh(board * 3.3 + r), h = hh(board * 5.1 + floor(v) * 9.7 + seed); c *= (1. - .2 * seam(s.x + seed * 42., 42., .5, px)) * (1. - .16 * near * seam(s.x + seed * 6.4, 6.4, .14, px));
      if (near > 0. && h > .74) c *= 1. - .42 * near * smoothstep(1.05, .3, length(vec2((a - .3 - .4 * fract(h * 57.)) * 6.4, (fract(v) - .5) * 24.))); // a knot
    } else { t = vEdge.y / vEdge.w; c *= mix(1.05, .68, step(.34, t) * step(t, .66)); }
    float d = min(min(vEdge.x, vEdge.z - vEdge.x), min(vEdge.y, vEdge.w - vEdge.y)), e = max(.38, px * .9); c *= 1. + .5 * (1. - smoothstep(e * .5, e, d)) * min(1., .9 / px);
  }`;

// the well of the egress stair, for the shade in its corners: a surface is darker where another one stands against it
const SIDES = SHAFTS[OWN].i.map((p, i, L) => { const q = L[(i + 1) % 4], l = Math.hypot(q[0] - p[0], q[1] - p[1]), n = [(p[1] - q[1]) / l, (q[0] - p[0]) / l], s = n[0] * (29 - p[0]) + n[1] * (-49 - p[1]) > 0 ? 1 : -1; return [n[0] * s, n[1] * s, (n[0] * p[0] + n[1] * p[1]) * s * FT]; }), CREASE = /* glsl */ `
uniform vec4 uStand; const vec3 SIDE[4] = vec3[4](${SIDES.map((v) => `vec3(${v.map((x) => x.toFixed(4)).join(', ')})`).join(', ')});
vec3 crease(vec3 p, vec3 n) { float a = 1., in_ = 1e3; for (int i = 0; i < 4; i++) { float d = dot(SIDE[i].xy, p.xy) - SIDE[i].z; in_ = min(in_, d); a *= 1. - .4 * uStand[i] * (1. - abs(dot(n.xy, SIDE[i].xy))) * exp(-max(d, 0.) / 15.); } a *= 1. - .4 * (1. - abs(n.z)) * exp(-max(p.z, 0.) / 15.); return in_ < -1.5 ? vec3(1.) : pow(vec3(a), vec3(.9, 1.05, 1.2)); }
`;

// camera: time, point looked at (scene units), azimuth, height angle (deg), height of the picture there (logarithm), opening angle, width over height that has to fit
const feet = (...p) => p.map((v) => v * FT), bay = (x, y, z) => [x + (PLACE[0] + OUT[0]) * FT, y + (PLACE[1] + OUT[1]) * FT, z]; // bay: a point of the corner where it stands outside, in units of the drawing
const { corner: C, egress: E } = STEPS, ln = Math.log, WELL = feet(29, -49, 7.5), BAY = [...bay(424, 72, 436), -125, 30, ln(1345), 8, 0.95], TOP = [...bay(295, 67, 1150), -125, 31, ln(850), 8, 0.95], CAM = track([
  [0, ...feet(-38, 13.5, 11), -141, 38, ln(3150), 14, 1], [1.1, ...feet(-16, 9, 23), -141, 37, ln(3050), 14, 1], [2.6, ...feet(-26, 13.5, 14.4), -141, 37, ln(2950), 14, 1], [3.9, ...feet(-26, 13.5, 14.4), -141, 37, ln(2950), 14, 1], [TURN[0] + 0.2, ...feet(-3, 10, 28), -138, 36, ln(2660), 14, 1], [C, ...feet(9, 6.5, 35), -132, 34, ln(2300), 14, 1.04],
  [CORNER.walls[0], ...BAY], [CORNER.slides[0], ...BAY], [CORNER.slides[0] + 0.1, ...bay(350, 71, 805), -125, 30.6, ln(1050), 8, 0.95], [CORNER.roof[0], ...TOP], [E, ...TOP], // the whole bay, still, while the units come; up to the roof
  [E + 0.8, ...feet(-14, -40, 36), -116, 25, ln(1720), 12, 1], [E + 1.15, ...feet(-12, -41, 35), -115, 25.3, ln(1660), 12, 1], [E + 2, ...WELL, -106, 31, ln(345), 14, 1], [DUSK, ...WELL, -105, 31, ln(340), 14, 1], [DUSK + 1, ...feet(19, 7, 37), -114, 21, ln(1930), 14, 1.07], [TOTAL, ...feet(19, 7, 37), -115, 21, ln(1930), 14, 1.07],
]);
const NEARER = [...feet(36, -13.5, 4), 0, 0, -0.274], NEAR_TILL = 1.1; // a small picture begins nearer to the pads, so that their words can be read, and steps back as they rise
/** What the picture holds: 0 = the whole building, 1 = the corner beside the building that lacks it. Between the two both pictures are drawn and faded into each other. */
const LOOKS = [[CORNER.shows, 1], [CORNER.back, 0]], looks = (t) => { let now = 0; for (const [[at, d], to] of LOOKS) { const u = (t - at) / d; if (u <= 0) break; if (u < 1) return [now, to, smooth(u)]; now = to; } return [now, now, 0]; };

export async function createParallel(canvas, quality) {
  const frame = await inSlices(layBuilding()), stage = await openStage(canvas, quality), { scene, camera, renderer } = stage; await rest(); const mass = await createMassing(renderer); scene.add(mass.group); await rest();
  const kit = createSkin({ n: N, lamps: LAMPS, places: PLACES, extra: BOARDS, fade: FADE, at: feet(...CUT), cut: true }), { u, way, put, geometry, skin, glass, depth } = kit, made = []; u.uShade = { value: 0 };
  const solid = geometry(frame.solid), add = (g, m, order) => { const o = new Mesh(g, m); o.frustumCulled = false; o.renderOrder = order; scene.add(o); return o; };
  const base = skin(0, false, { colorWrite: false }), full = skin(0, false, { depthWrite: false }), first = skin(1, false, { colorWrite: false, transparent: true }), thin = skin(1, false, { transparent: true, depthWrite: false }), cast = depth(), coatOf = (g, order) => { const m = add(g, full, 2); m.castShadow = m.receiveShadow = true; m.customDepthMaterial = cast; m.add(add(g, base, 1)); return [m, add(g, first, order), add(g, thin, order + 1)]; };
  const timber = coatOf(solid, 3); let coat = null, panes = null, shell = null, corner = null; // each: the solid pieces, then the pieces on their way into view and the layers that step back; first the timber, then the metal over it
  // `base` and `first` draw the depth alone, so that the surface, which costs far more, is drawn once per pixel
  // what stands free: its pieces once more, in front of everything else, with a depth of their own and in full light; first the core, then the stairs over it, so that a step on its way in lets the wall behind it through
  const free = new Float32Array(N), stand = { value: new Vector4(1, 1, 1, 1) }, SET = 'texelFetch(uMove, ivec2(l, 0), 0).w - aOff.w', ahead = (more) => { const m = skin(2, false, { transparent: true, ...more }), was = m.onBeforeCompile; m.customProgramCacheKey = () => `parallel-free-${more.colorWrite ?? true}`; m.onBeforeCompile = (s) => { was(s); Object.assign(s.uniforms, { uFree: { value: free }, uShade: { value: 0 }, uDusk: { value: 0 }, uStand: stand });
    if (more.colorWrite !== false) s.fragmentShader = s.fragmentShader.replace('vec3 surface() {', `${CREASE}\nvec3 surface() {`).replace('diffuseColor.rgb = surface();', 'diffuseColor.rgb = surface() * crease(vP, normalize(vM) * (gl_FrontFacing ? 1. : -1.));');
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nuniform float uFree[${N}];`).replace(/if \(uPass[^;]*;/, `{ int l = int(aLay.x + .5); float f = uFree[l]; vAu = 0.; vSee = f * smoothstep(0., uFade, ${SET}); if (vSee < .004) gl_Position = vec4(0., 0., 2., 1.); else gl_Position.z = gl_Position.z * .28 - .7 * gl_Position.w; }`); }; return m; };
  const only = (test) => { const g = new BufferGeometry(); for (const [k, a] of Object.entries(solid.attributes)) g.setAttribute(k, a); g.setIndex(frame.pieces.flatMap((p) => (test(LAYERS[p.layer]) ? [...solid.index.array.subarray(p.from, p.to)] : []))); return g; }, both = [ahead({ colorWrite: false }), ahead({ depthWrite: false })];
  const front = [(l) => l.core, (l) => l.stair].flatMap((test, k) => { const g = only(test); return both.map((m, i) => Object.assign(add(g, m, 9 + 2 * k + i), { receiveShadow: true })); }), WALLS = SHAFTS[OWN].o.map((p, i, L) => { const q = L[(i + 1) % 4], l = Math.hypot(q[0] - p[0], q[1] - p[1]); return [(q[1] - p[1]) / l, (p[0] - q[0]) / l]; }); // outward normals of the four walls of the core
  { // the stair throws its shadow on the walls and the floor of its well; nothing else does
    const m = front[3].customDepthMaterial = depth(), was = m.onBeforeCompile; m.customProgramCacheKey = () => 'parallel-free-depth'; m.onBeforeCompile = (s) => { was(s); s.uniforms.uFree = { value: free }; s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nuniform float uFree[${N}];`).replace('vThin = see;', `{ int l = int(aLay.x + .5); vThin = uFree[l] * smoothstep(0., uFade, ${SET}); }`).replace(/if \(uPass[^;]*;/, 'if (vThin < .004) gl_Position = vec4(0., 0., 2., 1.);'); };
  }
  const SAYS = ['Into the wall,', 'up the stair.'], ink = await letters(SAYS, renderer.capabilities.getMaxAnisotropy()), says = SAYS.map((w) => { const o = sign(ink, w, 0x2b1f16, true); scene.add(o); return o; }), RISE = 27 * RAD; // they lie on the wall behind the stair, the second one climbs with it
  says[0].lies(feet(18.6, -43.36, 18.6), [1, 0, 0], [0, 0, 1], 2.6 * FT); says[1].lies(feet(24.9, -43.36, 8.9), [Math.cos(RISE), 0, Math.sin(RISE)], [-Math.sin(RISE), 0, Math.cos(RISE)], 2 * FT);
  const lights = []; scene.traverse((o) => { if (o.isDirectionalLight) lights.push(o); }); const key = lights.find((l) => l.castShadow), rim = lights.find((l) => !l.castShadow); key.shadow.bias = -0.0009; key.shadow.radius = 3; key.intensity = 3.1; rim.intensity = 2.1; rim.position.set(-1500, 500, 700);
  const K = new Array(8).fill(0), at = new Vector3(), V = new Vector3(), off = [0, 0, 0], view = { target: new Vector3(), az: 0, el: 0, dist: 0, fov: 14, fit: 1.1 }, now = {}, show = (list, on) => list?.forEach((m) => { m.visible = on; });
  function layers(T) { LAYERS.forEach((l, i) => { const j = i * 4; way[j] = way[j + 1] = 0; way[j + 2] = l.fall; way[j + 3] = l.still ? 99 : T / l.travel; shown(l, T, now); if (l.way) carry(l, T, off); for (let k = 0; k < 3; k++) put[j + k] = l.way ? off[k] : 0; put[j + 3] = now.see > 0.9985 ? 1 : now.see; free[i] = now.free; if (l.shell) clad = now.see > 0.004; }); kit.sync(); }
  const turnTo = () => { view.target.set(K[0], K[1], K[2]); view.az = K[3] * RAD; view.el = K[4] * RAD; view.fov = K[6]; view.dist = (Math.exp(K[5]) / (2 * Math.tan((K[6] * RAD) / 2))) * (1 + 0.09 * Math.min(1, Math.hypot(stage.user.az, stage.user.el) / 0.6)); view.fit = K[7]; }; // turned by the reader: a step back, so that no corner leaves the picture
  let copy = null, job = null, clad = false; const size = new Vector2(), over = new Scene(), sheet = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({ uniforms: { map: { value: null }, k: { value: 0 } }, vertexShader: 'varying vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'uniform sampler2D map; uniform float k; varying vec2 v; void main() { gl_FragColor = vec4(texture2D(map, v).rgb, k); }', transparent: true, depthTest: false, depthWrite: false })); sheet.frustumCulled = false; over.add(sheet);
  function keep() { renderer.getDrawingBufferSize(size); if (!copy || copy.image.width !== size.x || copy.image.height !== size.y) { copy?.dispose(); copy = sheet.material.uniforms.map.value = new FramebufferTexture(size.x, size.y); } renderer.copyFramebufferToTexture(copy); }
  /** One picture of the film: 0 or 1 (LOOKS). */
  function picture(look, dt, T, extra) {
    const seen = extra.mode === 'film' && T > TURN[0] && around(T) > 0.004, whole = around(T) > 0.9985; u.uCut.value = look ? 1 : 0; if (corner) { corner.group.visible = look > 0; if (look) corner.set(dt, { t: T, bar: u.uBar.value, ...extra }); }
    timber[0].visible = seen; show(timber.slice(1), seen && !whole); if (coat) { coat[0].visible = panes.visible = seen && clad; show(coat.slice(1), coat[0].visible && (T < shell.last || !whole)); } stage.render();
  }
  function blend(k) { sheet.material.uniforms.k.value = k; renderer.autoClear = false; renderer.render(over, camera); renderer.autoClear = true; }
  function near() { // drawing goes on only in the part of the picture where the corner stands: the building with it and the building without it look the same everywhere else
    const [w, h] = stage.size, x = [], y = [], q = corner.box; for (let i = 0; i < 8; i++) { V.set(q[i & 1][0], q[(i >> 1) & 1][1], q[i >> 2][2]).add(corner.group.position).project(camera); x.push((V.x + 1) * 0.5 * w); y.push((V.y + 1) * 0.5 * h); }
    const a = clamp(Math.floor(Math.min(...x)) - 2, 0, w), b = clamp(Math.floor(Math.min(...y)) - 2, 0, h); renderer.setScissor(a, b, clamp(Math.ceil(Math.max(...x)) + 2, 0, w) - a, clamp(Math.ceil(Math.max(...y)) + 2, 0, h) - b); renderer.setScissorTest(true);
  }
  return {
    stage, get corner() { return corner; }, get until() { return corner ? TOTAL : shell ? CORNER.shows[0] - 0.01 : TURN[0] - 0.01; }, pose: () => [...K], // until: how far the film can run with what is loaded
    /** mode: 'film', or the group of parts of the corner that is opened up; fly: { from: pose, w0: weights at the start, u } while the camera is on its way there or back; open: how far a group is open; hot: number of the part that is pointed at */
    draw(dt, T, { mode = 'film', fly = null, open = 1, hot = 0 } = {}) {
      const film = mode === 'film', small = stage.size[0] < 520; CAM(T, K); if (film && small && T < NEAR_TILL) { const k = 1 - smooth(T / NEAR_TILL); NEARER.forEach((v, i) => { K[i] += v * k; }); } if (!film) { const { cam, thin } = corner.groups[mode], [x, y, z] = small ? thin : cam; [K[0], K[1], K[2]] = bay(x, y, z); for (let i = 3; i < 8; i++) K[i] = small && i === 5 ? thin[3] : cam[i]; } if (fly) K.forEach((v, i) => { K[i] = lerp(fly.from[i], v, fly.u); }); turnTo();
      const late = T > E, upto = film ? mass.set(T, ...stage.size) : 0; mass.group.visible &&= film; u.uUpto.value = mass.group.visible ? upto * FT : 1e9; layers(T); u.uShade.value = 1; u.uNight.value = late ? 1 : 0; u.uDusk.value = late ? lerp(0.75, 1, smooth((T - DUSK) / 0.8)) : 0; u.uGlow.value = smooth((T - DUSK - 0.2) / 0.9); u.uBar.value = film ? smooth((T - TURN[0]) / 0.3) * (1 - smooth((T - GOES.bar[0]) / GOES.bar[1])) : 0; // what is left of the bar in the timber building: a warm light on its two floors
      u.uMark.value = smooth((T - CORNER.marks[0]) / CORNER.marks[1]) * (1 - smooth((T - CORNER.out[0] - CORNER.out[1] - 0.05) / 0.4)); // the outline of the cut stays until the corner stands
      const turn = view.az + stage.user.az; let some = 0; LAYERS.forEach((l, i) => { if (l.wall >= 0) free[i] *= 1 - smooth((WALLS[l.wall][0] * Math.cos(turn) + WALLS[l.wall][1] * Math.sin(turn) + 0.05) / 0.2); some = Math.max(some, free[i]); if (l.wall >= 0) stand.value.setComponent(l.wall, free[i]); }); show(front, film && some > 0.004); // the walls of the core on the side of the camera are cut away
      says.forEach((o, i) => o.shows(film ? (T - CORE - [0.1, 1.55][i]) / [0.4, 0.75][i] : 0, free[BY.wall1.i])); const well = film && T > CORE - 0.3 && T < DUSK; timber[0].castShadow = !well; if (coat) coat[0].castShadow = !well; front[3].castShadow = well;
      const far = (view.dist * Math.max(1, view.fit / camera.aspect)) / stage.user.zoom; camera.near = Math.max(far * 0.3, far - 2600); camera.far = far + 2600; at.copy(view.target); stage.light(at, clamp(Math.exp(K[5]) * 0.72 * Math.max(1, K[7] / camera.aspect), film ? lerp(lerp(400, 1100, clamp((T - E) / 0.5)), 250, clamp((T - CORE + 0.3) / 0.25) * (1 - clamp((T - DUSK) / 0.3))) : 400, 1500)); key.shadow.normalBias = lerp(9216 / key.shadow.mapSize.x, 1.5, film ? clamp((T - TURN[0]) / TURN[1]) : 1); /* the large plain faces of the opening need more */ scene.environmentRotation.set(0, 0, (view.az + stage.user.az + 118 * RAD) * 0.8);
      stage.look(view, dt); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
      const S = renderer.shadowMap; S.autoUpdate = true;
      const extra = { mode, open, touched: hot }, [a, c, k] = film && corner ? looks(T) : [film ? 0 : 1, 0, 0];
      if (k) { picture(c, dt, T, extra); keep(); S.autoUpdate = false; near(); picture(a, 0, T, extra); blend(k); renderer.setScissorTest(false); } // nothing pops; the corner in its place and the building itself cast the same shadow
      else if (fly && !film && fly.w0.whole < 0.999) { picture(1, dt, T, { ...extra, look: { [mode]: 1 } }); keep(); picture(1, 0, T, { ...extra, look: fly.w0 }); blend(fly.u); } // from group to group
      else picture(a, dt, T, extra);
    },
    /** Place on the screen of a point of the finished building (feet), or, with a layer of the corner, of a point there. */
    project(q, layer) { if (layer) return corner.project(layer, q, camera, stage.size); V.set(q[0] * FT, q[1] * FT, q[2] * FT).project(camera); const [w, h] = stage.size; return { x: (V.x + 1) * 0.5 * w, y: (1 - V.y) * 0.5 * h }; },
    pick: (x, y) => corner.pick(x, y, camera, stage.size), find: (num) => corner.find(num, camera, stage.size),
    warm: () => stage.prepare([[scene], [over]]),
    /** The facade, then the corner: loaded, made in slices and prepared one after the other. */
    more: (gone) => (job ??= (async () => { // one that failed can be asked again
      if (!shell) { const { layShell } = await import('./shell.js'), s = await inSlices(layShell()); if (gone()) return; const g = geometry(s.solid); await rest(); coat = coatOf(g, 5); panes = add(geometry(s.clear), glass(), 7); show([...coat, panes], false); await stage.prepare([[panes, scene]], gone); if (gone()) return; shell = s; }
      if (!corner) { const { createCorner } = await import('./corner.js'), o = await createCorner(); if (gone()) return o.dispose(); o.group.visible = false; scene.add(o.group); await stage.prepare([[o.group, scene]], gone); if (gone()) return o.dispose(); corner = o; }
    })().catch((e) => { job = null; throw e; })),
    dispose() { corner?.dispose(); copy?.dispose(); sheet.geometry.dispose(); sheet.material.dispose(); mass.dispose(); says.forEach((o) => o.dispose()); ink.map.dispose(); [solid, coat?.[0].geometry, panes?.geometry, ...front.map((m) => m.geometry)].forEach((g) => g?.dispose()); made.forEach((m) => m.dispose()); kit.dispose(); stage.dispose(); },
  };
}
