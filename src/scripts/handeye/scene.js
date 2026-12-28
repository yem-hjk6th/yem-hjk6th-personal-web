// One printed marker, seen by a camera on a robot arm from 18 places. For every assumed size of the marker the calibration was solved outside of the site
// (poses.json: arm poses, the marker as the camera saw it, the camera's place on the arm for each size); here the marker's places follow from it.
// Units: mm, frame of the robot base, z up. Camera axes: x right, y down, z along the view.
import { AdditiveBlending, BoxGeometry, CanvasTexture, CircleGeometry, Color, CylinderGeometry, DoubleSide, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, Quaternion, RingGeometry, ShaderMaterial, SphereGeometry, SRGBColorSpace, Vector3 } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { buildArm } from '../printcell/arm.js';
import { openStage } from '../printcell/stage.js';
import { clamp, lerp } from '../printcell/pack.js';

const BLUE = 0xa3c8ff, GOLD = 0xf2c14e, BASELINE = 120;
const BITS = ['000011', '101111', '101110', '100011', '100010', '010001']; // the printed marker: number 1 of the 6 x 6 set
const AWAY = /^(cage|cam_|bore_|lens_|cables|pellet|screw_pellets|melt)/; // parts of a later print head, and the yellow plastic: gold is the camera here

/** what the calibration says for a marker of this size: the camera's place on the arm and the 18 places of the marker */
export function solver(data) {
  const n = data.poses.length, tcp = data.poses.map((p) => ({ p: new Vector3(...p.tcp), q: new Quaternion(...p.tcp.slice(3)) })), seen = data.poses.map((p) => ({ p: new Vector3(...p.seen), q: new Quaternion(...p.seen.slice(3)) })), cams = data.cams.map((c) => ({ p: new Vector3(...c), q: new Quaternion(...c.slice(3)) }));
  const S = { size: 0, cam: { p: new Vector3(), q: new Quaternion() }, eye: tcp.map(() => ({ p: new Vector3(), q: new Quaternion() })), at: tcp.map(() => ({ p: new Vector3(), q: new Quaternion() })), center: new Vector3(), turn: new Quaternion(), mean: 0, far: 0, tcp };
  return (size) => {
    if (size === S.size) return S; S.size = size; const k = clamp((data.from - size) / data.step, 0, cams.length - 1.0001), i = Math.floor(k), u = k - i; S.cam.p.lerpVectors(cams[i].p, cams[i + 1].p, u); S.cam.q.slerpQuaternions(cams[i].q, cams[i + 1].q, u); S.center.set(0, 0, 0);
    for (let j = 0; j < n; j++) { const e = S.eye[j], a = S.at[j]; e.p.copy(S.cam.p).applyQuaternion(tcp[j].q).add(tcp[j].p); e.q.multiplyQuaternions(tcp[j].q, S.cam.q); a.p.copy(seen[j].p).multiplyScalar(size / data.printed).applyQuaternion(e.q).add(e.p); a.q.multiplyQuaternions(e.q, seen[j].q); S.center.add(a.p); }
    S.center.divideScalar(n); S.mean = S.far = 0; S.turn.set(0, 0, 0, 0); for (const a of S.at) { const d = a.p.distanceTo(S.center); S.mean += d / n; S.far = Math.max(S.far, d); const s = a.q.dot(S.at[0].q) < 0 ? -1 : 1; S.turn.set(S.turn.x + s * a.q.x, S.turn.y + s * a.q.y, S.turn.z + s * a.q.z, S.turn.w + s * a.q.w); } S.turn.normalize();
    return S;
  };
}

function print(renderer, bits) { // the printed sheet: 6 x 6 squares in a black frame, one square of white paper around it
  const c = document.createElement('canvas'), k = 64; c.width = c.height = 10 * k; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#000'; g.fillRect(k, k, 8 * k, 8 * k); g.fillStyle = '#fff'; bits.forEach((r, y) => [...r].forEach((b, x) => { if (b === '1') g.fillRect((x + 2) * k, (y + 2) * k, k, k); }));
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = renderer.capabilities.getMaxAnisotropy(); return t;
}

function ticks(renderer, L, B) { // millimeters engraved in steel; 0 lies 4 mm from the end
  const k = 16, c = document.createElement('canvas'); c.width = L * k; c.height = B * k; const g = c.getContext('2d'); g.fillStyle = '#c9ccd2'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#0b0c0e'; g.font = `600 ${5.4 * k}px Archivo, Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  for (let i = 0; i <= L - 8; i++) { const h = i % 10 === 0 ? 7 : i % 5 === 0 ? 5 : 3.2; g.fillRect((i + 4) * k - 0.14 * k, 0, 0.28 * k, h * k); if (i % 20 === 0) g.fillText(String(i), (i + 4) * k, 13.6 * k); }
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = renderer.capabilities.getMaxAnisotropy(); return t;
}

export async function createHandEye(canvas, { model, data, quality }) {
  const stage = await openStage(canvas, quality), { scene, renderer } = stage, solve = solver(data), n = data.poses.length, bin = [];
  const keep = (o) => { bin.push(o); return o; };
  const segments = (count, width, color, opacity) => { // straight lines; both ends of each have a strength of their own, 0..1
    const g = new LineSegmentsGeometry(); g.setPositions(new Float32Array(count * 6)); g.setColors(new Float32Array(count * 6).fill(1)); const m = keep(new LineMaterial({ color, linewidth: width, transparent: true, opacity, depthWrite: false, vertexColors: true })); m.toneMapped = false;
    m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', 'alpha *= vColor.r;'); };
    const o = new LineSegments2(g, m); o.frustumCulled = false; scene.add(o); const P = g.attributes.instanceStart.data, C = g.attributes.instanceColorStart.data;
    return { o, m, put(i, a, b, sa = 1, sb = sa) { P.array.set([a.x, a.y, a.z, b.x, b.y, b.z], i * 6); C.array.set([sa, sa, sa, sb, sb, sb], i * 6); }, done() { P.needsUpdate = C.needsUpdate = true; } };
  };
  // ---- the arm, with the print head of that time
  const arm = buildArm({ ...model, head: { ...model.head, parts: model.head.parts.filter((p) => !AWAY.test(p.name)) } }); scene.add(arm.root);
  const joints = data.poses.map((p) => p.q.map((a) => (a * Math.PI) / 180)), now = new Float32Array(6);
  // ---- the bed: drawn first and never in front of anything, because a wrong size puts the marker below it
  const top = solve(data.printed).center.z - 1, dim = { value: 1 }, pool = { value: new Vector3(560, -360, 960) };
  const bed = new Mesh(new PlaneGeometry(7000, 7000), keep(new MeshStandardMaterial({ color: 0x252423, roughness: 0.82, metalness: 0, depthWrite: false, transparent: true, blending: AdditiveBlending }))); bed.position.z = top; bed.receiveShadow = true; bed.renderOrder = -5; scene.add(bed);
  bed.material.onBeforeCompile = (s) => { Object.assign(s.uniforms, { uPool: pool, uDim: dim }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position.xy;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vP; uniform vec3 uPool; uniform float uDim;').replace('#include <opaque_fragment>', 'outgoingLight *= smoothstep(uPool.z, uPool.z * .1, length(vP - uPool.xy)) * uDim;\n#include <opaque_fragment>'); };
  // ---- the camera: two lenses 120 mm apart, the calibration finds the left one
  const gold = keep(new MeshStandardMaterial({ color: 0xdb9b1e, roughness: 0.5, metalness: 0.1, envMapIntensity: 0.65 })), dark = keep(new MeshStandardMaterial({ color: 0x0a0b0e, roughness: 0.12, metalness: 0.3 })), ring = keep(new MeshStandardMaterial({ color: 0x2a2b30, roughness: 0.4, metalness: 0.5 }));
  const shell = new RoundedBoxGeometry(175, 30, 32, 4, 9), rig = new Group(), body = new Mesh(shell, gold); body.position.set(BASELINE / 2, 0, -17); body.castShadow = true; rig.add(body);
  for (const x of [0, BASELINE]) { const r = new Mesh(new CylinderGeometry(12, 12, 3, 48), ring), l = new Mesh(new CylinderGeometry(8.6, 8.6, 3.4, 48), dark); r.rotation.x = l.rotation.x = Math.PI / 2; r.position.set(x, 0, -0.6); l.position.set(x, 0, -0.5); rig.add(r, l); }
  scene.add(rig);
  // its bracket, drawn: two bars from the gearbox and a plate behind the camera where the right size puts it
  const grey = keep(new MeshStandardMaterial({ color: 0x3a3c42, roughness: 0.55, metalness: 0.25 })), bar = (x0, x1, y0, y1, z0, z1) => { const m = new Mesh(new BoxGeometry(x1 - x0, y1 - y0, z1 - z0), grey); m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); m.castShadow = m.receiveShadow = true; arm.tool.add(m); return m; };
  bar(-46, 364, 46, 56, 344, 354); bar(-46, 364, -60, -50, 344, 354); bar(-56, -46, -60, 56, 340, 358);
  const right = solve(data.printed).cam, sit = { p: right.p.clone(), q: right.q.clone() }, holder = new Group(), plate = new Mesh(new BoxGeometry(122, 46, 4), grey); holder.position.copy(sit.p).add(arm.tool.position); holder.quaternion.copy(sit.q); plate.position.set(BASELINE / 2, -5, -36); plate.castShadow = plate.receiveShadow = true; holder.add(plate); arm.nodes.link_6.add(holder);
  // ---- all 18 places of the camera
  const ghostSkin = keep(new MeshBasicMaterial({ color: GOLD, transparent: true, opacity: 0.075, depthWrite: false })), ghosts = new InstancedMesh(new BoxGeometry(175, 30, 32), ghostSkin, n); ghosts.frustumCulled = false; ghosts.renderOrder = 2; scene.add(ghosts);
  const edge = segments(n * 12, 1, GOLD, 0.34), E = [[0, 1], [1, 3], [3, 2], [2, 0], [4, 5], [5, 7], [7, 6], [6, 4], [0, 4], [1, 5], [2, 6], [3, 7]]; edge.o.renderOrder = 2;
  // ---- the marker where each view puts it: 18 sheets laid over each other like exposures of one photograph
  const tex = keep(print(renderer, data.bits ?? BITS)), aOn = new InstancedBufferAttribute(new Float32Array(n).fill(1), 1), quad = new PlaneGeometry(1.25, 1.25); quad.setAttribute('aOn', aOn);
  const paper = keep(new ShaderMaterial({ transparent: true, depthWrite: false, side: DoubleSide, uniforms: { uT: { value: tex }, uA: { value: 0.13 }, uInk: { value: 0.93 } }, vertexShader: 'attribute float aOn; varying vec2 vUv; varying float vOn; void main() { vUv = uv; vOn = aOn; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }', fragmentShader: 'uniform sampler2D uT; uniform float uA, uInk; varying vec2 vUv; varying float vOn; void main() { float w = texture2D(uT, vUv).r; gl_FragColor = vec4(vec3(mix(.012, uInk, w)), uA * vOn); }' }));
  const sheets = new InstancedMesh(quad, paper, n); sheets.frustumCulled = false; sheets.renderOrder = 1; scene.add(sheets);
  // ---- sight lines and points
  const sight = segments(n, 1.35, BLUE, 1), rays = segments(n, 1.7, BLUE, 1), REACH = 150; sight.o.renderOrder = rays.o.renderOrder = 3; // rays: only the last part of each line, for the enlarged picture
  const dotSkin = keep(new MeshBasicMaterial({ color: BLUE, toneMapped: false, depthTest: false, transparent: true })), dots = new InstancedMesh(new SphereGeometry(1, 20, 14), dotSkin, n); dots.frustumCulled = false; dots.renderOrder = 5; scene.add(dots);
  // ---- only in the enlarged picture: a steel rule at the edge of the marker, and a ring as wide as the mean distance of the points from their center
  const near = new Group(), rule = new Group(), RL = 124, RW = 17; scene.add(near); near.visible = false; near.add(rule); rule.rotation.z = -Math.PI / 2; // along the edge that faces the viewer, 0 at its left corner
  const flat = keep(new MeshStandardMaterial({ color: 0x292827, roughness: 0.82, metalness: 0, depthWrite: false })), ground = new Mesh(new PlaneGeometry(1600, 1600), flat), spot = { value: new Vector3(0, 0, 210) }; ground.renderOrder = -5; near.add(ground);
  flat.onBeforeCompile = (s) => { Object.assign(s.uniforms, { uPool: spot }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position.xy;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vP; uniform vec3 uPool;').replace('#include <opaque_fragment>', 'outgoingLight *= smoothstep(uPool.z, uPool.z * .15, length(vP - uPool.xy));\n#include <opaque_fragment>'); };
  const steel = new Mesh(new BoxGeometry(RL, RW, 0.8), [0, 1, 2, 3, 4, 5].map((i) => keep(new MeshStandardMaterial({ color: i === 4 ? 0xffffff : 0x9a9da3, map: i === 4 ? keep(ticks(renderer, RL, RW)) : null, roughness: 0.36, metalness: 0.7, transparent: true, depthTest: false })))); steel.renderOrder = 2; steel.position.set(RL / 2 - 4, -RW / 2, 0); rule.add(steel);
  const ringSkin = keep(new MeshBasicMaterial({ color: BLUE, toneMapped: false, transparent: true, opacity: 0.9, depthTest: false, side: DoubleSide })), halo = new Mesh(new RingGeometry(0.93, 1, 128), ringSkin); halo.renderOrder = 4; near.add(halo);
  const lens = new PerspectiveCamera(30, 1.6, 40, 2500); lens.up.set(0, 0, 1);
  const M0 = new Matrix4(), CORNER = Array.from({ length: 8 }, () => new Vector3()), M = new Matrix4(), V = new Vector3(), Q = new Quaternion(), ONE = new Vector3(1, 1, 1), W = new Vector3(), A = new Vector3(), Z0 = new Matrix4().makeScale(0, 0, 0);
  const SEEN = new Vector3();
  let S = solve(data.from);
  /** pose: where the arm is, may lie between two; on: how strongly each view shows, 0..1; lead: the view that stands out, focus: how much, 0..1 */
  function set({ size, pose = 0, on = null, dot = 2.4, lead = 0, focus = 0 }) {
    S = solve(size); const i = clamp(Math.floor(pose), 0, n - 1), i1 = Math.min(n - 1, i + 1), u = pose - i; for (let j = 0; j < 6; j++) now[j] = lerp(joints[i][j], joints[i1][j], u); arm.pose(now); arm.root.updateMatrixWorld(true);
    arm.tool.getWorldPosition(V); Q.copy(S.tcp[i].q).slerp(S.tcp[i1].q, u); rig.position.copy(S.cam.p).applyQuaternion(Q).add(V); rig.quaternion.multiplyQuaternions(Q, S.cam.q);
    for (let j = 0; j < n; j++) {
      const a = on ? on[j] : 1, e = S.eye[j], p = S.at[j]; V.set(BASELINE / 2, 0, -17).applyQuaternion(e.q).add(e.p); M.compose(V, e.q, ONE); ghosts.setMatrixAt(j, a > 0.01 ? M : Z0);
      M.compose(p.p, p.q, W.set(size, size, 1)); sheets.setMatrixAt(j, M); aOn.array[j] = a; M.compose(p.p, p.q, W.setScalar(dot * a)); dots.setMatrixAt(j, M);
      const glow = a * lerp(0.62, lerp(0.34, 1, clamp(1 - Math.abs(lead - j) * 1.6)), focus); A.lerpVectors(e.p, p.p, clamp(a)); sight.put(j, e.p, A, glow * 0.75, glow); A.subVectors(e.p, p.p).setLength(REACH).add(p.p); rays.put(j, A, p.p, 0, a * 0.95);
      M0.compose(V.set(BASELINE / 2, 0, -17).applyQuaternion(e.q).add(e.p), e.q, ONE); for (let k = 0; k < 8; k++) CORNER[k].set(k & 1 ? 87.5 : -87.5, k & 2 ? 15 : -15, k & 4 ? 16 : -16).applyMatrix4(M0); E.forEach(([f, t], k) => edge.put(j * 12 + k, CORNER[f], CORNER[t], a));
    }
    sight.done(); rays.done(); edge.done();
    let sum = 0; SEEN.set(0, 0, 0); for (let j = 0; j < n; j++) { const a = on ? on[j] : 1; sum += a; SEEN.addScaledVector(S.at[j].p, a); } if (sum > 0.001) SEEN.divideScalar(sum); else SEEN.copy(S.center); S.now = 0; if (sum > 0.001) for (let j = 0; j < n; j++) S.now += ((on ? on[j] : 1) / sum) * S.at[j].p.distanceTo(SEEN); S.off = S.cam.p.distanceTo(sit.p); paper.uniforms.uA.value = 1 - 0.08 ** (1 / Math.max(1, sum)); // however many sheets lie there, the pile is equally bright
    near.position.copy(S.center); near.quaternion.copy(S.turn); halo.position.copy(SEEN).sub(S.center).applyQuaternion(Q.copy(S.turn).invert()); rule.position.set(-size / 2 - 0.6, size / 2, 0.4); halo.scale.setScalar(Math.max(0.001, S.now));
    ghosts.instanceMatrix.needsUpdate = sheets.instanceMatrix.needsUpdate = dots.instanceMatrix.needsUpdate = aOn.needsUpdate = true; return S;
  }
  return {
    stage, scene, set, arm, rig, bed, pool, near, spot,
    /** both pictures on one canvas: first the marker from close by, then the cell over it. view: for the stage; at: where the subject stands, in parts of the picture */
    draw(dt, view, shift, close) {
      const [w, h] = stage.size, u = stage.user, far = [arm.root, rig, bed, ghosts, sight.o, edge.o], only = [near, dots, rays.o], az = close.az + u.az, el = clamp(close.el + u.el, 0.25, 1.5), auto = renderer.shadowMap.autoUpdate;
      stage.camera.setViewOffset(w, h, -shift[0] * w, -shift[1] * h, w, h); stage.look(view, dt); scene.updateMatrixWorld();
      lens.aspect = w / h; lens.fov = (Math.atan(close.high / 2 / close.dist) * 360) / Math.PI; lens.position.set(Math.cos(el) * Math.cos(az), Math.cos(el) * Math.sin(az), Math.sin(el)).multiplyScalar(close.dist).add(S.center); lens.lookAt(S.center); lens.setViewOffset(w, h, (0.5 - close.at[0]) * w, (0.5 - close.at[1]) * h, w, h); lens.updateProjectionMatrix(); lens.updateMatrixWorld();
      far.forEach((o) => { o.visible = false; }); only.forEach((o) => { o.visible = true; }); renderer.shadowMap.autoUpdate = false; renderer.render(scene, lens);
      far.forEach((o) => { o.visible = true; }); only.forEach((o) => { o.visible = false; }); renderer.shadowMap.autoUpdate = auto; renderer.autoClear = false; renderer.clearDepth(); stage.render(); renderer.autoClear = true;
    },
    /** place on the picture in px; close: in the enlarged one */
    project(p, close) { V.copy(p).project(close ? lens : stage.camera); const [w, h] = stage.size; return [((V.x + 1) / 2) * w, ((1 - V.y) / 2) * h]; },
    parts: { ghosts, sheets, dots, sight, rays, edge, paper, ghostSkin, dotSkin, halo, ringSkin, steel, gold }, get state() { return S; },
    async warm() { await stage.prepare(); },
    dispose() { for (const o of bin) o.dispose(); stage.dispose(); },
  };
}
