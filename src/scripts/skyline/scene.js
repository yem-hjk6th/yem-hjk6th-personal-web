// The station as a 3D scene. Its parts stand still; what is there at a time T is decided in the shaders. The shell is one surface: every point knows its
// place on the flat screen that hangs from the traced line, so the screens travel, their steps soften into the wave and the surface closes over the platform.
import { BufferAttribute, BufferGeometry, Color, ConeGeometry, DoubleSide, IcosahedronGeometry, InstancedBufferAttribute, InstancedBufferGeometry, InstancedMesh, LatheGeometry, Matrix4, Mesh, MeshBasicMaterial, MeshDepthMaterial, MeshLambertMaterial, MeshStandardMaterial, Quaternion, RGBADepthPacking, ShaderMaterial, ShapeUtils, Vector2, Vector3 } from 'three';
import { openStage } from '../printcell/stage.js';
import { rest } from '../slices.js';
import { ARCH, AX, BLOCKS, C, clamp, columns, D0, DECK, eyeFaces, fins, FIRST, grow, lerp, LOW, PLAT, PUT, rect, round, shellFaces, sights, skirtFaces, soft, state, STEPS, TOTAL, X0, X1 } from './model.js';
import { CITY, GREEN } from './data.js';
import { ARCS, BRIDGES, CLAY, FOOT, FORM, FORM2, HOLLOW, JOINTS, LAWN, LINES, MARKS, PAVED, PEOPLE, PIERS, PLAZA, POND, POSTS, QUAY, RIVER, ROAD2, ROADS, SAND, TREES } from './site.js';
import { pose, RENDER, window_ } from './views.js';
import { clearing } from './clear.js';
import { aim } from './film.js';

const RAD = Math.PI / 180, MID = (X0 + X1) / 2, HALF = (X1 - X0) / 2, f1 = (v) => Number(v).toFixed(3);
const COMMON = /* glsl */ `
uniform vec2 uFar; uniform vec3 uAu;
float hh(vec2 p) { return fract(sin(dot(p, vec2(41.31, 289.17))) * 43758.5453); }
float line(float d, float w, float px) { return (1. - smoothstep(w, w + px * 1.2, d)) * min(1., 2. * w / px); }
float soft(float u) { u = clamp(u, 0., 1.); return u * u * (3. - 2. * u); }
float far(vec2 p) { return 1. - smoothstep(uFar.x, uFar.y, length((p - vec2(-18., -40.)) / vec2(1.2, 1.))); }
float side(float x) { return abs(x - ${f1(MID)}) / ${f1(HALF)}; }`; // side: 0 in the middle of the shell, 1 at its ends
// back to the flat screen: x there, share of the height, stepped and softened height; height of the wave, side of the tracks
const MORPH = /* glsl */ `attribute vec4 aFlat; attribute vec2 aWave; uniform float uGo, uSoft, uFold, uDrop; varying float vFold;
vec3 morph(vec3 p) {
  bool n = aWave.y > 0.; float k = soft(uGo), c = n ? ${f1(PUT.N.c)} : ${f1(PUT.S.c)}, xo = (aFlat.x - c) / ${f1(PUT.S.k)}, h = mix(mix(aFlat.z, aFlat.w, soft(uSoft)), aWave.x, soft(uSoft - 1.)) * mix(1. / (n ? ${f1(PUT.N.h)} : ${f1(PUT.S.h)}), 1., k);
  vec3 s = vec3(mix(xo, aFlat.x, k), mix((n ? ${f1(PUT.N.from)} : ${f1(PUT.S.from)}) - .0225 * xo, (n ? ${f1(PUT.N.to)} : ${f1(PUT.S.to)}) - .0225 * aFlat.x, k), h * mix(1., aFlat.y, uDrop));
  vFold = soft(uFold * 1.45 - .45 * side(aFlat.x)); return mix(s, p, vFold); }`;

// matt parts take the light of the studio from this fit instead of looking it up for every pixel
const SKY = 'vec3 nw = (vec4(normal, 0.) * viewMatrix).xyz; totalEmissiveRadiance += (diffuseColor.rgb + .035) * max(vec3(.121, .122, .127) + nw.x * vec3(-.024, -.027, -.033) + nw.y * vec3(.042, .047, .055) + nw.z * vec3(.095, .093, .092), 0.);';

/** adds varyings, a shift, a cut, a color and a glow to a built-in material; everything fades into the page with the distance from the station */
function patch(m, key, uniforms, { attr = '', vert = '', normal = '', head = '', cut = '', color = '', glow = '', out = '', rough = '' }) {
  m.customProgramCacheKey = () => `skyline-${key}`;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms); const names = Object.entries(uniforms).filter(([k]) => k !== 'uFar' && k !== 'uAu' && !attr.includes(` ${k}`)).map(([k, u]) => (ArrayBuffer.isView(u.value) ? `uniform vec4 ${k}[${u.value.length / 4}];` : `uniform ${typeof u.value === 'number' ? 'float' : u.value.isColor || u.value.isVector3 ? 'vec3' : 'vec2'} ${k};`)).join('');
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vF;${COMMON}${names}${attr}`).replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${normal}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${vert}`)
      .replace('#include <project_vertex>', '#include <project_vertex>\n{ vec4 w = vec4(transformed, 1.);\n#ifdef USE_INSTANCING\nw = instanceMatrix * w;\n#endif\nvF = (modelMatrix * w).xyz; }');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vF;${COMMON}${names}${attr.replace(/attribute[^;]*;/g, '').replace(/vec3 morph[\s\S]*$/, '')}${head}`).replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${cut}`).replace('#include <color_fragment>', `#include <color_fragment>\n${color}`).replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${rough}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${glow}${m.isMeshLambertMaterial ? SKY : ''}`).replace('#include <opaque_fragment>', `${out}\noutgoingLight *= far(vF.xy);\n#include <opaque_fragment>`);
  };
  return m;
}
const geometry = (g, extra = {}) => { const G = new BufferGeometry(); G.setAttribute('position', new BufferAttribute(new Float32Array(g.pos), 3)); if (g.nor) G.setAttribute('normal', new BufferAttribute(new Float32Array(g.nor), 3)); for (const [k, [a, n]] of Object.entries(extra)) G.setAttribute(k, new BufferAttribute(new Float32Array(a), n)); if (g.idx) G.setIndex(g.idx); return G; };

/** flat faces: walls and caps of outlines, boxes, prisms. t: a value every corner carries (color or time) */
function solid() {
  const pos = [], nor = [], tag = [], q = [], idx = [];
  const quad = (a, b, c, d, t, uv = [0, 0, 1, 1]) => { const k = pos.length / 3, e = [0, 1, 2].map((i) => b[i] - a[i]), f = [0, 1, 2].map((i) => d[i] - a[i]); let n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]; const m = Math.hypot(...n) || 1; n = n.map((v) => v / m); [[a, uv[0], uv[1]], [b, uv[2], uv[1]], [c, uv[2], uv[3]], [d, uv[0], uv[3]]].forEach(([v, x, y]) => { pos.push(...v); nor.push(...n); tag.push(...t); q.push(x, y); }); idx.push(k, k + 1, k + 2, k, k + 2, k + 3); };
  const cap = (p, z, t, down = false) => { const k = pos.length / 3; for (const [x, y] of p) { pos.push(x, y, z); nor.push(0, 0, down ? -1 : 1); tag.push(...t); q.push(0, 0); } for (const [a, b, c] of ShapeUtils.triangulateShape(p.map((v) => new Vector2(v[0], v[1])), [])) { const s = (p[b][0] - p[a][0]) * (p[c][1] - p[a][1]) - (p[b][1] - p[a][1]) * (p[c][0] - p[a][0]) > 0 !== down; idx.push(k + a, k + (s ? b : c), k + (s ? c : b)); } };
  const wall = (p, z0, z1, t, from = 0) => { // where the outline turns gently the light turns with it, at a corner it breaks
    const m = p.length, N = p.map((a, i) => { const b = p[(i + 1) % m], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / l, (a[0] - b[0]) / l]; }), at = (i, j) => { const [a, b] = N[i], [c, d] = N[(j + m) % m], e = a * c + b * d > 0.85 ? 1 : 0, l = Math.hypot(a + c * e, b + d * e); return [(a + c * e) / l, (b + d * e) / l, 0]; };
    let u = from; p.forEach((a, i) => { const b = p[(i + 1) % m], l = Math.hypot(b[0] - a[0], b[1] - a[1]), k = nor.length; quad([a[0], a[1], z0], [b[0], b[1], z0], [b[0], b[1], z1], [a[0], a[1], z1], t, [u, z0, u + l, z1]); const v = at(i, i - 1), w = at(i, i + 1); [v, w, w, v].forEach((c, j) => { for (let q = 0; q < 3; q++) nor[k + j * 3 + q] = c[q]; }); u += l; });
  };
  const ring = (a, b, z, t) => a.forEach((p, i) => { const j = (i + 1) % a.length; quad([...p, z], [...a[j], z], [...b[j], z], [...b[i], z], t); }); // between two outlines with the same number of points
  const ccw = (p) => (p.reduce((s, v, i) => { const w = p[(i + 1) % p.length]; return s + v[0] * w[1] - w[0] * v[1]; }, 0) < 0 ? [...p].reverse() : p);
  const prism = (p, z0, z1, t) => { p = ccw(p); wall(p, z0, z1, t); cap(p, z1, t); }, box = (a, b, c, d, z0, z1, t) => prism([[a, c], [b, c], [b, d], [a, d]], z0, z1, t);
  return { pos, nor, tag, q, idx, quad, cap, wall, ring, prism, box, ccw };
}

export async function createStation(canvas, quality) {
  const stage = await openStage(canvas, quality), { scene, renderer, camera } = stage; renderer.shadowMap.autoUpdate = false;
  const fit = stage.resize; stage.resize = (w, h) => { fit(w, h); camera.clearViewOffset(); camera.updateProjectionMatrix(); }; // the middle stays the middle
  const lamps = []; scene.traverse((o) => { if (o.isLight) lamps.push(o); }); const key = lamps.find((l) => l.castShadow), rim = lamps.find((l) => l.isDirectionalLight && !l.castShadow), amb = lamps.find((l) => l.isAmbientLight);
  key.shadow.normalBias = 0.35; key.shadow.bias = -0.0006; key.color.set(0xfff6ea); key.intensity = 2.5; rim.color.set(0xd8e2f0); rim.intensity = 1.2; rim.position.set(-700, -900, 520); amb.intensity = 0.16; amb.color.set(0xd4dcea); scene.environmentIntensity = 0.42;
  const val = (v) => ({ value: v }), U = { uFar: val(new Vector2(330, 640)), uAu: val(new Color(0xf2bd45)), uCity: val(0), uHead: val(new Vector2()), uRead: val(0), uGold: val(0), uDrop: val(0), uGo: val(0), uSoft: val(0), uFold: val(0), uWhite: val(0), uSeams: val(0), uBlocks: val(0), uLamps: val(0), uPark: val(0), uDim: val(1), uKeep: val(1), uTime: val(0), uBeam: val(0), uFirm: val(0) }, gaps = clearing(); U.uShow = val(gaps.show);
  const pick = (...k) => Object.fromEntries(['uFar', 'uAu', ...k].map((n) => [n, U[n]]));
  const add = (G, m, { cast = true, depth = null, order = 0 } = {}) => { const o = new Mesh(G, m); o.castShadow = cast; o.receiveShadow = true; o.frustumCulled = false; o.renderOrder = order; if (depth) { o.customDepthMaterial = patch(new MeshDepthMaterial({ depthPacking: RGBADepthPacking }), ...depth); o.customDepthMaterial.side = DoubleSide; } scene.add(o); return o; };
  const std = (o) => new MeshStandardMaterial({ roughness: 0.75, ...o }), matt = (o) => new MeshLambertMaterial(o); // order: what stands in front is drawn first, the ground last

  await rest();
  // ---- ground, roads, water
  const ground = solid(), G = (c) => new Color(c).toArray(), at = (p, z, c) => ground.cap(ground.ccw(p), z, [...G(c), c === 'water' ? 1 : 0]);
  ground.cap([[-1100, -1100], [1100, -1100], [1100, 1100], [-1100, 1100]], -0.3, [0.022, 0.024, 0.026, 0]); ROADS.forEach((p) => ground.cap(ground.ccw(p), -0.15, [0.052, 0.054, 0.058, 0])); ground.cap(ground.ccw(PLAZA), 0, [0.062, 0.064, 0.068, 2]); RIVER.forEach((p) => ground.cap(ground.ccw(p), -0.08, [0.035, 0.057, 0.098, 1]));
  add(geometry(ground, { aTag: [ground.tag, 4] }), patch(matt(), 'ground', pick('uTime', 'uDim', 'uKeep', 'uPark'), {
    attr: 'attribute vec4 aTag; varying vec4 vTag;', vert: 'vTag = aTag;', color: 'bool water = vTag.a > .5 && vTag.a < 1.5; diffuseColor.rgb = vTag.rgb * (vTag.a > .5 ? 1. : uDim); if (water) { float w = sin(vF.x * .045 + sin(vF.y * .031) * 1.6 + uTime * .22) * sin(vF.y * .06 - vF.x * .017 + uTime * .16); diffuseColor.rgb *= 1. + .10 * w; } else if (vTag.a > 1.5) { vec3 pave = vec3(.150, .152, .154) * (.94 + .12 * hh(floor(vF.xy / 9.))); diffuseColor.rgb = mix(vTag.rgb, pave, soft((uPark * 1.3 - (vF.x + 285.) / 590.) / .3)); } if (vTag.a > .5) diffuseColor.rgb *= uKeep;' }), { cast: false, order: -1 });

  // ---- ways over the river: the road bridges are there from the start, the footbridges and the deck by the water come with the park
  const span = solid(), way = (s, t) => s.slice(1).forEach(([a, b, c, d, z], i) => { const [e, f, g, h, y] = s[i]; span.quad([e, f, y], [g, h, y], [c, d, z], [a, b, z], t); span.quad([a, b, -0.3], [e, f, -0.3], [e, f, y], [a, b, z], t); span.quad([g, h, -0.3], [c, d, -0.3], [c, d, z], [g, h, y], t); });
  const strip = (s, u, v, up) => s.map(([a, b, c, d, z]) => [lerp(a, c, u), lerp(b, d, u), lerp(a, c, v), lerp(b, d, v), z + up]); // a part of the width, raised
  BRIDGES.forEach(({ walk: [a, b], at }) => { const w = at[1][2] - at[1][0], u = a / w, v = 1 - b / w; way(strip(at, u, v, 0), [0.052, 0.054, 0.058, 0]); way(strip(at, 0, u, 0.15), [0.17, 0.172, 0.178, 0]); way(strip(at, v, 1, 0.15), [0.17, 0.172, 0.178, 0]); });
  FOOT.forEach((s) => way(s, [0.14, 0.14, 0.142, 1])); span.prism(QUAY, -0.3, 0.7, [0.14, 0.14, 0.142, 1]); PAVED.forEach((p) => span.cap(span.ccw(p), 0.82, [0.30, 0.302, 0.305, 1])); span.cap(span.ccw(SAND), 0.82, [0.215, 0.21, 0.2, 1]);
  const SP = { attr: 'attribute vec4 aTag; varying vec4 vTag;', vert: 'vTag = aTag;', cut: 'float come = uPark * 1.3 - (vF.x + 285.) / 590.; if (vTag.a > .5 && come < 0.) discard;' };
  add(geometry(span, { aTag: [span.tag, 4] }), patch(matt(), 'span', pick('uPark', 'uDim'), { ...SP, color: 'diffuseColor.rgb = vTag.a > .5 ? mix(uAu, vTag.rgb, soft(come / .22)) : vTag.rgb * uDim;' }), { depth: ['span-d', pick('uPark'), SP], order: -2 });

  await rest();
  // ---- the city: every block rises once, the nearest to the station first, the farthest last; those that the line follows turn blue while it reads them
  // A block that stands in the way fades out (clear.js): it leaves the common mesh and is drawn by itself, over everything behind it.
  const city = solid(), lot = [], lots = []; CITY.forEach(([h, x, p], i) => { const from = city.idx.length; const c = []; for (let i = 0; i < p.length; i += 2) c.push([p[i], p[i + 1]]); const y = c.reduce((s, v) => s + v[1], 0) / c.length, m = c.reduce((s, v) => s + v[0], 0) / c.length; city.prism(c, 0, h, [x, x ? Math.sign(y) : 0, (Math.hypot(m + 18, y + 40) - 175) / 370, h]); lots.push([from, city.idx.length - from]); while (lot.length < city.pos.length / 3) lot.push(i); });
  const RISE = { attr: 'attribute vec4 aTag; varying vec4 vTag;', vert: 'vTag = aTag; transformed.z *= soft(uCity * 2.2 - 1.2 * aTag.z) + .0001;' };
  const LOT = { attr: RISE.attr + ' attribute float aLot; varying float vShow;', vert: RISE.vert + ' { int k = int(aLot + .5); vShow = uShow[k >> 2][k & 3]; }' }, cityU = pick('uCity', 'uHead', 'uRead', 'uDim', 'uShow'), cityG = geometry(city, { aTag: [city.tag, 4], aLot: [lot, 1] }), look = {
    color: `float read = vTag.y == 0. ? 0. : uRead * smoothstep(0., 14., vTag.x - (vTag.y < 0. ? uHead.x : uHead.y)); float up = smoothstep(-.2, 1., vF.z / max(vTag.w, 1.)); diffuseColor.rgb = mix(vec3(.094, .101, .112) * (.62 + .38 * up) * uDim, vec3(.105, .19, .36) * (.45 + .55 * up), read);`, glow: 'totalEmissiveRadiance += vec3(.018, .038, .08) * read;' };
  add(cityG, patch(matt(), 'city', cityU, { ...LOT, vert: LOT.vert + ' if (vShow < .999) transformed = vec3(0., 0., -9.);', ...look }), { depth: ['city-d', pick('uCity'), RISE], order: -5 });
  const sheer = patch(matt({ transparent: true }), 'city-fade', cityU, { ...LOT, ...look, out: 'diffuseColor.a = vShow;' }), fading = lots.map(([from, n]) => { const g = new BufferGeometry(); for (const [k, a] of Object.entries(cityG.attributes)) g.setAttribute(k, a); g.setIndex(cityG.index); g.setDrawRange(from, n); const o = add(g, sheer, { cast: false }); o.visible = false; return o; });

  await rest();
  // ---- railway, platforms, elevated road
  const rail = solid(), deck = [0.30, 0.305, 0.31, 0], pale = [0.40, 0.405, 0.41, 0], road = [0.075, 0.077, 0.081, 0], L = 640;
  rail.box(-L, L, -65.7, -46.2, 8.6, DECK - 0.35, deck); rail.box(-L, L, -65.9, -65.3, 8.2, DECK + 0.55, pale); rail.box(-L, L, -46.6, -46, 8.2, DECK + 0.55, pale); rail.box(-L, L, -61, -51, 7.6, 8.6, deck);
  for (const y of [-62.1, -60.7, -58, -56.6, -53.9, -52.5, -50, -48.6]) rail.box(-L, L, y - 0.1, y + 0.1, DECK - 0.35, DECK - 0.1, [0.62, 0.63, 0.64, 0]);
  for (const x of PIERS) { rail.box(x - 1.3, x + 1.3, -60.4, -51.6, 0, 6.6, deck); rail.box(x - 1.6, x + 1.6, -63, -49, 6.6, 8.6, deck); }
  for (const s of [-1, 1]) { const y = (a, b) => (s < 0 ? [AX - b, AX - a] : [AX + a, AX + b]), P = [...pale.slice(0, 3), 0]; rail.box(-137, 88, ...y(9.9, 21), 11.9, PLAT, P); rail.box(-108, 74, ...y(10.4, 23.4), 0, 11.9, [0.10, 0.10, 0.10, 0]); for (const x of POSTS) rail.box(x - 0.6, x + 0.6, ...y(18.6, 19.8), 0, 11.9, pale); }
  { const [a, b] = ROAD2.y, [c, d] = ROAD2.z; rail.box(-L, L, a, b, c, d, road); for (const y of [a, (a + b) / 2, b - 0.5]) rail.box(-L, L, y, y + 0.5, d, d + 0.7, [0.17, 0.172, 0.178, 0]); for (let k = -30; k <= 30; k++) { const x = ROAD2.x - ROAD2.pitch * k; if (Math.abs(x) < L) for (const y of ROAD2.posts) rail.box(x - 0.8, x + 0.8, y - 1.6, y + 1.6, 0, c, [0.13, 0.132, 0.137, 0]); } }
  add(geometry(rail, { aTag: [rail.tag, 4] }), patch(matt(), 'rail', pick('uDim'), { attr: 'attribute vec4 aTag; varying vec4 vTag;', vert: 'vTag = aTag;', color: 'diffuseColor.rgb = vTag.rgb * (vF.y < -110. ? uDim : 1.);' }), { depth: ['rail-d', pick(), {}], order: -4 });

  await rest();
  // ---- the shell
  const sh = shellFaces(), M = { attr: MORPH + 'attribute vec3 aKind; varying vec3 vKind; varying float vX;', vert: 'transformed = morph(transformed); vKind = aKind; vX = aFlat.x; vShare = aFlat.y;' };
  M.attr = `attribute vec3 aKind; varying vec3 vKind; varying float vX, vShare; ${MORPH}`;
  const shellG = geometry(sh, { aFlat: [sh.flat, 4], aWave: [sh.wave, 2], aKind: [sh.kind, 3] });
  const shell = add(shellG, patch(std({ roughness: 0.52, side: DoubleSide, transparent: true }), 'shell', pick('uGo', 'uSoft', 'uFold', 'uDrop', 'uWhite', 'uSeams', 'uFirm'), {
    ...M, cut: 'if (vFold < .002 && vKind.x > 3.5) discard;', normal: 'objectNormal = normalize(mix(vec3(0., aWave.y, .001), objectNormal, soft(uFold * 1.45 - .45 * side(aFlat.x))));',
    color: /* glsl */ `float au = 1. - soft((uWhite * 1.35 - side(vX)) / .3); { float k = vKind.x, v = vKind.y, len = vKind.z, px = max(fwidth(vX), 1e-3), pv = max(fwidth(v) * len, 1e-3), on = soft((uSeams * 1.3 - side(vX)) / .22); vec3 c = vec3(.84, .85, .86); bool mid = vX > -121. && vX < 85.;
      if (k > .5 && k < 1.5) { c = vec3(.47, .478, .49); c *= 1. - .34 * on * line(abs(fract(v * len / .85) - .5) * .85, .07, pv); }
      else if (k > 1.5 && k < 2.5) { c *= 1. - .20 * on * line(abs(fract(vX / 1.62) - .5) * 1.62, .05, px); }
      else if (k > 2.5 && k < 3.5) c *= 1. - .42 * on * line(abs(fract(vX / 3.24) - .5) * 3.24, .075, px);
      else if (k > 3.5 && k < 4.5) c = vec3(.70, .71, .72); else if (k > 4.5 && k < 5.5) c = vec3(.46, .45, .44);
      if (mid && k > 1.5 && k < 3.5) { float a = k < 2.5 ? (1. - v) * len : v * len; c = mix(c, vec3(.13, .135, .14), on * line(a, .17, pv)); if (k < 2.5) c = mix(c, vec3(.13, .135, .14), on * line(v * len, .22, pv)); }
      diffuseColor.rgb = mix(c, uAu * .9, au); diffuseColor.a = mix(mix(.62, .34, clamp(vShare, 0., 1.)), 1., uFirm); }`,
    glow: 'totalEmissiveRadiance += uAu * mix(.34, .20, uFirm) * au;', rough: 'roughnessFactor = mix(roughnessFactor, .42, au);' }), { depth: ['shell-d', pick('uGo', 'uSoft', 'uFold', 'uDrop'), M], order: -9 });

  // the reading: from the roof that gives a step its height a light band runs level to the plane of the line
  const see = { pos: [], q: [], idx: [] }; sights().forEach(({ side, e, H, h, y, x }) => { const k = see.pos.length / 3, w = e[1][0] - e[0][0]; [[...e[0], H, 0, 0], [...e[1], H, 0, 1], [e[1][0], y[1], h, 1, 1], [e[0][0], y[0], h, 1, 0]].forEach(([a, b, z, t, u]) => { see.pos.push(a, b, z + 0.12); see.q.push(t, u, x, side === 'S' ? w : -w); }); see.idx.push(k, k + 1, k + 2, k, k + 2, k + 3); });
  const beams = new Mesh(geometry(see, { aQ: [see.q, 4] }), new ShaderMaterial({ transparent: true, depthWrite: false, side: DoubleSide, uniforms: { uHead: U.uHead, uBeam: U.uBeam, uFar: U.uFar, uAu: U.uAu }, vertexShader: `attribute vec4 aQ; varying vec4 vQ; varying vec3 vF; void main() { vQ = aQ; vF = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `${COMMON} uniform vec2 uHead; uniform float uBeam; varying vec4 vQ; varying vec3 vF; void main() { float w = abs(vQ.w), on = clamp((vQ.z - (vQ.w > 0. ? uHead.x : uHead.y)) / 85., 0., 1.), t = vQ.x, px = max(fwidth(vQ.y) * w, 1e-3), rim = max(line(vQ.y * w, .25, px), line((1. - vQ.y) * w, .25, px)); if (t > soft(on) + .0001 || on <= 0.) discard; gl_FragColor = vec4(vec3(.36, .57, 1.), (.10 + .16 * t + .55 * rim) * uBeam * far(vF.xy));\n#include <colorspace_fragment>\n}` }));
  beams.frustumCulled = false; beams.renderOrder = 12; scene.add(beams);

  // the traced line, drawn as wide as a pen stroke; it stays on the upper edge of the screens until the surface has closed
  const edges = ['S', 'N'].map((side) => ({ side, c: columns(side) })), total = edges.reduce((s, e) => s + e.c.length - 1, 0), A = new Float32Array(total * 3), B = new Float32Array(total * 3), share = new Float32Array(total * 3);
  { let i = 0; edges.forEach(({ side, c }, j) => { const len = [0], P = PUT[side]; for (let k = 1; k < c.length; k++) len.push(len[k - 1] + Math.hypot((c[k][0] - c[k - 1][0]) / P.k, (c[k][1] - c[k - 1][1]) / P.h)); const l = len[len.length - 1]; for (let k = 0; k < c.length - 1; k++, i++) share.set([1 - len[k] / l, 1 - len[k + 1] / l, j], i * 3); }); }
  const inkG = new InstancedBufferGeometry(); inkG.setAttribute('position', new BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3)); inkG.setIndex([0, 2, 1, 0, 3, 2]); const aA = new InstancedBufferAttribute(A, 3), aB = new InstancedBufferAttribute(B, 3); aA.setUsage(35048); aB.setUsage(35048); inkG.setAttribute('aA', aA); inkG.setAttribute('aB', aB); inkG.setAttribute('aShare', new InstancedBufferAttribute(share, 3)); inkG.instanceCount = total;
  const inkU = { uSize: val(new Vector2(1, 1)), uWide: val(3), uDone: val(new Vector2()), uInk: val(new Color()), uShow: val(1), uFar: U.uFar }, inkM = (front) => new ShaderMaterial({ transparent: true, depthTest: front, depthWrite: false, uniforms: { ...inkU, uPart: val(front ? 1 : 0.3) }, vertexShader: /* glsl */ `attribute vec3 aA, aB, aShare; uniform vec2 uSize, uDone; uniform float uWide; varying float vCut, vHead;
    void main() { float t = aShare.z < .5 ? uDone.x : uDone.y; vCut = t - mix(aShare.x, aShare.y, position.y); vHead = t < 1. ? exp(-max(vCut, 0.) * 70.) : 0.; vec4 a = projectionMatrix * modelViewMatrix * vec4(aA, 1.), b = projectionMatrix * modelViewMatrix * vec4(aB, 1.); vec2 d = (b.xy / b.w - a.xy / a.w) * uSize; float l = length(d); d = l > 1e-4 ? d / l : vec2(1., 0.); vec4 p = mix(a, b, position.y); float w = uWide * (1. + 1.3 * vHead); p.xy += (vec2(-d.y, d.x) * position.x + d * (position.y * 2. - 1.) * .7) * w / uSize * p.w; p.z -= .0004 * p.w; gl_Position = p; }`,
    fragmentShader: /* glsl */ `uniform vec3 uInk; uniform float uShow, uPart; varying float vCut, vHead; void main() { if (vCut < 0.) discard; gl_FragColor = vec4(mix(uInk, vec3(1.), .55 * vHead), uShow * uPart);\n#include <colorspace_fragment>\n}` });
  const ink = [false, true].map((front) => { const o = new Mesh(inkG, inkM(front)); o.frustumCulled = false; o.renderOrder = 20; scene.add(o); return o; });
  // the two stepped lines stay as a thin outline at the edges while the shell rises between them, so that the crest can be read against the steps
  const old = { a: [], b: [] }; for (const side of ['S', 'N']) { const P = PUT[side], q = LOW[side].flatMap(([a, b, h]) => [[a, h], [b, h]]).map(([x, h]) => [x, P.to - 0.0225 * x, h + 0.25]); for (let i = 0; i < q.length - 1; i++) { old.a.push(...q[i]); old.b.push(...q[i + 1]); } }
  const oldG = new InstancedBufferGeometry(); oldG.setAttribute('position', inkG.getAttribute('position')); oldG.setIndex(inkG.getIndex()); oldG.setAttribute('aA', new InstancedBufferAttribute(new Float32Array(old.a), 3)); oldG.setAttribute('aB', new InstancedBufferAttribute(new Float32Array(old.b), 3)); oldG.setAttribute('aShare', new InstancedBufferAttribute(new Float32Array(old.a.length), 3)); oldG.instanceCount = old.a.length / 3;
  const oldM = inkM(true); oldM.uniforms = { ...oldM.uniforms, uWide: val(2), uDone: val(new Vector2(2, 2)), uInk: val(new Color(0xd9b04a)) }; const outline = new Mesh(oldG, oldM); outline.frustumCulled = false; outline.renderOrder = 19; scene.add(outline);
  function edge(st) { // upper edge of the screens now, by the same rule as in the shader
    const k = soft(st.go), s1 = soft(st.soften), s2 = soft(st.soften - 1), F = (x) => soft(st.fold * 1.45 - 0.45 * (Math.abs(x - MID) / HALF)); let i = 0;
    for (const { side, c } of edges) { const P = PUT[side], put = ([x, h0, h1, z0], out, j) => { const xo = (x - P.c) / P.k, h = lerp(lerp(h0, h1, s1), z0, s2) * lerp(1 / P.h, 1, k), f = F(x); out[j] = lerp(lerp(xo, x, k), x, f); out[j + 1] = lerp(lerp(P.from - 0.0225 * xo, P.to - 0.0225 * x, k), AX + P.s * D0, f); out[j + 2] = lerp(h, z0, f) + 0.25; }; for (let n = 0; n < c.length - 1; n++, i++) { put(c[n], A, i * 3); put(c[n + 1], B, i * 3); } } aA.needsUpdate = aB.needsUpdate = true;
  }

  await rest();
  // ---- glass, louvers and fins between the shell and the ground
  const sk = skirtFaces(), SK = { attr: 'attribute vec4 aQ; varying vec4 vQ;', vert: 'vQ = aQ;', cut: 'if (uSeams * 1.35 - side(vQ.x) < 0.) discard;' };
  const warm = /* glsl */ `vec3 warm(float bay, float u) { return mix(vec3(1., .60, .27), vec3(1., .72, .42), hh(vec2(bay, 3.7))) * (.55 + .55 * hh(vec2(bay, 9.1))) * mix(.72, 1.18, u); }`;
  const skirt = add(geometry(sk, { aQ: [sk.q, 4] }), patch(std({ roughness: 0.3, side: DoubleSide }), 'skirt', pick('uSeams', 'uLamps'), {
    ...SK, head: warm, color: /* glsl */ `float glass = step(.5, vQ.z), share = clamp((vF.z - (vQ.z > 1.5 ? ${f1(PLAT)} : 0.)) / max(vQ.w, .01), 0., 1.), bar = 0., edge = 1. - soft((uSeams * 1.35 - side(vQ.x)) / .16); { float px = max(fwidth(vQ.x), 1e-3), h = share * vQ.w, ph = max(fwidth(h), 1e-3);
      if (glass < .5) { float n = 13., t = fract(share * n), pt = max(fwidth(share * n), 1e-3), gap = smoothstep(.64 - pt, .64 + pt, t) * (1. - smoothstep(1. - pt * .5, 1., t)); gap = mix(gap, .32, smoothstep(.35, .9, pt)) * smoothstep(.10, .42, vQ.w / n); diffuseColor.rgb = mix(vec3(.80, .81, .82) * (1. - .16 * t * smoothstep(.10, .42, vQ.w / n)), vec3(.13, .134, .14), gap); }
      else { float m = vQ.z > 1.5 ? 3.24 : 2.5; bar = max(line(abs(fract(vQ.x / m) - .5) * m, .09, px), line(abs(fract(h / 2.9) - .5) * 2.9, .07, ph)); diffuseColor.rgb = mix(vec3(.022, .026, .032), vec3(.30, .30, .30), bar); } diffuseColor.rgb = mix(diffuseColor.rgb, uAu, edge * .9); }`,
    rough: 'if (glass < .5) roughnessFactor = .7; else roughnessFactor = .16;', glow: 'if (glass > .5) totalEmissiveRadiance += warm(floor(vQ.x / 2.5), share) * uLamps * (1. - .8 * bar) * (vQ.z > 1.5 ? .46 : .74);' }), { depth: ['skirt-d', pick('uSeams'), SK], order: -7 });
  { const f = solid(), list = fins(), g = []; for (const { a, b, s } of list) { const w = 0.11, d = 0.42 * s, k = f.pos.length / 3; for (const [x0, x1, y0, y1] of [[-w, -w, 0, d], [w, w, 0, d], [-w, w, d, d]]) f.quad([a[0] + x0, a[1] + y0, a[2]], [a[0] + x1, a[1] + y1, a[2]], [b[0] + x1, b[1] + y1, b[2]], [b[0] + x0, b[1] + y0, b[2]], [a[0], 0, 0, 0]); for (let i = k; i < f.pos.length / 3; i++) g.push(a[2] + (b[2] - a[2]) * 0); }
    const FN = { attr: 'attribute vec4 aTag; varying float vG;', vert: 'vG = soft((uSeams * 1.35 - side(aTag.x) - .06) / .3); transformed.z *= vG;' }; add(geometry(f, { aTag: [f.tag, 4] }), patch(std({ roughness: 0.5, side: DoubleSide }), 'fins', pick('uSeams'), { ...FN, cut: 'if (vG < .001) discard;', color: 'diffuseColor.rgb = mix(uAu, vec3(.74, .75, .76), soft(vG * 3. - 2.));' }), { cast: false });
    const sign = solid(); for (const s of [-1, 1]) { const y = AX + s * (C.g(-20) + 1.1); sign.box(-26.9, -13, y - 0.35, y + 0.35, 3.05, 3.65, [-20, 0, 0, 0]); } add(geometry(sign, { aTag: [sign.tag, 4] }), patch(std({ roughness: 0.5 }), 'sign', pick('uSeams'), { ...FN, vert: 'vG = soft((uSeams * 1.35 - .5) / .3);', cut: 'if (vG < .5) discard;', color: 'diffuseColor.rgb = vec3(.74, .75, .76);' }), { cast: false }); }
  const ey = eyeFaces(), eye = add(geometry(ey, { aQ: [ey.q, 3] }), patch(std({ roughness: 0.42, side: DoubleSide }), 'eye', pick('uSeams', 'uLamps'), {
    attr: 'attribute vec3 aQ; varying vec3 vQ;', vert: 'vQ = aQ;', cut: 'if (vQ.z > uSeams * 1.6 - .15) discard;', head: warm,
    color: 'float bar; { vec2 p = vQ.xy + vec2(17., 22.4); vec2 w = max(fwidth(p), 1e-3); float a = p.x * .62 + p.y, b = p.x * .62 - p.y, m = 1.9; float pa = max(fwidth(a), 1e-3); bar = max(max(line(abs(fract(a / m) - .5) * m, .09, pa), line(abs(fract(b / m) - .5) * m, .09, pa)), smoothstep(.965, .985, vQ.z)); diffuseColor.rgb = mix(vec3(.03, .04, .052), vec3(.62, .63, .64), bar); }', glow: 'totalEmissiveRadiance += mix(vec3(.20, .24, .30), vec3(1., .66, .36), .72) * uLamps * (1. - .85 * bar) * (.34 + .30 * (1. - vQ.z));' }), { cast: false });

  await rest();
  // ---- low blocks: slabs and bands of glass, one block after the other; the slabs that join them with the station; planted roofs come with the park
  const slab = solid(), pane = solid(), green = solid(), n = BLOCKS.length; BLOCKS.forEach(({ name, h, cs, floors, out, rooms }, i) => {
    const t = [i / n, h, 1, 0], P = (o) => round(grow(cs, o)), top = P(0), inner = P(-0.75); slab.wall(top, h - 1.05, h, t); slab.ring(top, inner, h, t); slab.wall([...inner].reverse(), h - 0.42, h, t); slab.cap(inner, h - 0.42, t); slab.cap(top, h - 1.05, t, true);
    floors.forEach((z, k) => { const o = round(grow(rooms, k || name[0] === 'S' ? out : out * 0.6)), up = k + 1 < floors.length ? floors[k + 1] - 0.62 : h - 1.05; slab.wall(o, z - (k ? 0.62 : 0.35), z, t); slab.cap(o, z, t); if (k) slab.cap(o, z - 0.62, t, true); pane.wall(round(grow(rooms, -1.3)), z, up, [i / n, h, k, i]); });
    if (name === 'SE') slab.box(167.8, 216.2, -99.4, -82, 0, 6.6, t);
    GREEN.filter((g) => g[0] === name).forEach(([, r, c]) => green.cap(round(rect(r, c)), h - 0.3, [0.06 + (i / n) * 0.8, 0, 0, 1])); });
  JOINTS.forEach(([p, z], i) => { const o = round(p); slab.wall(slab.ccw(o), z - 0.7, z, [0.84 + i * 0.01, 12, 1, 0]); slab.cap(o, z, [0.84 + i * 0.01, 12, 1, 0]); slab.cap(o, z - 0.7, [0.84 + i * 0.01, 12, 1, 0], true); });
  const UP = { attr: 'attribute vec4 aTag; attribute vec2 aUv; varying vec4 vTag; varying vec2 vUv2; varying float vG;', vert: 'vTag = aTag; vUv2 = aUv; vG = soft((uBlocks - aTag.x * .74) / .26); transformed.z *= vG;', cut: 'if (vG < .002) discard;' };
  add(geometry(slab, { aTag: [slab.tag, 4], aUv: [slab.q, 2] }), patch(matt(), 'slab', pick('uBlocks'), { ...UP, color: 'diffuseColor.rgb = mix(uAu, vec3(.74, .745, .75), soft(vG * 2.6 - 1.6));' }), { depth: ['slab-d', pick('uBlocks'), UP], order: -8 });
  add(geometry(pane, { aTag: [pane.tag, 4], aUv: [pane.q, 2] }), patch(std({ roughness: 0.18 }), 'pane', pick('uBlocks', 'uLamps'), { ...UP, head: warm, color: 'float bar; { float px = max(fwidth(vUv2.x), 1e-3); bar = line(abs(fract(vUv2.x / 2.7) - .5) * 2.7, .10, px); diffuseColor.rgb = mix(vec3(.022, .026, .032), vec3(.34), bar); }', glow: '{ float bay = floor(vUv2.x / 8.1 + vTag.w * 17. + vTag.z * 5.), on = step(.26, hh(vec2(bay, vTag.w + vTag.z * 3.1))); totalEmissiveRadiance += warm(bay, .7) * uLamps * on * (1. - .8 * bar) * .52; }' }), { cast: false, order: -6 });

  await rest();
  // ---- the park: lawns, planted roofs, water, parking bays, the white form, trees, people
  const park = solid(); const T0 = (p) => clamp((p.reduce((s, v) => s + v[0], 0) / p.length + 285) / 590); LAWN.forEach((p) => park.cap(park.ccw(p), 0.14, [T0(p), 0, 0, 0])); POND.forEach((p) => park.cap(park.ccw(p), 0.1, [T0(p), 0, 0, 2])); LINES.forEach(([a, b, c, d]) => park.cap([[a, c], [b, c], [b, d], [a, d]], 0.12, [T0([[a, c], [b, d]]), 0, 0, 3]));
  { const o = park.ccw(FORM), t = [0.06, 0, 0, 4]; park.wall(o, 0, 1.5, t); park.cap(o, 1.5, t); for (const [x, y, a, b, r] of HOLLOW) for (const [k, z, c] of [[1.3, 2.3, 4], [0.95, 2.35, 5]]) { const e = Array.from({ length: 28 }, (_, i) => { const w = (i / 28) * Math.PI * 2, u = Math.cos(w) * a * k, v = Math.sin(w) * b * k; return [x + u * Math.cos(r) - v * Math.sin(r), y + u * Math.sin(r) + v * Math.cos(r)]; }); if (c === 4) park.wall(e, z - 0.7, z, [0.06, 0, 0, 4]); park.cap(e, z, [0.06, 0, 0, c]); } }
  { const t = [0.1, 0, 0, 4]; FORM2.forEach((p, i) => { const o = park.ccw(p), z = [1.1, 1.14, 1.5][i], c = [4, 5, 4][i]; if (i !== 1) park.wall(o, i ? 1.1 : 0, z, t); park.cap(o, z, [0.1, 0, 0, c]); }); }
  CLAY.forEach((c) => { const p = rect(c); park.cap(park.ccw(p), 0.1, [T0(p), 0, 0, 6]); }); MARKS.forEach(([a, b, c, d]) => park.cap([[a, c], [b, c], [b, d], [a, d]], 0.26, [T0([[a, c], [b, d]]), 0, 0, 3]));
  ARCS.forEach(([x, y, r, a, b]) => { const n = Math.ceil((b - a) * 4), at = (k, q) => { const w = a + ((b - a) * k) / n; return [x + Math.cos(w) * q, y + Math.sin(w) * q]; }; for (let k = 0; k < n; k++) park.cap([at(k, r - 0.13), at(k, r + 0.13), at(k + 1, r + 0.13), at(k + 1, r - 0.13)], 0.26, [T0([[x, y]]), 0, 0, 3]); });
  const first = park.pos.length / 3; { const k = first; park.pos.push(...green.pos); park.nor.push(...green.nor); park.tag.push(...green.tag); park.q.push(...green.q); green.idx.forEach((i) => park.idx.push(i + k)); }
  const PK = { attr: 'attribute vec4 aTag; varying vec4 vTag;', vert: 'vTag = aTag;', cut: 'float come = uPark * 1.3 - vTag.x; if (come < 0.) discard;' };
  add(geometry(park, { aTag: [park.tag, 4] }), patch(matt(), 'park', pick('uPark'), { ...PK, color: `{ float k = vTag.w; vec3 c = k < .5 ? vec3(.060, .105, .050) : k < 1.5 ? vec3(.085, .165, .062) : k < 2.5 ? vec3(.06, .125, .27) : k < 3.5 ? vec3(.33, .33, .32) : k < 4.5 ? vec3(.56, .568, .576) : k < 5.5 ? vec3(.13, .135, .14) : vec3(.180, .098, .070); if (k < 1.5) c *= .95 + .10 * hh(floor(vF.xy * 2.2)); diffuseColor.rgb = mix(uAu, c, soft(come / .22)); }` }), { cast: false, order: -2 });
  const Q = new Quaternion(), V = new Vector3(), W = new Vector3(), Mx = new Matrix4(), many = (g, m, list, put, o) => { const q = new InstancedMesh(g, m, list.length), s = new Float32Array(list.length); list.forEach((v, i) => { put(v, i); q.setMatrixAt(i, Mx.compose(V, Q, W)); s[i] = T0([[v[0], v[1]]]); }); g.setAttribute('aT', new InstancedBufferAttribute(s, 1)); q.frustumCulled = false; q.castShadow = true; q.receiveShadow = true; q.renderOrder = -3; if (o) q.customDepthMaterial = patch(new MeshDepthMaterial({ depthPacking: RGBADepthPacking }), ...o); scene.add(q); return q; };
  const TR = { attr: 'attribute float aT;', vert: 'transformed *= soft((uPark * 1.35 - aT - .06) / .24) + .0001;' }, leaf = (c, k) => patch(matt({ color: c, flatShading: k === 'round' }), `tree-${k}`, pick('uPark'), { attr: `${TR.attr} attribute float aShow;`, vert: `transformed *= aShow; ${TR.vert}` }), wood = [1, 0].map((k) => TREES.flatMap((t, i) => (t[3] === k ? [i] : [])));
  const cone = new ConeGeometry(1, 2, 7, 1); cone.rotateX(Math.PI / 2); cone.translate(0, 0, 1.25); const ball = new IcosahedronGeometry(1, 1); ball.translate(0, 0, 1.05);
  const grove = [many(cone, leaf(0x33452c, 'point'), wood[0].map((i) => TREES[i]), (t) => { V.set(t[0], t[1], 0); W.set(t[2] * 0.25, t[2] * 0.25, t[2] * 0.44); }, ['tree-d1', pick('uPark'), TR]), many(ball, leaf(0x2f3f2a, 'round'), wood[1].map((i) => TREES[i]), (t, i) => { V.set(t[0], t[1], 0); W.set(t[2] * 0.46, t[2] * 0.44, t[2] * 0.47); Q.setFromAxisAngle(UPZ, i * 1.7); }, ['tree-d2', pick('uPark'), TR])]; Q.identity(); grove.forEach((o, k) => { const a = new InstancedBufferAttribute(new Float32Array(wood[k].length).fill(1), 1); a.setUsage(35048); o.geometry.setAttribute('aShow', a); });
  const clear = (T, dt) => { // blocks and trees in the way: the far ones are drawn first, a tower after the block it stands in
    if (!gaps.step(camera.position, T > STEPS.screens[0] + 2.2, dt)) return; const c = camera.position; fading.forEach((o, i) => { const s = gaps.show[i], r = gaps.root[i], [x, y] = gaps.mid[r < 0 ? i : r]; o.visible = s > 0 && s < 0.999; o.renderOrder = 60 - Math.hypot(x - c.x, y - c.y) / 100 + (r < 0 ? 0 : 0.001); });
    grove.forEach((o, k) => { const a = o.geometry.getAttribute('aShow'); wood[k].forEach((i, j) => { a.array[j] = gaps.trees[i]; }); a.needsUpdate = true; });
  };
  const man = new LatheGeometry([[0.12, 0], [0.17, 0.5], [0.2, 0.62], [0.23, 1.32], [0.17, 1.45], [0.07, 1.5], [0.12, 1.6], [0.1, 1.72], [0, 1.76]].map(([r, z]) => new Vector2(r, z)), 7); man.rotateX(Math.PI / 2); many(man, patch(matt({ color: 0xb4b8be }), 'people', pick('uPark'), TR), PEOPLE, (p) => { V.set(p[0], p[1], 0); W.set(1.1, 1, 0.95 + p[2] * 0.06); }, ['tree-d3', pick('uPark'), TR]);

  await rest();
  // ---- a plain gray train
  const tr = solid(), CARS = 8, CAR = 25; { const prof = [[-1.65, 0.5], [-1.68, 2.2], [-1.45, 3.35], [-0.8, 3.85], [0.8, 3.85], [1.45, 3.35], [1.68, 2.2], [1.65, 0.5]], len = CARS * CAR, sec = [[0, 0.12, 0.45], [1.2, 0.42, 0.6], [3.5, 0.74, 0.8], [7, 0.95, 0.96], [10.5, 1, 1]], S = [...sec, ...Array.from({ length: CARS - 1 }, (_, i) => [CAR * (i + 1), 1, 1]), ...[...sec].reverse().map(([x, a, b]) => [len - x, a, b])]; const P = ([x, a, b]) => prof.map(([y, z]) => [x - len / 2, y * Math.min(1, b), 0.45 + (z - 0.45) * a]); for (let i = 0; i < S.length - 1; i++) { const a = P(S[i]), b = P(S[i + 1]); for (let j = 0; j < prof.length - 1; j++) tr.quad(b[j], a[j], a[j + 1], b[j + 1], [S[i][0], S[i + 1][0], j, 0], [S[i + 1][0], prof[j][1], S[i][0], prof[j + 1][1]]); } tr.quad([-len / 2 + 1, -2.3, 0.24], [len / 2 - 1, -2.3, 0.24], [len / 2 - 1, 2.1, 0.24], [-len / 2 + 1, 2.1, 0.24], [0, 0, 0, 0], [-1, 0, -1, 0]); }
  const train = add(geometry(tr, { aUv: [tr.q, 2] }), patch(std({ roughness: 0.34, side: DoubleSide }), 'train', pick(), { attr: 'attribute vec2 aUv; varying vec2 vUv2;', vert: 'vUv2 = aUv;', color: `{ float px = max(fwidth(vUv2.x), 1e-3), w = smoothstep(2.05, 2.15, vUv2.y) * (1. - smoothstep(2.85, 2.95, vUv2.y)) * step(9., vUv2.x) * step(vUv2.x, ${f1(CARS * CAR - 9)}); diffuseColor.rgb = mix(vec3(.62, .635, .65), vec3(.05, .055, .06), w); diffuseColor.rgb *= 1. - .6 * line(abs(fract(vUv2.x / ${f1(CAR)} + .5) - .5) * ${f1(CAR)}, .16, px); if (vUv2.x < -.5) diffuseColor.rgb = vec3(.06); }` }), { cast: false }); train.visible = false;

  // ---- one picture
  const K = [0, 0, 0, 0, 0, 0, 0], view = { target: new Vector3(), az: 0, el: 0, dist: 1, fov: 26, fit: 1 }, there = { pos: new Vector3(...RENDER.pos), quat: new Quaternion().fromArray(RENDER.quat) }, st = {}, KEY = new Vector3(0.66, 0.36, 0.72).normalize(), blue = new Color(0xa3c8ff), gold = new Color(0xffd873); let shadowOf = '', off = false;
  const api = {
    stage, state: st, TOTAL, U, gaps,
    pose: () => [...K], slim: () => camera.aspect < 1.1,
    /** T: time; open: the first picture instead; at: a view by name; fly: { from: pose, u }; place: 0 .. 1 way to the eye of the render; pass: 0 .. 1 the train on its way;
        film: { cut, k, u, bare } the eye where the film has it at its picture k (film.js), bare: 0 .. 1 the gray city goes */
    frame(dt, T, { at: name = null, drift = 0, fly = null, place = 0, pass = -1, still = false, open = false, film = null } = {}) {
      if (open) T = FIRST; state(T, st); if (open) { st.white = st.skirt = 1; st.light = 1.45; } U.uCity.value = st.city; U.uHead.value.set(lerp(372, -398, st.traceS), lerp(372, -398, st.traceN)); U.uRead.value = soft(st.read); U.uDrop.value = st.drop; U.uGo.value = st.go; U.uSoft.value = st.soften; U.uFold.value = st.fold; U.uWhite.value = st.white; U.uSeams.value = st.skirt; U.uBlocks.value = st.blocks; U.uLamps.value = soft(st.lamps); U.uPark.value = st.park; U.uFirm.value = soft(st.firm); U.uBeam.value = soft(st.beam); beams.visible = st.beam > 0 && st.traceS > 0; outline.visible = st.keep > 0; if (!still) U.uTime.value += dt;
      const e = soft(st.end); U.uDim.value = lerp(1, 0.72, e) * st.light * (U.uKeep.value = 1 - (film?.bare ?? 0)); U.uFar.value.set(lerp(330, 250, e), lerp(660, 600, e)); shell.visible = st.drop > 0; skirt.visible = eye.visible = st.skirt > 0; shell.material.transparent = st.firm < 1;
      const draws = st.traceS > 0 && st.line > 0; ink.forEach((o) => { o.visible = draws; }); if (draws) { edge(st); inkU.uDone.value.set(st.traceS, st.traceN); inkU.uInk.value.copy(blue).lerp(gold, soft(st.gold)); const [w, h] = stage.size; inkU.uSize.value.set(w, h); inkU.uWide.value = (w < 520 ? 2.4 : 3) * soft(st.line); } if (outline.visible) { const [w, h] = stage.size; inkU.uSize.value.set(w, h); oldM.uniforms.uWide.value = open ? Math.min(w, 1.6 * h) / (api.slim() ? 143 : 265) : (w < 520 ? 1.3 : 1.7) * soft(st.keep); oldM.uniforms.uInk.value.set(open ? 0xf2bd45 : 0xd9b04a); } // in the first picture as wide as in its still, at any size of the figure
      train.visible = pass >= 0; if (pass >= 0) train.position.set(lerp(640, -640, pass), -53.2, DECK - 0.3);
      pose(T, name, drift, api.slim(), K, open); if (fly) K.forEach((v, i) => { K[i] = lerp(fly.from[i], v, fly.u); }); const u = stage.user, a0 = K[3] * RAD, e0 = K[4] * RAD; u.el = clamp(u.el, 0.05 - e0, 1.35 - e0);
      view.target.set(K[0], K[1], K[2]); view.az = a0; view.el = e0; view.dist = K[5]; view.fit = K[6]; stage.look(view, dt);
      if (place > 0) { const near = camera.near, h = Math.tan((camera.fov * RAD) / 2), w = h * camera.aspect, c = window_(camera.aspect), f = RENDER.f, L4 = [-w, w, h, -h], G4 = [(c.u0 - RENDER.w / 2) / f, (c.u1 - RENDER.w / 2) / f, (RENDER.h / 2 - c.v0) / f, (RENDER.h / 2 - c.v1) / f].map((v, i) => near * lerp(L4[i], v, place)); camera.position.lerp(there.pos, place); camera.quaternion.slerp(there.quat, place); camera.projectionMatrix.makePerspective(G4[0], G4[1], G4[2], G4[3], near, camera.far, camera.coordinateSystem); camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert(); off = true; } else if (film) { aim(camera, film.cut, film.k, film.u, ...stage.size); off = true; } else if (off) { off = false; camera.updateProjectionMatrix(); } clear(T, dt);
      V.set(lerp(-20, 0, 0), -45, 0); const wide = T < STEPS.shell[0] ? 430 : 330; stage.light(V, wide); key.position.copy(V).addScaledVector(KEY, wide * 3); const sig = `${T.toFixed(3)} ${wide} ${open}`; if (sig !== shadowOf) { renderer.shadowMap.needsUpdate = true; shadowOf = sig; }
      stage.render();
    },
    async warm() { const seen = []; scene.traverse((q) => { if (q.isMesh) { seen.push([q, q.visible]); q.visible = true; } }); const as = (see) => () => { shell.material.transparent = see; shell.material.needsUpdate = true; }; await stage.prepare([[scene, scene, as(true)], [shell, scene, as(false)]]); for (const [q, v] of seen) q.visible = v; },
    dispose() { stage.dispose(); },
  };
  return api;
}
const UPZ = new Vector3(0, 0, 1);
