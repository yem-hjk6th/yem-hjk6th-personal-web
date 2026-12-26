// The finished piece, drawn after the photographs of the exhibition: core, white growth and the glass case. Nothing here is measured or simulated.
import { BoxGeometry, BufferAttribute, BufferGeometry, Group, LineBasicMaterial, LineSegments, Mesh, MeshStandardMaterial, PlaneGeometry, DoubleSide, AdditiveBlending, MeshBasicMaterial } from 'three';
import { clamp, lerp, smooth } from '../printcell/pack.js';
import { NOISE } from './bead.js';

export const CORE = 70, TOP = 914; // mm: core radius (read from a photograph of the whole piece), height of the whole piece (exhibition page: 36 in)
let seed = 11; const rand = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
const noise2 = (nx, ny) => { const g = Float32Array.from({ length: nx * ny }, rand), at = (a, b) => g[(((b % ny) + ny) % ny) * nx + (((a % nx) + nx) % nx)]; return (u, v) => { const x = u * nx, y = v * ny, i = Math.floor(x), j = Math.floor(y), fx = smooth(x - i), fy = smooth(y - j); return lerp(lerp(at(i, j), at(i + 1, j), fx), lerp(at(i, j + 1), at(i + 1, j + 1), fx), fy); }; };

/** white on the clay: part of the clay's own shader; vC.y = when the growth arrives here (1 = never) */
export const GROWN = /* glsl */`
      if (uGrow > 0.) {
      float when = vC.y + (n3(vMm * .11) - .5) * .3 + (n3(vMm * .42) - .5) * .14, up = normalize(vNormal * mat3(viewMatrix)).z, on = smoothstep(-.04, .46, uGrow * .84 - when - .12 * (1. - up)) * step(vC.y, .995);
      float thin = fbm(vec3(vMm.xy * .8, vMm.z * .3)), white = clamp(on * (.5 + 1. * thin) + smoothstep(.45, .8, on) * .25, 0., 1.);
      diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.52, .49, .41), vec3(.74, .73, .69), thin), white * .92); groove = max(groove, white * .8); }
`;

export function createGrowth(C, geo, relief, uniforms) {
  const group = new Group(), { E, A, B, D } = relief, aC = geo.attributes.aC.array, pos = geo.attributes.position.array, nor = geo.attributes.normal.array;
  // where the wall is open: share of free bead per angle and height, blurred; the growth comes through there
  let open = new Float32Array(A * B), sum = new Float32Array(A * B);
  for (let i = 0; i < C.N; i++) { const x = C.px[i], y = C.py[i], t = Math.floor(((Math.atan2(y, x) / Math.PI / 2 + 1) % 1) * A) % A, j = clamp(Math.floor((C.lay[i] + C.dz[i]) / D), 0, B - 1); for (let a = -2; a <= 2; a++) { const k = j * A + ((t + a + A) % A); sum[k] += 1; open[k] += C.free[i]; } }
  for (let k = 0; k < open.length; k++) open[k] = sum[k] ? open[k] / sum[k] : -1;
  const blur = (F, ra, rb) => { let S = F; for (const [r, st] of [[ra, 1], [rb, A]]) { const T = new Float32Array(A * B); for (let j = 0; j < B; j++) for (let i = 0; i < A; i++) { let s = 0, w = 0; for (let d = -r; d <= r; d++) { const k = st === 1 ? j * A + ((i + d + A) % A) : clamp(j + d, 0, B - 1) * A + i, v = S[k]; if (v < 0) continue; s += v; w++; } T[j * A + i] = w ? s / w : -1; } S = T; } return S; };
  const near = blur(open, 5, 7), at = (F, t, z) => { const i = ((Math.floor(t) % A) + A) % A, j = clamp(Math.floor(z / D), 0, B - 1); return Math.max(0, F[j * A + i]); };
  const peak = Float32Array.from(E); for (const [r, st] of [[6, 1], [6, A]]) { const T = Float32Array.from(peak); for (let j = 0; j < B; j++) for (let i = 0; i < A; i++) { let m = 0; for (let d = -r; d <= r; d++) m = Math.max(m, T[st === 1 ? j * A + ((i + d + A) % A) : clamp(j + d, 0, B - 1) * A + i]); peak[j * A + i] = m; } }
  const outer = blur(peak, 3, 3), patches = noise2(9, 7), when = (t, z, r) => { // 0..1, small = early
    const u = t / A, v = z / (B * D), o = at(near, t, z), rim = smooth((z - 455) / 150), foot = smooth((46 - z) / 40), deep = clamp((at(outer, t, z) - r - 1) / 13); // deep: how far behind the outermost clay around it
    return clamp(1.12 - 0.95 * deep * (0.1 + 0.9 * o) - 0.12 * o - 0.42 * rim - 0.26 * foot + 0.55 * (patches(u, v) - 0.5), 0.02, 1.2) / 1.2;
  };
  for (let v = 0; v < aC.length / 4; v++) { const x = pos[v * 3], y = pos[v * 3 + 1], t = ((Math.atan2(y, x) / Math.PI / 2 + 1) % 1) * A; aC[v * 4 + 1] = 255 * when(t, pos[v * 3 + 2], Math.hypot(x, y)); }
  geo.attributes.aC.needsUpdate = true;

  // the mat behind the loops: a skin that swells outwards through the openings
  const NT = 300, NZ = 200, n = (NT + 1) * (NZ + 1), p = new Float32Array(n * 3), full = new Float32Array(n * 3), arr = new Float32Array(n), idx = [], b1 = noise2(46, 60), b2 = noise2(120, 150), inner = new Float32Array(A * B).fill(1e9);
  for (let i = 0; i < C.N; i++) { const x = C.px[i], y = C.py[i], r = Math.hypot(x, y), t = Math.floor(((Math.atan2(y, x) / Math.PI / 2 + 1) % 1) * A) % A, j = clamp(Math.floor((C.lay[i] + C.dz[i]) / D), 0, B - 1); for (let a = -2; a <= 2; a++) for (let e = -6; e <= 6; e++) { const k = clamp(j + e, 0, B - 1) * A + ((t + a + A) % A); if (r < inner[k]) inner[k] = r; } }
  for (let k = 0; k < inner.length; k++) if (inner[k] > 1e8) inner[k] = inner[k ? k - 1 : 0]; const wall = blur(inner, 3, 3);
  for (let j = 0, k = 0; j <= NZ; j++) for (let i = 0; i <= NT; i++, k++) {
    const u = i / NT, v = j / NZ, a = u * Math.PI * 2, z = 1 + v * 603, t = u * A, rw = at(wall, t, z), o = at(near, t, z), lump = b1(u, v) * 0.65 + b2(u, v) * 0.35, r0 = rw - 9, r1 = rw - 4 + 11 * o * (0.35 + lump);
    p.set([Math.cos(a) * r0, Math.sin(a) * r0, z], k * 3); full.set([Math.cos(a) * (r1 - r0), Math.sin(a) * (r1 - r0), 0], k * 3); arr[k] = clamp(when(t, z, r1) * 0.9 + 0.25 * (lump - 0.5));
    if (j < NZ && i < NT) { const m = k, q = k + NT + 1; idx.push(m, m + 1, q, q, m + 1, q + 1); }
  }
  const skinGeo = new BufferGeometry(); skinGeo.setAttribute('position', new BufferAttribute(p, 3)); skinGeo.setAttribute('aOut', new BufferAttribute(full, 3)); skinGeo.setAttribute('aWhen', new BufferAttribute(arr, 1)); skinGeo.setIndex(idx); skinGeo.computeVertexNormals();
  const skin = new Mesh(skinGeo, new MeshStandardMaterial({ color: 0xffffff, roughness: 1 })); skin.material.customProgramCacheKey = () => 'column mat';
  skin.material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aOut; attribute float aWhen; uniform float uGrow; varying vec3 vMm; varying float vOn;').replace('#include <begin_vertex>', 'vOn = smoothstep(-.05, .42, uGrow * 1.06 - aWhen); vec3 transformed = position + aOut * vOn; vMm = transformed;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vMm; varying float vOn; ${NOISE}`)
      .replace('#include <color_fragment>', 'if (vOn < .02) discard; float f1 = fbm(vMm * .16), f2 = fbm(vec3(vMm.xy * .9, vMm.z * .45)); diffuseColor.rgb = mix(vec3(.40, .36, .265), vec3(.80, .79, .75), smoothstep(.15, .95, vOn * .5 + (f1 - .5) * 1.1 + f2 * .45));')
      .replace('#include <normal_fragment_maps>', 'vec3 dn = vec3(fbm(vMm * .3), fbm(vMm * .3 + 17.), fbm(vMm * .3 + 41.)) - .5; normal = normalize(normal + mat3(viewMatrix) * dn * 1.3);')
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(.2, .19, .17) * vOn;');
  };
  skin.frustumCulled = false; skin.receiveShadow = true; group.add(skin);

  // fine hairs on the coils and out of the mat
  const HAIRS = 52000, hp = new Float32Array(HAIRS * 12), hw = new Float32Array(HAIRS * 4), hu = new Float32Array(HAIRS * 4); let m = 0;
  for (let tries = 0; tries < HAIRS * 6 && m < HAIRS; tries++) {
    const v = Math.floor(rand() * (pos.length / 3)), x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2], r = Math.hypot(x, y), nx = nor[v * 4] / 127, ny = nor[v * 4 + 1] / 127, nz = nor[v * 4 + 2] / 127, out = (nx * x + ny * y) / r, w = aC[v * 4 + 1] / 255; if (out < -0.2 || w > 0.86 || rand() > 1.2 - w) continue;
    const l = (1.6 + 5.2 * rand() ** 2) * (1.25 - 0.6 * w), j = () => (rand() - 0.5) * 1.1, ax = nx + j(), ay = ny + j(), az = nz * 0.6 + j() * 0.8, k = l / (Math.hypot(ax, ay, az) || 1), mx = x + ax * k * 0.55, my = y + ay * k * 0.55, mz = z + az * k * 0.55 - l * 0.05;
    hp.set([x, y, z, mx, my, mz, mx, my, mz, x + ax * k * 0.9, y + ay * k * 0.9, z + az * k * 0.8 - l * 0.42], m * 12); hw.fill(clamp(w + 0.08 + 0.12 * rand()), m * 4, m * 4 + 4); hu.set([0, 0.55, 0.55, 1], m * 4); m++;
  }
  const hg = new BufferGeometry(); hg.setAttribute('position', new BufferAttribute(hp.subarray(0, m * 12), 3)); hg.setAttribute('aWhen', new BufferAttribute(hw.subarray(0, m * 4), 1)); hg.setAttribute('aU', new BufferAttribute(hu.subarray(0, m * 4), 1));
  const hair = new LineSegments(hg, new LineBasicMaterial({ color: 0xe9e6dc, transparent: true, depthWrite: false })); hair.material.customProgramCacheKey = () => 'column hair';
  hair.material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aWhen, aU; uniform float uGrow; varying float vA;').replace('#include <begin_vertex>', 'float g = smoothstep(0., .3, uGrow * 1.06 - aWhen); vA = g * mix(.42, .06, aU); vec3 transformed = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vA; uniform float uHair;').replace('#include <color_fragment>', '#include <color_fragment>\nif (vA < .004) discard; diffuseColor.a *= vA * uHair;');
  };
  hair.frustumCulled = false; group.add(hair);

  // the core, cast inside the clay column and standing out of it
  const CT = 160, CZ = 90, cn = (CT + 1) * (CZ + 1), cp = new Float32Array(cn * 3), ci = [], c1 = noise2(14, 9), c2 = noise2(60, 44);
  for (let j = 0, k = 0; j <= CZ; j++) for (let i = 0; i <= CT; i++, k++) { const u = i / CT, v = j / CZ, a = u * Math.PI * 2, r = CORE - 1.5 + 2.6 * c1(u, v) + 1.3 * c2(u, v), z = 560 + (TOP - 560) * v - (j === CZ ? 3 * c1(u, 0.3) + 2 * c2(u, 0.7) : 0); cp.set([Math.cos(a) * r, Math.sin(a) * r, z], k * 3); if (j < CZ && i < CT) { const q = k + CT + 1; ci.push(k, k + 1, q, q, k + 1, q + 1); } }
  const cg = new BufferGeometry(); cg.setAttribute('position', new BufferAttribute(cp, 3)); cg.setIndex(ci); cg.computeVertexNormals();
  const core = new Mesh(cg, new MeshStandardMaterial({ color: 0xffffff, roughness: 1, side: DoubleSide })); core.material.customProgramCacheKey = () => 'column core';
  core.material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vMm;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMm = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vMm; uniform float uCore, uGrow; ${NOISE}`)
      .replace('#include <color_fragment>', /* glsl */`if (vMm.z > uCore) discard; float a = fbm(vMm * .02), b = fbm(vMm * .07 + 3.), c = fbm(vMm * .4 + 9.);
        diffuseColor.rgb = mix(vec3(.33, .295, .235), vec3(.54, .505, .43), clamp(.5 + (a - .5) * 1.3 + (b - .5) * .55 + (c - .5) * .6, 0., 1.)); float seam = exp(-pow((atan(vMm.y, vMm.x) + 1.02 + .05 * (b - .5)) * 42., 2.)); diffuseColor.rgb *= 1. - .28 * seam;
        float yel = smoothstep(.0, .05, fbm(vMm * vec3(.019, .019, .011) + 7.) + .3 * (b - .5) + .12 * (c - .5) - .12 * smoothstep(660., 900., vMm.z) - mix(.72, .5, smoothstep(.1, .95, uGrow))); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.70, .64, .43) * (.72 + .56 * c), yel * .85);
        float ringw = smoothstep(30., 0., vMm.z - 598. - 34. * (b - .3)) * smoothstep(.1, .8, uGrow); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.72, .69, .6), ringw * .8);`)
      .replace('#include <normal_fragment_maps>', 'vec3 dn = vec3(fbm(vMm * .09), fbm(vMm * .09 + 17.), fbm(vMm * .09 + 41.)) - .5; normal = normalize(normal + mat3(viewMatrix) * dn * .5);');
  };
  core.receiveShadow = true; group.add(core);
  return { group, skin, hair, core };
}

/** glass case: four dark metal edges that fade towards the top, panes with a faint reflection, a base */
export function createCase(uniforms) {
  const S = 184, H = 1180, g = new Group(), bar = new MeshStandardMaterial({ color: 0x3a3d43, metalness: 0.6, roughness: 0.38 });
  const fade = (m, key) => { m.transparent = true; m.customProgramCacheKey = () => key; m.onBeforeCompile = (s) => { Object.assign(s.uniforms, uniforms); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vMm;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMm = (modelMatrix * vec4(position, 1.)).xyz;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vMm;').replace('#include <opaque_fragment>', `${key === 'case pane' ? 'diffuseColor.a *= smoothstep(-.35, .9, sin((vMm.x + vMm.y) * .011 + vMm.z * .0052 + 1.1)) ;' : ''} diffuseColor.a *= 1. - smoothstep(820., 1120., vMm.z);\n#include <opaque_fragment>`); }; return m; };
  fade(bar, 'case bar');
  for (const [x, y] of [[-S, -S], [S, -S], [S, S], [-S, S]]) { const m = new Mesh(new BoxGeometry(7, 7, H), bar); m.position.set(x, y, H / 2); g.add(m); }
  for (const [x, y, w, d] of [[0, -S, 2 * S, 7], [0, S, 2 * S, 7], [-S, 0, 7, 2 * S], [S, 0, 7, 2 * S]]) { const m = new Mesh(new BoxGeometry(w, d, 7), bar); m.position.set(x, y, 3.5); g.add(m); }
  const pane = fade(new MeshBasicMaterial({ color: 0xbfc8d6, opacity: 0.055, side: DoubleSide, depthWrite: false, blending: AdditiveBlending }), 'case pane'); pane.opacity = 0.055;
  for (const [x, y, a] of [[0, -S, 0], [0, S, 0], [-S, 0, 1], [S, 0, 1]]) { const m = new Mesh(new PlaneGeometry(2 * S - 7, H), pane); m.rotation.order = 'ZXY'; m.rotation.set(Math.PI / 2, 0, a ? Math.PI / 2 : 0); m.position.set(x, y, H / 2); m.renderOrder = 5; g.add(m); }
  return g;
}
