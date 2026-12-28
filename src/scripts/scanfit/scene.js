// The scanned extruder, the slice with the room around it, the versions of the mount and the cameras on it. World: mm, z up; the axis of the barrel is
// x = y = 0, the tip of the nozzle z = 0. The scan and the mount lie in the frame of the Rhino file; nothing is moved to make it fit.
import { AdditiveBlending, BufferAttribute, BufferGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshDepthMaterial, MeshStandardMaterial, PlaneGeometry, Points, Quaternion, RGBADepthPacking, ShaderMaterial, SphereGeometry, Vector2, Vector3 } from 'three';
import { openStage } from '../printcell/stage.js';
import { clamp, lerp, smooth } from '../printcell/pack.js';
import { nearest, room, solid, volume } from './data.js';

export const BALL = 4, AIR = 3, BED = 1; // mm: radius of the ball, air wanted on every side, lowest height over the tip of the nozzle
export const VERSIONS = ['r2', 'v0', 'v1.1', 'v1.3', 'v1.4']; // names in the Rhino file
/** Closest places away from where the mount holds on: from the mount to the scan. mm: length; to: where its number stands, shares of the picture */
const FRONT = { mm: 3.4, line: [[0, -40, 129.18], [-0.11, -43.36, 129.66]] };
export const MARKS = [
  { view: 'robot', lines: [{ ...FRONT, to: [0.19, -0.1] }] }, // versions 2 to 5
  { view: 'versions', lines: [{ mm: 2.3, line: [[-4.89, -41.02, 128.01], [-5.03, -43.35, 127.94]], to: [0.19, -0.1] }] }, // version 1
  { view: 'plate', lines: [{ ...FRONT, to: [-0.09, 0.08] }, { mm: 4.8, line: [[0, 40, 129.18], [-0.13, 44.73, 130.12]], to: [0.09, 0.08] }] },
  { view: 'barrel', lines: [{ mm: 7.6, line: [[34.84, -2.35, 62.6], [27.34, -1.85, 62.5]], to: [0.1, 0.14] }] },
  { view: 'tip', lines: [{ mm: 8, line: [[29.6, -16.9, 8], [29.6, -16.9, 0]], to: [0.14, -0.005] }, { level: true, line: [[-46, 26.3, 0], [46, -26.3, 0]], to: [0.075, 0.045] }] }, // the level of the tip: it runs through the axis and below the lowest point
];
const SUN = 330; // mm around the machine that the shadow map covers
const LOOK = -1.99, SWEEP = new Vector3(Math.sin(LOOK) * 0.66, -Math.cos(LOOK) * 0.66, 0.75).normalize(), UP = new Vector3(0, 0, 1); // the sheet of light is seen edge-on: one straight line

const VIEW = {
  scan: { target: new Vector3(-46, -5, 272), az: LOOK, el: 0.1, dist: 1420, fov: 24, fit: 0.85 }, // the whole machine from the start, its top below the buttons
  free: { target: new Vector3(0, 0, 92), az: -1.9, el: 0.16, dist: 660, fov: 24, fit: 0.82, lift: 14 },
  versions: { target: new Vector3(0, 0, 84), az: -2.2, el: 0.2, dist: 640, fov: 24, fit: 0.98, lift: 34 },
  robot: { target: new Vector3(-18, 13, 118), az: -2.05, el: 0.14, dist: 720, fov: 24, fit: 0.98, lift: 24 }, // the first picture: the mount and enough of the machine to see where it sits
  plate: { target: new Vector3(0, 0, 134), az: 0.02, el: 0.09, dist: 400, fov: 24, fit: 1.05 },
  barrel: { target: new Vector3(22, -2, 66), az: -1.38, el: 0.12, dist: 290, fov: 24, fit: 1.05 },
  tip: { target: new Vector3(4, -2, 26), az: -2.0898, el: 0.06, dist: 300, fov: 24, fit: 1.05 }, // at a right angle to the level line, so that it is drawn level
};


export async function createScanScene(canvas, quality, D) {
  const stage = await openStage(canvas, quality), { scene, renderer, camera } = stage, V = new Vector3(), W = new Vector3(), Q = new Quaternion();
  const sun = scene.children.find((l) => l.isDirectionalLight && l.castShadow).shadow; sun.normalBias = (2 * SUN / quality.shadow) * 5.5; sun.bias = -0.001; // one shadow map for the whole machine: its pixels are large, so the surfaces step back a little or they shade themselves in a grid
  const U = { dir: { value: SWEEP }, at: { value: 1e4 }, band: { value: 1 }, lit: { value: 0 }, cut: { value: new Vector2(1, 0) }, cutAt: { value: 1e4 } };
  const CUT = 'uniform vec3 uDir; uniform float uAt; uniform vec2 uCut; uniform float uCutAt; varying vec3 vW;', DROP = 'float ahead = dot(vW, uDir) - uAt; if (ahead > 0. || dot(vW.xy, uCut) > uCutAt) discard;';
  const wire = (s, more = {}) => { Object.assign(s.uniforms, { uDir: U.dir, uAt: U.at, uBand: U.band, uLit: U.lit, uCut: U.cut, uCutAt: U.cutAt }, more); };
  const place = (s, head = '', body = '') => { s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${head} varying vec3 vW;`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${body} vW = (modelMatrix * vec4(transformed, 1.)).xyz;`); };
  // share of open sky at a point, from the scan itself: corners and gaps between the parts are dark although the studio light is soft
  const DARK = 'reflectedLight.indirectDiffuse *= vAo * vAo; reflectedLight.indirectSpecular *= vAo * vAo; reflectedLight.directDiffuse *= mix(.42, 1., vAo); reflectedLight.directSpecular *= vAo;';

  // ---- the scan
  const body = solid(D.scan.scan), gray = new MeshStandardMaterial({ color: 0xa4a7ad, roughness: 0.74, metalness: 0.02, side: DoubleSide });
  gray.customProgramCacheKey = () => 'scanfit-scan'; gray.onBeforeCompile = (s) => {
    wire(s); place(s, 'attribute float ao; varying float vAo;', 'vAo = ao;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${CUT} varying float vAo; uniform float uBand, uLit;`).replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${DROP}`)
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= mix(.45, 1., vAo) * (gl_FrontFacing ? 1. : .20);')
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>\n${DARK}`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += uLit * vec3(.34, .60, 1.) * (3.4 * smoothstep(-uBand, -.5 * uBand, ahead) + (.46 * exp(ahead / 7.) + .10 * exp(ahead / 40.)) * vAo);');
  };
  const shade = new MeshDepthMaterial({ depthPacking: RGBADepthPacking, side: DoubleSide }); shade.customProgramCacheKey = () => 'scanfit-shade'; shade.onBeforeCompile = (s) => { wire(s); place(s); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${CUT}`).replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${DROP}`); };
  const scan = new Mesh(body, gray); scan.castShadow = scan.receiveShadow = true; scan.customDepthMaterial = shade; scan.frustumCulled = false; scene.add(scan);
  // what the line of light has not reached yet: sample points of the scan, seen from their front side; the unscanned skin hides the points behind it but shows nothing itself
  const veil = new Mesh(body, new MeshBasicMaterial({ colorWrite: false, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 6 })); veil.material.customProgramCacheKey = () => 'scanfit-veil'; veil.material.onBeforeCompile = (s) => { wire(s); place(s); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${CUT}`).replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (dot(vW, uDir) - uAt < 0.) discard;'); };
  veil.renderOrder = 1; veil.frustumCulled = false; scene.add(veil);
  const cloud = new BufferGeometry(); cloud.setAttribute('position', new BufferAttribute(D.scan.dots.at, 3)); cloud.setAttribute('normal', new BufferAttribute(D.scan.dots.nrm, 4, true));
  const px = { value: 2 }, dots = new Points(cloud, new ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uDir: U.dir, uAt: U.at, uLit: U.lit, uPx: px },
    vertexShader: `uniform vec3 uDir; uniform float uAt, uPx; varying vec4 vC;
      void main() { float ahead = dot(position, uDir) - uAt, hit = exp(-max(ahead, 0.) / 15.); vec3 v = normalize(cameraPosition - position); float face = smoothstep(.02, .30, dot(normal, v));
        float l = .34 + .80 * max(dot(normal, normalize(vec3(.42, -.78, 1.25))), 0.) + .60 * max(dot(normal, normalize(vec3(-.45, .76, .45))), 0.);
        vC = vec4(mix(vec3(.72, .77, .85) * l, vec3(.55, .77, 1.) * 1.25, hit * .9), face * step(0., ahead)); gl_Position = vC.a < .02 ? vec4(3., 3., 3., 1.) : projectionMatrix * viewMatrix * vec4(position, 1.); gl_PointSize = uPx * (1. + .5 * hit); }`,
    fragmentShader: 'varying vec4 vC; void main() { float r = length(gl_PointCoord - .5) * 2., a = 1. - smoothstep(.62, 1., r); if (a < .02) discard; gl_FragColor = vec4(vC.rgb, vC.a * a); }' })); dots.renderOrder = 2; dots.frustumCulled = false; scene.add(dots);
  // the sheet of light that belongs to the line
  const sheet = new Mesh(new PlaneGeometry(1500, 1500), new ShaderMaterial({ transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending, uniforms: { uLit: U.lit }, vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'uniform float uLit; varying vec2 vP; void main() { float r = length(vP); gl_FragColor = vec4(vec3(.36, .62, 1.) * uLit * .085 * exp(-r * r / 52000.), 1.); }' })); sheet.quaternion.setFromUnitVectors(UP, SWEEP); sheet.renderOrder = 3; scene.add(sheet);
  let from = 1e9, to = -1e9; for (let i = 0, p = D.scan.scan.at; i < p.length; i += 3) { const s = p[i] * SWEEP.x + p[i + 1] * SWEEP.y + p[i + 2] * SWEEP.z; if (s < from) from = s; if (s > to) to = s; }

  // ---- the mount: one body per version. "fresh": distance to the version before, "gone": to the version after (quarter millimeters, 0 = the same surface). New parts grow out of the old body
  const mount = new Group(); scene.add(mount);
  const gold = (old) => {
    const u = { uFront: { value: 1e4 }, uTint: { value: 0 }, uGlow: { value: 0 }, uRise: { value: 1e4 } }, m = new MeshStandardMaterial({ color: 0xeab645, roughness: 0.42, metalness: 0.04, side: DoubleSide }); m.userData.u = u; m.customProgramCacheKey = () => `scanfit-gold${old}`;
    const drop = old ? 'if (vGone < .5 || vGone > uFront) discard;' : 'if (vFresh > uFront || vW.z > uRise) discard;';
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, u); place(s, 'attribute float ao, fresh, gone; varying float vAo, vFresh, vGone;', 'vAo = ao; vFresh = fresh; vGone = gone;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying float vAo, vFresh, vGone; uniform float uFront, uTint, uGlow, uRise;').replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${drop}`)
        .replace('#include <color_fragment>', `#include <color_fragment>\nfloat isNew = ${old ? '0.' : 'smoothstep(.2, 1.6, vFresh)'}; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.135, .140, .150), uTint * (1. - isNew)) * mix(.5, 1., vAo) * (gl_FrontFacing ? 1. : .4);`)
        .replace('#include <aomap_fragment>', `#include <aomap_fragment>\n${DARK}`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(1., .74, .30) * uGlow * smoothstep(uFront - 5., uFront, ${old ? 'vGone' : 'vFresh'}) * smoothstep(.2, 1.6, ${old ? 'vGone' : 'vFresh'}) + vec3(1., .74, .30) * 1.6 * smoothstep(uRise - 2.2, uRise, vW.z);`);
    };
    const d = new MeshDepthMaterial({ depthPacking: RGBADepthPacking, side: DoubleSide }); d.customProgramCacheKey = () => `scanfit-goldshade${old}`; d.onBeforeCompile = (s) => { Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float fresh, gone; varying float vFresh, vGone; varying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFresh = fresh; vGone = gone; vW = transformed;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vFresh, vGone; varying vec3 vW; uniform float uFront, uRise;').replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${drop}`); };
    return { m, d, u };
  };
  const cages = VERSIONS.map((k) => solid(D.mount[k])), now = gold(0), then = gold(1), cage = new Mesh(cages[4], now.m), past = new Mesh(cages[3], then.m); for (const [o, q] of [[cage, now], [past, then]]) { o.castShadow = o.receiveShadow = true; o.customDepthMaterial = q.d; o.frustumCulled = false; mount.add(o); }
  const deep = VERSIONS.map((k) => { const p = D.mount[k]; let a = 1, b = 1; for (let i = 0; i < p.n; i++) { if (p.new[i] > a) a = p.new[i]; if (p.gone[i] > b) b = p.gone[i]; } return [a, b]; });

  // ---- cameras and lens tubes. The second board is turned by half a turn about the barrel, the second tube is the mirror image of the first
  const gear = new Group(), dull = (color, roughness, metalness = 0) => { const m = new MeshStandardMaterial({ color, roughness, metalness, side: DoubleSide }); m.customProgramCacheKey = () => 'scanfit-dull'; m.onBeforeCompile = (s) => { place(s, 'attribute float ao; varying float vAo;', 'vAo = ao;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying float vAo;').replace('#include <aomap_fragment>', `#include <aomap_fragment>\n${DARK}`); }; return m; };
  const board = solid(D.mount.board), circuit = dull(0x757b87, 0.42, 0.1); const boards = [0, Math.PI].map((a) => { const m = new Mesh(board, circuit); m.rotation.z = a; m.castShadow = m.receiveShadow = true; gear.add(m); return m; }); let gearAt = -1;
  const tube = D.mount.tube, groups = [0, 1, 2].map((k) => { const g = solid({ at: tube.at, nrm: tube.nrm }), ix = []; for (let i = 0; i < tube.index.length; i += 3) if (tube.kind[tube.index[i]] === k) ix.push(tube.index[i], tube.index[i + 1], tube.index[i + 2]); g.setIndex(ix); return g; });
  const steel = new MeshStandardMaterial({ color: 0xb9bdc6, roughness: 0.3, metalness: 0.6, side: DoubleSide }), black = new MeshStandardMaterial({ color: 0x666b76, roughness: 0.5, side: DoubleSide });
  for (const s of [1, -1]) { const g = new Group(); groups.forEach((q, k) => { const m = new Mesh(q, k ? black : steel); m.castShadow = m.receiveShadow = true; g.add(m); }); g.scale.x = s; g.position.x = -0.176 * s; gear.add(g); } // the file holds one tube, mirrored about an axis 0.088 mm beside the barrel's
  scene.add(gear);

  // ---- the slice: always the plane through the barrel that faces the viewer. Cut parts are filled, the blue line is where the ball just keeps its air
  const F = D.scan.field, value = room(F), find = nearest(D.scan.scan, [-112, -112, -4], [112, 112, 200]), ON = { value: 0 };
  const slice = new Mesh(new PlaneGeometry(1, 1), new ShaderMaterial({ transparent: true, depthWrite: false, side: DoubleSide, uniforms: { t: { value: volume(F) }, lo: { value: new Vector3(...F.lo) }, size: { value: new Vector3(...F.n).multiplyScalar(F.step) }, uOn: ON, need: { value: BALL + AIR }, low: { value: BALL + BED } },
    vertexShader: 'varying vec3 vW; varying float vX; void main() { vW = (modelMatrix * vec4(position, 1.)).xyz; vX = position.x; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }',
    fragmentShader: `precision highp sampler3D; uniform sampler3D t; uniform vec3 lo, size; uniform float uOn, need, low; varying vec3 vW; varying float vX;
      void main() {
        vec3 q = (vW - lo) / size + .5 / vec3(textureSize(t, 0)); if (any(lessThan(q, vec3(0.))) || any(greaterThan(q, vec3(1.)))) discard;
        float s = texture(t, q).r * 63.75 - 16., w = max(fwidth(s), 1e-4), r = length(vW.xy), far = 1. - smoothstep(72., 108., r), top = 1. - smoothstep(168., 194., vW.z);
        float inside = 1. - smoothstep(-w, w * .5, s), free = min(s - need, vW.z - low), wf = max(fwidth(free), 1e-4), ok = smoothstep(-wf, wf, free), line = 1. - smoothstep(wf * .7, wf * 1.7, abs(free));
        float glow = ok * (.10 + .34 * exp(-max(free, 0.) / 9.)); vec3 blue = vec3(.43, .67, 1.);
        float edge = 1. - smoothstep(w * .6, w * 1.8, abs(s)); vec3 fill = mix(vec3(.155, .165, .185), vec3(.62, .66, .72), edge);
        float a = (line * .95 + glow) * far * top; vec4 c = vec4(blue * a, a * .75); c = mix(c, vec4(fill, 1.), max(inside, edge * .8) * top);
        gl_FragColor = vec4(c.rgb, c.a) * uOn; }`, blending: 5, blendSrc: 201, blendDst: 205, premultipliedAlpha: true })); slice.renderOrder = 4; slice.frustumCulled = false; scene.add(slice); // premultiplied colors
  const ball = new Mesh(new SphereGeometry(BALL, 40, 28), new MeshStandardMaterial({ color: 0xf2c14e, roughness: 0.32 })); ball.renderOrder = 5; scene.add(ball);
  const thread = new Mesh(new CylinderGeometry(1, 1, 1, 10), new MeshBasicMaterial({ color: 0xa3c8ff, depthTest: false, transparent: true, toneMapped: false })); thread.renderOrder = 6; scene.add(thread);
  const foot = new Mesh(new SphereGeometry(1, 16, 12), thread.material); foot.renderOrder = 6; scene.add(foot);

  // ---- three places with their distance: a line from the mount to the machine, drawn over everything
  const rod = new CylinderGeometry(1, 1, 1, 10), dot = new SphereGeometry(1, 14, 10);
  const marks = MARKS.map(({ lines }) => { // a line without a number is an auxiliary one
    const g = new Group(), ink = new MeshBasicMaterial({ color: 0xa3c8ff, depthTest: false, transparent: true, toneMapped: false }), all = lines.map(({ line: [a, b], mm }) => { const thin = !mm, A = new Vector3(...a), B = new Vector3(...b), m = new Mesh(rod, ink), ends = thin ? [] : [A, B].map((p) => { const e = new Mesh(dot, ink); e.position.copy(p); g.add(e); return e; }), len = A.distanceTo(B); m.position.copy(A).add(B).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), B.clone().sub(A).divideScalar(len)); g.add(m); return { m, ends, len, thin }; });
    g.traverse((o) => { o.renderOrder = 7; o.frustumCulled = false; }); scene.add(g); return { g, ink, fit(px) { all.forEach(({ m, ends, len, thin }) => { const w = (thin ? 0.5 : 0.95) * px; m.scale.set(w, len, w); ends.forEach((e) => e.scale.setScalar(Math.min(2.3 * px, 0.32 * len))); }); } }; // short gaps get small ends, so that the line between them stays visible
  });

  const pose = { target: new Vector3() }; // the view of a state. An upright picture shows more of the machine above the mount
  const viewOf = (s) => {
    const v = VIEW[s.view]; Object.assign(pose, v, { target: pose.target.copy(v.target), az: v.az + (s.view === 'robot' ? s.turn : 0) }); pose.target.z += (v.lift ?? 0) * clamp((1.1 - W0 / H0) / 0.3); return pose;
  };
  const face = new Vector2(1, 0); let key = '', W0 = 0, H0 = 0;
  const ballAt = { p: new Vector3(), foot: new Vector3(), gap: 0, d: 0 };
  function measure(r, z) { // r: distance from the barrel in the plane of the slice, to the right of the viewer positive
    const x = -face.y * r, y = face.x * r, n = find(x, y, z); ballAt.p.set(x, y, z); ballAt.foot.set(...n.at); ballAt.d = n.d; ballAt.gap = Math.max(0, n.d - BALL); return ballAt;
  }
  return {
    stage, VIEW, value, measure, ballAt,
    async warm() { const vis = [scan, veil, dots, sheet, slice, ball, thread, cage, past, gear, mount, ...marks.map((m) => m.g)].map((o) => [o, o.visible]); vis.forEach(([o]) => { o.visible = true; }); const see = (on) => () => { for (const m of [circuit, steel, black]) { m.transparent = on; m.needsUpdate = true; } }; await stage.prepare([[scene, scene, see(true)], [gear, scene, see(false)]]); vis.forEach(([o, v]) => { o.visible = v; }); },
    resize(w, h) { W0 = w; H0 = h; },
    /** the camera is at once where it belongs */
    land(s) { stage.look(viewOf(s), 99); },
    project(p) { V.copy(p).project(camera); return [((V.x + 1) / 2) * W0, ((1 - V.y) / 2) * H0, V.z]; },
    /** where a point of the picture lies in the slice: -> [distance from the barrel, height] */
    under(x, y) { V.set((x / W0) * 2 - 1, 1 - (y / H0) * 2, 0.5).unproject(camera).sub(camera.position).normalize(); const n = face.x * V.x + face.y * V.y, t = -(face.x * camera.position.x + face.y * camera.position.y) / n; W.copy(camera.position).addScaledVector(V, t); return [-face.y * W.x + face.x * W.y, W.z]; },
    free(r, z) { return value(-face.y * r, face.x * r, z); },
    inSlice(r, z) { return { x: -face.y * r, y: face.x * r, z }; },
    /** s: view, sweep 0..1, lit, cut 0..1, ball [r, z], show (ball), mount 0..1, ver, grow 0..1, tint, gear 0..1, place (MARKS), mark 0..1 */
    frame(dt, s) {
      const view = viewOf(s); stage.look(view, dt); const l = Math.hypot(camera.position.x, camera.position.y) || 1; face.set(camera.position.x / l, camera.position.y / l);
      const wpp = (2 * camera.position.distanceTo(view.target) * Math.tan((camera.fov * Math.PI) / 360)) / (H0 || 600); // mm per point of the picture
      const half = s.sweep < 1; U.at.value = half ? lerp(from - 2, to + 2, s.sweep) : 1e4; U.lit.value = half ? s.lit : 0; U.band.value = 2.4 * wpp; veil.visible = dots.visible = half; sheet.visible = half && s.lit > 0.01; if (half) sheet.position.copy(SWEEP).multiplyScalar(U.at.value).add(V.set(0, 0, 250).addScaledVector(SWEEP, -SWEEP.z * 250)); px.value = clamp(1.35 / wpp, 0.85, 1.5) * 1.9 * renderer.getPixelRatio();
      U.cut.value.copy(face); U.cutAt.value = s.cut > 0.001 ? lerp(290, 0, s.cut) : 1e4; // from in front of the machine to its middle
      ON.value = clamp((s.cut - 0.72) / 0.28); slice.visible = ON.value > 0.01; if (slice.visible) { slice.position.set(0, 0, 97); slice.scale.set(224, 198, 1); slice.quaternion.setFromAxisAngle(V.set(1, 0, 0), Math.PI / 2).premultiply(Q.setFromAxisAngle(UP, Math.atan2(face.y, face.x) + Math.PI / 2)); }
      const b = s.show > 0.01; ball.visible = b; thread.visible = foot.visible = b && ballAt.d > BALL + 0.05; thread.material.opacity = clamp(s.show); if (b) { measure(...s.ball); ball.position.copy(ballAt.p); ball.scale.setScalar(s.show); V.subVectors(ballAt.foot, ballAt.p); const d = V.length(); V.divideScalar(d || 1); const len = Math.max(0.01, d - BALL); thread.position.copy(ballAt.p).addScaledVector(V, BALL + len / 2); thread.scale.set(1.1 * wpp, len, 1.1 * wpp); thread.quaternion.setFromUnitVectors(W.set(0, 1, 0), V); foot.position.copy(ballAt.foot); foot.scale.setScalar(2.6 * wpp); }
      mount.visible = s.mount > 0.001; if (mount.visible) { const g = s.grow < 1, u = now.u; cage.geometry = cages[s.ver]; u.uRise.value = s.mount < 1 ? lerp(4, 184, s.mount) : 1e4; u.uFront.value = g ? s.grow * (deep[s.ver][0] + 2) : 1e4; u.uGlow.value = then.u.uGlow.value = g ? 0.9 * smooth(s.grow / 0.15) * (1 - smooth((s.grow - 0.75) / 0.25)) : 0; u.uTint.value = s.tint; past.visible = g && s.ver > 0; if (past.visible) { past.geometry = cages[s.ver - 1]; then.u.uFront.value = (1 - s.grow) * (deep[s.ver - 1][1] + 2); then.u.uTint.value = s.tint; } }
      gear.visible = s.gear > 0.01; if (gear.visible && gearAt !== s.gear) { gearAt = s.gear; for (const m of [circuit, steel, black]) { m.opacity = s.gear; if (m.transparent !== s.gear < 1) { m.transparent = s.gear < 1; m.needsUpdate = true; } } boards.forEach((m) => { m.position.z = (s.gear - 1) * 26; }); }
      marks.forEach((m, i) => { const a = s.place === i ? s.mark : 0; m.g.visible = a > 0.01; if (m.g.visible) { m.ink.opacity = a; m.fit(wpp); } });
      const k = [s.sweep < 1 ? s.sweep.toFixed(4) : 1, s.cut.toFixed(3), s.cut > 0.001 ? `${face.x.toFixed(3)}${face.y.toFixed(3)}` : '', s.mount.toFixed(3), s.ver, s.grow.toFixed(3), s.gear.toFixed(2), b ? s.ball.join() : '', s.view, stage.blending].join(); renderer.shadowMap.autoUpdate = false; if (k !== key) { key = k; renderer.shadowMap.needsUpdate = true; } // nothing changed its form: the shadows stay
      stage.light(W.set(0, 0, 235), SUN); // the same for all views: no shadow jumps on a flight
      stage.render();
    },
    dispose() { slice.material.uniforms.t.value.dispose(); scene.traverse((o) => o.material?.dispose?.()); [shade, now.d, then.d].forEach((m) => m.dispose()); cages.forEach((g) => g.dispose()); stage.dispose(); },
  };
}
