// The building as a 3D scene: one merged mesh for all timber, one for the metal of the facade and one for its glass (../parallel/build.js, skin.js), and the mixing bar as one translucent body.
import { BufferAttribute, BufferGeometry, Color, FrontSide, Mesh, ShaderMaterial, ShapeUtils, Vector2, Vector3 } from 'three';
import { createStage } from '../printcell/stage.js';
import { clamp, lerp, smooth } from '../printcell/pack.js';
import { track } from '../parallel/scene.js';
import { createSkin } from '../parallel/skin.js';
import { BAND, band, BAR, buildFrame, DROP, FT, LAYERS, shown } from './parts.js';
import { buildShell } from './shell.js';
import { STEPS, TOTAL } from './steps.js';

const RAD = Math.PI / 180, N = LAYERS.length, FADE = 0.3;
const VOLUMES = [[[-41, -74.6], [46, -74.6], [43.5, -42.5], [-33.6, -42.5]], [[-30.5, -29.2], [39.3, -28.8], [29.3, 35.7], [-15, 35.7]], [[-10.6, 55], [49, 54.7], [42, 100], [0.2, 100]], [[-41.4, -75], [48.2, -75], [43.5, -43.6], [-45.4, -43.6]], [[-31, -31.3], [39.9, -31.2], [29.6, 35.4], [-15.2, 35.4]], [[-10.6, 55], [49.6, 54.7], [42.1, 99.9], [0.6, 99.9]]]; // the three volumes below the mixing bar, then above it
const list = (name, L) => `const vec2 ${name}[${L.length}] = vec2[${L.length}](${L.map(([x, y]) => `vec2(${(x * FT).toFixed(1)}, ${(y * FT).toFixed(1)})`).join(', ')});`;
const LAMPS = /* glsl */ `
uniform float uShade, uNight;
${list('PLAN', BAR)}
${list('BLOCK', VOLUMES.flat())}
float within(vec2 p) { // how far inside the outline of the mixing bar (0: outside)
  float d = 1e9; bool in_ = false; for (int i = 0, j = ${BAR.length - 1}; i < ${BAR.length}; j = i++) { vec2 a = PLAN[i], e = PLAN[j] - a, w = p - a, q = w - e * clamp(dot(w, e) / dot(e, e), 0., 1.); d = min(d, dot(q, q)); if ((a.y > p.y) != (PLAN[j].y > p.y) && p.x < e.x * (p.y - a.y) / (abs(e.y) < .01 ? .01 : e.y) + a.x) in_ = !in_; } return in_ ? sqrt(d) : 0.;
}
float block_(vec2 p, int o) { float best = 0.; for (int k = 0; k < 3; k++) { float d = 1e9; for (int i = 0; i < 4; i++) { vec2 a = BLOCK[o + k * 4 + i], e = BLOCK[o + k * 4 + (i + 1) % 4] - a, w = p - a; d = min(d, (e.x * w.y - e.y * w.x) / length(e)); } best = max(best, d); } return best; }
float deep(vec3 p) { return uShade < .002 ? 0. : smoothstep(0., 190., within(p.xy)) * (1. - smoothstep(540., 600., p.z)); } // little daylight reaches a point far inside, under the floors
vec3 lamps(vec3 p, vec3 n) { // warm light on every floor inside the walls, from the ground up; what is left of it falls on the edges of the panels around the panes
  if (uGlow < .002) return vec3(0.); float z = p.z / ${FT}, on = smoothstep(0., 1., uGlow * 2. - z / 96.); vec3 warm = vec3(1., .69, .41) * on;
  if (vLay.x < .5) return warm * .05 * pow(vEdge.y / vEdge.w, 2.); if (vLay.x > 13.5 || (vLay.x > 2.5 && vLay.x < 10.5)) return vec3(0.);
  vec2 g = fract(p.xy / 148.) - .5; return warm * (.05 + .13 * max(n.z, 0.)) * (1.3 - 1.6 * dot(g, g)) * smoothstep(0., 24., z > 27.4 && z < 57.6 ? within(p.xy) : block_(p.xy, z < 40. ? 0 : 12));
}`;
// CLT seen from far away: panels of slightly different tone, in them the boards and their grain; a wall has them upright (11), a floor lying, with three layers at its edge (12)
const BOARDS = /* glsl */ `
  c *= 1. - .62 * uShade * deep(p); own = k > 10.5;
  if (k > 13.5) { rough = .46; metal = .42; c *= (.94 + .1 * n3(p * vec3(.05, .05, .02) + seed)) * (vEdge.z < 60. ? 1. : 1. - .35 * seam(vEdge.x, 42.4, .7, px)); }
  else if (k > 12.5) { rough = .9; c *= .94 + .1 * n3(p * .02); }
  else if (own) {
    rough = .74; bool lying = m.z > .5; vec2 q = k > 11.5 ? p.xy : m.x > m.y ? p.yz : p.xz; float r = floor(q.x / 42. + seed), b = floor(q.x / 6.4 + seed), near = 1. - smoothstep(1.4, 3.6, px);
    c *= .82 + .22 * hh(r * 1.7 + seed) + near * (.2 * (hh(b * 2.3 + r) - .5) + .2 * (n3(vec3(q.x * .8, q.y * .02, seed + b)) - .4)) + .07 * n3(vec3(q.x * .05, q.y * .01, seed));
    if (k < 11.5 || lying) c *= 1. - .26 * seam(q.x + seed * 42., 42., .5, px); else { float t = vEdge.y / vEdge.w; c *= mix(1.05, .68, step(.34, t) * step(t, .66)); }
    float d = min(min(vEdge.x, vEdge.z - vEdge.x), min(vEdge.y, vEdge.w - vEdge.y)), e = max(.38, px * .9); c *= 1. + .5 * (1. - smoothstep(e * .5, e, d)) * min(1., .9 / px);
  }`;

// camera: time, point looked at (scene units), azimuth, height angle (deg), height of the picture there (logarithm), opening angle, width over height that has to fit
const AT = [4, 14, 38].map((v) => v * FT), CAM = track([
  [0, AT[0], AT[1], AT[2] - 20, -146, 27, Math.log(2080), 14, 1.1], [STEPS.floors, ...AT, -139, 27, Math.log(2080), 14, 1.1], [STEPS.bar, ...AT, -133, 28, Math.log(2080), 14, 1.08], [STEPS.stairs, ...AT, -125, 26, Math.log(2070), 14, 1.07], [STEPS.facade, ...AT, -111, 24, Math.log(2060), 14, 1.07], [TOTAL, ...AT, -117, 21, Math.log(2050), 14, 1.07],
]);

/** The mixing bar: walls and roof of one body, with its edges as thin bars; shown up to a plane that runs through the building. */
function body() {
  const pos = [], nor = [], edge = [], idx = [], z = [BAND[0] - 0.7, BAND[1] + 0.35].map((v) => v * FT), g = 0.35 * FT, n = BAR.length, L = BAR.map(([x, y]) => [x * FT, y * FT]), out = L.map((p, i) => { const a = L[(i + n - 1) % n], c = L[(i + 1) % n], u = [p[0] - a[0], p[1] - a[1]], v = [c[0] - p[0], c[1] - p[1]], lu = Math.hypot(...u), lv = Math.hypot(...v), s = [u[1] / lu + v[1] / lv, -u[0] / lu - v[0] / lv], k = 1 + (u[0] * v[0] + u[1] * v[1]) / (lu * lv); return [p[0] + (s[0] / k) * g, p[1] + (s[1] / k) * g]; });
  const face = (q, m, e) => { const i = pos.length / 3; q.forEach((p, k) => { pos.push(...p); nor.push(...m); edge.push(...e[k]); }); idx.push(i, i + 1, i + 2, i, i + 2, i + 3); };
  out.forEach((p, i) => { const q = out[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]), h = z[1] - z[0]; face([[...p, z[0]], [...q, z[0]], [...q, z[1]], [...p, z[1]]], [(q[1] - p[1]) / l, -(q[0] - p[0]) / l, 0], [[0, 0, l, h], [l, 0, l, h], [l, h, l, h], [0, h, l, h]]); });
  const T = ShapeUtils.triangulateShape(out.map((p) => new Vector2(...p)), []), i = pos.length / 3; out.forEach((p) => { pos.push(...p, z[1]); nor.push(0, 0, 1); edge.push(1e3, 1e3, 2e3, 2e3); }); for (const t of T) idx.push(...t.map((k) => k + i));
  const o = new BufferGeometry(); o.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); o.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3)); o.setAttribute('aEdge', new BufferAttribute(new Float32Array(edge), 4)); o.setIndex(idx); return { geometry: o, line: out, z };
}

export function createFrame(canvas, quality) {
  const stage = createStage(canvas, quality), { scene, camera, renderer } = stage, frame = buildFrame(), kit = createSkin({ n: N, lamps: LAMPS, extra: BOARDS, fade: FADE, dusk: 'mix(.2, .17, uNight), .19, mix(.18, .225, uNight)' }), { u, way, put, geometry, skin, glass, depth } = kit, made = []; u.uShade = { value: 0 }; u.uNight = { value: 0 };
  const solid = geometry(frame.solid), add = (g, m, order) => { const o = new Mesh(g, m); o.frustumCulled = false; o.renderOrder = order; scene.add(o); return o; };
  const shell = buildShell(), metal = geometry(shell.solid), clear = geometry(shell.clear), full = skin(0, false), first = skin(1, false, { colorWrite: false, transparent: true }), thin = skin(1, false, { transparent: true, depthWrite: false }), cast = depth();
  const [timber, coat] = [solid, metal].map((g) => { const m = add(g, full, 1); m.castShadow = m.receiveShadow = true; m.customDepthMaterial = cast; return m; }), soft = [solid, metal].map((g) => [add(g, first, 3), add(g, thin, 4)]), panes = add(clear, glass(), 5); // soft: pieces on their way into view, and layers that step back
  const B = body(), gold = { uReach: { value: 0 }, uSee: { value: 0 }, uGold: { value: new Color(0xf0b93a) }, uDeep: { value: new Color(0xc27a1c) } }, shade = new ShaderMaterial({ uniforms: gold, transparent: true, depthWrite: false, side: FrontSide,
    vertexShader: 'attribute vec4 aEdge; varying vec4 vEdge; varying vec3 vN, vP; void main() { vEdge = aEdge; vN = normal; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform float uReach, uSee; uniform vec3 uGold, uDeep; varying vec4 vEdge; varying vec3 vN, vP;
      void main() { float past = uReach - vP.y; if (past < 0.) discard; float px = length(fwidth(vP)) * .7, d = min(min(vEdge.x, vEdge.z - vEdge.x), min(vEdge.y, vEdge.w - vEdge.y)), line = 1. - smoothstep(px, px * 2., d), front = exp(-past / 26.), lit = vN.z > .5 ? .92 : vN.y < -.5 ? .5 : .16; // the shaded sides turn to amber, not to olive
        gl_FragColor = vec4(mix(mix(uDeep, uGold, lit), uGold * 1.2, max(line, front * .8)), uSee * mix(.5, .95, max(line, front)));
        #include <colorspace_fragment>
      }` });
  const bar = add(B.geometry, shade, 6); made.push(shade);

  const lights = []; scene.traverse((o) => { if (o.isDirectionalLight) lights.push(o); }); const key = lights.find((l) => l.castShadow), rim = lights.find((l) => !l.castShadow); key.shadow.bias = -0.0009; key.shadow.normalBias = 1.6; key.shadow.radius = 3; key.intensity = 3.1; rim.intensity = 2.1; rim.position.set(-1500, 500, 700); // the light of the figure of the corner
  const K = new Array(8).fill(0), at = new Vector3(), V = new Vector3(), view = { target: new Vector3(), az: 0, el: 0, dist: 0, fov: 14, fit: 1.1 }, now = {};
  function layers(T, alone) { LAYERS.forEach((l, i) => { const j = i * 4; way[j] = way[j + 1] = 0; way[j + 2] = l.still || l.shell ? 0 : DROP; way[j + 3] = l.still ? 99 : alone && l.key !== 'core' && l.key !== 'post' ? 0 : T / l.travel; shown(l, T, now); put[j] = put[j + 1] = put[j + 2] = 0; put[j + 3] = (now.see > 0.9985 ? 1 : now.see) + 2 * Math.round(now.gold * 50); }); kit.sync(); }
  return {
    stage, total: TOTAL, frame, shell,
    /** alone: cores and columns without the beams that are already on their way at that moment, for the still picture of the first step */
    draw(dt, T, alone) {
      layers(T, alone); const b = band(T); bar.visible = b.see > 0.004; gold.uSee.value = b.see; gold.uReach.value = lerp(-78, 108, b.reach) * FT; const F = STEPS.facade, closing = T > F, night = smooth((T - F - 0.65) / 0.95); u.uShade.value = clamp((T - STEPS.floors) / 1.8); u.uNight.value = closing ? 1 : 0; u.uGlow.value = smooth((T - F - 0.95) / 0.95); u.uDusk.value = Math.max(0.55 * b.dim, night); CAM(T, K);
      coat.visible = panes.visible = closing; const moving = T < frame.last || (T > STEPS.stairs && T < F + 0.5); soft[0].forEach((m) => { m.visible = moving; }); soft[1].forEach((m) => { m.visible = closing && T < shell.last; });
      view.target.set(K[0], K[1], K[2]); view.az = K[3] * RAD; view.el = K[4] * RAD; view.fov = K[6]; view.dist = Math.exp(K[5]) / (2 * Math.tan((K[6] * RAD) / 2)); view.fit = K[7];
      const far = (view.dist * Math.max(1, view.fit / camera.aspect)) / stage.user.zoom; camera.near = Math.max(40, far - 2600); camera.far = far + 2600; at.copy(view.target); stage.light(at, 1500); scene.environmentRotation.set(0, 0, (view.az + stage.user.az + 118 * RAD) * 0.8);
      stage.look(view, dt); camera.updateProjectionMatrix(); camera.updateMatrixWorld(); stage.render();
    },
    /** Place on the screen of a point of the finished building (feet). */
    project(q) { V.set(q[0] * FT, q[1] * FT, q[2] * FT).project(camera); const [w, h] = stage.size; return { x: (V.x + 1) * 0.5 * w, y: (1 - V.y) * 0.5 * h }; },
    async warm() { bar.visible = coat.visible = panes.visible = true; await renderer.compileAsync(scene, camera); },
    dispose() { [solid, metal, clear, B.geometry].forEach((g) => g.dispose()); made.forEach((m) => m.dispose()); kit.dispose(); stage.dispose(); },
  };
}
