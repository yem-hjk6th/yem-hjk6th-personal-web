// Three columns, one per way of losing points. The height of a column is the share of all test shapes that the network still names correctly;
// on top stands one test shape with the points it has left. The points it loses turn blue and fall to the foot of the column: the same number in all three.
// World: mm, z up; 100% = 300 mm.
import { BoxGeometry, BufferGeometry, CircleGeometry, Color, Float32BufferAttribute, IcosahedronGeometry, InstancedBufferAttribute, InstancedMesh, LineBasicMaterial, LineSegments, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { createStage } from '../printcell/stage.js';
import { N, decode } from '../cloudtest/scene.js';
import { clamp, lerp, smooth } from '../printcell/pack.js';

const GOLD = new Color(0xf2b93b), BLUE = new Color(0x86b4f5), SCALE = 0.43, BALL = 3.15, SPACE = 292, FULL = 3, WIDE = 132, FOV = 19, EL = 0.3; // SPACE between two columns; FULL mm per percent
export const START = [1, 6, 11]; // the first setting of each way: at random, in patches, plane

export function createColumns(canvas, quality, shape) {
  const stage = createStage(canvas, quality), { scene } = stage, A = decode(shape), M = N * 3; scene.environmentIntensity = 0.95;
  const ground = new Mesh(new CircleGeometry(2200, 72), new MeshStandardMaterial({ color: 0x1c1f23, roughness: 0.88, metalness: 0.05 })); ground.receiveShadow = true; scene.add(ground);
  ground.material.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vG;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvG = position.xy;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vG;
      float line(vec2 p) { vec2 f = abs(fract(p - .5) - .5), d = fwidth(p), g = 1. - smoothstep(vec2(0.), d * 1.1 + 1e-5, f); return max(g.x, g.y) * (1. - smoothstep(.2, .6, max(d.x, d.y))); }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(.034, .037, .043) * line(vG / 50.);')
      .replace('#include <opaque_fragment>', 'outgoingLight *= smoothstep(720., 160., length(vG * vec2(.62, 1.)));\n#include <opaque_fragment>');
  };
  // the columns: a mark every 10%, a stronger one at 50%; what the training adds is light
  const cols = [0, 1, 2].map((i) => {
    const uGain = { value: 1e4 }, uMore = { value: 0 }, mat = new MeshStandardMaterial({ color: 0x59606a, roughness: 0.5, metalness: 0.1 }), mesh = new Mesh(new BoxGeometry(WIDE, WIDE, 1).translate(0, 0, 0.5), mat); mesh.castShadow = mesh.receiveShadow = true; mesh.position.x = (i - 1) * SPACE; scene.add(mesh); mat.customProgramCacheKey = () => 'column';
    mat.onBeforeCompile = (s) => {
      s.uniforms.uGain = uGain; s.uniforms.uMore = uMore; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vZ;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvZ = (modelMatrix * vec4(position, 1.)).z;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vZ; uniform float uGain, uMore;\nfloat mark(float p) { float d = fwidth(p); return (1. - smoothstep(0., d * 1.2 + 1e-5, abs(fract(p - .5) - .5))) * (1. - smoothstep(.2, .6, d)); }')
        .replace('#include <color_fragment>', '#include <color_fragment>\nfloat gain = smoothstep(uGain - .4, uGain + .4, vZ) * uMore; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.78, .81, .86), gain);')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += mix(vec3(-.03), vec3(-.10), gain) * max(mark(vZ / 30.) * .8, mark(vZ / 150.) * 2.4) * step(1., vZ);');
    };
    const h = WIDE / 2 + 1.5, P = [[-h, -h], [h, -h], [h, h], [-h, h]], L = P.flatMap((a, k) => [...a, 0, ...P[(k + 1) % 4], 0]), ring = new LineSegments(new BufferGeometry().setAttribute('position', new Float32BufferAttribute(L, 3)), new LineBasicMaterial({ color: 0x9aa1ab, transparent: true, opacity: 0.8 })); ring.position.x = mesh.position.x; scene.add(ring);
    return { mesh, mat, uGain, uMore, ring, h: [0, 0] };
  });
  const mat = new MeshStandardMaterial({ roughness: 0.34, metalness: 0.06 }), balls = new InstancedMesh(new IcosahedronGeometry(1, quality.fine ? 2 : 1), mat, M); balls.castShadow = balls.receiveShadow = true; balls.frustumCulled = false; balls.instanceColor = new InstancedBufferAttribute(new Float32Array(M * 3), 3); scene.add(balls);
  const B = balls.instanceMatrix.array, C = balls.instanceColor.array; for (let i = 0; i < M; i++) { B[i * 16] = B[i * 16 + 5] = B[i * 16 + 10] = BALL; B[i * 16 + 15] = 1; }

  // where a lost point comes to lie: around the foot, in a low heap; every column has the same places
  const lie = new Float32Array(N * 3), late = new Float32Array(N); { let s = 5; const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }, q = WIDE / 2 + 5; for (let i = 0; i < N; i++) { const side = Math.floor(rnd() * 4), out = Math.abs(rnd() + rnd() - 1) * 66, along = (rnd() * 2 - 1) * (q + out * 0.75), up = BALL + Math.floor(rnd() ** 1.6 * 4.2 * (1 - out / 66)) * BALL * 1.7; const [x, y] = [[along, -q - out], [q + out, along], [along, q + out], [-q - out, along]][side]; lie.set([x, y, up], i * 3); late[i] = rnd(); } }

  const gone = new Float32Array(M), to = new Uint8Array(M), wait = new Float32Array(M), top = [0, 0, 0], goal = [0, 0, 0], gain = [1e4, 1e4, 1e4], foot = [0, 0, 0], col = new Color(), O = new Vector3(0, 0, 150), low = A.low * SCALE - BALL; let clock = 0, moving = false, jump = true;
  const V = { target: new Vector3(0, 0, 150), az: -Math.PI / 2, el: EL, dist: 900, fov: FOV, fit: 0 };
  /** level 0..5; heights in percent for the network on show; before: percent of the network it is compared with, or null; full: percent for complete shapes */
  function set(level, heights, before, full, instant = false) {
    for (let k = 0; k < 3; k++) { goal[k] = heights[k] * FULL; gain[k] = before ? before[k] * FULL : null; foot[k] = full * FULL; const K = level ? A.left[START[k] + level - 1] : A.left[0]; for (let i = 0; i < N; i++) { const j = k * N + i, g = K[i] ? 0 : 1; if (g !== to[j]) { to[j] = g; wait[j] = late[i] * (g ? 0.5 : 0.25); } if (instant) { gone[j] = g; wait[j] = 0; } } }
    if (instant) jump = true;
  }
  function frame(dt, { drift = 1 } = {}) {
    clock += dt * drift; const w = 5, e = Math.exp(-w * dt), turn = 0.42 * Math.sin((clock / 16) * 2 * Math.PI) - 0.5, ca = Math.cos(turn), sa = Math.sin(turn); moving = false;
    cols.forEach((c, k) => { const x = c.h[0] - goal[k], b = c.h[1] + w * x; if (jump) { c.h[0] = goal[k]; c.h[1] = 0; } else { c.h[0] = goal[k] + (x + b * dt) * e; c.h[1] = (c.h[1] - w * b * dt) * e; } if (Math.abs(c.h[0] - goal[k]) > 0.2) moving = true; top[k] = c.h[0]; c.mesh.scale.z = Math.max(1, top[k]); c.ring.position.z = foot[k]; const more = gain[k] === null || gain[k] >= 1e4 ? 0 : 1; if (more) c.uGain.value = jump || c.uMore.value < 0.01 ? gain[k] : c.uGain.value + (gain[k] - c.uGain.value) * (1 - Math.exp(-dt * 5)); c.uMore.value = jump ? more : c.uMore.value + (more - c.uMore.value) * (1 - Math.exp(-dt * 8)); if (Math.abs(more - c.uMore.value) > 0.01) moving = true; });
    for (let k = 0; k < 3; k++) for (let i = 0; i < N; i++) {
      const j = k * N + i, o = j * 16; if (gone[j] !== to[j]) { moving = true; if ((wait[j] -= dt) <= 0) gone[j] = to[j] ? Math.min(1, gone[j] + dt / 0.75) : Math.max(0, gone[j] - dt / 0.6); }
      const u = gone[j], x = A.p[i * 3] * SCALE, y = A.p[i * 3 + 1] * SCALE, z = A.p[i * 3 + 2] * SCALE - low + top[k], X = x * ca - y * sa, Y = x * sa + y * ca, s = to[j] ? u : smooth(u), h = to[j] ? u * u : smooth(u), side = Math.min(1, s * 1.35); // the fall: sideways at a steady pace, down faster and faster
      B[o + 12] = lerp(X, lie[i * 3], side) + (k - 1) * SPACE; B[o + 13] = lerp(Y, lie[i * 3 + 1], side); B[o + 14] = lerp(z, lie[i * 3 + 2], h); col.lerpColors(GOLD, BLUE, clamp(u * 5)); C[j * 3] = col.r; C[j * 3 + 1] = col.g; C[j * 3 + 2] = col.b;
    }
    balls.instanceMatrix.needsUpdate = balls.instanceColor.needsUpdate = true; jump = false; stage.look(V, dt); stage.light(O, 470); stage.render();
  }
  stage.leave(0.001);
  return {
    stage, set, frame, get moving() { return moving; }, rest() { clock = 0; }, get el() { return EL; },
    /** the three columns stand in the middle of three equal parts of the picture; y0, y1: the free height in CSS pixels */
    room(W, H, y0, y1) { const f = H / 2 / Math.tan((FOV * Math.PI) / 360), d = (3 * f * SPACE) / W, ce = Math.cos(EL), se = Math.sin(EL), tall = 100 * FULL + 95, y = (h, depth) => (f * (h * ce - depth * se)) / (d - depth * ce - h * se); let t = 150; for (let i = 0; i < 6; i++) t += (((y(tall - t, 0) + y(-t, 150)) / 2) * d) / f / ce; const need = y(tall - t, 0) - y(-t, 150), far = Math.max(1, need / (y1 - y0)); V.dist = d * far; V.target.set(0, 0, t); const { camera } = stage; camera.setViewOffset(W, H, 0, H / 2 - (y0 + y1) / 2, W, H); camera.updateProjectionMatrix(); return 1 / far; },
    async warm() { await stage.renderer.compileAsync(scene, stage.camera); },
    dispose() { for (const m of [mat, ground.material, ...cols.flatMap((c) => [c.mat, c.ring.material])]) m.dispose(); stage.dispose(); },
  };
}
