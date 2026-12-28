// The opening of the figure: the idea of the building as plain volumes on its site, after the concept diagrams of 2020 (parallel, blend, respond). Three arrows come from where the three
// groups come and go under their pads; the pads rise to three equal volumes; one long bar slides through all of them; two sight lines come in, from the bridge and from the river bank, and the
// ends of the bar turn toward them, which makes the two pointed balconies. The words lie on the faces. Then a plane runs through and leaves the timber building behind it.
// Feet, as in building.js: x runs to the west, away from the river, y to the south, away from the bridge. The surroundings are traced from the site plan of 2020.
import { BufferAttribute, BufferGeometry, Color, DoubleSide, DynamicDrawUsage, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, ShaderMaterial, ShapeUtils, Vector2 } from 'three';
import { clamp, lerp } from '../printcell/pack.js';
import { BAND, BAR, FT } from './building.js';
import { letters } from './words.js';
import { BENDS, COMES, GOES, LATER, RISES, SEES, SLIDES, TURN } from './steps.js';

const FLAT = 80, FIRST = 7, WAY = [-84, 160]; // height of the three equal volumes, how high they stand in the first picture, from where to where the plane runs that turns them into timber (feet)
/** When that plane passes a place along the building (s). */
export const PASSES = (y) => TURN[0] + (TURN[1] * (y - WAY[0])) / (WAY[1] - WAY[0]);
const out4 = (u) => 1 - (1 - clamp(u)) ** 4, both = (u) => { u = clamp(u); return u < 0.5 ? 8 * u ** 4 : 1 - (2 - 2 * u) ** 4 / 2; }, soft = (u) => { u = clamp(u); return u * u * (3 - 2 * u); }, part = ([a, d], t) => (t - a) / d;

// All volumes have their river side on one straight line. In the model the middle of the bar and the levels below it lie on that line, within a foot; the two ends of the bar have turned away from it, 18 and 22 feet at their points.
const WIDE = 74, WIDER = 0.9, [A, Z] = [BAR[9], BAR[8]], line = (y, d = 0) => [A[0] + ((Z[0] - A[0]) * (y - A[1])) / (Z[1] - A[1]) + d, y]; // WIDER: how far the bar stands out around the volumes
const VOLUMES = [['TOURISTS', -75, -33], ['COMMUTERS', -8.5, 33.5], ['RESIDENTS', 58, 100]].map(([word, a, b]) => ({ word, line: [line(a), line(a, WIDE), line(b, WIDE), line(b)], at: line((a + b) / 2, WIDE / 2), has: ([x, y]) => y > a && y < b && x > line(y)[0] && x < line(y, WIDE)[0] }));
const STRAIGHT = BAR.map(([, y], i) => line([-76, 13.5, 53.9, 89.7, 101, 101, 57.5, 35.5, 34.5, -26.5, -27.5, -76][i], i < 5 ? WIDE + 2 : 0)); // the bar before its ends turn
const EYES = [[-137, -108.1, 32], [-182, -2, 8]], EYE = 12.4; // on the bridge and on the river bank, as in the diagram of 2020 (its camera found from the corners of the building in it); half the width of the sign (feet)
// The ways of the three groups, as in the diagram "Parallel": tourists from the bridge, commuters and residents from the city, on the two sides of the neighbor. An arrow is LONG; it ends its way inside its volume, which has begun to rise.
const LONG = 40, HEAD = 13, WAYS = [[[-36.8, -148, 25.4], [-30, -106, 28.8], [-21, -73, 22], [-13, -45, 16]], [[106, -16, 1.2], [84, 0, 1.2], [48, 7, 1.2], [10, 10, 1.2]], [[121, 114, 1.2], [97, 97, 1.2], [70, 85, 1.2], [20, 79, 1.2]]];
const along = (P, s) => { for (let i = 0; ; i++) { const [p, q] = [P[i], P[i + 1]], l = Math.hypot(...p.map((v, k) => q[k] - v)); if (s <= l || i === P.length - 2) return { at: p.map((v, k) => lerp(v, q[k], s / l)), i }; s -= l; } }, INTO = WAYS.map((P, k) => { let s = 0; while (!VOLUMES[k].has(along(P, s).at)) s++; return s + 4; });

// the site, from the plan
const RIVER = [[-446, -420], [-262, -420], [-202, -105], [-141, 219], [-103, 420], [-247, 420]], PLOT = [[76.2, -75.4], [21.7, 275], [-62.1, -75.9]];
const BLOCKS = [[[[76, -315], [11, -326], [-79, -286], [-90, -209], [34, -192]], 40], [[[98, -363], [36, -193], [160, -173], [203, -291], [252, -317], [209, -412]], 34], [[[300, -26], [188, -39], [176, 40], [127, 37], [119, 106], [295, 230], [360, 100]], 38], [[[151, -83], [97, -85], [97, -61], [150, -49]], 16], [[[361, -78], [349, -77], [338, 11], [391, -12]], 30]];
const DECK = [[[263, -163, 2], [115, -165, 24], [-450, -178, 24]], [[263, -99.3, 2], [115, -101, 24], [-450, -117, 24]]], PIERS = [-60, -190, -330]; // the bridge: its two edges with their height
const RAILS = [[[-184, -420], [-143, -258.6], [-120.5, -170], [-107.2, -101.7], [-64.9, 186], [-30, 420]], [[-201, -420], [-158, -252.2], [-136, -170.5], [-122.7, -102.4], [-77.5, 191.4], [-42, 420]]];

/** A list of triangles that is written anew for every picture. */
function sheet(n) {
  const pos = new Float32Array(n * 9), nor = new Float32Array(n * 9), g = new BufferGeometry(), a = new BufferAttribute(pos, 3), b = new BufferAttribute(nor, 3); let i = 0; a.setUsage(DynamicDrawUsage); b.setUsage(DynamicDrawUsage); g.setAttribute('position', a); g.setAttribute('normal', b);
  const tri = (p, q, r) => { const u = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], v = [r[0] - p[0], r[1] - p[1], r[2] - p[2]], x = u[1] * v[2] - u[2] * v[1], y = u[2] * v[0] - u[0] * v[2], z = u[0] * v[1] - u[1] * v[0], l = Math.hypot(x, y, z) || 1; for (const e of [p, q, r]) { pos.set(e, i); nor[i] = x / l; nor[i + 1] = y / l; nor[i + 2] = z / l; i += 3; } };
  return { g, tri, quad(p, q, r, s) { tri(p, q, r); tri(p, r, s); }, begin() { i = 0; }, end() { g.setDrawRange(0, i / 3); a.needsUpdate = b.needsUpdate = true; } };
}
const mesh2 = (L) => ShapeUtils.triangulateShape(L.map((p) => new Vector2(...p)), []).map(([a, b, c]) => { const [p, q, r] = [L[a], L[b], L[c]]; return (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]) > 0 ? [a, b, c] : [a, c, b]; });
const grown = (L, g) => L.map((p, i) => { const n = L.length, a = L[(i + n - 1) % n], c = L[(i + 1) % n], u = [p[0] - a[0], p[1] - a[1]], v = [c[0] - p[0], c[1] - p[1]], lu = Math.hypot(...u) || 1, lv = Math.hypot(...v) || 1, k = 1 + (u[0] * v[0] + u[1] * v[1]) / (lu * lv); return k < 0.2 ? p : [p[0] + ((u[1] / lu + v[1] / lv) / k) * g, p[1] - ((u[0] / lu + v[0] / lv) / k) * g]; });

export async function createMassing(renderer) {
  const group = new Group(), made = []; group.scale.setScalar(FT); const u = { uCutAt: { value: -1e4 }, uLeft: { value: 1 }, uLine: { value: new Color(0xf0b93a) } };
  const plain = (color, more, shader) => { const m = new MeshStandardMaterial({ color, roughness: 0.95, metalness: 0, ...more }); m.customProgramCacheKey = () => `massing-${shader}`; made.push(m); m.onBeforeCompile = (s) => { Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt; uniform float uCutAt, uLeft; uniform vec3 uLine;');
    if (shader === 'solid') s.fragmentShader = s.fragmentShader.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (vAt.y < uCutAt) discard;').replace('#include <opaque_fragment>', 'if (!gl_FrontFacing) outgoingLight = uLine; float past = vAt.y - uCutAt; outgoingLight = mix(uLine, outgoingLight, smoothstep(.8, 1.1, past));\n#include <opaque_fragment>');
    else s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight *= 1. - smoothstep(110., 300., length((vAt.xy - vec2(0., 10.)) * vec2(1., .9))); diffuseColor.a = uLeft;\n#include <opaque_fragment>'); }; return m; };
  const add = (g, m, order = 0) => { const o = new Mesh(g, m); o.frustumCulled = false; o.renderOrder = order; group.add(o); return o; };

  // ---- the site ----
  const land = sheet(1400), tone = [], paint = (color, f) => { const n = land.g.drawRange, a = tone.length; land.end(); f(); land.end(); const c = new Color(color); for (let i = a / 3; i < land.g.drawRange.count; i++) tone.push(c.r, c.g, c.b); return n; };
  const flat = (L, z) => { const M = ShapeUtils.isClockWise(L.map((p) => new Vector2(...p))) ? [...L].reverse() : L; for (const t of mesh2(M)) land.tri(...t.map((i) => [...M[i], z])); return M; }, prism = (L, z0, z1) => { const M = flat(L, z1); M.forEach((p, i) => { const q = M[(i + 1) % M.length]; land.quad([...p, z0], [...q, z0], [...q, z1], [...p, z1]); }); };
  land.begin(); paint(0x383c40, () => { const [a, b, c, d, e, f] = RIVER; for (const [p, q] of [[b, c], [c, d], [d, e]]) land.quad([p[0], p[1], 0], [460, p[1], 0], [460, q[1], 0], [q[0], q[1], 0]); land.quad([-700, -420, 0], [a[0], a[1], 0], [f[0], f[1], 0], [-700, 420, 0]); });
  paint(0x1d262d, () => flat(RIVER, -14)); paint(0x4a4f54, () => { const [, b, c, d, e] = RIVER; for (const [p, q] of [[b, c], [c, d], [d, e]]) land.quad([p[0], p[1], 0], [q[0], q[1], 0], [q[0], q[1], -14], [p[0], p[1], -14]); });
  paint(0x54595e, () => flat(PLOT, 0.4)); paint(0x43474c, () => { for (const [L, h] of BLOCKS) prism(L, 0, h); });
  paint(0x7b8086, () => { for (const L of RAILS) for (let i = 0; i < L.length - 1; i++) { const [p, q] = [L[i], L[i + 1]], l = Math.hypot(q[0] - p[0], q[1] - p[1]), d = [(q[0] - p[0]) / l, (q[1] - p[1]) / l], n = [-d[1], d[0]], at = (s, w) => [p[0] + d[0] * s + n[0] * w, p[1] + d[1] * s + n[1] * w, 0.7]; for (const w of [-2.35, 2.35]) land.quad(at(0, w - 0.3), at(l, w - 0.3), at(l, w + 0.3), at(0, w + 0.3)); for (let s = 0; s < l; s += 5) land.quad(at(s, -4), at(s + 1.5, -4), at(s + 1.5, 4), at(s, 4)); } });
  paint(0x50555a, () => { const [N, S] = DECK, low = (p) => [p[0], p[1], p[2] - 5]; for (let i = 0; i < 2; i++) { land.quad(N[i + 1], N[i], S[i], S[i + 1]); land.quad(low(N[i]), low(N[i + 1]), low(S[i + 1]), low(S[i])); land.quad(S[i], low(S[i]), low(S[i + 1]), S[i + 1]); land.quad(N[i + 1], low(N[i + 1]), low(N[i]), N[i]); } });
  paint(0x83898f, () => { for (const [L, s] of [[DECK[0], 1], [DECK[1], -1]]) for (let i = 0; i < 2; i++) { const at = (p, w, h) => [p[0], p[1] + w * s, p[2] + h], [p, q] = [L[i], L[i + 1]]; land.quad(at(p, 0, 3.5), at(q, 0, 3.5), at(q, 1.5, 3.5), at(p, 1.5, 3.5)); for (const w of [0, 1.5]) land.quad(at(p, w, 0), at(q, w, 0), at(q, w, 3.5), at(p, w, 3.5)); } });
  paint(0x565b60, () => { for (const x of PIERS) prism([[x - 4, -160], [x + 4, -160], [x + 4, -112], [x - 4, -112]], x < -200 ? -14 : 0, 21); });
  land.g.setAttribute('color', new BufferAttribute(new Float32Array(tone), 3)); const site = add(land.g, plain(0xffffff, { vertexColors: true, side: DoubleSide, envMapIntensity: 0.6, transparent: true }, 'site')); site.receiveShadow = true;

  // ---- volumes, bar, arrows, words ----
  const white = sheet(40), gold = sheet(60), blue = sheet(60), W = add(white.g, plain(0xf1f0ec, { side: DoubleSide }, 'solid'), 1), B = add(gold.g, plain(0xf0b93a, { side: DoubleSide }, 'solid'), 1), arrows = add(blue.g, new MeshBasicMaterial({ color: 0xa3c8ff, side: DoubleSide, toneMapped: false }), 1); made.push(arrows.material); for (const m of [W, B]) m.castShadow = m.receiveShadow = true;
  const top3 = mesh2(BAR), WORDS = ['TOURISTS', 'COMMUTERS', 'RESIDENTS', 'MIXING BAR', 'CO-WORKING + EXHIBITION', 'LA RIVER'], { map, rows } = await letters(WORDS, renderer.capabilities.getMaxAnisotropy()), N = WORDS.length;
  const tp = new Float32Array(N * 12), tg = new BufferGeometry(), ta = new BufferAttribute(tp, 3), uv = [], ink = [], ix = []; WORDS.forEach((w, i) => { const r = rows[w], [a, b] = r.u, [c, d] = r.v, k = i < N - 1 ? 0.012 : 0.42; uv.push(a, c, b, c, b, d, a, d); for (let j = 0; j < 4; j++) ink.push(k); ix.push(...[0, 1, 2, 0, 2, 3].map((j) => i * 4 + j)); });
  ta.setUsage(DynamicDrawUsage); tg.setAttribute('position', ta); tg.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2)); tg.setAttribute('ink', new BufferAttribute(new Float32Array(ink), 1)); tg.setIndex(ix);
  // on the end of the bar toward the bridge, which nothing covers when its long side turns: [word, height of its line, size]; in a small picture without the use of the bar, whose letters would be too small to read
  const FACE = [[['MIXING BAR', 42, 11.9], ['CO-WORKING + EXHIBITION', 34.6, 5.25]], [['MIXING BAR', 38.4, 11.9]]];
  // the sight lines with their eyes, and the edge of the two ends of the bar as it was: lines as wide on the screen as uPx says; k: where along the line or in the sign, across, and what it is (0 sight line, 1 eye, 2 former edge)
  const mp = new Float32Array(72), mq = new Float32Array(72), mg = new BufferGeometry(), [ma, mb] = [mp, mq].map((v) => { const a = new BufferAttribute(v, 3); a.setUsage(DynamicDrawUsage); return a; }), QUAD = [[0, -1], [1, -1], [1, 1], [0, 1]]; mg.setAttribute('position', ma); mg.setAttribute('b', mb);
  mg.setAttribute('k', new BufferAttribute(new Float32Array([0, 0, 1, 1, 2, 2].flatMap((kind) => QUAD.flatMap(([x, y]) => (kind === 1 ? [x * 2 - 1, y * 0.56, 1] : [x, y, kind])))), 3)); mg.setIndex([0, 1, 2, 3, 4, 5].flatMap((i) => [0, 1, 2, 0, 2, 3].map((j) => i * 4 + j)));
  const sight = new ShaderMaterial({ uniforms: { uView: { value: new Vector2(1, 1) }, uPx: { value: 2 }, uSeen: { value: 1 }, uBlue: { value: new Color(0xa3c8ff) } }, transparent: true, depthWrite: false, side: DoubleSide,
    vertexShader: 'attribute vec3 b, k; uniform vec2 uView; uniform float uPx; varying vec3 vK; varying float vS; void main() { vK = k; vS = (1. - k.x) * distance(position, b); vec4 p = modelViewMatrix * vec4(position, 1.); if (k.z > .5 && k.z < 1.5) { p.xy += k.xy * b.x; gl_Position = projectionMatrix * p; } else { vec4 q = projectionMatrix * modelViewMatrix * vec4(b, 1.); p = projectionMatrix * p; vec2 d = normalize((q.xy / q.w - p.xy / p.w) * uView + 1e-5); gl_Position = mix(p, q, k.x); gl_Position.xy += vec2(-d.y, d.x) * k.y * uPx / uView * gl_Position.w; } gl_Position.z -= .0004 * gl_Position.w; }',
    fragmentShader: 'uniform vec3 uBlue; uniform float uSeen; varying vec3 vK; varying float vS; void main() { vec3 c = uBlue; float a = 1.; if (vK.z < .5) { if (fract(vS / 6.4) > .62) discard; } else if (vK.z < 1.5) { vec2 p = vK.xy; float w = fwidth(p.x), r = length(p); a = smoothstep(0., w * 1.4, 1.25 - length(vec2(p.x, abs(p.y) + .75))); c = mix(uBlue, vec3(.012), smoothstep(.4 + w, .4, r) * smoothstep(.17, .17 + w, r)); } else c = vec3(.02); gl_FragColor = vec4(c, a * uSeen);\n#include <colorspace_fragment>\n}' }); made.push(sight); const sights = add(mg, sight, 3);
  const type = new ShaderMaterial({ uniforms: { ...u, map: { value: map } }, transparent: true, depthWrite: false, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, vertexShader: 'attribute float ink; varying vec2 v; varying float vInk; varying vec3 vAt; void main() { v = uv; vInk = ink; vAt = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'uniform sampler2D map; uniform float uCutAt, uLeft; varying vec2 v; varying float vInk; varying vec3 vAt; void main() { bool water = vInk > .1; if (!water && vAt.y < uCutAt) discard; gl_FragColor = vec4(vec3(vInk), texture2D(map, v).a * (water ? uLeft : 1.));\n#include <colorspace_fragment>\n}' }); made.push(type); add(tg, type, 2);
  const put = (word, size, on) => { const r = rows[word], h = [-r.drop * size, r.cap * size], w = r.wide * size; tp.set([...on(0, h[0]), ...on(w, h[0]), ...on(w, h[1]), ...on(0, h[1])], WORDS.indexOf(word) * 12); }; // on(s, h): a point of the face, s along the line of the word, h above it
  put('LA RIVER', 10.5, (s, h) => [-186.3 - 0.185 * s + 0.983 * h, 38 - 0.983 * s - 0.185 * h, -13.5]); // along the bank, where the picture holds the whole word until the camera leaves

  let past = false;
  /** The state at time t (s) in a picture of w by h points. Returns up to where the plane has come that turns the volumes into timber (feet). */
  function set(t, w = 1000, h = 700) {
    const turn = part(TURN, t), at = turn <= 0 ? -1e4 : turn < 1 ? lerp(...WAY, turn) : 1e4; u.uCutAt.value = at; u.uLeft.value = 1 - soft(part(GOES.site, t)); past = u.uLeft.value <= 0; group.visible = !past; W.visible = turn < 1; if (turn >= 1) { B.visible = sights.visible = arrows.visible = false; return at; }
    arrows.visible = t < COMES[0] + 2 * COMES[2] + COMES[1]; if (arrows.visible) { blue.begin(); WAYS.forEach((P, k) => {
      const s = INTO[k] * both(part([COMES[0] + k * COMES[2], COMES[1]], t)), cuts = [s]; for (let i = 1, l = 0; i < P.length - 1; i++) { l += Math.hypot(...P[i].map((v, j) => v - P[i - 1][j])); if (l > s && l < s + LONG - HEAD) cuts.push(l); } cuts.push(s + LONG - HEAD);
      const side = (p, q, r) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [(-(q[1] - p[1]) / l) * r, ((q[0] - p[0]) / l) * r]; }, off = (p, [a, b], f) => [p[0] + a * f, p[1] + b * f, p[2]], L = cuts.map((c) => along(P, c).at), tip = along(P, s + LONG).at, neck = L.at(-1), m = side(neck, tip, 5.4);
      for (let i = 0; i < L.length - 1; i++) { const n = side(L[i], L[i + 1], 1.2); blue.quad(off(L[i], n, -1), off(L[i + 1], n, -1), off(L[i + 1], n, 1), off(L[i], n, 1)); } blue.tri(off(neck, m, -1), tip, off(neck, m, 1));
    }); blue.end(); }
    white.begin(); VOLUMES.forEach(({ word, line: P, at: [x, y] }, k) => {
      const z = lerp(FIRST, FLAT, out4((t - RISES[0] - k * RISES[2]) / RISES[1])), T = P.map((p) => [...p, z]), e = 9.4; white.quad(...T); P.forEach((p, i) => { const j = (i + 1) % 4; white.quad([...p, 0], [...P[j], 0], T[j], T[i]); });
      put(word, e, (s, h) => [x - (rows[word].wide * e) / 2 + s, y - 0.38 * e + h, z + 0.35]);
    }); white.end();
    const slide = part(SLIDES, t), away = 330 * (1 - out4(slide)), bend = [0, LATER].map((d) => both(part(BENDS, t - d))); B.visible = slide > 0; sights.visible = t > SEES[0] && t < GOES.eyes[0] + GOES.eyes[1]; for (const [word] of FACE[0]) tp.fill(0, WORDS.indexOf(word) * 12, WORDS.indexOf(word) * 12 + 12); if (B.visible) {
      const L = grown(STRAIGHT.map((p, i) => { const k = i < 5 ? 0 : bend[i > 8 ? 0 : 1]; return [lerp(p[0], BAR[i][0], k), lerp(p[1], BAR[i][1], k)]; }), WIDER).map(([x, y]) => [x, y + away]), z0 = BAND[0] - 0.7, z1 = BAND[1] + 0.35; gold.begin(); for (const [a, b, c] of top3) { gold.tri([...L[a], z1], [...L[b], z1], [...L[c], z1]); gold.tri([...L[a], z0], [...L[c], z0], [...L[b], z0]); } L.forEach((p, i) => { const q = L[(i + 1) % L.length]; gold.quad([...p, z0], [...q, z0], [...q, z1], [...p, z1]); }); gold.end();
      const p = L[11], q = L[0], l = Math.hypot(q[0] - p[0], q[1] - p[1]), d = [(q[0] - p[0]) / l, (q[1] - p[1]) / l]; for (const [word, z, e] of FACE[w < 520 ? 1 : 0]) { const a = (l - rows[word].wide * e) / 2; put(word, e, (s, h) => [p[0] + d[0] * (s + a) + d[1] * 0.35, p[1] + d[1] * (s + a) - d[0] * 0.35, z + h]); }
      if (sights.visible) {
        const row = (i, a, b) => { for (let j = 0; j < 4; j++) { mp.set(a, (i * 4 + j) * 3); mq.set(b, (i * 4 + j) * 3); } }; sight.uniforms.uView.value.set(w, h); sight.uniforms.uSeen.value = 1 - clamp(part(GOES.eyes, t));
        EYES.forEach((eye, i) => { const s = t - i * LATER, to = [...L[i ? 5 : 10], 43], k = both(part([SEES[0] + 0.08, SEES[1]], s)); row(i, eye, eye.map((v, j) => lerp(v, to[j], k))); row(2 + i, eye, [EYE * FT * out4(part([SEES[0], 0.2], s)), 0, 0]); });
        [[-76, -27], [35, 101]].forEach((y, i) => { const [a, b] = y.map((v) => [...line(v, -WIDER), z1 + 0.25]); row(4 + i, a, t > BENDS[0] ? b : a); }); ma.needsUpdate = mb.needsUpdate = true;
      }
    } ta.needsUpdate = true; return at;
  }
  set(0);
  return { group, set, get past() { return past; }, dispose() { group.traverse((o) => o.geometry?.dispose()); map.dispose(); made.forEach((m) => m.dispose()); } };
}
