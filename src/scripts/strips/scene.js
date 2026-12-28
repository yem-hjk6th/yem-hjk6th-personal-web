// Six maple strips on glass fiber in their clamps, the wet chamber that comes down over them, and the floor plan on which every measured change
// becomes one strip. The wood, the clamps, the squared sheet, the box and the fitted circle are the ones of the lead figure (../woodbend/parts.js).
// Units: mm, z up, bench at z = 0. The strips bend in the plane x-z, the viewer stands at -y. Positive curvature bends to the left.
import { AmbientLight, BoxGeometry, BufferAttribute, DataTexture, DoubleSide, DynamicDrawUsage, FrontSide, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshDepthMaterial, MeshStandardMaterial, PlaneGeometry, ShaderMaterial, Vector3, Vector4 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { openStage } from '../printcell/stage.js';
import { createContact } from '../printcell/contact.js';
import { clamp, lerp, smooth } from '../printcell/pack.js';
import { HELD, TOP } from '../woodbend/data.js';
import { clearBox, clipShapes, lineKit, lit, MAPLE, sideLight, squared, surface } from '../woodbend/parts.js';
import { BOX, CHANGES, flight, GONE, LIFT, LONG, ORDER, PLACE, PLAN, pose, soft, SPOTS, THICK, tip, WIDE } from './course.js';

const HOME = -1.2, BLUE = 0xa3c8ff, PALE = 0x8b93a1, HALF = WIDE / 2, SPAN = 560;
// One strip is bent in the vertex shader: along it a circular arc of the exact radius, so that its length stays the same. position: mm along it, mm across it,
// layer (-1 outside of the glass fiber, 0 the joint, 1 outside of the wood); normal: through, across, along. iFoot: place, size; iForm: curvature, thickness, wood, moisture
const BENT = `attribute vec4 iFoot, iForm; vec3 bentP, bentN; float thru;
  void bent(vec3 q, vec3 n) {
    float s = q.x, k = iForm.x, t = iForm.y, a = k * max(s, 0.), h = .5 * a, c = s > 0. ? s * (abs(h) < 1e-3 ? 1. - h * h / 6. : sin(h) / h) : s; thru = q.z < -.5 ? 0. : q.z < .5 ? .3 : t;
    vec2 T = vec2(-sin(a), cos(a)), N = vec2(-cos(a), -sin(a)), P = vec2(-sin(h), cos(h)) * c + N * (thru - .5 * t);
    bentP = iFoot.xyz + vec3(P.x, q.y, P.y) * iFoot.w; bentN = vec3(N.x * n.x + T.x * n.z, n.y, N.y * n.x + T.y * n.z);
  }`;

export async function createStripScene(canvas, quality) {
  const stage = await openStage(canvas, quality), { scene } = stage; scene.traverse((o) => { if (o instanceof AmbientLight) o.intensity = 0.12; });
  const G = Object.fromEntries(['box', 'sheet', 'row', 'plan'].map((k) => [k, { show: { value: 1 }, g: new Group() }])); Object.values(G).forEach((q) => scene.add(q.g));
  const pool = { mid: { value: new Vector3() }, span: { value: new Vector3(520, 420, 1e6) } }, wall = { mid: { value: new Vector3(0, 0, 110) }, span: { value: new Vector3(330, 1e6, 300) } }, light = sideLight(stage), V = new Vector3();
  const bench = new Mesh(new BoxGeometry(5200, 5200, 12), lit(new MeshStandardMaterial({ color: 0x141518, roughness: 0.62, metalness: 0.05 }), pool)); bench.position.z = -6; bench.receiveShadow = true; scene.add(bench);

  // ---- strips: one body, bent and placed by the numbers of each instance
  const N = 34, S = Array.from({ length: N }, (_, i) => (i ? (LONG * (i - 1)) / (N - 2) : -HELD)), COUNT = CHANGES.length; // the first section sits in the clamp
  const body = (() => {
    const g = new InstancedBufferGeometry(), at = [], nor = [], idx = [], add = (s, [d, y], gl, ...n) => { at.push(s, y * HALF, d, gl); nor.push(...n); };
    [[[1, -1], [1, 1], 1, 0, 0], [[-1, 1], [-1, -1], -1, 0, 1], [[0, -1], [1, -1], 0, -1, 0], [[1, 1], [0, 1], 0, 1, 0], [[-1, -1], [0, -1], 0, -1, 2], [[0, 1], [-1, 1], 0, 1, 2]].forEach(([a, b, nd, ny, gl], q) => { // corner, corner, normal through, normal across, glass
      S.forEach((s, i) => { const v = (q * N + i) * 2; add(s, a, gl, nd, ny, 0); add(s, b, gl, nd, ny, 0); if (i < N - 1) idx.push(v, v + 2, v + 1, v + 1, v + 2, v + 3); });
    });
    for (const [c, gl] of [[[[0, -1], [1, -1], [1, 1], [0, 1]], 0], [[[-1, -1], [0, -1], [0, 1], [-1, 1]], 2]]) { const o = at.length / 4; c.forEach((p) => add(LONG, p, gl, 0, 0, 1)); idx.push(o, o + 2, o + 1, o, o + 3, o + 2); }
    g.setIndex(idx); g.setAttribute('aAt', new BufferAttribute(new Float32Array(at), 4)); g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3)); g.setAttribute('position', new BufferAttribute(new Float32Array(at.filter((_, i) => i % 4 < 3)), 3)); return g;
  })();
  function many(n, material) { // n strips in one drawing; put(i, x, y, z, size, curvature, thickness, wood, moisture)
    const g = new InstancedBufferGeometry(); g.setIndex(body.index); for (const k of ['position', 'normal', 'aAt']) g.setAttribute(k, body.attributes[k]);
    const foot = new InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(DynamicDrawUsage), form = new InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(DynamicDrawUsage); g.setAttribute('iFoot', foot); g.setAttribute('iForm', form); g.instanceCount = n;
    const m = new Mesh(g, material); m.frustumCulled = false; return { m, g, foot, form, put(i, x, y, z, size, ...f) { foot.setXYZW(i, x, y, z, size); form.setXYZW(i, ...f); }, done(count = n) { g.instanceCount = count; foot.needsUpdate = form.needsUpdate = true; } };
  }
  const { at, f, v, vb } = MAPLE.patch, wood = surface({ value: 1 }, false, { ...MAPLE.props }, { key: 'strips', v: `${v} varying float vSeed, vWet; ${BENT}`, vn: 'bent(position, normal); objectNormal = bentN;', vb: `transformed = bentP; ${vb} vAt.z = thru; vSeed = iForm.z; vWet = iForm.w;`, f: `varying float vSeed, vWet;\n#define uSeed vSeed\n${f}`,
    at: { color_fragment: `${at.color_fragment} diffuseColor.rgb *= mix(vec3(1.), vGlass > .5 ? vec3(.60) : vec3(.27, .205, .155), max(vWet, 0.)) * (1. + min(vWet, 0.));`, roughnessmap_fragment: `${at.roughnessmap_fragment} roughnessFactor = mix(roughnessFactor, .5, max(vWet, 0.) * (1. - vGlass));`, lights_physical_fragment: 'float dull = mix(1., .3, max(vWet, 0.)); material.specularF90 *= dull; material.specularColor *= dull; material.specularColorBlended *= dull;' } });
  const strips = many(COUNT, wood); strips.m.castShadow = strips.m.receiveShadow = true; scene.add(strips.m);
  const shade = new MeshDepthMaterial(); shade.customProgramCacheKey = () => 'strips-shade'; shade.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${BENT}`).replace('#include <begin_vertex>', '#include <begin_vertex>\nbent(position, vec3(0.)); transformed = bentP;'); }; strips.m.customDepthMaterial = shade;
  // the farthest positions so far: pale faces with a fine outline
  const trace = many(12, new ShaderMaterial({ transparent: true, depthWrite: false, side: DoubleSide, vertexShader: `${BENT} attribute vec4 aAt; varying vec3 vQ; varying float vA, vFace; void main() { bent(position, normal); vQ = aAt.xyz; vFace = abs(normal.x); vA = iForm.w; gl_Position = projectionMatrix * modelViewMatrix * vec4(bentP, 1.); }`,
    fragmentShader: `varying vec3 vQ; varying float vA, vFace; void main() { vec2 d = vec2(${HALF.toFixed(1)} - abs(vQ.y), ${LONG.toFixed(1)} - vQ.x) / max(fwidth(vQ.xy), 1e-4); float e = 1. - smoothstep(.8, 2., min(d.x, d.y)); gl_FragColor = vec4(.86, .74, .57, vA * (vFace > .5 ? .03 + .13 * e : .22)); }` })); trace.m.renderOrder = 1; G.row.g.add(trace.m);

  // ---- clamps, each as wide open as its strip is thick
  const steel = new MeshStandardMaterial({ color: 0x131417, roughness: 0.78, metalness: 0, envMapIntensity: 0.45, side: DoubleSide }), clamps = new Mesh(mergeGeometries(PLACE.flatMap((x, i) => { const { sheet, lip } = clipShapes(THICK[i]), bar = lip.toNonIndexed(); return [sheet.translate(x, 0, 0), ...[-1, 1].map((s) => bar.clone().translate(x + s * (THICK[i] / 2 + 1.85), 0, TOP - 2.2))]; }).map((g) => { g.deleteAttribute('uv'); return g; })), steel); clamps.castShadow = clamps.receiveShadow = true; scene.add(clamps);

  // ---- the squared sheet, the box, light mist: four soft sheets of cloud that drift, no particles
  const grid = { value: 1 }, sheet = new Mesh(new PlaneGeometry(1240, 520), surface(G.sheet.show, true, { color: 0x26272c, roughness: 0.85, metalness: 0 }, squared(wall.mid, wall.span, grid))); sheet.position.set(0, 96, 260); sheet.rotation.x = Math.PI / 2; sheet.receiveShadow = true; sheet.renderOrder = -2; G.sheet.g.add(sheet);
  const MID = -58, glass = clearBox(G.box.show, (g, m, p, order) => { const o = new Mesh(g, m); o.position.set(p[0], p[1] + MID, p[2]); o.renderOrder = order; G.box.g.add(o); }, BOX); glass[0].side = FrontSide; // one layer per pane is enough here and costs half
  const hush = { value: new Vector4() }, head = [0, 0]; // the heading over the picture: right and lower end, height of the picture, in pixels of the canvas. Behind it the edges of the box fade, so that no post runs through the words
  for (const m of glass) { const make = m.onBeforeCompile, key = m.customProgramCacheKey(); m.customProgramCacheKey = () => `${key}-hush`; m.onBeforeCompile = (s, r) => { make(s, r); s.uniforms.uHush = hush; s.fragmentShader = s.fragmentShader.replace('uniform float uShow;', 'uniform float uShow; uniform vec4 uHush;').replace('#include <opaque_fragment>', 'if (uHush.x > 0.) { vec2 q = vec2(gl_FragCoord.x, uHush.z - gl_FragCoord.y) / uHush.xy; diffuseColor.a *= 1. - .94 * (1. - smoothstep(1., 1.16, q.x)) * (1. - smoothstep(.98, 1.5, q.y)); }\n#include <opaque_fragment>'); }; }
  const cloud = (() => { // soft noise that repeats without a seam
    const n = 128, d = new Uint8Array(n * n), hash = (i, j, o) => { const q = Math.sin(i * 127.1 + j * 311.7 + o * 74.7) * 43758.5453; return q - Math.floor(q); };
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let w = 0, a = 0.5, c = 4; for (let o = 0; o < 4; o++) { const x = (i / n) * c, y = (j / n) * c, X = Math.floor(x), Y = Math.floor(y), u = smooth(x - X), q = smooth(y - Y), h = (k, l) => hash((X + k) % c, (Y + l) % c, o); w += a * lerp(lerp(h(0, 0), h(1, 0), u), lerp(h(0, 1), h(1, 1), u), q); a *= 0.5; c *= 2; } d[j * n + i] = 255 * clamp(w); }
    const t = new DataTexture(d, n, n, 1028); t.magFilter = 1006; t.minFilter = 1008; t.wrapS = t.wrapT = 1000; t.generateMipmaps = true; t.needsUpdate = true; return t;
  })();
  const air = { t: { value: cloud }, uA: { value: 0 }, uT: { value: 3 } }, mist = new Mesh(mergeGeometries([62, -62, -112, -172].map((y, i) => { const g = new PlaneGeometry(BOX - 8, BOX - 8); g.rotateX(Math.PI / 2); g.translate(0, y, BOX / 2); g.setAttribute('aN', new BufferAttribute(new Float32Array(4).fill(i), 1)); return g; })), new ShaderMaterial({ transparent: true, depthWrite: false, uniforms: air,
    vertexShader: 'attribute float aN; varying float vN; varying vec2 u; void main() { u = uv; vN = aN; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform sampler2D t; uniform float uA, uT; varying float vN; varying vec2 u;
      void main() { vec2 p = u * .62 + vN * vec2(.37, .61); float w = (mod(vN, 2.) - .5) * 2., a = texture2D(t, p + uT * vec2(.010 * w, -.004)).r, b = texture2D(t, p * 2.1 + uT * vec2(-.014 * w, .007) + a * .16).r, d = smoothstep(.34, .80, a * .62 + b * .40);
        float edge = smoothstep(0., .2, u.x) * smoothstep(1., .8, u.x) * smoothstep(0., .04, u.y) * smoothstep(.96, .5, u.y); gl_FragColor = vec4(mix(vec3(.54, .58, .64), vec3(.93, .96, 1.), u.y), d * edge * uA * (vN < .5 ? .34 : .09)); }` })); mist.renderOrder = 2; G.box.g.add(mist);

  // ---- the ground is darker where the clamps stand on it, and where the box comes down
  const contact = createContact(stage.renderer, { at: [0, MID / 2, 0], size: [900, 620], reach: 18, soft: 14, dark: 0.9, px: quality.shadow > 1500 ? 1024 : 512 }); contact.add(clamps); contact.add(G.box.g, () => G.box.show.value); scene.add(contact.film);

  // ---- lines: straight at each clamp, the circle of the chosen strip, the floor plan, the circles of chosen changes
  const row = lineKit(LONG, TOP), floor = lineKit(LONG, 0), FRONT = -HALF - 0.7;
  const straight = PLACE.map((x) => { const l = row.line(G.row.g, 1, BLUE, 1.4, { opacity: 0.75 }); l.set((u) => [x, FRONT, TOP + 1 + u * (LONG + 9)]); return l; }), own = new Group(), circle = row.reading(own, BLUE, FRONT); scene.add(own);
  const ruled = [...PLAN.ticks.t.map((t) => (u) => [PLAN.x(t), PLAN.y(lerp(...PLAN.ends, u)), 0.5]), ...PLAN.ticks.m.map((m) => (u) => [PLAN.x(lerp(...PLAN.side, u)), PLAN.y(m), 0.5])].map((q) => { const l = floor.line(G.plan.g, 1, PALE, 1.1, { opacity: 0.55 }); l.set(q); return l; });
  const marks = [0, 1].map(() => { const g = new Group(); scene.add(g); return { g, r: floor.reading(g, BLUE, FRONT) }; });
  stage.camera.layers.enable(1);

  // ---- the two views; on a phone the six strips are seen more from the front and the plan more from above
  const mid = PLAN.y(12), VIEW = { six: { target: new Vector3(-19, 0, 137), az: -1.86, el: 0.15, dist: 1570, fov: 12, fit: 1 }, plan: { target: new Vector3(38, mid - 10, 82), az: -1.72, el: 0.52, dist: 3090, fov: 12, fit: 1.5 } };
  const PHONE = { six: { az: -1.73, dist: 1560, target: new Vector3(-8, 0, 128) }, plan: { az: -1.65, el: 0.84, dist: 2830, fit: 1.62, target: new Vector3(36, mid, 40) } };
  const strain = { k: PLACE.map(() => 0), all: false, spread: 0 }, eye = { target: new Vector3(), fov: 12 }; let W = 0, H = 0, over = false;
  const seedOf = (c) => { const b = Number(c.run[1]); return b === 3 ? c.strip + 0.3 : b * 7.3 + c.strip * 1.17; }, SEED = ORDER.map((n) => seedOf(CHANGES[n]));

  const rest = (k, ring) => ({ sweep: ring * smooth((k - 2e-4) / 3e-4), spoke: ring * (k > 1 / 220 ? 1 : 0.5), most: k > 1 / 220 ? 2.9 : (over ? 42 : 75) * k }); // a tight circle is drawn all round, of a wide one only the beginning, clear of the words

  const api = {
    stage,
    /** s: place on the bar of states; leg: the way the strips are on; all: the floor plan instead, `spread` seconds after the strips started to move there; pick: the chosen strip; chosen: chosen changes; arc, ring: how much of their circles is drawn; grow: how far the arc is traced along the chosen strip; dt: s for the mist */
    frame(dt, { s = 0, leg, all = false, spread = 0, pick = 0, chosen = [], arc = 1, grow = 1, ring = 1, air: blow = 0 } = {}) {
      const p = pose(s, leg), away = all ? soft(spread / LIFT) : 0, fly = all ? soft(spread / 1.8) : 0; strain.all = all; strain.spread = spread; strain.chosen = chosen;
      // strips
      if (!all) { p.k.forEach((k, i) => { strain.k[i] = k; strips.put(i, PLACE[i], 0, TOP, 1, k, THICK[i], i + 1.3, p.wet[i]); }); strips.done(6); } else {
        ORDER.forEach((n, j) => {
          const c = CHANGES[n], q = flight(n, spread), e = soft(q.u), x0 = PLACE[c.strip - 1], [x1, y1] = SPOTS[n], held = j < 6 && !q.out;
          strips.put(j, lerp(x0, x1, e), lerp(0, y1, e), lerp(TOP, 0, e) + 58 * Math.sin(Math.PI * e), held ? 1 : clamp(j < 6 ? 1 : q.u / 0.12), held ? p.k[j] * (1 - away) : c.dk * q.bend, j < 6 ? lerp(THICK[j], c.t, e) : c.t, SEED[j], held ? p.wet[j] * (1 - away) : chosen.includes(n) ? 0 : -0.36 * ring); // the others step back a little while some are marked
        }); strips.done(COUNT);
      }
      const sink = all ? soft((spread - GONE - 0.1) / 0.6) : 0; clamps.position.z = -44 * sink; clamps.visible = sink < 1;
      // the farthest positions stay as soon as the strip has left them
      G.row.g.visible = away < 1; if (away < 1) { for (let i = 0; i < 6; i++) [p.left[i], p.right[i]].forEach((k, q) => trace.put(i * 2 + q, PLACE[i], 0, TOP, 1, k, THICK[i], 0, (1 - away) * smooth((Math.abs(tip(k) - tip(p.k[i])) - 3) / 9))); trace.done(); straight.forEach((l) => l.show(1 - away)); }
      // box, mist, sheet
      const down = all ? p.box * (1 - away) : p.box; G.box.show.value = clamp(down * 5); G.box.g.visible = down > 0.002; G.box.g.position.z = 350 * (1 - down); air.uA.value = p.mist * (1 - away); mist.visible = air.uA.value > 0.01; air.uT.value += blow * dt; G.sheet.show.value = 1 - away; G.sheet.g.visible = away < 1; sheet.material.depthWrite = away < 0.1;
      // circles
      const k = strain.k[pick] ?? 0; own.position.x = PLACE[pick] ?? 0; own.visible = !all; if (!all) circle.set(Math.abs(k), 0, { arc, grow, flip: k < 0 ? -1 : 1, ...rest(Math.abs(k), ring) });
      marks.forEach(({ g, r }, i) => { const n = chosen[i]; g.visible = all && n !== undefined; if (!g.visible) return; g.position.set(...SPOTS[n], 0); const c = CHANGES[n], q = flight(n, spread); r.set(c.dk * q.bend, 0, { arc: arc * smooth(q.bend * 3), ...rest(c.dk, ring), ...(chosen.length > 1 && { spoke: 0, most: 70 * c.dk }) }); });
      G.plan.g.visible = fly > 0; if (fly > 0) { const u = smooth((fly - 0.45) / 0.55); ruled.forEach((l) => l.show(u)); }
      // camera and light
      const small = W / H < 1.2, [a, b] = ['six', 'plan'].map((n) => (small ? { ...VIEW[n], ...PHONE[n] } : VIEW[n])); const q = over ? Math.min(1, (H - 170) / (0.7 * H)) : 1, far = b.dist / q, mm = (far * 0.21) / H; // words over the picture: the plan stands below them, 142 px from the top, and leaves 28 px for its numbers
      for (const n of ['az', 'el', 'fit']) eye[n] = lerp(a[n], b[n], fly); eye.dist = Math.exp(lerp(Math.log(a.dist), Math.log(far), fly)); eye.target.lerpVectors(a.target, V.copy(b.target).setZ(b.target.z + (over ? 57 * mm - 53 : small ? 0 : -40) / Math.cos(b.el)), fly);
      const u = stage.user; u.az = clamp(u.az, all ? -1.1 : -0.95, all ? 1.1 : 1.35); u.el = clamp(u.el, 0.02 - eye.el, 1.2 - eye.el);
      pool.mid.value.set(eye.target.x, eye.target.y, 0.6e6 * fly); pool.span.value.set(lerp(520, 760, fly), lerp(420, 760, fly), 1e6); light(V.set(eye.target.x, eye.target.y, lerp(80, 40, fly)), lerp(245, SPAN, fly), eye.az + u.az - HOME); stage.look(eye, dt); { const r = stage.renderer.getPixelRatio(); hush.value.set(head[0] * r, head[1] * r, H * r, 0); } scene.updateMatrixWorld(); contact.update(); stage.render();
    },
    /** words: they stand over the picture; [x, y]: right and lower end of the heading there, px */
    resize(w, h, words, [x, y] = [0, 0]) { W = w; H = h; over = words; head[0] = words ? x : 0; head[1] = words ? y : 0; const n = w < 520 ? 0.72 : 1; for (const m of [...row.lines, ...floor.lines]) m.linewidth = m.userData.w * n; },
    project(p) { const q = V.set(...p).project(stage.camera); return [(q.x + 1) * 0.5 * W, (1 - q.y) * 0.5 * H]; },
    /** a point on the front edge of a strip: u = 0 at its foot, 1 at the free end; `past` mm beyond it */
    point(i, u, past = 0) { const { all, spread } = strain, c = CHANGES[i], k = all ? c.dk * flight(i, spread).bend : strain.k[i], a = k * LONG * u, [x, y, z] = all ? [...SPOTS[i], 0] : [PLACE[i], 0, TOP]; return [x - tip(k, LONG * u) - Math.sin(a) * past, y - HALF, z + (Math.abs(k) < 1e-7 ? LONG * u : Math.sin(a) / k) + Math.cos(a) * past]; },
    /** where the radius of a strip is written: next to its circle, just beyond the free end. -> place, shift of the label in % of its size */
    beside(i, other) { const { all, spread } = strain, k = all ? CHANGES[i].dk * flight(i, spread).bend : strain.k[i], q = api.point(i, 1 + 14 / LONG), a = k * (LONG + 14), side = k < 0 !== Boolean(other) ? -1 : 1, x = side * Math.cos(a), z = side * Math.sin(a); return [[q[0] + x * 5, q[1], q[2] + z * 5], -50 + 50 * x, -50 - 50 * z]; },
    /** the strip closest to a place on the picture, or null; reach in px */
    nearest(px, py, reach) { let best = null, least = reach; const n = strain.all ? COUNT : 6; for (let i = 0; i < n; i++) for (let q = 0; q <= 8; q++) { const w = api.point(i, q / 8); w[1] += HALF; const [x, y] = api.project(w), d = Math.hypot(x - px, y - py); if (d < least) { least = d; best = i; } } return best; },
    async warm() { Object.values(G).forEach((q) => { q.g.visible = true; }); mist.visible = own.visible = true; marks.forEach((q) => { q.g.visible = true; }); await stage.prepare([[scene], ...contact.looks]); },
    dispose() { cloud.dispose(); body.dispose(); wood.dispose(); shade.dispose(); trace.m.material.dispose(); [...row.lines, ...floor.lines].forEach((m) => m.dispose()); contact.dispose(); stage.dispose(); },
  };
  return api;
}
