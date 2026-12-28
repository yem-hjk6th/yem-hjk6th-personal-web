// The clay column on its board: bead, nozzle, camera; core, growth and case are made when they are first needed. World: mm, axis of the column at 0.
import { BoxGeometry, DirectionalLight, DoubleSide, Group, LatheGeometry, Matrix4, Mesh, MeshStandardMaterial, PlaneGeometry, Quaternion, Vector2, Vector3 } from 'three';
import { openStage } from '../printcell/stage.js';
import { inSlices, rest } from '../slices.js';
import { clamp, lerp, smooth } from '../printcell/pack.js';
import { beadGeometry, cavity, clayMaterial, depthOnly, frontMesh, grain, noise3, onPath, readColumn } from './bead.js';
import { createCase, createGrowth, GROWN, SHOT, TOP } from './growth.js';

const FAR = 2380, NEAR = 285; // mm from the camera to the piece in its case, and to the bay of the photograph
const lathe = (pts) => { const g = new LatheGeometry(pts.map(([r, z]) => new Vector2(r, z)), 72); g.rotateX(Math.PI / 2); return g; };
export async function createColumn(canvas, quality, pack) {
  const stage = await openStage(canvas, quality), { scene } = stage, C = readColumn(pack), tex = grain(), noise = await inSlices(noise3()), uniforms = { uS: { value: 0 }, uDry: { value: 0 }, uGrow: { value: 0 }, uCore: { value: 0 }, uHair: { value: 1 }, uNoise: { value: noise } };
  const geo = await inSlices(beadGeometry(C)), relief = await inSlices(cavity(C, geo)), clay = clayMaterial(uniforms, tex, GROWN), bead = new Mesh(geo, clay); { const a = geo.attributes.aC.array; for (let v = 1; v < a.length; v += 4) a[v] = 255; }
  bead.frustumCulled = false; bead.castShadow = bead.receiveShadow = true; const front = frontMesh(C, clay, geo), veil = new Mesh(geo, depthOnly(uniforms)); veil.frustumCulled = false; veil.renderOrder = -1; scene.add(veil, bead, front); // veil: depth first, so that clay behind clay is not shaded

  await rest();
  // board with a 10 / 50 mm grid on a dark table; the light pool fades to the page's black
  const plate = new Mesh(new BoxGeometry(350, 350, 14), new MeshStandardMaterial({ color: 0x26272b, roughness: 0.8, metalness: 0.05, dithering: true })); plate.position.z = -7; plate.receiveShadow = true; scene.add(plate); plate.material.customProgramCacheKey = () => 'column board';
  plate.material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vMm;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMm = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vMm; uniform float uDry;
      float gridLine(vec2 p, float w) { vec2 f = abs(fract(p - .5) - .5), d = fwidth(p); vec2 g = 1. - smoothstep(vec2(0.), d * w + 1e-5, f); return max(g.x, g.y) * (1. - smoothstep(.25, .6, max(d.x, d.y))); }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(.085, .088, .095) * (1. - uDry) * (gridLine(vMm.xy / 50., 1.1) * .45 + gridLine(vMm.xy / 10., 1.) * .2) * step(6.9, vMm.z);');
  };
  const table = new Mesh(new PlaneGeometry(5000, 5000), new MeshStandardMaterial({ color: 0x1b1c1e, roughness: 0.85, metalness: 0, dithering: true })); table.position.z = -15; table.receiveShadow = true; scene.add(table); table.material.customProgramCacheKey = () => 'column table';
  table.material.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position.xy;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vP;').replace('#include <opaque_fragment>', 'outgoingLight *= smoothstep(500., 70., length(vP));\n#include <opaque_fragment>'); };

  // clay nozzle (shape: the one of the clay-bench figure); z = 0 is its opening
  const steel = new MeshStandardMaterial({ color: 0xc4c7ce, metalness: 0.55, roughness: 0.34, side: DoubleSide }), dark = new MeshStandardMaterial({ color: 0x4b4e55, metalness: 0.4, roughness: 0.46, side: DoubleSide, transparent: true }), tool = new Group();
  tool.add(new Mesh(lathe([[3.8, 0.02], [5.25, 0.02], [5.6, 0.35], [5.65, 3.2], [5.8, 3.5], [6.35, 3.7], [6.6, 4.1], [11.6, 32], [11.8, 32.4], [11.2, 32.7], [11.1, 34.3], [11.9, 34.6], [12.2, 35.1], [12.3, 38]]), steel), new Mesh(lathe([[12, 38], [16.4, 38], [17, 38.6], [17, 42.4], [16.5, 42.8], [16.5, 43.6], [17, 44], [17, 52.4], [16.4, 53], [12, 53]]), steel), new Mesh(lathe([[14, 53], [20.8, 53], [21.6, 53.8], [21.6, 230]]), dark)); tool.children[0].castShadow = true; scene.add(tool);
  dark.customProgramCacheKey = () => 'column tool'; dark.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vUp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvUp = position.z;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vUp;').replace('#include <opaque_fragment>', 'diffuseColor.a *= 1. - smoothstep(110., 215., vUp);\n#include <opaque_fragment>'); };

  const [key, rim] = scene.children.filter((o) => o instanceof DirectionalLight), KEY = new Vector3(Math.cos(0.02), Math.sin(0.02), 0.92).normalize(), up = new Vector3(0, 0, 1), toKey = new Vector3(); key.shadow.normalBias = 0.35; scene.environmentIntensity = 0.72;
  const lamp = new DirectionalLight(0xfff6ea, 0); lamp.position.set(Math.cos(-1.5) * 900, Math.sin(-1.5) * 900, 1500); scene.add(lamp); // light of the display case, from above the viewer
  const S = { v: 0, layer: 0, node: 0, tip: new Vector3(), park: 0, view: 'whole', show: 0, grow: 0, sharp: !quality.light }, tip = new Vector3(); // sharp: all sides of the bead also from a distance
  const views = { whole: { target: new Vector3(0, 0, 316), az0: -1.12, el: 0.2, dist: 1790, fov: 26, fit: 1.05, reach: 470 }, nozzle: { target: new Vector3(), az0: -1.12, el: 0.46, dist: 318, fov: 28, fit: 1.2, reach: 170 }, piece: { target: new Vector3(0, 0, 446), az0: SHOT.az, el: 0.1, dist: FAR, fov: 26, fit: 1.02, far: 1.02, reach: 700 },
    photo: { at: new Vector3(0, 0, SHOT.z), az0: SHOT.az, el: 0, low: 0, aim: SHOT.dist, pos: new Vector3(), quat: new Quaternion(), fov: 18, reach: 330 } }; // photo: the camera of the exhibition photograph; the lens follows its size on the page
  for (const v of Object.values(views)) v.az = v.az0;
  const tip2 = new Vector3(), M = new Matrix4(), ROLL = new Quaternion().setFromAxisAngle(up, SHOT.roll); // the camera looks along its own z
  let late = null, low = 0, last = 0, time = 0, spin = 0, close = 0, extra = 0, near = 0, soft = 0; const wrap = (a) => a - Math.round(a / (2 * Math.PI)) * 2 * Math.PI;
  const growth = createGrowth(C, geo, relief, uniforms), join = (g) => { const box = createCase(uniforms); box.rotation.z = views.piece.az0 + Math.PI / 2; g.group.visible = box.visible = false; scene.add(g.group, box); return (late = { ...g, box }); };
  const ensure = () => { if (late) return late; let r; do r = growth.next(); while (!r.done); return join(r.value); }; // asked for before the slices are through: the rest at once
  function set(v) { // length of path laid, mm
    v = clamp(v, 0, C.length - 1e-3); const [x, y, z, i] = onPath(C, v); low = S.view === 'nozzle' && close > 0.98 ? C.start[Math.max(0, C.layerOf(i) - 44)] : 0; last = front.shape(v); // close view: the lower layers are out of the picture
    S.v = v; S.node = i; S.layer = C.layerOf(i); S.tip.set(x, y, z); uniforms.uS.value = v; detail(false);
  }
  function detail(far) { const { index, per } = geo.userData[far ? 'far' : 'full']; if (geo.index !== index) geo.setIndex(index); geo.setDrawRange(low * per, Math.max(0, last - low) * per); }
  return {
    stage, C, S, views, uniforms, bead, front, veil, tool, ensure, set, relief, SHOT,
    get near() { return near; },
    /** where a point of the piece's right outline stands in the stage: distance from the axis and height in mm */
    edge(r, z, w, h) { const c = stage.camera, a = Math.atan2(c.position.y, c.position.x) + Math.PI / 2; tip2.set(Math.cos(a) * r, Math.sin(a) * r, z).project(c); return [(tip2.x + 1) * w / 2, (1 - tip2.y) * h / 2]; },
    get turn() { return Math.atan2(stage.camera.position.y, stage.camera.position.x); },
    setView(name, seconds = 1.6) { if (name === S.view) return; const n = views.nozzle, w = views.whole; if (S.view === 'nozzle' && name === 'whole') extra = wrap(n.az - w.az0); if (name === 'nozzle') { n.az = wrap(views[S.view].az); n.target.copy(S.tip); } // the camera moves straight back and in; it turns while it follows
      S.view = name; stage.leave(seconds); stage.user.az = stage.user.el = 0; stage.user.zoom = 1; },
    /** park: 0 nozzle on the path .. 1 lifted out of the picture; show: 0 .. 1 core and case in place; grow 0 .. 1; to: 0 the whole piece in its case .. 1 near, at the photographed bay */
    frame(dt, { park = 0, show = 0, grow = 0, to = 0, drift = 1, follow = 1 } = {}) {
      time += dt; const e = smooth(park); tool.visible = park < 0.995; tool.position.set(S.tip.x * (1 - 0.3 * e), S.tip.y * (1 - 0.3 * e), S.tip.z + 420 * e * e); front.visible = S.node < C.N - 2;
      if (show > 0) ensure(); uniforms.uDry.value = smooth(show * 1.6); uniforms.uGrow.value = 1 - (1 - grow) ** 1.7; uniforms.uCore.value = lerp(596, TOP + 6, smooth(show / 0.62));
      lamp.intensity = 1.5 * smooth(show); if (late) { late.group.visible = show > 0; late.core.visible = show > 0.001; late.skin.visible = late.hair.visible = grow > 0.002; late.box.visible = show > 0.35; late.box.position.z = 900 * (1 - smooth((show - 0.35) / 0.65)) ** 2; }
      const n = views.nozzle, at = Math.atan2(S.tip.y, S.tip.x), k = 1 - Math.exp(-dt * 1.6 * follow); const da = wrap(at + 0.42 - n.az); if (follow > 50) n.az += da; else n.az += da * k;
      tip.set(S.tip.x * 0.8, S.tip.y * 0.8, S.tip.z - 14); if (follow > 50) n.target.copy(tip); else n.target.lerp(tip, 1 - Math.exp(-dt * 2.6));
      if (follow > 50) extra = 0; else if (!stage.blending) extra *= Math.exp(-dt * 0.55); views.whole.az = views.whole.az0 + extra + 0.16 * Math.sin(time * 0.12) * drift; views.piece.az = views.piece.az0 + 0.2 * Math.sin(time * 0.1) * drift * (1 - near);
      plate.rotation.z = (views.piece.az0 + Math.PI / 2) * smooth(show * 3); plate.scale.x = plate.scale.y = 1 + 0.11 * smooth(show * 3); spin = wrap(spin + wrap((S.view === 'nozzle' ? n.az - views.whole.az0 : S.view === 'whole' ? extra : 0) - spin) * (follow > 50 ? 1 : 1 - Math.exp(-dt * 5))); // close view: the lights go round with the camera
      close += ((S.view === 'nozzle' ? 1 : 0) - close) * (follow > 50 ? 1 : 1 - Math.exp(-dt * 2.5));
      soft += ((S.view === 'photo' ? 1 : 0) - soft) * (follow > 50 ? 1 : 1 - Math.exp(-dt * 4)); scene.environmentIntensity = lerp(0.72, 1.35, soft); key.intensity = lerp(3.4, 2.2, soft); // the light in the photograph is even
      const pv = views.piece, ph = views.photo, u = stage.user; near += (to - near) * (follow > 50 ? 1 : 1 - Math.exp(-dt * 8)); pv.dist = FAR * (NEAR / FAR) ** near; pv.el = lerp(0.1, 0.24, near); pv.fit = lerp(pv.far, 1.3, near); pv.target.set(60 * near * Math.cos(SHOT.az), 60 * near * Math.sin(SHOT.az), lerp(446, 545, near)); pv.reach = lerp(700, 200, near);
      if (S.view === 'photo') { const az = SHOT.az + u.az, el = Math.max(0, u.el); ph.pos.set(Math.cos(el) * Math.cos(az), Math.cos(el) * Math.sin(az), Math.sin(el)).multiplyScalar(SHOT.dist).add(ph.at); ph.quat.setFromRotationMatrix(M.lookAt(ph.pos, ph.at, up)).multiply(ROLL); }
      const v = views[S.view], spot = v.target ?? v.at; stage.light(spot, v.reach); key.position.copy(spot).addScaledVector(toKey.copy(KEY).applyAxisAngle(up, spin - 0.62 * close), v.reach * 3); rim.intensity = lerp(3, 0.75, close); rim.position.set(-900, 1500, 900).applyAxisAngle(up, spin); scene.environmentRotation.z = spin; stage.look(v, dt); detail(!S.sharp && S.view !== 'nozzle' && S.view !== 'photo' && close < 0.02 && near < 0.1 && !stage.blending); stage.render();
    },
    /** core, growth and case, made and prepared while the print is shown */
    async prepare(stop) { const g = await inSlices(growth); if (stop?.()) return; if (!late) join(g); await stage.prepare([[late.group, scene], [late.box, scene]], stop); },
    async warm() { set(C.ends[100]); stage.look(views.whole, 1); stage.light(views.whole.target, views.whole.reach); await stage.prepare(); },
    dispose() { tex.dispose(); uniforms.uNoise.value.dispose(); stage.dispose(); },
  };
}
