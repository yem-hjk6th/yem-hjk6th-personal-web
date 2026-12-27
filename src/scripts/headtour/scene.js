// The print head, part by part: groups fade in and out, the extruder is cut open along its axis, pellets travel to the nozzle and the
// board passes below the standing head. Geometry: the print cell's own model (cell/model.bin). Units: mm, origin at the nozzle tip.
import { AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, Color, DoubleSide, Group, IcosahedronGeometry, InstancedMesh, LineBasicMaterial, LineSegments, Matrix4, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, Plane, ShaderMaterial, Vector3 } from 'three';
import { createStage } from '../printcell/stage.js';
import { buildArm, LOOK } from '../printcell/arm.js';
import { beadGeometry } from '../printcell/bead.js';
import { below, clamp, lerp } from '../printcell/pack.js';

const GROUPS = {
  drive: ['motor', 'motor_caps', 'motor_box', 'motor_gland', 'gearbox', 'name_plate', 'adaptor', 'coupling', 'motor_plate'],
  feed: ['hopper_tube', 'hopper_rim', 'hopper_clamp', 'funnel', 'feed_pipe', 'pellet_core'],
  body: ['housing', 'housing_disc', 'feed_block'], near: [], bolts: ['clamp_screws'], mount: ['mount'], hot: ['barrel', 'heater', 'nozzle', 'thermocouple'], flow: ['screw', 'melt'],
  cage: ['cage', 'cage_screws', 'bore_holders', 'cam_arms'], cams: ['cam_bodies', 'cam_trims', 'lens_glass'], scopes: ['bore_heads', 'bore_boots'], cables: ['cables'],
};
const OF = Object.fromEntries(Object.entries(GROUPS).flatMap(([g, names]) => names.map((n) => [n, g])));
const CUT = { housing: 1, housing_disc: 1, feed_block: -1, barrel: 1, heater: -1, nozzle: 1, motor_plate: -1 }; // cut along the axis; the sign is the direction of the hatching
const PLATE = /^(housing|housing_disc|clamp_screws)$/; // the side plate that faces the viewer and its bolts are a group of their own (near): they fade in the steps that look behind them
const H = 1.06, PITCH = 15, LENS = { A: [94.14, -0.44, 45.72], B: [-99.4, 0.17, 48.84] };

// what each step shows: camera, light on each group (0 = dark), groups that leave, cut (1 = open to the axis), sight lines
export const STEPS = {
  whole: { view: { target: new Vector3(4, 0, 258), az: -1.2, el: 0.17, dist: 1210 }, dim: {}, reach: 420, pool: 260, eyes: 0.6, scopes: 0 },
  extruder: { view: { target: new Vector3(20, 0, 142), az: -1.38, el: 0.13, dist: 780 }, dim: { drive: 0.75, mount: 0.3 }, hide: ['near', 'cage', 'cams', 'scopes', 'cables', 'bolts'], cut: 1, reach: 260, pool: 210, eyes: 0, scopes: 0 },
  cage: { view: { target: new Vector3(4, 0, 84), az: -0.98, el: 0.38, dist: 850 }, dim: { drive: 0.07, feed: 0.07, body: 0.1, near: 0.1, bolts: 0.12, mount: 0.07, hot: 0.12, flow: 0.18, cams: 0.6, scopes: 0.7, cables: 0.16 }, hide: ['near'], reach: 220, pool: 230, eyes: 0, scopes: 0 },
  cameras: { view: { target: new Vector3(0, 0, 38), az: -1.42, el: 0.3, dist: 800 }, dim: { drive: 0.07, feed: 0.07, body: 0.09, near: 0.09, bolts: 0.1, mount: 0.07, hot: 0.4, flow: 0.5, cage: 0.32, cams: 1.7, scopes: 0.4, cables: 0.35 }, reach: 220, pool: 240, eyes: 1, scopes: 0 },
  scopes: { view: { target: new Vector3(0, 6, 9), az: 1.3, el: 0.3, dist: 250 }, dim: { drive: 0.1, feed: 0.1, body: 0.15, near: 0.15, bolts: 0.15, mount: 0.1, hot: 0.9, flow: 0.6, cage: 0.5, cams: 0.4, cables: 0.35 }, reach: 120, pool: 125, eyes: 0, scopes: 1 },
};
const Z = new Vector3(0, 0, 1), HOME = -1.2; // the lights keep their place relative to the viewer

export function createHeadScene(canvas, quality, pack) {
  const stage = createStage(canvas, quality), { scene } = stage; stage.renderer.localClippingEnabled = true;
  const plane = new Plane(new Vector3(0, 1, 0), 70), open = { value: 0 }, dpr = { value: 1 };
  const G = Object.fromEntries(Object.keys(GROUPS).map((k) => [k, { show: { value: 1 }, dim: { value: 1 }, items: [] }]));

  function skin(name, g, hatch) { // the part's material with its group's fade, light and, for cut parts, a hatched section
    const M = name === 'glass' ? MeshPhysicalMaterial : MeshStandardMaterial, m = new M({ ...LOOK[name], ...(hatch && { side: DoubleSide, clippingPlanes: [plane], clipShadows: true }) }), cap = hatch ? new Color(LOOK[name].color).lerp(new Color(0xb9bdc6), 0.35) : null;
    m.customProgramCacheKey = () => `head-tour-${hatch ?? 0}-${name === 'glass'}`;
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { uShow: g.show, uDim: g.dim, uOpen: open, uDpr: dpr, uCap: { value: cap ?? new Color() } });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aOcc; varying float vOcc;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOcc = aOcc;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vOcc; uniform float uShow, uDim, uOpen, uDpr; uniform vec3 uCap;')
        .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (uShow < .995 && fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(.06711056, .00583715)))) >= uShow) discard;')
        .replace('#include <opaque_fragment>', `outgoingLight *= mix(.12, 1., mix(vOcc * vOcc, 1., uOpen * .7)) * uDim;
          ${hatch ? `if (!gl_FrontFacing) { float h = fract((gl_FragCoord.x ${hatch > 0 ? '+' : '-'} gl_FragCoord.y) / (6. * uDpr)); outgoingLight = uCap * mix(.42, .85, smoothstep(.12, .3, abs(h - .5) * 2.)) * uDim; }` : ''}
          #include <opaque_fragment>`);
    };
    return m;
  }
  const skins = {}, skinOf = (name, g, hatch) => (skins[`${name}|${g}|${hatch ?? 0}`] ??= skin(name, G[g], hatch));
  const raw = Object.fromEntries(pack.head.parts.map((p) => [p.name, p])), arm = buildArm({ ...pack, head: { ...pack.head, parts: pack.head.parts.filter((p) => p.node === 'head' && !p.inst) } }), head = arm.tool; head.removeFromParent(); head.position.set(0, 0, 0); head.quaternion.identity(); scene.add(head);
  let screw = null;
  const half = (g, keep) => { const p = g.attributes.position, i = g.index.array, out = []; for (let k = 0; k < i.length; k += 3) if (keep === [i[k], i[k + 1], i[k + 2]].every((v) => p.getY(v) < -40.5 && p.getX(v) < 39.95)) out.push(i[k], i[k + 1], i[k + 2]); const o = new BufferGeometry(); for (const n in g.attributes) o.setAttribute(n, g.attributes[n]); o.setIndex(out); return o; }; // the flat near side plate ends where the corner of the housing begins to turn
  for (const o of [...head.children]) { if (!o.isMesh) continue; const base = o.name.replace(/_\d+$/, ''), n = raw[o.name].mat, g = OF[base] ?? 'body'; o.material = skinOf(n, g, CUT[base]); G[g].items.push(o); if (base === 'screw') screw = o;
    if (PLATE.test(base)) { const q = o.clone(); q.geometry = half(o.geometry, true); o.geometry = half(o.geometry, false); q.material = skinOf(n, 'near', CUT[base]); G.near.items.push(q); head.add(q); } }

  // pellets: hopper and feed pipe from the model, the screw channel filled here
  const inst = raw.pellets.inst, a0 = new Vector3(27, 0, 197), pipe = new Vector3(45, 0, 57), PIPE = pipe.length(); pipe.normalize();
  const hopper = inst.filter((p) => p[2] > 300), tube = inst.filter((p) => p[2] <= 300).map((p) => { const v = new Vector3(...p).sub(a0), s = v.dot(pipe); return [v.addScaledVector(pipe, -s), s]; }), channel = [];
  for (let k = 0; k < 9 * 14; k++) { const a = (k / 14) * 2 * Math.PI, z = 22 + (a / (2 * Math.PI)) * PITCH + 45; for (const dz of [3.6, 7.5, 11.4]) channel.push([7.7 * Math.cos(a), 7.7 * Math.sin(a), z + dz]); }
  const grains = (n, r, g) => { const m = new InstancedMesh(new IcosahedronGeometry(r, 1), skinOf('pellet', g), n), c = new Color(); m.geometry.setAttribute('aOcc', new BufferAttribute(new Float32Array(m.geometry.attributes.position.count).fill(0.9), 1)); for (let i = 0; i < n; i++) { const k = 0.8 + 0.34 * ((i * 0.61803) % 1); m.setColorAt(i, c.setRGB(k, k, k)); } m.frustumCulled = false; m.receiveShadow = true; head.add(m); G[g].items.push(m); return m; };
  const feedM = grains(hopper.length + tube.length, 2.55, 'feed'), flowM = grains(channel.length, 1.75, 'flow'), M = new Matrix4(), V = new Vector3();
  const put = (m, i, x, y, z, s) => { M.makeScale(s, s, s).setPosition(x, y, z); m.setMatrixAt(i, M); }, wrap = (x, L) => ((x % L) + L) % L;
  function flow(turns) { // screw turns so far; every section carries the same volume
    screw.rotation.z = (turns % 1) * 2 * Math.PI; const d = turns * PITCH, LAYERS = 169.75;
    hopper.forEach((p, i) => { if (p[2] > 472.5) return put(feedM, i, ...p, 1); const z = 306 + wrap(p[2] - 306 - d * 0.19, LAYERS); put(feedM, i, p[0], p[1], z, clamp((476 - z) / 4)); });
    tube.forEach(([o, s], i) => { V.copy(o).add(a0).addScaledVector(pipe, wrap(s - d * 0.72, PIPE)); put(feedM, hopper.length + i, V.x, V.y, V.z, 1); });
    channel.forEach((p, i) => { const z = 70 + wrap(p[2] - 70 - d, 135); put(flowM, i, p[0], p[1], z, clamp((z - 66) / 22, 0, 1)); });
    feedM.instanceMatrix.needsUpdate = flowM.instanceMatrix.needsUpdate = true;
  }

  // the board with its lines passes below the nozzle
  const X = 62, GAP = 9, LINES = 14, V0 = 16, path = { x: [], y: [], t: [], w: [] }; let run = 0;
  const go = (x, y) => { const n = path.x.length; if (n) run += Math.hypot(x - path.x[n - 1], y - path.y[n - 1]); path.x.push(x); path.y.push(y); path.t.push(run / V0); path.w.push(5.25); };
  for (let i = 0; i < LINES; i++) { const d = i % 2 ? 1 : -1; for (let k = 0; k <= 62; k++) go(d * (-X + 2 * k), i * GAP); if (i < LINES - 1) for (let k = 1; k < 16; k++) { const a = (k / 16) * Math.PI; go(d * (X + Math.sin(a) * GAP * 0.5), i * GAP + (GAP / 2) * (1 - Math.cos(a))); } }
  const END = path.t[path.t.length - 1], bed = new Group(), uT = { value: 0 }, uLit = { value: 1 }, uR = { value: 150 }; scene.add(bed);
  const pool = (m, extra) => { m.customProgramCacheKey = () => `head-tour-bed-${extra.key}`; m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uT, uLit, uR }); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vW, vL; ${extra.v ?? ''}`).replace('#include <begin_vertex>', `#include <begin_vertex>\nvL = position; vW = (modelMatrix * vec4(position, 1.)).xyz; ${extra.vb ?? ''}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW, vL; uniform float uT, uLit, uR; ${extra.f ?? ''}`).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${extra.fb ?? ''}`).replace('#include <opaque_fragment>', 'outgoingLight *= smoothstep(uR, uR * .3, length(vW.xy)) * uLit;\n#include <opaque_fragment>');
  }; return m; };
  const board = new Mesh(new BoxGeometry(700, 700, 1), pool(new MeshStandardMaterial({ color: 0x2b2c31, roughness: 0.8, metalness: 0.05 }), { key: 'board',
    f: 'float gridLine(vec2 p, float w) { vec2 f = abs(fract(p - .5) - .5), d = fwidth(p); vec2 g = 1. - smoothstep(vec2(0.), d * w + 1e-5, f); return max(g.x, g.y) * (1. - smoothstep(.25, .6, max(d.x, d.y))); }',
    fb: 'totalEmissiveRadiance += vec3(.085, .088, .095) * (gridLine(vL.xy / 50., 1.1) * .9 + gridLine(vL.xy / 10., 1.) * .4) * step(0., vL.z);' })); board.position.set(0, 60, -H - 0.5); board.receiveShadow = true; bed.add(board);
  const bead = new Mesh(beadGeometry(path, () => -H, H), pool(new MeshStandardMaterial({ color: LOOK.pellet.color, roughness: 0.34, metalness: 0.08 }), { key: 'bead', v: 'attribute float aWhen; varying float vA;', vb: 'vA = aWhen;', f: 'varying float vA;', fb: 'if (vA > uT) discard; totalEmissiveRadiance += diffuseColor.rgb * .5 * exp(-(uT - vA) * .5);' })); bead.receiveShadow = true; bed.add(bead);

  // sight lines: a fan from each lens to the strip of bead behind the nozzle; from each borescope to the die exit
  const fan = (from, quad) => {
    const v = [], f = [], g = new BufferGeometry(), e = new BufferGeometry(); quad.forEach((p, i) => { v.push(...from, ...p, ...quad[(i + 1) % 4]); f.push(1, 0, 0); }); v.push(...quad[0], ...quad[1], ...quad[2], ...quad[0], ...quad[2], ...quad[3]); f.push(-1, -1, -1, -1, -1, -1);
    g.setAttribute('position', new BufferAttribute(new Float32Array(v), 3)); g.setAttribute('aF', new BufferAttribute(new Float32Array(f), 1)); e.setAttribute('position', new BufferAttribute(new Float32Array(quad.flatMap((p, i) => [...p, ...quad[(i + 1) % 4], ...from, ...p])), 3));
    const m = new Mesh(g, new ShaderMaterial({ transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending, uniforms: { uA: { value: 0 } }, vertexShader: 'attribute float aF; varying float vF; void main(){ vF = aF; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'uniform float uA; varying float vF; void main(){ float a = vF < -.5 ? .34 : mix(.10, .32, vF * vF); gl_FragColor = vec4(vec3(.366, .578, 1.) * a * uA, 1.); }' })), l = new LineSegments(e, new LineBasicMaterial({ color: 0xa3c8ff, transparent: true, opacity: 0, depthWrite: false }));
    m.renderOrder = l.renderOrder = 6; const o = new Group().add(m, l); o.visible = false; scene.add(o); return { o, m, l, a: 0 };
  };
  const strip = (s, a, b, h, z) => [[s * a, -h, z], [s * b, -h, z], [s * b, h, z], [s * a, h, z]];
  const eyes = { A: fan(LENS.A, strip(1, 12.5, 24.5, 6.5, 0.15)), B: fan(LENS.B, strip(-1, 12.5, 24.5, 6.5, 0.15)) }, tips = [1, -1].map((s) => fan([s * 13.3, 4.3, 7.1], strip(s, 1.5, 8, 3.6, 0.12)));

  const lights = []; scene.traverse((o) => { if (o.isDirectionalLight) lights.push(o); }); const rim0 = lights.find((l) => !l.castShadow).position.clone(), key = lights.find((l) => l.castShadow), rim = lights.find((l) => !l.castShadow);
  const cur = { target: new Vector3().copy(STEPS.whole.view.target), az: STEPS.whole.view.az, el: STEPS.whole.view.el, dist: STEPS.whole.view.dist, fov: 30, fit: 1.02 }, from = { target: new Vector3(), az: 0, el: 0, dist: 0 }; let fly = 1, pace = 1, snap = false;
  const S = { step: 'whole', side: 1, turns: 0, t: 6 }, near = (o, to, k) => { o.value += (to - o.value) * k; if (Math.abs(o.value - to) < 0.002) o.value = to; }; let clock = 0, sway = 0;
  const anchors = { // places that move with the bead
    strip: () => [S.side * 18.5, -6.5, 0], fresh: () => [S.side * 34, 0, 0], exit: () => [0, 0, 0], seen: () => [S.side * 5, 0, 0],
  };
  const api = {
    stage, S, anchors,
    get flying() { return fly < 1; }, /** almost there: the labels may come */ get near() { return fly > 0.75; },
    /** how far round the head the view of a step is from here */ turn(step) { const a = STEPS[step].view.az - cur.az - stage.user.az; return Math.abs(Math.atan2(Math.sin(a), Math.cos(a))); },
    go(step, seconds = 1.2, cut = false) { // around the head, never through it; cut: the picture changes at once and the camera comes the last bit closer
      const u = stage.user, v = STEPS[step].view; S.step = step; from.target.copy(cur.target); from.az = cur.az + u.az; from.el = cur.el + u.el; from.dist = cur.dist / u.zoom; from.az = v.az + Math.atan2(Math.sin(from.az - v.az), Math.cos(from.az - v.az)); u.az = u.el = u.vaz = u.vel = 0; u.zoom = 1; fly = 0; if (cut) { from.target.copy(v.target); from.az = v.az - 0.35; from.el = v.el; from.dist = v.dist * 1.18; snap = true; } pace = 1 / Math.max(0.01, seconds + (cut ? 0 : Math.abs(from.az - v.az) * 0.2));
    },
    settle() { api.frame(0, { instant: true }); },
    frame(dt, { moving = true, drift = 1, instant = false } = {}) {
      const P = STEPS[S.step], now = instant || snap, k = now ? 1 : 1 - Math.exp(-dt * 4.5), cut = P.cut ?? 0; clock += dt; snap = false; dpr.value = stage.renderer.getPixelRatio();
      if (moving) { S.turns += dt * 0.62; S.t += dt; if (S.t > END + 1.5) S.t = 0; }
      flow(S.turns);
      for (const [n, g] of Object.entries(G)) { const to = P.hide?.includes(n) ? 0 : 1; g.show.value = now ? to : clamp(g.show.value + clamp(to - g.show.value, -dt * 2.4, dt * 2.4)); near(g.dim, P.dim[n] ?? 1, k); g.items.forEach((o) => { o.visible = g.show.value > 0; o.castShadow = g.show.value > 0.6 && !o.isInstancedMesh && o.material.transparent !== true; }); }
      const gone = G.cage.show.value; near(open, cut, k); const c = lerp(70, 0.02, (cut ? clamp(1.25 * (1 - gone)) : 1) * open.value * open.value * (3 - 2 * open.value)); plane.constant = c;
      const T = path, at = clamp(S.t, 0, END - 1e-3), i = Math.min(T.t.length - 2, below(T.t, at)), u = (at - T.t[i]) / (T.t[i + 1] - T.t[i]), px = lerp(T.x[i], T.x[i + 1], u), py = lerp(T.y[i], T.y[i + 1], u), dx = T.x[i + 1] - T.x[i];
      bed.position.set(-px, -py, 0); uT.value = S.t; uLit.value = clamp(S.t < 0.6 ? S.t / 0.6 : (END + 1.5 - S.t) / 0.8); if (Math.abs(dx) > 1.5) S.side = dx < 0 ? 1 : -1; const straight = Math.abs(dx) > 1.5 && Math.abs(px - -S.side * -X) > 26;
      near(uR, P.pool, k);
      for (const [n, f] of Object.entries(eyes)) { const on = (n === 'A' ? 1 : -1) === S.side && straight ? P.eyes : 0; f.a += (on - f.a) * (now ? 1 : 1 - Math.exp(-dt * 10)); f.o.visible = f.a > 0.01; f.m.material.uniforms.uA.value = f.a; f.l.material.opacity = 0.75 * f.a; }
      tips.forEach((f, j) => { const on = (j ? -1 : 1) === S.side ? P.scopes : 0; f.a += (on - f.a) * (now ? 1 : 1 - Math.exp(-dt * 10)); f.o.visible = f.a > 0.01; f.m.material.uniforms.uA.value = f.a; f.l.material.opacity = 0.75 * f.a; });
      fly = instant ? 1 : Math.min(1, fly + dt * pace); const e = fly * fly * fly * (fly * (6 * fly - 15) + 10), V1 = P.view; for (const q of ['az', 'el', 'dist']) cur[q] = lerp(from[q] || V1[q], V1[q], e); if (fly >= 1) cur.target.copy(V1.target); else cur.target.lerpVectors(from.target, V1.target, e);
      sway += ((fly < 1 ? 0 : drift) - sway) * (1 - Math.exp(-dt * 1.5)); const v = { ...cur, az: cur.az + Math.sin(clock * 0.3) * 0.15 * sway }, turn = v.az + stage.user.az - HOME;
      stage.light(cur.target, P.reach); key.shadow.normalBias = P.reach / 230; /* the wider the picture, the coarser its shadow map: the flat plates showed dots */ key.position.sub(cur.target).applyAxisAngle(Z, turn).add(cur.target); rim.position.copy(rim0).applyAxisAngle(Z, turn); scene.environmentRotation.set(0, 0, turn); stage.look(v, dt); stage.render();
    },
    project(p) { const v = new Vector3(...p).project(stage.camera), [W, HH] = stage.size; return [(v.x + 1) * 0.5 * W, (1 - v.y) * 0.5 * HH]; },
    async warm() { plane.constant = 0.02; [...Object.values(eyes), ...tips].forEach((f) => { f.o.visible = true; }); await stage.renderer.compileAsync(scene, stage.camera); stage.render(); },
    dispose() { stage.dispose(); },
  };
  return api;
}
