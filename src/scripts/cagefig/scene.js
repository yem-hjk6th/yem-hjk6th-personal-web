// The four cages around the same nozzle, the bead on the board and what each camera pair sees. World: mm, z up, board at z = 0.
// The head keeps its orientation while it follows the path, so the side on which the fresh bead lies changes.
import { AdditiveBlending, BufferAttribute, BufferGeometry, DoubleSide, DynamicDrawUsage, Group, LineBasicMaterial, LineSegments, Matrix4, Mesh, MeshStandardMaterial, PlaneGeometry, Quaternion, ShaderMaterial, Vector2, Vector3, Vector4 } from 'three';
import { openStage } from '../printcell/stage.js';
import { buildArm, material, materials } from '../printcell/arm.js';
import { smooth } from '../printcell/pack.js';
import { readCages } from './read.js';
import { at, LOOP, PAIRS, sees, stations } from './path.js';

const H = 1.06, W = 5.25, NEAR = 12.5, FAR = 24.5, GAP = 46, FADE = 0.9; // bead height and width, the strip that a camera reads behind the nozzle, free stretch in front of the nozzle; seconds in which the bead of an older version goes
const AXIS = [2.147, 0.264], TURN = (24 * Math.PI) / 180; // axis of the rings; in the four-pair cage the borescopes sit 24 degrees further round
// The camera bodies of the head model move into the real cages: circuit board under the four pegs of each frame. Lens centres after the move.
const SEAT = [[0.003431, -0.01345, -0.000556, 0.999904, 5.069, 0.862, -10.237], [0.001484, 0.002208, 0.000258, 0.999996, 5.514, 0.025, -11.296]].map(([x, y, z, w, a, b, c]) => new Matrix4().makeRotationFromQuaternion(new Quaternion(x, y, z, w)).setPosition(a, b, c));
const LENS = [new Vector3(97.94, 0, 37.99), new Vector3(-93.67, 0, 37.98)];
const HEAD = ['nozzle', 'heater', 'barrel', 'screw', 'melt', 'screw_pellets', 'coupling', 'housing', 'housing_disc', 'clamp_screws', 'cage_screws', 'motor_plate', 'thermocouple']; // no feed pipe here, so no feed block either: its open port would hang in the dark
const PROFILE = [-1, -0.97, -0.86, -0.62, -0.25, 0.25, 0.62, 0.86, 0.97, 1].map((u) => [u, (1 - Math.abs(u) ** 3.2) ** (1 / 2.4)]);

// ---- materials of the cages and sensors: cut at two heights (for the change from one version to the next), new parts can light up
function dress(name, u) {
  const m = material(name).clone(); m.customProgramCacheKey = () => `cage-${name}`;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aOcc, aNew; varying float vOcc, vNew, vH; varying vec3 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOcc = aOcc; vNew = aNew; vH = position.z; vAt = position;\n#ifdef USE_INSTANCING\nvH = (instanceMatrix * vec4(position, 1.)).z;\n#endif');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vOcc, vNew, vH; varying vec3 vAt; uniform float uLo, uHi, uEdge, uNew, uOn; uniform vec2 uFade; uniform vec4 uSpot;')
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (vH < uLo || vH > uHi) discard;')
      .replace('#include <opaque_fragment>', 'outgoingLight *= mix(.12, 1., vOcc * vOcc); vec3 fromSpot = vAt - uSpot.xyz; float spot = uSpot.w * exp(-dot(fromSpot, fromSpot) / 60.); outgoingLight = outgoingLight * (1. + spot) + vec3(.26) * spot; outgoingLight = mix(outgoingLight, outgoingLight * 1.5 + vec3(.27), vNew * uNew); outgoingLight += vec3(.10, .20, .40) * uOn * (.35 + .65 * vOcc); outgoingLight += vec3(1.) * uEdge * exp(-min(abs(vH - uLo), abs(vH - uHi)) * .8); outgoingLight *= 1. - smoothstep(uFade.x, uFade.y, vH);\n#include <opaque_fragment>');
  };
  return m;
}
const skin = (fade = [900, 999]) => ({ uLo: { value: -99 }, uHi: { value: 999 }, uEdge: { value: 0 }, uNew: { value: 0 }, uOn: { value: 0 }, uFade: { value: new Vector2(...fade) }, uSpot: { value: new Vector4() } }); // uSpot: a small light, its place in the part and its strength
const named = (m) => Object.keys(materials).find((k) => materials[k] === m) ?? 'black';
const flag = (g, f) => { const p = g.attributes.position, a = new Float32Array(p.count); for (let i = 0; i < p.count; i++) a[i] = f(p.getX(i), p.getY(i), p.getZ(i)) ? 1 : 0; const o = new BufferGeometry(); for (const k in g.attributes) o.setAttribute(k, g.attributes[k]); o.setIndex(g.index); o.setAttribute('aNew', new BufferAttribute(a, 1)); return o; };
const seat = (g, k) => { const o = g.clone(); o.applyMatrix4(SEAT[k]); return o; };
const part = (g, keep) => { const p = g.attributes.position, i = g.index.array, out = []; for (let k = 0; k < i.length; k += 3) if (keep(p.getX(i[k]), p.getY(i[k]), p.getZ(i[k]))) out.push(i[k], i[k + 1], i[k + 2]); const o = new BufferGeometry(); for (const n in g.attributes) o.setAttribute(n, g.attributes[n]); o.setIndex(out); return o; };

// ---- bead and the strip that was read, both revealed by the distance travelled (age: mm behind the nozzle)
// uOld, one per bead of an older version, which stays in its place: [begins, ends, what is left of it 0..1, its strip ends]
const WAY = `uniform float uS, uLaid; uniform vec4 uOld[3]; float ahead(float age) { return 1. - smoothstep(${(LOOP - GAP - 50).toFixed(1)}, ${(LOOP - GAP).toFixed(1)}, age); }`; // the start of the round goes softly before the nozzle comes back to it
function track(uniforms) {
  const st = stations(), n = st.length, m = PROFILE.length, pos = [], nor = [], s = [], d = [], idx = [], bp = [], bs = [], bd = [], bv = [], bi = [];
  st.forEach((q, k) => {
    const o = at(Math.min(q, LOOP - 1e-6)), nx = -Math.sin(o.travel), ny = Math.cos(o.travel), dx = Math.cos(o.trail), dy = Math.sin(o.trail);
    PROFILE.forEach(([u, v], j) => {
      const a = PROFILE[Math.max(0, j - 1)], b = PROFILE[Math.min(m - 1, j + 1)]; let e = -(b[1] - a[1]) * H, c = (b[0] - a[0]) * (W / 2); const l = Math.hypot(e, c); e /= l; c /= l;
      pos.push(o.x + nx * u * (W / 2), o.y + ny * u * (W / 2), v * H); nor.push(nx * e, ny * e, c); s.push(q); d.push(dx, dy);
    });
    for (const v of [-1, 1]) { bp.push(o.x + nx * v * 13, o.y + ny * v * 13, 0.08); bs.push(q); bd.push(dx, dy); bv.push(v); }
    if (k) { for (let j = 0; j < m - 1; j++) { const A = (k - 1) * m + j, B = k * m + j; idx.push(A, B, A + 1, A + 1, B, B + 1); } const A = (k - 1) * 2; bi.push(A, A + 2, A + 1, A + 1, A + 2, A + 3); }
  });
  const geo = (o, i) => { const g = new BufferGeometry(); for (const [k, [a, c]] of Object.entries(o)) g.setAttribute(k, new BufferAttribute(new Float32Array(a), c)); g.setIndex(i); return g; };
  const bead = new MeshStandardMaterial({ color: 0xf2c14e, roughness: 0.32, metalness: 0.06, transparent: true }); bead.customProgramCacheKey = () => 'cage-bead';
  bead.onBeforeCompile = (h) => {
    Object.assign(h.uniforms, uniforms); h.vertexShader = h.vertexShader.replace('#include <common>', '#include <common>\nattribute float aS; varying float vS;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvS = aS;');
    h.fragmentShader = h.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vS; ${WAY}`).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      float age = mod(uS - vS, ${LOOP.toFixed(4)}), there = age < uLaid ? 1. : 0.; for (int i = 0; i < 3; i++) if (age >= uOld[i].x && age < uOld[i].y) there = max(there, uOld[i].z); there *= ahead(age); if (there < .004) discard; diffuseColor.a = there;
      totalEmissiveRadiance += diffuseColor.rgb * (.06 + .7 * exp(-age * .05));`);
  };
  const band = new ShaderMaterial({ transparent: true, depthWrite: false, side: DoubleSide, uniforms, vertexShader: 'attribute float aS, aV; attribute vec2 aD; varying float vS, vV; varying vec2 vD; void main() { vS = aS; vV = aV; vD = aD; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `${WAY} uniform float uRead, uN, uOldN[3]; varying float vS, vV; varying vec2 vD; float covers(float n, vec2 d) { return n < 1.5 ? step(.7071, d.x) : n < 2.5 ? step(.7071, abs(d.x)) : 1.; } // by one, two or four pairs
      void main() { float age = mod(uS - vS, ${LOOP.toFixed(4)}); if (age < ${NEAR.toFixed(1)}) discard; vec2 d = normalize(vD); float on = covers(uN, d) * smoothstep(0., 9., uRead - age);
        for (int i = 0; i < 3; i++) if (age > uOld[i].x) on = max(on, covers(uOldN[i], d) * uOld[i].z * smoothstep(0., 9., uOld[i].w - age) * smoothstep(0., 9., age - uOld[i].x)); on *= ahead(age); if (on < .004) discard;
        float r = abs(vV) * 2., w = fwidth(r) * .75, e = 1. - smoothstep(.10, .10 + w * 2., abs(r - 1.)), a = mix(.42 * exp(-max(0., r - 1.) * 3.6) * (1. - smoothstep(1.5, 2., r)), .95, e); gl_FragColor = vec4(mix(vec3(.366, .578, 1.), vec3(.64, .784, 1.), e), a * on); }` });
  return [new Mesh(geo({ position: [pos, 3], normal: [nor, 3], aS: [s, 1] }, idx), bead), new Mesh(geo({ position: [bp, 3], aS: [bs, 1], aD: [bd, 2], aV: [bv, 1] }, bi), band)];
}

function board(u) { // dark board with a 10 / 50 mm grid in a pool of light, no edge
  const m = new MeshStandardMaterial({ color: 0x26272b, roughness: 0.82, metalness: 0.05 }); m.customProgramCacheKey = () => 'cage-board';
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position.xy;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vP; uniform vec2 uAt;
      float gridLine(vec2 p, float w) { vec2 f = abs(fract(p - .5) - .5), d = fwidth(p); vec2 g = 1. - smoothstep(vec2(0.), d * w + 1e-5, f); return max(g.x, g.y) * (1. - smoothstep(.25, .6, max(d.x, d.y))); }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(.085, .088, .095) * (gridLine(vP / 50., 1.1) * .5 + gridLine(vP / 10., 1.) * .22);')
      .replace('#include <opaque_fragment>', 'outgoingLight *= smoothstep(250., 90., length(vP - uAt));\n#include <opaque_fragment>');
  };
  const b = new Mesh(new PlaneGeometry(900, 900), m); b.receiveShadow = true; return b;
}

// ring on the board around the nozzle: blue where a pair would have the fresh bead in its quarter
function ring() {
  const u = { uP: { value: [0, 1, 2, 3].map(() => new Vector2()) }, uN: { value: 1 }, uOn: { value: new Float32Array(4) }, uA: { value: 1 } };
  const m = new Mesh(new PlaneGeometry(150, 150), new ShaderMaterial({ transparent: true, depthWrite: false, uniforms: u, vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform vec2 uP[4]; uniform int uN; uniform float uOn[4], uA; varying vec2 vP;
      void main() { float r = length(vP), w = fwidth(r); vec2 d = vP / r; float ring = smoothstep(58. - w, 58. + w, r) * (1. - smoothstep(62. - w, 62. + w, r)), thin = smoothstep(1.4 + w, 1.4 - w, abs(r - 60.) * 2.4); vec4 c = vec4(vec3(.62), thin * .32);
        for (int i = 0; i < 4; i++) if (i < uN) { float a = dot(d, uP[i]); float in4 = smoothstep(.7071 + .012, .7071 + .03, a); c = mix(c, vec4(.64, .784, 1., ring * mix(.42, 1., uOn[i])), in4); }
        gl_FragColor = vec4(c.rgb, c.a * uA); }` })); m.renderOrder = 2; return m;
}

// what one camera reads: a fan from its lens to the strip behind the nozzle
function fan(o) {
  const g = new BufferGeometry(), p = new BufferAttribute(new Float32Array(54), 3).setUsage(DynamicDrawUsage), e = new BufferGeometry(), q = new BufferAttribute(new Float32Array(48), 3).setUsage(DynamicDrawUsage), f = []; for (let i = 0; i < 4; i++) f.push(1, 0, 0); f.push(...Array(6).fill(-1));
  g.setAttribute('position', p); g.setAttribute('aF', new BufferAttribute(new Float32Array(f), 1)); e.setAttribute('position', q);
  const m = new Mesh(g, new ShaderMaterial({ transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending, uniforms: { uA: { value: 0 } }, vertexShader: 'attribute float aF; varying float vF; void main(){ vF = aF; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'uniform float uA; varying float vF; void main(){ float a = vF < -.5 ? .34 : mix(.10, .40, vF * vF); gl_FragColor = vec4(vec3(.366, .578, 1.) * a * uA, 1.); }' }));
  const l = new LineSegments(e, new LineBasicMaterial({ color: 0xa3c8ff, transparent: true, opacity: 0, depthWrite: false })); l.renderOrder = m.renderOrder = 6; l.frustumCulled = m.frustumCulled = false;
  const c = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]], z = 0.25;
  return { g: new Group().add(m, l), a: 0, dir: 0, set(dir, a) {
    const x = Math.cos(dir), y = Math.sin(dir); [[NEAR, -6.5], [FAR, -6.5], [FAR, 6.5], [NEAR, 6.5]].forEach(([r, t], i) => { c[i][0] = x * r - y * t; c[i][1] = y * r + x * t; c[i][2] = z; });
    const P = p.array, E = q.array; let k = 0, j = 0; for (let i = 0; i < 4; i++) { const a1 = c[i], a2 = c[(i + 1) % 4]; P.set([o.x, o.y, o.z, ...a1, ...a2], k); k += 9; E.set([...a1, ...a2, o.x, o.y, o.z, ...a1], j); j += 12; } P.set([...c[0], ...c[1], ...c[2], ...c[0], ...c[2], ...c[3]], k);
    p.needsUpdate = q.needsUpdate = true; m.material.uniforms.uA.value = 1.25 * a; l.material.opacity = 0.8 * Math.min(1, a);
  } };
}

export async function createCageScene(canvas, quality, pack, cages) {
  const stage = await openStage(canvas, quality), { scene, camera } = stage, G = readCages(cages), rig = new Group(); scene.add(rig);
  const tr = { uS: { value: 0 }, uLaid: { value: 0 }, uRead: { value: 0 }, uN: { value: 1 }, uOld: { value: [0, 1, 2].map(() => new Vector4()) }, uOldN: { value: new Float32Array(3) } }, old = [], spot = { uAt: { value: new Vector2() } }, floor = board(spot), [bead, band] = track(tr), arcs = ring();
  scene.add(floor, band, bead); bead.receiveShadow = true; bead.renderOrder = -1; band.renderOrder = 1; arcs.position.z = 0.12 - H; rig.add(arcs);
  const head = buildArm({ ...pack, head: { ...pack.head, parts: pack.head.parts.filter((p) => HEAD.includes(p.name) || /^(cam_bodies|cam_trims|lens_glass|bore_heads|bore_boots)/.test(p.name)) } }).tool; head.removeFromParent(); head.position.set(0, 0, 0); head.quaternion.identity();
  const sensors = [], turning = []; for (const m of [...head.children]) { if (/^(cam_|lens|bore_)/.test(m.name)) { sensors.push(m); m.removeFromParent(); } else if (/^(screw|coupling)/.test(m.name)) turning.push(m); } rig.add(head);

  const top = skin([146, 214]), worn = {}; head.traverse((m) => { if (m.isMesh) { const k = named(m.material); m.material = worn[k] ??= dress(k, top); } }); // the extruder fades out above the cage

  // one group per version; a version is a set of parts in the same frame
  const kinds = { cam: (n, x, y, z) => /^(cam|lens)/.test(n) && z > 30, bore: (n, x, y, z) => /^(bore|lens)/.test(n) && z < 32 && y > -10 && Math.abs(x) < (n === 'bore_heads' ? 38 : 99) }; // without the screws of the model's own cage
  const pairParts = (which) => sensors.flatMap((m) => Object.entries(kinds).map(([kind, f]) => ({ kind, mat: named(m.material), g: part(m.geometry, (x, y, z) => (which ? x < 0 : x > 0) && f(m.name, x, y, z)) })))
    .filter((q) => q.g.index.count).map((q) => (q.kind === 'cam' ? { ...q, g: seat(q.g, which) } : q));
  const first = pairParts(0), second = pairParts(1), new2 = (x, y, z) => x < -22 && z < 118 && Math.hypot(x - AXIS[0], y - AXIS[1]) > 40.4;
  const steps = PAIRS.map((pairs, k) => {
    const g = new Group(), u = skin(), mats = {}, pu = pairs.map(() => ({ ...u, uOn: { value: 0 } })), mat = (n, i) => (typeof i === 'object' ? dress(n, i) : (mats[n + (i ?? '')] ??= dress(n, i === undefined ? u : pu[i]))); g.visible = false; rig.add(g);
    const put = (geo, m = 'printed', a = 0, i) => { const o = new Mesh(geo, mat(m, i)); o.castShadow = m !== 'glass'; o.receiveShadow = true; if (a) { const h = new Group(); h.position.set(AXIS[0], AXIS[1], 0); h.rotation.z = a; o.position.set(-AXIS[0], -AXIS[1], 0); h.add(o); g.add(h); } else g.add(o); return o; };
    const all = (q) => flag(q, () => true), lit = {};
    if (k === 0) put(G.c1); else if (k === 3) { put(G.top); put(G.ear); put(G.ribs); put(G.fill); put(G.pil4); pairs.forEach((a, i) => put(i % 2 ? flag(G.q4, (x, y) => Math.hypot(x - AXIS[0], y - AXIS[1]) > 40.4) : G.q4, 'printed', a)); }
    else {
      put(G.top); put(k === 1 ? flag(G.low2, new2) : G.low2); lit.old = [put(G.slots)]; if (k === 1) put(G.ear);
      else { const gone = (lit.gone = { ...u, uHi: { value: 999 }, uEdge: { value: 0 } }), next = (lit.next = { ...u, uLo: { value: 999 }, uEdge: { value: 0 } }); lit.ear = put(G.ear, 'printed', 0, gone); lit.add = [G.ear, all(G.ribs), all(G.pil2), all(G.fill)].map((q) => put(q, 'printed', 0, next)); } // the broken ear and what comes in its place: each with a cut of its own
    }
    const fresh = (q, yes) => (yes ? all(q) : q);
    if (k === 3) pairs.forEach((a, i) => first.forEach((q) => put(fresh(q.g, i % 2), q.mat, a + (q.kind === 'bore' ? TURN : 0), i))); else { first.forEach((q) => put(q.g, q.mat, 0, 0)); if (k > 0) second.forEach((q) => put(fresh(q.g, k === 1), q.mat, 0, 1)); }
    const fans = pairs.map((a, i) => { const o = k === 3 ? LENS[0].clone() : LENS[i].clone(); if (k === 3) { o.x -= AXIS[0]; o.y -= AXIS[1]; o.applyAxisAngle(new Vector3(0, 0, 1), a); o.x += AXIS[0]; o.y += AXIS[1]; } const f = fan(o); f.dir = a; g.add(f.g); return f; });
    return { g, u, pu, fans, pairs, ...lit };
  });

  const target = new Vector3(0, 0, 46), wide = { target, az: -1.22, el: 0.6, dist: 545, fov: 30, fit: 1.28, reach: 190 };
  const views = [wide, wide, { target: new Vector3(), az: -0.8, el: 0.22, dist: 150, fov: 30, fit: 1.3, reach: 120 }, { ...wide }];
  let step = 0, from = -1, wipe = 1, glow = 0, time = 0, own = 0, dark = 0, turned = false, placed = false; steps[0].g.visible = true; // dark: bead laid before the lights of this version came on; turned: the visitor has turned the view in this step
  const api = {
    stage, views, steps, rig, old, get step() { return step; }, get changing() { return wipe < 1; },
    /** the next version; true: the bead (S: where it ends, laid: its length) now belongs to an older one */
    show(k, instant, S, laid) {
      if (k === step) return false; if (!instant && k === 2 && step === 1) steps[2].fans.forEach((f, i) => { f.a = steps[1].fans[i].a; f.dir = steps[1].fans[i].dir; }); /* the same cameras: their light fades */ const was = step, far = (k === 2) !== (step === 2), cut = !instant && !(k === 2 && step === 1); // the close-up opens on the version of the step before it: no cut
      if (instant) { old.length = 0; placed = false; } if (cut) { old.unshift({ end: S, laid: Math.min(laid, LOOP), read: Math.min(laid - dark, LOOP), n: steps[step].pairs.length, a: 1 }); old.length = Math.min(old.length, 3); } if (cut || instant) dark = 0;
      steps.forEach((s, i) => { s.g.visible = i === k || (cut && i === step); s.u.uLo.value = -99; s.u.uHi.value = 999; s.u.uEdge.value = 0; }); steps.forEach((s, i) => { if (i !== k) s.fans.forEach((f) => { f.a = 0; f.g.visible = false; }); }); from = cut ? step : -1; step = k; wipe = cut ? 0 : 1; glow = cut ? 1 : 0;
      if (far || step === 3 || was === 3) stage.leave(instant ? 0.01 : 1.2); if (far) { stage.user.az = stage.user.el = 0; stage.user.zoom = 1; } own = stage.user.az; turned = false; return cut;
    },
    /** S: distance travelled, laid: length of bead on the board, t: seconds since the step began */
    frame(dt, { S, laid, t, speed, calm }) {
      time += dt; const o = at(S), now = steps[step]; rig.position.set(o.x, o.y, H); if (wipe < 0.72) dark = laid; tr.uS.value = ((S % LOOP) + LOOP) % LOOP; tr.uLaid.value = laid; tr.uRead.value = laid - dark;
      for (let i = 0; i < 3; i++) { const q = old[i], b = q ? S - q.end : 0; if (q) q.a = Math.max(0, q.a - dt / FADE); tr.uOld.value[i].set(b, b + (q?.laid ?? 0), q ? smooth(q.a) : 0, b + (q?.read ?? 0)); tr.uOldN.value[i] = q?.n ?? 1; } while (old.length && !old[old.length - 1].a) old.pop();
      now.pairs.forEach((a, i) => arcs.material.uniforms.uP.value[i].set(Math.cos(a), Math.sin(a))); tr.uN.value = arcs.material.uniforms.uN.value = now.pairs.length;
      const lead = laid > NEAR + 2 ? sees(now.pairs, o.trail) : -1, still = step === 2 || wipe < 0.72 ? 0 : 1; // no light before the cut has passed the new lenses
      now.fans.forEach((f, i) => { const on = lead === i ? 1 : 0; f.a += ((on ? 1 : 0.16) * still - f.a) * (1 - Math.exp(-dt * 12)); const d = Math.atan2(Math.sin((on ? o.trail : now.pairs[i]) - f.dir), Math.cos((on ? o.trail : now.pairs[i]) - f.dir)); f.dir += d * (1 - Math.exp(-dt * (on ? 26 : 9))); f.set(f.dir, f.a); f.g.visible = f.a > 0.01; arcs.material.uniforms.uOn.value[i] = f.a; now.pu[i].uOn.value = Math.max(0, f.a - 0.16) / 0.84; });
      // change of version: a cut runs down the cage, the new version is above it
      if (wipe < 1) { wipe = Math.min(1, wipe + dt / 0.95); const z = 190 - 196 * smooth(wipe), e = wipe < 1 ? 1 : 0, old = steps[from]; now.u.uLo.value = z; now.u.uEdge.value = e; if (old) { old.pu.forEach((q) => { q.uOn.value *= Math.exp(-dt * 12); }); old.u.uHi.value = z; if (old.gone) old.gone.uHi.value = z; old.u.uLo.value = -99; old.u.uEdge.value = 0; if (wipe >= 1) { old.g.visible = false; old.u.uHi.value = 999; } } if (wipe >= 1) now.u.uLo.value = -99; } else { now.u.uLo.value = -99; now.u.uHi.value = 999; now.u.uEdge.value = 0; }
      // the ear of v1.3 breaks and stands still under a small light; then a cut runs down, above it is v1.4 with its ribs
      if (step === 2) {
        const off = smooth((t - 1.1) / 0.22), c = calm ? 1 : Math.max(0, Math.min(1, (t - 2.85) / 0.45)), z = 188 - 84 * smooth(c), { ear, gone, next } = now, a = 0.2 * off, px = 52.1, pz = 139.6;
        ear.visible = z > 138; ear.rotation.y = a; ear.position.set(px - Math.cos(a) * px - Math.sin(a) * pz + off * 2, 0, pz + Math.sin(a) * px - Math.cos(a) * pz + off * 4); now.old.forEach((m) => { m.visible = c < 0.5; }); now.add.forEach((m) => { m.visible = c > 0; });
        gone.uHi.value = c > 0 ? z : 999; next.uLo.value = c < 1 ? (c > 0 ? z : 999) : -99; gone.uEdge.value = next.uEdge.value = c > 0 && c < 1 ? 1 : 0; now.u.uSpot.value.set(50, -15, 139.6, off * (1 - smooth((t - 2.85) / 0.3)));
        now.u.uNew.value = calm ? 0 : 1 - smooth((t - 4) / 0.8);
      } else { if (wipe >= 1) glow = Math.max(0, glow - dt / 1.4); now.u.uNew.value = calm ? 0 : smooth(Math.min(1, glow * 1.8)); }
      const f = top.uFade.value, e = 1 - Math.exp(-dt * 4), near = step === 2 ? 1 : 0; f.x += (146 + 40 * near - f.x) * e; f.y += (214 + 40 * near - f.y) * e;
      for (const m of turning) m.rotation.z += dt * speed * 0.03;
      // the view goes along with half of the motion
      const k = placed ? 1 - Math.exp(-dt * 3) : 1; placed = true; target.x += (o.x * 0.42 - target.x) * k; target.y += (o.y * 0.26 - target.y) * k; views[2].target.set(o.x + 44, o.y - 8, 149);
      turned ||= Math.abs(stage.user.az - own) > 0.01; if (!turned) views[3].az = -1.22 + 0.37 * (1 + Math.cos((2 * Math.PI * (S - 566)) / LOOP)); // four pairs: the view swings with the path, so that the pair behind the extruder is seen at its turn (S = 566)
      const v = views[step]; spot.uAt.value.set(v.target.x, v.target.y); arcs.material.uniforms.uA.value = 1; stage.light(v.target, v.reach); stage.look(v, dt); stage.render(); return lead;
    },
    /** screen position (px) of a point in the head's frame */
    project(p) { const v = new Vector3(...p).add(rig.position).project(camera), [w, h] = stage.size; return [(v.x + 1) * 0.5 * w, (1 - v.y) * 0.5 * h]; },
    async warm() { const vis = steps.map((s) => s.g.visible); steps.forEach((s) => { s.g.visible = true; }); stage.look(views[0], 1); await stage.prepare(); steps.forEach((s, i) => { s.g.visible = vis[i]; }); },
    dispose() { stage.dispose(); },
  };
  return api;
}
