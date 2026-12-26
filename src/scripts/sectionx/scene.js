// Section X as a 3D scene. While the house is built, sun and sky are computed live (one shadow map); the finished, opened house shows light that was
// computed once from the same boxes (light.webp for walls, floors and ceilings, light.bin for everything else). Gold = the part being set.
import { ACESFilmicToneMapping, BackSide, BoxGeometry, BufferAttribute, BufferGeometry, Color, DoubleSide, Group, LinearFilter, Mesh, MeshBasicMaterial, MeshStandardMaterial, NoColorSpace, Plane, PMREMGenerator, Scene, SphereGeometry, Texture, Vector2, Vector3 } from 'three';
import { createStage } from '../printcell/stage.js';
import { clamp, lerp, smooth } from '../printcell/pack.js';
import { BAY, byId, GARDEN, glass, NEIGHBOR, parts, PIT, STREET, WALL, WIDE } from './house.js';
import { buildCar, builder, buildPeople, growTree, LIT_MAX } from './mesh.js';
import { byStep, CAR, casting, CRANE, crane, cut, dusk, FOLK, lights, neighbour, place, QUICK, ROOMS, site, STEPS, SUN, tall, TOTAL, tourTall, tourWide, TREE, TRUCK_X, truck, TRUCKS, TUBE, tubePlace, wide } from './motion.js';

const N_TOP = NEIGHBOR.top.toFixed(2), RAD = Math.PI / 180, MID = new Vector3(9.5, 1.95, 2.6);
const HEAD = /* glsl */ `
varying vec4 vC, vL, vQ; varying vec2 vU; varying vec3 vP, vW; uniform sampler2D uMap; uniform float uGold, uOn, uSweep, uSite, uNext, uLid, uEnd, uOut; uniform vec3 uAu, uDay; uniform vec2 uPx;
float hh(vec2 p) { return fract(sin(dot(p, vec2(41.31, 289.17))) * 43758.5453); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hh(i), hh(i + vec2(1., 0.)), f.x), mix(hh(i + vec2(0., 1.)), hh(i + 1.), f.x), f.y); }
float dotAt(vec2 q, float r, float px) { return (1. - smoothstep(r - px * .5, r + px * .7, length(q))) * min(1., 1.6 * r / px); }
float lineAt(float d, float w, float px) { return (1. - smoothstep(w, w + px * 1.2, d)) * min(1., 2. * w / px); }
vec3 skin(int k, vec3 c, out float flat_) {
  vec2 p = vQ.xy, s = vQ.zw, w = fwidth(p); vec3 nn = abs(normalize(cross(dFdx(vP), dFdy(vP)))); float px = max(max(w.x, w.y), 1e-4), id = hh(floor(((nn.y > .5 ? vP.xz : nn.z > .5 ? vP.xy : vP.yz) - p) * 7.3 + .5) + s); flat_ = 0.;
  if (k == 1) { // concrete: clouds, joints between the units, holes of the form ties; round cores in the tops of the walls
    c *= .87 + .17 * vn(p * 1.35 + id * 31.) + .07 * vn(p * 7. + id * 17.) - .05 * smoothstep(.62, .9, vn(p * vec2(2.6, .7) + id * 7.));
    if (s.y < .3 && s.x > 1.9) c *= (1. - .82 * dotAt(vec2((fract(p.x / .149) - .5) * .149, p.y - s.y * .5), .046, px)) * (1. - .95 * uLid * step(vP.z, 6.8) * step(.5, nn.z)); if (s.x < .3 && s.y > 1.9) c *= 1. - .95 * uEnd;
    vec2 e = min(p, s - p); c *= 1. - .62 * lineAt(min(e.x, e.y), .006, px) * step(.5, min(s.x, s.y));
    if (min(s.x, s.y) > 1.2) { vec2 g = s / vec2(2., max(1., floor(s.y / .95 + .5))), q = (fract(p / g) - .5) * g; c *= 1. - .66 * dotAt(q, .024, px); c *= 1. - .16 * lineAt(abs(p.x - s.x * .5), .003, px); }
  } else if (k == 2) { // wood: boards 16 cm wide on floors, grain along the board
    float b = 0., t = 1.; if (min(s.x, s.y) > 1.2) { float r = p.y / .162, n = floor(r); b = hh(vec2(n, floor(vP.x / 2.1) + 3.)); float l = p.x + b * 2.1; t = 1. - .5 * lineAt(min(fract(r), 1. - fract(r)) * .162, .0025, px); p += vec2(b * 9., n * 3.1); }
    c *= t * (.80 + .22 * b + .20 * vn(vec2(p.x * 1.1, p.y * 21.)) + .10 * vn(vec2(p.x * 4., p.y * 70.)));
  } else if (k == 3) { // cut face of a slab: hollow cores between thin layers, not lit
    flat_ = 1.; c = vec3(.046, .0445, .042) * (.9 + .25 * hh(floor(vP.xz * 190.))); float th = min(s.x, s.y); if (th > .24 && th < .31 && s.x > 1.) { vec2 q = vec2((fract(p.x / .209) - .5) * .209, p.y - .125); c = mix(c, vec3(.004), dotAt(q * vec2(.82, 1.), .062, px)); c = mix(c, vec3(.085, .082, .078), .8 * lineAt(abs(p.y - .235), .004, px)); }
    vec2 e = min(p, s - p); c = mix(c, vec3(.105, .102, .097), .7 * lineAt(min(e.x, e.y), .004, px));
  } else if (k == 11) { flat_ = 1.; c *= .24; }
  else if (k == 5) { vec2 q = abs(fract(vP.xz / .3) - .5) * .3; c *= 1. - .3 * lineAt(.15 - max(q.x, q.y), .003, px); } // tiles on the 300 mm grid
  else if (k == 6) { float n = .82 + .2 * vn(vP.xy * .7) + .1 * vn(vP.xy * 9.); vec2 q = abs(fract(vP.xy / 1.2) - .5) * 1.2; float d = length(max(max(vec2(-6., -5.5) - vP.xy, vP.xy - vec2(25.5, 13.)), 0.)); c *= n * (1. - .22 * lineAt(.6 - max(q.x, q.y), .004, px)) * (1. - smoothstep(0., 7., d)); }
  else if (k == 7) { // neighbours: gray masses, windows and floors only hinted
    c *= .9 + .13 * vn(p * 1.7 + s); if (s.y > 2.4 && s.x > 2.4 && nn.z < .5) { float n = floor(s.x / 2.1), m = floor(s.y / 3.0); vec2 g = vec2(s.x / n, 3.0), q = p / g, f = fract(q); float win = step(.32, f.x) * step(f.x, .68) * step(.32, f.y) * step(f.y, .78) * step(q.y, m) * step(.28, hh(floor(q) + s)); c *= mix(1., .52, win); c *= 1. - .22 * lineAt(min(f.y, 1. - f.y) * g.y, .01, px) * step(.5, q.y) * step(q.y, m + .5); }
    float d = length(max(max(vec2(-3., -7.) - vP.xy, vP.xy - vec2(24., 11.)), 0.)); c *= 1. - .85 * smoothstep(0., 13., d); }
  else if (k == 8) c *= .9 + .16 * vn(vP.xz * 23. + vP.y * 19.);
  else if (k == 9) { float r = floor(p.y / .065); vec2 q = vec2(fract(p.x / .24 + .5 * mod(r, 2.)) * .24, fract(p.y / .065) * .065); c *= (.75 + .5 * hh(vec2(floor(p.x / .24 + .5 * mod(r, 2.)), r))) * (1. - .45 * lineAt(min(q.x, q.y), .004, px)); }
  else if (k == 10) c *= .6 + .7 * vn(vP.xy * 24.);
  else if (k == 13) { // pictures: paper with simple drawings; the large one is a board with sheets
    vec2 o = vP.xz - p, e = min(p, s - p); float h = hh(floor(o * 7.3 + .5)); if (s.x > 1.5) { c *= .34; vec2 g = vec2(.262, .318), q = (p - vec2(.07, .2)) / g, i = floor(q), f = fract(q) * g; float r = hh(i + 3.7), on = step(.16, r) * step(0., q.x) * step(0., q.y) * step(i.x, 6.5) * step(i.y, 2.5), w1 = r > .55 ? .21 : .165; vec2 a = min(f, vec2(w1, .235) - f); float in1 = on * smoothstep(0., px * 1.4, min(a.x, a.y)); vec3 sh = vec3(.62, .60, .55) * (.8 + .3 * r); float mark = r > .72 ? step(f.y, .06 + .13 * hh(vec2(floor(f.x / .028), r))) : r > .4 ? step(.5, fract(f.y / .022)) * step(f.x, w1 * (.55 + .4 * hh(vec2(floor(f.y / .022), r)))) : 1. - smoothstep(.055, .055 + px, length(f - vec2(w1, .235) * .5)); sh = mix(sh, sh * .42, mark * smoothstep(.012, .02, min(a.x, a.y)) * min(1., .012 / px)); c = mix(c, sh, in1); }
    else { float w1 = .16 * min(s.x, s.y), in1 = smoothstep(w1, w1 + px, min(e.x, e.y)), mark = h < .36 ? max(step(p.y, s.y * .40), 1. - smoothstep(s.x * .15, s.x * .15 + px, length(p - s * vec2(.62, .66)))) : h < .7 ? step(p.y, s.y * (.26 + .5 * hh(vec2(floor(p.x / s.x * 7.), h * 91.)))) : 1. - smoothstep(.0, px * 1.5, abs(length(p - s * vec2(.5, .47)) - s.x * .2) - s.x * .055); c = mix(c, mix(c * .16, c * vec3(.62, .43, .26), step(.52, fract(h * 17.))), in1 * mark * .92); } }
  else if (k == 14) { // small car: windows, doors, wheel houses
    float y = abs(vQ.z), side = smoothstep(.56, .6, y); vec2 e = (p - vec2(1.507, .875)) / vec2(.86, .47); float win = (1. - smoothstep(1. - px * 2., 1. + px * 2., length(e))) * smoothstep(.875 - px, .875 + px, p.y) * smoothstep(.04, .04 + px, abs(p.x - 1.44)); float scr = (smoothstep(2.17, 2.17 + px, p.x) * step(p.x, 2.64) + smoothstep(.42, .42 + px, p.x) * step(p.x, .94)) * (1. - smoothstep(.5, .5 + px, y)); c = mix(c, vec3(.018, .02, .022), max(win * smoothstep(.5, .53, y), scr));
    float w1 = min(length(p - vec2(.525, .3)), length(p - vec2(2.674, .3))); c = mix(c, vec3(.006), (1. - smoothstep(.335, .335 + px, w1)) * side); c *= 1. - .6 * side * lineAt(min(abs(p.x - 1.3), abs(p.x - 2.27)), .004, px) * step(.29, p.y) * step(p.y, .875) - .5 * side * lineAt(abs(w1 - .41), .003, px) * step(.3, p.y); c = mix(c, vec3(.75), side * (1. - smoothstep(.075, .075 + px, length((p - vec2(3.05, .69)) * vec2(1., .85))))); }
  else if (k == 15) { flat_ = 1.; float sp = vn(p * vec2(17., 24.)); c = vec3(.034, .0325, .0305) * (.75 + .5 * vn(p * 2.3)) + vec3(.008) * smoothstep(.6, .95, sp); c = mix(c, vec3(.13, .125, .115), lineAt(s.y - p.y, .012, px)); c *= smoothstep(.0, .95, p.y / s.y + .12) * smoothstep(-9.4, -5.5, vP.x) * (1. - smoothstep(24.5, 28.4, vP.x)); }
  return c;
}`;

/** even daylight: bright from above, dim at the horizon, a dark ground */
function sky(renderer) {
  const s = new Scene(), g = new SphereGeometry(10, 24, 24), p = g.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const h = p.getZ(i) / 10, k = h > 0 ? 0.42 + 1.35 * h ** 0.8 : 0.42 * Math.exp(h * 7) + 0.09; c.set([k * 1.0, k * 0.99, k * 0.97], i * 3); }
  g.setAttribute('color', new BufferAttribute(c, 3)); s.add(new Mesh(g, new MeshBasicMaterial({ vertexColors: true, side: BackSide }))); const q = new PMREMGenerator(renderer), t = q.fromScene(s, 0.02).texture; q.dispose(); g.dispose(); return t;
}

export async function createSectionScene(canvas, quality, base, signal) {
  const stage = createStage(canvas, quality), { scene, renderer, camera } = stage; camera.near = 0.3; camera.far = 260; camera.updateProjectionMatrix(); renderer.localClippingEnabled = true; renderer.shadowMap.autoUpdate = false; let drawn = -1; /* time of the last shadows */ const fit = stage.resize; stage.resize = (w, h) => { fit(w, h); camera.clearViewOffset(); camera.updateProjectionMatrix(); }; /* no words in the picture: the middle stays the middle */ renderer.toneMapping = ACESFilmicToneMapping;
  const lamps = []; scene.traverse((o) => { if (o.isLight) lamps.push(o); }); const [key, rim, amb] = [lamps.find((l) => l.castShadow), lamps.find((l) => l.isDirectionalLight && !l.castShadow), lamps.find((l) => l.isAmbientLight)]; scene.environment.dispose(); scene.environment = sky(renderer); key.shadow.normalBias = 0.035; key.shadow.bias = -0.0005; rim.color.set(0xf3efe8); key.shadow.radius = 3;
  // light of the finished house
  const [pic, bin] = await Promise.all([fetch(`${base}light.webp`, { signal }).then((r) => r.blob()).then((b) => createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })), fetch(`${base}light.bin`, { signal }).then((r) => r.arrayBuffer()).then((b) => (new Uint8Array(b, 0, 1)[0] === 31 ? new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : b))]);
  const map = new Texture(pic); map.flipY = false; map.generateMipmaps = false; map.minFilter = map.magFilter = LinearFilter; map.colorSpace = NoColorSpace; map.needsUpdate = true; const L = new Uint8Array(bin), NL = L.length / 3; let from = 0; // samples used so far

  const shared = { uNext: { value: 0 }, uMap: { value: map }, uOn: { value: 0 }, uSweep: { value: -9 }, uDay: { value: new Color(1, 1, 1) }, uSite: { value: 1 }, uPx: { value: new Vector2(1, 1) }, uAu: { value: new Color(0xf2ab22) } }, wipe = new Plane(new Vector3(1, 0, 0), 0), fill = new Plane(new Vector3(0, 0, -1), 0);
  function skin({ clip = null, siteOf = shared.uSite } = {}) {
    const u = { ...shared, uSite: siteOf, uGold: { value: 0 }, uLid: { value: 0 }, uEnd: { value: 0 }, uOut: { value: 0 } }, m = new MeshStandardMaterial({ color: 0xffffff, roughness: 0.82, metalness: 0, transparent: false, clippingPlanes: clip, clipShadows: !!clip }); m.userData.u = u; m.customProgramCacheKey = () => 'section-x';
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aC, aL, aQ; attribute vec2 aU; varying vec4 vC, vL, vQ; varying vec2 vU; varying vec3 vP, vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvC = aC; vL = aL; vQ = aQ; vU = aU; vP = position; vW = (modelMatrix * vec4(position, 1.)).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${HEAD}`)
        .replace('#include <color_fragment>', 'int kind = int(vC.a * 15.9375 + .5); float plain; vec3 own = skin(kind, vC.rgb * vC.rgb * (.4 + .6 * vC.rgb), plain); float lum = dot(own, vec3(.3, .6, .1)); own = mix(own, uAu * (.03 + 1.12 * lum), uGold * .93 * (1. - plain * .5)); diffuseColor.rgb = own;')
        .replace('#include <aomap_fragment>', `float deep = max(0., ${N_TOP} - vW.z) * smoothstep(-.9, -.1, vW.y) * smoothstep(4.8, 4., vW.y) * smoothstep(-3.6, -1.2, vW.x) * smoothstep(24.6, 22.4, vW.x), sky = 1. / (1. + deep * mix(.16, .52, uNext)); reflectedLight.indirectDiffuse *= sky; reflectedLight.indirectSpecular *= sky; // the gap between the neighbours sees little sky`)
        .replace('#include <opaque_fragment>', `float on = uOn * smoothstep(0., 1., (uSweep - vP.x) / 3.); vec3 lm = vL.a > .75 ? vL.rgb : vL.a > .2 ? texture2D(uMap, vU).rgb : vec3(0.); lm *= lm * ${LIT_MAX.toFixed(1)}; if (kind == 6) lm *= 2.2 * smoothstep(-2.05, .6, vP.x);
          vec3 live = outgoingLight * uDay; outgoingLight = vL.a > .4 ? mix(live, own * lm, on) : live + own * lm * on * step(.2, vL.a);
          if (kind == 4) outgoingLight = mix(own * .22, vec3(2.4, 1.75, 1.0), on); if (plain > .5) outgoingLight = own * mix(1.15, .8, on); outgoingLight *= uSite;
          float leave = kind == 6 || kind == 7 || kind == 15 ? 1. : uOut; if (leave > 0.) { vec2 e = gl_FragCoord.xy / uPx; e = smoothstep(vec2(0.), vec2(.2, .16), min(e, 1. - e)); outgoingLight *= mix(1., e.x * e.x * e.y * e.y, leave); } // ground, neighbors, the stair to the street, crane and trucks fade into the black page before the picture ends\n#include <opaque_fragment>`);
    };
    return m;
  }
  const lit = (g) => { // corner lists -> geometry
    const n = g.pos.length / 3, G = new BufferGeometry(), C = new Uint8Array(n * 4), A = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) C[i * 4 + k] = g.col[i * 4 + k]; C[i * 4 + 3] = g.col[i * 4 + 3] * 16; const l = g.lit[i]; if (l === -3) A[i * 4 + 3] = 64; else if (l === -2) A[i * 4 + 3] = 128; else if (l >= 0) { for (let k = 0; k < 3; k++) A[i * 4 + k] = L[k * NL + from + l]; A[i * 4 + 3] = 255; } } from += g.samples.length;
    G.setAttribute('position', new BufferAttribute(new Float32Array(g.pos), 3)); G.setAttribute('normal', new BufferAttribute(new Float32Array(g.nor), 3)); G.setAttribute('aC', new BufferAttribute(C, 4, true)); G.setAttribute('aL', new BufferAttribute(A, 4, true)); G.setAttribute('aU', new BufferAttribute(new Float32Array(g.auv), 2)); G.setAttribute('aQ', new BufferAttribute(new Float32Array(g.pq), 4)); return G;
  };
  const mesh = (G, m, parent = scene, shadow = true) => { const o = new Mesh(G, m); o.castShadow = shadow; o.receiveShadow = true; parent.add(o); return o; };
  const make = (fn, m, parent, shadow) => { const g = builder(); fn(g); return mesh(lit(g), m ?? skin(), parent, shadow); };

  // the parts of the house, in the order in which their light was computed
  const items = parts.map((p) => {
    const g = builder(); for (const q of p.boxes) g.box(q, true); for (const q of p.bars) g.bar(q, true); for (const q of p.rounds) g.lathe(q.m, q.at, q.axis, q.rings, q.n, q.light); const box = new Group(), main = skin(); scene.add(box); const it = { p, box, mats: [main], pivot: p.lift ? new Vector3(p.lift.xc, WIDE / 2, p.z1) : null }; if (it.pivot) box.position.copy(it.pivot);
    const put = (o) => { if (it.pivot) o.position.copy(it.pivot).negate(); return o; }; if (g.pos.length) put(mesh(lit(g), main, box)); if (p.near.length) { const n = skin({ clip: [wipe] }), h = builder(); for (const q of p.near) h.box(q); it.near = put(mesh(lit(h), n, box)); it.mats.push(n); }
    if (/^(yard_|porch)/.test(p.id)) for (const m of it.mats) m.userData.u.uLid.value = 1; if (p.id === 'entry') for (const m of it.mats) m.userData.u.uOut.value = 1; it.sealed = p.lift || p.id === 'yard_far'; it.above = p.lift ? p.lift.above : null; return it;
  });
  const extra = (move, fn) => { const m = skin(), box = new Group(); scene.add(box); const g = builder(); fn(g); const o = mesh(lit(g), m, box); items.push({ p: move, box, mats: [m], o }); return o; };
  extra(TREE, growTree).material.side = DoubleSide; extra(CAR, buildCar); extra(FOLK, buildPeople);
  const panes = new MeshBasicMaterial({ color: 0x9fb4bd, transparent: true, opacity: 0.1, depthWrite: false, side: DoubleSide }); for (const [id, x0, x1, y0, y1, z0, z1] of glass) { const d = [x1 - x0, y1 - y0, z1 - z0].map((v) => Math.max(v, 0.012)), o = new Mesh(new BoxGeometry(...d), panes); o.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); o.renderOrder = 5; items.find((i) => i.p.id === id).box.add(o); }
  const tubeItems = TUBE.map((t) => { const m = skin(), n = skin({ clip: [wipe] }), box = new Group(); scene.add(box); for (const [y, mat] of [[WIDE + WALL / 2, m], [-WALL / 2, n]]) make((g) => g.lathe('M', [t.x, y, 0], 2, [[t.foot, 0.052], [t.top, 0.052], [t.top + 0.001, 0.036], [t.top - 0.3, 0.034]], 14), mat, box); return { t, box, mats: [m, n] }; });

  // ground, cut earth, neighbours, pit; what lies in front of the section plane leaves with the long wall
  const wiped = () => skin({ clip: [wipe] }), CRAWL = -1.3, DEEP = -2.55;
  make((g) => { g.face('E', 2, 1, STREET, -26, -2.1, 0, 40); g.face('E', 2, 1, STREET, -2.1, PIT.x0, WIDE, 40); g.face('E', 2, 1, STREET, -2.1, PIT.x0, 0, WIDE, 'add'); g.face('E', 2, 1, STREET, PIT.x0, 21.24, WIDE, 40); g.face('Q', 2, 1, CRAWL, PIT.x0, 21.24, 0, WIDE); g.face('E', 2, 1, GARDEN, 21.24, 48, 0, 40); g.face('E', 0, -1, 21.24, 0, 40, STREET, GARDEN); g.face('Z', 1, -1, 0, -10, PIT.x0, DEEP, STREET); g.face('Z', 1, -1, 0, PIT.x0, 21.24, DEEP, CRAWL); g.face('Z', 1, -1, 0, 21.24, 29, DEEP, GARDEN); }, null, scene, false);
  make((g) => { g.face('E', 2, 1, STREET, -26, 21.24, -26, 0); g.face('E', 2, 1, GARDEN, 21.24, 48, -26, 0); g.face('E', 0, -1, 21.24, -26, 0, STREET, GARDEN); }, wiped(), scene, false);
  const earth = make((g) => g.box(['Q', PIT.x0 + 0.01, PIT.x1, 0.01, WIDE - 0.01, 0, 1]), null), N = NEIGHBOR, nearHouse = make((g) => { g.box(['N', N.x0, N.x1, ...N.near, 0, N.top - STREET]); g.box(['N', N.x0 + 0.1, N.x1 - 0.1, N.near[0] + 0.1, N.near[0] + 0.3, N.top - STREET, N.top - STREET + 0.5]); }, wiped()); nearHouse.position.z = STREET;
  make((g) => { g.box(['N', N.x0, N.x1, ...N.far, STREET, N.top]); for (const [x0, x1, y0, y1, h] of [[N.x0, 5.2, N.far[1] - 0.25, N.far[1], 0.55], [8.6, 11.4, 6.4, 9.2, 2.3], [-2.2, 2.6, 12.4, 19, 9.4], [3.1, 7.4, 12.4, 18, 7.6], [7.9, 12.2, 12.4, 20, 10.4], [12.8, 17.1, 12.4, 18, 8.2], [17.7, 22.6, 12.4, 20, 11.1], [23.3, 28.2, 12.4, 19, 8.7], [28.8, 33, 12.4, 18, 6.6]]) g.box(['N', x0, x1, y0, y1, y0 > 12 ? STREET : N.top, y0 > 12 ? h : N.top + h]); });
  const cap = mesh(new BoxGeometry(0.012, WALL, 1), new MeshBasicMaterial({ color: 0x2b2a29 }), scene, false); cap.position.y = -WALL / 2; // cut face of the long wall while it leaves

  // crane: carrier, boom of five sections, rope, lifting frame with slings
  const CX = CRANE.x, ZG = GARDEN, carrier = new Group(); scene.add(carrier);
  const wheel = (g, x, y, z, r = 0.56, s = 1) => { g.lathe('K', [x, y, z], 1, [[-0.19, 0], [-0.19, r * 0.8], [-0.13, r], [0.13, r], [0.19, r * 0.8], [0.19, 0]], 22); g.lathe('A', [x, y + s * 0.2, z], 1, [[-0.02, 0], [-0.02, r * 0.52], [0.02, r * 0.46], [0.03, 0]], 16); };
  make((g) => {
    const y = CRANE.y; for (const q of [['V', CX - 5.6, CX + 5, y - 1.28, y + 1.28, ZG + 0.95, ZG + 1.35], ['D', CX - 5.4, CX + 4.8, y - 1.0, y + 1.0, ZG + 0.6, ZG + 0.95], ['A', CX - 7.1, CX - 5.62, y - 1.26, y + 1.26, ZG + 0.75, ZG + 2.55], ['K', CX - 7.13, CX - 7.05, y - 1.12, y + 1.12, ZG + 1.55, ZG + 2.42], ['K', CX - 6.95, CX - 5.9, y - 1.29, y - 1.25, ZG + 1.6, ZG + 2.38], ['A', CX - 0.4, CX + 3.9, y - 0.95, y + 0.95, ZG + 1.5, ZG + 2.5], ['D', CX + 2.9, CX + 4.5, y - 1.35, y + 1.35, ZG + 1.45, ZG + 2.85], ['A', CX - 1.5, CX + 0.2, y - 1.34, y - 0.55, ZG + 1.45, ZG + 3.05], ['K', CX - 1.53, CX - 0.2, y - 1.37, y - 0.7, ZG + 1.95, ZG + 2.9], ['D', CX - 0.9, CX + 1.4, y - 1.1, y + 1.1, ZG + 1.35, ZG + 1.5]]) g.box(q);
    for (const x of [-4.3, 4.4]) { g.box(['A', CX + x - 0.2, CX + x + 0.2, y - 3.1, y + 3.1, ZG + 0.72, ZG + 0.95]); for (const s of [-1, 1]) { g.lathe('M', [CX + x, y + s * 2.95, 0], 2, [[ZG + 0.05, 0.08], [ZG + 1.25, 0.08], [ZG + 1.26, 0]], 12); g.box(['D', CX + x - 0.38, CX + x + 0.38, y + s * 2.95 - 0.38, y + s * 2.95 + 0.38, ZG, ZG + 0.07]); } }
    for (const x of [-3.1, -1.7, 1.6, 3.0]) for (const s of [-1, 1]) wheel(g, CX + x, y + s * 1.08, ZG + 0.56, 0.56, s);
  }, null, carrier);
  const SEC = [0.86, 0.76, 0.67, 0.58, 0.5], boom = SEC.map((h, i) => { const m = make((g) => { g.box([i ? 'A' : 'P', 0, 1, -h * 0.36, h * 0.36, -h / 2, h / 2]); }); m.rotation.order = 'YXZ'; return m; }), collars = SEC.slice(0, 4).map((h) => make((g) => g.box(['D', -0.09, 0.09, -h * 0.4, h * 0.4, -h * 0.55, h * 0.55]))), head = make((g) => { g.box(['D', -0.5, 0.24, -0.22, 0.22, -0.34, 0.3]); g.lathe('M', [0.1, 0, -0.18], 1, [[-0.26, 0], [-0.26, 0.24], [0.26, 0.24], [0.26, 0]], 18); }), ram = make((g) => g.lathe('M', [0, 0, 0], 0, [[0, 0.13], [0.62, 0.13], [0.62, 0.085], [1, 0.085]], 16));
  const ropes = [-0.13, 0.13].map(() => make((g) => g.box(['M', -0.02, 0.02, -0.02, 0.02, 0, 1]))), rig = new Group(); scene.add(rig);
  make((g) => {
    const y = WIDE / 2; for (const x of [-0.72, 0.72]) { g.box(['V', x - 0.09, x + 0.09, -y - 0.22, y + 0.22, 0.34, 0.54]); for (const s of [-1, 1]) { g.box(['D', x - 0.05, x + 0.05, s * (y + 0.125) - 0.05, s * (y + 0.125) + 0.05, 0.005, 0.34]); g.box(['M', x - 0.11, x + 0.11, s * (y + 0.125) - 0.09, s * (y + 0.125) + 0.09, 0.54, 0.6]); g.bar({ m: 'M', p: [x, s * 1.5, 0.54], q: [0, s * 0.07, 1.96], w: 0.028, h: 0.028 }); } }
    for (const s of [-1.45, 0, 1.45]) g.box(['V', -0.72, 0.72, s - 0.07, s + 0.07, 0.37, 0.51]); g.box(['D', -0.13, 0.13, -0.2, 0.2, 2.05, 2.62]); g.lathe('M', [0, 0, 2.42], 1, [[-0.23, 0], [-0.23, 0.17], [0.23, 0.17], [0.23, 0]], 16); g.lathe('M', [0, 0, 1.93], 1, [[-0.05, 0.05], [-0.05, 0.12], [0.05, 0.12], [0.05, 0.05]], 14);
  }, null, rig);
  const trucks = Array.from({ length: TRUCKS }, () => { const box = new Group(), bed = new Group(); scene.add(box); box.add(bed); const x = TRUCK_X, z = STREET; make((g) => { g.box(['V', x - 1.25, x + 1.25, -3.2, 5.6, z + 1.02, z + 1.18]); for (const s of [-1, 1]) for (let i = 0; i < 5; i++) g.box(['D', x + s * 1.255 - 0.02, x + s * 1.255 + 0.02, -2.9 + 1.95 * i, -2.75 + 1.95 * i, z + 0.98, z + 1.2]); g.box(['D', x - 0.5, x + 0.5, -3.1, 7.4, z + 0.72, z + 1.02]); }, null, bed); make((g) => { g.box(['A', x - 1.24, x + 1.24, 6.45, 8.6, z + 0.75, z + 1.78]); g.box(['A', x - 1.2, x + 1.2, 6.45, 8.42, z + 1.78, z + 2.95]); g.box(['K', x - 1.215, x + 1.215, 7.3, 8.22, z + 1.86, z + 2.66]); g.box(['K', x - 1.06, x + 1.06, 8.4, 8.435, z + 1.84, z + 2.72]); g.box(['D', x - 1.1, x + 1.1, 8.59, 8.62, z + 0.95, z + 1.45]); g.box(['D', x - 1.13, x + 1.13, 6.38, 6.46, z + 0.8, z + 2.6]); g.box(['D', x - 1.2, x + 1.2, 5.9, 8.6, z + 0.45, z + 0.78]); for (const y of [-2.05, -0.95, 4.7, 7.7]) for (const s of [-1, 1]) { g.lathe('K', [x + s * 1.02, y, z + 0.47], 0, [[-0.16, 0], [-0.16, 0.4], [-0.1, 0.47], [0.1, 0.47], [0.16, 0.4], [0.16, 0]], 24); g.lathe('A', [x + s * 1.19, y, z + 0.47], 0, [[-0.03, 0], [-0.03, 0.25], [0.012 * s, 0.22], [0.03, 0.09], [0.03, 0]].map((q) => [q[0] * (s < 0 ? 1 : 1), q[1]]), 18); } }, null, box); return { box, bed }; });
  for (const q of [carrier, ...boom, ...collars, head, ram, ...ropes, rig, ...trucks.map((t) => t.box)]) q.traverse((m) => { if (m.isMesh) m.material.userData.u.uOut.value = 1; });

  // the unit in the factory
  const ONE = { value: 1 }, shop = new Group(), low = byId.low_0, SX = TRUCK_X - BAY / 2, SZ = STREET + 0.16 - low.z0; scene.add(shop); shop.position.set(SX, 0, SZ);
  const cage = make((g) => { const x0 = 0.06, x1 = BAY - 0.06, z0 = low.z0 + 0.05, z1 = low.z1 - 0.04, r = 0.013, B = (...q) => g.box(['M', ...q]); for (const y of [-0.21, -0.04, WIDE + 0.04, WIDE + 0.21]) { for (let i = 0; i <= 12; i++) { const x = lerp(x0, x1, i / 12); B(x - r, x + r, y - r, y + r, z0, z1); } for (let i = 0; i <= 15; i++) { const z = lerp(z0, z1, i / 15); B(x0, x1, y - r, y + r, z - r, z + r); } } for (const z of [0.94, 1.14]) { for (let i = 0; i <= 12; i++) { const x = lerp(x0, x1, i / 12); B(x - r, x + r, -0.21, WIDE + 0.21, z - r, z + r); } for (let i = 0; i <= 20; i++) { const y = lerp(0, WIDE, i / 20); B(x0, x1, y - r, y + r, z - r, z + r); } } for (let i = 0; i < 14; i++) for (const y of [-0.125, WIDE + 0.125]) g.lathe('P', [0.075 + 0.15 * i, y, 0], 2, [[z0, 0.048], [z1 + 0.03, 0.048], [z1 + 0.03, 0.036], [z1 - 0.2, 0.036]], 10); }, skin({ siteOf: ONE }), shop);
  const cast = skin({ clip: [fill], siteOf: ONE }), raw = make((g) => { for (const q of [...low.boxes, ...low.near]) g.box(q); }, cast, shop); raw.material.side = DoubleSide;
  const forms = [[-WALL - 0.05, -1], [0.05, 1], [WIDE - 0.05, -1], [WIDE + WALL + 0.05, 1]].map(([y, s]) => { const o = make((g) => { const z = s * (y < 0 || y > WIDE ? 1 : 1), a = y - 0.04, b = y + 0.04, inner = y > 0 && y < WIDE, z0 = inner ? 1.22 : low.z0; g.box(['V', 0.02, BAY - 0.02, a, b, z0, low.z1 + 0.05]); void z; for (let i = 0; i < 4; i++) g.box(['D', 0.02, BAY - 0.02, s < 0 ? a - 0.07 : b, s < 0 ? a : b + 0.07, lerp(z0 + 0.15, low.z1 - 0.3, i / 3), lerp(z0 + 0.15, low.z1 - 0.3, i / 3) + 0.09]); for (const x of [0.35, 1.0, 1.67]) g.box(['D', x, x + 0.08, s < 0 ? a - 0.07 : b, s < 0 ? a : b + 0.07, z0, low.z1]); }, skin({ siteOf: ONE }), shop); return { o, s }; });
  const table = make((g) => { g.box(['D', -0.5, BAY + 0.5, -0.9, WIDE + 0.9, low.z0 - 0.14, low.z0 - 0.02]); }, skin({ siteOf: ONE }), shop); void table;

  const K = new Array(7).fill(0), V = new Vector3(), view = { target: new Vector3(), az: 0, el: 0, dist: 0, fov: 30, fit: 1 }, o = {}, c = {}, dir = new Vector3(...SUN);
  const slim = () => camera.aspect < 1.12, poseAt = (T, out) => (slim() ? tall : wide)(T, out), P = new Array(7).fill(0);
  const show = (it, q) => { it.box.visible = q.on; if (!q.on) return; for (const m of it.mats) { m.userData.u.uGold.value = q.gold ?? 0; const see = q.a < 0.999; if (m.transparent !== see) { m.transparent = see; m.needsUpdate = true; } m.opacity = q.a; } };
  return {
    stage, STEPS, ROOMS, byStep, pose: () => [...K], poseAt,
    /** slow way along the finished house, u from 0 to 1 and back at its start */
    tourPose: (u) => (slim() ? tourTall : tourWide)(u, P),
    roomPose(k, t) { const q = ROOMS[k][slim() ? 'tall' : 'wide']; q.forEach((v, i) => { P[i] = v; }); P[3] += 3.2 * Math.sin(t * 0.22); P[5] *= 1 - 0.035 * (1 - Math.cos(t * 0.17)); return P; },
    QUICK, moving: (k) => (k === 'frame' ? [rig.position.x - 0.72, 4, rig.position.z + 0.45] : [0, 0, 0]),
    /** Draws time T; pose: a camera pose instead of the one of the film; fly = { from: pose, u } comes from another pose; lit: 0 = black, 1 = full light */
    frame(dt, T, { pose = null, fly = null, lit = 1 } = {}) {
      const night = dusk(T), n = neighbour(T), x = cut(T); wipe.constant = -x;
      for (const it of items) { place(it.p, T, o); show(it, o); if (!o.on) continue; if (it.pivot) { it.box.position.set(it.pivot.x + o.x, it.pivot.y + o.y, it.pivot.z + o.z); it.box.rotation.set(0, -o.tilt, o.yaw); } else it.box.position.set(o.x, o.y, o.z); if (it.near) it.near.visible = x < 22; if (it.p.lift?.truck) for (const m of it.mats) m.userData.u.uOut.value = 1 - smooth(T - it.p.lift.t0); /* on the truck a unit fades with it */ if (it.sealed) for (const m of it.mats) { m.userData.u.uEnd.value = night > 0 ? 1 : 0; if (it.above) m.userData.u.uLid.value = T > it.above.t1 - 0.03 ? 1 : 0; } }
      for (const t of tubeItems) { tubePlace(t.t, T, o); o.on &&= T < STEPS.room[0]; show(t, o); t.box.position.z = o.z; } // later they stand inside the walls, under the rail
      earth.scale.z = Math.max(0.001, (GARDEN - STREET) * (1 - clamp((T - STEPS.base[0]) / 1.1) ** 2)); earth.position.z = STREET; earth.visible = T < STEPS.base[0] + 1.1;
      nearHouse.visible = n > 0.002; nearHouse.scale.z = Math.max(n, 0.001);
      cap.visible = x > -2.2 && x < 21.2; if (cap.visible) { const [a, b] = x < 10.5 ? [0.66, 6.9] : [-0.54, 8.4]; cap.scale.z = b - a; cap.position.x = x + 0.006; cap.position.z = (a + b) / 2; }
      // crane
      crane(T, c); const on = c.on; for (const q of [carrier, ...boom, ...collars, head, ram, ...ropes, rig]) q.visible = on;
      if (on) {
        carrier.position.x = c.away; const px = CX + c.away + 1.0, pz = CRANE.z, tx = lerp(c.tipX, px - 8.4, c.stow), tz = lerp(c.tipZ, pz + 5.4, c.stow), dx = tx - px, dz = tz - pz, len = Math.hypot(dx, dz), ang = Math.atan2(dz, -dx), ux = dx / len, uz = dz / len, first = Math.min(10.5, len * 0.92), more = (len - first) / 4;
        boom.forEach((m, i) => { const a = i ? first + more * (i - 1) - 0.4 : 0, b = i ? first + more * i : first; m.position.set(px + ux * a, CRANE.y, pz + uz * a); m.rotation.set(0, Math.PI + ang, 0); m.scale.x = b - a; }); collars.forEach((m, i) => { const a = first + more * i - 0.1; m.position.set(px + ux * a, CRANE.y, pz + uz * a); m.rotation.y = Math.PI + ang; }); head.position.set(tx, CRANE.y, tz); head.rotation.y = Math.PI + ang;
        const ex = px + ux * 5, ez = pz + uz * 5, bx = px - 2.1, bz = pz - 0.9, l = Math.hypot(ex - bx, ez - bz); ram.position.set(bx, CRANE.y, bz); ram.rotation.y = -Math.atan2(ez - bz, ex - bx); ram.scale.x = l;
        { c.x = tx; c.z = tz - lerp(c.tipZ - c.z, 3.7, c.stow); const L = tz - c.z, th = c.tilt; rig.position.set(c.x + th * L, CRANE.y, c.z); rig.rotation.set(0, -th, c.yaw); ropes.forEach((r, i) => { const s = i ? 0.13 : -0.13, hz = c.z + 2.6, hx = c.x + th * L - th * 2.6, rx = tx - hx, rz = tz - 0.2 - hz; r.position.set(hx, CRANE.y + s, hz); r.rotation.y = Math.atan2(rx, rz); r.scale.z = Math.hypot(rx, rz); }); }
      }
      trucks.forEach((t, i) => { truck(i, T, o); t.box.visible = o.on; t.box.position.y = o.y; t.bed.position.z = o.bed - 0.0; t.box.rotation.x = o.nod; });
      casting(T, o); shop.visible = o.on; if (o.on) { cage.visible = o.fill < 0.995; fill.constant = SZ + lerp(low.z0 - 0.01, low.z1 + 0.05, o.fill); cast.userData.u.uGold.value = o.gold; raw.visible = o.fill > 0.004; for (const f of forms) { f.o.position.y = f.s * (1 - o.form) * 1.5; f.o.visible = o.form > 0.002; f.o.position.z = 0; const m = f.o.material, a = Math.min(1, o.form * 3.2), see = a < 0.999; if (m.transparent !== see) { m.transparent = see; m.needsUpdate = true; } m.opacity = a; } }
      // light
      const si = site(T), factory = 1 - si; shared.uSite.value = si; shared.uNext.value = n; shared.uOn.value = night > 0 ? 1 : 0; shared.uSweep.value = lights(T); shared.uDay.value.setRGB(lerp(1, 0.25, night), lerp(1, 0.295, night), lerp(1, 0.36, night)); renderer.toneMappingExposure = lerp(0.88, 1.04, night) * smooth(lit) ** 2.2; renderer.getDrawingBufferSize(shared.uPx.value); key.intensity = lerp(3.3, 2.2, night); rim.intensity = lerp(1.7, 1.2, night); amb.intensity = 0.05; scene.environmentIntensity = lerp(0.95, 0.7, night); panes.opacity = lerp(0.13, 0.05, night);
      if (factory > 0.5) V.set(TRUCK_X, WIDE / 2, 0); else V.copy(MID); stage.light(V, factory > 0.5 ? 6 : 17.5); key.position.copy(V).addScaledVector(dir, 52); key.shadow.camera.near = 8; key.shadow.camera.far = 110; key.shadow.camera.updateProjectionMatrix(); rim.position.set(-20, 34, 22);
      // camera
      if (pose) pose.forEach((v, i) => { K[i] = v; }); else poseAt(T, K); if (fly) K.forEach((v, i) => { K[i] = lerp(fly.from[i], v, fly.u); });
      const u = stage.user, a0 = K[3] * RAD, e0 = K[4] * RAD; u.az = clamp(u.az, -165 * RAD - a0, -15 * RAD - a0); u.el = clamp(u.el, 0.02 - e0, 0.95 - e0);
      view.target.set(K[0], K[1], K[2]); view.az = a0; view.el = e0; view.dist = K[5]; view.fit = K[6]; stage.look(view, dt); renderer.shadowMap.needsUpdate = T !== drawn; drawn = T; stage.render();
    },
    project(q) { V.set(...q).project(camera); const [w, h] = stage.size; return { x: (V.x + 1) * 0.5 * w, y: (1 - V.y) * 0.5 * h, z: V.z }; },
    /** point of the section plane under a place of the picture */
    pick(x, y) { const [w, h] = stage.size; V.set((x / w) * 2 - 1, 1 - (y / h) * 2, 0.5).unproject(camera).sub(camera.position); const t = -camera.position.y / V.y; return t > 0 ? [camera.position.x + V.x * t, camera.position.z + V.z * t] : null; },
    /** compiles all shaders before the first picture, those of see-through parts too: no picture of the film waits for one */
    async warm() { const seen = [], skins = new Set(); scene.traverse((q) => { if (q.isMesh || q.isGroup) { seen.push([q, q.visible]); q.visible = true; } if (q.material?.userData.u) skins.add(q.material); }); for (const see of [true, false]) { for (const m of skins) { m.transparent = see; m.needsUpdate = true; } await renderer.compileAsync(scene, camera); } for (const [q, v] of seen) q.visible = v; },
    TOTAL, dispose() { map.dispose(); pic.close?.(); stage.dispose(); },
  };
}
