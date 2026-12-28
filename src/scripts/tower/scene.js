// The tower as a 3D scene. Its parts stand still; what is there at a time T is cut in the shaders: the old front below a rising line, the new surface
// behind its moving front, each fin and the metal trim along their own length. Gold = the part being set. Rooms behind the glass are drawn in the shader.
import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, InstancedMesh, LatheGeometry, Mesh, MeshBasicMaterial, MeshDepthMaterial, MeshStandardMaterial, PlaneGeometry, Quaternion, ShaderMaterial, ShapeUtils, Vector2, Vector3, Matrix4 } from 'three';
import { openStage } from '../printcell/stage.js';
import { APEX, BACK, clamp, COLUMN, depth, finAt, FIN_A, FIN_B, finCount, fins, finsDone, FLAT, FLOORS, GLASS, HALL, inside, lerp, LENGTH, NEW_BOXES, OLD, OLD_BOXES, oldAt, plan, R, RAMP, ROOF, skin, soffit, state, STAY_BOXES, TOP, TOTAL, trim, TURN, WALL } from './model.js';
import { crop, poses, RENDER } from './views.js';
import { aim } from '../skyline/film.js';

const f1 = (v) => Number(v).toFixed(2), RAD = Math.PI / 180;
const NOISE = /* glsl */ `
float hh(vec2 p) { return fract(sin(dot(p, vec2(41.31, 289.17))) * 43758.5453); }
float line(float d, float w, float px) { return (1. - smoothstep(w, w + px * 1.2, d)) * min(1., 2. * w / px); }
float soft(float u) { u = clamp(u, 0., 1.); return u * u * (3. - 2. * u); }`;

/** adds varyings, a cut (discard), a color and a glow to a built-in material */
function patch(m, key, uniforms, { attr = '', vary = '', vert = '', normal = '', head = '', cut = '', color = '', glow = '', out = '' }) {
  m.customProgramCacheKey = () => `tower-${key}`;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms); const names = Object.entries(uniforms).map(([k, u]) => `uniform ${typeof u.value === 'number' ? 'float' : u.value.isColor || u.value.isVector3 ? 'vec3' : 'vec2'} ${k};`).join('');
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${attr}${vary}${names}${NOISE}`).replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${normal}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${vert}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${vary}${names}${NOISE}${head}`).replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${cut}`).replace('#include <color_fragment>', `#include <color_fragment>\n${color}`).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${glow}`).replace('#include <opaque_fragment>', `${out}\n#include <opaque_fragment>`);
  };
  return m;
}
const geometry = (g, extra = {}) => { // corner lists -> geometry
  const G = new BufferGeometry(); G.setAttribute('position', new BufferAttribute(new Float32Array(g.pos), 3)); if (g.nor) G.setAttribute('normal', new BufferAttribute(new Float32Array(g.nor), 3)); for (const [k, [a, n]] of Object.entries(extra)) G.setAttribute(k, new BufferAttribute(new Float32Array(a), n)); if (g.idx) G.setIndex(g.idx); return G;
};
/** flat faces with their own measures: q = (along, up, kind, height) */
function faces() {
  const pos = [], nor = [], q = [], idx = []; const quad = (a, b, c, d, kind, u0 = 0, n = null) => { // a-b along the foot, c-d above b-a
    const k = pos.length / 3, e = [0, 1, 2].map((i) => b[i] - a[i]), f = [0, 1, 2].map((i) => d[i] - a[i]), l = Math.hypot(...e); if (!n) { n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]; const m = Math.hypot(...n); n = n.map((v) => v / m); }
    [[a, 0, 0], [b, l, 0], [c, l, 1], [d, 0, 1]].forEach(([v, u, t], i) => { pos.push(...v); nor.push(...(Array.isArray(n[0]) ? n[i === 1 || i === 2 ? 1 : 0] : n)); q.push(u0 + u, v[2], kind, t); }); idx.push(k, k + 1, k + 2, k, k + 2, k + 3); return u0 + l;
  };
  const box = ([x0, x1, y0, y1, z0, z1], kind = 1, top = 2) => { const c = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]; c.forEach((p, i) => { const r = c[(i + 1) % 4]; quad([...p, z0], [...r, z0], [...r, z1], [...p, z1], kind); }); quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], top); };
  const cap = (poly, z, kind = 2) => { const k = pos.length / 3; for (const p of poly) { pos.push(p[0], p[1], z); nor.push(0, 0, 1); q.push(p[0], p[1], kind, 1); } for (const t of ShapeUtils.triangulateShape(poly.map((p) => new Vector2(...p)), [])) { const [a, b, c] = t, s = (poly[b][0] - poly[a][0]) * (poly[c][1] - poly[a][1]) - (poly[b][1] - poly[a][1]) * (poly[c][0] - poly[a][0]); idx.push(k + a, k + (s > 0 ? b : c), k + (s > 0 ? c : b)); } };
  return { pos, nor, q, idx, quad, box, cap };
}

export async function createTower(canvas, quality) {
  const stage = await openStage(canvas, quality), { scene, renderer, camera } = stage; renderer.shadowMap.autoUpdate = false;
  const fit = stage.resize; stage.resize = (w, h) => { fit(w, h); camera.clearViewOffset(); camera.updateProjectionMatrix(); }; // the middle stays the middle
  const lamps = []; scene.traverse((o) => { if (o.isLight) lamps.push(o); }); const key = lamps.find((l) => l.castShadow), rim = lamps.find((l) => l.isDirectionalLight && !l.castShadow), amb = lamps.find((l) => l.isAmbientLight);
  key.shadow.normalBias = 2.4; key.shadow.bias = -0.0009;
  const U = { uCut: { value: 0 }, uFront: { value: 0 }, uGlow: { value: 0 }, uTrim: { value: 0 }, uFins: { value: 0 }, uDusk: { value: 0 }, uGap: { value: 15 }, uFirst: { value: 0 }, uLast: { value: 43 }, uSide: { value: -1 }, uAu: { value: new Color(0xf2ab22) } }, pick = (...k) => Object.fromEntries(k.map((n) => [n, U[n]]));
  const add = (G, m, { shadow = true, depthCut = null, parent = scene, order = 0 } = {}) => { const o = new Mesh(G, m); o.castShadow = shadow; o.receiveShadow = true; o.frustumCulled = false; o.renderOrder = order; if (depthCut) o.customDepthMaterial = patch(new MeshDepthMaterial(), ...depthCut); parent.add(o); return o; };

  // ---- what stands there before: walls with bands of windows, drawn by the shader; it goes from below as the line rises
  const WALLS = { attr: 'attribute vec4 aQ;', vary: 'varying vec4 vQ; varying vec3 vP;', vert: 'vQ = aQ; vP = position;' };
  const wallColor = /* glsl */ `float glowing = 0.; { float k = vQ.z, z = vP.z; vec2 w = fwidth(vQ.xy); float px = max(max(w.x, w.y), 1e-3); vec3 c = vec3(.30, .30, .295); float lit = 0.; if (k > 3.5) { c = vec3(.10, .103, .108) * (1. - .12 * line(min(mod(z - 75.6, 36.25), 36.25 - mod(z - 75.6, 36.25)), .6, px)); }
    if (k < .5 || (k > 2.5 && k < 3.5) || k > 4.5) { if (k > 4.5) c = vec3(.20, .202, .205); float f = z < 75.6 ? z / 75.6 * 36.25 : mod(z - 75.6, 36.25), fl = floor((z - 75.6) / 36.25), m = abs(fract(vQ.x / 15.) - .5) * 15., win = smoothstep(8.5 - px, 8.5 + px, f) * (1. - smoothstep(29. - px, 29. + px, f)); if (k > 2.5) { m = 7.5 - m + 1.; c *= 1.1; } win *= smoothstep(.9, .9 + px, 7.5 - m) * step(z, 690.); float h = hh(vec2(floor(vQ.x / 15.), fl)); c = mix(c, vec3(.035, .038, .042) * (.7 + .8 * h), win); lit = win * step(4.5, k) * step(.74, h) * (.35 + .65 * hh(vec2(h, fl))) * soft(uDusk * 2. - .8); c *= 1. - .35 * line(min(f, 36.25 - f), .35, px); }
    else if (k > 1.5 && k < 2.5) c = vec3(.25); else if (k < 1.5) c *= 1. - .3 * line(abs(z - 128.), .5, px);
    diffuseColor.rgb = c; glowing = lit; }`;
  const OLDW = { ...WALLS, vert: `if (transformed.z > ${f1(ROOF + 0.5)}) transformed.z = ${f1(ROOF - 1)} + (transformed.z - ${f1(ROOF - 1)}) * (1. - soft((uCut - 420.) / 170.)); vQ = aQ; vP = transformed;` }; // what stands on the old roof sinks before the line arrives
  const oldMat = patch(new MeshStandardMaterial({ roughness: 0.78 }), 'old', pick('uCut', 'uDusk', 'uAu'), { ...OLDW, cut: 'if (vP.z < uCut) discard;', color: wallColor + ' diffuseColor.rgb = mix(diffuseColor.rgb, uAu, .85 * (1. - smoothstep(0., 7., vP.z - uCut)) * step(0., uCut));' });
  const old = faces(); { let u = 0; const n = OLD.length; OLD.forEach((p, i) => { const r = OLD[(i + 1) % n], round = i >= COLUMN[0] && i < COLUMN[1], nn = (v) => [(v[0] - 127.5) / 42.5, (v[1] - 157.5) / 42.5, 0]; u = old.quad([...p, 0], [...r, 0], [...r, ROOF], [...p, ROOF], round ? 3 : 0, u, round ? [nn(p), nn(r)] : null); }); old.cap(OLD, ROOF); OLD_BOXES.forEach((b) => old.box(b)); const [x0, x1] = RAMP.x, [f0, f1_] = RAMP.foot, [t0] = RAMP.top, z = RAMP.z; old.quad([x0, f0, 0], [x1, f0, 0], [x1, t0, z], [x0, t0, z], 1); old.quad([x1, f0, 0], [x1, f1_, 0], [x1, f1_, z], [x1, t0, z], 1); old.quad([x0, f1_, 0], [x0, f0, 0], [x0, t0, z], [x0, f1_, z], 1); old.quad([x0, t0, z], [x1, t0, z], [x1, f1_, z], [x0, f1_, z], 2); }
  const oldTower = add(geometry(old, { aQ: [old.q, 4] }), oldMat, { depthCut: ['old-d', pick('uCut'), { ...OLDW, cut: 'if (vP.z < uCut) discard;' }] });
  const stay = faces(); STAY_BOXES.forEach((b) => stay.box(b)); const stayMat = patch(new MeshStandardMaterial({ roughness: 0.8 }), 'stay', pick('uDusk'), { ...WALLS, color: wallColor + ' diffuseColor.rgb *= mix(vec3(1.), vec3(.42, .40, .38), uDusk);' }); add(geometry(stay, { aQ: [stay.q, 4] }), stayMat);

  // ---- renewed tower: left and back walls, terrace, core, low roofs; they stand below the line. Drawn last (order): most of it hides behind
  // the glass and the surface, and what is hidden costs nothing
  const now = faces(); { let u = 0; BACK.slice(0, -1).forEach((p, i) => { const r = BACK[i + 1]; u = now.quad([...p, 0], [...r, 0], [...r, TOP - 1], [...p, TOP - 1], Math.abs(p[1] - r[1]) < 1 && p[1] < 300 || p[1] < 160 ? 4 : 5, u); }); const edge = Array.from({ length: 41 }, (_, i) => inside((LENGTH * i) / 40, GLASS + 1)); now.cap([...edge, ...BACK.map((p) => p)], ROOF + 0.4); NEW_BOXES.forEach((b) => now.box(b)); now.box([-200, 70, 262, 388, 0, ROOF - 6], 1); }
  const nowCut = 'if (vP.z > uCut - 40.) discard;'; add(geometry(now, { aQ: [now.q, 4] }), patch(new MeshStandardMaterial({ roughness: 0.8, side: DoubleSide }), 'now', pick('uCut', 'uDusk'), { ...WALLS, cut: nowCut, color: wallColor + ' if (!gl_FrontFacing) { diffuseColor.rgb = vec3(.07); glowing = 0.; } diffuseColor.rgb *= mix(vec3(.85), vec3(.62, .60, .58), uDusk);', glow: 'totalEmissiveRadiance += vec3(1., .66, .34) * .62 * glowing;' }), { order: 4, depthCut: ['now-d', pick('uCut'), { ...WALLS, cut: nowCut }] });
  // the 18 floor edges move from the old outline to the new curve, one after the other
  const ringG = (() => {
    const K = 132, pos = [], nor = [], from = [], idx = [], S = Array.from({ length: K + 1 }, (_, i) => (LENGTH * i) / K), core = (s) => { const p = plan(s); return p[1] < 262 && p[0] < 70 ? [Math.min(p[0], 66), 262] : [66, Math.max(262, Math.min(386, p[1]))]; };
    const out = S.map((s) => inside(s, GLASS - 0.8)), o = S.map(oldAt), n = S.map((s) => { const p = plan(s); return [p[3], -p[2], 0]; }), c = S.map(core), row = (a, b, z, nn) => { a.forEach((p, i) => { pos.push(p[0], p[1], z); from.push(...b[i]); nor.push(...(nn ? [0, 0, nn] : n[i])); }); };
    row(out, o, -4.5, 0); row(out, o, 0, 0); row(out, o, 0, 1); row(c, c, 0, 1); const w = K + 1; for (let i = 0; i < K; i++) for (const r of [0, 2]) { const a = r * w + i, b = a + 1, d = a + w; idx.push(a, b, d + 1, a, d + 1, d); }
    const G = new InstancedBufferGeometry(); G.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); G.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3)); G.setAttribute('aOld', new BufferAttribute(new Float32Array(from), 2)); G.setAttribute('aZ', new InstancedBufferAttribute(new Float32Array(FLOORS), 1)); G.setIndex(idx); G.instanceCount = FLOORS.length; return G;
  })();
  const RING = { attr: 'attribute vec2 aOld; attribute float aZ;', vary: 'varying vec2 vR;', vert: 'float go = soft((uCut - aZ) / 62.); transformed = vec3(mix(aOld, position.xy, go), position.z + aZ); vR = vec2(uCut - aZ, normal.z);', cut: 'if (vR.x < 0.) discard;' };
  add(ringG, patch(new MeshStandardMaterial({ roughness: 0.6 }), 'ring', pick('uCut', 'uDusk', 'uAu'), { ...RING, color: 'diffuseColor.rgb = mix(uAu, mix(vec3(.42, .41, .39), vec3(.13), vR.y), max(soft((vR.x - 55.) / 95.), .9 * vR.y)); diffuseColor.rgb *= mix(vec3(1.), vec3(.36, .29, .23), uDusk);', glow: 'totalEmissiveRadiance += vec3(.62, .36, .17) * .10 * uDusk;', out: 'outgoingLight *= mix(1., .42, vR.y);' }), { order: 3, depthCut: ['ring-d', pick('uCut'), RING] });
  // light frame of the roof edge, from which the surface comes down
  const frame = faces(); { const S = Array.from({ length: 81 }, (_, i) => (LENGTH * i) / 80), a = S.map((s) => inside(s, 2.4)), b = S.map((s) => inside(s, 6)); S.slice(0, -1).forEach((_, i) => { frame.quad([...a[i], 0.9], [...a[i + 1], 0.9], [...a[i + 1], 1], [...a[i], 1], 1); frame.quad([...a[i], 1], [...a[i + 1], 1], [...b[i + 1], 1], [...b[i], 1], 1); }); for (let k = 0; k <= 21; k++) { const [x, y] = inside(4 + ((LENGTH - 8) * k) / 21, 6); frame.box([x - 1, x + 1, y - 1, y + 1, 0, 0.92], 1); } }
  const frameMesh = add(geometry(frame), patch(new MeshStandardMaterial({ roughness: 0.6 }), 'frame', pick('uCut', 'uAu'), { color: 'diffuseColor.rgb = mix(uAu, vec3(.42, .41, .39), soft((uCut - 790.) / 60.));' })); frameMesh.position.z = ROOF;

  // ---- glass: the wall behind the surface and the podium; the rooms behind it are found by following the view into a box
  const glassG = (() => {
    const pos = [], nor = [], g = [], tan = [], up = [], idx = [], wall = (a, b, ta, tb, z0, z1, u0, u1) => { const k = pos.length / 3; for (const [p, t, z, u] of [[a, ta, z0, u0], [b, tb, z0, u1], [b, tb, z1, u1], [a, ta, z1, u0]]) { pos.push(p[0], p[1], z); nor.push(t[1], -t[0], 0); g.push(u, z, 0, 0); tan.push(t[0], t[1], 0); up.push(0, 0, 1); } idx.push(k, k + 1, k + 2, k, k + 2, k + 3); };
    const K = 150; for (let i = 0; i < K; i++) { const s0 = (LENGTH * i) / K, s1 = (LENGTH * (i + 1)) / K, a = plan(s0), b = plan(s1); wall(inside(s0, GLASS), inside(s1, GLASS), a.slice(2), b.slice(2), 0, ROOF, s0, s1); }
    const face = (i, j) => { const a = [...HALL.base[i], 0], b = [...HALL.base[j], 0], c = [...HALL.top[j], HALL.z[j]], d = [...HALL.top[i], HALL.z[i]], t = new Vector3(b[0] - a[0], b[1] - a[1], 0).normalize(), v = new Vector3((c[0] + d[0] - a[0] - b[0]) / 2, (c[1] + d[1] - a[1] - b[1]) / 2, (c[2] + d[2]) / 2), h = v.length(); v.addScaledVector(t, -v.dot(t)).normalize(); const n = new Vector3().crossVectors(t, v), k = pos.length / 3; for (const [p, q] of [[a, 0], [b, 0], [c, h], [d, h]]) { pos.push(...p); nor.push(n.x, n.y, n.z); g.push((p[0] - a[0]) * t.x + (p[1] - a[1]) * t.y, q, 1 + i, h); tan.push(t.x, t.y, 0); up.push(v.x, v.y, v.z); } idx.push(k, k + 1, k + 2, k, k + 2, k + 3); };
    face(0, 1); face(1, 2); face(2, 3); face(3, 0); return geometry({ pos, nor, idx }, { aG: [g, 4], aT: [tan, 3], aUp: [up, 3] });
  })();
  const GL = { attr: 'attribute vec4 aG; attribute vec3 aT, aUp;', vary: 'varying vec4 vG; varying vec3 vT, vUp, vP;', vert: 'vG = aG; vT = aT; vUp = aUp; vP = position;', cut: 'if (vP.z > uCut - 74.) discard;' };
  const rooms = /* glsl */ `
vec3 room(vec4 g, vec3 d, out float metal) { // d: view in the wall's own directions (along, up, inward)
  bool hall = g.z > .5; float z = g.y, lo, hi, id, deep = hall ? 170. : 105.; if (hall) { lo = 0.; hi = g.w - 5.; id = 40. + g.z; } else if (z < 75.6) { lo = 0.; hi = 71.; id = 0.; } else { id = floor((z - 75.6) / 36.25); lo = 75.6 + 36.25 * id; hi = lo + 31.7; id += 1.; }
  float tz = d.y > 0. ? (hi - z) / d.y : (lo - z) / d.y, tb = deep / max(d.z, 1e-3), t = min(max(tz, 0.), tb); vec3 p = vec3(g.x, z, 0.) + d * t; float bay = floor(p.x / 45.), r = hh(vec2(bay, id * 7.1)), r2 = hh(vec2(floor(p.x / 90.), id * 3.7 + 11.)), far = p.z / deep; vec3 c;
  if (tb < tz) { float h = (p.y - lo) / (hi - lo); c = vec3(1., .72, .42) * (hall ? .60 + .34 * h : .54 + .10 * r + .30 * h); }
  else if (d.y > 0.) { float a = abs(fract(p.x / 24.) - .5) * 24., b = fract(p.z / 34.); c = vec3(1., .74, .46) * (.30 + 2.4 * (1. - smoothstep(1., 1.8, a)) * smoothstep(.12, .16, b) * (1. - smoothstep(.8, .84, b))); }
  else c = vec3(1., .66, .36) * (.42 + .20 * smoothstep(0., .9, far));
  c *= hall ? .74 + .5 * smoothstep(lo, hi, z) : .80 + .40 * smoothstep(lo + 6., hi, z); // brighter toward the ceiling lights
  c *= mix(1., .72, far); float on = hall || id < .5 ? soft(uDusk * 1.7 - .1) : soft((uDusk - .12 - .55 * hh(vec2(id, 5.3)) - .1 * r2) * 5.) * (r2 < .12 ? .62 : .84 + .26 * r2); metal = on; return c * on; }`;
  add(glassG, patch(new MeshStandardMaterial({ color: 0x0a0c0e, roughness: 0.16, metalness: 0 }), 'glass', pick('uCut', 'uDusk'), {
    ...GL, head: rooms, color: /* glsl */ `float bar; { float px = max(fwidth(vG.x), 1e-3), py = max(fwidth(vG.y), 1e-3); bool hall = vG.z > .5; float m = hall ? 0. : line(abs(fract(vG.x / 15. + .5) - .5) * 15., .45, px); if (!hall && vG.y < 75.6) m = max(m, line(abs(vG.y - 37.), .5, py)); if (hall) m = max(m, line(abs(vG.y - vG.w * .62), .5, py)); bar = m; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.17, .125, .085), m); }`,
    glow: /* glsl */ `{ vec3 v = normalize(vP - cameraPosition); vec3 n = normalize(cross(vT, vUp)); vec3 d = vec3(dot(v, normalize(vT)), dot(v, normalize(vUp)), -dot(v, n)); float on; vec3 c = room(vG, d, on); float clear = 1. - .75 * pow(1. - clamp(d.z, 0., 1.), 4.); totalEmissiveRadiance += c * clear * (1. - bar * .86) * 1.42 + vec3(.010, .011, .012) * (1. - uDusk) * (1. - bar); }`,
  }), { order: 2, shadow: false });
  // podium: leaning posts, deep fins at the end face, a thin roof
  const posts = faces(); { const at = (i, j, f, up) => { const b = HALL.base, t = HALL.top, p = up ? t : b; return [lerp(p[i][0], p[j][0], f), lerp(p[i][1], p[j][1], f), up ? lerp(HALL.z[i], HALL.z[j], f) : 0]; }, post = (i, j, f, w, deep, n, t) => { const a = at(i, j, f, 0), b = at(i, j, f, 1), v = (p, u, o) => [p[0] + t[0] * u * w + n[0] * o, p[1] + t[1] * u * w + n[1] * o, p[2]]; posts.quad(v(a, -1, deep), v(a, 1, deep), v(b, 1, deep), v(b, -1, deep), 1); posts.quad(v(a, -1, -1), v(a, -1, deep), v(b, -1, deep), v(b, -1, -1), 1); posts.quad(v(a, 1, deep), v(a, 1, -1), v(b, 1, -1), v(b, 1, deep), 1); };
    for (let k = 0; k <= 12; k++) post(1, 2, Math.min(1, k ? (37 + 20.55 * (k - 1)) / 283.5 : 0.004), 0.75, 3, [1, 0], [0, 1]); for (let k = 0; k <= 9; k++) post(0, 1, k / 9, 0.8, 7, [0, -1], [1, 0]);
    const [a, b, c, d] = HALL.top.map((p, i) => [...p, HALL.z[i]]), up = (p) => [p[0], p[1], p[2] + 3.4]; posts.quad(up(a), up(b), up(c), up(d), 2); [[a, b], [b, c], [c, d], [d, a]].forEach(([p, q]) => posts.quad(p, q, up(q), up(p), 1)); }
  const METAL = { attr: 'attribute float aL;', vary: 'varying float vL; varying vec3 vP;', vert: 'vL = aL; vP = position;' }, bronze = { color: 0xc99d70, roughness: 0.42, metalness: 0.7 };
  add(geometry(posts), patch(new MeshStandardMaterial({ ...bronze, color: 0x8a6240 }), 'posts', pick('uCut', 'uDusk'), { vary: 'varying vec3 vP; varying float vN;', vert: 'vP = position; vN = step(.9, normal.z);', cut: 'if (vP.z > uCut - 74.) discard;', color: 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.2), vN);', glow: 'totalEmissiveRadiance += vec3(.34, .19, .09) * .35 * uDusk * (1. - vN);', out: 'outgoingLight *= mix(1., .55, vN);' }), { shadow: false });

  // ---- the new surface, its underside, the gold edge in front of it
  const SKIN = { attr: 'attribute vec2 aS;', vary: 'varying vec2 vS; varying vec3 vP;', vert: 'vS = aS; vP = position;', cut: 'if (uFront < .5 || vS.y > uFront) discard;' };
  const skinU = pick('uFront', 'uGlow', 'uFins', 'uGap', 'uFirst', 'uLast', 'uSide', 'uDusk', 'uAu');
  const skinColor = /* glsl */ `{ vec2 w = fwidth(vS); vec3 c = vec3(.76, .765, .77); float t = vS.y - uFront, j = abs(fract(t / 36.25) - .5) * 36.25; c *= 1. - .13 * line(18.125 - j, .3, w.y) * mix(1., .45, uDusk);
    float k = floor((vS.x - uFirst) / uGap + .5), q = abs(vS.x - uFirst - k * uGap), f = clamp((uFins - clamp(k / uLast, 0., 1.) * ${f1(FIN_A)}) / ${f1(FIN_B)}, 0., 1.) * 1064.; float side = (vS.x - uFirst - k * uGap) * uSide, there = smoothstep(-3., 3., f - vS.y) * step(-.5, k) * step(k, uLast + .5) * smoothstep(0., 26., vS.y); c *= 1. - (.36 * (1. - smoothstep(.6, 4.6, q)) + .22 * step(0., side) * (1. - smoothstep(3., 6.2, side))) * there;
    c *= mix(1., mix(1.12, .60, smoothstep(180., 760., vP.z)), uDusk); c = mix(c, uAu, uGlow * (.94 * exp(t / 34.) + .05)); diffuseColor.rgb = c; }`;
  const s0 = skin(); add(geometry(s0, { aS: [s0.st, 2] }), patch(new MeshStandardMaterial({ roughness: 0.62, side: DoubleSide }), 'skin', skinU, { ...SKIN, color: skinColor, glow: /* glsl */ `{ float lob = smoothstep(150., 0., abs(vP.z - 133.)) * smoothstep(-60., 90., vP.y) * smoothstep(-40., 140., vP.x); totalEmissiveRadiance += (vec3(.17, .20, .26) * .16 + vec3(.5, .27, .12) * .05 * lob) * uDusk; }` }), { order: 1, depthCut: ['skin-d', pick('uFront'), SKIN] });
  const u0 = soffit(); add(geometry(u0, { aS: [u0.st, 2] }), patch(new MeshStandardMaterial({ color: 0xb9babc, roughness: 0.7 }), 'soffit', skinU, { ...SKIN, color: 'diffuseColor.rgb = mix(diffuseColor.rgb, uAu, uGlow * .9 * exp((vS.y - uFront) / 34.));', glow: /* glsl */ `{ float a = exp(-max(0., 150. - vP.y) / 190.) * smoothstep(-230., 60., vP.x); totalEmissiveRadiance += (vec3(.95, .60, .32) * (.17 + .36 * a) + vec3(.03, .04, .06)) * uDusk; }` }), { shadow: false });
  const edge = add((() => { // follows the front: the place on the surface is worked out in the vertex shader
    const S = Array.from({ length: 261 }, (_, i) => (LENGTH * i) / 260), P = [], E = [], idx = []; for (const [dt, lift, shade] of [[-6, 1.5, 1], [0, 1.5, 1], [0, 1.5, 0.62], [0, -SOFF, 0.62]]) for (const s of S) { P.push(...plan(s)); E.push(depth(s), dt, lift, shade * (s < APEX ? 1 : -1)); } const w = S.length; for (const r of [0, 2]) for (let i = 0; i < w - 1; i++) { const a = r * w + i, b = a + 1, c = a + w; idx.push(a, c, b, b, c, c + 1); }
    return geometry({ pos: new Array(P.length / 4 * 3).fill(0), idx }, { aP: [P, 4], aE: [E, 4] });
  })(), patch(new MeshBasicMaterial({ color: 0xffffff, side: DoubleSide }), 'edge', pick('uFront', 'uGlow', 'uAu'), {
    attr: 'attribute vec4 aP, aE;', vary: 'varying vec3 vE;', vert: /* glsl */ `{ float t = uFront + aE.y, d = 0., z = ${f1(TOP)} - t, dd = 0., dz = -1.; if (aE.w > 0. && t > ${f1(WALL)}) { if (t < ${f1(TURN)}) { float a = (t - ${f1(WALL)}) / ${f1(R)}; d = ${f1(R)} * (1. - cos(a)); z = ${f1(TOP - WALL)} - ${f1(R)} * sin(a); dd = sin(a); dz = -cos(a); } else { d = ${f1(R)} + t - ${f1(TURN)}; z = ${f1(FLAT)}; dd = 1.; dz = 0.; } }
      vec3 n = normalize(vec3(-aP.w * dz, aP.z * dz, aP.z * dd)); transformed = vec3(aP.x, aP.y - d, z) + n * aE.z; vE = vec3(aE.x, abs(aE.w), uFront); }`, cut: 'if (vE.x < vE.z + .5 || uGlow < .01) discard;', color: 'diffuseColor.rgb = uAu * vE.y * 1.12;',
  }), { shadow: false });
  // ---- metal trim, then the fins
  const t0 = trim(), TR = { ...METAL, cut: 'if (uTrim < .001 || vL > uTrim / 1.02) discard;' }; add(geometry(t0, { aL: [t0.at, 1] }), patch(new MeshStandardMaterial({ ...bronze, side: DoubleSide }), 'trim', pick('uTrim', 'uDusk', 'uAu'), { ...TR, color: 'float set = (1. - smoothstep(1.02, 1.12, uTrim)) * step(.001, uTrim); diffuseColor.rgb = mix(diffuseColor.rgb, uAu, set * (.35 + .65 * exp((vL - uTrim) * 9.)));', glow: 'totalEmissiveRadiance += uAu * .5 * set * exp((vL - uTrim) * 14.) + vec3(.70, .42, .22) * uDusk * (.15 + .30 * smoothstep(620., 80., vP.z));' }), { depthCut: ['trim-d', pick('uTrim'), TR] });
  const FIN = { attr: 'attribute vec2 aS; attribute float aK;', vary: 'varying vec3 vF, vP;', vert: 'vP = position; vF = vec3(aS, (uFins - aK * ' + f1(FIN_A) + ') / ' + f1(FIN_B) + ');', cut: 'if (vF.z <= 0. || vF.x > vF.z * 1064.) discard;' };
  const finMesh = add(new BufferGeometry(), patch(new MeshStandardMaterial({ roughness: 0.5 }), 'fins', pick('uFins', 'uDusk', 'uAu'), { ...FIN, color: 'diffuseColor.rgb = mix(vec3(.88, .885, .89) * mix(1., mix(1.1, .62, smoothstep(180., 760., vP.z)), uDusk), uAu, .95 * (1. - smoothstep(1., 1.26, vF.z)));', glow: 'totalEmissiveRadiance += vec3(.17, .20, .26) * .2 * uDusk;' }), { shadow: false });
  let gap = 0; function setGap(g) { if (Math.abs(g - gap) < 1e-6) return; gap = g; const d = fins(g); finMesh.geometry.dispose(); finMesh.geometry = geometry(d, { aS: [d.st, 2], aK: [d.id, 1] }); U.uGap.value = g; U.uFirst.value = finAt(0, d.n, g); U.uLast.value = d.n - 1; shadowOf = -1; }
  let shadowOf = -1; setGap(15);

  // ---- people, for the scale
  const people = new InstancedMesh(new LatheGeometry([[0.05, 0], [1.25, 0.1], [1.35, 5], [1.9, 8.6], [1.7, 10.5], [2.35, 13.6], [1.9, 14.7], [0.6, 15.1], [0.62, 15.4], [1.05, 16.1], [1, 17], [0.05, 17.5]].map((p) => new Vector2(...p)), 12).rotateX(Math.PI / 2).scale(1, 0.68, 1), new MeshStandardMaterial({ color: 0x9c9890, roughness: 0.8 }), PEOPLE.length);
  PEOPLE.forEach(([x, y, z, tall], i) => people.setMatrixAt(i, new Matrix4().makeRotationZ(i * 1.7).scale(new Vector3().setScalar(tall / 17.5)).setPosition(x, y, z))); people.frustumCulled = false; scene.add(people);

  // ---- ground: no edge, only the light that falls on it
  const floor = new Mesh(new PlaneGeometry(4200, 4200), new ShaderMaterial({ uniforms: { uDusk: U.uDusk, uCut: U.uCut }, vertexShader: 'varying vec2 vP; varying vec4 vC; void main() { vP = position.xy; vC = gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: /* glsl */ `varying vec2 vP; varying vec4 vC; uniform float uDusk, uCut; ${NOISE}
    float sd(vec2 p, vec2 a, vec2 b) { vec2 q = p - a, e = b - a; return length(q - e * clamp(dot(q, e) / dot(e, e), 0., 1.)); }
    void main() { float r = length((vP - vec2(-10., 0.)) / vec2(1., 1.12)); float pool = pow(max(0., 1. - r / 900.), 2.2); vec3 c = mix(vec3(.05) * pow(max(0., 1. - r / 740.), 1.9), vec3(.007, .009, .013) * pow(max(0., 1. - r / 640.), 1.8), uDusk);
      float hall = sd(vP, vec2(-20., -270.), vec2(-20., 13.)), end = sd(vP, vec2(-215., -272.), vec2(-20., -272.)), wall = sd(vP, vec2(-20., 145.), vec2(118., 134.)), corner = sd(vP, vec2(118., 134.), vec2(176., 190.)), side = sd(vP, vec2(177., 190.), vec2(177., 398.));
      float w = .62 * exp(-hall / 62.) + .34 * exp(-end / 46.) + .5 * exp(-wall / 60.) + .42 * exp(-corner / 52.) + .3 * exp(-side / 44.); c += vec3(.95, .50, .20) * .36 * w * w * soft(uDusk * 1.7 - .1) * pool * 1.7; c *= (.92 + .08 * hh(floor(vP / 6.))) * smoothstep(-1., -.8, vC.y / vC.w); gl_FragColor = vec4(c, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`, blending: AdditiveBlending, transparent: true, depthWrite: false }));
  floor.renderOrder = -2; scene.add(floor);

  // ---- camera
  const st = {}, V = new Vector3(), view = { target: new Vector3(), az: 0, el: 0, dist: 0, fov: 26, fit: 1.35 }, K = new Array(7).fill(0) , there = { pos: new Vector3(...RENDER.pos), quat: new Quaternion().setFromRotationMatrix(new Matrix4().lookAt(new Vector3(...RENDER.pos), new Vector3(RENDER.pos[0] + RENDER.dir[0] * 100, RENDER.pos[1] + RENDER.dir[1] * 100, RENDER.pos[2]), new Vector3(0, 0, 1))) }; let off = false;
  const cool = new Color(0xe3ebfb), day = new Color(0xfff9f2), rimDay = new Color(0xe4ebf7), rimDusk = new Color(0xb4c8ee), from = new Vector3();
  const api = {
    stage, state: st, setGap, get gap() { return gap; }, count: () => finsDone(st.fins ?? 1, finCount(gap)), pose: () => [...K], slim: () => camera.aspect < 1.12,
    /** draws time T; tour: s of the slow way around the finished tower; fly = { from: pose, u }; place: 0..1 on the way to the place of the render; film: { cut, k, u } the eye where the film has it at its picture k (skyline/film.js) */
    frame(dt, T, { tour = 0, fly = null, place = 0, light = null, film = null } = {}) {
      state(T, st); if (light !== null) st.dusk = light; U.uCut.value = st.cut; U.uFront.value = st.front; U.uGlow.value = st.glow; U.uTrim.value = st.trim; U.uFins.value = st.fins; U.uDusk.value = st.dusk; const n = st.dusk, rise = clamp((st.cut - ROOF) / 60); frameMesh.scale.z = Math.max(0.001, (TOP - 4 - ROOF) * rise * rise * (3 - 2 * rise)); frameMesh.visible = rise > 0; oldTower.visible = st.cut < 740; edge.visible = st.glow > 0.01;
      U.uSide.value = lerp(-1, 1, n); key.color.copy(day).lerp(cool, n); key.intensity = lerp(2.4, 2.5, n); rim.color.copy(rimDay).lerp(rimDusk, n); rim.intensity = lerp(2.2, 0.6, n); rim.position.set(lerp(-900, 1500, n), lerp(1500, 120, n), lerp(900, 520, n)); amb.intensity = lerp(0.12, 0.05, n); scene.environmentIntensity = lerp(0.75, 0.24, n);
      V.set(0, 10, 330); stage.light(V, 640); key.position.copy(V).addScaledVector(from.copy(KEY).lerp(SKY, n).normalize(), 1900);
      poses(T, tour, api.slim(), K); if (fly) K.forEach((v, i) => { K[i] = lerp(fly.from[i], v, fly.u); }); const u = stage.user, a0 = K[3] * RAD, e0 = K[4] * RAD; u.az = clamp(u.az, -150 * RAD - a0, 70 * RAD - a0); u.el = clamp(u.el, 0.03 - e0, 1.2 - e0);
      view.target.set(K[0], K[1], K[2]); view.az = a0; view.el = e0; view.fit = K[6]; view.dist = Math.max(K[5], room(view, a0 + u.az, e0 + u.el, camera.aspect)); stage.look(view, dt);
      if (place > 0) { const near = camera.near, h = Math.tan(camera.fov * RAD / 2), w = h * camera.aspect, c = crop(camera.aspect), f = RENDER.f, L = [-w, w, h, -h], G = [(c.u0 - RENDER.cx) / f, (c.u1 - RENDER.cx) / f, (RENDER.cy - c.v0) / f, (RENDER.cy - c.v1) / f].map((v, i) => near * lerp(L[i], v, place)); camera.position.lerp(there.pos, place); camera.quaternion.slerp(there.quat, place); camera.projectionMatrix.makePerspective(G[0], G[1], G[2], G[3], near, camera.far, camera.coordinateSystem); camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert(); off = true; } else if (film) { aim(camera, film.cut, film.k, film.u, ...stage.size); off = true; } else if (off) { off = false; camera.updateProjectionMatrix(); }
      people.count = place > 0.6 ? PEOPLE.length : NEAR; if (T + n !== shadowOf) { renderer.shadowMap.needsUpdate = true; shadowOf = T + n; } stage.render();
    },
    project(q) { V.set(...q).project(camera); const [w, h] = stage.size; return { x: (V.x + 1) * 0.5 * w, y: (1 - V.y) * 0.5 * h, z: V.z }; },
    async warm() { const seen = []; scene.traverse((q) => { if (q.isMesh) { seen.push([q, q.visible]); q.visible = true; } }); await stage.prepare(); for (const [q, v] of seen) q.visible = v; },
    TOTAL, dispose() { stage.dispose(); },
  };
  return api;
}
// x, y, ground, height; most of them stand where they stand in the render, those after NEAR only show from its place
const PEOPLE = [[38, 67, 0, 17.5], [54, 58, 0, 17], [186, 67, 0, 16.5], [21, -171, 0, 17.3], [96, -62, 0, 17], [214, 196, 0, 17.5], [378, -219, 4.9, 17.5], [225, -227, 3.5, 13.5], [222, -217, 3.1, 16], [164, -263, 3.2, 17.5], [124, -243, 4, 13], [191, -344, 5.7, 16.5], [178, -338, 5.1, 17.5]], NEAR = 6;
// how far the eye has to stand to have the whole model in the picture, wherever a visitor turns it
const HULL = [[191, 398, 750], [-234, 398, 750], [-205, 137, 750], [170, 150, 750], [191, 398, 0], [-234, 398, 0], [175, 185, 0], [-205, -345, 133], [-240, -370, 0], [0, -316, 0], [0, -316, 125], [-391, 45, 0], [-377, -196, 0], [-377, -196, 136], [-391, 45, 131]];
function room({ target: t, fov, fit }, az, el, aspect) {
  const c = Math.cos(el), s = Math.sin(el), x = Math.cos(az), y = Math.sin(az), k = Math.tan((fov * RAD) / 2) * 0.94; let far = 0;
  for (const p of HULL) { const a = p[0] - t.x, b = p[1] - t.y, h = p[2] - t.z, out = a * x + b * y; far = Math.max(far, out * c + h * s + Math.max(Math.abs(h * c - out * s) / k, Math.abs(b * x - a * y) / (k * aspect))); }
  return far / Math.max(1, fit / aspect);
}
const SOFF = 8, KEY = new Vector3(0.62, -0.72, 0.86).normalize(), SKY = new Vector3(0.1, -0.88, 0.5).normalize(); // where the main light comes from by day and at dusk
