// The print cell: arm, head, board, bead and the two cameras, driven by the log of one real print.
import { AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, DoubleSide, Group, LineBasicMaterial, LineSegments, Matrix4, Mesh, MeshStandardMaterial, PlaneGeometry, Quaternion, Raycaster, ShaderMaterial, Plane, SRGBColorSpace, Vector2, Vector3, VideoTexture } from 'three';
import { buildArm } from './arm.js';
import { beadGeometry, beadMaterial, boardMaterial, photoFilter, runs, scanTimes, SCAN } from './bead.js';
import { clamp, lerp, readArrays, smooth } from './pack.js';
import { openStage } from './stage.js';
import { rest } from '../slices.js';
import { createContact } from './contact.js';

const HEIGHT = 1.06, SLOPE = 1.5 / 370; // bead height by caliper; the tip follows the board's slope
const boardZ = (x) => 0.8 + (x - 600) * SLOPE - HEIGHT;
const BOARD = { x: [370, 980.5], y: [-713.9, -105.9], thick: 13.55 };
const BOX = [755, 1030, -545, -258]; // area of the stitched photo
const BLUE = 0xa3c8ff;

export async function createCell({ canvas, model, replay, photo, eye, video, quality }) {
  const stage = await openStage(canvas, quality), { scene, camera } = stage, D = readArrays(replay), H = replay.head, hz = H.hz;
  await rest(); const arm = buildArm(model); scene.add(arm.root); await rest();
  const [lx, ly] = D.line, lt = D.lt[0], lw = D.lw[0], start = lx.findIndex((v) => v < BOARD.x[1] + 1);

  // board on a dark table
  photoFilter(photo); photo.colorSpace = SRGBColorSpace; photo.anisotropy = 8;
  const uniforms = { uT: { value: 0 }, uPhotoOn: { value: 1 }, uPhoto: { value: photo }, uSeen: { value: scanTimes(runs({ x: lx, y: ly, t: lt }), BOX) }, uBox: { value: { x: BOX[0], y: BOX[1], z: BOX[2], w: BOX[3] } } };
  const bw = BOARD.x[1] - BOARD.x[0], bd = BOARD.y[1] - BOARD.y[0], board = new Mesh(new BoxGeometry(bw, bd, BOARD.thick), boardMaterial(uniforms));
  const cx = (BOARD.x[0] + BOARD.x[1]) / 2, cy = (BOARD.y[0] + BOARD.y[1]) / 2; board.position.set(cx, cy, boardZ(cx) - BOARD.thick / 2); board.rotation.y = -Math.atan(SLOPE); board.receiveShadow = true; scene.add(board);
  const table = new Mesh(new PlaneGeometry(6000, 6000), new MeshStandardMaterial({ color: 0x1b1c1e, roughness: 0.85, metalness: 0 })); table.position.z = -BOARD.thick - 2; table.receiveShadow = true; scene.add(table);
  const contact = createContact(stage.renderer, { at: [400, -260, table.position.z], size: [1400, 1120], reach: 42, soft: 34, dark: 0.85, px: 768 }).add(arm.root).add(board, undefined, true); scene.add(contact.film); // darker floor around the robot's foot and the board
  table.material.onBeforeCompile = (s) => { // the light pool fades to the page's black
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position.xy;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vP;').replace('#include <opaque_fragment>', 'outgoingLight *= smoothstep(1150., 120., length((vP - vec2(470., -230.)) * vec2(1., 1.25)));\n#include <opaque_fragment>');
  };
  await rest(); const bead = new Mesh(beadGeometry({ x: lx, y: ly, t: lt, w: lw }, boardZ, HEIGHT, start), beadMaterial(uniforms)); bead.receiveShadow = true; scene.add(bead);

  // what each camera reads: a fan from the lens to a strip of the bead, drawn in the head's frame
  const cams = { A: { ...eye.A, s: 1 }, B: { ...eye.B, s: -1 } }, fans = {};
  for (const [k, c] of Object.entries(cams)) {
    const o = c.pos, z = -HEIGHT + 0.15, a = 12.5 * c.s, b = 24.5 * c.s, h = 6.5, P = [[a, -h, z], [b, -h, z], [b, h, z], [a, h, z]], g = new BufferGeometry(), v = [], f = [];
    P.forEach((p, i) => { const q = P[(i + 1) % 4]; v.push(...o, ...p, ...q); f.push(1, 0, 0); }); v.push(...P[0], ...P[1], ...P[2], ...P[0], ...P[2], ...P[3]); f.push(...Array(6).fill(-1));
    g.setAttribute('position', new BufferAttribute(new Float32Array(v), 3)); g.setAttribute('aF', new BufferAttribute(new Float32Array(f), 1));
    const m = new Mesh(g, new ShaderMaterial({ transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending, uniforms: { uA: { value: 0 } }, vertexShader: 'attribute float aF; varying float vF; void main(){ vF = aF; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'uniform float uA; varying float vF; void main(){ float a = vF < -.5 ? .30 : mix(.10, .34, vF * vF); gl_FragColor = vec4(vec3(.366, .578, 1.) * a * uA, 1.); }' }));
    const e = new BufferGeometry(); e.setAttribute('position', new BufferAttribute(new Float32Array(P.flatMap((p, i) => [...p, ...P[(i + 1) % 4], ...o, ...p])), 3));
    const l = new LineSegments(e, new LineBasicMaterial({ color: BLUE, transparent: true, opacity: 0, depthWrite: false })); l.renderOrder = m.renderOrder = 6;
    fans[k] = { g: new Group().add(m, l), m, l, a: 0 }; arm.tool.add(fans[k].g);
  }

  // the recording, placed exactly in the leading camera's field of view
  const tex = video ? new VideoTexture(video) : null; // shown as it is: no decoding, no tone mapping
  const screen = new Mesh(new PlaneGeometry(1, 1), new ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, toneMapped: false, uniforms: { uV: { value: tex }, uA: { value: 0 }, uWipe: { value: 1 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform sampler2D uV; uniform float uA, uWipe; varying vec2 vUv;
      void main(){ vec2 e = smoothstep(vec2(0.), vec2(.012, .02), vUv) * smoothstep(vec2(0.), vec2(.012, .02), 1. - vUv); vec4 c = texture2D(uV, vUv);
        float w = 1. - smoothstep(uWipe - .002, uWipe + .002, vUv.x), line = smoothstep(.004, .001, abs(vUv.x - uWipe)) * step(.004, uWipe) * step(uWipe, .996);
        gl_FragColor = vec4(mix(c.rgb, vec3(.95), line), max(w, line) * e.x * e.y * uA); }` })); screen.renderOrder = 20; screen.visible = false; scene.add(screen);

  // state of the log at time t
  const tip = new Vector3(), q6 = new Float32Array(6), S = { t: 0, lead: 'A', v: 0, w: 0, src: 0, wAge: 99 }, leadAt = eye.lead;
  const tool = new Matrix4(), Q = new Quaternion();
  const leadOf = (t) => (leadAt[clamp(Math.round((t - eye.t0) / eye.step), 0, leadAt.length - 1)] === '2' ? 'B' : 'A');
  function set(t) {
    const k = clamp(t * hz, 0, D.q[0].length - 1.001), i = Math.floor(k), u = k - i; S.t = t;
    for (let j = 0; j < 6; j++) q6[j] = lerp(D.q[j][i], D.q[j][i + 1], u);
    arm.pose(q6); tip.set(lerp(D.tip[0][i], D.tip[0][i + 1], u), lerp(D.tip[1][i], D.tip[1][i + 1], u), lerp(D.tip[2][i], D.tip[2][i + 1], u));
    S.v = lerp(D.v[0][i], D.v[0][i + 1], u); S.src = D.src[0][i]; S.w = D.w[0][i]; S.corr = D.corr[0][i];
    S.lead = leadOf(t); S.printing = t >= H.tPrint;
    uniforms.uT.value = t;
  }

  const target = new Vector3(600, -290, 285), follow = new Vector3(857, -400, 12);
  const views = {
    cell: { target, az: -1.02, el: 0.2, dist: 2120, fov: 30, fit: 1.42, reach: 1050 },
    nozzle: { target: follow, az: -1.25, el: 0.42, dist: 300, fov: 32, fit: 1.4, reach: 210 },
    eye: { pos: new Vector3(), quat: new Quaternion(), fov: 44, reach: 210 },
  };
  let view = 'cell', time = 0, pace = 1, goal = '', late = 0; const cur = { eye: 0, film: 0 }; // goal: on the way into a lens, the camera that will lead on arrival
  // the frame of the recording belongs into the picture: the recording covers this moment (the print ends 0.04 s after the last frame), the frame is not farther from it than sync() in mount.js lets them drift apart (0.35 s of film, 2.8 s of the print), and it comes from the camera whose place the view takes
  const filmed = () => !!tex && video.readyState > 1 && S.t >= eye.t0 && S.t <= eye.t0 + leadAt.length * eye.step + 0.1 && Math.abs(S.t - api.filmT) < 2.8 && leadOf(api.filmT) === S.lead;
  const eyePose = (() => { const M = new Matrix4(), fw = new Vector3(), up = new Vector3(), rt = new Vector3(), o = new Vector3(); return (k, out) => {
    const c = cams[k]; arm.tool.updateWorldMatrix(true, false); tool.copy(arm.tool.matrixWorld); Q.setFromRotationMatrix(tool);
    fw.fromArray(c.fw).applyQuaternion(Q); up.fromArray(c.up).applyQuaternion(Q); rt.crossVectors(fw, up); o.fromArray(c.pos).applyMatrix4(tool);
    M.makeBasis(rt, up, fw.clone().negate()); out.pos.copy(o); out.quat.setFromRotationMatrix(M); return fw;
  }; })();

  const api = {
    stage, S, tip, H, D, views, eye, leadAt: leadOf,
    get busy() { return stage.user.held || Math.abs(stage.user.vaz) + Math.abs(stage.user.vel) > 0.002 || Math.abs(cur.eye - (view === 'eye' ? 1 : 0)) > 0.002 || (view === 'eye' && cur.film < 0.998 && filmed()); },
    get view() { return view; },
    setView(v, seconds, lens = '') { if (v === view) return; const front = view === 'eye' ? 12 : v === 'eye' ? -12 : 0; view = v; goal = v === 'eye' ? lens : ''; late = 0; stage.leave(seconds ?? (v === 'eye' ? 1.6 : 1.3), front); stage.user.az = stage.user.el = 0; stage.user.zoom = 1; },
    set, filmT: -1e9,
    /** the recording now shows the moment t */
    film(t) { this.filmT = t; if (tex) tex.needsUpdate = true; },
    /** after a cut: what follows the nozzle is there at once */
    land() { follow.set(lerp(857, clamp(tip.x, 770, 945), 0.3), clamp(tip.y, -515, -285) - 6, 12); cur.eye = view === 'eye' ? 1 : 0; },
    wipe(x) { screen.material.uniforms.uWipe.value = x; },
    photo(on) { uniforms.uPhotoOn.value = on; },
    /** run: false after Pause, the slow swing of the view comes to rest */
    frame(dt, { drift = 1, run = true } = {}) {
      pace += ((run ? 1 : 0) - pace) * (1 - Math.exp(-dt * 3)); if (!run && pace < 0.01) pace = 0; time += dt * pace; const v = views[view], U = screen.material.uniforms;
      views.cell.az = -1.02 + 0.1 * Math.sin(time * 0.16) * drift;
      follow.y += (clamp(tip.y, -515, -285) - 6 - follow.y) * (1 - Math.exp(-dt * 2.2)); follow.x += (lerp(857, clamp(tip.x, 770, 945), 0.3) - follow.x) * (1 - Math.exp(-dt * 3));
      for (const k of ['A', 'B']) { const f = fans[k], on = S.printing && S.lead === k && view !== 'eye' ? 1 : 0; f.a += (on - f.a) * (1 - Math.exp(-dt * 14)); f.g.visible = f.a > 0.01; f.m.material.uniforms.uA.value = f.a; f.l.material.opacity = 0.75 * f.a; }
      // eye view: a little wider than the recording, so that the model goes on around it
      const [W, HH] = stage.size, asp = W / HH || 1.6, half = Math.tan((eye.A.fov * Math.PI) / 360); if (goal && !stage.blending && (S.lead === goal || (late += dt) > 0.4)) goal = ''; eyePose(goal || S.lead, views.eye);
      views.eye.fov = (2 * Math.atan(Math.max(half * 1.12, (half * 1.6 * 1.06) / asp)) * 180) / Math.PI;
      cur.eye += ((view === 'eye' && !stage.blending && !goal ? 1 : 0) - cur.eye) * (1 - Math.exp(-dt * 6)); cur.film = filmed() ? cur.film + (1 - cur.film) * (1 - Math.exp(-dt * 14)) : 0; U.uA.value = smooth(cur.eye) * cur.film; screen.visible = U.uA.value > 0.004;
      if (screen.visible) { const d = 24; screen.position.copy(views.eye.pos).addScaledVector(new Vector3(0, 0, -1).applyQuaternion(views.eye.quat), d); screen.quaternion.copy(views.eye.quat); screen.scale.set(2 * half * 1.6 * d, 2 * half * d, 1); }
      stage.light(view === 'cell' ? target : follow, v.reach); stage.look(v, dt); scene.updateMatrixWorld(); contact.update(); stage.render();
    },
    // screen position (px) of a point in the head's frame ('head') or the world
    project(p, frame) { const v = new Vector3(...p); if (frame === 'head') v.applyMatrix4(arm.tool.matrixWorld); v.project(camera); const [W, HH] = stage.size; return [(v.x + 1) * 0.5 * W, (1 - v.y) * 0.5 * HH, v.z < 1]; },
    // time at which the bead under the pointer was laid, or null
    pick(px, py) {
      const [W, HH] = stage.size, r = new Raycaster(), hit = new Vector3(); r.setFromCamera(new Vector2((px / W) * 2 - 1, 1 - (py / HH) * 2), camera);
      if (!r.ray.intersectPlane(new Plane(new Vector3(0, 0, 1), -boardZ(860)), hit)) return null;
      let best = 1e9, at = -1; for (let i = start; i < lx.length; i++) { const e = (lx[i] - hit.x) ** 2 + (ly[i] - hit.y) ** 2; if (e < best) { best = e; at = i; } }
      return best < 81 ? lt[at] : null;
    },
    // compile every material and upload every texture before the first picture, so that no view change stalls
    async warm() {
      const hidden = [screen, fans.A.g, fans.B.g].filter((o) => { const h = !o.visible; o.visible = true; return h; }); views.cell.target && stage.look(views.cell, 1);
      for (const t of [photo, uniforms.uSeen.value]) { await rest(); stage.renderer.initTexture(t); } await stage.prepare([[scene], ...contact.looks]); hidden.forEach((o) => { o.visible = false; });
    },
    dispose() { tex?.dispose(); photo.dispose(); uniforms.uSeen.value.dispose(); contact.dispose(); stage.dispose(); },
  };
  set(H.tPrint);
  return api;
}
export { SCAN };
