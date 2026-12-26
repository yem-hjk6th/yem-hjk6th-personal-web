// The stair core as a 3D scene: timber drawn by a small shader (boards, streaks, layers and glue lines on every cut edge), the part being
// fitted in gold, and a camera whose path is a function of the assembly time, so that every scrub and every step stays connected.
import { BoxGeometry, BufferAttribute, BufferGeometry, Color, EdgesGeometry, LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial, MeshStandardMaterial, Vector3 } from 'three';
import { createStage } from '../printcell/stage.js';
import { clamp, lerp, smooth } from '../printcell/pack.js';
import { ABOVE, BACK, boxSet, buildParts, CORE, CUT_X, CUT_Y, FLIP, lands, mesh, offset, outlines } from './parts.js';

const RAD = Math.PI / 180, Z = new Vector3(0, 0, 1);
const TIMBER = /* glsl */ `
varying vec3 vP, vM, vW, vN; uniform vec3 uU, uS, uO, uLight, uDark, uEnd, uAu, uFace; uniform float uT, uN, uSeed, uGold, uDim, uCalm, uFaceAt, uRight, uLeft, uBack;
float hh(float n) { return fract(sin(n) * 43758.5453); }
float n3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); float n = dot(i, vec3(1., 57., 113.));
  return mix(mix(mix(hh(n), hh(n + 1.), f.x), mix(hh(n + 57.), hh(n + 58.), f.x), f.y), mix(mix(hh(n + 113.), hh(n + 114.), f.x), mix(hh(n + 170.), hh(n + 171.), f.x), f.y), f.z); }
vec3 timber() { // layers along uS, fibres along uU in every second layer and across it in between, boards 14 cm wide
  vec3 uV = cross(uS, uU), q = vP - uO; float k = dot(q, uS), d = k / uT * uN, li = clamp(floor(d), 0., uN - 1.), odd = mod(li, 2.), px = length(fwidth(vP)) * .7 + 1e-4;
  vec3 g = mix(uU, uV, odd), a = mix(uV, uU, odd); float s = dot(q, g), c = dot(q, a), cb = c / 14. + .37 * li + .21 * uSeed, id = floor(cb) + 23. * li + 7.7 * uSeed, bt = hh(id * 1.73), b2 = hh(id * 3.1 + 2.);
  float cut = smoothstep(.6, .95, abs(dot(vM, g))), edge = 1. - smoothstep(.6, .95, abs(dot(vM, uS)));
  float st = n3(vec3(s * .016 + bt * 90., c * .5 + b2 * 30., k * .5)), fi = mix(n3(vec3(s * .06 + bt * 40., c * 3.1, k * 3.1)), .5, smoothstep(.15, .5, px));
  float ln = mix(.5 + .5 * sin((c + k + 5. * n3(vec3(s * .011 + bt * 50., c * .1 + b2 * 9., k * .1))) * 3.4), .5, smoothstep(.2, .7, px));
  vec3 fibre = mix(uLight, uDark, mix(clamp(.62 * st + .34 * fi + .30 * ln - .22, 0., 1.), .4, uCalm)) * mix(.86 + .24 * bt, .97, uCalm * .6);
  vec2 r = vec2((fract(cb) - .5) * 14. + (bt - .5) * 12., (fract(d) - .5) * uT / uN + mix(-7., 7., step(.5, b2))); float ring = mix(.5 + .5 * sin(length(r) * 6.5 + 2. * n3(vec3(r * .6, id))), .5, smoothstep(.15, .5, px));
  vec3 ends = uEnd * (.72 + .3 * ring + .2 * bt + .12 * fi); vec3 col = mix(fibre, ends, cut);
  float near = floor(d + .5), glue = edge * step(.5, near) * step(near, uN - .5) * (1. - smoothstep(.04, max(.16, px * 1.1), abs(d - near) * uT / uN)) * min(1., .5 / px);
  float gap = (1. - edge * .6) * (1. - smoothstep(.02, max(.12, px * 1.1), min(fract(cb), 1. - fract(cb)) * 14.)) * min(1., .28 / px);
  col *= (1. - .62 * glue) * (1. - .4 * gap); float lum = dot(col, vec3(.3, .6, .1)) / dot(uLight, vec3(.3, .6, .1)); return mix(col, uAu * (.62 + .5 * lum), uGold * .94);
}
float corner(float dist, float n, float reach) { return 1. - .55 * exp(-max(dist, 0.) / reach) * (1. - n * n); }
float section() { return step(.9, dot(vM, uFace)) * step(abs(dot(vP, uFace) - uFaceAt), .4); } // the faces where the walls are cut open
float room() { float in_wall = smoothstep(0., 3., max(max(-vW.x, vW.x - ${CORE}.), vW.y - ${BACK}.)); return (1. - .72 * in_wall) * corner(vW.z, vN.z, 14.) * mix(1., corner(vW.x, vN.x, 15.), uLeft) * mix(1., corner(${BACK}. - vW.y, vN.y, 15.), uBack) * mix(1., corner(${CORE}. - vW.x, vN.x, 15.), uRight); }`;

// camera along the assembly: time, point looked at, azimuth, height angle (deg), distance (cm), width / height that has to fit
const track = (keys) => { // monotone cubic through the keys: no overshoot, no kink
  const t = keys.map((k) => k[0]), n = keys.length, d = keys[0].length - 1, H = t.slice(1).map((x, i) => x - t[i]), S = H.map((h, i) => Array.from({ length: d }, (_, c) => (keys[i + 1][c + 1] - keys[i][c + 1]) / h));
  const M = keys.map((_, i) => Array.from({ length: d }, (_, c) => { if (!i || i === n - 1) return 0; const a = S[i - 1][c], b = S[i][c]; if (a * b <= 0) return 0; const w1 = 2 * H[i] + H[i - 1], w2 = H[i] + 2 * H[i - 1]; return (w1 + w2) / (w1 / a + w2 / b); }));
  return (x, out) => { x = clamp(x, t[0], t[n - 1]); let i = 0; while (i < n - 2 && x >= t[i + 1]) i++; const h = H[i], u = (x - t[i]) / h, u2 = u * u, u3 = u2 * u; for (let c = 0; c < d; c++) out[c] = (2 * u3 - 3 * u2 + 1) * keys[i][c + 1] + (u3 - 2 * u2 + u) * h * M[i][c] + (3 * u2 - 2 * u3) * keys[i + 1][c + 1] + (u3 - u2) * h * M[i + 1][c]; return out; };
};

export function createStairScene(canvas, quality) {
  const stage = createStage(canvas, quality), { scene } = stage, { parts, steps, total } = buildParts(), P = Object.fromEntries(parts.map((p) => [p.id, p]));
  const at = (k) => steps[k][0], cam = track([
    [0, 11, 212, 34, -55, 18, 285, 1.02], [at('tenons') + 0.7, 7, 203, 29, -52, 17, 232, 1.0], [at('tenons') + 2.1, 6, 204, 30, -51, 16.5, 222, 1.0], [at('tenons') + 3.7, 14, 266, 63, -54, 17, 385, 1.05], [at('tenons') + 5.3, 84, 322, 88, -57, 19, 570, 1.32],
    [at('stringer') + 0.9, 34, 246, 66, -52, 20, 440, 1.15], [at('stringer') + 2.9, 14, 240, 56, -55, 16, 350, 1.1], [at('stringer') + 4.6, 62, 262, 78, -56, 22, 520, 1.15],
    [at('panel_1') + 1.1, 100, 410, 128, -44, 27, 500, 1.2], [at('panel_1') + 3.2, 112, 430, 138, -40, 25, 420, 1.2], [at('panel_2') + 1.4, 150, 420, 138, -33, 26, 450, 1.2], [at('panel_2') + 2.8, 162, 430, 142, -30, 24, 390, 1.2],
    [at('steps') + 0.6, 57, 188, 46, -58, 29.5, 385, 1.05], [at('steps') + 3.2, 57, 212, 60, -60, 28.5, 385, 1.05], [at('steps') + 7.6, 60, 296, 104, -66, 26, 440, 1.05], [steps.steps[1], 74, 298, 104, -78, 24, 590, 1.1],
    [at('flight_2') + 3.4, 118, 276, 128, -112, 22.6, 815, 0.98], [total, 126, 262, 116, -148, 27, 940, 1.18], // the finished stair as the showcase stair in ../parallel/: 27 degrees from above, 58 degrees between the view and the flights
  ]);

  const C = { light: new Color(0xe2d0ae), dark: new Color(0xb3966d), end: new Color(0x9a784f), au: new Color(0xf0b93a) }, CW = { light: new Color(0xc3b59f), dark: new Color(0x93866f), end: new Color(0x8f7650) }, walls = { left: { value: 1 }, back: { value: 1 }, right: { value: 1 } }, geo = {}, items = [], grow = { value: 0 };
  const tone = { tenon: 0.86, wall: 0.4, floor: 0.27 }, FACE = { left: [[0, -1, 0], -CUT_Y], back: [[1, 0, 0], CUT_X] };
  function skin(p) {
    const w = p.wood, c = p.fixed ? CW : C, [n, d] = (!p.end && FACE[p.wall]) || [[0, 0, 0], 0], u = { uFace: { value: new Vector3(...n) }, uFaceAt: { value: d }, uCalm: { value: p.fixed ? 0.55 : 0 }, uU: { value: new Vector3(...w.U) }, uS: { value: new Vector3(...w.W) }, uO: { value: new Vector3(...w.O) }, uT: { value: w.T }, uN: { value: w.N }, uSeed: { value: w.seed + (p.flip ? 101 : 0) }, uGold: { value: 0 }, uDim: { value: p.id === 'floor' ? tone.floor : p.fixed ? tone.wall : p.kind === 'tenon' ? tone.tenon : 1 }, uLight: { value: c.light }, uDark: { value: c.dark }, uEnd: { value: c.end }, uAu: { value: C.au }, uLeft: walls.left, uBack: walls.back, uRight: walls.right, uMid: { value: p.mid }, uGrow: p.fixed ? { value: 0 } : grow };
    const m = new MeshStandardMaterial({ color: 0xffffff, roughness: 0.74, metalness: 0, transparent: true }); m.userData.u = u; m.customProgramCacheKey = () => `timber-${p.fixed ? 1 : 0}`;
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP, vM, vW, vN; uniform vec3 uMid; uniform float uGrow;').replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nif (max(max(abs(normal.x), abs(normal.y)), abs(normal.z)) < .9 && length(normal.xy) > .1) objectNormal = normalize(vec3(normal.xy, normal.z * (1. - clamp(uGrow / .1, 0., 1.))));').replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += sign(position - uMid) * uGrow; vP = position; vM = normal; vN = mat3(modelMatrix) * normal; vW = (modelMatrix * vec4(position, 1.)).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${TIMBER}`)
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = timber();').replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .42, uGold);')
        .replace('#include <opaque_fragment>', `float cutFace = section(); outgoingLight *= mix(room() * uDim, .92, cutFace)${p.fixed ? ' * smoothstep(62., 170., vW.y)' : ''};\n#include <opaque_fragment>`);
    };
    return m;
  }
  const MASK = new MeshBasicMaterial({ colorWrite: false, transparent: true, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }); // depth first, so that a part shows only its outside while it fades in
  for (const p of parts) {
    const key = p.twin ?? p.id; if (!geo[key]) { const m = mesh(p), g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(m.pos), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(m.nor), 3)); g.computeBoundingBox(); geo[key] = g; } p.mid = geo[key].boundingBox.getCenter(new Vector3());
    const o = new Mesh(geo[key], skin(p)), veil = new Mesh(geo[key], MASK); veil.renderOrder = 2; veil.visible = false; o.add(veil); o.castShadow = !p.fixed; o.receiveShadow = true; o.frustumCulled = false; if (p.flip) o.rotation.z = Math.PI; scene.add(o); items.push({ p, o, veil, u: o.material.userData.u, end: p.fixed ? 0 : lands(p) });
  }

  const solids = items.map(({ p }) => ({ p, bs: boxSet(p).map(([a, b]) => (p.flip ? [[FLIP.x - b[0], FLIP.y - b[1], a[2] + FLIP.z], [FLIP.x - a[0], FLIP.y - a[1], b[2] + FLIP.z]] : [a, b])) }));
  // walls that stand between the viewer and the stair turn into clear sheets with thin edges
  const sheets = { left: [], back: [], right: [] }; for (const { p, o } of [...items]) if (p.wall) { const m = new Mesh(o.geometry, new MeshBasicMaterial({ color: 0xd9c6a4, transparent: true, opacity: 0, depthWrite: false })); m.renderOrder = 6; m.userData.end = p.end; scene.add(m); sheets[p.wall].push(m); }
  const lines = Object.fromEntries(Object.entries(outlines()).map(([k, v]) => { const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(v), 3)); const l = new LineSegments(g, new LineBasicMaterial({ color: 0xa59a86, transparent: true, opacity: 0, depthWrite: false })); l.renderOrder = 7; scene.add(l); return [k, l]; }));
  // where the second flight arrives: the edges of the next landing in thin gray, those at the back of a box left out
  const above = ABOVE.map(([a, b]) => { const g = new BoxGeometry(...b.map((v, k) => v - a[k])).translate(...a.map((v, k) => (v + b[k]) / 2)), veil = new Mesh(g, MASK), l = new LineSegments(new EdgesGeometry(g), new LineBasicMaterial({ color: 0xb9b4a9, transparent: true, opacity: 0, depthWrite: false })); veil.renderOrder = 7.2; l.renderOrder = 7.4; scene.add(veil, l); return [veil, l]; });
  const SIDE = { left: (c) => c.x > 30, right: (c) => c.x < CORE - 90, back: (c) => c.y < BACK - 60 }; // a wall leaves before the camera reaches its plane

  const lights = []; scene.traverse((o) => { if (o.isDirectionalLight) lights.push(o); }); const key = lights.find((l) => l.castShadow), rim = lights.find((l) => !l.castShadow), rim0 = rim.position.clone(), MID = new Vector3(118, 300, 134), HOME = -92 * RAD; key.shadow.radius = 2.2; key.shadow.normalBias = 1.1; key.shadow.bias = -0.0004;
  const o3 = [0, 0, 0], K = new Array(7).fill(0), V = new Vector3(), view = { target: new Vector3(), az: 0, el: 0, dist: 0, fov: 30, fit: 1 };
  const fade = (o, veil, a, order) => { o.material.opacity = a; o.visible = a > 0.01; o.renderOrder = a < 0.999 ? order : 0; veil.visible = a < 0.999; veil.renderOrder = order - 0.5; }; // a part that is still fading in is drawn after the solid ones
  const shift = (p, T) => { offset(p, T, o3); if (p.flip) { o3[0] = -o3[0]; o3[1] = -o3[1]; } return o3; };
  return {
    stage, steps, total, parts: P,
    pose: () => [...K],
    /** Draws the assembly at time T; orbit = extra turn of the camera in radians; fly = { from: pose, to: time, u } takes the camera straight to another moment; closed = the cut ends of the walls stay closed. */
    frame(dt, T, { orbit = 0, still = false, fly = null, closed = false } = {}) {
      const whole = closed ? 1 : smooth((T - at('flight_2') - 0.4) / 1.2); // the cut ends of the walls are closed for the finished stair
      cam(fly ? fly.to : T, K); if (fly) K.forEach((v, i) => { K[i] = lerp(fly.from[i], v, fly.u); }); view.target.set(K[0], K[1], K[2]); view.az = K[3] * RAD + orbit; view.el = K[4] * RAD; view.dist = K[5]; view.fit = K[6];
      grow.value = clamp((0.35 * 0.536 * view.dist * Math.max(1, view.fit / stage.camera.aspect)) / (stage.size[1] * stage.renderer.getPixelRatio()) - 0.03, 0, 0.19); // seen from far the gaps between the parts close: thinner than a pixel, they would flicker as dotted lines
      const turn = view.az + stage.user.az - HOME; stage.light(MID, 285); key.position.sub(MID).applyAxisAngle(Z, turn).add(MID); rim.position.copy(rim0).applyAxisAngle(Z, turn); scene.environmentRotation.set(0, 0, turn); stage.look(view, dt);
      for (const k of ['left', 'back', 'right']) { const to = SIDE[k](stage.camera.position) ? 1 : 0, w = walls[k]; w.value = still ? to : clamp(w.value + clamp(to - w.value, -dt * 2.6, dt * 2.6)); const gone = 1 - w.value; sheets[k].forEach((m) => { m.material.opacity = 0.06 * gone * (m.userData.end ? whole : 1); m.visible = m.material.opacity > 0.002; }); }
      for (const [k, l] of Object.entries(lines)) { const [side, late] = k.split('_'); l.material.opacity = 0.34 * (1 - walls[side].value) * (late ? whole : 1); l.visible = l.material.opacity > 0.005; }
      for (const [veil, l] of above) { l.material.opacity = 0.7 * whole; veil.visible = l.visible = l.material.opacity > 0.005; }
      for (const { p, o, veil, u, end } of items) {
        if (p.fixed) { if (p.wall) fade(o, veil, walls[p.wall].value * (p.end ? whole : 1), 5); continue; }
        const age = T - p.at; o.visible = age > 0; if (!o.visible) continue; const d = shift(p, T); o.position.set(d[0] + (p.flip ? FLIP.x : 0), d[1] + (p.flip ? FLIP.y : 0), d[2] + (p.flip ? FLIP.z : 0));
        fade(o, veil, smooth(age / 0.3), 3); u.uGold.value = 1 - smooth((T - end - 0.35) / 0.7); o.castShadow = o.material.opacity > 0.6;
      }
      stage.render();
    },
    /** Place on the screen of a point of a part (cm, in the part's final place) at time T. */
    /** Is this point hidden behind another part, or on a wall that has turned clear? Tested on the boxes of all parts, 5 cm before the point. */
    covered(id, q, T) {
      if (!id && walls[q[0] <= 0 ? 'left' : q[1] >= BACK ? 'back' : 'right'].value < 0.5) return true;
      const e = stage.camera.position.toArray(), own = P[id], d0 = own && !own.fixed ? shift(own, T) : [0, 0, 0], to = q.map((v, k) => v + d0[k] - e[k]), end = 1 - 5 / Math.hypot(...to), closed = T > at('flight_2') + 1;
      return solids.some(({ p, bs }) => {
        if (p.id === id || (p.wall && walls[p.wall].value < 0.5) || (p.end && !closed) || (!p.fixed && T < p.at)) return false; const d = p.fixed ? [0, 0, 0] : shift(p, T);
        return bs.some(([lo, hi]) => { let a = 0, b = end; for (let k = 0; k < 3; k++) { const v = to[k] || 1e-9, s = (lo[k] + d[k] - e[k]) / v, t = (hi[k] + d[k] - e[k]) / v; a = Math.max(a, Math.min(s, t)); b = Math.min(b, Math.max(s, t)); } return a < b; });
      });
    },
    project(id, q, T) { V.set(...q); const p = P[id]; if (p && !p.fixed) { const d = shift(p, T); V.x += d[0]; V.y += d[1]; V.z += d[2]; } V.project(stage.camera); const [w, h] = stage.size; return { x: (V.x + 1) * 0.5 * w, y: (1 - V.y) * 0.5 * h }; },
    get front() { return stage.camera.position.y < 230; },
    async warm() { items.forEach(({ o }) => { o.visible = true; }); await stage.renderer.compileAsync(scene, stage.camera); },
    dispose() { stage.dispose(); },
  };
}
