// The curved-layer figure in 3D: one part printed twice at the same time, each as one bead without a break, on the left with flat and on the right with curved layers; and the whole arm on the curved print.
// Everything follows from a few values: f (laps of the flat print) and c (laps of the curved one; without it both grow together, see lapC), the place (pair: both finished; print: farther apart, with the two heads; robot), close (0 .. 1, camera on the shoulder), shot (which near picture: close, of the finished parts; step, with the nozzles at work), out (0 .. 1, heads leave), cut (0 .. 1, both finished parts are cut open) and turn (0 .. 1, from the near picture of the shot to the one that looks straight at the cut). Units: mm, z up.
import { Color, CylinderGeometry, DataArrayTexture, DirectionalLight, DoubleSide, Group, HemisphereLight, LinearFilter, LinearMipmapLinearFilter, Mesh, MeshBasicMaterial, MeshStandardMaterial, OrthographicCamera, PerspectiveCamera, PlaneGeometry, Quaternion, RedFormat, Vector3, Vector4, WebGLRenderTarget } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { buildArm } from '../printcell/arm.js';
import { below, clamp, lerp, readArrays } from '../printcell/pack.js';
import { openStage } from '../printcell/stage.js';
import { inSlices, rest } from '../slices.js';
import { beadMaterial, lamps, newShade, printBed, under } from './look.js';
import { cutEnds, endFaces, strandGeometry, strandPath } from './strand.js';

const rad = (d) => (d * Math.PI) / 180, V = (...a) => new Vector3(...a), UP = V(0, 0, 1);
export const soft = (x) => { x = clamp(x); return x * x * x * (x * (x * 6 - 15) + 10); };
// Camera: turned az, el degrees, dist mm away, `tall` mm high at the parts, looking at the height `up`, `side` mm to the right of a part's axis.
// `least` is the narrowest picture (width / height) that still holds everything: in a narrower one, a phone or a tablet in full screen, more is shown above and below
// While it prints, the camera stands low, at the height of the bed: only from there the nozzle and the gap under the guard of the extruder stay in sight when the head leans toward the camera, and so do the beads that hang under the shoulder.
const BOTH = { az: 146, el: 6.5, dist: 1000 }, LOW = { ...BOTH, el: -3 }, NEAR = { az: 158, el: -4, dist: 900 };
// Both finished parts are cut open on the same plane through their axes, `az` degrees round. The shoulder leans out most steeply at 202 degrees; here the beads cross the plane almost squarely, and the camera, which looks straight at it, need not turn far.
// The step to the side is measured in this plane, from the middle of lap `laps` (counted from 0; flat, curved) to the middle of the next one, as they are drawn. `low`: height of the blue line, `dim`: how much darker the wall behind the cut is, `rim`: width of the outline of a bead
const CUT = { az: 216, laps: [28, 31], low: 74.5, dim: 0.55, rim: 0.24, colors: [0xf2c14e, 0x241c10] }, SQUARE = { az: CUT.az - 90, el: -2, dist: 900 };
const WIDE = { least: 1.76, pair: { ...BOTH, tall: 206.7, up: 45, gap: 152 }, print: { ...LOW, tall: 334, up: 95, gap: 250, side: 38 }, close: { ...NEAR, tall: 84, up: 91.5, side: 31 }, cut: { ...SQUARE, tall: 74, up: 92.8, side: 37 }, step: { az: 152, el: -4, dist: 900, tall: 124, up: 92, side: 30, below: 20 }, robot: { az: (-0.85 * 180) / Math.PI, el: 3.15, dist: 1450, tall: 1045, at: [646, 50, 296] } };
const TALL = { least: 0.79, pair: { ...BOTH, tall: 164, up: 47, gap: 300 }, print: { ...LOW, tall: 236, up: 86, gap: 300 }, close: { ...NEAR, tall: 80, up: 87, side: 42 }, cut: { ...SQUARE, tall: 56, up: 86, side: 52 }, step: { az: 152, el: -4, dist: 900, tall: 120, up: 84, side: 38, below: 13 }, robot: { az: -30, el: 5, dist: 1700, tall: 1500, at: [643, 143, 355] } };
const YAW = [rad(225), rad(222)]; // how each head is turned about its own axis: its cage and motor stay clear of the part and of the other head
const FREE = WIDE.print.side; // the right head leans out to the right: the two parts stand left of the middle, so that both heads stay in the picture
const PLUMB = [52, 24], BESIDE = [66, 47], BELOW = 13; // mm, from far and from near: the vertical line at the tilted nozzle; where its angle is written, beside the axis of the part and below the rim
const HIDDEN = new Set(['cam_arms', 'cam_bodies', 'cam_trims', 'lens_glass', 'cables', 'bore_holders', 'bore_heads', 'bore_boots', 'thermocouple']); // cameras are another project's subject
// the curved print has more laps: the same lap and the same angle as the flat one up to F0, faster from there, so both close their rims together
const F0 = 30.4, EASE = 0.25;

export async function createScene({ canvas, model, data, quality = {} }) {
  const { head } = data, D = readArrays(data), P = ['flat', 'curved'].map((n) => strandPath(D, head, n)), F1 = P[0].last, C1 = P[1].last, S = await openStage(canvas, quality), { renderer, scene } = S;
  scene.children.filter((o) => o.isLight).forEach((l) => scene.remove(l)); renderer.toneMappingExposure = 1.05; renderer.shadowMap.autoUpdate = false; scene.environmentIntensity = 1;
  const lapC = (f) => { const x = clamp((f - F0) / (F1 - F0)); return f + ((C1 - F1) * (x < EASE ? (x * x) / (2 * EASE) : x - EASE / 2)) / (1 - EASE / 2); };

  // ---- light, for the bed, the heads and the arm; the beads bring theirs along
  const L = lamps(), light = (l) => { const d = new DirectionalLight(l.color, l.power); scene.add(d, d.target); return d; }, key = light(L.key), rim = light(L.rim), low = light(L.low), sky = new HemisphereLight(L.sky.color, 0x000000, L.sky.power); scene.add(sky);
  key.castShadow = true; key.shadow.mapSize.set(quality.shadow ?? 2048, quality.shadow ?? 2048); key.shadow.bias = -0.0006; key.shadow.normalBias = 0.5; key.shadow.radius = 3.5;
  const SM = quality.shadow > 1024 ? 512 : 256, mask = new WebGLRenderTarget(SM, SM, { format: RedFormat, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter }), eye = new OrthographicCamera(-1, 1, 1, -1, 1, 5), white = new MeshBasicMaterial({ color: 0xffffff }), shade = newShade(); eye.layers.set(1); eye.up.copy(UP); shade.tShade.value = mask.texture;
  const turn = (v, deg) => v.clone().applyAxisAngle(UP, rad(deg));
  function shine(at, r, az) { // the lamps go with the picture: beside the arm (seen from az) the wide one stands on the left
    const robot = az !== undefined, dir = robot ? turn(L.key.dir, az - 50 - 222) : L.key.dir, c = key.shadow.camera; key.target.position.copy(at); key.position.copy(at).addScaledVector(dir, r * 3); c.left = c.bottom = -r; c.right = c.top = r; c.near = r; c.far = r * 5; c.updateProjectionMatrix(); eye.left = eye.bottom = -r; eye.right = eye.top = r; eye.near = r; eye.far = r * 5; eye.updateProjectionMatrix(); eye.position.copy(key.position); eye.lookAt(at); eye.updateMatrixWorld(); shade.uShade.value.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse); shade.uShadeR.value = (robot ? 34 : 24) / (2 * r);
    rim.position.copy(robot ? turn(L.rim.dir, az + 128 - 18) : L.rim.dir).multiplyScalar(1000); low.position.copy(robot ? turn(L.low.dir, az + 55 - 201) : L.low.dir).multiplyScalar(1000); low.intensity = robot ? 0.35 : L.low.power; sky.intensity = robot ? 0.56 : L.sky.power; scene.environmentIntensity = robot ? 1.25 : 1;
  }

  // ---- the two beads
  const LIT = head.light, bytes = (n) => { const a = LIT.arrays.find((q) => q.n === n), [k, ...rest] = a.shape, w = rest.reduce((x, y) => x * y), src = new Uint8Array(data.buf, data.at + a.at, k * w), out = new Uint8Array(k * w); for (let j = 0; j < w; j++) for (let i = 0, v = 0; i < k; i++) out[i * w + j] = v = (v + src[i * w + j]) & 255; return out; };
  const beads = []; for (const p of P) { const g = await inSlices(strandGeometry(p, { every: quality.every ?? 1, light: { data: bytes(p.name), step: LIT.step } })), m = new Mesh(g, beadMaterial(LIT.max, shade)); m.frustumCulled = false; m.material.userData.u.uEnd.value = p.last; scene.add(m); beads.push(m); }
  const plane = [Math.cos(rad(CUT.az)), Math.sin(rad(CUT.az))], flat = new MeshBasicMaterial({ vertexColors: true, toneMapped: false, side: DoubleSide }), tints = CUT.colors.map((c) => new Color(c).toArray());
  const cuts = beads.map((b, k) => { const ends = cutEnds(P[k], b.geometry, plane), faces = new Mesh(endFaces(ends, plane, CUT.rim, tints), flat); faces.visible = false; b.add(faces); b.material.userData.u.uCut.value.set(...plane, 0, 0); return { ends, faces }; });
  const steps = cuts.map(({ ends }, k) => { const [a, b] = [0, 1].map((i) => ends.find((e) => Math.floor(e.u) === CUT.laps[k] + i && e.mid[0] > 0).mid), at = (r, z) => V(plane[0] * r, plane[1] * r, z); return { a: at(...a), b: at(...b), low: at(b[0], CUT.low), mm: b[0] - a[0] }; });
  await rest(); const n = LIT.arrays.find((q) => q.n === 'floor_flat').shape[1], both = new Uint8Array(16 * n * n); both.set(bytes('floor_flat'), 0); both.set(bytes('floor_curved'), 8 * n * n); const map = new DataArrayTexture(both, n, n, 16); map.format = RedFormat; map.minFilter = map.magFilter = LinearFilter; map.needsUpdate = true;
  const floor = { map, reach: LIT.floor.reach, uniform: { value: P.map(() => new Vector4(0, 0, 7, -1)) } }, levels = P.map((p) => LIT.floor.laps[p.name].map((u) => Math.min(u, p.last)));
  const level = (l, u) => { if (u <= l[0]) return u / l[0] - 1; const i = Math.min(l.length - 2, below(l, u)); return i + clamp((u - l[i]) / (l[i + 1] - l[i])); };

  // ---- beds, one for each layout; the arm with its foot and its bed
  await rest();
  const upright = () => S.size[0] < S.size[1], right = (az) => V(-Math.sin(rad(az)), Math.cos(rad(az)), 0), R0 = right(BOTH.az), beds = {}, bedAt = (g, at, deg) => { g.position.copy(at); g.rotation.z = rad(deg); scene.add(g); return g; };
  beds.pair = bedAt(printBed([306, 184, 11], floor, shade), V(), BOTH.az + 90); beds.print = bedAt(printBed([404 + 2 * FREE, 184, 11], floor, shade), R0.clone().multiplyScalar(FREE), BOTH.az + 90);
  const small = printBed([184, 170, 11], floor, shade), small2 = small.clone(); beds.tall = new Group().add(bedAt(small, R0.clone().multiplyScalar(-150), BOTH.az + 90), bedAt(small2, R0.clone().multiplyScalar(150), BOTH.az + 90)); scene.add(beds.tall);
  await rest(); const arm = buildArm(model), PLACE = V(...head.place), robot = new Group(), pool = { value: new Vector4() };
  { const table = new Mesh(new PlaneGeometry(7000, 7000), under(new MeshStandardMaterial({ color: 0x1f2023, roughness: 0.8 }), floor, shade, (s) => { s.uniforms.uPool = pool; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec4 uPool;').replace('#include <opaque_fragment>', 'vec2 d = vP.xy - uPool.xy, e = vec2(cos(uPool.w), sin(uPool.w)), off = vec2(dot(d, e), d.y * e.x - d.x * e.y); outgoingLight *= smoothstep(1., .25, length(off / vec2(off.x > 0. ? 470. : 1100., uPool.z))); // a round pool of light: the table ends in the dark, not at the edge of the picture\n#include <opaque_fragment>'); })), metal = new MeshStandardMaterial({ color: 0x4a4c51, roughness: 0.46, metalness: 0.4 }), foot = new Mesh(new RoundedBoxGeometry(470, 430, 10, 4, 1.6), metal), steel = new MeshStandardMaterial({ color: 0xb9bcc2, roughness: 0.3, metalness: 0.9 }), nut = new CylinderGeometry(9, 9, 9, 6);
    table.position.z = -12.4; foot.position.set(-60, 0, -7.2); foot.receiveShadow = foot.castShadow = true; for (const x of [-1, 1]) for (const y of [-1, 1]) { const c = new Mesh(nut, steel); c.rotation.x = Math.PI / 2; c.position.set(-60 + x * 209, y * 189, 1.8); c.castShadow = c.receiveShadow = true; robot.add(c); }
    table.material.customProgramCacheKey = () => 'curved-table';
    const bed = printBed([306, 230, 11], floor, shade); bed.position.copy(PLACE); bed.rotation.z = Math.PI / 2; robot.add(table, foot, bed, arm.root); scene.add(robot); }

  await rest();
  // ---- the head: the pellet extruder of the arm, once more for each part of the side-by-side view
  arm.root.traverse((o) => {
    if (!o.isMesh) return; if (HIDDEN.has(o.name)) o.visible = false; const own = (f) => { const m = o.material.clone(); m.onBeforeCompile = o.material.onBeforeCompile; f(m); o.material = m; };
    if (['melt', 'screw_pellets', 'pellet_core', 'pellets'].includes(o.name)) own((m) => { m.color.set(0xeab645); m.emissive.set(0xeab645); m.emissiveIntensity = 0.16; m.metalness = 0; }); // the pellets and the melt have the color of the bead
    if (['nozzle', 'heater', 'barrel'].includes(o.name)) own((m) => { m.color.set(o.name === 'nozzle' ? 0xc9ccd2 : 0xa4a7ad); m.metalness = o.name === 'nozzle' ? 0.55 : 0.5; m.roughness = 0.34; });
  });
  const heads = YAW.map(() => { const g = arm.tool.clone(); g.position.set(0, 0, 0); g.quaternion.identity(); const o = new Group().add(g); scene.add(o); return o; });

  scene.traverse((o) => { if (o.isMesh && !o.isInstancedMesh && o.castShadow) o.layers.enable(1); }); // what the shadow outline shows

  // ---- state
  const now = { f: F1, place: 'pair', close: 0, shot: 'close', out: 1, cut: 0, turn: 0 }, lean = { deg: 0, foot: V(), top: V(), side: V() }, at = [V(), V()], tip = [V(), V()], Q = new Quaternion(), QZ = new Quaternion(), A = V(), cams = [0, 1].map(() => new PerspectiveCamera(20, 1, 40, 6000)); cams.forEach((c) => c.up.copy(UP)); let panes = [];
  const mix3 = (c, i, w, out) => out.set(lerp(c[0][i], c[0][i + 1], w), lerp(c[1][i], c[1][i + 1], w), lerp(c[2][i], c[2][i + 1], w));
  function sample(p, u) { const i = Math.min(p.n - 2, below(p.u, u)); return [i, clamp((u - p.u[i]) / (p.u[i + 1] - p.u[i] || 1))]; }
  function grow(k, u) { // bead k up to lap u
    const p = P[k], [i, w] = sample(p, u), un = beads[k].material.userData.u, { rings, m } = beads[k].geometry.userData, a = lerp(p.s[i], p.s[i + 1], w); mix3(p.C, i, w, un.uFront.value); un.uFront.value.z += lerp(p.drop[i], p.drop[i + 1], w); un.uS.value = u >= p.last - 1e-4 ? 1e6 : a; un.uU.value = u;
    beads[k].geometry.setDrawRange(0, Math.min(rings.length - 1, below(rings, i) + 1) * m * 6); mix3(p.X, i, w, tip[k]); return [i, w];
  }
  function hold(k, u, [i, w], out) { // the head of the side-by-side view on its bead: leaning outward by its tilt, or on its way out
    const th = head.start + 2 * Math.PI * u, g = heads[k]; Q.setFromAxisAngle(A.set(-Math.sin(th), Math.cos(th), 0), lerp(P[k].tilt[i], P[k].tilt[i + 1], w)); g.quaternion.copy(Q).multiply(QZ.setFromAxisAngle(UP, YAW[k])); g.position.copy(tip[k]).add(at[k]); g.position.z += 420 * out;
  }
  function show(next) {
    if ('f' in next) now.c = undefined; Object.assign(now, next); const { f, place, close, out } = now, [w, h] = S.size, tallPic = upright(), W = tallPic ? TALL : WIDE, more = Math.max(1, (W.least * h) / (w || 1)), bot = place === 'robot', u = [f, now.c ?? lapC(f)], gap = bot ? 0 : W[place].gap, far = bot ? 0.7 * clamp((3.6 - (3 * h * renderer.getPixelRatio()) / W.robot.tall / more) / 2) : 0; // pixels for one bead
    at[0].copy(R0).multiplyScalar(-gap / 2); at[1].copy(bot ? PLACE : R0).multiplyScalar(bot ? 1 : gap / 2); beads[0].visible = !bot; beads[1].visible = true; robot.visible = bot; beds.tall.visible = !bot && tallPic; beds.pair.visible = !bot && !tallPic && place === 'pair'; beds.print.visible = !bot && !tallPic && place === 'print';
    P.forEach((p, k) => { const s = grow(k, u[k]), q = floor.uniform.value[k]; beads[k].position.copy(at[k]); Object.assign(q, { x: at[k].x, y: at[k].y, z: level(levels[k], u[k]), w: bot && !k ? -1 : 8 * k }); beads[k].material.userData.u.uFresh.value = 0.28 * (1 - soft(out * 2.5)); beads[k].material.userData.u.uFar.value = far; cuts[k].faces.visible = now.cut > 0; Object.assign(beads[k].material.userData.u.uCut.value, { z: Math.PI * now.cut, w: CUT.dim * soft(now.cut * 1.7) }); heads[k].visible = place === 'print' && out < 1; if (heads[k].visible) hold(k, u[k], s, out ** 2 * (1.6 - 0.6 * out)); if (bot && k) arm.pose(P[1].q.map((c) => lerp(c[s[0]], c[s[0] + 1], s[1]))); if (k) lean.deg = (lerp(p.tilt[s[0]], p.tilt[s[0] + 1], s[1]) * 180) / Math.PI; });
    const z = soft(close); lean.foot.copy(tip[1]); lean.top.copy(tip[1]); lean.top.z += lerp(...PLUMB, z); lean.side.copy(R0).multiplyScalar(lerp(...BESIDE, z)); lean.side.z = rimAt(u[1]) - lerp(BELOW, W.step.below, z);
    // cameras: one picture of both parts, or two half pictures that begin as the halves of the one
    const base = bot ? W.robot : W[place], shot = W[now.shot], sq = soft(now.turn), near = sq > 0 ? Object.fromEntries(Object.keys(W.cut).map((k) => [k, lerp(shot[k], W.cut[k], sq)])) : shot, m = (k) => lerp(base[k] ?? 0, near[k] ?? 0, z), tall = more * base.tall * (near.tall / base.tall) ** z, dist = m('dist'), az = lerp(base.az, near.az, soft((close - 0.35) / 0.65)), /* it turns when the bed is out of the picture: until then the front edges of both halves stay in line */ el = rad(m('el')), r = right(az);
    const pane = (i, rect, shift) => { const c = cams[i], [, , pw, ph] = rect, t = V(); if (bot) t.fromArray(base.at); else if (tallPic) t.copy(at[i]); else t.copy(at[i]).multiplyScalar(z); if (!bot) { t.addScaledVector(r, m('side')); t.z = m('up'); }
      c.position.set(Math.cos(el) * Math.cos(rad(az)), Math.cos(el) * Math.sin(rad(az)), Math.sin(el)).multiplyScalar(dist).add(t); c.fov = (2 * Math.atan(tall / 2 / dist) * 180) / Math.PI; c.aspect = pw / ph; if (shift) c.setViewOffset(pw, ph, shift * pw, 0, pw, ph); else c.clearViewOffset(); c.updateProjectionMatrix(); c.lookAt(t); c.updateMatrixWorld(); return { camera: c, rect }; };
    if (bot) panes = [pane(0, [0, 0, w, h])]; else if (tallPic) { const g = 0.028 * w * sq * soft((close - 0.55) / 0.4), /* at the cut both pictures are full of gold: a dark line keeps them apart */ h2 = (h - g) / 2; panes = [pane(0, [0, h - h2, w, h2]), pane(1, [0, 0, w, h2])]; } else if (z <= 0) panes = [pane(0, [0, 0, w, h])]; else { const g = (20 / 1920) * w * soft((close - 0.55) / 0.4), /* the gap between the halves opens when the bed has left the picture */ w2 = (w - g) / 2; panes = [pane(0, [0, 0, w2, h], -(1 - z) / 2), pane(1, [w - w2, 0, w2, h], (1 - z) / 2)]; }
    if (bot) pool.value.set(base.at[0], base.at[1], (tall * w) / h / 2, rad(base.az));
    shine(bot ? V(500, 0, 350) : V(0, 0, 140), bot ? 900 : tallPic ? 340 : 310, bot ? base.az : undefined);
  }
  /** height of the highest point of the curved layer that is being printed, without the steps from lap to lap */
  const highest = Array.from({ length: Math.ceil(C1) + 1 }, () => 0); P[1].u.forEach((x, i) => { const k = Math.floor(x); highest[k] = Math.max(highest[k], P[1].X[2][i]); }); const rimAt = (x) => { const i = clamp(x - 0.5, 1, highest.length - 2.001), k = Math.floor(i); return lerp(highest[k], highest[k + 1], i - k); };
  /** picture point of a point of part k: [x, y] in css px from the upper left */
  const spot = (v, k) => { const q = panes[Math.min(k, panes.length - 1)], [x, y, w, h] = q.rect, p = A.copy(v).add(at[k]).project(q.camera); return [x + ((p.x + 1) / 2) * w, S.size[1] - y - ((p.y + 1) / 2) * h]; };
  function render() {
    const dark = now.place === 'robot' || (now.place === 'print' && now.out < 1); shade.uShadeOn.value = dark ? 1 : 0;
    if (dark) { scene.overrideMaterial = white; renderer.setRenderTarget(mask); renderer.render(scene, eye); renderer.setRenderTarget(null); scene.overrideMaterial = null; }
    renderer.shadowMap.needsUpdate = dark; renderer.setScissorTest(true);
    const alone = panes.length > 1 && now.turn > 0 && now.close > 0.55; // at the cut each picture shows its own part: in a very wide window the other one would stand at its edge
    panes.forEach(({ camera, rect }, i) => { if (alone) beads.forEach((b, k) => { b.visible = k === i; }); renderer.setViewport(...rect); renderer.setScissor(...rect); renderer.render(scene, camera); }); if (alone) beads.forEach((b) => { b.visible = true; }); renderer.setScissorTest(false);
  }
  S.redraw = render;
  return {
    WIDE, TALL, /* the home card is filmed with other distances */ S, P, F1, C1, lapC, now, heads, arm, tip, show, render, spot, scene, beads, zero: V(), /** the nozzle of the curved print: angle from vertical, a vertical line at its tip, a place beside the part */ lean, /** the two measured steps: middle of both beads, a point of the blue line below them, mm to the side */ steps, cuts, loop: head.loop && V(...head.loop), layers: P.map((p) => p.laps),
    resize(w, h) { S.resize(w, h); show({}); }, get upright() { return upright(); }, get panes() { return panes; },
    async warm() { const keep = { ...now }; show({ place: 'print', f: 20, out: 0 }); await S.prepare([[scene, scene, null, { eye: cams[0] }]]); show(keep); },
    dispose() { map.dispose(); mask.dispose(); S.dispose(); },
  };
}
