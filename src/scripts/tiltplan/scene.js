// The KR10 lays one curved layer on a printed part. Needles show the planned nozzle axis at every point. Units: mm, robot base frame.
import { BoxGeometry, BufferAttribute, BufferGeometry, DoubleSide, DynamicDrawUsage, HemisphereLight, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshStandardMaterial, PlaneGeometry, ShaderMaterial, Vector2, Vector3 } from 'three';
import { createStage } from '../printcell/stage.js';
import { buildArm } from '../printcell/arm.js';
import { clamp, lerp, smooth } from '../printcell/pack.js';
import { PART, N, axisOf, bump, slope, solve } from './plan.js';

const HIDE = /^(cage|cam_|lens|bore_|cables)/, BEAD = { w: 5.25, h: 1.06 }, EDGE = PART.a + 5, NEEDLE = 46, RAY = 135;
const PROFILE = [-1, -0.97, -0.86, -0.62, -0.25, 0.25, 0.62, 0.86, 0.97, 1].map((u) => [u, (1 - Math.abs(u) ** 3.2) ** (1 / 2.4)]);
const TOP = PART.board + PART.base; // the tip runs on the top of the new bead
const BEHIND = `bool behind(vec3 p) { vec3 c = cameraPosition - p; float far = clamp((${(TOP + PART.height + 1).toFixed(2)} - p.z) / max(c.z, 1.), 0., 1.); for (int i = 1; i <= 28; i++) { vec3 q = p + c * far * float(i) / 28.; vec2 r = q.xy - vec2(${PART.x.toFixed(1)}, ${PART.y.toFixed(1)}); float w = max(0., 1. - dot(r, r) / ${(PART.a * PART.a).toFixed(1)}); if (max(abs(r.x), abs(r.y)) < ${EDGE.toFixed(1)} && q.z < ${(TOP - 0.8).toFixed(2)} + ${PART.height.toFixed(1)} * w * w) return true; } return false; }`; // is a point behind the part?

/** the raster as a smooth curve over the distance travelled: 1 mm steps, corners rounded over 6 mm */
function smoothPath(P) {
  const L = Math.floor(P.length), u = new Float64Array(L + 1), v = new Float64Array(L + 1), { a } = PART, fine = [[-a, -a]];
  const walk = (x, y) => { const [x0, y0] = fine[fine.length - 1], n = Math.round(Math.hypot(x - x0, y - y0) / 0.1); for (let i = 1; i <= n; i++) fine.push([x0 + ((x - x0) * i) / n, y0 + ((y - y0) * i) / n]); };
  for (let l = 0; l < 6; l++) { const y = -a + (2 * a * l) / 5; if (l) walk(l % 2 ? a : -a, y); walk(l % 2 ? -a : a, y); }
  let s = 0, k = 0; for (let i = 0; i < fine.length && k <= L; i++) { if (i) s += Math.hypot(fine[i][0] - fine[i - 1][0], fine[i][1] - fine[i - 1][1], bump(...fine[i]) - bump(...fine[i - 1])); while (k <= L && s >= k) { u[k] = fine[i][0]; v[k] = fine[i][1]; k++; } } while (k <= L) { u[k] = u[k - 1]; v[k] = v[k - 1]; k++; }
  const box = (f) => f.map((_, i) => { const r = Math.min(3, i, L - i); let m = 0; for (let j = i - r; j <= i + r; j++) m += f[j]; return m / (2 * r + 1); }), U = box(u), V = box(v);
  return { L, at(x, out) { const i = Math.min(L - 1, Math.max(0, Math.floor(x))), f = clamp(x - i); out[0] = lerp(U[i], U[i + 1], f); out[1] = lerp(V[i], V[i + 1], f); return out; } };
}

function partGeometry() { // a square tile with the dome on it; the new layer lies one bead height above
  const n = 120, pos = [], nor = [], idx = [], down = (x, y) => { const r = Math.hypot(x, y); return TOP + bump(x, y) - BEAD.h / Math.cos(slope(r)); };
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const x = -EDGE + (2 * EDGE * i) / n, y = -EDGE + (2 * EDGE * j) / n, r = Math.hypot(x, y) || 1e-6, m = Math.tan(slope(r)), l = Math.hypot(m, 1); pos.push(x, y, down(x, y)); nor.push(((x / r) * m) / l, ((y / r) * m) / l, 1 / l); }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + n + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  for (const [nx, ny] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) { const o = pos.length / 3, tx = -ny, ty = nx, z = TOP - BEAD.h; for (const [s, h] of [[-1, PART.board], [1, PART.board], [1, z], [-1, z]]) { pos.push(EDGE * (nx + tx * s), EDGE * (ny + ty * s), h); nor.push(nx, ny, 0); } idx.push(o, o + 1, o + 2, o, o + 2, o + 3); }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3)); g.setIndex(idx); return g;
}

function beadOn(path, profile = PROFILE, width = BEAD.w) { // the new bead: its section stands on the surface normal
  const m = profile.length, step = 1.5, n = Math.floor(path.L / step) + 1, pos = new Float32Array(n * m * 3), nor = new Float32Array(n * m * 3), when = new Float32Array(n * m), idx = [], a = [0, 0], b = [0, 0], c = [0, 0];
  const S = new Vector3(), T = new Vector3(), X = new Vector3(), Z = new Vector3();
  for (let k = 0; k < n; k++) {
    const s = k * step; path.at(Math.max(0, s - 1), a); path.at(Math.min(path.L, s + 1), b); path.at(s, c); const r = Math.hypot(...c), t = slope(r), az = Math.atan2(c[1], c[0]);
    Z.set(...axisOf(t, az)); T.set(b[0] - a[0], b[1] - a[1], bump(...b) - bump(...a)).normalize(); X.crossVectors(Z, T).normalize(); S.set(c[0], c[1], TOP + bump(...c)).addScaledVector(Z, -BEAD.h);
    profile.forEach(([u, v], j) => {
      const q = (k * m + j) * 3, p0 = profile[Math.max(0, j - 1)], p1 = profile[Math.min(m - 1, j + 1)], w = width / 2; pos[q] = S.x + X.x * u * w + Z.x * v * BEAD.h; pos[q + 1] = S.y + X.y * u * w + Z.y * v * BEAD.h; pos[q + 2] = S.z + X.z * u * w + Z.z * v * BEAD.h;
      let e = -(p1[1] - p0[1]) * BEAD.h, f = (p1[0] - p0[0]) * w; const l = Math.hypot(e, f) || 1; e /= l; f /= l; nor[q] = X.x * e + Z.x * f; nor[q + 1] = X.y * e + Z.y * f; nor[q + 2] = X.z * e + Z.z * f; when[k * m + j] = s;
    });
    if (k) for (let j = 0; j < m - 1; j++) { const A = (k - 1) * m + j, B = k * m + j; idx.push(A, B, A + 1, A + 1, B, B + 1); }
  }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(pos, 3)); g.setAttribute('normal', new BufferAttribute(nor, 3)); g.setAttribute('aS', new BufferAttribute(when, 1)); g.setIndex(new BufferAttribute(new Uint32Array(idx), 1)); return g;
}

const patch = (m, key, uniforms, vert, frag) => { // [declarations, body]
  m.customProgramCacheKey = () => `tilt-plan-${key}`;
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vP; ${vert[0]}`).replace('#include <begin_vertex>', `#include <begin_vertex>\nvP = position; ${vert[1]}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vP; ${frag[0]}`).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${frag[1]}`).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${frag[2] ?? ''}`).replace('#include <opaque_fragment>', `${frag[3] ?? ''}\n#include <opaque_fragment>`);
  }; return m;
};

export function createTiltScene(canvas, quality, pack, task) {
  const stage = createStage(canvas, quality), { scene, camera } = stage, path = smoothPath(task);
  const arm = buildArm({ ...pack, head: { ...pack.head, parts: pack.head.parts.filter((p) => !HIDE.test(p.name)) } }); scene.add(arm.root); const screw = arm.parts.find((p) => p.name.startsWith('screw') && !p.isInstancedMesh);
  const uS = { value: 0 }, uGone = { value: 1 }, uNew = { value: 0 }, uTip = { value: new Vector3() }, uAxis = { value: new Vector3(0, 0, 1) }, uPx = { value: new Vector2(1, 1) }, uW = { value: 1.5 }, uA = { value: 1 }, uRay = { value: 2 };

  scene.add(new HemisphereLight(0x000000, 0x8f97a8, 1.1)); // light from the table on the underside of the head
  // board on a dark table, light pool as in the print cell
  const board = new Mesh(new BoxGeometry(610, 608, 13.55), patch(new MeshStandardMaterial({ color: 0x26272b, roughness: 0.8, metalness: 0.05 }), 'board', {}, ['', ''], ['float gridLine(vec2 p, float w) { vec2 f = abs(fract(p - .5) - .5), d = fwidth(p); vec2 g = 1. - smoothstep(vec2(0.), d * w + 1e-5, f); return max(g.x, g.y) * (1. - smoothstep(.25, .6, max(d.x, d.y))); }', '', 'totalEmissiveRadiance += vec3(.085, .088, .095) * (gridLine(vP.xy / 50., 1.1) * .45 + gridLine(vP.xy / 10., 1.) * .22) * step(0., vP.z);']));
  board.position.set(PART.x, PART.y, PART.board - 13.55 / 2); board.receiveShadow = true; scene.add(board);
  const table = new Mesh(new PlaneGeometry(6000, 6000), patch(new MeshStandardMaterial({ color: 0x1b1c1e, roughness: 0.85 }), 'table', {}, ['', ''], ['', '', '', 'outgoingLight *= 1. - smoothstep(120., 1150., length((vP.xy - vec2(470., -230.)) * vec2(1., 1.25)));'])); table.position.z = PART.board - 15.5; table.receiveShadow = true; scene.add(table);

  // the part: finished layers with ribs across the new lines
  const part = new Mesh(partGeometry(), patch(new MeshStandardMaterial({ color: 0x7d5c25, roughness: 0.68, metalness: 0.04, envMapIntensity: 0.62 }), 'part', {}, ['varying vec3 vN0;', 'vN0 = normal;'], [`varying vec3 vN0;
    float rib(float x, float w, out float d) { float t = fract(x / w) * 2. - 1., px = fwidth(x / w), k = 1. - smoothstep(.12, .42, px); d = -sign(t) * pow(abs(t), 3.) * 1.5 * k; return mix(.86, 1. - .62 * pow(abs(t), 7.), k); }`,
    `float rd, top = step(.35, vN0.z), shade = top > .5 ? rib(vP.x, 5.25, rd) : rib(vP.z - ${(PART.board).toFixed(2)}, 1.06, rd); { vec3 along = normalize(mat3(viewMatrix) * (top > .5 ? vec3(1., 0., 0.) : vec3(0., 0., 1.))); normal = normalize(normal - along * rd * .55); }`,
    '', 'outgoingLight *= shade;'])); part.position.set(PART.x, PART.y, 0); part.castShadow = part.receiveShadow = true; scene.add(part);

  // at the end the layer takes the colour of the part and sinks into it, ready for the next one
  const bead = new Mesh(beadOn(path), patch(new MeshStandardMaterial({ color: 0xf2c14e, roughness: 0.34, metalness: 0.08 }), 'bead', { uS, uGone }, ['attribute float aS; varying float vS; uniform float uGone;', 'vS = aS; transformed.z -= 1.7 * (1. - smoothstep(0., .45, uGone));'], ['varying float vS; uniform float uS, uGone;', 'if (vS > uS || uGone <= .001) discard; float fresh = smoothstep(.45, 1., uGone); diffuseColor.rgb = mix(vec3(.205, .107, .019), diffuseColor.rgb, fresh); roughnessFactor = mix(.68, roughnessFactor, fresh);', 'totalEmissiveRadiance += diffuseColor.rgb * fresh * (.10 + .7 * exp((vS - uS) * .022));']));
  bead.position.copy(part.position); bead.receiveShadow = true; bead.frustumCulled = false; scene.add(bead);

  // the way still to go: a thin line at the height of the nozzle tip
  const ahead = new Mesh(beadOn(path, [[-1, 1.12], [1, 1.12]], 1), new ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uS, uNew }, vertexShader: 'attribute float aS; varying float vS; void main() { vS = aS; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'uniform float uS, uNew; varying float vS; void main() { float a = max(uNew, step(uS, vS)); if (a < .01) discard; gl_FragColor = vec4(vec3(.95), .5 * a); }' }));
  ahead.position.copy(part.position); ahead.frustumCulled = false; ahead.renderOrder = 6; scene.add(ahead);

  // needles: one per planned point, constant width on the screen, clear of the head
  const ng = new InstancedBufferGeometry(), base = new Float32Array(N * 3), dirs = new Float32Array(N * 3); ng.setAttribute('position', new BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3)); ng.setIndex([0, 1, 2, 0, 2, 3]); ng.instanceCount = N;
  for (let i = 0; i < N; i++) base.set([PART.x + task.u[i], PART.y + task.v[i], task.z[i] + 0.3], i * 3);
  const dirAttr = new InstancedBufferAttribute(dirs, 3); dirAttr.setUsage(DynamicDrawUsage); ng.setAttribute('aBase', new InstancedBufferAttribute(base, 3)); ng.setAttribute('aDir', dirAttr); ng.setAttribute('aS', new InstancedBufferAttribute(new Float32Array(task.s), 1));
  const needles = new Mesh(ng, new ShaderMaterial({ transparent: true, depthWrite: false, side: DoubleSide, uniforms: { uS, uNew, uTip, uAxis, uPx, uW, uA }, vertexShader: `attribute vec3 aBase, aDir; attribute float aS; varying float vA; uniform float uS, uW, uA, uNew; uniform vec3 uTip, uAxis; uniform vec2 uPx;
    void main() { vec4 a = projectionMatrix * viewMatrix * vec4(aBase, 1.), b = projectionMatrix * viewMatrix * vec4(aBase + aDir * ${NEEDLE.toFixed(1)}, 1.); vec2 d = normalize((b.xy / b.w - a.xy / a.w) * uPx + 1e-5), n = vec2(-d.y, d.x);
      vec4 p = position.y > .5 ? b : a; p.xy += n * position.x * uW * mix(1., .55, position.y) / uPx * p.w; gl_Position = p;
      vec3 q = aBase + aDir * ${(NEEDLE * 0.6).toFixed(1)} - uTip, r = aBase - uTip; float h = min(length(q - uAxis * dot(q, uAxis)), length(r - uAxis * max(0., dot(r, uAxis)))); vA = mix(.95, .30, position.y) * mix(.2, 1., max(uNew, smoothstep(-6., 10., aS - uS))) * smoothstep(20., 44., h) * uA; }`, fragmentShader: 'varying float vA; void main() { gl_FragColor = vec4(.64, .784, 1., vA); }' }));
  needles.frustumCulled = false; needles.renderOrder = 7; scene.add(needles);

  // at the tip: the nozzle axis (blue) and the surface normal (white, dotted), drawn over the head
  const rays = [[0, new Vector3(0.64, 0.784, 1), 0], [1, new Vector3(0.95, 0.95, 0.95), 1]].map(([k, color, dots]) => {
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const m = new Mesh(g, new ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, side: DoubleSide, uniforms: { uTip, uDir: { value: new Vector3(0, 0, 1) }, uPx, uW: uRay, uA: { value: 0 }, uC: { value: color } }, vertexShader: `uniform vec3 uTip, uDir; uniform vec2 uPx; uniform float uW; varying float vL, vU; varying vec3 vW;
      void main() { vW = uTip + uDir * position.y * ${RAY.toFixed(1)}; vec4 a = projectionMatrix * viewMatrix * vec4(uTip, 1.), b = projectionMatrix * viewMatrix * vec4(uTip + uDir * ${RAY.toFixed(1)}, 1.); vec2 e = (b.xy / b.w - a.xy / a.w) * uPx, d = normalize(e + 1e-5), n = vec2(-d.y, d.x); vec4 p = position.y > .5 ? b : a; p.xy += n * position.x * uW / uPx * p.w; gl_Position = p; vL = position.y * length(e) / uW; vU = position.y; }`,
      fragmentShader: `uniform vec3 uC; uniform float uA; varying float vL, vU; varying vec3 vW; ${BEHIND} void main() { if (behind(vW)) discard; float k = ${dots ? 'step(.5, fract(vL / 5.))' : '1.'}; gl_FragColor = vec4(uC, uA * k * (1. - smoothstep(.82, 1., vU))); }` })); m.frustumCulled = false; m.renderOrder = 9 - k; scene.add(m); return m.material.uniforms;
  });

  // the plan as shown: eases to a new plan; the motion runs through it without corners
  const goal = new Float64Array(N), now = new Float64Array(N) /* tilt as drawn */, soft = new Float64Array(N), KERNEL = [0.06, 0.24, 0.4, 0.24, 0.06];
  const q6 = new Float64Array(6), here = [0, 0], S = { s: 0, back: 0, tilt: 0, slope: 0, q: q6, tip: new Vector3(), axis: new Vector3(0, 0, 1) }; let dirty = true, turns = 0;
  function needlesNow() { const D = now; for (let i = 0; i < N; i++) { let m = 0; for (let j = -2; j <= 2; j++) m += KERNEL[j + 2] * D[clamp(i + j, 0, N - 1)]; soft[i] = m; } for (let i = 0; i < N; i++) dirs.set(axisOf(now[i], task.az[i]), i * 3); dirAttr.needsUpdate = true; }
  const tiltAt = (s) => { const x = clamp(s / task.ds, 0, N - 1.0001), i = Math.floor(x), f = x - i, p = soft[Math.max(0, i - 1)], a = soft[i], b = soft[i + 1], c = soft[Math.min(N - 1, i + 2)]; return a + 0.5 * f * (b - p + f * (2 * p - 5 * a + 4 * b - c + f * (3 * (a - b) + c - p))); };
  function pose(p, tilt, az) { const n = axisOf(tilt, az), ok = solve(p, n, q6); if (ok) arm.pose(q6); S.tip.set(...p); S.axis.set(...n); uTip.value.copy(S.tip); uAxis.value.copy(S.axis); rays[0].uDir.value.copy(S.axis); rays[1].uDir.value.set(...axisOf(S.slope, az)); S.tilt = tilt; return ok; }
  /** nozzle at distance s along the layer; back in 0..1 = travel from the end to the start */
  function place(s, back = 0) {
    S.back = back;
    if (back > 0) { const e = smooth(back), a = path.at(path.L, [0, 0]), b = path.at(0, [0, 0]), lift = 75 * Math.sin(Math.PI * smooth(back)) ** 0.8, u = lerp(a[0], b[0], e), v = lerp(a[1], b[1], e); S.s = path.L; S.slope = 0; uS.value = path.L + 1; uGone.value = clamp(1 - back * 1.5); uNew.value = smooth(back * 1.6 - 0.6); pose([PART.x + u, PART.y + v, TOP + lift], lerp(tiltAt(path.L), tiltAt(0), e), Math.atan2(v, u)); return; }
    path.at(s, here); const [u, v] = here; S.s = s; S.slope = slope(Math.hypot(u, v)); uS.value = s; uGone.value = 1; uNew.value = 0; pose([PART.x + u, PART.y + v, TOP + bump(u, v)], tiltAt(s), Math.atan2(v, u));
  }

  const views = {
    robot: { target: new Vector3(500, -250, 330), az: -1.0, el: 0.2, dist: 1980, fov: 30, fit: 1.12, reach: 900 },
    dome: { target: new Vector3(722, -410, 82), az: -1.36, el: 0.28, dist: 690, fov: 30, fit: 1.1, reach: 400 },
  };
  /** 0..1: the close view rises when the nozzle goes behind the dome, so that tip and fresh bead stay in sight; it sinks again during the travel and the first line */
  const high = () => { if (S.back > 0) return 1 - smooth(0.35 * S.back); if (S.s < 232) return 1 - smooth(0.35 + (0.65 * S.s) / 232); return smooth((S.s - 950) / 370); };
  let view = 'dome', time = 0, ray = 0; const eye = new Vector3().copy(views.dome.target); let reach = views.dome.reach;
  return {
    stage, S, arm, path, views, tiltAt, place, shown: now,
    get view() { return view; }, get settled() { return !dirty; },
    setView(v, seconds = 1.8) { if (v === view) return; view = v; stage.leave(seconds); stage.user.az = stage.user.el = 0; stage.user.zoom = 1; },
    setPlan(tilts, at) { tilts.forEach((k, i) => { goal[i] = k * (5 * Math.PI) / 180; }); dirty = true; if (at) { now.set(goal); needlesNow(); dirty = false; } },
    frame(dt, { turning = false, drift = 1 } = {}) {
      time += dt; if (dirty) { let most = 0; const k = 1 - Math.exp(-dt * 9); for (let i = 0; i < N; i++) { const d = goal[i] - now[i]; now[i] += d * k; most = Math.max(most, Math.abs(d)); } if (most < 0.002) { now.set(goal); dirty = false; } needlesNow(); }
      if (turning && screw) { turns += dt * 0.62; screw.rotation.z = (turns % 1) * 2 * Math.PI; }
      const v = views[view], [W, H] = stage.size, d = stage.renderer.getPixelRatio(); uPx.value.set((W * d) / 2, (H * d) / 2); uW.value = (view === 'dome' ? 0.95 : 0.7) * d; uRay.value = 1.15 * d; ray += ((view === 'dome' && uGone.value === 1 ? 1 : 0) - ray) * (dt ? 1 - Math.exp(-dt * 5) : 1); rays[0].uA.value = ray * 0.95; rays[1].uA.value = ray * 0.9;
      const e = 1 - Math.exp(-dt * 3); eye.lerp(v.target, dt ? e : 1); reach += (v.reach - reach) * (dt ? e : 1); stage.light(eye, reach); const close = view === 'dome'; stage.look({ ...v, az: v.az + (close ? 0.07 : 0.13) * Math.sin(time * 0.17) * drift, el: v.el + (close ? 0.36 * high() : 0) }, dt); stage.render();
    },
    project(p) { const v = new Vector3(...p).project(camera), [W, H] = stage.size; return [(v.x + 1) * 0.5 * W, (1 - v.y) * 0.5 * H]; },
    async warm() { stage.look(views[view], 1); await stage.renderer.compileAsync(scene, camera); stage.render(); },
    dispose() { stage.dispose(); },
  };
}
