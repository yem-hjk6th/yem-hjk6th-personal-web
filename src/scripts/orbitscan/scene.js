// The print on its cloth with the colors of the photographs, every camera place as a small picture frame, and the views that come in as dots on their measured surface.
import { BufferAttribute, BufferGeometry, DataTexture, DoubleSide, DynamicDrawUsage, LinearFilter, LinearMipmapLinearFilter, Matrix4, Mesh, Quaternion, RedFormat, ShaderMaterial, TextureLoader, UnsignedByteType, Vector3 } from 'three';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { createStage } from '../printcell/stage.js';
import { clamp, lerp } from '../printcell/pack.js';
import { sheetOf } from './data.js';

export const FRONT = 62; // mm from the lens to the small picture
export const PATCH = 150, SHOW = 3; // mm: half the side of the close-up; heights in it are three times as large, as in the first figure
const BLUE = [0.64, 0.784, 1], GRAY = [0.42, 0.42, 0.43], COLS = 6, ROWS = 5;
const DOTS = `float dots(vec2 q, float r) { vec2 g = abs(fract(q) - .5); float d = length(g), a = max(fwidth(q.x), fwidth(q.y)), c = clamp((r - d) / max(a, 1e-4) + .5, 0., 1.), mean = clamp(3.1416 * r * r, 0., 1.); return mix(c, mean, smoothstep(.45, 1.1, a)); }`; // round dots; where they get smaller than a pixel, their mean

export function createOrbitScene(canvas, data, { dpr = 2, atlas, surface, colors, relief }) {
  const { h, height, rim, sees } = data, stage = createStage(canvas, { dpr, shadow: 256 }), { scene, renderer } = stage, [X0, X1, Y0, Y1] = h.box, N = h.views.length; renderer.shadowMap.enabled = false;
  for (const t of [atlas, surface, colors, relief]) { t.minFilter = LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; }
  // ---- the surface: heights from all views together, colors from the photographs
  const { nx, ny, step } = h, n = nx * ny, P = new Float32Array(n * 3), Nn = new Float32Array(n * 3), idx = [];
  for (let r = 0, i = 0; r < ny; r++) for (let c = 0; c < nx; c++, i++) {
    P[i * 3] = X0 + c * step; P[i * 3 + 1] = Y0 + r * step; P[i * 3 + 2] = height[i];
    const a = height[r * nx + Math.max(0, c - 1)], b = height[r * nx + Math.min(nx - 1, c + 1)], d = height[Math.max(0, r - 1) * nx + c], e = height[Math.min(ny - 1, r + 1) * nx + c], x = (a - b) / (2 * step), y = (d - e) / (2 * step), l = Math.hypot(x, y, 1); Nn.set([x / l, y / l, 1 / l], i * 3);
    if (r < ny - 1 && c < nx - 1 && rim[i] && rim[i + 1] && rim[i + nx] && rim[i + nx + 1]) idx.push(i, i + 1, i + nx, i + 1, i + nx + 1, i + nx);
  }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(P, 3)); g.setAttribute('normal', new BufferAttribute(Nn, 3)); g.setAttribute('rim', new BufferAttribute(Float32Array.from(rim, (v) => v / 2), 1)); g.setIndex(idx);
  const seen = new Uint8Array(h.kx * h.ky), tSeen = new DataTexture(seen, h.kx, h.ky, RedFormat, UnsignedByteType); tSeen.minFilter = tSeen.magFilter = LinearFilter; tSeen.unpackAlignment = 1;
  const shared = { uLamp: { value: new Vector3(-0.5, 0.62, 0.62).normalize() }, uShow: { value: 1 } };
  const ground = new Mesh(g, new ShaderMaterial({
    uniforms: { ...shared, tMap: { value: surface }, tSeen: { value: tSeen }, uBox: { value: [X0, Y0, X1 - X0, Y1 - Y0] }, uSee: { value: [(h.kx - 1) * h.cell, (h.ky - 1) * h.cell, h.kx, h.ky] }, uDim: { value: 1 }, tColors: { value: colors }, tRelief: { value: relief }, uNear: { value: 0 }, uEdge: { value: PATCH }, uPx: { value: 1 } },
    vertexShader: `attribute float rim; uniform float uBox[4], uSee[4], uNear; varying vec2 vU, vS, vP; varying vec3 vN; varying float vR;
      void main() { vec2 q = position.xy - vec2(uBox[0], uBox[1]); vP = position.xy; vU = q / vec2(uBox[2], uBox[3]); vS = (q / vec2(uSee[0], uSee[1]) * (vec2(uSee[2], uSee[3]) - 1.) + .5) / vec2(uSee[2], uSee[3]); vN = normal; vR = rim; vec2 far = abs(vP); float up = 1. + ${(SHOW - 1).toFixed(1)} * uNear * (1. - smoothstep(${(PATCH - 12).toFixed(1)}, ${PATCH.toFixed(1)}, max(far.x, far.y))); gl_Position = projectionMatrix * viewMatrix * vec4(position.xy, position.z * up, 1.); }`,
    fragmentShader: `${DOTS} uniform sampler2D tMap, tSeen, tColors, tRelief; uniform vec3 uLamp; uniform float uShow, uDim, uNear, uEdge, uPx; varying vec2 vU, vS, vP; varying vec3 vN; varying float vR;
      void main() {
        float s = texture2D(tSeen, vS).r * smoothstep(0., 60., vR), r = s < .004 ? 0. : .14 + .66 * s, on = dots(vP / 4.2, r), wide = fwidth(vP.x); vec2 far = abs(vP); float patch_ = uNear * (1. - smoothstep(${(PATCH - 14).toFixed(1)}, ${(PATCH - 1).toFixed(1)}, max(far.x, far.y))); if (max(on, patch_) < .01) discard; // the more views see a place, the denser the surface
        vec3 c = texture2D(tMap, vU).rgb; c *= c; vec3 n = normalize(vN); float key = max(dot(n, uLamp), 0.), light = .30 + 1.45 * key; // the light is added; the folds of the photographs stay
        light *= 1. - .74 * smoothstep(.30, 1.02, length((vP - vec2(20., 40.)) / vec2(560., 420.))); vec3 all = sqrt(c * light) * on * uDim;
        if (uNear > 0.) { // close up: left of the edge the colors of the photographs, right of it only the heights, as a gray relief under a low light
          vec2 e = vP / ${(2 * PATCH).toFixed(1)} + .5; float x = (vP.x - uEdge) / max(wide, 1e-4); vec3 q = mix(texture2D(tColors, e).rgb * 1.09, texture2D(tRelief, e).rgb, smoothstep(-.7, .7, x)); q = mix(q, vec3(.64, .785, 1.), 1. - smoothstep(uPx - .5, uPx + .5, abs(x)));
          all = mix(all, q * patch_ / max(uNear, 1e-3), uNear);
        }
        gl_FragColor = vec4(all * uShow, 1.);
      }` })); ground.frustumCulled = false; ground.renderOrder = -2; scene.add(ground);
  /** list: how much each view counts, 0 .. 1 */
  const many = new Float32Array(seen.length), soft = new Float32Array(seen.length); let was = '';
  function cover(list) {
    const key = list.map((v) => v.toFixed(2)).join(); if (key === was) return; was = key; const { kx, ky } = h; many.fill(0); for (let v = 0; v < N; v++) if (list[v]) { const s = sees[v], a = list[v]; for (let i = 0; i < many.length; i++) many[i] += s[i] * a; }
    for (let k = 0; k < 3; k++) { for (let r = 0, i = 0; r < ky; r++) for (let c = 0; c < kx; c++, i++) soft[i] = (many[i] * 2 + many[c ? i - 1 : i] + many[c < kx - 1 ? i + 1 : i]) / 4; for (let r = 0, i = 0; r < ky; r++) for (let c = 0; c < kx; c++, i++) many[i] = (soft[i] * 2 + soft[r ? i - kx : i] + soft[r < ky - 1 ? i + kx : i]) / 4; } // no hard edge where a picture ends
    const part = lerp(0.95, 3.4, clamp((list.reduce((a, b) => a + b, 0) - 1) / 14)); for (let i = 0; i < seen.length; i++) seen[i] = 255 * (1 - Math.exp(-many[i] / part)); tSeen.needsUpdate = true;
  }

  // ---- the small pictures, all in one mesh, and their edges
  const M = (a) => new Matrix4().set(a[0], a[1], a[2], a[3], a[4], a[5], a[6], a[7], a[8], a[9], a[10], a[11], 0, 0, 0, 1), homes = h.views.map((v) => M(v.at)), wrong = h.views.map((v) => (v.wrong ? M(v.wrong) : null)), poses = homes.map((m) => m.clone());
  const corners = h.views.map(({ crop: [x, y, w, hh] }) => [[x, y], [x + w, y], [x + w, y + hh], [x, y + hh]].map(([a, b]) => new Vector3(((a - h.center[0]) / h.focal) * FRONT, ((b - h.center[1]) / h.focal) * FRONT, FRONT)));
  const fp = new BufferGeometry(), fP = new Float32Array(N * 12), fU = new Float32Array(N * 8), fT = new Float32Array(N * 8), fi = [];
  for (let v = 0; v < N; v++) { const c = v % COLS, r = (v / COLS) | 0, e = 0.0012; [[0, 0], [1, 0], [1, 1], [0, 1]].forEach(([a, b], k) => fU.set([(c + (a ? 1 - e : e)) / COLS, 1 - (r + (b ? 1 - e : e)) / ROWS], (v * 4 + k) * 2)); fi.push(v * 4, v * 4 + 3, v * 4 + 1, v * 4 + 1, v * 4 + 3, v * 4 + 2); }
  const place = new BufferAttribute(fP, 3).setUsage(DynamicDrawUsage), tone = new BufferAttribute(fT, 2).setUsage(DynamicDrawUsage); fp.setAttribute('position', place); fp.setAttribute('uv', new BufferAttribute(fU, 2)); fp.setAttribute('tone', tone); fp.setIndex(fi);
  const photos = new Mesh(fp, new ShaderMaterial({ side: DoubleSide, transparent: true, uniforms: { ...shared, tMap: { value: atlas } }, vertexShader: 'attribute vec2 tone; varying vec2 vU, vT; void main() { vU = uv; vT = tone; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
    fragmentShader: 'uniform sampler2D tMap; uniform float uShow; varying vec2 vU, vT; void main() { if (vT.x < .004) discard; vec3 c = texture2D(tMap, vU).rgb; float g = dot(c, vec3(.3, .59, .11)); c = mix(c * 1.12, vec3(g * .62), vT.y); gl_FragColor = vec4(c * uShow, vT.x); }' })); photos.frustumCulled = false; photos.renderOrder = 2; scene.add(photos);
  const EDGES = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 0], [4, 1], [4, 2], [4, 3]], per = EDGES.length, lg = new LineSegmentsGeometry(); lg.setPositions(new Float32Array(N * per * 6)); lg.setColors(new Float32Array(N * per * 6));
  const lm = new LineMaterial({ linewidth: 1.7, vertexColors: true, transparent: true }); lm.toneMapped = false; const edges = new LineSegments2(lg, lm); edges.frustumCulled = false; edges.renderOrder = 3; scene.add(edges);
  // four rays from the lens of one view to the corners of what it sees on the table
  const down = homes.map((m, v) => corners[v].map((c) => { const e = m.elements, z = (e[2] * c.x + e[6] * c.y + e[10] * c.z) / FRONT; return clamp(z < -0.05 ? -e[14] / z : 1e4, 300, 980); }));
  const rg = new LineSegmentsGeometry(); rg.setPositions(new Float32Array(4 * 6)); const rmat = new LineMaterial({ color: 0xa3c8ff, linewidth: 1.2, transparent: true, opacity: 0, depthWrite: false }); rmat.toneMapped = false; const rays = new LineSegments2(rg, rmat); rays.frustumCulled = false; rays.renderOrder = 4; scene.add(rays);

  // ---- one view as dots on its measured surface
  const sheets = new Map(), sheetOn = (v) => {
    if (sheets.has(v)) return sheets.get(v); const { P: p, U, F, index } = sheetOf(data, v), q = new BufferGeometry(); q.setAttribute('position', new BufferAttribute(p, 3)); q.setAttribute('uv', new BufferAttribute(U, 2)); q.setAttribute('full', new BufferAttribute(F, 1)); q.setIndex(index);
    const u = { ...shared, tMap: { value: atlas }, uAt: { value: [(v % COLS) / COLS, 1 - (((v / COLS) | 0) + 1) / ROWS, 1 / COLS, 1 / ROWS] }, uPose: { value: new Matrix4() }, uSweep: { value: 1 }, uR: { value: 0.4 }, uGray: { value: 0 }, uOn: { value: 1 }, uLift: { value: 0 } };
    const m = new Mesh(q, new ShaderMaterial({ side: DoubleSide, transparent: true, depthWrite: true, uniforms: u,
      vertexShader: `attribute float full; uniform mat4 uPose; uniform float uSweep, uLift; varying vec2 vU; varying float vF; void main() { vU = uv; vF = full; float s = mix(${FRONT.toFixed(1)} / position.z, 1., uSweep); vec4 e = viewMatrix * uPose * vec4(position * s, 1.), q = projectionMatrix * e, near = projectionMatrix * vec4(e.xyz * (1. - uLift / length(e.xyz)), 1.); q.z = near.z / near.w * q.w; gl_Position = q; }`,
      fragmentShader: `${DOTS} uniform sampler2D tMap; uniform float uAt[4], uR, uGray, uOn, uShow; varying vec2 vU; varying float vF; void main() { vec2 e = min(vU, 1. - vU); float rim = smoothstep(0., .10, min(e.x, e.y)) * smoothstep(.3, .92, vF), a = dots(vU * vec2(176., 110.), uR * rim) * uOn; if (a < .02) discard; vec3 c = texture2D(tMap, vec2(uAt[0], uAt[1]) + vec2(vU.x, 1. - vU.y) * vec2(uAt[2], uAt[3])).rgb; float g = dot(c, vec3(.3, .59, .11)); c = mix(c * 1.28, vec3(g * .62), uGray); gl_FragColor = vec4(c * uShow, a); }` }));
    m.frustumCulled = false; m.renderOrder = 1; m.visible = false; scene.add(m); const s = { m, u }; sheets.set(v, s); return s;
  };
  // ---- the photograph laid over the model while the viewer stands in the place of the camera
  const pg = new BufferGeometry(); pg.setAttribute('position', new BufferAttribute(new Float32Array(12), 3).setUsage(DynamicDrawUsage)); pg.setAttribute('uv', new BufferAttribute(new Float32Array([0, 1, 1, 1, 1, 0, 0, 0]), 2)); pg.setIndex([0, 3, 1, 1, 3, 2]);
  const over = new Mesh(pg, new ShaderMaterial({ side: DoubleSide, transparent: true, depthTest: false, uniforms: { ...shared, tMap: { value: atlas }, uAt: { value: [0, 0, 1, 1] }, uWipe: { value: 1 }, uOn: { value: 0 } }, vertexShader: 'varying vec2 vU; void main() { vU = uv; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
    fragmentShader: 'uniform sampler2D tMap; uniform float uAt[4], uWipe, uOn, uShow; varying vec2 vU; void main() { float a = clamp((uWipe - vU.x) / fwidth(vU.x) + .5, 0., 1.) * uOn; if (a < .004) discard; gl_FragColor = vec4(texture2D(tMap, vec2(uAt[0], uAt[1]) + vU * vec2(uAt[2], uAt[3])).rgb * 1.12 * uShow, a); }' })); over.frustumCulled = false; over.renderOrder = 6; over.visible = false; scene.add(over);

  const V = new Vector3(), A = new Vector3(), B = new Vector3(), QA = new Quaternion(), QB = new Quaternion(), ONE = new Vector3(1, 1, 1), BACK = new Matrix4(); let w = 1, hh = 1, big = null, bigOf = -1;
  const shade = (list, all = 1) => { // list[v] = { on, gray, hot }: how far a frame is there, how gray, how bright; all: how far all of them are there
    lm.opacity = all; edges.visible = photos.visible = all > 0.01;
    const S = lg.attributes.instanceStart.data.array, C = lg.attributes.instanceColorStart.data.array;
    for (let v = 0; v < N; v++) {
      const { on = 0, gray = 0, hot = 0 } = list[v], m = poses[v], c4 = corners[v].map((c, k) => { V.copy(c).applyMatrix4(m); V.toArray(fP, (v * 4 + k) * 3); return [V.x, V.y, V.z]; }); V.setFromMatrixPosition(m); const eye = [V.x, V.y, V.z];
      for (let k = 0; k < 4; k++) { fT[(v * 4 + k) * 2] = on * all; fT[(v * 4 + k) * 2 + 1] = gray; }
      EDGES.forEach(([a, b], k) => { const o = (v * per + k) * 6, p = a === 4 ? eye : c4[a], q = c4[b], f = on * (k < 4 ? 0.62 + 0.38 * hot : 0.3 + 0.6 * hot); if (on > 0.004) { S.set(p, o); S.set(q, o + 3); } else S.fill(0, o, o + 6); for (let j = 0; j < 3; j++) { const col = lerp(BLUE[j], GRAY[j], gray); C[o + j] = C[o + 3 + j] = col * col * f; } });
    }
    place.needsUpdate = tone.needsUpdate = true; lg.attributes.instanceStart.data.needsUpdate = lg.attributes.instanceColorStart.data.needsUpdate = true;
  };
  return {
    stage, data, homes, wrong, poses, cover, shade, count: N,
    resize(a, b) { w = a; hh = b; stage.resize(a, b); },
    /** pose of view v between two places, u 0 .. 1 */
    between(v, from, to, u) { A.setFromMatrixPosition(from); B.setFromMatrixPosition(to); QA.setFromRotationMatrix(from); QB.setFromRotationMatrix(to); poses[v].compose(A.lerp(B, u), QA.slerp(QB, u), ONE); return poses[v]; },
    /** { v: { sweep, r, gray, on } }: only these views are shown as dots */
    layers(list) { for (const [v, s] of sheets) if (!list[v]) s.m.visible = false; for (const [v, { sweep = 1, r = 0.4, gray = 0, on = 1, lift = 3 }] of Object.entries(list)) { const s = sheetOn(Number(v)), k = on > 0.01 && r > 0.01; s.m.visible = k; if (!k) continue; s.u.uPose.value.copy(poses[v]); s.u.uSweep.value = sweep; s.u.uR.value = r; s.u.uGray.value = gray; s.u.uOn.value = on; s.u.uLift.value = lift; } },
    rays(v, on, reach = 1) { rmat.opacity = 0.75 * on; rays.visible = on > 0.01; if (!rays.visible) return; const S = rg.attributes.instanceStart.data.array, m = poses[v]; V.setFromMatrixPosition(m); const eye = V.toArray(), [gw, gh] = h.grid; [[0, 0], [gw - 1, 0], [gw - 1, gh - 1], [0, gh - 1]].forEach((_, k) => { const far = lerp(FRONT, down[v][k], reach); V.copy(corners[v][k]).multiplyScalar(far / FRONT).applyMatrix4(m); S.set(eye, k * 6); S.set(V.toArray(), k * 6 + 3); }); rg.attributes.instanceStart.data.needsUpdate = true; },
    /** the photograph of view v over the picture: on 0 .. 1, wipe 0 .. 1 from the left */
    photo(v, on, wipe) { const u = over.material.uniforms; over.visible = on > 0.004 && v >= 0; if (!over.visible) return; u.uOn.value = on; u.uWipe.value = wipe; const own = bigOf === v && big; u.tMap.value = own ? big : atlas; u.uAt.value = own ? [0, 0, 1, 1] : [(v % COLS) / COLS, 1 - (((v / COLS) | 0) + 1) / ROWS, 1 / COLS, 1 / ROWS]; const a = pg.attributes.position; corners[v].forEach((c, k) => { V.copy(c).applyMatrix4(homes[v]); a.setXYZ(k, V.x, V.y, V.z); }); a.needsUpdate = true; },
    use(v, texture) { big?.dispose(); big = texture; bigOf = v; },
    dim(v) { ground.material.uniforms.uDim.value = v; },
    /** the close-up of the print: on 0 .. 1; edge, mm: left of it the colors, right of it only the heights */
    close(on, edge) { ground.material.uniforms.uNear.value = on; ground.material.uniforms.uEdge.value = edge; ground.material.uniforms.uPx.value = renderer.getPixelRatio(); },
    /** makes the dots of one more view, so that none has to be made while many of them move; false when all are there */
    prepare() { for (let v = 0; v < N; v++) if (!sheets.has(v)) { sheetOn(v); return true; } return false; },
    /** what the viewer needs to stand in the place of camera v */
    seat(v) { const m = homes[v], [x, y, cw, ch] = h.views[v].crop, wide = Math.max(cw, ch * (w / hh)), fov = (Math.atan((wide / (w / hh)) / 2 / h.focal) * 360) / Math.PI; QA.setFromRotationMatrix(m); return { pos: new Vector3().setFromMatrixPosition(m), quat: QA.clone().multiply(new Quaternion(1, 0, 0, 0)), fov, aim: 640, shift: [(x + cw / 2 - h.center[0]) / wide, (y + ch / 2 - h.center[1]) / (wide / (w / hh))] }; },
    draw(look, dt, shift = [0, 0]) { stage.camera.setViewOffset(w, hh, shift[0] * w, shift[1] * hh, w, hh); stage.look(look, dt); lm.resolution?.set(w, hh); scene.updateMatrixWorld(); stage.render(); },
    project(p) { V.set(p.x ?? p[0], p.y ?? p[1], p.z ?? p[2]).project(stage.camera); return [((V.x + 1) / 2) * w, ((1 - V.y) / 2) * hh, V.z]; },
    /** where view v, at the place it has now, shows the point p of the print, px */
    asSeen(v, p) { V.fromArray(p).applyMatrix4(BACK.copy(homes[v]).invert()).applyMatrix4(poses[v]); return this.project(V); },
    /** corners of frame v in the picture, px */
    outline(v) { return [0, 1, 2, 3].map((k) => { V.fromArray(fP, (v * 4 + k) * 3); const d = V.distanceTo(stage.camera.position); V.project(stage.camera); return [((V.x + 1) / 2) * w, ((1 - V.y) / 2) * hh, d]; }); },
    async warm() { sheetOn(1).m.visible = over.visible = true; await renderer.compileAsync(scene, stage.camera); sheetOn(1).m.visible = over.visible = false; },
    dispose() { scene.traverse((o) => { o.geometry?.dispose?.(); o.material?.dispose?.(); }); for (const t of [atlas, surface, colors, relief, tSeen]) t.dispose(); big?.dispose(); stage.dispose(); },
  };
}

export const loadTexture = (url) => new Promise((ok, no) => { new TextureLoader().load(url, ok, undefined, no); });
