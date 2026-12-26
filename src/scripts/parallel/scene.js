// The corner as a 3D scene: two merged meshes, one for everything solid and one for glass (build.js), and one draw call for all layers (skin.js).
import { FramebufferTexture, Mesh, PlaneGeometry, Scene, ShaderMaterial, Vector2, Vector3 } from 'three';
import { createStage } from '../printcell/stage.js';
import { clamp, lerp, smooth } from '../printcell/pack.js';
import { GROUPS, NAMED } from './groups.js';
import { BY, buildBay, ease, LAYERS, pose, TOTAL } from './parts.js';
import { createSkin } from './skin.js';
export { GROUPS, NAMED };

const RAD = Math.PI / 180, N = LAYERS.length;
const LAMPS = /* glsl */ `
vec3 lamps(vec3 p, vec3 n) { // four soft lamps under the ceiling of each of the five floors; each lights its own floor only
  float z = p.z < 125.5 ? 86. : p.z < 295. ? 250. : p.z < 422. ? 384. : p.z < 549.5 ? 511. : 640., e = .07 * smoothstep(-13., 2., p.y) * smoothstep(-34., -8., p.x); for (int i = 0; i < 4; i++) { vec3 l = vec3(45. + 145. * float(i), 124., z) - p; float q = dot(l, l); e += max(0., dot(n, l) / sqrt(q) + .2) / 1.2 / (1. + q / 8200.); }
  float in_ = smoothstep(-75., 10., p.x) * smoothstep(-60., -8., p.y) * smoothstep(-60., 0., p.z); return vec3(1., .69, .41) * e * in_;
}`;

// camera: time, point looked at, azimuth, height angle (deg), height of the picture at that point, opening angle (deg), width over height that has to fit
export const track = (keys) => { // monotone cubic through the keys: no overshoot, no kink
  const t = keys.map((k) => k[0]), n = keys.length, d = keys[0].length - 1, H = t.slice(1).map((x, i) => x - t[i]), S = H.map((h, i) => Array.from({ length: d }, (_, c) => (keys[i + 1][c + 1] - keys[i][c + 1]) / h));
  const M = keys.map((_, i) => Array.from({ length: d }, (_, c) => { if (!i || i === n - 1) return 0; const a = S[i - 1][c], b = S[i][c]; if (a * b <= 0) return 0; const w1 = 2 * H[i] + H[i - 1], w2 = H[i] + 2 * H[i - 1]; return (w1 + w2) / (w1 / a + w2 / b); }));
  return (x, out) => { x = clamp(x, t[0], t[n - 1]); let i = 0; while (i < n - 2 && x >= t[i + 1]) i++; const h = H[i], u = (x - t[i]) / h, u2 = u * u, u3 = u2 * u; for (let c = 0; c < d; c++) out[c] = (2 * u3 - 3 * u2 + 1) * keys[i][c + 1] + (u3 - 2 * u2 + u) * h * M[i][c] + (3 * u2 - 2 * u3) * keys[i + 1][c + 1] + (u3 - u2) * h * M[i + 1][c]; return out; };
};
const FIRST = [234, -135, 895, -135, 35.264, Math.log(1830), 1.6, 0.83], LAST = [246, 66, 366, -111, 9, Math.log(1040), 14, 0.86]; // height of the picture is kept as its logarithm, so that a move closer runs evenly
export const CAM = track([ // the film: in on the ground floor while the walls around it are left out, up with the floors, then back for the walls and the roof
  [0, ...FIRST], [0.25, ...FIRST], [2.2, 240, 66, 110, -128, 27, Math.log(760), 6, 0.9], [4.4, 240, 66, 190, -127, 26, Math.log(830), 7, 0.9], [6.6, 240, 66, 330, -125.5, 25, Math.log(910), 8, 0.9], [8.6, 240, 66, 430, -124, 23, Math.log(1040), 9, 0.9], [10.5, 256, 40, 385, -123, 20, Math.log(1240), 10, 0.9], [12.4, 268, -20, 372, -124, 19, Math.log(1390), 10.5, 0.92], [14.8, 240, 66, 470, -121, 23, Math.log(1230), 12, 0.92], [16.4, 240, 66, 465, -119, 21, Math.log(1180), 13, 0.9], [TOTAL, ...LAST],
]);
const WIDE = track([[0, ...FIRST], [1.2, ...FIRST], [8.4, 236, -60, 800, -131, 32, Math.log(1760), 3, 0.8], [12.2, 236, 20, 560, -127, 27, Math.log(1450), 7, 0.88], [15, 240, 60, 470, -122, 22, Math.log(1250), 11, 0.9], [TOTAL, ...LAST]]); // the way back: everything stays in the picture, nothing is left out
/** Left out while the floors go up: 1 = the two walls. They are back just before their own step. */
const AROUND = LAYERS.map((l) => (l.group === 'facade' ? 1 : 0)), BACK = [0, 10.75], without = (T) => BACK.map((t) => t && smooth((T - 0.25) / 0.7) * (1 - smooth((T - t) / 0.6)));
const MODES = ['whole', ...Object.keys(GROUPS)];

export function createBay(canvas, quality) {
  const stage = createStage(canvas, quality), { scene, camera } = stage, bay = buildBay(), kit = createSkin({ n: N, lamps: LAMPS });
  const { u, way, put, geometry, skin, glass, depth } = kit;
  const solid = geometry(bay.solid), clear = geometry(bay.clear), add = (g, m, order) => { const o = new Mesh(g, m); o.frustumCulled = false; o.renderOrder = order; scene.add(o); return o; };
  const body = add(solid, skin(0, false), 0); body.castShadow = body.receiveShadow = true; body.customDepthMaterial = depth();
  const panes = add(clear, glass(), 2);
  const veil = add(solid, skin(1, false, { colorWrite: false, transparent: true }), 3), pale = add(solid, skin(1, false, { transparent: true, depthWrite: false }), 4); pale.receiveShadow = false; // layers that step back: depth first, so that only their outside shows

  const lights = []; scene.traverse((o) => { if (o.isDirectionalLight) lights.push(o); }); const key = lights.find((l) => l.castShadow), rim = lights.find((l) => !l.castShadow); key.shadow.bias = -0.0008; key.shadow.normalBias = 1.2; key.shadow.radius = 2; key.intensity = 3.1; rim.intensity = 2.1; rim.position.set(-1500, 500, 700);
  const K = new Array(8).fill(0), at = new Vector3(), view = { target: new Vector3(), az: 0, el: 0, dist: 0, fov: 30, fit: 1 }, p3 = {}, weight = Object.fromEntries(MODES.map((m) => [m, m === 'whole' ? 1 : 0])), V = new Vector3(), open = Object.fromEntries(Object.entries(GROUPS).map(([g, { by }]) => { const keys = Object.keys(by).sort((a, b) => Math.hypot(...by[a]) - Math.hypot(...by[b])); return [g, Object.fromEntries(keys.map((k, i) => [k, i / keys.length]))]; }));
  const part = (g, k, a) => ease(clamp(a * 1.5 - 0.5 * (1 - open[g][k]))); // the outer layers of a group set off first
  let gold = 0, goldBy = new Float32Array(N);
  const NONE = [0, 0], away = (g, l) => (g === 'stair' && (l.group === 'facade' || l.group === 'roof') ? 0 : 0.085); // what the stair does not need
  /** state: { T, apart, w: weights of the modes, gold: number of the part that is touched } */
  function layers(T, apart, w, dt, num, look = w, out = NONE) { // look: which groups are seen in full; the others step back. out: how far the parts around the stair are left out
    const own = w.whole; u.uOwn.value = own;
    LAYERS.forEach((l, i) => {
      pose(l, T, p3); const j = i * 4; way[j] = p3.x * own; way[j + 1] = p3.y * own; way[j + 2] = p3.z * own; way[j + 3] = p3.q; let x = p3.u * own, y = p3.v * own, z = p3.up * own, see = (look.whole ?? 0) * (1 - out[AROUND[i]]);
      for (const g in GROUPS) { const k = w[g], by = GROUPS[g].by[l.key]; if (look[g]) see += look[g] * (by ? 1 : away(g, l)); if (!k || !by) continue; const s = part(g, l.key, apart) * k; x += by[0] * s; y += by[1] * s; z += by[2] * s; }
      goldBy[i] = clamp(goldBy[i] + clamp((l.num === num ? 1 : 0) - goldBy[i], -dt * 6, dt * 9)); put[j] = x; put[j + 1] = y; put[j + 2] = z; put[j + 3] = (see > 0.9985 ? 1 : see) + 2 * Math.round(goldBy[i] * 50);
    }); kit.sync();
  }
  let copy = null; const { renderer } = stage, size = new Vector2(), over = new Scene(), sheet = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({ uniforms: { map: { value: null }, k: { value: 0 } }, vertexShader: 'varying vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'uniform sampler2D map; uniform float k; varying vec2 v; void main() { gl_FragColor = vec4(texture2D(map, v).rgb, k); }', transparent: true, depthTest: false, depthWrite: false })); sheet.frustumCulled = false; over.add(sheet);
  function keep() { renderer.getDrawingBufferSize(size); if (!copy || copy.image.width !== size.x || copy.image.height !== size.y) { copy?.dispose(); copy = sheet.material.uniforms.map.value = new FramebufferTexture(size.x, size.y); } renderer.copyFramebufferToTexture(copy); }
  const K2 = new Array(8).fill(0), camera_ = (mode, T, out, near) => { if (mode === 'whole') { CAM(T, out); if (near < 1) { WIDE(T, K2); out.forEach((v, i) => { out[i] = lerp(K2[i], v, near); }); } } else { const { cam, thin } = GROUPS[mode], small = stage.size[0] < 520; cam.forEach((v, i) => { out[i] = small && i < 3 ? thin[i] : small && i === 5 ? thin[3] : v; }); } return out; };
  return {
    stage, total: TOTAL, weight,
    pose: () => [...K],
    /** fly: { from: pose, w0: weights at the start, u } while the camera is on its way to another view; near: 1 = the film with its close look at the stair, 0 = the whole bay all the time */
    frame(dt, { T, apart, mode, w = weight, fly = null, gold: num = 0, near = 1 }) {
      const out = without(T).map((v) => { const o = v * near; return o < 0.002 ? 0 : o > 0.998 ? 1 : o; }), half = !fly && w.whole > 0.999 ? out.find((o) => o > 0 && o < 1) : undefined, two = fly && (out.some(Boolean) || (mode !== 'whole' && fly.w0.whole < 0.999)); layers(T, apart, w, dt, num, two ? { [mode]: 1 } : w, half ? out.map(Math.ceil) : out); camera_(mode, T, K, near); if (fly) K.forEach((v, i) => { K[i] = lerp(fly.from[i], v, fly.u); }); // from group to group, and wherever parts are left out in the film: both pictures are drawn and faded into each other, so that nothing pops
      const all = 1 - w.whole; u.uDusk.value = smooth((T - 14.8) / 3.2) * w.whole; u.uGlow.value = smooth((T - 15.4) / 2.7) * w.whole; veil.visible = pale.visible = all > 0.0005;
      view.target.set(K[0], K[1], K[2]); view.az = K[3] * RAD; view.el = K[4] * RAD; view.fov = K[6]; view.dist = Math.exp(K[5]) / (2 * Math.tan((K[6] * RAD) / 2)); view.fit = K[7];
      const far = (view.dist * Math.max(1, view.fit / camera.aspect)) / stage.user.zoom; camera.near = Math.max(40, far - 2600); camera.far = far + 2600; at.copy(view.target); const r = Math.min(1500, Math.exp(K[5]) * 0.72 * Math.max(1, view.fit / camera.aspect)); stage.light(at, r); scene.environmentRotation.set(0, 0, (view.az + stage.user.az + 118 * RAD) * 0.8);
      stage.look(view, dt); camera.updateProjectionMatrix(); camera.updateMatrixWorld(); stage.render();
      if (two || half) { keep(); layers(T, apart, w, 0, num, two ? fly.w0 : w, two ? out : out.map(Math.floor)); stage.render(); sheet.material.uniforms.k.value = two ? fly.u : half; renderer.autoClear = false; renderer.render(over, camera); renderer.autoClear = true; }
    },
    /** Place on the screen of a point given in the closed bay, on one layer. */
    project(k, q) { const j = BY[k].i * 4, f = 1 - ease(way[j + 3]); V.set(q[0] + way[j] * f + put[j], q[1] + way[j + 1] * f + put[j + 1], q[2] + way[j + 2] * f + put[j + 2]).project(camera); const [w, h] = stage.size; return { x: (V.x + 1) * 0.5 * w, y: (1 - V.y) * 0.5 * h }; },
    /** Which part lies under a point of the screen? Boxes first, then the triangles of the pieces whose box is hit. */
    pick(x, y) {
      const [w, h] = stage.size; V.set((x / w) * 2 - 1, 1 - (y / h) * 2, -1).unproject(camera); const o = V.toArray(); V.set((x / w) * 2 - 1, 1 - (y / h) * 2, 1).unproject(camera); const d = V.toArray().map((v, i) => v - o[i]); let best = 2, hit = null;
      for (const p of bay.pieces) {
        const j = p.layer * 4, see = put[j + 3] % 2; if (see < 0.9) continue; const f = 1 - ease(way[j + 3] - p.delay), e = [0, 1, 2].map((k) => o[k] - (way[j + k] + p.off[k] * u.uOwn.value) * f - put[j + k]); let a = 0, b = best; for (let k = 0; k < 3 && a < b; k++) { const v = d[k] || 1e-9, s = (p.lo[k] - 0.4 - e[k]) / v, t = (p.hi[k] + 0.4 - e[k]) / v; a = Math.max(a, Math.min(s, t)); b = Math.min(b, Math.max(s, t)); } if (a >= b) continue;
        const { pos, idx } = p.glass ? bay.clear : bay.solid; for (let i = p.from; i < p.to; i += 3) { const t = shot(e, d, pos, idx[i] * 3, idx[i + 1] * 3, idx[i + 2] * 3); if (t > 0 && t < best) { best = t; hit = p; } }
      }
      return hit && LAYERS[hit.layer];
    },
    /** A place on the screen where the part can be seen, near the middle of all such places. */
    find(num) {
      const own = bay.pieces.filter((p) => LAYERS[p.layer].num === num), n = Math.ceil(own.length / 40), hits = [];
      own.forEach((p, i) => { if (i % n) return; const { pos, idx } = p.glass ? bay.clear : bay.solid, step = 3 * Math.ceil((p.to - p.from) / 36); for (let t = p.from; t < p.to; t += step) { const s = this.project(LAYERS[p.layer].key, [0, 1, 2].map((k) => (pos[idx[t] * 3 + k] + pos[idx[t + 1] * 3 + k] + pos[idx[t + 2] * 3 + k]) / 3)); if (this.pick(s.x, s.y)?.num === num) hits.push(s); } });
      const x = hits.reduce((a, s) => a + s.x, 0) / hits.length, y = hits.reduce((a, s) => a + s.y, 0) / hits.length, d = (s) => Math.hypot(s.x - x, s.y - y); return hits.length ? hits.reduce((a, s) => (d(s) < d(a) ? s : a)) : null;
    },
    async warm() { veil.visible = pale.visible = true; await renderer.compileAsync(scene, camera); await renderer.compileAsync(over, camera); },
    dispose() { copy?.dispose(); sheet.geometry.dispose(); sheet.material.dispose(); [solid, clear].forEach((g) => g.dispose()); kit.dispose(); stage.dispose(); },
  };
}

function shot(o, d, p, a, b, c) { // ray against one triangle
  const e1 = [p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]], e2 = [p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]], h = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]], det = e1[0] * h[0] + e1[1] * h[1] + e1[2] * h[2]; if (Math.abs(det) < 1e-9) return -1;
  const s = [o[0] - p[a], o[1] - p[a + 1], o[2] - p[a + 2]], u = (s[0] * h[0] + s[1] * h[1] + s[2] * h[2]) / det; if (u < 0 || u > 1) return -1; const q = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]], v = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) / det; if (v < 0 || u + v > 1) return -1; return (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) / det;
}
