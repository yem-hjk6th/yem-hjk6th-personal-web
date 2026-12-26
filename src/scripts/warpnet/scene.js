// Two pairs of sketches on two boards. Blue lies the target; the other sketch is made of gold balls that hang in a net.
// The net is the network's answer: every knot is one pixel of the result and starts where that pixel is fetched from. Pulled straight, it carries the sketch to its new place.
// World: mm, z up; a sketch is 300 mm wide (64 x 64 pixels).
import { BoxGeometry, BufferAttribute, BufferGeometry, CircleGeometry, Color, Group, IcosahedronGeometry, InstancedBufferAttribute, InstancedMesh, Mesh, MeshBasicMaterial, MeshStandardMaterial, Vector2, Vector3 } from 'three';
import { createStage } from '../printcell/stage.js';
import { clamp, lerp } from '../printcell/pack.js';

const GOLD = new Color(0xf2b93b), BLUE = new Color(0x6f9fe6), SIZE = 300, SPACE = 344, ALONE = 560, FOV = 19, EL = 1.02, HIGH = 5, SEEN = 0.12, STEP = 3; // STEP: every third line of pixels is drawn as a thread
const bytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

/** a pair as arrays: places of the knots before (from) and after (to), brightness of both sketches */
export function decode(p, n) {
  const N = n * n, to = new Float32Array(N * 2), from = new Float32Array(N * 2), raw = p.net && new Int16Array(bytes(p.net).buffer);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = (j * n + i) * 2; to[k] = (i + 0.5) / n; to[k + 1] = (j + 0.5) / n; from[k] = raw ? raw[k] / 16384 : to[k]; from[k + 1] = raw ? raw[k + 1] / 16384 : to[k + 1]; }
  const wide = new Float32Array(N).fill(1); if (raw) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { // how much the net is stretched at a knot: fewer balls for the same line, so larger ones
    const a = (j * n + Math.max(0, i - 1)) * 2, b = (j * n + Math.min(n - 1, i + 1)) * 2, c = (Math.max(0, j - 1) * n + i) * 2, d = (Math.min(n - 1, j + 1) * n + i) * 2, u = Math.max(1, Math.min(n - 1, i + 1) - Math.max(0, i - 1)), v = Math.max(1, Math.min(n - 1, j + 1) - Math.max(0, j - 1));
    wide[j * n + i] = Math.sqrt(clamp(Math.abs(((from[b] - from[a]) / u) * ((from[d + 1] - from[c + 1]) / v) - ((from[b + 1] - from[a + 1]) / u) * ((from[d] - from[c]) / v)) * n * n, 0.3, 1.8)); }
  return { from, to, wide, result: bytes(p.result), target: bytes(p.target) };
}

export function createBoards(canvas, quality, data) {
  const stage = createStage(canvas, quality), { scene } = stage, n = data.n, N = n * n, cell = SIZE / n, ball = new IcosahedronGeometry(1, quality.fine ? 2 : 1); scene.environmentIntensity = 0.95;
  const ground = new Mesh(new CircleGeometry(2200, 72), new MeshStandardMaterial({ color: 0x15171a, roughness: 0.9, metalness: 0.05 })); ground.position.z = -7; ground.receiveShadow = true; scene.add(ground);
  const uAt = { value: 0 }, uHalf = { value: new Vector2(400, 200) }; // the ground turns black toward the edge of the picture
  ground.material.onBeforeCompile = (s) => { Object.assign(s.uniforms, { uAt, uHalf }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vG;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvG = position.xy;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vG; uniform float uAt; uniform vec2 uHalf;').replace('#include <opaque_fragment>', 'outgoingLight *= smoothstep(1., .35, length((vG - vec2(uAt, 0.)) / uHalf));\n#include <opaque_fragment>'); };
  const uPx = { value: 1 }, slab = new MeshStandardMaterial({ color: 0x191c20, roughness: 0.72, metalness: 0.1 }), O = new Vector3();
  const boards = data.pairs.map((p, b) => {
    const D = decode(p, n), side = b - (data.pairs.length - 1) / 2, board = new Group(), plate = new Mesh(new BoxGeometry(SIZE + 14, SIZE + 14, 7).translate(0, 0, -3.5), slab); plate.receiveShadow = plate.castShadow = true; board.add(plate); board.position.x = side * SPACE; scene.add(board);
    const px = (u) => (u - 0.5) * SIZE, py = (v) => (0.5 - v) * SIZE;
    // the target, flat like ink
    const ink = []; for (let k = 0; k < N; k++) if (D.target[k] / 255 > SEEN) ink.push(k); const flat = new InstancedMesh(ball, new MeshStandardMaterial({ color: BLUE, roughness: 0.6, metalness: 0.02 }), ink.length), F = flat.instanceMatrix.array; F.fill(0); ink.forEach((k, i) => { const r = 0.6 * cell * Math.sqrt(D.target[k] / 255), o = i * 16; F[o] = F[o + 5] = r; F[o + 10] = 0.9; F[o + 12] = px(D.to[k * 2]); F[o + 13] = py(D.to[k * 2 + 1]); F[o + 14] = 0.2; F[o + 15] = 1; }); flat.receiveShadow = true; flat.frustumCulled = false; board.add(flat);
    // the sketch that is moved
    const list = []; for (let k = 0; k < N; k++) if (D.result[k] / 255 > SEEN) list.push(k); const balls = new InstancedMesh(ball, new MeshStandardMaterial({ color: GOLD, roughness: 0.34, metalness: 0.06 }), list.length); balls.castShadow = balls.receiveShadow = true; balls.frustumCulled = false; board.add(balls); const B = balls.instanceMatrix.array; B.fill(0); for (let i = 0; i < list.length; i++) B[i * 16 + 15] = 1;
    // the net: one sheet, its threads are drawn by the pixel
    const geo = new BufferGeometry(), P = new Float32Array(N * 3), U = new Float32Array(N * 2), I = []; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * n + i; U[k * 2] = i; U[k * 2 + 1] = j; if (i < n - 1 && j < n - 1) I.push(k, k + n, k + 1, k + 1, k + n, k + n + 1); }
    geo.setAttribute('position', new BufferAttribute(P, 3)); geo.setAttribute('uv', new BufferAttribute(U, 2)); geo.setIndex(I); const thread = new MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, side: 2 }); thread.customProgramCacheKey = () => 'net';
    thread.onBeforeCompile = (s) => { s.uniforms.uPx = uPx; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvN = uv;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vN; uniform float uPx;
      float thread(float p) { float d = fwidth(p); return 1. - smoothstep(d * .42 * uPx, d * (.42 * uPx + 1.), abs(fract(p - .5) - .5)); }`).replace('#include <opaque_fragment>', `float t = max(thread(vN.x / ${STEP}.), thread(vN.y / ${STEP}.)); diffuseColor = vec4(mix(vec3(.55, .62, .72), vec3(.82, .85, .9), t), .045 + .5 * t); outgoingLight = diffuseColor.rgb;\n#include <opaque_fragment>`); };
    const net = new Mesh(geo, thread); net.frustumCulled = false; net.renderOrder = 2; board.add(net);
    let last = -1;
    return { board, side, mats: [flat.material, balls.material, thread], place(t) {
      if (t === last) return; last = t; for (let k = 0; k < N; k++) { P[k * 3] = px(lerp(D.from[k * 2], D.to[k * 2], t)); P[k * 3 + 1] = py(lerp(D.from[k * 2 + 1], D.to[k * 2 + 1], t)); P[k * 3 + 2] = HIGH; } geo.attributes.position.needsUpdate = true;
      for (let i = 0; i < list.length; i++) { const k = list[i], o = i * 16, r = 0.5 * cell * Math.sqrt(D.result[k] / 255) * lerp(D.wide[k], 1, t); B[o] = B[o + 5] = B[o + 10] = r; B[o + 12] = P[k * 3]; B[o + 13] = P[k * 3 + 1]; B[o + 14] = HIGH; } balls.instanceMatrix.needsUpdate = true;
    } };
  });
  const V = { target: new Vector3(), az: -Math.PI / 2, el: EL, dist: 1500, fov: FOV, fit: 0 }, eye = { x: 0, v: 0, to: 0 }; let clock = 0, one = false, jump = true; stage.leave(0.001);
  return {
    stage, get el() { return EL; }, get moving() { return Math.abs(eye.x - eye.to) > 0.3; }, rest() { clock = 0; }, now() { jump = true; },
    /** t: 0 the net as the network bends it, 1 pulled straight; which: the board in the middle of the picture when only one is on show */
    frame(dt, t, which = 0, drift = 1) { clock += dt * drift; for (const b of boards) b.place(t); eye.to = one ? boards[which].board.position.x : 0; if (jump) { eye.x = eye.to; eye.v = 0; jump = false; } else { const w = 6, e = Math.exp(-w * dt), x = eye.x - eye.to, b = eye.v + w * x; eye.x = eye.to + (x + b * dt) * e; eye.v = (eye.v - w * b * dt) * e; } V.target.x = uAt.value = eye.x; V.az = -Math.PI / 2 + 0.13 * Math.sin((clock / 14) * 2 * Math.PI); O.set(eye.x, 0, 0); stage.look(V, dt); stage.light(O, one ? 260 : 440); uPx.value = stage.renderer.getPixelRatio(); stage.render(); },
    /** the camera's distance for a picture of W x H CSS pixels: both boards, or one of them on narrow pages; x: free margin */
    room(W, H, single, x, y) { one = single; for (const b of boards) b.board.position.x = b.side * (one ? ALONE : SPACE); const f = H / 2 / Math.tan((FOV * Math.PI) / 360), hw = (one ? 0 : SPACE / 2) + SIZE / 2 + 7, hh = SIZE / 2 + 7, se = Math.sin(EL), ce = Math.cos(EL), turn = 0.13, X = hw * Math.cos(turn) + hh * Math.sin(turn), Y = hh * Math.cos(turn) + hw * Math.sin(turn); const near = Y * ce; V.dist = Math.max(near + (f * X) / (W / 2 - x), near + (f * Y * se) / (H / 2 - y)); V.target.z = 0; uHalf.value.set((W / 2 / f) * V.dist, (H / 2 / f / se) * V.dist); const { camera } = stage; const up = (f * Y * se) / (V.dist + Y * ce), down = (f * Y * se) / (V.dist - Y * ce); camera.setViewOffset(W, H, 0, (down - up) / 2, W, H); camera.updateProjectionMatrix(); },
    async warm() { await stage.renderer.compileAsync(scene, stage.camera); },
    dispose() { for (const m of [slab, ground.material, ...boards.flatMap((b) => b.mats)]) m.dispose(); stage.dispose(); },
  };
}
