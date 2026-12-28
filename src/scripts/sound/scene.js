// Delay loops as rings on a dark table. A string is a ring of balls, one per sample, whose height is the value; a comb filter is a ring of bars,
// one per half millisecond, whose height is the loudness. The place that is being written goes round (blue sheet); what it has just written is pale.
// The rings are read from finished arrays, so the picture at a moment is the state of the loop at that moment. World: mm, z up.
import { BoxGeometry, BufferGeometry, CircleGeometry, Color, DoubleSide, Float32BufferAttribute, Group, IcosahedronGeometry, InstancedBufferAttribute, InstancedMesh, LineBasicMaterial, LineLoop, LineSegments, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, Vector3 } from 'three';
import { openStage } from '../printcell/stage.js';
import { clamp, lerp, smooth } from '../printcell/pack.js';

const GOLD = new Color(0xf2b93b), REST = new Color(0x57471f), FRESH = new Color(0xfff6df), BLUE = new Color(0x86b4f5), FOV = 30, CAP = 1100, TAU = 2 * Math.PI, NONE = new Float32Array(0);

export async function createRings(canvas, quality, kind) {
  const stage = await openStage(canvas, quality), { scene } = stage, bars = kind === 'combs'; scene.environmentIntensity = 0.95;
  const PITCH = bars ? 5.2 : 9, UP = bars ? 118 : 66, MID = bars ? 1.5 : 86, BALL = 3.9; // distance along the ring, height of the value 1, level of the value 0

  const ground = new Mesh(new CircleGeometry(1500, 64), new MeshStandardMaterial({ color: 0x1c1f23, roughness: 0.88, metalness: 0.05 })); ground.receiveShadow = true; scene.add(ground);
  ground.material.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vG;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvG = position.xy;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vG;
      float line(vec2 p) { vec2 f = abs(fract(p - .5) - .5), d = fwidth(p), g = 1. - smoothstep(vec2(0.), d * 1.1 + 1e-5, f); return max(g.x, g.y) * (1. - smoothstep(.2, .6, max(d.x, d.y))); }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(.034, .037, .043) * line(vG / 50.);')
      .replace('#include <opaque_fragment>', 'outgoingLight *= smoothstep(560., 110., length(vG));\n#include <opaque_fragment>');
  };
  const mat = new MeshStandardMaterial({ roughness: 0.36, metalness: 0.06 }), thin = new MeshStandardMaterial({ roughness: 0.6, metalness: 0.05 });
  const body = new InstancedMesh(bars ? new BoxGeometry(1, 1, 1).translate(0, 0, 0.5) : new IcosahedronGeometry(1, 2), mat, CAP), stem = bars ? null : new InstancedMesh(new BoxGeometry(1, 1, 1).translate(0, 0, 0.5), thin, CAP);
  for (const m of [body, stem]) if (m) { m.castShadow = true; m.receiveShadow = m === body; m.frustumCulled = false; m.instanceColor = new InstancedBufferAttribute(new Float32Array(CAP * 3), 3); scene.add(m); }

  const col = new Color(), dim = new Color(), O = new Vector3();
  let rings = [], room = { w: 600, h: 400, f: 900 }, goal = null, jump = true, sway = 0; const cam = { z: [0, 0], d: [6.5, 0] }, V = { target: new Vector3(), az: 0, el: 0.6, dist: 900, fov: FOV, fit: 0 };
  const spring = (s, to, dt, w) => { if (jump) { s[0] = to; s[1] = 0; return; } const e = Math.exp(-w * dt), x = s[0] - to, b = s[1] + w * x; s[0] = to + (x + b * dt) * e; s[1] = (s[1] - w * b * dt) * e; };

  // per ring: a rest line and the sheet at the place being written
  const parts = []; const part = (i) => parts[i] ?? (parts[i] = (() => {
    const g = new Group(), glass = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ color: BLUE, transparent: true, opacity: 0, side: DoubleSide, depthWrite: false })), rim = new LineSegments(new BufferGeometry().setAttribute('position', new Float32BufferAttribute([-.5, -.5, 0, .5, -.5, 0, .5, -.5, 0, .5, .5, 0, .5, .5, 0, -.5, .5, 0, -.5, .5, 0, -.5, -.5, 0], 3)), new LineBasicMaterial({ color: BLUE, transparent: true, opacity: 0, depthWrite: false })), P = []; g.add(glass, rim); g.rotation.x = Math.PI / 2; g.renderOrder = 2;
    for (let k = 0; k < 160; k++) P.push(Math.cos((k / 160) * TAU), Math.sin((k / 160) * TAU), 0); const rest = new LineLoop(new BufferGeometry().setAttribute('position', new Float32BufferAttribute(P, 3)), new LineBasicMaterial({ color: 0x6d7178, transparent: true, opacity: 0.55 })), turn = new Group(); turn.add(g); scene.add(turn, rest); return { turn, g, glass, rim, rest, gate: 0 };
  })());

  /** rings: [{ count, data }]; data[j] is the value written at step j, cell j mod count. A ring keeps its place in the list and grows or shrinks to its new size; the others come and go. */
  function set(next) {
    const last = rings; rings = next.map((r, i) => { const R = (r.count * PITCH) / TAU, l = last[i]; return { ...r, R, radius: l && !jump ? l.radius : R, size: l || jump ? l?.size ?? 1 : 0 }; }); if (!jump) for (let i = next.length; i < last.length; i++) rings.push({ ...last[i], data: NONE, gone: true });
    goal = { R: Math.max(...next.map((r) => (r.count * PITCH) / TAU)) + 12, low: bars ? 0 : MID - UP * 0.95, top: MID + UP * (bars ? 1 : 0.95) }; plan();
  }
  let want = { z: 0, d: 900 };
  function plan(el = V.el) { // the whole ring, from its lowest to its highest value, inside the free part of the picture
    if (!goal) return; const ce = Math.cos(el), se = Math.sin(el), kx = room.f / (room.w / 2), ky = room.f / (room.h / 2); let z = (goal.low + goal.top) / 2, d = 0;
    for (let pass = 0; pass < 5; pass++) { d = 0; let lo = 1e9, hi = -1e9; const P = []; for (let a = 0; a < 24; a++) for (const h of [goal.low - z, goal.top - z]) { const c = Math.cos((a / 24) * TAU) * goal.R, s = Math.sin((a / 24) * TAU) * goal.R, X = Math.abs(s), Y = h * ce - c * se, Z = c * ce + h * se; P.push([Y, Z]); d = Math.max(d, Z + kx * X, Z + ky * Math.abs(Y)); } for (const [Y, Z] of P) { lo = Math.min(lo, Y / (d - Z)); hi = Math.max(hi, Y / (d - Z)); } if (pass < 4) z += (((lo + hi) / 2) * d) / ce; }
    want = { z, d: d * 1.02 };
  }

  /** at: step reached by each ring (fractions allowed); speed: steps per second of watching; lift: 0 flat, 1 full height */
  function frame(dt, at, speed, { lift = 1, drift = 1 } = {}) {
    let k = 0; const ease = jump ? 1 : 1 - Math.exp(-dt * 7); rings.forEach((r) => { r.radius += (r.R - r.radius) * ease; r.size += ((r.gone ? 0 : 1) - r.size) * ease; }); while (rings.at(-1)?.gone && rings.at(-1).size < 0.02) rings.pop();
    const A = body.instanceMatrix.array, B = stem?.instanceMatrix.array, C = body.instanceColor.array, D = stem?.instanceColor.array;
    rings.forEach((r, i) => {
      const n = r.gone ? 0 : at[i], v = r.gone ? 0 : speed[i], big = r.size, rounds = v / r.count, fade = 1 / Math.max(0.045, Math.min(0.12, 0.35 / Math.max(rounds, 0.01))), glow = clamp((18 - rounds) / 8), c0 = (r.origin ?? 0) % r.count, last = Math.floor(n) - 1; let e = 0;
      for (let j = 0; j < r.count; j++) { const m = last - j; if (m >= 0) e += (r.data[m] ?? 0) ** 2; } e = Math.sqrt(e / r.count) * Math.min(1, lift); dim.lerpColors(REST, GOLD, smooth(clamp(1 + (20 * Math.log10(e + 1e-5) + 9) / 34)));
      for (let c = 0; c < r.count && k < CAP; c++, k++) {
        const m = last < c ? -1 : c + r.count * Math.floor((last - c) / r.count), age = m < 0 ? 9 : (n - 1 - m) / Math.max(v, 1e-6), now = m < 0 ? 0 : r.data[m] ?? 0, old = m >= r.count ? r.data[m - r.count] ?? 0 : 0, u = smooth(clamp(age * fade)), val = lerp(old, now, u) * lift, a = ((c - c0 + 0.5) / r.count) * TAU - Math.PI / 2, x = Math.cos(a) * r.radius, y = Math.sin(a) * r.radius, o = k * 16, h = Math.abs(val) * UP;
        col.lerpColors(dim, FRESH, m < 0 ? 0 : 0.9 * glow * Math.exp((-8 * (n - 1 - m)) / r.count)); C[k * 3] = col.r; C[k * 3 + 1] = col.g; C[k * 3 + 2] = col.b;
        if (bars) { const ca = Math.cos(a), sa = Math.sin(a), w = 3.6; A[o] = ca * w * 1.5 * big; A[o + 1] = sa * w * 1.5 * big; A[o + 4] = -sa * w * big; A[o + 5] = ca * w * big; A[o + 10] = Math.max(1.2, h); A[o + 12] = x; A[o + 13] = y; A[o + 14] = 0; A[o + 15] = 1; } else {
          const z = MID + val * UP; A[o] = A[o + 5] = A[o + 10] = BALL * big; A[o + 12] = x; A[o + 13] = y; A[o + 14] = z; A[o + 15] = 1; B[o] = B[o + 5] = 1.3; B[o + 10] = Math.max(0.01, h); B[o + 12] = x; B[o + 13] = y; B[o + 14] = MID + Math.min(0, val * UP); B[o + 15] = 1; D[k * 3] = dim.r * 0.55; D[k * 3 + 1] = dim.g * 0.55; D[k * 3 + 2] = dim.b * 0.55;
        }
      }
      const p = part(i), a = (((n - c0) % r.count) / r.count) * TAU, on = lift * clamp((6 - rounds) / 3); p.gate = jump ? on : p.gate + (on - p.gate) * (1 - Math.exp(-dt * 8)); p.turn.rotation.z = a - Math.PI / 2; p.g.position.set(r.radius, 0, bars ? UP * 0.42 : MID); p.g.scale.set(bars ? 13 : 34, bars ? UP * 0.84 : UP * 2.1, 1); p.glass.material.opacity = 0.2 * p.gate; p.rim.material.opacity = 0.9 * p.gate; p.turn.visible = p.gate > 0.01; p.rest.visible = true; p.rest.scale.setScalar(r.radius); p.rest.position.z = bars ? 0.4 : MID; p.rest.material.opacity = 0.55 * big;
    });
    for (let i = rings.length; i < parts.length; i++) parts[i].rest.visible = parts[i].turn.visible = false;
    body.count = k; body.instanceMatrix.needsUpdate = body.instanceColor.needsUpdate = true; if (stem) { stem.count = k; stem.instanceMatrix.needsUpdate = stem.instanceColor.needsUpdate = true; }
    sway += dt * drift; const u = stage.user; if (Math.abs(u.el) > 0.004) plan(clamp(V.el + u.el, 0.06, 1.45)); spring(cam.z, want.z, dt, 3.6); spring(cam.d, Math.log(want.d), dt, 3.6); jump = false; V.target.set(0, 0, cam.z[0]); V.dist = Math.exp(cam.d[0]); V.az = -Math.PI / 2 + 0.16 * Math.sin((sway / 18) * TAU); stage.look(V, dt); stage.light(O.set(0, 0, 40), 330); stage.render();
  }
  stage.leave(0.001);
  return {
    stage, set, frame, get el() { return V.el; }, /** the next picture starts from its place, without a way there */ cut() { jump = true; }, rest() { sway = 0; },
    room(W, H, x0, y0, x1, y1) { room = { w: x1 - x0, h: y1 - y0, f: H / 2 / Math.tan((FOV * Math.PI) / 360) }; plan(); jump = true; const { camera } = stage; camera.setViewOffset(W, H, W / 2 - (x0 + x1) / 2, H / 2 - (y0 + y1) / 2, W, H); camera.updateProjectionMatrix(); },
    async warm() { rings.forEach((_, i) => part(i)); await stage.prepare(); },
    dispose() { for (const m of [mat, thin, ground.material, ...parts.flatMap((p) => [p.glass.material, p.rim.material, p.rest.material])]) m.dispose(); stage.dispose(); },
  };
}
