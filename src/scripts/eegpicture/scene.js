// From the head to the picture a network reads: 62 electrodes leave the head and line up, each writes one row on three panes, one per band. The three rows of one electrode step out and become one line of color;
// then the panes slide together into one color picture, which goes through the layers of the network. Everything hangs on one number p: 0 head, 1 three panes, 1.5 the rows of one electrode, 2 one picture, 3 network. World: mm, z up.
import { AddEquation, CustomBlending, BufferGeometry, Color, CylinderGeometry, DataTexture, EdgesGeometry, Float32BufferAttribute, Group, IcosahedronGeometry, InstancedBufferAttribute, InstancedMesh, LineBasicMaterial, LineSegments, LinearFilter, Mesh, MeshStandardMaterial, Object3D, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, Quaternion, RepeatWrapping, ShaderMaterial, Vector3 } from 'three';
import { openStage } from '../printcell/stage.js';
import { clamp, lerp, smooth } from '../printcell/pack.js';
import { inSlices, rest } from '../slices.js';
import { E, PLACES, T, bands } from './signals.js';

export const TONES = [[0.94, 0.3, 0.26], [0.2, 0.76, 0.42], [0.27, 0.5, 1]]; // theta, alpha, beta with low gamma
const MIX = [[0.68, 0.12, 0.11], [0.08, 0.5, 0.17], [0.11, 0.24, 0.65]]; // the same three where they lie on each other: together they stay below full brightness, or strong places turn white
const WIDE = 300, TALL = 186, MIDZ = 112, SHOW = 132, APART = 150, HEAD = [0, 0, 128], R = [73, 93, 84], FOV = 19, LEFT = -WIDE / 2, SPEED = 9; // SHOW: columns of the running picture on a pane; SPEED: columns per second
const LAYERS = [ // schematic sizes: x of the first plate, plates, distance, size, pixels across (0: as fine as the picture)
  { x: 196, n: 5, gap: 10, size: 124, px: 44 }, { x: 262, n: 5, gap: 9, size: 84, px: 22 }, { x: 322, n: 8, gap: 7, size: 72, px: 18 }, { x: 392, n: 8, gap: 6, size: 44, px: 9 }];
const DENSE = 448, OUT = 500, OUTZ = [MIDZ + 26, MIDZ - 26];
const PICK = 26, ROW = TALL / E, BAR = 22, STEP = 46, EDGE = 1.1, FRONT = -APART - 55; // the electrode whose rows step out (C1); height of a row, of a row that has stepped out, distance between those three, width of their gold edge, and where they stand, in front of the panes

function* headShape() { // a head as one closed surface, made in slices: the outermost point of a soft union of simple bodies on every ray from the middle
  const sm = (a, b, k) => { const h = clamp(0.5 + (0.5 * (b - a)) / k, 0, 1); return lerp(b, a, h) - k * h * (1 - h); }, ell = (p, c, r) => { const x = (p[0] - c[0]) / r[0], y = (p[1] - c[1]) / r[1], z = (p[2] - c[2]) / r[2], l = Math.hypot(x, y, z); return (l - 1) * Math.min(...r); };
  const cap = (p, a, b, r) => { const d = [0, 1, 2].map((i) => b[i] - a[i]), q = [0, 1, 2].map((i) => p[i] - a[i]), h = clamp((q[0] * d[0] + q[1] * d[1] + q[2] * d[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2), 0, 1); return Math.hypot(q[0] - d[0] * h, q[1] - d[1] * h, q[2] - d[2] * h) - r; };
  const sdf = (p) => { const x = Math.abs(p[0]), s = [x, p[1], p[2]]; let d = ell(s, [0, 0, 0], R); d = sm(d, ell(s, [0, 34, -52], [50, 54, 58]), 26); d = sm(d, ell(s, [0, 60, -92], [27, 25, 20]), 22); d = sm(d, cap(s, [0, 86, -20], [0, 101, -46], 6.5), 15); d = sm(d, ell(s, [0, 84, -76], [13, 5, 6]), 12); d = -sm(-d, ell(s, [27, 118, -30], [20, 34, 11]), 16); d = sm(d, ell(s, [70, -6, -34], [7, 13, 23]), 9); return sm(d, cap(s, [0, -22, -70], [0, -34, -190], 47), 24); };
  const P = [], key = new Map(), idx = [], ball = new IcosahedronGeometry(1, 28), B = ball.attributes.position; // one point per place on the ball, so the head is smooth
  for (let i = 0; i < B.count; i++) {
    if (!(i % 256)) yield; const v = [B.getX(i), B.getY(i), B.getZ(i)], k = v.map((x) => Math.round(x * 5e3)).join();
    if (!key.has(k)) { let t = 235; for (let j = 0; j < 60; j++) { const d = sdf([v[0] * t, v[1] * t, v[2] * t]); t -= d; if (d < 0.05) break; } key.set(k, P.length / 3); P.push(v[0] * t, v[1] * t, v[2] * t); } // from outside inward, always by the distance that is free
    idx.push(key.get(k));
  }
  ball.dispose(); const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(P, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

export async function createPicture(canvas, quality) {
  const stage = await openStage(canvas, quality), { scene } = stage, data = await inSlices(bands()), form = await inSlices(headShape()), map = new DataTexture(data, T, E); map.wrapS = RepeatWrapping; map.magFilter = map.minFilter = LinearFilter; map.needsUpdate = true; scene.environmentIntensity = 0.8;
  const uShift = { value: 0 }, uGrow = { value: 0 }, uHide = { value: 0 }, uFlow = { value: 0 }, all = [];
  // head, looking to the left front
  const head = new Group(), skin = new MeshStandardMaterial({ color: 0x454c55, roughness: 0.48, metalness: 0.1, transparent: true }), bust = new Mesh(form, skin); head.add(bust); skin.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vDown;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvDown = position.z;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vDown;').replace('#include <opaque_fragment>', 'outgoingLight *= smoothstep(-142., -96., vDown);\n#include <opaque_fragment>'); }; head.position.set(...HEAD); head.rotation.z = Math.PI - 0.62; bust.castShadow = bust.receiveShadow = true; scene.add(head); all.push(skin); head.updateMatrixWorld(true);
  // electrodes
  const cup = new CylinderGeometry(1, 1.12, 0.55, 28).rotateX(Math.PI / 2), lamp = new MeshStandardMaterial({ roughness: 0.35, metalness: 0.05 }), dots = new InstancedMesh(cup, lamp, E); dots.instanceColor = new InstancedBufferAttribute(new Float32Array(E * 3), 3); dots.castShadow = true; dots.frustumCulled = false; scene.add(dots); all.push(lamp);
  lamp.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * 1.15;'); };
  const from = PLACES.map((p) => { const l = 1 / Math.hypot(p[0] / R[0], p[1] / R[1], p[2] / R[2]); return new Vector3(p[0] * l, p[1] * l, p[2] * l).applyMatrix4(head.matrixWorld); }), out = PLACES.map((p) => new Vector3(p[0] / R[0], p[1] / R[1], p[2] / R[2]).normalize().transformDirection(head.matrixWorld)), Q0 = out.map((n) => new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), n)), Q1 = new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), new Vector3(0, -1, 0)), rowZ = (e) => MIDZ + TALL / 2 - ((e + 0.5) / E) * TALL, home = PLACES.map((_, e) => new Vector3(LEFT - 5, 0, rowZ(e)));
  await rest();
  // the panes
  const vert = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }';
  const paint = (fragment, uniforms) => { const m = new ShaderMaterial({ vertexShader: vert, fragmentShader: fragment, uniforms: { map: { value: map }, uShift, uGrow, uHide, uFlow, ...uniforms }, transparent: true, depthWrite: false, side: 2, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor }); all.push(m); return m; };
  const paper = new PlaneGeometry(WIDE, TALL).rotateX(Math.PI / 2), wire = new EdgesGeometry(paper), pickOf = (b) => new Vector3(+(b === 0), +(b === 1), +(b === 2)), panes = TONES.map((tone, b) => { // theta stands at the back on the left, the fast bands in front on the right
    const m = paint(`varying vec2 vUv; uniform sampler2D map; uniform float uShift, uGrow, uHide; uniform vec3 uTone, uPick;
      void main() { float row = vUv.y * ${E}., f = fwidth(row), y = (${E}. - .5 - floor(row)) / ${E}.; float a = dot(texture2D(map, vec2(uShift - vUv.x * ${(SHOW / T).toFixed(5)}, y)).rgb, uPick);
        float gap = 1. - .55 * smoothstep(.5 - .16 - f, .5 - .04, abs(fract(row) - .5)) * smoothstep(.9, .3, f); float on = smoothstep(uGrow, uGrow - .02, vUv.x) * step(.0001, uGrow);
        gl_FragColor = vec4(uTone * (.05 + 1.02 * a) * gap * on, .9 * uHide * on); }`, { uTone: { value: new Vector3() }, uPick: { value: pickOf(b) } });
    const mesh = new Mesh(paper, m), line = new LineSegments(wire, new LineBasicMaterial({ color: new Color(...tone).lerp(new Color(1, 1, 1), 0.35), transparent: true, opacity: 0 })); mesh.position.z = line.position.z = MIDZ; mesh.renderOrder = 6 + b * 2; line.renderOrder = 7 + b * 2; scene.add(mesh, line); all.push(line.material); return { mesh, line, y: (1 - b) * APART, tone: m.uniforms.uTone.value };
  });
  // the three rows of one electrode once more, as bars with a gold edge: they step out of their panes, become one line and go to their place in the picture
  const strip = new PlaneGeometry(1, 1).rotateX(Math.PI / 2), bars = TONES.map((_, b) => {
    const m = paint(`varying vec2 vUv; uniform sampler2D map; uniform float uShift, uHigh, uCover, uOn; uniform vec3 uTone, uPick;
      void main() { vec2 q = (vUv - .5) * vec2(${(WIDE + 2 * EDGE).toFixed(1)}, uHigh + ${(2 * EDGE).toFixed(1)}), f = fwidth(q), d = vec2(${(WIDE / 2).toFixed(1)}, uHigh * .5) - abs(q); float a = dot(texture2D(map, vec2(uShift - (q.x / ${WIDE}. + .5) * ${(SHOW / T).toFixed(5)}, ${((PICK + 0.5) / E).toFixed(5)})).rgb, uPick);
        float inside = smoothstep(-.5, .5, d.x / f.x) * smoothstep(-.5, .5, d.y / f.y); gl_FragColor = mix(vec4(.95, .725, .23, 1.), vec4(uTone * (.05 + 1.02 * a), uCover), inside) * uOn; }`, { uTone: { value: new Vector3() }, uPick: { value: pickOf(b) }, uHigh: { value: ROW }, uCover: { value: 1 }, uOn: { value: 0 } });
    const mesh = new Mesh(strip, m); mesh.renderOrder = b === 1 ? 20 : 21; scene.add(mesh); return { mesh, u: m.uniforms };
  });
  // the layers: every plate is a weighted mix of the three bands cut off at zero, coarser from layer to layer
  const plate = new PlaneGeometry(1, 1).rotateX(Math.PI / 2).rotateZ(Math.PI / 2), plateWire = new EdgesGeometry(plate), plates = []; let seed = 7; const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  LAYERS.forEach((L, l) => { for (let i = 0; i < L.n; i++) {
    const w = [rnd() * 2 - 0.8, rnd() * 2 - 0.8, rnd() * 2 - 0.8], m = paint(`varying vec2 vUv; uniform sampler2D map; uniform float uShift, uOn, uFlow, uAt; uniform vec4 uMix; uniform float uPx;
      void main() { vec2 q = (floor(vUv * uPx) + .5) / uPx; vec3 a = texture2D(map, vec2(uShift - q.x * ${(SHOW / T).toFixed(5)}, 1. - q.y)).rgb; float v = clamp(dot(a, uMix.xyz) * 1.5 + uMix.w, 0., 1.); vec2 g = abs(fract(vUv * uPx) - .5), f = fwidth(vUv * uPx); float gap = 1. - .5 * max(smoothstep(.34, .5, g.x), smoothstep(.34, .5, g.y)) * smoothstep(.7, .3, max(f.x, f.y));
        float light = exp(-pow((uFlow - uAt) / 26., 2.)); gl_FragColor = vec4(vec3(.86, .89, .94) * (.05 + v * (.62 + .5 * light)) * gap * uOn, .86 * uOn); }`, { uOn: { value: 0 }, uAt: { value: L.x + i * L.gap }, uMix: { value: [...w, 0.02 - 0.12 * rnd()] }, uPx: { value: L.px } });
    const mesh = new Mesh(plate, m), line = new LineSegments(plateWire, new LineBasicMaterial({ color: 0x9aa3b0, transparent: true, opacity: 0 })); mesh.position.set(L.x + i * L.gap, 0, MIDZ); mesh.scale.setScalar(L.size); line.position.copy(mesh.position); line.scale.copy(mesh.scale); mesh.renderOrder = 40 - plates.length; line.renderOrder = 40 - plates.length + 0.5; scene.add(mesh, line); all.push(line.material); plates.push({ mesh, line, m, k: (l + i / L.n) / 5.2, x: L.x + i * L.gap });
  } });
  const ball = new IcosahedronGeometry(1, 4), cells = new InstancedMesh(ball, new MeshStandardMaterial({ color: 0xc9d0da, roughness: 0.4 }), 12), O = new Object3D(); cells.frustumCulled = false; cells.castShadow = true; scene.add(cells); all.push(cells.material);
  let wires; { const L = []; for (let i = 0; i < 10; i++) for (const z of OUTZ) L.push(DENSE, 0, MIDZ + (i - 4.5) * 13, OUT, 0, z); wires = new LineSegments(new BufferGeometry().setAttribute('position', new Float32BufferAttribute(L, 3)), new LineBasicMaterial({ color: 0x9aa3b0, transparent: true, opacity: 0 })); wires.renderOrder = 50; scene.add(wires); all.push(wires.material); }

  // camera: five views, each fitted to its points, blended along p
  const corners = (x0, x1, y0, y1, z0, z1) => [x0, x1].flatMap((x) => [y0, y1].flatMap((y) => [z0, z1].map((z) => [x, y, z])));
  const KEYS = [{ az: -100, el: 0.16, pts: corners(-74, 74, -74, 74, 2, 220) }, { az: -146, el: 0.24, slim: -150, pts: corners(LEFT - 8, -LEFT, -APART, APART, MIDZ - TALL / 2, MIDZ + TALL / 2) }, { az: -104, el: 0.1, pts: corners(LEFT - 22, -LEFT + EDGE, FRONT, FRONT + 1, MIDZ - STEP - BAR / 2, MIDZ + STEP + BAR / 2) }, { az: -104, el: 0.1, pts: corners(LEFT - 10, -LEFT, -4, 4, MIDZ - TALL / 2, MIDZ + TALL / 2) }, { az: -133, el: 0.2, slim: -147, pts: [...corners(LEFT - 8, -LEFT, -2, 2, MIDZ - TALL / 2, MIDZ + TALL / 2), ...corners(LAYERS[0].x, LAYERS[0].x + 40, -62, 62, MIDZ - 62, MIDZ + 62), ...corners(OUT, OUT + 6, -8, 8, MIDZ - 60, MIDZ + 60)] }];
  const V = { target: new Vector3(), az: 0, el: 0.2, dist: 1000, fov: FOV, fit: 0 }, col = new Color(), gold = new Color(0xf2b93b), M = new Vector3(), q = new Quaternion(), A = new Object3D(); let views = KEYS.map(() => ({ t: new Vector3(), az: 0, el: 0.2, d: 1000 })), clock = 0, shift = 60, WW = 1, HH = 1, at = 0, pick = 0; const AT = [0, 1, 1.5, 2, 3], low = 26; // low: room for the names of the bands below the panes, the rows and the picture
  const right = new Vector3(), upv = new Vector3(), dirv = new Vector3();
  function fit(key, W, H, pad, narrow) { // distance and middle so that all points stay inside for the whole sway
    const f = H / 2 / Math.tan((FOV * Math.PI) / 360), az = ((narrow && key.slim) || key.az) * (Math.PI / 180), t = new Vector3(); for (const p of key.pts) t.add(M.set(...p)); t.divideScalar(key.pts.length); let d = 900;
    for (let it = 0; it < 24; it++) { let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const s of [-SWAY, 0, SWAY]) { dirv.set(Math.cos(key.el) * Math.cos(az + s), Math.cos(key.el) * Math.sin(az + s), Math.sin(key.el)); right.set(-dirv.y, dirv.x, 0).normalize(); upv.crossVectors(dirv, right); for (const p of key.pts) { M.set(...p).sub(t); const z = d - M.dot(dirv), x = (f * M.dot(right)) / z, y = (f * M.dot(upv)) / z; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } }
      const [l, r, o, u] = pad, w = W - l - r, h = H - o - u, k = Math.max((x1 - x0) / w, (y1 - y0) / h); d *= lerp(1, k, 0.8); dirv.set(Math.cos(key.el) * Math.cos(az), Math.cos(key.el) * Math.sin(az), Math.sin(key.el)); right.set(-dirv.y, dirv.x, 0).normalize(); upv.crossVectors(dirv, right); t.addScaledVector(right, (((x0 + x1) / 2 - (l - r) / 2) * d) / f).addScaledVector(upv, (((y0 + y1) / 2 - (u - o) / 2) * d) / f); }
    return { t, az, el: key.el, d };
  }
  const SWAY = 0.1; stage.leave(0.001);
  return {
    stage, get el() { return V.el; }, rest() { clock = 0; shift = 60; },
    room(W, H, narrow, labels) { WW = W; HH = H; const m = Math.min(W, H) * 0.035; views = KEYS.map((k, i) => fit(k, W, H, i === 4 ? [m, labels, m, m] : i ? [m, m, m, Math.max(m, low)] : [m, m, m, m], narrow)); },
    /** where the two answers stand in the picture, CSS pixels */
    answers() { return OUTZ.map((z) => { M.set(OUT, 0, z).project(stage.camera); return [((M.x + 1) / 2) * WW, ((1 - M.y) / 2) * HH]; }); },
    /** where the names of the bands stand (their widths are given), CSS pixels and strength: below the left end of each pane and of each row, then side by side below the picture */
    names(wide) {
      const row = at > 1.7, on = row ? smooth((at - 1.86) / 0.12) * (1 - smooth((at - 2.1) / 0.3)) : smooth((at - 0.86) / 0.12) * (1 - smooth((at - 1.5) / 0.08)); let x = 0;
      return wide.map((w, b) => { const s = row ? 0 : pick; M.set(LEFT, row ? 0 : lerp(panes[b].y, FRONT, s), lerp(MIDZ - TALL / 2, MIDZ + (1 - b) * STEP - BAR / 2 - EDGE, s)).project(stage.camera); const l = ((M.x + 1) / 2) * WW + x; if (row) x += w + 16; return [clamp(l, 6, WW - w - 6), Math.min(((1 - M.y) / 2) * HH + 3, HH - 23), on]; });
    },
    frame(dt, p, drift = 1) {
      at = p; pick = smooth((p - 1.03) / 0.42); const join = smooth((p - 1.5) / 0.14), land = smooth((p - 1.73) / 0.25), apart = pick * (1 - land), mark = pick * (1 - smooth((p - 2.12) / 0.3)); // the rows of one electrode: out of their panes, onto each other, to their place; mark: the line keeps its gold edge in the picture
      clock += dt * drift; const run = 1 - smooth(clamp((p - 2.25) / 0.5)), grow = smooth(clamp((p - 0.5) / 0.5)), merge = smooth((p - 1.7) / 0.3), net = clamp((p - 2.15) / 0.85), gone = smooth(clamp((p - 0.12) / 0.45)); shift += dt * SPEED * run * drift; uShift.value = shift / T; uGrow.value = grow * 1.03; uHide.value = 1 - merge; uFlow.value = ((clock * 190) % 620) - 40;
      skin.opacity = 1 - gone; head.visible = gone < 0.995; skin.depthWrite = gone < 0.5; bust.castShadow = gone < 0.3; bust.scale.setScalar(1 - gone * 0.06);
      const now = ((Math.floor(shift) % T) + T) % T, nxt = (now + 1) % T, u = shift - Math.floor(shift);
      for (let e = 0; e < E; e++) {
        const k = smooth(clamp((p * 1.55 - 0.15 - (e / E) * 0.55) / 0.72)), bow = Math.sin(Math.PI * k) * 34; A.position.lerpVectors(from[e], home[e], k).addScaledVector(out[e], bow); A.quaternion.slerpQuaternions(Q0[e], Q1, k); A.scale.setScalar(lerp(5.2, 1.5, k)); if (e === PICK && mark) { A.position.lerp(M.set(LEFT - 13, FRONT, MIDZ), apart); A.scale.setScalar(lerp(lerp(1.5, 2.6, mark), 6.5, apart)); } A.updateMatrix(); dots.setMatrixAt(e, A.matrix);
        const o0 = (e * T + now) * 4, o1 = (e * T + nxt) * 4; col.setRGB(0, 0, 0); for (let b = 0; b < 3; b++) { const a = lerp(data[o0 + b], data[o1 + b], u) / 255; col.r += TONES[b][0] * a; col.g += TONES[b][1] * a; col.b += TONES[b][2] * a; } col.r = Math.min(1, col.r * 1.05) ** 2.2; col.g = Math.min(1, col.g * 1.05) ** 2.2; col.b = Math.min(1, col.b * 1.05) ** 2.2; col.multiplyScalar((1 - 0.5 * clamp(p - 1)) * (1 - 0.8 * apart)); if (e === PICK) col.lerp(gold, mark); dots.setColorAt(e, col);
      } dots.instanceMatrix.needsUpdate = dots.instanceColor.needsUpdate = true;
      const tone = (v, b, mix, k) => v.set(...TONES[b].map((x, j) => lerp(x, MIX[b][j], mix) * k)), dim = 1 - 0.88 * apart;
      panes.forEach((n, b) => { n.mesh.position.y = n.line.position.y = n.y * (1 - merge); n.line.material.opacity = 0.75 * smooth(clamp((p - 0.85) / 0.15)) * (1 - merge) * (1 - 0.75 * apart); n.mesh.visible = grow > 0; tone(n.tone, b, merge, dim); });
      bars.forEach(({ mesh, u }, b) => { const h = lerp(ROW, BAR, apart); mesh.visible = mark > 0; mesh.position.set(0, lerp(lerp(panes[b].y, FRONT, pick), 0, land), lerp(lerp(rowZ(PICK), MIDZ + (1 - b) * STEP * (1 - join), pick), rowZ(PICK), land)); mesh.scale.set(WIDE + 2 * EDGE, 1, h + 2 * EDGE); u.uHigh.value = h; u.uOn.value = Math.min(1, mark * 5); u.uCover.value = b === 1 ? 0.97 : 0.97 * (1 - clamp(join * 4)); tone(u.uTone.value, b, join, 1); });
      for (const n of plates) { const on = smooth(clamp(net * 1.5 - n.k * 0.9)); n.m.uniforms.uOn.value = on; n.line.material.opacity = 0.55 * on; n.mesh.visible = n.line.visible = on > 0.001; }
      const cells0 = smooth(clamp(net * 1.5 - 0.62)), ans = smooth(clamp(net * 1.6 - 0.72)); for (let i = 0; i < 12; i++) { const end = i > 9; O.position.set(end ? OUT : DENSE, 0, end ? OUTZ[i - 10] : MIDZ + (i - 4.5) * 13); O.scale.setScalar(Math.max(1e-4, end ? 9 * ans : 4 * cells0)); O.updateMatrix(); cells.setMatrixAt(i, O.matrix); } cells.instanceMatrix.needsUpdate = true; cells.visible = cells0 > 0; wires.material.opacity = 0.32 * ans; wires.visible = ans > 0;
      let i = 0; while (i < 3 && p >= AT[i + 1]) i++; const wait = i === 2 ? 0.12 : 0, s = smooth((p - AT[i] - wait) / (AT[i + 1] - AT[i] - wait)), a = views[i], b = views[i + 1]; // the view rests while the three rows become one line
      V.target.lerpVectors(a.t, b.t, s); V.az = lerp(a.az, b.az, s) + SWAY * Math.sin((clock / 15) * 2 * Math.PI); V.el = lerp(a.el, b.el, s); V.dist = Math.exp(lerp(Math.log(a.d), Math.log(b.d), s)); stage.camera.clearViewOffset(); stage.look(V, dt); stage.light(M.set(0, 0, 110), 260); stage.render();
    },
    async warm() { await stage.prepare(); },
    dispose() { for (const m of all) m.dispose(); map.dispose(); stage.dispose(); },
  };
}
