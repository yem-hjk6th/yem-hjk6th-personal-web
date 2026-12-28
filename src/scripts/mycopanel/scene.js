// One set-up for three steps: three small samples of the compared toolpaths lie on the table, the arm behind them lays the large panel, and the panel is grown over. World: robot base, mm, z up.
import { BoxGeometry, DataTexture, DirectionalLight, FloatType, Group, LinearFilter, Mesh, MeshStandardMaterial, NearestFilter, PlaneGeometry, Quaternion, RedFormat, Vector3, Vector4 } from 'three';
import { buildArm } from '../printcell/arm.js';
import { clamp, lerp, smooth } from '../printcell/pack.js';
import { openStage } from '../printcell/stage.js';
import { inSlices, rest } from '../slices.js';
import { reach } from '../layerprint/reach.js';
import { HOSE_START, FLANGE, REACH, buildExtruder, buildHose } from './extruder.js';
import { fibreTexture } from './fibres.js';
import { FIELD, HALF, LAYER, LAYERS, OUTSIDE, PITCH, RAIL, ROUND, fieldUniforms, order } from './field.js';
import { FOCUS, GROWN, PASTE, bakeMaps, buildMesh, buildSkin, buildThreads, growThreads } from './growth.js';
import { PATTERNS, SQUARE, distances } from './patterns.js';
import { rounded, strandGeometry, strandMaterial } from './strand.js';

export const PANEL = new Vector3(775.209, -16.999, 133), WEEKS = 4; // centre of the pattern; the mesh lies 2 mm under the first nozzle height of the program
const BED = 108, TILE = { x: 1192, z: BED + 5, step: 122, order: ['algorithmic', 'kangaroo', 'hilbert'], side: 100 }, SPEED = 130; // mm per second on screen
export const STEPS = ['space', 'print', 'growth'], CHOSEN = 2; // the third sample, Hilbert, is the path of the large panel

export async function createPanel({ canvas, model, quality, threads = 34000 }) {
  const stage = await openStage(canvas, quality), { scene, renderer } = stage, field = fieldUniforms(), key = scene.children.find((o) => o instanceof DirectionalLight && o.castShadow);
  const linear = !!renderer.extensions.get('OES_texture_float_linear'); if (!linear) field.uArrive.value.minFilter = field.uArrive.value.magFilter = NearestFilter;

  await rest(); { const t = await fibreTexture(quality.shadow < 2048 ? 512 : 1024, rest); field.uFibre.value = t.felt; field.uSlope.value = t.slope; } const dropMaps = await bakeMaps(stage, field, quality.shadow < 2048 ? 1024 : 2048); await rest();

  // ---- table: a dark block under a pool of light that ends in the black of the page
  const uLamp = { value: new Vector4(790, -10, 330, 900) }, dark = (key_, o) => { const m = new MeshStandardMaterial({ roughness: 0.62, metalness: 0.1, dithering: true, ...o }); m.customProgramCacheKey = () => `myco dark ${key_}`; m.onBeforeCompile = (s) => { s.uniforms.uLamp = uLamp; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(position, 1.)).xyz;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; uniform vec4 uLamp;').replace('#include <opaque_fragment>', '{ float k = 1. - smoothstep(uLamp.z, uLamp.w, length(vW.xy - uLamp.xy)); outgoingLight *= k * k; }\n#include <opaque_fragment>'); }; return m; };
  const block = new Mesh(new BoxGeometry(1218, 610, BED), dark('block', { color: 0x101114 })); block.position.set(790.5, -24.5, BED / 2); block.castShadow = block.receiveShadow = true; // the base of the set-up file
  const floor = new Mesh(new PlaneGeometry(6000, 6000), dark('floor', { color: 0x0d0e10, roughness: 0.9 })); floor.receiveShadow = true; scene.add(block, floor);

  // ---- the large panel: black board, wooden frame, steel mesh, strands
  const panel = new Group(); panel.position.copy(PANEL); scene.add(panel);
  const wood = new MeshStandardMaterial({ color: 0x7d6a52, roughness: 0.82 }), board = new Mesh(new BoxGeometry(2 * OUTSIDE + 8, 2 * OUTSIDE + 8, 6), dark('board', { color: 0x0b0b0c, roughness: 0.35 })), frame = new Mesh(new BoxGeometry(2 * OUTSIDE, 2 * OUTSIDE, 18.6), wood); board.position.z = -22; frame.position.z = -9.5; for (const o of [board, frame]) { o.castShadow = o.receiveShadow = true; panel.add(o); }
  wood.customProgramCacheKey = () => 'myco wood'; wood.onBeforeCompile = (s) => { Object.assign(s.uniforms, field); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW;\n${FIELD}`).replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= .62 + .5 * vn(vec2((vW.x + vW.y) * .03, vW.z * .9 + 4.)) + .2 * vn(vec2((vW.x + vW.y) * .12, vW.z * 3.4));').replace('#include <opaque_fragment>', 'outgoingLight *= pool(vW.xy);\n#include <opaque_fragment>'); };
  const uDeep = { value: 1 }, mesh = buildMesh({ ...field, uDeep }); panel.add(mesh);
  const nodes = order.map(([i, j]) => [i * PITCH - HALF, j * PITCH - HALF]), forth = rounded(nodes, ROUND), back = [...forth].reverse(), layers = Array.from({ length: LAYERS }, (_, l) => (l % 2 ? back : forth)); // the program runs every second layer backwards; its 45 mm run-in outside the pattern is left out
  await rest(); const rails = strandGeometry(layers, { half: RAIL / 2, height: LAYER }), end = new Vector4(), mat = strandMaterial({ key: 'paste', uniforms: field, ...PASTE }), grown = strandMaterial({ key: 'grown', uniforms: field, ...GROWN }); mat.uniforms.uEnd.value = grown.uniforms.uEnd.value = end;
  const strands = new Mesh(rails.geometry, mat.material); strands.customDepthMaterial = mat.depth; strands.castShadow = strands.receiveShadow = true; strands.frustumCulled = false; panel.add(strands);
  await rest(); const skin = buildSkin(field, quality.shadow < 2048 ? 220 : 300), hair = buildThreads(field); panel.add(skin, hair.mesh);
  strands.renderOrder = 1; skin.renderOrder = 1.5; mesh.renderOrder = 2; for (const o of [board, frame, block]) o.renderOrder = 3; floor.renderOrder = 4; // what lies in front is drawn first, hidden pixels are then skipped

  // ---- three small samples, seen from above; the surface that the strands leave free is gold
  const tiles = new Group(); scene.add(tiles); const GN = 320;
  const lit = (m, uLit) => { m.customProgramCacheKey = () => 'myco lit'; m.onBeforeCompile = (s) => { s.uniforms.uLit = uLit; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uLit;').replace('#include <opaque_fragment>', 'outgoingLight *= uLit;\n#include <opaque_fragment>'); }; return m; }, sample = async (k, i) => {
    const p = PATTERNS.find((q) => q.key === k), path = p.path(), half = p.rail / 2, D = await inSlices(distances(path, GN)), g = new Group(), h = 2, n = 3, uLit = { value: 0 }; g.position.set(TILE.x, PANEL.y + (i - 1) * TILE.step, TILE.z); g.rotation.z = Math.PI / 2;
    const base = new Mesh(new BoxGeometry(TILE.side, TILE.side, 5), lit(new MeshStandardMaterial({ color: 0x24262b, roughness: 0.7, metalness: 0.1, transparent: true }), uLit)); base.position.z = -2.55; base.castShadow = base.receiveShadow = true;
    const tex = new DataTexture(D, GN, GN, RedFormat, FloatType); tex.minFilter = tex.magFilter = linear ? LinearFilter : NearestFilter; tex.needsUpdate = true; const uD = { value: tex };
    const uHalf = { value: half };
    const gold = new Mesh(new PlaneGeometry(SQUARE, SQUARE), new MeshStandardMaterial({ color: 0x2b2d33, roughness: 0.6, metalness: 0.05, transparent: true })); gold.receiveShadow = true; gold.material.customProgramCacheKey = () => 'myco gold';
    gold.material.onBeforeCompile = (s) => { Object.assign(s.uniforms, { uD, uHalf, uLit }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vQ;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvQ = uv;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vQ; uniform sampler2D uD; uniform float uHalf, uLit;').replace('#include <opaque_fragment>', `float d_ = texture2D(uD, vQ).r;
      outgoingLight = mix(outgoingLight * .35, mix(vec3(.60, .26, .018), vec3(.92, .555, .080), smoothstep(uHalf - .5, uHalf + 1.7, d_)), smoothstep(uHalf - .41, uHalf - .19, d_)); outgoingLight *= uLit;\n#include <opaque_fragment>`); };
    const S = strandGeometry(Array.from({ length: n }, () => path), { half, height: h }), M = strandMaterial({ key: 'tile', transparent: true, uniforms: { uLit, ...field }, decl: `uniform float uLit;\n${FIELD}`,
      color: 'diffuseColor.rgb = mix(vec3(.27, .23, .19), vec3(.37, .325, .27), vn(vAt.xy * 3.7 + vAt.z * 2.) * .7 + vn(vAt.xy * 9. + vAt.z * 4.) * .3) * mix(.6, 1., smoothstep(0., 4., vAt.z));',
      normal: '{ float h = vn(vAt.xy * 4.6 + vAt.z * 4.) * .16 + vn(vAt.xy * 1.3) * .2; vec3 a = dFdx(-vViewPosition), b = dFdy(-vViewPosition), R1 = cross(b, normal), R2 = cross(normal, a); float D = dot(a, R1); normal = normalize(abs(D) * normal - sign(D) * (dFdx(h) * R1 + dFdy(h) * R2)); }',
      light: 'outgoingLight += vec3(.89, .47, .055) * exp(-max(vAt.z, 0.) * .5) * .85 * (1. - clamp(vN0.z, 0., 1.)); outgoingLight *= uLit;' }); // gold light on the foot of the strands
    M.uniforms.uEnd.value = new Vector4(0, 0, 0, 1e6); const s = new Mesh(S.geometry, M.material); s.customDepthMaterial = M.depth; s.castShadow = s.receiveShadow = true; g.add(base, gold, s); tiles.add(g);
    return { key: k, group: g, uLit, length: S.length / n, rail: p.rail, show(a) { g.visible = a > 0.01; if (g.visible) for (const o of g.children) o.material.opacity = a; } };
  }, samples = [];
  for (const [i, k] of TILE.order.entries()) { await rest(); samples.push(await sample(k, i)); }

  // ---- arm with the paste extruder
  await rest(); const arm = buildArm(model); arm.tool.position.set(FLANGE, 0, REACH); await rest(); const ext = buildExtruder(); arm.tool.add(ext.root); scene.add(arm.root); arm.root.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  await rest(); const hose = buildHose(9); scene.add(hose.mesh);
  const facing = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), (-9 * Math.PI) / 180), home = [0, -0.55, 1.35, 0, -0.8, 0], q6 = home.slice(), pos = new Vector3(), tmp = new Vector3();
  const pose = (p, seed) => { for (let i = 0; i < 6; i++) q6[i] = seed[i]; return reach(arm, q6, p, facing); };
  arm.root.updateMatrixWorld(true); pose(PANEL.clone().setZ(200), home); const middle = q6.slice(); const PARK = new Vector3(560, 60, 520);
  const S = { step: 'space', s: 0, park: 1, pick: 0, push: 0, fly: 1, week: 0, sink: null, met: true, len: rails.length, SPEED }; // park: 1 = the arm waits above the table, 0 = the nozzle is at the strand; pick: the other two samples go dark; push: the camera goes to the chosen one; fly: from there on to the large panel; sink: how low the camera of the growth stands, null = by the week
  const tip = new Vector3(), e3 = new Vector3();
  function setPrint() {
    const l = rails.cut(S.s, e3); S.layer = l; end.set(e3.x, e3.y, 0, S.s >= rails.length - 1e-3 ? rails.length + 1e3 : S.s); tip.copy(e3).add(PANEL);
    const u = S.park; pos.copy(tip); if (u > 0) { const up = smooth(clamp(u / 0.35)), away = smooth(clamp((u - 0.25) / 0.75)); pos.z += 50 * up; pos.lerp(PARK, away); } S.met = pose(pos, middle);
    // hose: elbow -> holder beside the arm's elbow -> down behind the base
    arm.root.updateMatrixWorld(true); const H = hose.points, T = ext.root.matrixWorld, L3 = arm.nodes.link_3.matrixWorld, L1 = arm.nodes.link_1.matrixWorld;
    H[0].set(...HOSE_START).applyMatrix4(T); H[1].set(HOSE_START[0] - 34, HOSE_START[1] + 26, HOSE_START[2] + 40).applyMatrix4(T); H[2].set(HOSE_START[0] - 92, HOSE_START[1] + 34, HOSE_START[2] + 128).applyMatrix4(T); H[4].set(20, 128, 60).applyMatrix4(L3); H[3].lerpVectors(H[2], H[4], 0.5); H[3].z += 16; H[5].set(-150, 150, 40).applyMatrix4(L3); H[6].set(-260, 215, 330).applyMatrix4(L1); H[7].set(-420, 250, 60).applyMatrix4(L1); H[8].set(-560, 280, -120).applyMatrix4(L1); hose.update();
  }

  // ---- camera
  const world = (x, y, z) => new Vector3(PANEL.x + x, PANEL.y + y, PANEL.z + z), mix = (a, b, u) => ({ target: a.target.clone().lerp(b.target, u), az: lerp(a.az, b.az, u), el: lerp(a.el, b.el, u), dist: a.dist * (b.dist / a.dist) ** u, fov: lerp(a.fov, b.fov, u), fit: lerp(a.fit, b.fit, u) }), set = (v) => ({ ...v, dist: v.dist * Math.max(1, (v.fit * stage.size[1]) / stage.size[0]), fit: 0 }); // set: the distance for the shape of this picture
  const V = {
    nozzle: { target: world(0, 0, 14), az: 0.66, el: 0.30, dist: 330, fov: 30, fit: 1.35 }, cell: { target: world(-60, -10, 95), az: 0.62, el: 0.40, dist: 1250, fov: 30, fit: 1.35 },
    space: { target: new Vector3(TILE.x, PANEL.y, TILE.z), az: 0.0, el: 1.38, dist: 500, fov: 30, fit: 1.55 }, pick: { target: new Vector3(), az: 0, el: 1.0, dist: 285, fov: 30, fit: 1.3 }, // from above; at the chosen sample
    close: { target: world(FOCUS[0], FOCUS[1], 3), az: 0.62, el: 0.60, dist: 165, fov: 30, fit: 1.3 }, whole: { target: world(27, 18, 0), az: 0.50, el: 0.96, dist: 965, fov: 30, fit: 1.3 },
  }, view = { ...V.nozzle, target: V.nozzle.target.clone() };
  const from = new Vector4(), HIGH = new Vector3(0.42, -0.78, 1.25).normalize(), LOW = new Vector3(0.30, -1.0, 0.74).normalize(), sun = new Vector3();
  let low = 0, jump = false, seen = 'space', time = 0, far = 0, shift = 0, wide = 0, stacked = false, shine = 0, gen = growThreads(threads), ready = false, still = false, shadowKey = '', dim = 0; const lampAt = new Vector3(), fromAt = new Vector3(); let lampR = 320, fromR = 320;
  const grow = (ms) => { if (ready) return true; const a = performance.now(); for (;;) { const r = gen.next(); if (r.done) { hair.fill(r.value); ready = true; gen = null; return true; } if (performance.now() - a > ms) return false; } };

  // The samples stand in a row, with their numbers below them; in an upright picture one above the other, with the numbers on the right.
  function arrange(w, h) {
    const c = V.space, tan = Math.tan((c.fov * Math.PI) / 360); stacked = w / h < 1.2;
    // k: pixels per mm; y: how far the middle of the samples lies below the middle of the picture. Both grow with the picture, so that the still picture fits at every width. Kept free in full screen: 276 px for buttons, note, title and numbers, 164 px without buttons and note
    const k = stacked ? Math.min((h * 0.8685) / 3 / (TILE.side + 8), (w * 0.34) / TILE.side) : Math.min((w * 0.84) / (2 * TILE.step + TILE.side), (h - (wide ? 276 : 164)) / TILE.side), y = h * (stacked ? 0.049 : wide ? 0.058 : -0.045);
    const mid = TILE.x + (stacked ? 14 : 0); c.dist = h / (2 * tan * k); c.fit = 0; c.target.x = mid - y / k / Math.sin(c.el); // upright: the panel behind the samples stays out of the picture
    samples.forEach((t, i) => t.group.position.set(mid + (stacked ? (i - 1) * (TILE.side + 8) : 0), PANEL.y + (stacked ? TILE.side / 2 - w * 0.461 / k : (i - 1) * TILE.step), TILE.z)); const q = samples[CHOSEN].group.position; V.pick.target.set(q.x + (stacked ? 0 : 8), q.y + (stacked ? 38 : 0), q.z + 3); shadowKey = ''; // room for its number
  }

  return {
    stage, S, V, STEPS, CHOSEN, samples, rails, arm, q: q6, tip, pos, hair, skin, strands, mesh, ext, panel, tiles, field, uniforms: mat.uniforms,
    get ready() { return ready; }, grow, view,
    get busy() { return stage.user.held || stage.blending; },
    set far(v) { far = v; }, get far() { return far; },
    project(p) { tmp.copy(p).project(stage.camera); const [w, h] = stage.size; return [(tmp.x * 0.5 + 0.5) * w, (-tmp.y * 0.5 + 0.5) * h, tmp.z]; },
    /** words beside the picture (wide layout) or below it */
    resize(w, h, beside) { wide = beside; arrange(w, h); stage.resize(w, h); if (!wide) stage.camera.clearViewOffset(); renderer.getDrawingBufferSize(hair.uniforms.uRes.value); },
    get stacked() { return stacked; }, side: TILE.side, area: SQUARE,
    /** draws one picture of the present state */
    frame(dt, { drift = 1 } = {}) {
      time += dt * drift; const st = S.step; if (st !== seen) { seen = st; from.copy(field.uPool.value); fromAt.copy(lampAt); fromR = lampR; } const robot = st === 'print' || (st === 'space' && S.push > 0); arm.root.visible = hose.mesh.visible = robot; grow(st === 'growth' ? 14 : 4);
      setPrint(); field.uWeek.value = S.week; const wet = S.week > 0; skin.visible = wet && S.week > 0.3; hair.mesh.visible = wet; strands.material = st === 'growth' ? grown.material : mat.material; uDeep.value = clamp(S.s / (rails.length / LAYERS) - 0.6);
      let v; const sway = st === 'space' ? 0 : 0.05 * Math.sin(time * 0.21);
      if (st === 'print') { const k = jump || S.fly < 1 ? 1 : 1 - Math.exp(-dt * 1.6); V.nozzle.target.x += (tip.x - V.nozzle.target.x) * k; V.nozzle.target.y += (tip.y - V.nozzle.target.y) * k; V.nozzle.target.z += (tip.z + 12 - V.nozzle.target.z) * k; v = mix(V.nozzle, V.cell, far); if (S.fly < 1) v = mix(mix(V.space, set(V.pick), S.push), set(v), smooth(S.fly)); } else if (st === 'space') v = mix(V.space, set(V.pick), S.push); else { const u = S.sink ?? smooth(S.week / 2.7), c = V.close; c.az = lerp(0.50, 0.82, u); c.el = lerp(0.68, 0.47, u); c.dist = lerp(172, 150, u); v = mix(c, V.whole, far); } // moved by hand, the camera sinks and turns while the panel grows; in the round it only moves back
      // the lamp follows the story: [centre in the panel frame, full light up to, dark from]
      const lamp = st === 'print' ? [lerp(tip.x - PANEL.x, -190 * far, 0.35 + 0.65 * far), lerp(tip.y - PANEL.y, 0, 0.35 + 0.65 * far), lerp(150, 330, far), lerp(430, 1020, far)] : st === 'space' ? [v.target.x - PANEL.x, v.target.y - PANEL.y, 30, stacked ? 280 : 210] : [lerp(FOCUS[0], 0, far), lerp(FOCUS[1], 0, far), lerp(34, 262, far), lerp(118, 470, far)], g = still || jump || dt > 1 ? 1 : 1 - Math.exp(-dt * 4.5), U = field.uPool.value;
      const way = st === 'print' && S.fly < 1 ? smooth(S.fly * 1.4) : -1; U.set(...lamp.map((x, i) => (way < 0 ? U.getComponent(i) + (x - U.getComponent(i)) * g : lerp(from.getComponent(i), x, way)))); // on the way from the samples to the panel the light travels with the camera, so the picture never goes dark
      uLamp.value.set(U.x + PANEL.x, U.y + PANEL.y, U.z, U.w); shine = way < 0 ? shine + ((st === 'space' ? 1 : 0) - shine) * g : 1 - way; tiles.visible = shine > 0.004; samples.forEach((t, i) => { const one = i === CHOSEN; t.uLit.value = shine * (one ? 1 : lerp(1, 0.2, S.pick)); t.show(clamp(shine * 3) * (one ? 1 : 1 - smooth(S.push / 0.8))); });
      const soft = st === 'growth' ? 1 : st === 'space' ? 0.8 : 0; dim += (soft - dim) * g; scene.environmentIntensity = lerp(1.25, 0.72, dim); key.intensity = lerp(3.4, 3.1, dim);
      v.az += sway; const r = st === 'print' ? lerp(300, 720, far) : st === 'space' ? 320 : lerp(150, 330, far); const at = lampAt.copy(st === 'print' ? tmp.copy(V.cell.target).lerp(PANEL, 1 - far) : v.target); lampR = r; if (way >= 0) { at.lerpVectors(fromAt, at, way); lampR = lerp(fromR, r, way); } stage.light(at, lampR); low += ((st === 'growth' ? 0.35 + 0.65 * far : 0) - low) * g; key.position.copy(at).addScaledVector(sun.lerpVectors(HIGH, LOW, low).normalize(), lampR * 3); Object.assign(view, v); // a lower sun brings out the relief of the grown panel
      stage.look(v, dt);
      // the shadow of a scene that stands still is drawn once
      const sk = `${robot}|${low.toFixed(2)}|${st}|${lampR.toFixed(0)}|${S.s.toFixed(1)}|${S.park.toFixed(3)}|${at.x.toFixed(0)}|${at.y.toFixed(0)}`; renderer.shadowMap.autoUpdate = false; if (sk !== shadowKey) { shadowKey = sk; renderer.shadowMap.needsUpdate = true; }
      const [w, h] = stage.size, near_ = clamp((420 / stage.camera.position.distanceTo(v.target))), all = hair.mesh.userData.count ?? 0; hair.mesh.geometry.instanceCount = Math.round(all * lerp(0.62, 1, near_)); renderer.getDrawingBufferSize(hair.uniforms.uRes.value);
      // the picture stands to the right of the words, except where it fills the width
      if (wide) { shift += ((st === 'space' ? 0 : st === 'growth' ? 0.05 + 0.035 * far : 0.085) - shift) * g; stage.camera.setViewOffset(w, h, -w * shift, 0, w, h); }
      stage.render(); jump = false;
    },
    /** the next picture shows another moment: the camera goes there at once */
    cut() { stage.leave(1e-3); jump = true; },
    async warm() { S.week = 2; field.uWeek.value = 2; skin.visible = hair.mesh.visible = true; setPrint(); stage.look(V.nozzle, 1); const as = (m) => () => { strands.material = m.material; }; await stage.prepare([[scene, scene, as(mat)], [strands, scene, as(grown)]]); strands.material = mat.material; S.week = 0; },
    dispose() { gen = null; hair.dispose(); for (const u of [field.uNode, field.uArrive, field.uFibre, field.uSlope, field.uNoise]) u.value.dispose(); dropMaps(); ext.texture.dispose(); stage.dispose(); },
  };
}
