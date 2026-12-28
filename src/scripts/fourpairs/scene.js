// Four camera pairs around one nozzle, on the board of a real print. The board shows the photo stitched from the camera frames; the four
// outlined fields are the recordings themselves, laid down where each camera looked; the field of the camera that reads is the brightest place. World: mm, z up, board at z = 0, origin in the middle of the spiral.
import { AdditiveBlending, BufferAttribute, BufferGeometry, ClampToEdgeWrapping, DataTexture, DoubleSide, DynamicDrawUsage, FloatType, Group, LinearFilter, Mesh, MeshBasicMaterial, MeshStandardMaterial, NearestFilter, NoColorSpace, Plane, PlaneGeometry, Raycaster, RedFormat, RGBAFormat, RingGeometry, ShaderMaterial, SRGBColorSpace, Texture, UnsignedByteType, Vector2, Vector3, Vector4, VideoTexture } from 'three';
import { buildArm, material } from '../printcell/arm.js';
import { beadGeometry, photoFilter } from '../printcell/bead.js';
import { readCages } from '../cagefig/read.js';
import { below, clamp, lerp, readArrays, smooth } from '../printcell/pack.js';
import { openStage } from '../printcell/stage.js';
import { rest } from '../slices.js';

const NEAR = 12.5, FAR = 24.5, AXIS = [2.147, 0.264], TURN = (24 * Math.PI) / 180; // strip that a camera reads behind the nozzle; ring axis; the borescopes sit 24 degrees further round
const HEAD = ['nozzle', 'heater', 'barrel', 'screw', 'melt', 'screw_pellets', 'thermocouple'];
const CELL = 0.5; // mm per pixel of the time map

// time at which the bead covered each spot of the board
function timeMap(x, y, t, [x0, x1, y0, y1]) {
  const W = Math.round((x1 - x0) / CELL), H = Math.round((y1 - y0) / CELL), when = new Float32Array(W * H).fill(1e6), near = new Float32Array(W * H).fill(4.6 ** 2), r = Math.ceil(4.6 / CELL);
  for (let i = 0; i < x.length; i++) {
    const u = (x[i] - x0) / CELL, v = (y[i] - y0) / CELL;
    for (let b = Math.max(0, Math.round(v) - r); b <= Math.min(H - 1, v + r); b++) for (let a = Math.max(0, Math.round(u) - r); a <= Math.min(W - 1, u + r); a++) { const d = ((a + 0.5 - u) ** 2 + (b + 0.5 - v) ** 2) * CELL * CELL, k = b * W + a; if (d < near[k]) { near[k] = d; when[k] = t[i]; } }
  }
  const m = new DataTexture(when, W, H, RedFormat, FloatType); m.minFilter = m.magFilter = NearestFilter; m.wrapS = m.wrapT = ClampToEdgeWrapping; m.needsUpdate = true; return m;
}

const GLSL = /* glsl */`
uniform sampler2D uAfter, uBefore, uWhen, uFilm, uField, uHas; uniform vec4 uBoxA, uBoxB, uLead; uniform vec2 uNoz; uniform float uT, uLive, uEdge; uniform vec3 uBoard; varying vec3 vMm;
vec3 light(vec3 c) { return pow(c, vec3(2.2)); }
const vec3 GOLD = vec3(.887, .533, .076); float gray(vec3 c) { return dot(c, vec3(.3, .56, .14)); }
// colour of the board at p; lit: 1 inside a camera's field; lead: 1 in the field of the camera that reads; line: outline of the fields, blue for the camera that reads
vec3 ground(vec2 p, out float cover, out float lit, out float lead, out vec3 line) {
  vec2 a = (p - uBoxA.xz) / (uBoxA.yw - uBoxA.xz), b = (p - uBoxB.xz) / (uBoxB.yw - uBoxB.xz), q = (p - uNoz) / 300. + .5;
  vec4 A = texture2D(uAfter, a); vec3 B = texture2D(uBefore, b).rgb; float box = step(0., b.x) * step(b.x, 1.) * step(0., b.y) * step(b.y, 1.);
  float laid = step(texture2D(uWhen, b).r, uT); vec3 still = mix(A.rgb, B, box * (1. - laid));
  float board = 1. - smoothstep(uEdge - .5, uEdge + .5, p.x); cover = A.a * board;
  float in2 = step(0., q.x) * step(q.x, 1.) * step(0., q.y) * step(q.y, 1.) * board; vec2 rim = 150. - abs(p - uNoz); vec4 d = min(mix(vec4(-16.), (texture2D(uField, q) * 255. - 128.) / 8., in2), vec4(min(rim.x, rim.y) - .8)), f = smoothstep(-.4, .4, d) * uLive; lit = max(max(f.x, f.y), max(f.z, f.w));
  float has = smoothstep(.2, 5., (texture2D(uHas, q).r * 255. - 128.) / 8.) * lit; lead = min(1., dot(f, uLead)); vec3 film = light(texture2D(uFilm, vec2(q.x, .25 + .75 * q.y)).rgb), now = mix(still, film, has); // under the head, where no camera sees the board, the photo stays
  float w = max(.5, .84 * fwidth(p.x + p.y)), all4 = max(max(d.x, d.y), max(d.z, d.w)); vec2 r = p - uNoz; vec4 out4 = smoothstep(34., 62., vec4(r, -r)), own4 = 1. - smoothstep(w * .5, w * 1.3, abs(d)); float own = dot(own4, uLead); own4 *= out4; float rest = max(max(own4.x, own4.y), max(own4.z, own4.w)) * step(all4, w * 1.4); // blue: whole frame of the camera that reads; grey: outer part of the others
  line = (vec3(.366, .578, 1.) * own * .95 + vec3(.8, .84, .9) * rest * .22 * (1. - own)) * uLive * board;
  cover = max(cover, lit); return mix(mix(vec3(gray(still)), still, .12), mix(vec3(gray(now)), now, .22), lit);
}
vec3 inGold(vec3 c, float lit, float lead) { return GOLD * min(1.15, .13 + mix(10.5, 3.1, lit) * pow(gray(c) * mix(.2, .30 + .34 * lead, lit), 1.15)); } // the photo's light and shade on the bead
`;
const patch = (m, key, uniforms, vertex, decl, body) => {
  m.customProgramCacheKey = () => key;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vMm; ${vertex[0]}`).replace('#include <begin_vertex>', `#include <begin_vertex>\nvMm = (modelMatrix * vec4(position, 1.)).xyz; ${vertex[1]}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${GLSL}${decl}`).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${body}`)
      .replace('vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;', 'vec3 outgoingLight = totalDiffuse + totalSpecular * .12 * (1. - lit) + totalEmissiveRadiance;'); // the photo already holds its highlights
  };
  return m;
};
const boardMaterial = (u) => patch(new MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, metalness: 0, transparent: true }), 'four-board', u, ['', ''], '', /* glsl */`
  float cover, lit, lead; vec3 line, g = ground(vMm.xy, cover, lit, lead, line) * mix(uBoard.x, mix(uBoard.y, uBoard.z, lead), lit); float fade = 1. - smoothstep(225., 262., length(vMm.xy - vec2(5., 5.)));
  diffuseColor = vec4(g * mix(.62, .1, lit), cover * fade); totalEmissiveRadiance += g * mix(.10, .78, lit) + line;
`);
const beadMaterial = (u) => patch(new MeshStandardMaterial({ color: 0xffffff, roughness: 0.4, metalness: 0 }), 'four-bead', u, ['attribute float aWhen; varying float vWhen;', 'vWhen = aWhen;'], 'varying float vWhen;', /* glsl */`
  float age = uT - vWhen; if (age < 0.) discard;
  float cover, lit, lead; vec3 line, g = ground(vMm.xy, cover, lit, lead, line); g = inGold(g, lit, lead); float fresh = exp(-age * 1.6);
  diffuseColor.rgb = g * mix(.62, .18, lit); totalEmissiveRadiance += g * mix(.12, .72, lit) + line + vec3(.89, .53, .076) * fresh * .55;
`);

// cage and head: baked occlusion, part above the cage fades out, everything can dissolve; the pair that reads lights up
function dress(name, u) {
  const m = material(name).clone(); m.customProgramCacheKey = () => `four-${name}`;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aOcc; varying float vOcc, vH;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOcc = aOcc; vH = position.z;\n#ifdef USE_INSTANCING\nvH = (instanceMatrix * vec4(position, 1.)).z;\n#endif');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vOcc, vH; uniform float uOn, uShow, uCut;')
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (vH > uCut || (uShow < .999 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) > uShow)) discard;')
      .replace('#include <opaque_fragment>', 'outgoingLight *= mix(.12, 1., vOcc * vOcc) * (gl_FrontFacing ? 1. : .3); outgoingLight = mix(outgoingLight, outgoingLight * vec3(.75, .95, 1.35) + vec3(.07, .16, .36) * (.35 + .65 * vOcc), uOn);\n#include <opaque_fragment>');
  };
  return m;
}
const named = (m) => ['black', 'steel', 'glass', 'printed', 'cast', 'cover', 'clear', 'pellet', 'screw'].find((k) => m === material(k)) ?? 'black';
const part = (g, keep) => { const p = g.attributes.position, i = g.index.array, out = []; for (let k = 0; k < i.length; k += 3) if (keep(p.getX(i[k]), p.getZ(i[k]))) out.push(i[k], i[k + 1], i[k + 2]); const o = new BufferGeometry(); for (const n in g.attributes) o.setAttribute(n, g.attributes[n]); o.setIndex(out); return o; };

export async function createFour({ canvas, model, cages, pairs, after, before, video, quality }) {
  const stage = await openStage(canvas, quality), { scene, camera } = stage, D = readArrays(pairs), H = pairs.head, hz = H.hz, [ox, oy] = H.origin, bed = H.bed, N = D.v[0].length;
  const [lx, ly] = D.line, lt = D.lt[0], lw = D.lw[0], rel = ([a, b, c, d]) => [a - ox, b - ox, c - oy, d - oy];

  // ---- photos, time map, fields, film
  for (const p of [after, before]) { photoFilter(p); p.colorSpace = SRGBColorSpace; p.anisotropy = 8; }
  const F = H.fields, field = new DataTexture(new Uint8Array(pairs.buf.slice(pairs.at + F.at, pairs.at + F.at + F.size * F.size * 4)), F.size, F.size, RGBAFormat, UnsignedByteType); field.minFilter = field.magFilter = LinearFilter; field.colorSpace = NoColorSpace; field.needsUpdate = true;
  const has = new DataTexture(new Uint8Array(pairs.buf.slice(pairs.at + F.film, pairs.at + F.film + F.size * F.size)), F.size, F.size, RedFormat, UnsignedByteType); has.minFilter = has.magFilter = LinearFilter; has.colorSpace = NoColorSpace; has.unpackAlignment = 1; has.needsUpdate = true;
  const film = new VideoTexture(video); film.colorSpace = NoColorSpace; film.minFilter = film.magFilter = LinearFilter; film.generateMipmaps = false;
  const boxA = rel(H.photo), boxB = rel(H.before), U = { uAfter: { value: after }, uBefore: { value: before }, uWhen: { value: timeMap(lx, ly, lt, boxB) }, uFilm: { value: film }, uField: { value: field }, uHas: { value: has }, uBoxA: { value: new Vector4(...boxA) }, uBoxB: { value: new Vector4(...boxB) }, uLead: { value: new Vector4() }, uNoz: { value: new Vector2() }, uT: { value: 0 }, uLive: { value: 0 }, uBoard: { value: new Vector3(0.067, 0.24, 0.9) }, uEdge: { value: H.edge - ox } };
  const board = new Mesh(new PlaneGeometry(boxA[1] - boxA[0], boxA[3] - boxA[2]), boardMaterial(U)); board.position.set((boxA[0] + boxA[1]) / 2, (boxA[2] + boxA[3]) / 2, 0); board.receiveShadow = true; scene.add(board);
  const bead = new Mesh(beadGeometry({ x: lx, y: ly, t: lt, w: lw }, () => 0, H.height), beadMaterial(U)); bead.receiveShadow = true; scene.add(bead);

  // ---- the head: extruder, printed cage, four pairs (each a camera and a borescope)
  await rest();
  const G = readCages(cages), rig = new Group(), body = { uOn: { value: 0 }, uShow: { value: 1 }, uCut: { value: 999 } }, top = { ...body, uCut: { value: 124 } }, turning = []; scene.add(rig);
  const head = buildArm({ ...model, head: { ...model.head, parts: model.head.parts.filter((p) => HEAD.includes(p.name) || /^(cam_bodies|cam_trims|lens_glass|bore_heads|bore_boots)/.test(p.name)) } }).tool; head.removeFromParent(); head.position.set(0, 0, 0); head.quaternion.identity();
  const sensors = []; for (const m of [...head.children]) { if (/^(cam_|lens|bore_)/.test(m.name)) { sensors.push(m); m.removeFromParent(); } else if (/^(screw|coupling)/.test(m.name)) turning.push(m); } rig.add(head);
  const worn = {}, get = (k, u, id) => { let m = worn[k + id]; if (!m) { m = worn[k + id] = dress(k, u); if (id === 'top') m.side = DoubleSide; } return m; }; head.traverse((m) => { if (m.isMesh) m.material = get(named(m.material), top, 'top'); });
  const put = (g, m, a, u, id) => { const o = new Mesh(g, get(m, u, id)), h = new Group(); o.castShadow = m !== 'glass'; o.receiveShadow = true; h.position.set(AXIS[0], AXIS[1], 0); h.rotation.z = a; o.position.set(-AXIS[0], -AXIS[1], 0); h.add(o); rig.add(h); return o; };
  put(G.pil4, 'printed', 0, body, 'cage'); // the lower half of the cage; the upper half and the clamp are left out, so that one can look into it
  const one = sensors.flatMap((m) => [['cam', (x, z) => z > 30], ['bore', (x, z) => z <= 30]].map(([kind, f]) => ({ kind: /^bore/.test(m.name) ? 'bore' : /^cam/.test(m.name) ? 'cam' : kind, mat: named(m.material), g: part(m.geometry, (x, z) => x > 0 && (/^lens/.test(m.name) ? f(x, z) : kind === 'cam')) })).filter((q) => q.g.index.count));
  const four = [0, 1, 2, 3].map((k) => { const a = (k * Math.PI) / 2, u = { ...body, uOn: { value: 0 } }; put(G.q4, 'printed', a, u, `p${k}`); for (const q of one) put(q.g, q.mat, a + (q.kind === 'bore' ? TURN : 0), u, `p${k}`); return { a, u, on: 0, lens: new Vector3(...H.lens[k]) }; });

  // ---- what the camera reads: a fan from its lens to the strip behind the nozzle, bounded by the measured edges
  const fanG = new BufferGeometry(), fp = new BufferAttribute(new Float32Array(4 * 9), 3).setUsage(DynamicDrawUsage), fan = new Mesh(fanG, new ShaderMaterial({ transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending, uniforms: { uA: { value: 0 } }, vertexShader: 'attribute float aF; varying float vF; void main(){ vF = aF; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'uniform float uA; varying float vF; void main(){ gl_FragColor = vec4(vec3(.366, .578, 1.) * mix(.05, .46, vF * vF) * uA, 1.); }' }));
  fanG.setAttribute('position', fp); fanG.setAttribute('aF', new BufferAttribute(new Float32Array([1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0]), 1)); fan.frustumCulled = false; fan.renderOrder = 6; scene.add(fan);
  const M = 13, edgeG = new BufferGeometry(), ep = new BufferAttribute(new Float32Array(M * 4 * 3), 3).setUsage(DynamicDrawUsage), ex = new Float32Array(M * 4), ei = []; // across the bead: left edge, inner left, inner right, right edge
  for (let i = 0; i < M; i++) { ex.set([1, 0, 0, 1], i * 4); if (i) for (let j = 0; j < 3; j++) { const a = (i - 1) * 4 + j, b = i * 4 + j; ei.push(a, b, a + 1, a + 1, b, b + 1); } }
  edgeG.setAttribute('position', ep); edgeG.setAttribute('aX', new BufferAttribute(ex, 1)); edgeG.setIndex(ei);
  const strip = new Mesh(edgeG, new ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, side: DoubleSide, uniforms: { uA: { value: 0 } }, vertexShader: 'attribute float aX; varying float vX; void main(){ vX = aX; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'uniform float uA; varying float vX; void main(){ gl_FragColor = vec4(.366, .578, 1., (.38 + .62 * smoothstep(.55, .75, vX)) * uA); }' })); strip.frustumCulled = false; strip.renderOrder = 7; scene.add(strip);

  const ring = new Mesh(new RingGeometry(4.6, 5.5, 64), new MeshBasicMaterial({ color: 0xf2f2f2, transparent: true, opacity: 0, depthTest: false, depthWrite: false })); ring.renderOrder = 8; scene.add(ring); // the nozzle, while the head is hidden

  // ---- state of the log at time t
  const tip = new Vector3(), S = { t: 0, v: 0, w: 0, lead: 0, mode: 0, rows: new Float32Array(M), side: 0 }, P = [0, 0, 0, 0];
  const nozzleAt = (t, out) => { const k = clamp((t - H.t0) * hz, 0, N - 1.001), i = Math.floor(k), u = k - i, x = lerp(D.tip[0][i], D.tip[0][i + 1], u), y = lerp(D.tip[1][i], D.tip[1][i + 1], u); out.set(x, y); return [i, u]; };
  const along = (s) => { const i = clamp(Math.floor(s), 0, lx.length - 2), u = clamp(s - i), a = Math.max(0, i - 2), b = Math.min(lx.length - 1, i + 3), dx = lx[b] - lx[a], dy = ly[b] - ly[a], l = Math.hypot(dx, dy) || 1; P[0] = lerp(lx[i], lx[i + 1], u); P[1] = lerp(ly[i], ly[i + 1], u); P[2] = -dy / l; P[3] = dx / l; return P; };
  const p2 = new Vector2();
  function set(t) {
    const [i, u] = nozzleAt(t, p2); tip.set(p2.x, p2.y, Math.max(H.height, lerp(D.tip[2][i], D.tip[2][i + 1], u) - bed[0] - bed[1] * p2.x - bed[2] * p2.y)); S.t = t; S.v = lerp(D.v[0][i], D.v[0][i + 1], u); S.lead = D.lead[0][i]; S.mode = D.mode[0][i]; let n = 0, w = 0;
    for (let j = 0; j < M; j++) { const a = D.rows[j][i], b = D.rows[j][Math.min(N - 1, i + 1)], v = a > 0 && b > 0 ? lerp(a, b, u) : a; S.rows[j] = v; if (v > 0) { w += v; n++; } } S.w = n > 5 ? w / n : 0;
    U.uT.value = t; const k = below(lt, t); S.s = k + (k + 1 < lt.length ? clamp((t - lt[k]) / (lt[k + 1] - lt[k] || 1)) : 0);
  }

  const views = {
    head: { target: new Vector3(0, 0, 24), az: -1.95, el: 0.84, dist: 600, fov: 30, fit: 1.3, reach: 260 },
    top: { target: new Vector3(0, 0, 0), az: -Math.PI / 2, el: 1.45, dist: 640, fov: 30, fit: 1.32, reach: 260 },
  };
  let view = 'head', time = 0, pace = 1, show = 1, read = 0; const shadowAt = new Vector3(), ray = new Raycaster(), floor = new Plane(new Vector3(0, 0, 1), 0), v3 = new Vector3();

  const api = {
    stage, S, U, tip, H, D, views, line: { x: lx, y: ly, t: lt, w: lw }, along,
    get view() { return view; }, get busy() { return stage.user.held || Math.abs(stage.user.vaz) + Math.abs(stage.user.vel) > 0.002; },
    setView(v, seconds = 1.3) { if (v === view) return; view = v; stage.leave(seconds); stage.user.az = stage.user.el = 0; stage.user.zoom = 1; },
    set,
    /** the film shows the print at time t; live = 0: no film yet */
    film(t, live) { if (live) nozzleAt(t, U.uNoz.value); this.liveTo = live; }, liveTo: 0,
    /** run: false after Pause, the slow swing of the view comes to rest */
    frame(dt, { drift = 1, still = false, run = true } = {}) {
      pace += ((run ? 1 : 0) - pace) * (1 - Math.exp(-dt * 3)); if (!run && pace < 0.01) pace = 0; time += dt * pace; const e = (r) => (still ? 1 : 1 - Math.exp(-dt * r)), reading = S.mode === 1 && S.w > 0; rig.position.copy(tip);
      U.uLive.value += (this.liveTo - U.uLive.value) * e(5); show += ((view === 'top' ? 0 : 1) - show) * e(5); body.uShow.value = show < 0.01 ? 0 : show > 0.99 ? 1 : show; rig.visible = show > 0.01;
      four.forEach((f, k) => { f.on += ((S.lead === k + 1 && S.mode ? (reading ? 1 : 0.45) : 0) - f.on) * e(12); f.u.uOn.value = f.on; }); U.uLead.value.set(four[0].on, four[1].on, four[2].on, four[3].on);
      ring.position.set(tip.x, tip.y, H.height + 0.4); ring.material.opacity = 0.95 * (1 - show); ring.visible = show < 0.99;
      for (const m of turning) m.rotation.z += dt * (run && S.v > 1 ? 1.4 : 0);
      // the strip follows the bead behind the nozzle
      read += ((reading ? 1 : 0) - read) * e(14); fan.visible = strip.visible = read > 0.01; fan.material.uniforms.uA.value = (0.55 + 0.55 * show) * read; strip.material.uniforms.uA.value = read;
      if (fan.visible && S.lead) {
        const o = four[S.lead - 1].lens, c = []; for (const [d, q] of [[NEAR, -1], [FAR, -1], [FAR, 1], [NEAR, 1]]) { const p = along(S.s - d); c.push([p[0] + p[2] * q * 4.2, p[1] + p[3] * q * 4.2, H.height + 0.1]); }
        const f = fp.array; for (let i = 0; i < 4; i++) { const a = c[i], b = c[(i + 1) % 4]; f.set([o.x + tip.x, o.y + tip.y, o.z + tip.z, ...a, ...b], i * 9); } fp.needsUpdate = true;
        const E = ep.array; for (let i = 0; i < M; i++) { const p = along(S.s - NEAR - i), w = (S.rows[i] || S.w || 6) / 2; [-w, -w + 0.7, w - 0.7, w].forEach((q, j) => { const k = (i * 4 + j) * 3; E[k] = p[0] + p[2] * q; E[k + 1] = p[1] + p[3] * q; E[k + 2] = H.height + 0.15; }); } ep.needsUpdate = true;
      }
      const v = views[view], T = views.head.target; T.x += (tip.x * 0.7 + 8 - T.x) * e(1.6); T.y += (tip.y * 0.7 - 12 - T.y) * e(1.6); const T2 = views.top.target; T2.x += (tip.x * 0.3 + 6 - T2.x) * e(1.2); T2.y += (tip.y * 0.34 - 10 - T2.y) * e(1.2); views.head.az = -1.95 + 0.16 * Math.sin(time * 0.13) * drift;
      shadowAt.set(tip.x, tip.y, 40); stage.light(shadowAt, 210); stage.look(v, dt); stage.render();
    },
    /** screen position of camera k (0..3) */
    tag(k) { const f = four[k], o = view === 'top' ? v3.copy(f.lens).setZ(0) : v3.copy(f.lens).setZ(92); if (view !== 'top') { o.x *= 1.22; o.y *= 1.22; } o.add(rig.position).project(camera); const [W, HH] = stage.size; return [(o.x + 1) * 0.5 * W, (1 - o.y) * 0.5 * HH]; },
    pick(px, py) { // time at which the bead under the pointer was laid
      const [W, HH] = stage.size; ray.setFromCamera(new Vector2((px / W) * 2 - 1, 1 - (py / HH) * 2), camera); if (!ray.ray.intersectPlane(floor, v3)) return null;
      let best = 1e9, at = -1; for (let i = 0; i < lx.length; i++) { const e = (lx[i] - v3.x) ** 2 + (ly[i] - v3.y) ** 2; if (e < best) { best = e; at = i; } } return best < 60 ? lt[at] : null;
    },
    async warm() { set(120); fan.visible = strip.visible = true; stage.look(views.head, 1); for (const t of [after, before, U.uWhen.value, field, has]) { await rest(); stage.renderer.initTexture(t); } await stage.prepare(); },
    dispose() { for (const t of [after, before, U.uWhen.value, field, has, film]) t.dispose(); Object.values(worn).forEach((m) => m.dispose()); stage.dispose(); },
  };
  set(H.t0);
  return api;
}
export { smooth, Texture };
