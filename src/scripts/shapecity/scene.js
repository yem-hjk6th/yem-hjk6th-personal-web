// Two towns with the same 2,468 bars, one bar per test shape, a block per class. Left (on a phone: above) the network trained on complete shapes,
// right the one trained with points removed. A bar is as tall and as bright as the share of answers that are correct. World: mm, z up.
import { BoxGeometry, CircleGeometry, Color, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, Raycaster, Vector2, Vector3 } from 'three';
import { createStage } from '../printcell/stage.js';
import { clamp, lerp } from '../printcell/pack.js';

const P = 10, BAR = 8.3, TOP = 58, FOOT = 2, GAP = 16, STREET = 20, MID = 34, FOV = 19; // pitch of the bars, their side, the height of "always correct", between two blocks, between two rows

/** Blocks in rows of equal width, the classes in the given order from the back to the front. -> { W, D, blocks: [{ c, x, y, w, d, cells }] } */
export function town(count, order, rows) {
  const items = []; let half = null;
  for (const c of order) { const n = count[c]; if (n > 20) items.push({ w: Math.ceil(n / 10) * P, of: [[c, Math.ceil(n / 10), 10]] }); else if (half) { half.of.push([c, 4, 5]); half = null; } else { half = { w: 4 * P, of: [[c, 4, 5]] }; items.push(half); } }
  const N = items.length, len = (a, b) => { let s = -GAP; for (let i = a; i < b; i++) s += items[i].w + GAP; return s; }, best = Array.from({ length: rows + 1 }, () => Array(N + 1).fill(Infinity)), cut = best.map((r) => r.map(() => 0)); best[0][0] = 0;
  for (let r = 1; r <= rows; r++) for (let b = 1; b <= N; b++) for (let a = 0; a < b; a++) { const v = Math.max(best[r - 1][a], len(a, b)); if (v < best[r][b]) { best[r][b] = v; cut[r][b] = a; } }
  const W = best[rows][N], deep = 10 * P + P, D = rows * deep + (rows - 1) * STREET, blocks = []; let b = N; const parts = []; for (let r = rows; r > 0; r--) { parts.unshift([cut[r][b], b]); b = cut[r][b]; }
  parts.forEach(([a, z], r) => {
    const own = items.slice(a, z).reduce((s, i) => s + i.w, 0), gap = z - a > 1 ? (W - own) / (z - a - 1) : 0; let x = -W / 2; const y0 = D / 2 - r * (deep + STREET) - deep;
    for (const it of items.slice(a, z)) {
      it.of.forEach(([c, w, d], k) => {
        const py = d === 10 ? deep / 10 : P, dy = d * py, cx = x + it.w / 2, cy = d === 10 ? y0 + deep / 2 : y0 + (k ? dy / 2 : deep - dy / 2), cells = [];
        for (let i = 0; i < w; i++) for (let j = 0; j < d; j++) { const u = (i - (w - 1) / 2) * P, v = (j - (d - 1) / 2) * py; cells.push([cx + u, cy + v, Math.abs(u / w) ** 2.4 + Math.abs(v / d) ** 2.4]); }
        cells.sort((p, q) => p[2] - q[2]); blocks[c] = { c, x: cx, y: cy, w: it.w, d: dy, cells: cells.slice(0, count[c]) };
      }); x += it.w + gap;
    }
  });
  return { W, D, blocks };
}

export function createTowns(canvas, quality, data) {
  const stage = createStage(canvas, quality), { scene, camera } = stage, N = data.shapes, K = data.count.length, start = []; { let a = 0; for (const n of data.count) { start.push(a); a += n; } } scene.environmentIntensity = 0.8;
  const ground = new Mesh(new CircleGeometry(4200, 96), new MeshStandardMaterial({ color: 0x0a0b0d, roughness: 0.96, metalness: 0 })); ground.receiveShadow = true; scene.add(ground); const uFade = { value: new Vector2(1, 1) };
  ground.material.onBeforeCompile = (s) => { s.uniforms.uFade = uFade; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vG;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvG = position.xy;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vG; uniform vec2 uFade;').replace('#include <opaque_fragment>', 'outgoingLight *= smoothstep(1.02, .55, length(vG / uFade));\n#include <opaque_fragment>'); };
  const DARK = new Color(0x23272d), GOLD = new Color(0xffbe3a), box = new BoxGeometry(1, 1, 1).translate(0, 0, 0.5);
  const mat = new MeshStandardMaterial({ roughness: 0.42, metalness: 0.06 }); mat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vUp, vTall, vTop;').replace('#include <begin_vertex>', `#include <begin_vertex>\nvUp = position.z; vTop = normal.z; vTall = instanceMatrix[2][2] / ${TOP.toFixed(1)};`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vUp, vTall, vTop;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= mix(.16, .62, vUp * (.35 + .65 * vTall)) + .38 * step(.5, vTop);').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * vTall * vTall * .16 * step(.5, vTop);');
  };
  const bars = new InstancedMesh(box, mat, N * 2); bars.castShadow = bars.receiveShadow = true; bars.frustumCulled = false; bars.instanceColor = new InstancedBufferAttribute(new Float32Array(N * 6), 3); scene.add(bars);
  const plates = new InstancedMesh(box, new MeshStandardMaterial({ color: 0x1a1d22, roughness: 0.75, metalness: 0.1 }), K * 2); plates.receiveShadow = true; plates.frustumCulled = false; scene.add(plates);
  const rail = new InstancedMesh(box, new MeshBasicMaterial({ color: 0xf2f2f2 }), 8); rail.frustumCulled = false; rail.visible = false; scene.add(rail);
  const B = bars.instanceMatrix.array, C = bars.instanceColor.array, h = new Float32Array(N * 2), to = new Float32Array(N * 2), wait = new Float32Array(N * 2), late = new Float32Array(N), cls = new Uint8Array(N), dim = new Float32Array(K).fill(1), M = new Matrix4(), col = new Color();
  { let s = 7; for (let i = 0; i < N; i++) { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; late[i] = s / 4294967296; } start.forEach((a, c) => cls.fill(c, a, a + data.count[c])); }
  let T = null, at = [[0, 0], [0, 0]], tall = false, sel = -1, focus = false, clock = 0, moving = true;
  const V = { target: new Vector3(0, 0, 20), az: -Math.PI / 2, el: 0.98, dist: 2400, fov: FOV, fit: 0 }, O = new Vector3(0, 0, 20); let reach = 600;

  function lay(portrait) { // one layout for wide pictures, one for upright ones
    if (T && portrait === tall) return; tall = portrait; T = town(data.count, data.order, 5); const dx = T.W / 2 + MID, dy = T.D / 2 + 60; at = tall ? [[0, dy], [0, -dy]] : [[-dx, 0], [dx, 0]];
    for (let k = 0; k < 2; k++) for (const b of T.blocks) { b.cells.forEach(([x, y], r) => { const o = (k * N + start[b.c] + r) * 16; B.fill(0, o, o + 16); B[o] = B[o + 5] = BAR; B[o + 15] = 1; B[o + 12] = x + at[k][0]; B[o + 13] = y + at[k][1]; B[o + 14] = 2; }); plates.setMatrixAt(k * K + b.c, M.makeScale(b.w + 7, b.d + 7, 2).setPosition(b.x + at[k][0], b.y + at[k][1], 0)); }
    plates.instanceMatrix.needsUpdate = true; reach = Math.hypot(tall ? T.W / 2 : T.W + MID, tall ? T.D + 60 : T.D / 2) + 30; uFade.value.set((tall ? T.W / 2 : T.W + MID) + 300, (tall ? T.D + 60 : T.D / 2) + 300); mark(); moving = true;
  }
  function mark() { rail.visible = sel >= 0 && !!T; if (!rail.visible) return; const b = T.blocks[sel], w = b.w + 12, d = b.d + 12, t = 2.6; for (let k = 0; k < 2; k++) [[0, d / 2, w + t, t], [0, -d / 2, w + t, t], [w / 2, 0, t, d], [-w / 2, 0, t, d]].forEach(([x, y, sx, sy], i) => rail.setMatrixAt(k * 4 + i, M.makeScale(sx, sy, 4.5).setPosition(b.x + at[k][0] + x, b.y + at[k][1] + y, 0))); rail.instanceMatrix.needsUpdate = true; }

  const p = new Vector3(), corner = (k, x, y, z) => p.set(at[k][0] + (x * T.W) / 2, at[k][1] + (y * T.D) / 2, z).project(camera);
  const S = {
    stage, get el() { return V.el; }, get moving() { return moving; }, get town() { return T; }, rest() { clock = 0; },
    /** right: two Uint8Arrays with 0..runs per shape */
    set(right, instant = false) { for (let k = 0; k < 2; k++) for (let i = 0; i < N; i++) { const j = k * N + i, v = right[k][i] / data.runs; if (v !== to[j]) { to[j] = v; wait[j] = late[i] * 0.32; } if (instant) { h[j] = v; wait[j] = 0; } } moving = true; },
    /** the class with a frame around its block; alone: the other blocks step back */
    pick(c, alone = false) { sel = c; focus = alone && c >= 0; mark(); moving = true; },
    frame(dt, { drift = 1 } = {}) {
      clock += dt * drift; const k7 = 1 - Math.exp(-dt * 7.5), k5 = 1 - Math.exp(-dt * 6); let busy = false;
      for (let c = 0; c < K; c++) { const g = !focus || c === sel ? 1 : 0.3; if (Math.abs(g - dim[c]) > 0.004) { dim[c] += (g - dim[c]) * k5; busy = true; } else dim[c] = g; }
      for (let j = 0; j < N * 2; j++) { if (h[j] !== to[j]) { busy = true; if ((wait[j] -= dt) <= 0) h[j] = Math.abs(to[j] - h[j]) < 0.004 ? to[j] : h[j] + (to[j] - h[j]) * k7; } }
      if (busy || moving) for (let j = 0; j < N * 2; j++) { const v = h[j], g = dim[cls[j % N]]; B[j * 16 + 10] = FOOT + v * (TOP - FOOT); col.lerpColors(DARK, GOLD, Math.pow(v, 1.35)); C[j * 3] = col.r * g; C[j * 3 + 1] = col.g * g; C[j * 3 + 2] = col.b * g; }
      if (busy || moving) bars.instanceMatrix.needsUpdate = bars.instanceColor.needsUpdate = true; moving = busy;
      V.az = -Math.PI / 2 + 0.075 * Math.sin((clock / 19) * 2 * Math.PI) - 0.02; stage.look(V, dt); stage.light(O, reach); stage.render();
    },
    /** both towns in the picture, y0 px free at the top, y1 px at the foot, on a phone `mid` px between them for a line of text */
    room(w, H, y0, y1) {
      lay(w / H < 1); V.el = tall ? 0.95 : 0.98; const f = H / 2 / Math.tan((FOV * Math.PI) / 360), ce = Math.cos(V.el), se = Math.sin(V.el), hx = tall ? T.W / 2 : T.W + MID, hy = tall ? T.D + 60 : T.D / 2; let d = 3000, cy = 0; const see = (y, z) => { const yy = y - cy, q = d - (-yy * ce) - z * se; return [(f * (yy * se + z * ce)) / q, q]; };
      for (let i = 0; i < 30; i++) { const [a] = see(hy, TOP), [b, near] = see(-hy, 0); cy += ((a + b) / 2) * (d / f) * 0.8; const need = Math.max((a - b) / (H - y0 - y1), (2 * f * (hx + 22)) / near / w); d *= 1 + (need - 1) * 0.7; } V.dist = d; V.target.set(0, cy, 0); O.set(0, 0, 0);
      camera.setViewOffset(w, H, 0, (y1 - y0) / 2, w, H); camera.updateProjectionMatrix();
    },
    /** in CSS pixels: the middle of a town at its back edge; the place of a tag above or below the block of a class */
    head(k) { const [w, H] = stage.size, v = corner(k, 0, 1, 0); return [((v.x + 1) / 2) * w, ((1 - v.y) / 2) * H]; }, left(k) { const [w] = stage.size; return ((corner(k, -1, 1, 0).x + 1) / 2) * w; },
    tag(k, c, below = false) { const [w, H] = stage.size, b = T.blocks[c], v = p.set(b.x + at[k][0], b.y + at[k][1] + (below ? -b.d / 2 - 12 : b.d / 2), below ? 0 : TOP + 10).project(camera); return [((v.x + 1) / 2) * w, ((1 - v.y) / 2) * H]; },
    /** the class under a point of the picture (CSS pixels), or -1 */
    hit(x, y) { const [w, H] = stage.size; ray.setFromCamera(m2.set((x / w) * 2 - 1, 1 - (y / H) * 2), camera); const { origin: o, direction: q } = ray.ray, t = (TOP * 0.42 - o.z) / q.z, X = o.x + q.x * t, Y = o.y + q.y * t; for (let k = 0; k < 2; k++) for (const b of T.blocks) if (Math.abs(X - at[k][0] - b.x) < b.w / 2 + 8 && Math.abs(Y - at[k][1] - b.y) < b.d / 2 + 8) return b.c; return -1; },
    async warm() { await stage.renderer.compileAsync(scene, camera); },
    dispose() { for (const m of [mat, ground.material, plates.material, rail.material]) m.dispose(); for (const m of [bars, plates, rail]) m.dispose(); stage.dispose(); },
  };
  const ray = new Raycaster(), m2 = new Vector2(); stage.leave(0.001); return S;
}
export { clamp, lerp };
