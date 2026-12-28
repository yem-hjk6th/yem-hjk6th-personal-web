// The cell: robot on its rail, print table, the chair growing in layers, camera. World: mm, z up, rail along y, nozzle positions as in the program.
import { BoxGeometry, Group, HemisphereLight, Mesh, MeshStandardMaterial, PlaneGeometry, Vector2, Vector3 } from 'three';
import { openStage } from '../printcell/stage.js';
import { createContact } from '../printcell/contact.js';
import { clamp, lerp, smooth } from '../printcell/pack.js';
import { BAND, BEAD, TABLE, beadGeometry, beadMaterial, frontMesh, lines, onPath, readPrint, shadowSheet, shareGeometry } from './print.js';
import { HOME, LIMITS, buildRobot, solve } from './robot.js';
import { inSlices, rest } from '../slices.js';

const PIN = 64; // length of the needles that show how the wall leans, mm
const GRID = 'float gridLine(vec2 p, float w) { vec2 f = abs(fract(p - .5) - .5), d = fwidth(p); vec2 g = 1. - smoothstep(vec2(0.), d * w + 1e-5, f); return max(g.x, g.y) * (1. - smoothstep(.25, .6, max(d.x, d.y))); }';
const patch = (m, key, frag, glow = '', out = '') => { m.customProgramCacheKey = () => `rail ${key}`; m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = (modelMatrix * vec4(position, 1.)).xyz;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vP; ${frag}`).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${glow}`).replace('#include <opaque_fragment>', `${out}\n#include <opaque_fragment>`); }; return m; };

export async function createRail(canvas, quality, cellPack, pathPack) {
  const stage = await openStage(canvas, quality), { scene, camera } = stage, C = readPrint(pathPack), robot = await rest().then(() => buildRobot(cellPack)), uniforms = { uS: { value: 0 }, uTop: { value: 0 }, uGlow: { value: 1 }, uOff: { value: 5 }, uPx: { value: new Vector2(1, 1) }, uTip: { value: new Vector3() } };
  camera.near = 40; camera.far = 26000; scene.add(robot.cell, new HemisphereLight(0x000000, 0x8f97a8, 0.7));

  // table top with a 100 / 500 mm grid; dark floor whose light fades out
  const top = new Mesh(new BoxGeometry(1258, 2484, 40), patch(new MeshStandardMaterial({ color: 0x2a2b30, roughness: 0.78, metalness: 0.05 }), 'table', GRID, 'totalEmissiveRadiance += vec3(.085, .088, .095) * (gridLine(vP.xy / 500., 1.1) * .55 + gridLine(vP.xy / 100., 1.) * .3) * step(598., vP.z);')); top.position.set(2035, 1891, TABLE - 20); top.castShadow = top.receiveShadow = true; scene.add(top);
  const floor = new Mesh(new PlaneGeometry(30000, 30000), patch(new MeshStandardMaterial({ color: 0x232427, roughness: 0.9 }), 'floor', '', '', 'outgoingLight *= 1. - smoothstep(700., 4300., length((vP.xy - vec2(1150., 1800.)) * vec2(1., .86)));')); floor.receiveShadow = true; scene.add(floor);
  const contact = createContact(stage.renderer, { at: [1300, 1500, 0], size: [5200, 6400], reach: 130, soft: 90, dark: 0.85, px: 768 }); contact.add(robot.cell); scene.add(contact.film); // darker floor around rail, feet and table legs

  // the print: one bead, drawn up to the nozzle; the group turns the finished chair upright
  const geo = await inSlices(beadGeometry(C)), gold = beadMaterial(uniforms), chair = new Group(), bead = new Mesh(geo, gold), topGeo = shareGeometry(geo), topBead = new Mesh(topGeo, gold), sheet = shadowSheet(C), front = frontMesh(C, geo, gold); bead.frustumCulled = topBead.frustumCulled = false; bead.receiveShadow = topBead.receiveShadow = topBead.castShadow = true; bead.renderOrder = topBead.renderOrder = -1; gold.shadowSide = 2; chair.add(bead, topBead, sheet, front); scene.add(chair);
  const ahead = lines(1300, uniforms, { width: 1.5 }), needles = lines(C.K, uniforms, { fade: 0.25, width: 1.5, dim: 0 }); scene.add(ahead, needles);

  const q = new Float64Array(6), q1 = new Float64Array(6), p5 = [0, 0, 0, 0, 0], S = { v: 0, node: 0, layer: -1, pins: 0, tip: new Vector3(), q, view: 'whole', park: 0, up: 0, lean: 0, hot: 0 }, end = C.N - 1;
  function newLayer(n) { // way ahead in this layer, needles along its wall
    S.layer = n; const a = C.start[n], b = C.start[n + 1] - 1, z = C.zOf(n) + 0.8, list = []; for (let i = a; i < b; i++) list.push([[C.px[i], C.py[i], z], [C.px[i + 1], C.py[i + 1], z], C.s[i + 1], 0.95]); ahead.put(list);
    const pins = []; if (n > 1) for (let i = a; i <= b; i++) { let o = 0; for (let j = -3; j <= 3; j++) o += C.off[clamp(i + j, a, b)] / 7; const l = Math.hypot(o, BEAD.h), k = smooth((Math.atan(Math.abs(o) / BEAD.h) - 0.16) / 0.2); if (k > 0.01) pins.push([[C.px[i], C.py[i], z], [C.px[i] + (C.nx[i] * o * PIN) / l, C.py[i] + (C.ny[i] * o * PIN) / l, z + (BEAD.h * PIN) / l], C.s[i], k]); } needles.put(pins); S.pins = pins.length;
  }
  /** v: bead printed so far, mm. park 0 .. 1: after the last layer, 100 mm up, then to the pose in which the program ends */
  function set(v, park = 0) {
    v = clamp(v, 0, C.length); onPath(C, v, p5); const [x, y, z, i, u] = p5, n = C.layerOf(i); S.v = v; S.node = i; S.park = park; S.tip.set(x, y, z + 100 * smooth(park / 0.16)); uniforms.uTip.value.set(x, y, z); solve(S.tip.x, S.tip.y, S.tip.z, q);
    if (park > 0.16) { const e = smooth((park - 0.16) / 0.84); q1.set(q); for (let j = 0; j < 6; j++) q[j] = lerp(q1[j], HOME[j], e); } robot.pose(q); robot.cell.updateMatrixWorld(true); robot.hose.update();
    if (n !== S.layer) newLayer(n); uniforms.uS.value = v; uniforms.uTop.value = C.zOf(v >= C.length ? C.L - 1 : n); front.shape(i, u, v); front.visible = v < C.length; S.lean = C.lean(i);
  }
  // the chair is printed on its side; turned by 90 degrees about y it stands on its long flat side. foot: as printed the wall stands on the lines of the first layer; the upright chair is shown without them
  const mid = [1950, 1740, 900], foot = C.zOf(1) - TABLE, hull = []; for (let n = 1; n < C.L; n += 6) for (let i = C.start[n]; i < C.start[n + 1]; i += 2) hull.push([C.px[i] - mid[0], C.zOf(n) - mid[2]]);
  function upright(e, spin = 0) {
    S.up = e; const a = smooth(e) * (Math.PI / 2), s = Math.sin(a), c = Math.cos(a); let low = 0; for (const [x, z] of hull) low = Math.min(low, -s * x + c * z); const h = TABLE - low + BEAD.w / 2 * s + 90 * Math.sin(Math.PI * smooth(e)) + foot * (1 - smooth(e));
    chair.matrixAutoUpdate = false; const ct = Math.cos(spin), st = Math.sin(spin), m = [ct * c, -st, ct * s, 0, st * c, ct, st * s, 0, -s, 0, c, 0]; const [mx, my, mz] = mid, tx = mx + 60 * s, ty = my, off = [tx - (m[0] * mx + m[1] * my + m[2] * mz), ty - (m[4] * mx + m[5] * my + m[6] * mz), h - (m[8] * mx + m[10] * mz)];
    if (e <= 0) chair.matrix.identity(); else chair.matrix.set(m[0], m[1], m[2], off[0], m[4], m[5], m[6], off[1], m[8], m[9], m[10], off[2], 0, 0, 0, 1); chair.matrixWorldNeedsUpdate = true;
  }

  const views = {
    whole: { target: new Vector3(1080, 1820, 965), az: -0.66, el: 0.2, dist: 7700, fov: 27, fit: 1.5, reach: 2700 },
    side: { target: new Vector3(1300, 1800, 1120), az: -0.78, el: 0.46, dist: 7200, fov: 27, fit: 1.5, reach: 2700 },
    nozzle: { target: new Vector3(), az: -0.92, el: 0.17, dist: 860, fov: 26, fit: 1.1, reach: 460 },
    top: { target: new Vector3(1900, 1740, 800), az: 0, el: 1.12, dist: 3900, fov: 27, fit: 1.25, reach: 1300 },
    piece: { target: new Vector3(1960, 1740, 1000), az: -0.78, el: 0.2, dist: 3900, fov: 27, fit: 1.25, reach: 1200 },
  };
  let time = 0, reach = views.whole.reach, close = 0; const eye = new Vector3().copy(views.whole.target), aim = new Vector3();
  function detail() { // the last layers cast their own shadow, those below through the sheet
    const { far, near } = geo.userData, fine = quality.sharp && (S.view === 'nozzle' || close > 0.15) ? near : far, full = S.v >= C.length, to = full ? end : S.node, band = Math.max(0, Math.floor(((full ? C.L - 1 : S.layer) - 1) / BAND) - 1), mid = band ? C.start[1 + band * BAND] : C.start[1], from = Math.round(C.start[1] * smooth(S.up / 0.12)); // the lines beside the wall run off when the chair is lifted
    if (geo.index !== far.index) geo.setIndex(far.index); if (topGeo.index !== fine.index) topGeo.setIndex(fine.index); geo.setDrawRange(from * far.per, Math.max(0, Math.min(mid, to) - from) * far.per); topGeo.setDrawRange(mid * fine.per, Math.max(0, to - mid) * fine.per); sheet.upTo(band);
  }
  return {
    stage, C, S, robot, views, set, upright, uniforms, chair, solve, LIMITS, needles, ahead,
    setView(name, seconds = 1.8) { if (name === S.view) return; S.view = name; stage.leave(seconds); stage.user.az = stage.user.el = 0; stage.user.zoom = 1; },
    frame(dt, { drift = 1, jump = false, spin = 0 } = {}) {
      time += dt; const v = views[S.view], n = views.nozzle, k = (r) => (jump ? 1 : 1 - Math.exp(-dt * r)), [W, H] = stage.size, d = stage.renderer.getPixelRatio(); if (S.up > 0) upright(S.up, spin); detail();
      aim.set(S.tip.x, S.tip.y, S.tip.z + 22); if (jump || S.view !== 'nozzle') n.target.copy(aim); else n.target.lerp(aim, k(2.4));
      close += ((S.view === 'nozzle' ? 1 : 0) - close) * k(2.5); uniforms.uPx.value.set((W * d) / 2, (H * d) / 2); ahead.u.uW.value = (S.view === 'nozzle' ? 1.5 : 1.15) * d; needles.u.uW.value = 1.3 * d; needles.u.uA.value = smooth(close * 1.4 - 0.4) * (S.park > 0 ? 0 : 1); S.hot += ((S.v < C.length && S.up <= 0 && S.park <= 0.1 ? 1 : 0) - S.hot) * k(7); ahead.u.uA.value = S.hot; ahead.visible = S.v < C.length && S.hot > 0.01; needles.visible = needles.u.uA.value > 0.01; uniforms.uGlow.value = 0.55 * S.hot;
      eye.lerp(v.target, k(3)); reach += (v.reach - reach) * k(3); uniforms.uOff.value = 3 + (8 * reach) / 2048; stage.light(eye, reach); stage.look({ ...v, az: v.az + 0.11 * Math.sin(time * 0.13) * drift * (S.view === 'top' ? 0.5 : 1) }, dt); scene.updateMatrixWorld(); contact.update(); stage.render();
    },
    async warm() { stage.look(views[S.view], 1); stage.light(views[S.view].target, views[S.view].reach); await stage.prepare([[scene], ...contact.looks]); },
    dispose() { contact.dispose(); stage.dispose(); },
  };
}
