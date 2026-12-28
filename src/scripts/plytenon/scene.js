// The house bay and its three joints in 3D. Timber and concrete are drawn by a small shader: growth rings run through the solid, every second
// layer lies across, glue lines show on the edges. A joint is cut open by a plane x = const; the sawn faces are the outlines of the solids there.
import { BufferAttribute, BufferGeometry, Color, Group, Mesh, MeshStandardMaterial, Plane, Vector2, Vector3 } from 'three';
import { openStage } from '../printcell/stage.js';
import { clamp, lerp, smooth } from '../printcell/pack.js';
import { inSlices } from '../slices.js';
import { build, ends, offset, PLACE, triangles } from './parts.js';

const RAD = Math.PI / 180, U = 10, UPZ = new Vector3(0, 0, 1), FAR = 420; // U: world units per layer
const GLSL = /* glsl */ `
varying vec3 vP, vM, vW; uniform vec3 uU, uS, uO, uLight, uDark, uEnd, uAu, uFocus, uT0[8], uT1[8]; uniform vec2 uIris; uniform float uN, uT, uOuter, uSeed, uGold, uShow, uTone;
float hh(float n) { return fract(sin(n) * 43758.5453); }
float n3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); float n = dot(i, vec3(1., 57., 113.));
  return mix(mix(mix(hh(n), hh(n + 1.), f.x), mix(hh(n + 57.), hh(n + 58.), f.x), f.y), mix(mix(hh(n + 113.), hh(n + 114.), f.x), mix(hh(n + 170.), hh(n + 171.), f.x), f.y), f.z); }
float tenon(vec3 P) { float t = 0.; for (int i = 0; i < 8; i++) { vec3 a = step(uT0[i] - .02, P) * step(P, uT1[i] + .02); t = max(t, a.x * a.y * a.z); } return t; }
#ifdef STONE
vec3 matter(vec3 P, vec3 M, float px) {
  float a = n3(P * .55 + uSeed), b = n3(P * 2.3), c = mix(.5, n3(P * 11.), 1. - smoothstep(.03, .12, px)), hole = smoothstep(.86, .90, n3(P * 7.3 + 7.)) * (1. - smoothstep(.03, .12, px));
  vec3 col = vec3(.335, .345, .355) * (.80 + .22 * a + .14 * b + .16 * c) * (1. - .3 * hole); float lum = dot(col, vec3(.3, .6, .1)) * 2.6; return mix(col, uAu * (.5 + .5 * lum), uGold * .92); }
#else
vec3 matter(vec3 P, vec3 M, float px) {
  vec3 V = cross(uS, uU), q = P - uO; float d = dot(q, uS) / uT, li = clamp(floor(d), 0., uN - 1.), sy = min(li, uN - 1. - li), ac = abs(mod(sy, 2.) - uOuter);
  vec3 g = ac > .5 ? V : uU, a = ac > .5 ? uU : V; float s = dot(q, g), c = dot(q, a), k = (d - li - .5) * uT, id = li * 7.31 + uSeed * 3.17 + 1., h1 = hh(id), h2 = hh(id * 1.7 + 3.), h3 = hh(id * 2.3 + 5.), h4 = hh(id * 3.1 + 9.);
  float cut = smoothstep(.6, .9, abs(dot(M, g))), edge = 1. - smoothstep(.6, .9, abs(dot(M, uS))), w1 = n3(vec3(s * .09 + h1 * 40., c * .35 + h2 * 20., k * .4)) - .5, w2 = n3(vec3(s * .22 + h3 * 50., c * .9, k * .9 + h1 * 9.)) - .5;
  vec2 r = vec2(c - (h1 - .5) * 9. + s * (h3 - .5) * .10 + 1.3 * w1, k + (2.2 + 4. * h2) * (h4 > .5 ? 1. : -1.) + s * (h4 - .5) * .24 + .9 * w1 + .25 * w2);
  float R = length(r) / .23, f = fract(R), ring = smoothstep(.2, .9, f) * (1. - smoothstep(.93, 1., f)); ring = mix(.42, ring * (.7 + .6 * hh(floor(R) + id)), 1. - smoothstep(.032, .105, px));
  R = length(r) / .74 + h3; f = fract(R); ring += (smoothstep(.25, .85, f) * (1. - smoothstep(.85, 1., f)) - .42) * (.5 + .7 * hh(floor(R) + id + 5.)) * .75 * smoothstep(.03, .10, px) * (1. - smoothstep(.16, .42, px)); // from further away only the strong rings stay
  float fib = mix(.5, n3(vec3(s * 1.1, c * 17., k * 17. + h2 * 9.)), 1. - smoothstep(.02, .07, px)), tone = .5 * w1 + .34 * (h2 - .5);
  vec3 col = mix(uLight, uDark, clamp(.10 + .62 * ring + .30 * (fib - .5) + tone, 0., 1.)); col = mix(col, uEnd * (.84 + .30 * (.42 - ring) + .22 * (fib - .5) + .3 * tone), cut);
  float near = floor(d + .5), glue = edge * step(.5, near) * step(near, uN - .5) * (1. - smoothstep(.018, max(.05, px * 1.1), abs(d - near) * uT)) * min(1., .07 / px);
  col *= 1. - .6 * glue; float lum = dot(col, vec3(.3, .6, .1)) / dot(uLight, vec3(.3, .6, .1)); return mix(col, uAu * (.58 + .52 * lum), max(uGold, uShow * tenon(P)) * .94); }
#endif
float iris() { return 1. - smoothstep(uIris.x, uIris.y, distance(vW, uFocus)); }`;

// what the camera looks at (layers), azimuth and height angle (deg), distance (layers), width / height that has to fit; one pose per step, `in`: the joint cut open
export const POSE = {
  frame: [[45, 28, 14, -52, 18, 212, 1.4], [45, 28, 26.5, -52, 16, 252, 1.24], [45, 28, 41.2, -52, 13, 302, 1.08]],
  foundation: [[3, 3, -5.2, -46, 20, 50, 0.9], [3, 3, -5.2, -46, 20, 50, 0.9], [4.5, 3, -2.9, -45, 19, 60, 0.9], [4.2, 3, 5.9, -44, 17, 82, 0.9], [4.5, 3, 6.7, -44, 17, 86, 0.9], [4.5, 3, 7.7, -44, 17, 88, 0.9]],
  beam: [[3, 2, -11.6, -50, 14, 68, 0.98], [3, 1, -11.6, -50, 14, 68, 0.98], [3, 3, -10.6, -50, 14, 74, 0.98], [3, 3, -7.8, -50, 14, 81, 0.98], [3, 3, -7.2, -50, 14, 82, 0.98]],
  roof: [[3, 11, -10.6, -34, 14, 78, 0.96], [3.5, 11, -6, -34, 14, 90, 0.96], [4, 8.5, -4.2, -34, 14, 98, 0.96], [4, 8.5, -3.2, -34, 14, 102, 0.96]],
};
const INSIDE = { foundation: [5, 3, 6.9, -24, 11, 88, 0.9], beam: [3, 3, -7.8, -26, 9, 82, 1.06], roof: [3, 9, -3.4, -20, 8, 98, 0.98] };
const CUT = { foundation: [16, 5], beam: [16, 2.9], roof: [30, 2.9] }; // the plane x = const travels from the first value to the second (layers)
export const CENTER = { frame: [48, 30, 50], foundation: [3, 3, 4], beam: [3, 3, -4], roof: [3, 4, 0] };

export async function createPlyScene(canvas, quality) { return inSlices(lay(await openStage(canvas, quality))); }

/** The whole scene, a few parts at a time (`yield`): the page never stands still for it. */
function* lay(stage) {
  const { scene, renderer } = stage, data = build(), groups = {}, items = {}; yield; renderer.localClippingEnabled = true; scene.environmentIntensity = 1.05;
  const C = { light: new Color(0xe9c8a6), dark: new Color(0xad7d57), end: new Color(0xac7d55), au: new Color(0xf0b93a) }, focus = { frame: new Vector3(), joint: new Vector3() }, iris = { frame: new Vector2(4e4, 5e4), joint: new Vector2(4e4, 5e4) }, show = { value: 0 }, plane = new Plane(new Vector3(-1, 0, 0), 1e5), none = Array.from({ length: 8 }, () => new Vector3(1e4, 1e4, 1e4));
  let seed = 0;
  function skin(p, joint, u0) {
    const w = p.wood ?? { U: [0, 0, 1], S: [1, 0, 0], O: [0, 0, 0], N: 1, T: 1, outer: 0 }, box = (k) => none.map((v, i) => { const b = p.gold?.[i]; return b ? new Vector3(b[k], b[k + 2], b[k + 4]) : v; }), whole = p.all ? [[-99, -99, -99], [99, 99, 99]] : null;
    const u = u0 ?? { uU: { value: new Vector3(...w.U) }, uS: { value: new Vector3(...w.S) }, uO: { value: new Vector3(...w.O) }, uN: { value: w.N }, uT: { value: w.T }, uOuter: { value: w.outer }, uSeed: { value: (seed += 1) }, uGold: { value: 0 }, uShow: joint ? show : { value: 0 }, uTone: { value: 1 }, uLight: { value: C.light }, uDark: { value: C.dark }, uEnd: { value: C.end }, uAu: { value: C.au }, uFocus: { value: joint ? focus.joint : focus.frame }, uIris: { value: joint ? iris.joint : iris.frame }, uT0: { value: whole ? [new Vector3(...whole[0]), ...none.slice(1)] : box(0) }, uT1: { value: whole ? [new Vector3(...whole[1]), ...none.slice(1)] : box(1) } };
    const m = new MeshStandardMaterial({ color: 0xffffff, roughness: p.stone ? 0.92 : 0.72, metalness: 0, clippingPlanes: joint && !u0 ? [plane] : null, clipShadows: true }); m.userData.u = u; m.customProgramCacheKey = () => `ply-${p.stone ? 1 : 0}-${joint ? 1 : 0}`;
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP, vM, vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position; vM = normal; vW = (modelMatrix * vec4(position, 1.)).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `${p.stone ? '#define STONE\n' : ''}#include <common>\n${GLSL}`)
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = matter(vP, vM, length(fwidth(vP)) * .7 + 1e-4);')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .62, uGold);')
        .replace('#include <opaque_fragment>', 'outgoingLight *= iris() * uTone;\n#include <opaque_fragment>');
    };
    return m;
  }
  const cache = new Map(), shape = (p) => { if (!cache.has(p.solid)) { const m = triangles(p, 0.09), g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(m.pos), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(m.nor), 3)); cache.set(p.solid, g); } return cache.get(p.solid); };
  function sawn(p, o) { // the face that the cut leaves on a part: every piece of a solid is a prism along x, so its outline is the face. A short rim behind it closes the row of pixels that clipping leaves open
    const list = p.solid.pieces, n = list.reduce((a, q) => a + q.poly.length * 9 - 6, 0), pos = new BufferAttribute(new Float32Array(n * 3), 3), nor = new BufferAttribute(new Float32Array(n * 3), 3), g = new BufferGeometry(), m = new Mesh(g, skin(p, true, o.material.userData.u)); g.setAttribute('position', pos); g.setAttribute('normal', nor); m.frustumCulled = m.visible = false; m.receiveShadow = true; o.add(m);
    let i = 0; const put = (x, e, nx, ny, nz) => { pos.setXYZ(i, x, e[0], e[1]); nor.setXYZ(i++, nx, ny, nz); };
    return (x) => {
      i = 0; if (x < 1e3) for (const { x0, x1, poly } of list) if (x > x0 && x < x1) { for (let k = 1; k + 1 < poly.length; k++) for (const e of [poly[0], poly[k], poly[k + 1]]) put(x, e, 1, 0, 0); const r = Math.max(x0, x - 0.3); poly.forEach((e, k) => { const f = poly[(k + 1) % poly.length], d = [f[0] - e[0], f[1] - e[1]], L = Math.hypot(...d); for (const [h, v] of [[r, e], [r, f], [x, f], [r, e], [x, f], [x, e]]) put(h, v, 0, d[1] / L, -d[0] / L); }); }
      m.visible = i > 0; g.setDrawRange(0, i); pos.needsUpdate = nor.needsUpdate = i > 0;
    };
  }
  for (const [k, v] of Object.entries(data)) {
    const g = new Group(), joint = k !== 'frame', at = joint ? PLACE[k] : [0, 0, 0]; g.visible = !joint; g.position.set(at[0] * U, at[1] * U, at[2] * U); scene.add(g); groups[k] = g;
    items[k] = []; for (const p of v.parts) { const o = new Mesh(shape(p), skin(p, joint)), q = p.place ?? [0, 0, 0]; o.scale.set(U, p.mirror ? -U : U, U); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; g.add(o); items[k].push({ p, o, q, u: o.material.userData.u, end: p.path ? ends(p) : 0, face: joint ? sawn(p, o) : null }); yield; }
  }

  const lights = []; scene.traverse((o) => { if (o.isDirectionalLight) lights.push(o); }); const key = lights.find((l) => l.castShadow), rim = lights.find((l) => !l.castShadow), rim0 = rim.position.clone(), HOME = -84 * RAD, MID = new Vector3(), V = new Vector3(), o3 = [0, 0, 0]; key.shadow.radius = 2.4; key.shadow.bias = -0.0005;
  const view = { target: new Vector3(), az: 0, el: 0, dist: 0, fov: 30, fit: 1 }, place = (k) => (k === 'frame' ? [0, 0, 0] : PLACE[k]), core = (k, out) => { const a = place(k), c = CENTER[k]; return out.set((a[0] + c[0]) * U, (a[1] + c[1]) * U, (a[2] + c[2]) * U); };
  function pose(k, inside, T) { // the camera steps back while a joint grows: from the pose of one step to the pose of the next
    const l = POSE[k], st = data[k].steps; let i = 0; st.forEach((s, j) => { if (j && T > s[0] - 0.55) i = j; }); const [s0, s1] = st[i], w = i ? smooth((T - s0 + 0.55) / (0.55 + 0.7 * (s1 - s0))) : 1, a = l[Math.max(0, i - 1)], c = l[i], b = INSIDE[k] ?? c, q = place(k), u = smooth(inside); return c.map((v, j) => lerp(lerp(a[j], v, w), b[j], u) + (j < 3 ? q[j] : 0));
  }
  /** Moves the parts of one group to time T; parts not yet on their way are hidden. */
  function setParts(k, T, still, away) {
    for (const { p, o, q, u, end } of items[k]) {
      const age = p.path ? T - p.at : 9; o.visible = age > 0; if (!o.visible) continue; offset(p, T, o3); const x = (q[0] + o3[0]) * U, y = (q[1] + o3[1]) * U, z = (q[2] + o3[2]) * U; o.position.set(x, y, z);
      u.uTone.value = p.path ? smooth(age / 0.35) : 1; u.uGold.value = !p.path || away || k === 'frame' ? 0 : 1 - smooth((T - end - 0.1) / (still ? 0.01 : 0.45));
    }
  }
  const cur = new Array(7).fill(0), a3 = new Vector3(), b3 = new Vector3();
  return {
    stage, data, groups, items,
    get pose() { return [...cur]; },
    /** state: { view, T, inside, orbit, still, fly: { from: view, fromT, fromInside, pose, u } } */
    frame(dt, { view: k, T, inside = 0, orbit = 0, still = false, away = false, fly = null, own = null }) {
      const to = own ?? pose(k, inside, T); let seen = k, r = [FAR, FAR * 1.2], r2 = r, jointInside = inside, jointT = T; const open = (u) => { const e = smooth(u) ** 2.2; return [lerp(4, 170, e), lerp(12, 240, e)]; };
      if (fly) { // the light closes on the joint, the house and the detailed joint change places in the dark, the light opens again
        const u = fly.u, e = u * u * u * (u * (6 * u - 15) + 10), hop = fly.from !== 'frame' && k !== 'frame' ? 0.75 : 0; for (let i = 0; i < 7; i++) cur[i] = i === 5 ? Math.exp(lerp(Math.log(fly.pose[5]), Math.log(to[5]), e) + hop * Math.sin(Math.PI * e)) : lerp(fly.pose[i], to[i], e);
        const A = fly.from === 'frame' ? 0 : 0.2, B = k === 'frame' ? 1 : 0.8; if (u < A) { seen = fly.from; r = r2 = open(1 - u / A); jointInside = fly.fromInside * (1 - smooth((u / A) * 1.6)); jointT = lerp(fly.fromT, data[fly.from].total, smooth((u / A) * 1.3)); core(fly.from, focus.joint); } else if (u < B) { seen = 'frame'; const m = A && B < 1 ? 0.5 : A ? 1 : 0; const c = u < m || B === 1 ? fly.from : k; r = c === 'frame' ? [FAR, FAR * 1.2] : c === k ? open(1 - (u - Math.max(m, 0.12)) / (B - Math.max(m, 0.12))) : open((u - A) / (m - A)); core(c, focus.frame); } else { r = r2 = open((u - B) / (1 - B)); core(k, focus.joint); }
      } else { for (let i = 0; i < 7; i++) cur[i] = to[i]; if (k !== 'frame') core(k, focus.joint); }
      for (const n of Object.keys(groups)) groups[n].visible = n === seen; setParts(seen, seen === 'frame' ? (fly ? data.frame.total : T) : jointT, still, away); iris.frame.set(r[0] * U, r[1] * U); iris.joint.set(r2[0] * U, r2[1] * U);
      const [c0, c1] = CUT[seen] ?? [99, 99], cx = seen === 'frame' ? 1e5 : jointInside > 0.001 ? groups[seen].position.x + lerp(c0, c1, smooth(jointInside)) * U : 1e5; plane.constant = cx; show.value = seen === 'frame' ? 0 : smooth(jointInside * 1.4); if (seen !== 'frame') for (const it of items[seen]) if (it.o.visible) it.face((cx - groups[seen].position.x - it.o.position.x) / U);
      view.target.set(cur[0] * U, cur[1] * U, cur[2] * U); view.az = cur[3] * RAD + orbit; view.el = cur[4] * RAD; view.dist = cur[5] * U; view.fit = cur[6]; view.fov = own?.[7] ?? 30;
      const turn = view.az + stage.user.az - HOME; stage.light(MID.copy(view.target), clamp(cur[5] * 0.42, 34, 98) * U); key.shadow.normalBias = cur[5] > 160 ? 2.4 : 0.9; key.position.sub(MID).applyAxisAngle(UPZ, turn).add(MID); rim.position.copy(rim0).applyAxisAngle(UPZ, turn).add(MID); rim.target.position.copy(MID); scene.environmentRotation.set(0, 0, turn); stage.look(view, dt); stage.render();
    },
    /** Place on the screen of a point (layers) of a view; with a part it moves with that part. `there`: the part has come into the picture. */
    project(k, q, id, T) { const a = place(k); V.set(q[0] + a[0], q[1] + a[1], q[2] + a[2]); const it = id && items[k].find((i) => i.p.id === id); let there = true; if (it) { there = !it.p.path || T > it.p.at + 0.3; offset(it.p, T, o3); V.x += o3[0]; V.y += o3[1]; V.z += o3[2]; } V.multiplyScalar(U).project(stage.camera); const [w, h] = stage.size; return { x: (V.x + 1) * 0.5 * w, y: (1 - V.y) * 0.5 * h, there }; },
    warm: () => stage.prepare(),
    dispose() { stage.dispose(); },
  };
}
