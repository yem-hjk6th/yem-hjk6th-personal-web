// The unit of Section X, its layers and its casting as a scene of their own: own light, the camera of the figure. What moves when: film.js.
import { AmbientLight, DirectionalLight, DoubleSide, Group, Mesh, MeshBasicMaterial, Plane, Scene, Vector3 } from 'three';
import { clamp, lerp, smooth } from '../../printcell/pack.js';
import { aim, aside, CAST, casting, CORE_UP, corner, DIR, EXACT, H, lamp, LIE, seen, shell, SIDE_OUT, spread, T, X } from './film.js';
import { builder, clear, common, skin } from './kit.js';
import { C, F0, F1, mold, parts, PIECES, R0, R1, ring, RING, room } from './parts.js';

const GHOST = { tint: 0xaeb9c2, body: 0.17, edge: 0.42, sheen: 0.35, wide: 0.012, slope: 0.6 }, PANE = { tint: 0xaccbd0, body: 0.34, edge: 0.75, sheen: 0.6, wide: 0.012, slope: 1 };
const DENSE = { R8: 0.06, F6: 0.2, F7: 0.2, E2: 0, E3: 0, E4: 0, D7: 0, D6: 0.35, D5: 0.12, D4: 0.18, D3a: 0.1, D3b: 0.1, D2: 0.2, D1: 0.12, D9: 0.6, D10: 0.6, D13: 0.2, D15: 0.05, D17: 0.6, D18: 0.03 }; // how much of its outline a layer fills; a full board: 1
const AXIS = { R: 2, F: 2, E: 1, D: 1, G: 0, S: 0 }, SIGN = { R: 1, F: -1, E: 1, D: -1, G: -1, S: 1 }, RECT = { 2: [0, X, 0, C], 1: [0, X, 0, H], 0: [0, C, 0.27, 3.33] };

/** made a few parts at a time (`yield`), see ../../slices.js */
export function* createUnit({ sky, shadow = 2048 }) {
  const scene = new Scene(), root = new Group(), shared = common(), O = shared.uO.value; scene.add(root); scene.environment = sky; scene.environmentIntensity = 0.95;
  const key = new DirectionalLight(0xfff9f2, 3.3), rim = new DirectionalLight(0xf3efe8, 1.0), amb = new AmbientLight(0xfff4e6, 0.22); scene.add(key, key.target, rim, rim.target, amb); rim.position.set(-20, 34, 22);
  key.castShadow = true; key.shadow.mapSize.set(shadow, shadow); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02;
  const az = -62 * Math.PI / 180, el = 0.93, SUN = new Vector3(Math.cos(el) * Math.cos(az), Math.cos(el) * Math.sin(az), Math.sin(el)), V = new Vector3();
  const light = (x, y, z, r) => { V.set(x, y, z); key.target.position.copy(V); key.position.copy(V).addScaledVector(SUN, r * 2.2); const c = key.shadow.camera; if (Math.abs(c.right - r) > 1e-4) { c.left = c.bottom = -r; c.right = c.top = r; c.near = r * 0.2; c.far = r * 4.2; c.updateProjectionMatrix(); key.shadow.radius = Math.max(1.2, 0.022 / ((2 * r) / shadow)); } };

  const solid = (fn, parent, opt) => { const g = builder(); fn(g); if (!g.pos.length) return null; const o = new Mesh(g.geometry(), skin(shared, opt)); o.castShadow = o.receiveShadow = true; parent.add(o); return o; };
  const see = (fn, parent, opt, order) => { const g = builder(); fn(g); const o = new Mesh(g.geometry(), clear(opt)); o.renderOrder = order; parent.add(o); return o; };
  const fade = (o, a) => { if (!o) return; const m = o.material; o.visible = a > 0.003; if (m.uniforms) { m.uniforms.uA.value = a; return; } const t = a < 0.999; if (m.transparent !== t) { m.transparent = t; m.needsUpdate = true; } m.opacity = a; };

  // ---- the layers
  const items = {}, rows = {}; for (const p of parts) {
    const box = new Group(); root.add(box); const it = { p, box, solid: solid(p.fn, box), ghost: p.clear ? see(p.clear, box, GHOST, 6) : null, pane: p.glass ? see(p.glass, box, PANE, 5) : null, a: AXIS[p.arm], lo: 0, hi: 0 }; items[p.id] = it; if (p.arm !== 'S' && it.solid) (rows[p.arm] ??= []).push(it);
    if (it.solid) { const u = it.solid.material.userData.u; u.uAxis.value = it.a; u.uRect.value.set(...RECT[it.a]); it.solid.geometry.computeBoundingBox(); const q = it.solid.geometry.boundingBox; it.lo = q.min.getComponent(it.a); it.hi = q.max.getComponent(it.a); }
    yield;
  }
  const furniture = solid(room, root), body = see((g) => ring(g, 'plain'), root, { ...GHOST, edge: 0.55 }, 7); yield;

  // ---- the casting: the cage is the layer S1, the mold stands for S5
  const pit = new Group(), piece = {}, glass = {}; root.add(pit); for (const k of PIECES) { const m = piece[k] = solid((g) => mold(g, k), pit); m.onBeforeShadow = () => m.modelViewMatrix.scale(V.set(1, 1, m.material.opacity)); yield; } // the shadow of a side that leaves sinks as it fades
  for (const [k, b] of Object.entries({ x1: [H, H + 0.1, -T - 0.1, C + T + 0.1, 0, X + 0.02], y0: [-0.1, H + 0.1, -T - 0.1, -T, 0, X + 0.02] })) glass[k] = see((g) => g.box(['plain', ...b]), pit, { tint: 0xaeb9c2, body: 0.1, edge: 0.5, sheen: 0.4, wide: 0.012, slope: 0.4 }, 8);
  const level = new Plane(new Vector3(0, 0, -1), 0), cast = solid((g) => ring(g, 'concrete', 'cored'), root, { clip: [level], side: DoubleSide }), cap = solid((g) => { for (const q of [[0, H, -T, 0], [0, H, C, C + T], [F0, F1, 0, C], [R0, R1, 0, C]]) g.face('plain', 2, 1, 0, ...q); }, pit); cap.castShadow = false; cast.material.shadowSide = DoubleSide;
  const front = new Mesh(cast.geometry, new MeshBasicMaterial({ colorWrite: false, side: DoubleSide })); front.renderOrder = -1; cast.add(front); // while the shell gives way to the unit of the house: only its nearest faces are drawn, not what lies behind them
  const plate = solid((g) => { g.box(['dark', -2.9, H + 0.62, -T - 0.72, C + T + 0.72, -0.17, -0.031]); g.box(['dark', -2.9, -0.021, -T - 0.72, C + T + 0.72, -0.031, 0]); }, pit); // beside the mold it is as high as its floor: there the unit stands up
  yield; // the shell can take on the exact measures of the unit in the model of the house: positions and places on the panels between both
  const both = [RING, EXACT].map((q) => { const g = builder(); ring(g, 'concrete', 'cored', q); const n = g.geometry(); return ['position', 'aQ'].map((k) => n.attributes[k].array); }); let mixed = 0;
  const shape = (u) => { if (u === mixed) return; mixed = u; ['position', 'aQ'].forEach((k, j) => { const a = cast.geometry.attributes[k], [p, q] = [both[0][j], both[1][j]]; for (let i = 0; i < p.length; i++) a.array[i] = p[i] + (q[i] - p[i]) * u; a.needsUpdate = true; }); };

  // ---- hook, rope and slings
  yield; const rig = new Group(); root.add(rig); const rope = Array.from({ length: 4 }, () => solid((g) => g.rod('steel', [0, 0, 0], [0, 0, 1], 0.024), rig)), eye = rope.map(() => solid((g) => g.pipe('steel', [0, 0, -0.02], [0, 0, 0.12], 0.035, 10), rig));
  const block = solid((g) => { g.box(['dark', -0.13, 0.13, -0.2, 0.2, 0.12, 0.7]); g.lathe('steel', [0, 0, 0.5], 1, [[-0.23, 0], [-0.23, 0.17], [0.23, 0.17], [0.23, 0]], 16); g.lathe('steel', [0, 0, 0], 1, [[-0.05, 0.05], [-0.05, 0.12], [0.05, 0.12], [0.05, 0.05]], 14); for (const y of [-0.13, 0.13]) g.rod('steel', [0, y, 0.7], [0, y, 34], 0.03); }, rig);
  const Z = new Vector3(0, 0, 1), A = new Vector3(), B = new Vector3();
  function hang(c) {
    rig.visible = c.n > 0 && c.hook > 0.003; if (!rig.visible) return; block.position.set(c.hx, C / 2, c.hz); fade(block, c.hook);
    rope.forEach((r, i) => { const on = i < c.n; r.visible = eye[i].visible = on; if (!on) return; A.set(...c.ends[i]); B.copy(block.position).sub(A); r.position.copy(A); r.quaternion.setFromUnitVectors(Z, V.copy(B).normalize()); r.scale.z = B.length(); eye[i].position.copy(A); eye[i].quaternion.copy(r.quaternion); fade(r, c.hook); fade(eye[i], c.hook); });
  }

  const o = { d: {}, s: {}, g: {}, amp: {}, near: 0 }, c = {}; let tall = null;
  const place = (slim) => { if (slim === tall) return; tall = slim; O.set(...corner(slim)); root.position.copy(O); };
  /** Draws the state at time t of the film; slim: upright picture; near: { to: a near view of near.js or null = the film, from: a state that hold() gave or null, u: 0 .. 1 way between both } */
  function set(t, slim, near = null) {
    place(slim); const side = aside(slim); spread(t, slim, o); casting(t, slim, c); if (near) aim(o, near, slim); else o.near = 0; const nu = o.near;
    for (const { id } of parts) { const g = near?.to?.gold === id ? 0.85 : 0; if (g) o.amp[id] = near.to.amp ?? 2.1; o.g[id] = near?.from ? lerp(near.from.g[id], g, near.u) : g; }
    const on = t >= CAST && !near, rest = near ? 1 : c.others;
    for (const id in items) {
      const it = items[id], d = DIR[it.p.arm], l = o.d[id]; it.box.position.set(d[0] * l, d[1] * l + (side[id] ?? 0), d[2] * l + (id === 'S5' ? LIE : 0)); it.box.rotation.y = 0; const stay = id === 'S1' || id === 'S5' ? 1 : rest; it.see = seen(id, o, slim) * stay; it.box.visible = true;
      if (id !== 'S5') { fade(it.solid, it.see); if (it.ghost) fade(it.ghost, seen(id, o, slim, true) * stay); fade(it.pane, it.see); }
      if (it.solid) { const u = it.solid.material.userData.u, g = id === 'S1' && on ? 0.85 * c.gold : o.g[id]; u.uGold.value = g; u.uAmp.value = o.amp[id] ?? 2.1; }
    }
    for (const k in rows) { const r = rows[k], s = SIGN[k], order = r.filter((i) => (DENSE[i.p.id] ?? 1) > 0); for (const it of r) { const u = it.solid.material.userData.u, i = order.indexOf(it), a = i < 0 ? null : order[i + 1], b = i < 0 ? null : order[i - 1], face = (q, way) => (q ? [s * o.d[q.p.id] + (way > 0 ? q.lo : q.hi), (DENSE[q.p.id] ?? 1) * q.see] : [999 * way, 0]); u.uHi.value.set(...face(s > 0 ? a : b, 1)); u.uLo.value.set(...face(s > 0 ? b : a, -1)); } } // the next layer on either side covers a part of the sky
    fade(body, shell(o) * rest * (1 - nu)); fade(furniture, rest); const warm = lerp(lamp(t), 1, nu); shared.uLamp.value = shared.uRoom.value = warm;

    // casting
    const S1 = items.S1, pa = items.S5.see; pit.position.copy(items.S5.box.position); if (on) { const s = Math.sin(c.turn), k = Math.cos(c.turn); S1.box.rotation.y = c.turn; S1.box.position.set(c.cx - (X * k + H * s) / 2, 0, c.cz - (H * k - X * s) / 2); S1.box.visible = c.fill < 1; }
    for (const k in piece) { const m = piece[k], near2 = k === 'x1' || k === 'y0', a = !on ? 1 : k === 'core' ? c.coreA : k === 'floor' ? 1 - c.leave : c.sideA, out = on ? SIDE_OUT * c.side : 0; m.position.set(k === 'x0' ? -out : k === 'x1' ? out : 0, k === 'y0' ? -out : k === 'y1' ? out : 0, on && k === 'core' ? CORE_UP * c.core : 0); fade(m, pa * a * (near2 && on ? 1 - c.clear : 1)); if (near2) { m.castShadow = !on || c.clear < 0.001; fade(glass[k], on ? pa * c.clear : 0); } } // a near side casts its shadow only while it hides the place where the shadow falls
    fade(plate, on ? c.plate * (1 - c.leave) * pa : 0); const W = pit.position; level.constant = O.z + W.z + X * c.fill + (c.fill >= 1 ? 9 : 0); cast.visible = on && c.fill > 0.002; cap.visible = cast.visible && c.fill < 1; cap.position.z = X * c.fill; cast.material.userData.u.uWet.value = cap.material.userData.u.uWet.value = c.wet;
    if (cast.visible) { shape(c.house); cast.rotation.y = c.tip; cast.position.set(W.x - X * Math.cos(c.tip), 0, W.z + X * Math.sin(c.tip)); fade(cast, 1 - c.leave2); front.visible = c.leave2 > 0 && c.leave2 < 1; }
    if (near) c.n = 0; hang(c); rim.intensity = lerp(1.0, 1.7, c.house * (on ? 1 : 0)); amb.intensity = lerp(0.22, 0.05, on ? c.house : 0); shared.uSky.value = lerp(0.62, 1, on ? c.house : 0); return c;
  }
  /** the state on the screen, from which the way to another one starts */
  const hold = () => ({ d: { ...o.d }, s: { ...o.s }, g: { ...o.g }, near: o.near });
  /** a point on a layer (its own coordinates), in the coordinates of the house */
  const at = (id, q) => { const p = (items[id] ?? { box: root }).box.position, r = id === 'S5' ? pit.position : p; return q.map((v, i) => v + r.getComponent(i) + (r === root.position ? 0 : O.getComponent(i))); };
  return { scene, root, items, set, hold, at, state: c, light, place, key, rim, amb, shared, O, dispose() { scene.traverse((q) => { q.geometry?.dispose(); q.material?.dispose?.(); }); key.shadow.map?.dispose(); } };
}
