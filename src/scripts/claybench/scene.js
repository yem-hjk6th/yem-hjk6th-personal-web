// A nozzle that stands still, a board that passes under it, and the clay bead it leaves behind (toward -x).
// Units: the bead is 10 wide when the speeds match. Its width is the only quantity shown; the height stays the same,
// except that a strand narrower than it is high is drawn round.
import { BoxGeometry, BufferAttribute, BufferGeometry, DataTexture, DoubleSide, LatheGeometry, LinearFilter, LinearMipmapLinearFilter, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, RedFormat, RepeatWrapping, Vector2, Vector3 } from 'three';
import { openStage } from '../printcell/stage.js';
import { clamp, lerp, smooth } from '../printcell/pack.js';

export const WIDTH = 10, HEIGHT = 5;
const PACE = 1.2; // board units per mm of robot travel
const STEP = 0.75, TRAIL = 236, NOSE = 12, ROWS = NOSE + TRAIL, SIDES = 19, GRID = 50, SKIN = 64;
// cross-section of a bead pressed onto the board: across -1..1, height 0..1
const PROFILE = Array.from({ length: SIDES }, (_, i) => { const a = Math.PI * (1 - i / (SIDES - 1)), c = Math.cos(a), s = Math.abs(Math.sin(a)); return [Math.sign(c) * Math.abs(c) ** 0.86, i % (SIDES - 1) ? s ** 0.9 : 0]; });

function grain() { // tileable grey noise, drawn out along the bead
  const W = 256, H = 128; let s = 5; const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  const layer = (nx, ny) => { const g = Float32Array.from({ length: nx * ny }, rnd), at = (a, b) => g[(b % ny) * nx + (a % nx)]; return (u, v) => { const x = u * nx, y = v * ny, i = Math.floor(x), j = Math.floor(y), fx = smooth(x - i), fy = smooth(y - j); return lerp(lerp(at(i, j), at(i + 1, j), fx), lerp(at(i, j + 1), at(i + 1, j + 1), fx), fy); }; };
  const L = [[layer(4, 9), 0.4], [layer(22, 20), 0.25], [layer(128, 64), 0.35]], d = new Uint8Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) d[j * W + i] = 255 * L.reduce((q, [f, k]) => q + k * f(i / W, j / H), 0);
  const t = new DataTexture(d, W, H, RedFormat); t.wrapS = t.wrapT = RepeatWrapping; t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}

// board and bead fade into the black of the page at both ends
const GLSL = /* glsl */`
uniform float uB; varying vec3 vMm;
float ends(float x) { return smoothstep(-150., -110., x) * (1. - smoothstep(30., 74., x)); }
`;
const patch = (m, uniforms, decl, body) => {
  m.customProgramCacheKey = () => body;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vMm;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMm = (modelMatrix * vec4(position, 1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${GLSL}${decl}`).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${body}`)
      .replace('#include <opaque_fragment>', 'outgoingLight *= ends(vMm.x);\n#include <opaque_fragment>');
  };
  return m;
};
const lathe = (pts) => { const g = new LatheGeometry(pts.map(([r, z]) => new Vector2(r, z)), 96); g.rotateX(Math.PI / 2); return g; };

export async function createBench(canvas, quality) {
  const stage = await openStage(canvas, quality), { scene } = stage, uB = { value: 0 }, tex = grain();
  const board = new Mesh(new BoxGeometry(300, 96, 5), patch(new MeshStandardMaterial({ color: 0x26272b, roughness: 0.78, metalness: 0.05 }), { uB }, /* glsl */`
float grid(vec2 p, float w) { vec2 f = abs(fract(p - .5) - .5), d = fwidth(p); vec2 g = 1. - smoothstep(vec2(0.), d * w + 1e-5, f); return max(g.x, g.y) * (1. - smoothstep(.25, .6, max(d.x, d.y))); }
`, /* glsl */`
  vec2 q = vec2(vMm.x + uB, vMm.y); float top = step(-.01, vMm.z), aa = fwidth(vMm.y) + 1e-4, lane = 1. - smoothstep(-aa, aa, abs(vMm.y) - ${(WIDTH / 2 - 0.12).toFixed(2)}); // the lane is as wide as the bead when the speeds match
  totalEmissiveRadiance += vec3(.085, .088, .095) * (grid(q / 50., 1.1) * .55 + grid(q / 10., 1.) * .26) * top * (1. - lane) + vec3(.075, .077, .082) * lane * top; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.125, .128, .136), lane * top);
`)); board.position.set(-60, 0, -2.5); board.receiveShadow = true;

  const clay = patch(new MeshPhysicalMaterial({ color: 0x8d543c, roughness: 0.66, clearcoat: 0.3, clearcoatRoughness: 0.42, bumpMap: tex, bumpScale: 1.1 }), { uB }, '', '');
  const pos = new Float32Array(ROWS * SIDES * 3), nor = new Float32Array(ROWS * SIDES * 3), uv = new Float32Array(ROWS * SIDES * 2), idx = [];
  for (let i = 0; i < ROWS - 1; i++) for (let j = 0; j < SIDES - 1; j++) { const a = i * SIDES + j, b = a + SIDES; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const geo = new BufferGeometry(); geo.setAttribute('position', new BufferAttribute(pos, 3)); geo.setAttribute('normal', new BufferAttribute(nor, 3)); geo.setAttribute('uv', new BufferAttribute(uv, 2)); geo.setIndex(idx);
  const bead = new Mesh(geo, clay); bead.frustumCulled = false; bead.castShadow = bead.receiveShadow = true;

  // clay between the opening and a strand thinner than it
  const RING = 28, neckPos = new Float32Array(RING * 2 * 3), neckNor = new Float32Array(RING * 2 * 3), neckIdx = [];
  for (let i = 0; i < RING; i++) { const n = (i + 1) % RING; neckIdx.push(i, n, RING + i, RING + i, n, RING + n); }
  const neckGeo = new BufferGeometry(); neckGeo.setAttribute('position', new BufferAttribute(neckPos, 3)); neckGeo.setAttribute('normal', new BufferAttribute(neckNor, 3)); neckGeo.setAttribute('uv', new BufferAttribute(new Float32Array(RING * 4).map((_, i) => (i % 2 ? (i >> 1) / RING : 0)), 2)); neckGeo.setIndex(neckIdx);
  const neck = new Mesh(neckGeo, clay); neck.frustumCulled = false; neck.castShadow = true;

  const steel = new MeshStandardMaterial({ color: 0xc4c7ce, metalness: 0.55, roughness: 0.34 }), dark = new MeshStandardMaterial({ color: 0x4b4e55, metalness: 0.4, roughness: 0.46 }), h = HEIGHT;
  const parts = [
    new Mesh(lathe([[3.8, h + 0.02], [5.25, h + 0.02], [5.6, h + 0.35], [5.65, h + 3.2], [5.95, h + 4.4], [6.2, h + 5.4], [11.6, h + 32], [11.8, h + 32.4], [11.2, h + 32.7], [11.1, h + 34.3], [11.9, h + 34.6], [12.2, h + 35.1], [12.3, h + 38]]), steel),
    new Mesh(lathe([[12, h + 38], [16.4, h + 38], [17, h + 38.6], [17, h + 42.4], [16.5, h + 42.8], [16.5, h + 43.6], [17, h + 44], [17, h + 52.4], [16.4, h + 53], [12, h + 53]]), steel),
    new Mesh(lathe([[14, h + 53], [20.8, h + 53], [21.6, h + 53.8], [21.6, h + 160]]), dark),
  ];
  for (const p of parts) { p.material.side = DoubleSide; p.receiveShadow = true; } // their shadow would only lie as a dark patch beside the bead
  scene.add(board, bead, neck, ...parts);

  // ---- the bead remembers what was laid down: one ratio per step of board travel
  const past = new Float32Array(TRAIL + 4); let B = 0, laid = 0, now = 1;
  const wide = (r) => r * WIDTH, high = (w) => Math.min(HEIGHT, w);
  function shape() {
    const at = (i) => past[((i % past.length) + past.length) % past.length], w0 = wide(now), h0 = high(w0), turn = Math.floor(B / SKIN) * SKIN;
    for (let i = 0, q = 0, t = 0; i < ROWS; i++) {
      let x = 0, w = w0, hi = h0;
      if (i < NOSE) { const a = (i / NOSE) * Math.PI / 2, c = Math.sin(a); x = (w0 / 2) * Math.cos(a); w = w0 * c; hi = h0 * c ** 0.55; } // rounded front end
      else if (i > NOSE) { const n = laid - (i - NOSE) + 1; x = n * STEP - B; w = wide(at(n)); hi = high(w); }
      for (let j = 0; j < SIDES; j++) { const [u, f] = PROFILE[j]; pos[q++] = x; pos[q++] = (u * w) / 2; pos[q++] = f * hi; uv[t++] = (x + B - turn) / SKIN; uv[t++] = j / (SIDES - 1); }
    }
    for (let i = 0, q = 0; i < ROWS; i++) for (let j = 0; j < SIDES; j++, q += 3) { // normals from the neighbours
      const a = (Math.min(ROWS - 1, i + 1) * SIDES + j) * 3, b = (Math.max(0, i - 1) * SIDES + j) * 3, c = (i * SIDES + Math.min(SIDES - 1, j + 1)) * 3, d = (i * SIDES + Math.max(0, j - 1)) * 3;
      const ax = pos[b] - pos[a], ay = pos[b + 1] - pos[a + 1], az = pos[b + 2] - pos[a + 2], bx = pos[c] - pos[d], by = pos[c + 1] - pos[d + 1], bz = pos[c + 2] - pos[d + 2];
      let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; const l = Math.hypot(nx, ny, nz); if (l < 1e-9) { nx = 1; ny = 0; nz = 0.2; } else { nx /= l; ny /= l; nz /= l; }
      nor[q] = nx; nor[q + 1] = ny; nor[q + 2] = nz;
    }
    for (const n of ['position', 'normal', 'uv']) geo.attributes[n].needsUpdate = true;
    const r1 = Math.min(3.8, w0 * 0.46), z1 = Math.min(h0 * 0.7, HEIGHT - 0.6);
    for (let i = 0; i < RING; i++) { const a = (i / RING) * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a); neckPos.set([c * 3.8, s * 3.8, HEIGHT + 0.3], i * 3); neckPos.set([c * r1, s * r1, z1], (RING + i) * 3); neckNor.set([c, s, 0], i * 3); neckNor.set([c, s, 0], (RING + i) * 3); }
    neckGeo.attributes.position.needsUpdate = neckGeo.attributes.normal.needsUpdate = true; uB.value = B % GRID;
  }
  const tag = new Vector3();
  // from behind, along the bead, through a very long lens: far and near parts have the same scale, so their widths can be compared
  const VIEW = { target: new Vector3(-46, 0, 9), az: -2.6, el: 0.66, dist: 654, fov: 7, fit: 1.48 }, C = new Vector3(-40, 0, 6);
  stage.light(C, 104);
  return {
    stage,
    /** how far the board has moved */
    get travel() { return B; },
    /** the robot moves for dt seconds at v mm/s while the ratio goes to r */
    advance(dt, v, r) { const to = B + v * PACE * dt, from = B, r0 = now; now = r; B = to; while ((laid + 1) * STEP <= B) { laid += 1; past[laid % past.length] = lerp(r0, r, (laid * STEP - from) / (to - from || 1)); } },
    /** the whole visible bead at one ratio (still pictures) */
    fill(r) { now = r; past.fill(r); },
    frame(dt) { const u = stage.user; u.az = clamp(u.az, -0.9, 0.9); u.el = clamp(u.el, -0.35, 0.6); shape(); stage.look(VIEW, dt); stage.render(); },
    /** where a point of the board is in the picture (px) */
    place(x, y) { const [w, h] = stage.size; tag.set(x, y, 0).project(stage.camera); return [(tag.x * 0.5 + 0.5) * w, (0.5 - tag.y * 0.5) * h]; },
    async warm() { shape(); stage.look(VIEW, 1); await stage.prepare(); },
    VIEW,
    dispose() { for (const m of [clay, steel, dark, board.material]) m.dispose(); tex.dispose(); stage.dispose(); },
  };
}
