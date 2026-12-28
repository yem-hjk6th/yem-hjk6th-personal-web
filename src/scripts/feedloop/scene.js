// Two beads on two passing boards: left at a constant robot speed, right with camera feedback. Each half of the picture has its own camera
// straight behind its nozzle: both beads stand upright and their widths can be compared. Units: mm.
// Nozzle, heater and screw are the parts of the print cell's own model (cell/model.bin).
import { BoxGeometry, BufferAttribute, BufferGeometry, DirectionalLight, DynamicDrawUsage, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, Vector3 } from 'three';
import { openStage } from '../printcell/stage.js';
import { buildArm } from '../printcell/arm.js';
import { P } from './sim.js';

const WIDE = 1.7; // both beads and their target lines are drawn so many times wider than they are: at the true width the change is a few pixels on a phone. The legend says so
const LANE = 60, BOARD = 17, BACK = 120, START = -3, H = 1.06, NOSE = 6, FRONT = 3, PROFILE = [-1, -0.97, -0.86, -0.62, -0.25, 0.25, 0.62, 0.86, 0.97, 1].map((u) => [u, (1 - Math.abs(u) ** 3.2) ** (1 / 2.4)]);
const HEAD = ['nozzle', 'heater', 'barrel', 'screw', 'melt', 'screw_pellets', 'thermocouple'];

function board() { // dark board with a line every 10 mm and every second field a little lighter: it moves with the lane, so the speed of the robot can be seen
  const u = { uS: { value: 0 } }, m = new MeshStandardMaterial({ color: 0x24252a, roughness: 0.78, metalness: 0.05 });
  m.customProgramCacheKey = () => 'feed-board';
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vL;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvL = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vL; uniform float uS;
      float lineAt(float x, float w) { float f = abs(fract(x - .5) - .5), d = fwidth(x); return (1. - smoothstep(0., d * w + 1e-5, f)) * (1. - smoothstep(.25, .6, d)); }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float y = vL.y + uS, k = y / 20., a = fwidth(k), f = fract(k), g = lineAt(y / 10., 1.2) * step(-.05, vL.z);
        totalEmissiveRadiance += vec3(.12, .123, .13) * g * .8 + vec3(.034, .035, .038) * smoothstep(0., a, f) * (1. - smoothstep(.5, .5 + a, f)) * step(-.05, vL.z);`)
      .replace('#include <opaque_fragment>', `outgoingLight *= smoothstep(26., 4., vL.y);\n#include <opaque_fragment>`); // dark behind the nozzle
  };
  return [m, u];
}

export async function createFeedScene(canvas, quality, pack) {
  const stage = await openStage(canvas, quality), { scene } = stage, m = PROFILE.length, n = BACK + 4 + NOSE, lanes = [];
  const gold = new MeshStandardMaterial({ color: 0xf2c14e, roughness: 0.3, metalness: 0.08, emissive: 0x3a2a08, emissiveIntensity: 0.12 });
  const edge = new MeshBasicMaterial({ color: 0xffffff, depthTest: false, transparent: true }), under = new MeshBasicMaterial({ color: 0x000000, depthTest: false, transparent: true, opacity: 0.6 }), gap = new MeshBasicMaterial({ color: 0x050506 }), read = new MeshBasicMaterial({ color: 0xa3c8ff, transparent: true, opacity: 0.22, depthWrite: false });
  const head = { ...pack.head, parts: pack.head.parts.filter((p) => HEAD.includes(p.name)) }, screws = [];
  for (const s of [-1, 1]) {
    const g = new Group(); g.position.x = s * LANE; scene.add(g);
    const [bm, u] = board(), b = new Mesh(new BoxGeometry(BOARD, BACK + 60, 1), bm); b.geometry.translate(0, -BACK / 2 + 30, -0.5); b.receiveShadow = true; g.add(b);
    const lane = new Mesh(new PlaneGeometry(P.W * WIDE, BACK), gap); lane.position.set(0, START - BACK / 2, 0.03); g.add(lane); // black strip as wide as the target: a bead that is too thin leaves a black gap on both sides
    for (const e of [-1, 1]) for (const [w, mat, o] of [[0.5, under, 2], [0.24, edge, 3]]) { const l = new Mesh(new PlaneGeometry(w, BACK), mat); l.position.set((e * P.W * WIDE) / 2, START - BACK / 2, 0.05); l.renderOrder = o; g.add(l); } // the wanted width, drawn over the bead
    const pos = new BufferAttribute(new Float32Array(n * m * 3), 3).setUsage(DynamicDrawUsage), nor = new Float32Array(n * m * 3), idx = [];
    for (let k = 0; k < n; k++) PROFILE.forEach(([v, z], j) => {
      const q = (k * m + j) * 3, a = PROFILE[Math.max(0, j - 1)], c = PROFILE[Math.min(m - 1, j + 1)], x = -(c[1] - a[1]) * H, zz = (c[0] - a[0]) * ((P.W * WIDE) / 2), l = Math.hypot(x, zz); nor[q] = x / l; nor[q + 2] = zz / l; pos.array[q] = v; pos.array[q + 2] = z * H;
      if (k && j < m - 1) { const A = (k - 1) * m + j, B = k * m + j; idx.push(A, B, A + 1, A + 1, B, B + 1); }
    });
    const geo = new BufferGeometry(); geo.setAttribute('position', pos); geo.setAttribute('normal', new BufferAttribute(nor, 3)); geo.setIndex(idx); const bead = new Mesh(geo, gold); bead.frustumCulled = false; bead.receiveShadow = bead.castShadow = true; g.add(bead);
    const { tool } = buildArm({ ...pack, head }); tool.removeFromParent(); tool.position.set(0, 0, H); tool.quaternion.identity(); tool.rotation.z = -Math.PI / 2; g.add(tool); tool.traverse((o) => { if (/screw/.test(o.name)) screws.push(o); const c = o.geometry?.attributes.aOcc; if (c && !o.isInstancedMesh) { for (let i = 0; i < c.count; i++) c.setX(i, Math.max(0.8, c.getX(i))); } }); // no cage around the heater here
    if (s > 0) { // strip that the camera reads
      const w = 13, d = P.far - P.near, y = -(P.far + P.near) / 2, r = new Mesh(new PlaneGeometry(w, d), read), line = new MeshBasicMaterial({ color: 0xa3c8ff }); r.position.set(0, y, H + 0.25); g.add(r);
      for (const [lw, ld, x, dy] of [[w, 0.28, 0, d / 2], [w, 0.28, 0, -d / 2], [0.28, d, w / 2, 0], [0.28, d, -w / 2, 0]]) { const l = new Mesh(new PlaneGeometry(lw, ld), line); l.position.set(x, y + dy, H + 0.26); g.add(l); }
    }
    lanes.push({ pos, u });
  }
  const front = new DirectionalLight(0xfff6ea, 2.2); front.position.set(-60, -300, 70); scene.add(front, front.target); scene.environmentIntensity = 1.5;
  const view = { target: new Vector3(0, -16.5, 2), az: -Math.PI / 2, el: 0.74, dist: 70, fov: 20, fit: 1.76 }, at = new Vector3(0, -30, 0), { renderer, camera } = stage;
  renderer.toneMappingExposure = 1.15; renderer.shadowMap.autoUpdate = false; renderer.setScissorTest(true);
  const halves = () => { // the left lane in the left half, the right lane in the right half
    const [w, h] = stage.size, x = camera.position.x; camera.aspect = w / 2 / h; camera.clearViewOffset(); renderer.shadowMap.needsUpdate = true;
    [-1, 1].forEach((s, i) => { camera.position.x = x + s * LANE; renderer.setViewport((i * w) / 2, 0, w / 2, h); renderer.setScissor((i * w) / 2, 0, w / 2, h); renderer.render(scene, camera); });
  };
  stage.redraw = () => { renderer.setScissorTest(true); stage.look(view, 0); halves(); };
  return {
    stage, view,
    frame(dt, sims, turn) {
      const slim = stage.size[0] < stage.size[1] * 1.2; view.target.y = slim ? -24 : -16.5; view.dist = slim ? 67 : 70; // a square stage on a phone: less of the head, more of the bead
      sims.forEach((L, i) => {
        const { pos, u } = lanes[i], a = pos.array, s0 = Math.floor(L.s), f = L.s - s0; u.uS.value = L.s % 1000;
        for (let k = 0; k < n; k++) { const r = k - NOSE, t = r < 0 ? (-r / NOSE) * (Math.PI / 2) : 0, y = r > 0 ? -(r - 1 + f) : FRONT * Math.sin(t), w = ((L.width(r > 0 ? s0 - r + 1 : L.s) * WIDE) / 2) * Math.cos(t); for (let j = 0; j < m; j++) { const q = (k * m + j) * 3; a[q] = PROFILE[j][0] * w; a[q + 1] = y; } }
        pos.needsUpdate = true;
      });
      for (const s of screws) s.rotation.z += turn; // right-hand flight: this turn moves the pellets down
      stage.light(at, 120); stage.look(view, dt); halves();
    },
    dispose() { stage.dispose(); },
  };
}
