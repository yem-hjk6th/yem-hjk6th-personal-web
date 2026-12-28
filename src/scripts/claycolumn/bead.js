// The clay bead of the whole column as one long tube, drawn up to the nozzle. A free loop leaves the nozzle at the program's height
// and sinks to its rest position over the next SINK mm of path (rest positions: computed ahead, column.bin). Units: mm, z up, axis at 0.
// Functions with a star take long: they are run in slices (../slices.js), and the page stays free.
import { BufferAttribute, BufferGeometry, Data3DTexture, DataTexture, LinearFilter, LinearMipmapLinearFilter, Mesh, MeshBasicMaterial, MeshStandardMaterial, RedFormat, RepeatWrapping, RGFormat } from 'three';
import { below, clamp, lerp, readArrays, smooth } from '../printcell/pack.js';

export const SIDES = 10, RING = SIDES + 1, SINK = 90, SKIN = 64;
const W = 7.4, PRESS = 0.12, FRONT = 9; // half width of a pressed bead; how far it is pressed into the layer below; rings of the moving front
const ARC = Array.from({ length: RING }, (_, j) => { const a = Math.PI + (2 * Math.PI * j) / SIDES, c = Math.cos(a), s = Math.sin(a); return [c, s, Math.sign(c) * Math.abs(c) ** 0.72, Math.sign(s) * Math.abs(s) ** 0.8]; }); // seam on the inside

/** nodes: program point p, lay height, rest offset d, free share q, path length s, layer starts */
export function readColumn(pack) {
  const A = readArrays(pack), H = pack.head, [px, py] = A.p, [dx, dy, dz] = A.d, q = A.q[0], count = Array.from(A.n[0], Math.round), N = px.length, L = count.length, start = new Uint32Array(L + 1), s = new Float32Array(N), z = new Float32Array(N), lay = new Float32Array(N), free = new Float32Array(N);
  for (let n = 0; n < L; n++) start[n + 1] = start[n] + count[n];
  for (let n = 0, i = 0; n < L; n++) for (; i < start[n + 1]; i++) { free[i] = clamp(q[i]); z[i] = (n + 1) * H.height; lay[i] = z[i] - lerp(H.height / 2 + PRESS, H.r, free[i]); s[i] = i ? s[i - 1] + Math.hypot(px[i] - px[i - 1], py[i] - py[i - 1]) : 0; }
  const lift = new Float32Array(L); for (let n = 1; n < L; n++) { const i = start[n], d = s[i] - s[i - 1]; lift[n] = lift[n - 1] + Math.hypot(d, z[i] - z[i - 1]) - d; } // s is the length seen from above; the nozzle climbs on its way to the next layer, and lift[n] is what that adds up to layer n
  const layerOf = (i) => below(start, i), ends = Float32Array.from({ length: L }, (_, n) => s[start[n + 1] - 1]), begins = Float32Array.from({ length: L }, (_, n) => s[start[n]]);
  return { N, L, px, py, dx, dy, dz, free, z, lay, s, start, begins, ends, lift, length: s[N - 1], R: H.r, height: H.height, layerOf };
}

/** nozzle on the program path at length v -> [x, y, z, node before, share] */
export function onPath(C, v) { const i = Math.min(below(C.s, v), C.N - 2), u = clamp((v - C.s[i]) / (C.s[i + 1] - C.s[i] || 1)); return [lerp(C.px[i], C.px[i + 1], u), lerp(C.py[i], C.py[i + 1], u), lerp(C.z[i], C.z[i + 1], u), i, u]; }

export function grain() { // tileable noise, drawn out along the bead, with a few pits
  const X = 256, Y = 128; let k = 5; const rnd = () => { k = (Math.imul(k, 1664525) + 1013904223) >>> 0; return k / 4294967296; };
  const layer = (nx, ny) => { const g = Float32Array.from({ length: nx * ny }, rnd), at = (a, b) => g[(b % ny) * nx + (a % nx)]; return (u, v) => { const x = u * nx, y = v * ny, i = Math.floor(x), j = Math.floor(y), fx = smooth(x - i), fy = smooth(y - j); return lerp(lerp(at(i, j), at(i + 1, j), fx), lerp(at(i, j + 1), at(i + 1, j + 1), fx), fy); }; };
  const A = [[layer(7, 9), 0.4], [layer(30, 22), 0.27], [layer(120, 64), 0.33]], pits = layer(44, 30), d = new Uint8Array(X * Y);
  for (let j = 0; j < Y; j++) for (let i = 0; i < X; i++) d[j * X + i] = 255 * clamp(A.reduce((q, [f, w]) => q + w * f(i / X, j / Y), 0) - 0.55 * smooth((pits(i / X, j / Y) - 0.86) / 0.1));
  const t = new DataTexture(d, X, Y, RedFormat); t.wrapS = t.wrapT = RepeatWrapping; t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}

/** tiling noise in 3D: red = three octaves (8 cells per tile), green = one octave (16 cells per tile); mipmaps take out what is finer than a pixel */
export function* noise3() {
  const N = 64, d = new Uint8Array(N * N * N * 2); let k = 3; const rnd = () => { k = (Math.imul(k, 1664525) + 1013904223) >>> 0; return k / 4294967296; };
  const add = (out, cells, w) => { const g = Float32Array.from({ length: cells ** 3 }, rnd), step = N / cells, L = Array.from({ length: N }, (_, i) => { const a = Math.floor(i / step); return [a, (a + 1) % cells, smooth(i / step - a)]; }); let q = 0; for (let z = 0; z < N; z++) { const [z0, z1, fz] = L[z]; for (let y = 0; y < N; y++) { const [y0, y1, fy] = L[y], a = (z0 * cells + y0) * cells, b = (z0 * cells + y1) * cells, c = (z1 * cells + y0) * cells, e = (z1 * cells + y1) * cells; for (let x = 0; x < N; x++, q++) { const [x0, x1, fx] = L[x], p = g[a + x0] + (g[a + x1] - g[a + x0]) * fx, r = g[b + x0] + (g[b + x1] - g[b + x0]) * fx, s = g[c + x0] + (g[c + x1] - g[c + x0]) * fx, t = g[e + x0] + (g[e + x1] - g[e + x0]) * fx, m = p + (r - p) * fy; out[q] += w * (m + (s + (t - s) * fy - m) * fz); } } } return out; };
  const a = new Float32Array(N ** 3); for (const [cells, w] of [[8, 0.54], [16, 0.29], [32, 0.17]]) { add(a, cells, w); yield; } const b = add(new Float32Array(N ** 3), 16, 1); yield; for (let i = 0; i < a.length; i++) { d[i * 2] = 255 * a[i]; d[i * 2 + 1] = 255 * b[i]; }
  const t = new Data3DTexture(d, N, N, N); t.format = RGFormat; t.wrapS = t.wrapT = t.wrapR = RepeatWrapping; t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter; t.generateMipmaps = true; t.unpackAlignment = 1; t.needsUpdate = true; return t;
}
export const NOISE = /* glsl */`uniform highp sampler3D uNoise; const mat3 TURN = mat3(0., .8, .6, -.8, .36, -.48, -.6, -.48, .64);
      float n3(vec3 p) { return texture(uNoise, TURN * p / 16.).g; } float fbm(vec3 p) { return texture(uNoise, TURN * p / 8.).r; }`;

const VERT = /* glsl */`
attribute vec3 aOff; attribute vec4 aC; uniform float uS; varying vec4 vC; varying float vAge; varying vec3 vMm;
`;
/** the clay: wet and dark when fresh, lighter as it dries; `aC` = [cavity, arrival of the growth, free, -] */
export function clayMaterial(uniforms, tex, growth) {
  const m = new MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, metalness: 0, bumpMap: tex, bumpScale: 1.4 });
  m.customProgramCacheKey = () => `clay column ${growth.length}`;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>${VERT}`).replace('#include <begin_vertex>', /* glsl */`
      float len = uv.x * ${SKIN.toFixed(1)}; vAge = uS - len; vC = aC; float sk = smoothstep(0., ${SINK.toFixed(1)}, vAge);
      vec3 transformed = position + aOff * (1. - sk); vMm = transformed;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', /* glsl */`#include <common>
      varying vec4 vC; varying float vAge; varying vec3 vMm; uniform float uDry, uGrow;
      ${NOISE}`)
      .replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
      float wet = max(exp(-max(vAge, 0.) / 8200.), .0) * (1. - uDry), fresh = exp(-max(vAge, 0.) / 420.) * (1. - uDry), mott = n3(vMm * .06) * .6 + n3(vMm * .31) * .4;
      vec3 dry = mix(vec3(.39, .126, .074), vec3(.49, .178, .112), mott), damp = mix(vec3(.275, .088, .051), vec3(.345, .12, .073), mott); diffuseColor.rgb = mix(dry, damp, wet);
      float cav = vC.x, groove = 0.; vec3 bare = diffuseColor.rgb * mix(vec3(.34, .25, .22), vec3(1.), cav); diffuseColor.rgb = bare;
      ${growth} cav = mix(cav, max(cav, .82), groove);`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif (groove > 0.) normal = normalize(mix(normal, normalize(mat3(viewMatrix) * vec3(normalize(vMm.xy), .25)), groove * .86)); // the growth is a skin over the grooves')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(mix(.88, .68, wet), .58, fresh);')
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectSpecular *= cav * cav; reflectedLight.indirectDiffuse *= mix(.35, 1., cav); reflectedLight.indirectDiffuse += groove * vec3(.105, .1, .088); // light scatters in the white growth');
  };
  return m;
}

/** the same bead, depth only, set back by a hair */
export function depthOnly(uniforms) {
  const m = new MeshBasicMaterial({ colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 4 }); m.customProgramCacheKey = () => 'clay column depth';
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, uniforms); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aOff; uniform float uS;').replace('#include <begin_vertex>', `float len = uv.x * ${SKIN.toFixed(1)}; float sk = smoothstep(0., ${SINK.toFixed(1)}, uS - len);\nvec3 transformed = position + aOff * (1. - sk);`); };
  return m;
}

export function* beadGeometry(C) { // the whole tube at rest
  const { N, px, py, dx, dy, dz, lay, free, s, R, height } = C, pos = new Float32Array(N * RING * 3), nor = new Int8Array(N * RING * 4), off = new Float32Array(N * RING * 3), uv = new Float32Array(N * RING * 2);
  let rnd = 9; const rand = () => { rnd = (Math.imul(rnd, 1664525) + 1013904223) >>> 0; return rnd / 4294967296; }, X = (i) => px[i] + dx[i], Y = (i) => py[i] + dy[i], Z = (i) => lay[i] + dz[i]; let a = 0, b = 0;
  for (let i = 0, v = 0; i < N; i++) {
    if (!(i % 1024)) yield; const p = Math.max(0, i - 1), n = Math.min(N - 1, i + 1); let tx = X(n) - X(p), ty = Y(n) - Y(p), tz = Z(n) - Z(p); const l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l;
    let bx = ty, by = -tx; const bl = Math.hypot(bx, by) || 1; bx /= bl; by /= bl; const ux = by * tz, uy = -bx * tz, uz = bx * ty - by * tx, sg = uz < 0 ? -1 : 1; // side and up of the section
    a += (rand() - 0.5) * 0.3 - a * 0.12; b += (rand() - 0.5) * 0.3 - b * 0.12; const f = free[i], w = lerp(W, R, f) * (1 + 0.07 * a), h = lerp(height / 2 + PRESS, R, f) * (1 + 0.05 * b * f);
    for (let j = 0; j < RING; j++, v++) {
      const [c, q, cc, qq] = ARC[j], e = lerp(cc, c, f) * w, g = lerp(qq, q, f) * h, nx = c / w, ny = q / h, nl = Math.hypot(nx, ny);
      pos[v * 3] = X(i) + bx * e + ux * sg * g; pos[v * 3 + 1] = Y(i) + by * e + uy * sg * g; pos[v * 3 + 2] = Z(i) + uz * sg * g;
      nor[v * 4] = 127 * (bx * nx + ux * sg * ny) / nl; nor[v * 4 + 1] = 127 * (by * nx + uy * sg * ny) / nl; nor[v * 4 + 2] = 127 * (uz * sg * ny) / nl;
      off[v * 3] = -dx[i]; off[v * 3 + 1] = -dy[i]; off[v * 3 + 2] = -dz[i]; uv[v * 2] = s[i] / SKIN; uv[v * 2 + 1] = j / SIDES;
    }
  }
  const faces = (ring) => { const idx = new Uint32Array((N - 1) * (ring.length - 1) * 6); for (let i = 0, k = 0; i < N - 1; i++) for (let j = 0; j < ring.length - 1; j++) { const m = i * RING + ring[j], n = m + RING, o = ring[j + 1] - ring[j]; idx[k++] = m; idx[k++] = n; idx[k++] = m + o; idx[k++] = n; idx[k++] = n + o; idx[k++] = m + o; } return { index: new BufferAttribute(idx, 1), per: (ring.length - 1) * 6 }; };
  const g = new BufferGeometry(), full = faces(ARC.map((_, j) => j)); yield; g.userData = { full, far: faces([0, 2, 3, 5, 7, 8, 10]) }; // six of the ten sides are enough from a distance
  g.setAttribute('position', new BufferAttribute(pos, 3)); g.setAttribute('normal', new BufferAttribute(nor, 4, true)); g.setAttribute('aOff', new BufferAttribute(off, 3)); g.setAttribute('uv', new BufferAttribute(uv, 2)); g.setIndex(g.userData.full.index);
  return g;
}

/** relief of the outside (largest radius per angle and height) -> how far a point sits in a hollow: 1 open, 0 deep */
export function* cavity(C, geo) {
  const A = 360, B = 306, D = 2, E = new Float32Array(A * B), pos = geo.attributes.position.array, V = pos.length / 3, out = new Uint8Array(V * 4), at = (i, j) => E[clamp(j, 0, B - 1) * A + ((i % A) + A) % A];
  const th = new Float32Array(V), r = new Float32Array(V); for (let v = 0; v < V; v++) { if (!(v % 8192)) yield; const x = pos[v * 3], y = pos[v * 3 + 1]; r[v] = Math.hypot(x, y); th[v] = ((Math.atan2(y, x) / Math.PI / 2 + 1) % 1) * A; const i = Math.floor(th[v]) % A, j = clamp(Math.floor(pos[v * 3 + 2] / D), 0, B - 1), k = j * A + i; if (r[v] > E[k]) E[k] = r[v]; }
  for (let p = 0; p < 3; p++) for (let k = 0; k < E.length; k++) if (!E[k]) { const i = k % A, j = (k - i) / A; E[k] = Math.max(at(i - 1, j), at(i + 1, j), at(i, j - 1), at(i, j + 1)); }
  const dirs = Array.from({ length: 8 }, (_, i) => [Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4)]);
  for (let v = 0; v < V; v++) { if (!(v % 4096)) yield; const z = pos[v * 3 + 2] / D, mm = A / (2 * Math.PI * Math.max(r[v], 40)); let open = 0; for (const [cx, cz] of dirs) { let t = 0; for (const d of [5, 10, 19]) t = Math.max(t, (at(Math.floor(th[v] + cx * d * mm), Math.floor(z + (cz * d) / D)) - r[v]) / d); open += 1 - t / Math.hypot(1, t); } out[v * 4] = 255 * clamp(open / 8) ** 0.9; out[v * 4 + 2] = 255 * C.free[(v / RING) | 0]; }
  geo.setAttribute('aC', new BufferAttribute(out, 4, true)); return { E, A, B, D, at };
}

/** the last centimetres up to the nozzle, rebuilt in every picture: the strand comes down out of the opening and turns into the path */
export function frontMesh(C, material, still) {
  const LINE = 14, n = LINE + FRONT, OPEN = 3.75, pos = new Float32Array(n * RING * 3), nor = new Float32Array(n * RING * 3), uv = new Float32Array(n * RING * 2), aC = new Float32Array(n * RING * 4).fill(1), idx = [];
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < SIDES; j++) { const m = i * RING + j, k = m + RING; idx.push(m, k, m + 1, k, k + 1, m + 1); }
  const g = new BufferGeometry(); for (const [k, a, d] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['aC', aC, 4], ['aOff', new Float32Array(n * RING * 3), 3]]) g.setAttribute(k, new BufferAttribute(a, d)); g.setIndex(idx);
  const mesh = new Mesh(g, material); mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true;
  const sp = still.attributes.position.array, sn3 = still.attributes.normal.array, hollow = still.attributes.aC.array; let I = 0; const P = [0, 0, 0, 0], point = (s, v, o) => { // centre of the bead at path length s while the nozzle is at v: x, y, z, free share
    while (I > 0 && C.s[I] > s) I--; while (I < C.N - 2 && C.s[I + 1] <= s) I++; const u = clamp((s - C.s[I]) / (C.s[I + 1] - C.s[I] || 1)), k = smooth((v - s) / SINK), g = (A) => A[I] + (A[I + 1] - A[I]) * u;
    o[0] = g(C.px) + g(C.dx) * k; o[1] = g(C.py) + g(C.dy) * k; o[2] = g(C.lay) + g(C.dz) * k; o[3] = g(C.free); return o;
  }, P0 = [0, 0, 0, 0], P1 = [0, 0, 0, 0];
  /** v: nozzle; returns the last node of the still part of the bead */
  return Object.assign(mesh, { shape(v) {
    const [x1, y1, z1, i] = onPath(C, v); let a = I = i; const rise = z1 - point(v, v, P)[2]; while (a > 0 && v - C.s[a] < rise + 0.3) a--; const from = C.s[a], end = Math.max(from, v - rise), cx = C.px[a] + C.dx[a], cy = C.py[a] + C.dy[a], cz = C.lay[a] + C.dz[a]; let q = 0, tx = 1, ty = 0, dist = 0;
    for (let r = 0; r < n; r++) {
      const line = r < LINE, p = line ? 0 : ((r - LINE + 1) / FRONT) * Math.PI / 2, c = Math.cos(p), sn = Math.sin(p), s = line ? lerp(from, end, r / (LINE - 1)) : end;
      if (line) { point(s - 1.6, v, P0); point(Math.min(v, s + 1.6), v, P1); const l = Math.hypot(P1[0] - P0[0], P1[1] - P0[1]) || 1; tx = (P1[0] - P0[0]) / l; ty = (P1[1] - P0[1]) / l; point(s, v, P); }
      if (r === LINE) { dist = Math.hypot(x1 - P[0], y1 - P[1]); if (dist > 0.5) { tx = (x1 - P[0]) / dist; ty = (y1 - P[1]) / dist; } }
      const bx = ty, by = -tx, side = lerp(lerp(W, C.R, P[3]), OPEN, sn), high = lerp(lerp(C.height / 2 + PRESS, C.R, P[3]), OPEN, sn), round = Math.max(P[3], sn), ox = P[0] + tx * dist * sn, oy = P[1] + ty * dist * sn, oz = P[2] + (line ? 0 : (z1 - P[2]) * (1 - c)), hx = -tx * sn, hy = -ty * sn;
      for (let j = 0; j < RING; j++, q++) { // section: b sideways, up turns backwards as the strand turns upwards
        const [co, si, cc, ss] = ARC[j], e = lerp(cc, co, round) * side, h = lerp(ss, si, round) * high, nx = co / side, ny = si / high, nl = Math.hypot(nx, ny) || 1;
        let vx = bx * e + hx * h, vy = by * e + hy * h, vz = c * h, mx = (bx * nx + hx * ny) / nl, my = (by * nx + hy * ny) / nl, mz = (c * ny) / nl;
        if (line) { const w = 1 - smooth(r / (LINE - 1)), m = a * RING + j; vx += (sp[m * 3] - cx - vx) * w; vy += (sp[m * 3 + 1] - cy - vy) * w; vz += (sp[m * 3 + 2] - cz - vz) * w; mx += (sn3[m * 4] / 127 - mx) * w; my += (sn3[m * 4 + 1] / 127 - my) * w; mz += (sn3[m * 4 + 2] / 127 - mz) * w; } // starts as the last ring of the still bead
        pos[q * 3] = ox + vx; pos[q * 3 + 1] = oy + vy; pos[q * 3 + 2] = oz + vz; nor[q * 3] = mx; nor[q * 3 + 1] = my; nor[q * 3 + 2] = mz; uv[q * 2] = s / SKIN; uv[q * 2 + 1] = j / SIDES; aC[q * 4] = lerp(hollow[(a * RING + j) * 4] / 255, 0.95, line ? smooth(r / (LINE - 1)) : 1);
      }
    }
    for (const k of ['position', 'normal', 'uv', 'aC']) g.attributes[k].needsUpdate = true; return a;
  } });
}
