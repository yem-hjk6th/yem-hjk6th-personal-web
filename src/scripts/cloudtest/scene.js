// A test shape as 1,024 balls. Gold points are left for the network; the others turn blue and leave: by chance, in patches, beyond a plane,
// or because no camera sees them. Then the view closes in on what is left, since the network gets the remaining points centred and scaled
// to full size. Points, masks, planes and camera directions are the stored ones of the benchmark. World: mm, z up; 1 unit of the data = R.
// The camera is planned from the projection: whatever counts at the moment fills the free part of the picture, over the whole sway.
import { BoxGeometry, BufferGeometry, CircleGeometry, Color, CylinderGeometry, DoubleSide, Float32BufferAttribute, Group, IcosahedronGeometry, InstancedBufferAttribute, InstancedMesh, LineBasicMaterial, LineSegments, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, Vector3 } from 'three';
import { openStage } from '../printcell/stage.js';
import { clamp, lerp, smooth } from '../printcell/pack.js';

export const N = 1024, R = 300, KINDS = ['random', 'patch', 'plane', 'views'];
const GOLD = new Color(0xf2b93b), BLUE = new Color(0x86b4f5), BALL = 7.2, DOT = 2.1, FOV = 30, SWAY = 0.5, PERIOD = 15, SWEEP = 0.95, MORPH = 0.7, REST = 0.2, CUT = 0.95, CLOSE = 0.8, CAM = R * 1.36; // seconds: SWEEP the cut across a whole shape, MORPH from one shape to the next, REST before the view closes in; in the demonstration CUT for every cut and CLOSE for the way of the view
const VIEW = { guitar: [-1.1, 0.98], chair: [-0.72, 0.3], bottle: [-0.8, 0.2], car: [-0.86, 0.36], toilet: [-0.62, 0.32], airplane: [-0.94, 0.5], lamp: [-0.8, 0.2], piano: [-0.62, 0.38] };
const bytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

/** One order for all shapes: halves by height, by x, by y and so on. Point i then lies in the same part of every shape, and the way from one shape to another stays short. */
function common(p) {
  const f = (ids, l) => { if (ids.length === 1) return ids; const a = (l + 2) % 3, h = ids.length / 2; ids.sort((i, j) => p[i * 3 + a] - p[j * 3 + a]); return [...f(ids.slice(0, h), l + 1), ...f(ids.slice(h), l + 1)]; };
  return f([...Array(N).keys()], 0);
}

/** points (mm) and, for each of the 21 settings, which points are left (1) */
export function decode(d) {
  const raw = Float32Array.from(new Int16Array(bytes(d.pts).buffer), (v) => (v / 32767) * R), order = common(raw), p = new Float32Array(N * 3), bits = bytes(d.keep), left = [new Uint8Array(N).fill(1)];
  order.forEach((o, i) => { for (let j = 0; j < 3; j++) p[i * 3 + j] = raw[o * 3 + j]; });
  for (let q = 0; q < 20; q++) left.push(Uint8Array.from(order, (o) => (bits[q * 128 + (o >> 3)] >> (7 - (o & 7))) & 1));
  // the cutting sheet: the smallest rectangle in its plane around all that it can cut away, upright if that costs little, and the way it travels along the normal
  const n = d.plane.n, l = Math.hypot(n[0], n[1]), up = l > 1e-6 ? [(-n[0] * n[2]) / l, (-n[1] * n[2]) / l, l] : [0, 1, 0], side = [up[1] * n[2] - up[2] * n[1], up[2] * n[0] - up[0] * n[2], up[0] * n[1] - up[1] * n[0]];
  const along = (i, e) => p[i * 3] * e[0] + p[i * 3 + 1] * e[1] + p[i * 3 + 2] * e[2], span = (e, from = -9) => { let lo = 1e9, hi = -1e9; for (let i = 0; i < N; i++) { if (along(i, n) < from * R) continue; const v = along(i, e); lo = Math.min(lo, v); hi = Math.max(hi, v); } return [(lo + hi) / 2, hi - lo, lo, hi]; };
  let area = 1e12, box; for (let k = 0; k < 18; k++) { const co = Math.cos((k * Math.PI) / 36), si = Math.sin((k * Math.PI) / 36), e1 = side.map((x, j) => x * co + up[j] * si), e2 = up.map((x, j) => x * co - side[j] * si), a = span(e1, d.plane.d[4]), b = span(e2, d.plane.d[4]); if (a[1] * b[1] < area * 0.95) { area = a[1] * b[1]; box = { e1, e2, mid: [a[0], b[0]], size: [a[1] + 24, b[1] + 24] }; } }
  const c = span(n), sheet = { ...box, top: c[3] / R + 0.06, bottom: c[2] / R - 0.06 };
  return { name: d.name, p, left, low: span([0, 0, 1])[2], plane: d.plane, sheet, cams: d.cams, view: VIEW[d.name] ?? [-0.8, 0.35] };
}

export async function createCloud(canvas, quality, shapes) {
  const stage = await openStage(canvas, quality), { scene } = stage; scene.environmentIntensity = 0.95;
  const data = shapes.map(decode);

  const ballMat = new MeshStandardMaterial({ roughness: 0.34, metalness: 0.06 }), balls = new InstancedMesh(new IcosahedronGeometry(1, 2), ballMat, N), dots = new InstancedMesh(new IcosahedronGeometry(1, 1), new MeshBasicMaterial({ color: 0x5d82b4 }), N);
  balls.castShadow = balls.receiveShadow = true; for (const m of [balls, dots]) { m.frustumCulled = false; const a = m.instanceMatrix.array; for (let i = 0; i < N; i++) a[i * 16 + 15] = 1; scene.add(m); }
  balls.instanceColor = new InstancedBufferAttribute(new Float32Array(N * 3), 3);
  const put = (m, i, s, x, y, z) => { const a = m.instanceMatrix.array, o = i * 16; a[o] = a[o + 5] = a[o + 10] = s; a[o + 12] = x; a[o + 13] = y; a[o + 14] = z; };

  // ground: a dark round table with a 50 mm grid that fades to black
  const uF = { value: 1 }, ground = new Mesh(new CircleGeometry(1500, 64), new MeshStandardMaterial({ color: 0x1c1f23, roughness: 0.88, metalness: 0.05 })); ground.receiveShadow = true; scene.add(ground);
  ground.material.onBeforeCompile = (s) => {
    s.uniforms.uF = uF; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vG;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvG = position.xy;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vG; uniform float uF;
      float line(vec2 p) { vec2 f = abs(fract(p - .5) - .5), d = fwidth(p), g = 1. - smoothstep(vec2(0.), d * 1.1 + 1e-5, f); return max(g.x, g.y) * (1. - smoothstep(.2, .6, max(d.x, d.y))); }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(.034, .037, .043) * line(vG / 50.);')
      .replace('#include <opaque_fragment>', 'outgoingLight *= uF * smoothstep(760., 130., length(vG));\n#include <opaque_fragment>');
  };

  // the cutting plane: a thin blue sheet with a clear edge
  const sheet = new Group(), glass = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ color: BLUE, transparent: true, opacity: 0, side: DoubleSide, depthWrite: false })), rim = new LineSegments(new BufferGeometry().setAttribute('position', new Float32BufferAttribute([-.5, -.5, 0, .5, -.5, 0, .5, -.5, 0, .5, .5, 0, .5, .5, 0, -.5, .5, 0, -.5, .5, 0, -.5, -.5, 0], 3)), new LineBasicMaterial({ color: BLUE, transparent: true, opacity: 0, depthWrite: false }));
  sheet.add(glass, rim); sheet.renderOrder = 2; scene.add(sheet); const basis = new Matrix4(), v3 = (a) => new Vector3(...a);
  const corner = (A, cut, x, y) => { const s = A.sheet, a = s.mid[0] + x * s.size[0], b = s.mid[1] + y * s.size[1]; return [0, 1, 2].map((j) => s.e1[j] * a + s.e2[j] * b + A.plane.n[j] * cut * R); };

  // one to five cameras, looking at the middle of the shape along the stored directions (drawn closer than in the test)
  const dark = new MeshStandardMaterial({ color: 0x3a3e45, roughness: 0.5, metalness: 0.4 }), lens = new MeshStandardMaterial({ color: 0x0b0c0e, roughness: 0.12, metalness: 0.2 }), cams = [0, 1, 2, 3, 4].map(() => {
    const g = new Group(), body = new Mesh(new BoxGeometry(46, 34, 30), dark), tube = new Mesh(new CylinderGeometry(12, 13, 22, 40), dark), glas = new Mesh(new CylinderGeometry(9.5, 9.5, 2, 40), lens); tube.rotation.x = glas.rotation.x = Math.PI / 2; body.position.z = -20; tube.position.z = 4; glas.position.z = 15.4;
    const a = 118, far = 300, L = []; for (const [x, y] of [[1, 1], [1, -1], [-1, -1], [-1, 1]]) L.push(0, 0, 15, x * a, y * a, far); const cone = new LineSegments(new BufferGeometry().setAttribute('position', new Float32BufferAttribute(L, 3)).setAttribute('color', new Float32BufferAttribute([0, 1, 2, 3].flatMap(() => [.62, .62, .62, 0, 0, 0]), 3)), new LineBasicMaterial({ vertexColors: true }));
    g.add(body, tube, glas, cone); g.visible = false; g.scale.setScalar(0); scene.add(g); return { g, on: 0, to: 0 };
  });

  let A = data[0], q = 0, kind = 0, busy = false, zoom = 0, still = 0, quiet = 0, cut = 1, cutTo = 1, morph = 1, from = null, later = null, sheetOn = 0, dirty = true, jump = true, count = N, sway = 0, swing = 1, way = 0, hold = false, calm = 0; // way: share of the cut that the demonstration has done; hold: the view stays on the whole shape; calm: seconds since the view arrived
  const k = new Float32Array(N), to = new Uint8Array(N), wait = new Float32Array(N), pr = new Float32Array(N), out = new Float32Array(N * 3), now = new Float32Array(A.p), rnd = new Float32Array(N), late = new Float32Array(N), c = new Color();
  let seed = 7; for (let i = 0; i < N; i++) { seed = (seed * 1103515245 + 12345) & 0x7fffffff; rnd[i] = seed / 0x7fffffff; }
  const V = { target: new Vector3(), az: 0, el: 0, dist: 1000, fov: FOV, fit: 0 };

  // ---- the camera ----
  let room = { w: 600, h: 400, f: 900 }, plans = new Map(); const eye = { x: [0, 0], y: [0, 0], z: [0, 0], d: [7, 0], az: [A.view[0], 0], el: [A.view[1], 0] }; // [value, speed]
  const spring = (s, goal, dt, w) => { if (jump) { s[0] = goal; s[1] = 0; return; } const e = Math.exp(-w * dt), x = s[0] - goal, b = s[1] + w * x; s[0] = goal + (x + b * dt) * e; s[1] = (s[1] - w * b * dt) * e; }; // critically damped: no jump in place or speed, no overshoot
  /** the distance at which every ball of the list (x, y, z, radius) lies inside the free part of the picture; up to four numbers for its reach go to `o` */
  function need(L, t, az, el, o) {
    const ca = Math.cos(az), sa = Math.sin(az), ce = Math.cos(el), se = Math.sin(el), kx = room.f / (room.w / 2), ky = room.f / (room.h / 2); let d = 0;
    for (let i = 0; i < L.length; i += 4) { const x = L[i] - t[0], y = L[i + 1] - t[1], z = L[i + 2] - t[2], g = x * ca + y * sa, X = Math.abs(-x * sa + y * ca) + L[i + 3], up = z * ce - g * se, Z = g * ce + z * se; d = Math.max(d, Z + kx * X, Z + ky * (Math.abs(up) + L[i + 3])); if (o) { o[0] = Math.min(o[0], up / (o[2] - Z)); o[1] = Math.max(o[1], up / (o[2] - Z)); } }
    return d;
  }
  const TURNS = [-1, -0.5, 0, 0.5, 1].map((s) => s * SWAY);
  /** what must be in the picture: the whole shape with the cameras, or only the points that are left */
  function plan(close) {
    const key = `${A.name}|${q}|${close}`; let P = plans.get(key); if (P) return P; const L = [], K = A.left[q];
    for (let i = 0; i < N; i++) if (!close || K[i]) L.push(A.p[i * 3], A.p[i * 3 + 1], A.p[i * 3 + 2], BALL);
    if (!close && q > 15) for (let i = 0; i < 21 - q; i++) L.push(...A.cams[i].map((v) => v * CAM), 32);
    // middle: half way between the outermost points along the two horizontal directions of the view, then in height by the projection
    const [az, el] = A.view, ends = (x, y) => { let lo = 1e9, hi = -1e9; for (let i = 0; i < L.length; i += 4) { const v = L[i] * x + L[i + 1] * y; lo = Math.min(lo, v); hi = Math.max(hi, v); } return (lo + hi) / 2; }, r = ends(-Math.sin(az), Math.cos(az)), b = ends(Math.cos(az), Math.sin(az));
    const t = [-Math.sin(az) * r + Math.cos(az) * b, Math.cos(az) * r + Math.sin(az) * b, 0]; let lo = 1e9, hi = -1e9, d = 0; for (let i = 2; i < L.length; i += 4) { lo = Math.min(lo, L[i]); hi = Math.max(hi, L[i]); } t[2] = (lo + hi) / 2;
    for (let pass = 0; pass < 4; pass++) { d = 0; for (const s of TURNS) d = Math.max(d, need(L, t, az + s, el)); if (pass === 3) break; const o = [1e9, -1e9, d]; for (const s of TURNS) need(L, t, az + s, el, o); t[2] += (((o[0] + o[1]) / 2) * d) / Math.cos(el); }
    P = { t, d: d * 1.03, L }; plans.set(key, P); return P;
  }

  function aim() { // per point: how far it lies along the plane normal, and the way it leaves
    const n = A.plane.n, back = [0, 0, 0]; if (kind === 3) for (let i = 0; i < 21 - q; i++) A.cams[i]?.forEach((v, j) => { back[j] -= v; });
    for (let i = 0; i < N; i++) {
      const x = A.p[i * 3], y = A.p[i * 3 + 1], z = A.p[i * 3 + 2]; pr[i] = (x * n[0] + y * n[1] + z * n[2]) / R;
      const d = kind === 2 ? [n[0] * R, n[1] * R, n[2] * R] : kind === 3 ? [back[0] * 60 + x * .3, back[1] * 60 + y * .3, back[2] * 60 + z * .3] : [x, y, z + 40], l = Math.hypot(...d) || 1; for (let j = 0; j < 3; j++) out[i * 3 + j] = d[j] / l;
    }
  }
  function apply(next, instant) {
    const was = kind; q = next; way = 0; hold = false; if (q) kind = Math.floor((q - 1) / 5); aim(); const L = A.left[q], { top } = A.sheet;
    if (kind !== was) cut = top; cutTo = q && kind === 2 ? A.plane.d[q - 11] : top; cut = clamp(cut, A.sheet.bottom, top);
    for (let i = 0; i < N; i++) { const g = L[i] ? 0 : 1; if (g === to[i]) continue; to[i] = g; wait[i] = kind === 2 ? 0 : (kind === 1 ? ((Math.sin(Math.floor(A.p[i * 3] / 70) * 12.9 + Math.floor(A.p[i * 3 + 1] / 70) * 78.2 + Math.floor(A.p[i * 3 + 2] / 70) * 37.7) * 43758.5) % 1 + 1) % 1 : rnd[i]) * (g ? 0.5 : 0.25); }
    cams.forEach((m, i) => { m.to = q > 15 && i < 21 - q ? 1 : 0; }); if (q > 15) cams.forEach((m, i) => { m.g.position.set(...A.cams[i]).multiplyScalar(CAM); m.g.up.set(0, 0, 1); m.g.lookAt(0, 0, 0); });
    still = 0; busy = !instant; dirty = true; if (instant) { for (let i = 0; i < N; i++) { k[i] = to[i]; wait[i] = 0; } cut = cutTo; still = quiet = 9; zoom = q ? 1 : 0; jump = true; cams.forEach((m) => { m.on = m.to; }); }
  }
  /** setting: 0 complete, 1-5 random, 6-10 patches, 11-15 plane, 16-20 five to one views. While a new shape is forming, the setting waits. */
  function set(next, instant = false) { if (!instant && (morph < 1 || later !== null)) { later = next || null; return; } later = null; apply(next, instant); }
  /** another shape: its points come from the last one; it stands complete for a moment, then it loses its points */
  function shape(i, next, instant = false) {
    const u = stage.user; eye.az[0] += u.az; eye.el[0] = clamp(eye.el[0] + u.el, 0.06, 1.45); u.az = u.el = u.vaz = u.vel = 0; eye.az[0] = A.view[0] + Math.atan2(Math.sin(eye.az[0] - A.view[0]), Math.cos(eye.az[0] - A.view[0])); swing = Math.max(swing, 0.001);
    A = data[i]; cut = cutTo = A.sheet.top; later = null;
    if (instant) { from = null; morph = 1; now.set(A.p); apply(next, true); return; }
    from = Float32Array.from(now); morph = 0; const { low } = A; let high = -1e9; for (let j = 0; j < N; j++) high = Math.max(high, A.p[j * 3 + 2]); for (let j = 0; j < N; j++) late[j] = 0.3 * ((A.p[j * 3 + 2] - low) / (high - low)) + 0.12 * rnd[j]; // from the foot up
    apply(0, false); later = next || null;
  }

  const n3 = new Vector3(), O = new Vector3();
  /** drift: speed of the slow turning; demo: the demonstration runs, with cuts of equal length and a camera that stands still */
  function frame(dt, { drift = 0, demo = false } = {}) {
    still += dt; if (morph < 1) { morph = Math.min(1, morph + dt / MORPH); dirty = true; still = 0; } else if (later !== null && still > 0.05) { const next = later; later = null; apply(next, false); }
    if (from) { for (let i = 0; i < N; i++) { const u = smooth(clamp((morph - late[i]) / 0.58)); for (let j = 0; j < 3; j++) now[i * 3 + j] = lerp(from[i * 3 + j], A.p[i * 3 + j], u); } if (morph >= 1) { from = null; now.set(A.p); } }
    if (demo && kind === 2 && q && way < 1) { way = Math.min(1, way + dt / CUT); cut = way < 1 ? lerp(A.sheet.top, cutTo, smooth(way)) : cutTo; dirty = true; }
    else if (cut !== cutTo) { const v = ((A.sheet.top - A.sheet.bottom) / SWEEP) * dt; cut = Math.abs(cutTo - cut) <= v ? cutTo : cut + Math.sign(cutTo - cut) * v; dirty = true; }
    // points that change
    busy = false; for (let i = 0; i < N; i++) { if (k[i] === to[i]) continue; busy = true; if (kind === 2 && q ? (to[i] ? pr[i] < cut : pr[i] > cut) : (wait[i] -= dt) > 0) continue; k[i] = to[i] ? Math.min(1, k[i] + dt / 0.35) : Math.max(0, k[i] - dt / 0.3); }
    // the view: whole shape while something changes, then what the network gets
    quiet = busy || morph < 1 ? 0 : quiet + dt; const close = q && later === null && !hold && (way > 0.72 || quiet > (kind === 3 ? 0.8 : REST)) ? 1 : 0, was = zoom; zoom = clamp(zoom + (close > zoom ? dt / (way ? CLOSE : 1.1) : close < zoom ? -dt / 0.5 : 0)); calm = zoom < 1 ? 0 : calm + dt; const z = smooth(zoom); if (busy || was !== zoom) dirty = true;
    if (dirty) {
      const col = balls.instanceColor.array; count = 0; for (let i = 0; i < N; i++) {
        const e = k[i], u = e * e * (3 - 2 * e), x = now[i * 3], y = now[i * 3 + 1], w = now[i * 3 + 2], g = 125 * u; if (e < 0.5) count++; put(balls, i, BALL * (1 - u) * (1 + 0.25 * Math.sin(Math.PI * Math.min(1, e * 2))), x + out[i * 3] * g, y + out[i * 3 + 1] * g, w + out[i * 3 + 2] * g); put(dots, i, DOT * smooth(e * 2 - 1) * (1 - z), x, y, w);
        c.lerpColors(GOLD, BLUE, from ? 0 : clamp(e * 4)); /* another shape forms in gold: blue is only what is taken away */ col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
      }
      balls.instanceMatrix.needsUpdate = dots.instanceMatrix.needsUpdate = balls.instanceColor.needsUpdate = true; dirty = morph < 1;
    }
    const floor = A.low - BALL - (A.name === 'airplane' ? 70 : 0); ground.position.z = jump ? floor : ground.position.z + (floor - ground.position.z) * (1 - Math.exp(-dt * 5)); uF.value = 1 - z; ground.visible = z < 1;
    sheetOn = jump ? +(kind === 2 && q > 0) : clamp(sheetOn + (kind === 2 && q && morph >= 1 ? dt * 4 : -dt * 4)); const a = sheetOn * (1 - z) * (kind === 2 && q ? 1 : clamp(((A.sheet.top - cut) / (A.sheet.top - A.sheet.bottom)) * 5)); sheet.visible = a > 0.003; if (sheet.visible) { const s = A.sheet; basis.makeBasis(v3(s.e1), v3(s.e2), n3.fromArray(A.plane.n)); sheet.quaternion.setFromRotationMatrix(basis); sheet.position.set(...corner(A, cut, 0, 0)); sheet.scale.set(s.size[0], s.size[1], 1); glass.material.opacity = 0.15 * a; rim.material.opacity = 0.85 * a; }
    for (const m of cams) { m.on = clamp(m.on + (m.to ? dt * 2.5 : -dt * 4)); m.g.visible = m.on > 0 && z < 0.98; m.g.scale.setScalar(Math.max(1e-3, smooth(m.on) * (1 - z))); }
    // the camera follows its plan, from the whole shape to what is left; a visitor who turns the shape gets more distance where the shape needs it, and the sway rests
    const u = stage.user, turned = Math.abs(u.az) + Math.abs(u.el) > 0.004 || u.held; swing = clamp(swing + (turned || demo ? -dt * 1.5 : dt * 0.6)); if (demo && !swing) sway = 0; sway += drift * dt; const sw = SWAY * smooth(swing) * Math.sin((sway / PERIOD) * 2 * Math.PI), P = plan(0), Q = plan(1);
    spring(eye.az, A.view[0], dt, 3); spring(eye.el, A.view[1], dt, 3); V.az = eye.az[0] + sw; V.el = eye.el[0]; const far = (g) => Math.log(turned ? Math.max(g.d, need(g.L, g.t, V.az + u.az, clamp(V.el + u.el, 0.06, 1.45)) * 1.03) : g.d);
    const w = way && morph >= 1 ? 24 : 7; [eye.x, eye.y, eye.z].forEach((s, j) => spring(s, lerp(P.t[j], Q.t[j], z), dt, w)); spring(eye.d, lerp(far(P), far(Q), z), dt, w); jump = false; V.target.set(eye.x[0], eye.y[0], eye.z[0]); V.dist = Math.exp(eye.d[0]); stage.look(V, dt); stage.light(O, R * 1.15); stage.render();
  }
  stage.leave(0.001); shape(0, 0, true);
  return {
    stage, data, set, shape, frame, get q() { return q; }, get zoom() { return zoom; }, /** points left at this moment */ get count() { return count; }, /** points are still leaving or coming back */ get busy() { return busy || morph < 1 || later !== null; },
    /** first picture of the demonstration: the whole shape, and the sheet stands where the cut begins */ begin() { zoom = still = quiet = sway = swing = 0; jump = dirty = true; },
    /** a still picture: what is left, the places of the points that are gone, and the sheet; the view does not close in */ open() { zoom = 0; hold = jump = dirty = true; },
    /** the view has closed in on what is left and stands still */ get there() { return q > 0 && calm > 0.12; },
    /** size of the picture and its free part (x0, y0, x1, y1), in CSS pixels */
    room(W, H, x0, y0, x1, y1) { room = { w: x1 - x0, h: y1 - y0, f: H / 2 / Math.tan((FOV * Math.PI) / 360) }; plans = new Map(); jump = true; const { camera } = stage; camera.setViewOffset(W, H, W / 2 - (x0 + x1) / 2, H / 2 - (y0 + y1) / 2, W, H); camera.updateProjectionMatrix(); },
    get el() { return eye.el[0]; }, get dist() { return V.dist; },
    async warm() { await stage.prepare(); },
    dispose() { for (const m of [ballMat, dots.material, ground.material, glass.material, rim.material, dark, lens]) m.dispose(); stage.dispose(); },
  };
}
