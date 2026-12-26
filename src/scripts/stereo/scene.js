// A real print as the points that a stereo camera on the robot measured, with the hot end, the camera at its calibrated place and the nozzle path from the log.
// Units: mm, z up, origin on the board below the axis of the vase, x toward the camera. Points keep the color of the camera; light is added from their normals.
import { BoxGeometry, BufferAttribute, BufferGeometry, CircleGeometry, DataTexture, DoubleSide, FloatType, Group, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, NearestFilter, Points, RGBAFormat, RingGeometry, ShaderMaterial, SphereGeometry, Vector3 } from 'three';
import { Line2 } from 'three/addons/lines/Line2.js';
import { LineGeometry } from 'three/addons/lines/LineGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { createStage } from '../printcell/stage.js';
import { clamp, lerp } from '../printcell/pack.js';

const BLUE = 0xa3c8ff, GOLD = 0xffc861, TURN = 101; // TURN: rows of the log per turn of the path
const VERTEX = `attribute vec4 aP, aC, aN; uniform sampler2D uTips; uniform vec3 uTip, uOff, uEye, uAxis, uLamp; uniform float uAlone, uJ, uLag, uPx, uSweep, uShow, uWide, uTimed, uStay, uTop, uFresh, uFat; varying vec3 vC; varying float vS;
  void main() {
    vec3 p = aP.xyz * UNIT + uOff, n = normalize(aN.xyz); float size = aC.w * 255. * UNIT, on = 1., r = length(p.xy), lit = 1.;
    if (uTimed > .5) { p -= (texelFetch(uTips, ivec2(int(aP.w + .5), 0), 0).xyz - uTip) * uAlone; if (uStay < .5) on = clamp((uJ - aP.w + 1.) / max(1., uLag), 0., 1.); } // without the robot's position every picture lies where the camera is now
    if (uSweep < 9e3) { vec3 ray = p - uEye; float z = dot(ray, uAxis), d = min(z, uSweep); p = uEye + ray * (d / z); size *= d / z; lit = smoothstep(0., 42., uSweep - z); } // each pixel travels along its ray until its measured distance
    vec3 toEye = normalize(cameraPosition - p); float turned = dot(n, toEye); if (turned < 0.) n = -n; float key = clamp(dot(n, uLamp), 0., 1.), edge = pow(1. - abs(turned), 3.);
    float light = mix(1., (.12 + .10 * abs(n.z) + 1.02 * key) * (turned < 0. ? .66 : 1.) + .10 * edge, lit);
    vec3 c = aC.rgb; c = sqrt(c * c * light) + lit * .16 * pow(clamp(dot(reflect(-uLamp, n), toEye), 0., 1.), 14.); if (uWide > 0.) { c *= 1. - smoothstep(uWide * .38, uWide, r); size *= 1. - .64 * smoothstep(uWide * .30, uWide * .92, r); } // the board thins out into single points
    if (uTop > 0.) c *= 1. - smoothstep(uTop * .66, uTop, aP.z * UNIT);
    if (uTimed > .5 && uStay < .5) c = mix(c, vec3(1., .80, .42) * sqrt(light) * 1.05, uFresh * exp(-max(uJ - aP.w, 0.) / 11.)); // the newest points
    vC = c * uShow; vec4 v = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * v; vS = max(1.5, size * sqrt(on) * uPx * uFat / -v.z); gl_PointSize = vS; if (on <= .01) gl_Position = vec4(2., 2., 2., 1.);
  }`;
const FRAGMENT = 'varying vec3 vC; varying float vS; void main() { float a = vS < 3. ? 1. : clamp((.5 - length(gl_PointCoord - .5)) * vS + .5, 0., 1.); if (a < CUT) discard; gl_FragColor = vec4(vC, a); }'; // CUT: soft edges only where points stand alone

export function createStereoScene(canvas, data, { dpr = 2, near = 105, far = 640 } = {}) {
  const { h, sets } = data, stage = createStage(canvas, { dpr, shadow: 256 }), { scene } = stage; stage.renderer.shadowMap.enabled = false;
  // ---- the points
  const tips = new Float32Array(data.count * 4); for (let i = 0; i < data.count; i++) tips.set(data.tip(i), i * 4);
  const tex = new DataTexture(tips, data.count, 1, RGBAFormat, FloatType); tex.minFilter = tex.magFilter = NearestFilter; tex.needsUpdate = true;
  const all = { uTips: { value: tex }, uTip: { value: new Vector3() }, uEye: { value: new Vector3() }, uAxis: { value: new Vector3(h.axes[2], h.axes[5], h.axes[8]) }, uLamp: { value: new Vector3() }, uAlone: { value: 0 }, uJ: { value: 0 }, uLag: { value: 0 }, uPx: { value: 1 }, uFresh: { value: 0 } };
  const cloud = {}; for (const k of ['vase', 'board', 'tool', 'shot']) {
    const { P, C, N } = sets[k], single = k === 'board' || k === 'shot', g = new BufferGeometry(), own = { uOff: { value: new Vector3() }, uShow: { value: 1 }, uWide: { value: single ? 172 : 0 }, uTimed: { value: k === 'vase' || k === 'board' ? 1 : 0 }, uStay: { value: k === 'board' ? 1 : 0 }, uTop: { value: k === 'tool' ? 196 : 0 }, uFat: { value: k === 'shot' ? 1.9 : 1.28 }, uSweep: { value: 1e4 } };
    g.setAttribute('aP', new BufferAttribute(P, 4)); g.setAttribute('aC', new BufferAttribute(C, 4, true)); g.setAttribute('aN', new BufferAttribute(N, 4)); g.setDrawRange(0, sets[k].n);
    const o = new Points(g, new ShaderMaterial({ defines: { UNIT: h.unit, CUT: single ? 0.02 : 0.5 }, uniforms: { ...all, ...own }, vertexShader: VERTEX, fragmentShader: FRAGMENT, alphaToCoverage: single })); o.frustumCulled = false; scene.add(o); cloud[k] = { o, u: own };
  }
  // ---- lines
  const lines = [], line = (parent, points, color, width, opacity = 1) => { const g = new LineGeometry(); g.setPositions(points.flat()); const m = new LineMaterial({ color, linewidth: width, transparent: true, opacity }); m.toneMapped = false; const o = new Line2(g, m); o.frustumCulled = false; o.renderOrder = 3; parent.add(o); lines.push(m); return { o, m, a: opacity, set(q) { g.attributes.instanceStart.data.array.set(q.slice(0, -1).flatMap((a, i) => [...a, ...q[i + 1]])); g.attributes.instanceStart.data.needsUpdate = true; }, show(v) { m.opacity = opacity * v; o.visible = v > 0.01; } }; };
  // the path of the nozzle tip: the last turns, the newest brightest
  const path = line(scene, Array.from({ length: data.rows }, (_, i) => data.path(i)), GOLD, 2.6), end = { value: 0 }, back = { value: TURN * 1.35 };
  path.m.onBeforeCompile = (s) => { Object.assign(s.uniforms, { uEnd: end, uBack: back }); s.vertexShader = s.vertexShader.replace('void main() {', 'uniform float uEnd, uBack; varying float vOn;\nvoid main() { float at = float(gl_InstanceID); vOn = at > uEnd ? 0. : smoothstep(uEnd - uBack, uEnd - uBack * .55, at);'); s.fragmentShader = s.fragmentShader.replace('void main() {', 'varying float vOn;\nvoid main() { if (vOn < .02) discard;').replace('#include <tonemapping_fragment>', 'gl_FragColor.a *= vOn;\n#include <tonemapping_fragment>'); };
  const dot = new Mesh(new SphereGeometry(1.7, 20, 14), new MeshBasicMaterial({ color: GOLD, toneMapped: false, transparent: true })); scene.add(dot); // where the log says the nozzle tip is
  // ---- the camera: two lenses 120 mm apart; its axes are x right, y down, z along the view
  const rig = new Group(), A = h.axes, M = new Matrix4().set(A[0], A[1], A[2], 0, A[3], A[4], A[5], 0, A[6], A[7], A[8], 0, 0, 0, 0, 1); rig.quaternion.setFromRotationMatrix(M); scene.add(rig);
  const metal = new MeshStandardMaterial({ color: 0x4a525e, roughness: 0.38, metalness: 0.6, transparent: true }), glass = new MeshStandardMaterial({ color: 0x05070b, roughness: 0.08, metalness: 0.2, transparent: true }), ringed = new MeshBasicMaterial({ color: BLUE, transparent: true }), skins = [metal, glass, ringed].map((m, i) => { m.userData.a = [0.5, 0.9, 1][i]; m.depthWrite = false; return m; }), B = h.baseline, body = new Mesh(new BoxGeometry(175, 30, 30), metal); body.position.set(B / 2, 0, -17); body.renderOrder = 1; rig.add(body); // seen through, so that both lenses show from every side
  const lenses = []; for (const x of [0, B]) { const lens = new Mesh(new CircleGeometry(9, 40), glass), rim = new Mesh(new RingGeometry(8.6, 9.7, 48), ringed); lens.position.set(x, 0, -1.2); rim.position.set(x, 0, -1); lens.rotation.y = rim.rotation.y = Math.PI; lens.renderOrder = rim.renderOrder = 2; glass.side = ringed.side = DoubleSide; rig.add(lens, rim); lenses.push(lens, rim); }
  const box = (x0, x1, y0, y1, z) => [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], [x0, y0, z]], [u0, u1, v0, v1] = h.crop, ray = (u, v, z) => [((u - h.center[0]) / h.focal) * z, ((v - h.center[1]) / h.focal) * z, z];
  const frame = (z) => [ray(u0, v0, z), ray(u1, v0, z), ray(u1, v1, z), ray(u0, v1, z), ray(u0, v0, z)], cone = (z) => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(([u, v]) => [[0, 0, 0], ray(u, v, z)]);
  const hull = [line(rig, box(B / 2 - 87.5, B / 2 + 87.5, -15, 15, -2), BLUE, 1.3, 0.85), line(rig, box(B / 2 - 87.5, B / 2 + 87.5, -15, 15, -32), BLUE, 1.2, 0.7), ...[-1, 1].flatMap((a) => [-1, 1].map((b) => line(rig, [[B / 2 + a * 87.5, b * 15, -2], [B / 2 + a * 87.5, b * 15, -32]], BLUE, 1.2, 0.7)))];
  const picture = line(rig, frame(near), BLUE, 1.6, 0.95), edges = cone(near).map((q) => line(rig, q, BLUE, 1, 0.42)), front = line(rig, frame(near), BLUE, 1.2, 0.7), rays = cone(near).map((q) => line(rig, q, BLUE, 0.9, 0.35)), sight = [0, B].map((x) => line(rig, [[x, 0, 0], [x, 0, 1]], BLUE, 1.5, 0.85));
  const met = new Mesh(new SphereGeometry(1.5, 20, 14), new MeshBasicMaterial({ color: BLUE, toneMapped: false, transparent: true, depthTest: false })); met.renderOrder = 4; scene.add(met); // the spot that both lenses see
  const corners = [B / 2 - 87.5, B / 2 + 87.5].flatMap((x) => [-15, 15].flatMap((y) => [-2, -32].map((z) => new Vector3(x, y, z).applyMatrix4(M))));
  const V = new Vector3(), I = M.clone().transpose(), eye = new Vector3(...h.eye); let w = 1, hh = 1;
  const inCamera = (p) => { V.set(...p).sub(rig.position).applyMatrix4(I); return [V.x, V.y, V.z]; };
  return {
    stage, data,
    resize(a, b) { w = a; hh = b; stage.resize(a, b); },
    /** mode print | shot | robot; tip, row, j: where the nozzle is, how far the path and the pictures are; grown: up to here the points have their full size; plane: how far the pixels have moved out of the picture, mm; alone 0..1: without the robot's position; rig, turn 0..1: camera body and view cone (the viewer may stand in the place of the camera); top: up to here over the nozzle the hot end is drawn, mm */
    frame(dt, { mode = 'print', tip = [0, 0, 0], row = 0, j = 0, grown = j, plane = 1e4, alone = 0, fresh = 0, look, shift = [0, 0], lamp = [0.22, -0.52, 0.82], spot = null, sight: both = 1, rig: seen = 1, turn = 0, top = 196 }) {
      const shot = mode === 'shot'; all.uTip.value.set(...tip); rig.position.copy(eye).add(all.uTip.value); all.uEye.value.copy(rig.position); all.uAlone.value = alone; all.uJ.value = j; all.uLag.value = j - grown; all.uFresh.value = fresh; cloud.board.u.uFat.value = lerp(1.7, 0.95, alone); all.uLamp.value.set(...lamp).normalize();
      const d = shot && plane < far ? plane : 1e4; cloud.vase.o.visible = cloud.board.o.visible = !shot; cloud.shot.o.visible = shot; cloud.tool.u.uOff.value.set(...tip); cloud.tool.u.uTop.value = top; cloud.tool.u.uSweep.value = cloud.shot.u.uSweep.value = d;
      end.value = row; path.show(shot ? 0 : 1 - alone); const moving = shot ? clamp((plane - near) / 20) * clamp((far - plane) / 90) : 0; front.show(moving); rays.forEach((q) => q.show(moving)); if (moving) { front.set(frame(d)); cone(d).forEach((q, i) => rays[i].set(q)); }
      stage.camera.setViewOffset(w, hh, -shift[0] * w, shift[1] * hh, w, hh); stage.look(look, dt);
      skins.forEach((m) => { m.opacity = m.userData.a * seen; }); [body, ...lenses].forEach((o) => { o.visible = seen > 0.02; }); hull.forEach((q) => q.show(seen)); picture.show(shot ? 1 : 0); edges.forEach((q) => q.show(turn)); dot.visible = !shot && alone < 0.99; dot.material.opacity = 1 - alone; dot.position.set(...tip);
      sight.forEach((q, i) => { q.show(spot ? both * (1 - alone) : 0); if (spot) q.set([[i * B, 0, 0], inCamera(spot)]); }); met.material.opacity = spot ? both * (1 - alone) : 0; met.visible = met.material.opacity > 0.01; if (spot) met.position.set(...spot); all.uPx.value = (hh * stage.renderer.getPixelRatio()) / (2 * Math.tan((stage.camera.fov * Math.PI) / 360)); scene.updateMatrixWorld(); stage.render();
    },
    /** place on the picture in px */
    project(p) { V.set(...p).project(stage.camera); return [((V.x + 1) / 2) * w, ((1 - V.y) / 2) * hh]; },
    /** the corners of the camera body while the nozzle is at a place, mm */
    corners(tip) { return corners.map((c) => [c.x + eye.x + tip[0], c.y + eye.y + tip[1], c.z + eye.z + tip[2]]); },
    /** unit vector to the right of the picture */
    get right() { const e = stage.camera.matrixWorld.elements; return [e[0], e[1], e[2]]; },
    fromCamera(p) { V.set(...p).applyMatrix4(M).add(rig.position); return [V.x, V.y, V.z]; },
    async warm() { cloud.shot.o.visible = true; await stage.renderer.compileAsync(scene, stage.camera); },
    dispose() { scene.traverse((o) => { o.material?.dispose?.(); }); tex.dispose(); stage.dispose(); },
    cloud,
  };
}
