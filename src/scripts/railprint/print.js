// The chair as one long bead: 211 flat layers from the robot program, thinned to stations that sit above each other from layer to layer (path.bin). Units: mm, cell frame, z up.
import { BufferAttribute, BufferGeometry, DoubleSide, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshBasicMaterial, MeshStandardMaterial, ShaderMaterial } from 'three';
import { below, clamp, lerp, readArrays } from '../printcell/pack.js';

export const BEAD = { w: 10, h: 2.85 }, TABLE = 598.455; // the lines of the first layer lie 10 mm apart; table: first layer minus one layer height
const S = 8, ARC = Array.from({ length: S }, (_, j) => { const s = j < 4 ? 1 : -1, a = ((j % 4) * 40 - 60) * (Math.PI / 180); return [s, Math.cos(a), s * Math.sin(a)]; }); // section: side, across, up; going round

export function readPrint(pack) {
  const A = readArrays(pack), { layers: L, stations: K, z0 } = pack.head, [bx] = A.bx, [by] = A.by, [sx] = A.sx, [sy] = A.sy, B = bx.length, N = B + (L - 1) * K, px = new Float32Array(N), py = new Float32Array(N), s = new Float32Array(N), start = new Uint32Array(L + 1);
  px.set(bx); py.set(by); for (let n = 1; n < L; n++) { start[n] = B + (n - 1) * K; for (let k = 0; k < K; k++) { px[start[n] + k] = sx[k * (L - 1) + n - 1]; py[start[n] + k] = sy[k * (L - 1) + n - 1]; } } start[L] = N;
  const layerOf = (i) => (i < B ? 0 : 1 + Math.floor((i - B) / K)), zOf = (n) => z0 + n * BEAD.h; for (let i = 1; i < N; i++) s[i] = s[i - 1] + Math.hypot(px[i] - px[i - 1], py[i] - py[i - 1], zOf(layerOf(i)) - zOf(layerOf(i - 1)));
  const begins = Float32Array.from({ length: L }, (_, n) => s[start[n]]), ends = Float32Array.from({ length: L }, (_, n) => s[start[n + 1] - 1]);
  // side direction at every node (to the right of the way), and how far the wall leans over there: shift from layer to layer across the wall, over two layers
  const nx = new Float32Array(N), ny = new Float32Array(N), off = new Float32Array(N);
  for (let i = 0; i < N; i++) { const n = layerOf(i), a = Math.max(start[n], i - 1), b = Math.min(start[n + 1] - 1, i + 1), l = Math.hypot(px[b] - px[a], py[b] - py[a]) || 1; nx[i] = (py[b] - py[a]) / l; ny[i] = -(px[b] - px[a]) / l; }
  for (let n = 1; n < L; n++) { const lo = Math.max(1, n - 1), hi = Math.min(L - 1, n + 1); for (let k = 0; k < K; k++) { const i = start[n] + k, a = start[lo] + k, b = start[hi] + k; off[i] = ((px[b] - px[a]) * nx[i] + (py[b] - py[a]) * ny[i]) / (hi - lo); } }
  return { L, K, N, B, px, py, s, start, begins, ends, nx, ny, off, layerOf, zOf, length: s[N - 1], lean: (i) => Math.atan(Math.abs(off[i]) / BEAD.h) };
}

/** nozzle after v mm of bead -> [x, y, z, node before, share] */
export function onPath(C, v, out) { const i = Math.min(below(C.s, v), C.N - 2), u = clamp((v - C.s[i]) / (C.s[i + 1] - C.s[i] || 1)); out[0] = lerp(C.px[i], C.px[i + 1], u); out[1] = lerp(C.py[i], C.py[i + 1], u); out[2] = lerp(C.zOf(C.layerOf(i)), C.zOf(C.layerOf(i + 1)), u); out[3] = i; out[4] = u; return out; }

/** free width beside the wall on both sides, for the light between the walls: every tenth layer is measured */
function* freeWidth(C) {
  const { L, K, px, py, nx, ny, start } = C, rows = [], FAR = 900, turn = [-0.95, -0.45, 0, 0.45, 0.95].map((a) => [Math.cos(a), Math.sin(a)]);
  for (let n = 1; n < L + 9; n += 10) { const m = Math.min(n, L - 1), o = start[m], r = new Float32Array(K * 2);
    for (let k = 0; k < K; k++) { if (!(k % 32)) yield; for (const sd of [0, 1]) { const g = sd ? 1 : -1, x = px[o + k], y = py[o + k]; let q = 0; for (const [c, s] of turn) { const dx = g * (nx[o + k] * c - ny[o + k] * s), dy = g * (nx[o + k] * s + ny[o + k] * c); let d = FAR; for (let j = 0; j < K - 1; j++) { if (Math.abs(j - k) < 2 || j === k - 1) continue; const ax = px[o + j] - x, ay = py[o + j] - y, ex = px[o + j + 1] - px[o + j], ey = py[o + j + 1] - py[o + j], w = dx * ey - dy * ex; if (Math.abs(w) < 1e-9) continue; const t = (ax * ey - ay * ex) / w, u = (ax * dy - ay * dx) / w; if (u >= 0 && u <= 1 && t > 8 && t < d) d = t; } q += 1 / d; } r[k * 2 + sd] = turn.length / q; } }
    rows.push([m, r]); }
  return (n, k, sd) => { const f = (Math.max(1, n) - 1) / 10, i = Math.min(rows.length - 2, Math.floor(f)), u = clamp((n - rows[i][0]) / (rows[i + 1][0] - rows[i][0] || 1)); return lerp(rows[i][1][k * 2 + sd], rows[i + 1][1][k * 2 + sd], u); };
}

/** made in slices (../slices.js) */
export function* beadGeometry(C) {
  const { N, B, K, px, py, s, nx, ny } = C, pos = new Float32Array(N * S * 3), nor = new Int8Array(N * S * 4), side = new Int8Array(N * S * 4), info = new Uint8Array(N * S * 4), len = new Float32Array(N * S), free = yield* freeWidth(C), r = BEAD.h / 2, flat = BEAD.w / 2 - r;
  for (let i = 0, q = 0; i < N; i++) { if (!(i % 1024)) yield; const n = C.layerOf(i), z = C.zOf(n) - r, k = n ? i - C.start[n] : -1, w = [k < 0 ? 900 : free(n, k, 0), k < 0 ? 900 : free(n, k, 1)];
    for (let j = 0; j < S; j++, q++) { const [sd, c, up] = ARC[j], x = sd * (flat + r * c); pos[q * 3] = px[i] + nx[i] * x; pos[q * 3 + 1] = py[i] + ny[i] * x; pos[q * 3 + 2] = z + up * r * 1.17; nor[q * 4] = 127 * nx[i] * sd * c; nor[q * 4 + 1] = 127 * ny[i] * sd * c; nor[q * 4 + 2] = 127 * up; side[q * 4] = 127 * nx[i] * sd; side[q * 4 + 1] = 127 * ny[i] * sd; info[q * 4] = 255 * clamp(w[sd > 0 ? 1 : 0] / 900); info[q * 4 + 1] = 127.5 + 127 * up; len[q] = s[i]; } }
  const faces = (ring) => { const m = ring.length, idx = new Uint32Array((N - 1) * m * 6); let e = 0; for (let i = 0; i < N - 1; i++) for (let j = 0; j < m; j++) { const a = i * S + ring[j], b = i * S + ring[(j + 1) % m]; idx[e++] = a; idx[e++] = a + S; idx[e++] = b; idx[e++] = b; idx[e++] = a + S; idx[e++] = b + S; } return { index: new BufferAttribute(idx, 1), per: m * 6 }; };
  const g = new BufferGeometry(), near = faces([0, 1, 2, 3, 4, 5, 6, 7]); yield; g.userData = { near, far: faces([0, 3, 4, 7]) }; // four of the eight sides are enough where a layer is thinner than a pixel; layers touch, so that no light falls through
  for (const [k, a, d, u] of [['position', pos, 3], ['normal', nor, 4, true], ['aSide', side, 4, true], ['aInfo', info, 4, true], ['aLen', len, 1]]) g.setAttribute(k, new BufferAttribute(a, d, u)); g.setIndex(g.userData.near.index); return g;
}

/** the same bead a second time, for the top layers alone */
export function shareGeometry(g) { const o = new BufferGeometry(); for (const k in g.attributes) o.setAttribute(k, g.attributes[k]); o.setIndex(g.index); return o; }

/** the wall as a thin sheet, one row in BAND layers: it stands in the middle of the beads, casts the shadow of all layers but the top ones, and, drawn first, spares the card every bead behind another wall */
export const BAND = 4;
export function shadowSheet(C) {
  const { K, start } = C, rows = Math.floor((C.L - 2) / BAND) + 1, pos = new Float32Array(rows * K * 3), idx = new Uint16Array((rows - 1) * (K - 1) * 6); let e = 0;
  for (let r = 0; r < rows; r++) for (let k = 0; k < K; k++) { const i = start[1 + r * BAND] + k, q = r * K + k; pos.set([C.px[i], C.py[i], C.zOf(1 + r * BAND)], q * 3); if (r < rows - 1 && k < K - 1) { idx[e++] = q; idx[e++] = q + 1; idx[e++] = q + K; idx[e++] = q + 1; idx[e++] = q + K + 1; idx[e++] = q + K; } }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(pos, 3)); g.setIndex(new BufferAttribute(idx, 1)); const m = new Mesh(g, new MeshBasicMaterial({ colorWrite: false, side: DoubleSide })); m.castShadow = true; m.renderOrder = -2; m.frustumCulled = false; return Object.assign(m, { upTo(band) { g.setDrawRange(0, band * (K - 1) * 6); } });
}

/** the piece of bead between the last node and the nozzle, with a round end */
export function frontMesh(C, still, material) {
  const E = 4, g = new BufferGeometry(), n = 2 + E, src = still.attributes, idx = []; for (let i = 0; i < n - 1; i++) for (let j = 0; j < S; j++) { const a = i * S + j, b = i * S + ((j + 1) % S); idx.push(a, a + S, b, b, a + S, b + S); }
  const A = { position: new Float32Array(n * S * 3), normal: new Float32Array(n * S * 3), aSide: new Float32Array(n * S * 3), aInfo: new Float32Array(n * S * 4), aLen: new Float32Array(n * S) }; for (const [k, a] of Object.entries(A)) { const t = new BufferAttribute(a, k === 'aLen' ? 1 : k === 'aInfo' ? 4 : 3); t.setUsage(DynamicDrawUsage); g.setAttribute(k, t); } g.setIndex(idx);
  const mesh = new Mesh(g, material); mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true;
  return Object.assign(mesh, { shape(i, u, v) { const tx = -C.ny[i], ty = C.nx[i], rc = BEAD.w / 2;
    for (let r = 0; r < n; r++) { const k = r ? u : 0, a = r > 1 ? ((r - 1) / E) * Math.PI / 2 : 0, cs = Math.cos(a) * 0.999 + 0.001, sn = Math.sin(a) * rc, cx = lerp(C.px[i], C.px[i + 1], k), cy = lerp(C.py[i], C.py[i + 1], k); // ring 0: last node, ring 1: under the nozzle, then the round end
      for (let j = 0; j < S; j++) { const q = r * S + j, p = i * S + j, p1 = p + S, x = lerp(src.position.array[p * 3], src.position.array[p1 * 3], k), y = lerp(src.position.array[p * 3 + 1], src.position.array[p1 * 3 + 1], k), z = lerp(src.position.array[p * 3 + 2], src.position.array[p1 * 3 + 2], k); A.position[q * 3] = cx + (x - cx) * cs + tx * sn; A.position[q * 3 + 1] = cy + (y - cy) * cs + ty * sn; A.position[q * 3 + 2] = z;
        const mx = src.normal.array[p * 4] / 127, my = src.normal.array[p * 4 + 1] / 127, mz = src.normal.array[p * 4 + 2] / 127, h = Math.hypot(mx, my); A.normal[q * 3] = mx * cs + tx * h * Math.sin(a); A.normal[q * 3 + 1] = my * cs + ty * h * Math.sin(a); A.normal[q * 3 + 2] = mz; A.aSide[q * 3] = src.aSide.array[p * 4] / 127; A.aSide[q * 3 + 1] = src.aSide.array[p * 4 + 1] / 127; for (let c = 0; c < 4; c++) A.aInfo[q * 4 + c] = src.aInfo.array[p * 4 + c] / 255; A.aLen[q] = v; } }
    for (const k in A) g.attributes[k].needsUpdate = true; } });
}

/** gold; layers finer than a few pixels give way to the smooth wall, so that nothing shimmers. uniforms: uS length printed, uTop height of the last layer, uGlow, uOff */
export function beadMaterial(uniforms) {
  const m = new MeshStandardMaterial({ color: 0xf0bc48, roughness: 0.42, metalness: 0.04, envMapIntensity: 0.95 }); m.customProgramCacheKey = () => 'chair bead';
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aSide, aInfo; attribute float aLen; uniform float uOff; varying vec3 vSide, vUp; varying vec4 vInfo; varying float vLen, vZ;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSide = normalMatrix * aSide.xyz; vUp = normalMatrix * vec3(0., 0., 1.); vInfo = aInfo; vLen = aLen; vZ = position.z;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nworldPosition.xyz += normalize(mat3(modelMatrix) * aSide.xyz + 1e-5) * uOff;'); // shadows are looked up a little beside the wall: no stripes where the steps of the shadow map meet the layers
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSide, vUp; varying vec4 vInfo; varying float vLen, vZ; uniform float uS, uTop, uGlow; float flat_, crease, open_;')
      .replace('#include <map_fragment>', /* glsl */`#include <map_fragment>
        float sl = length(vSide); vec3 ray = normalize(vViewPosition), dp = dFdx(vViewPosition), wn = vSide / max(sl, .02), up = normalize(vUp - wn * dot(vUp, wn)); dp -= ray * dot(dp, ray);
        float lpp = length(dp) / (${BEAD.h.toFixed(2)} * max(length(up - ray * dot(up, ray)), .05)); flat_ = smoothstep(.16, .36, lpp) * smoothstep(.3, .8, sl); vec3 facing = wn * (dot(wn, ray) < 0. ? -1. : 1.); // layers per pixel; the narrow top of a wall keeps its own direction
        float ringAt = (vZ - ${(601.305 - 2.85).toFixed(3)}) / ${BEAD.h.toFixed(2)}, ring = abs(fract(ringAt / 10. + .5) - .5) * 10.; ring = (1. - smoothstep(.6 - .5 * lpp, .6 + .5 * lpp, ring)) * (1. - smoothstep(1.6, 3.2, lpp)); // from afar: one darker line in ten layers
        float v = vInfo.y * 2. - 1.; crease = mix(smoothstep(.1, 1., abs(v)) * .5 * step(vZ, uTop - .4), .10 + .34 * ring, flat_);
        float deep = max(uTop - vZ, 0.), wide = max(vInfo.x * 900., 12.); open_ = 1. - deep / sqrt(deep * deep + wide * wide); open_ = mix(.16, 1., open_);`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(mix(normal, facing, flat_));')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * (.015 + uGlow * exp(-max(uS - vLen, 0.) / 210.));')
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= open_; reflectedLight.indirectSpecular *= open_ * open_;')
      .replace('#include <opaque_fragment>', 'outgoingLight *= 1. - crease;\n#include <opaque_fragment>');
  };
  return m;
}

/** thin lines of constant width on the screen, from aA to aB: the way ahead and the needles. `fade`: their upper end grows faint */
export function lines(max, uniforms, { color = 'vec3(.64, .784, 1.)', fade = 1, width = 1.6, dim = 1 }) {
  const g = new InstancedBufferGeometry(), a = new Float32Array(max * 3), b = new Float32Array(max * 3), l = new Float32Array(max * 2); g.setAttribute('position', new BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = 0;
  const at = { aA: new InstancedBufferAttribute(a, 3), aB: new InstancedBufferAttribute(b, 3), aL: new InstancedBufferAttribute(l, 2) }; for (const k in at) { at[k].setUsage(DynamicDrawUsage); g.setAttribute(k, at[k]); }
  const own = { uA: { value: 1 }, uW: { value: width } }, m = new Mesh(g, new ShaderMaterial({ transparent: true, depthWrite: false, side: DoubleSide, uniforms: { uS: uniforms.uS, uPx: uniforms.uPx, uTip: uniforms.uTip, ...own }, vertexShader: `attribute vec3 aA, aB; attribute vec2 aL; uniform float uW, uS; uniform vec2 uPx; uniform vec3 uTip; varying float vA;
    void main() { vec4 a = projectionMatrix * modelViewMatrix * vec4(aA, 1.), b = projectionMatrix * modelViewMatrix * vec4(aB, 1.); vec2 d = normalize((b.xy / b.w - a.xy / a.w) * uPx + 1e-5), n = vec2(-d.y, d.x); vec4 p = position.y > .5 ? b : a; p.xy += n * position.x * uW / uPx * p.w; gl_Position = p;
      ${dim ? `vA = aL.y * smoothstep(0., 18., aL.x - uS);` : 'vec3 q = mix(aA, aB, .6) - uTip; vA = aL.y * smoothstep(50., 84., length(q.xy));'} vA *= mix(1., ${fade.toFixed(2)}, position.y); }`, fragmentShader: `uniform float uA; varying float vA; void main() { if (vA * uA < .01) discard; gl_FragColor = vec4(${color}, vA * uA); }` }));
  m.frustumCulled = false; m.renderOrder = 6;
  return Object.assign(m, { u: own, put(list) { list.forEach(([p, q, s, k], i) => { a.set(p, i * 3); b.set(q, i * 3); l[i * 2] = s; l[i * 2 + 1] = k; }); g.instanceCount = list.length; for (const k in at) at[k].needsUpdate = true; } });
}
