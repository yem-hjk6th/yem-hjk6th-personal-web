// The wood-bending experiment in 3D: a humidity chamber with its control loop, six strips that bend while they dry in front of a webcam,
// and the held-out strip with a model's prediction in the same clamp. Units: mm, z up, bench at z = 0, the webcam looks along +y.
import { AmbientLight, BoxGeometry, BufferAttribute, BufferGeometry, Camera, CanvasTexture, CatmullRomCurve3, CylinderGeometry, DataTexture, DoubleSide, DynamicDrawUsage, Group, HalfFloatType, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, Scene, ShaderMaterial, TubeGeometry, Vector3, WebGLRenderTarget } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { openStage } from '../printcell/stage.js';
import { rest } from '../slices.js';
import { createContact } from '../printcell/contact.js';
import { clamp, lerp, smooth } from '../printcell/pack.js';
import { bend, centre, curvature, FREE, GLASS, HELD, HOURS, LEAN, MEASURED, TOP, WIDE, WOOD, X } from './data.js';
import { clearBox, clipShapes, lineKit, lit, MAPLE, sideLight, squared, surface } from './parts.js';

const HOME = -1.2, BLUE = 0xa3c8ff, GOLD = 0xf2c14e, CUBE = 304, HALF = CUBE / 2;
const INSIDE = [[-80, -60], [-80, 60], [0, -60], [0, 60], [80, -60], [80, 60]]; // places of the six strips in the chamber
const TANKS = [[116, -118], [-116, 118]], PROBES = [[-143, -112, 66], [143, 70, 70]]; // mist makers and sensors
const HERE = [30, 0], MORE = 0.8; // clamp of the held-out strip and of its prediction, which is a little wider: its edge lies over that of the wood

export async function createWoodScene(canvas, quality) {
  const stage = await openStage(canvas, quality), { scene } = stage; scene.traverse((o) => { if (o instanceof AmbientLight) o.intensity = 0.12; });
  const G = Object.fromEntries(['box', 'elec', 'tanks', 'six', 'pair', 'cam', 'sheet'].map((k) => [k, { show: { value: 1 }, g: new Group() }])); Object.values(G).forEach((q) => scene.add(q.g));

  // ---- materials: chamber, boards, webcam and sheet fade in and out, the strips stay solid; the wood is a pattern that runs through all faces
  const skin = (group, props, patch) => surface(G[group].show, group !== 'six' && group !== 'pair', props, patch);
  const wood = (group, seed) => skin(group, { ...MAPLE.props }, { ...MAPLE.patch, uniforms: { uSeed: { value: seed } }, f: `uniform float uSeed; ${MAPLE.patch.f}` });
  const pool = { mid: { value: new Vector3(0, 0, 0) }, span: { value: new Vector3(520, 420, 1e6) }, wall: { value: new Vector3(620, 1e6, 420) }, wallMid: { value: new Vector3(0, 0, 90) } };

  const add = (group, g, m, p = [0, 0, 0], shadow = true) => { const o = new Mesh(g, m); o.position.set(...p); o.castShadow = shadow; o.receiveShadow = true; G[group].g.add(o); return o; };
  const box = (x, y, z, r = 0) => (r ? new RoundedBoxGeometry(x, y, z, 2, r) : new BoxGeometry(x, y, z)), rod = (r, h, n = 28, r2 = r) => { const g = new CylinderGeometry(r2, r, h, n); g.rotateX(Math.PI / 2); return g; }; // rods stand along z

  const bench = new Mesh(new BoxGeometry(3200, 2600, 12), lit(new MeshStandardMaterial({ color: 0x141518, roughness: 0.62, metalness: 0.05 }), pool)); bench.position.z = -6; bench.receiveShadow = true; scene.add(bench);

  await rest();
  // ---- strips: 49 sections along the length, two layers; bent on the processor, so that length and radius stay exact
  const N = 49, SIDES = [ // [thickness, width, normal along thickness, normal along width, glass?] pairs of corners: one flat face each
    [[WOOD, -1], [WOOD, 1], 1, 0, 0], [[-GLASS, 1], [-GLASS, -1], -1, 0, 1], [[0, -1], [WOOD, -1], 0, -1, 0], [[WOOD, 1], [0, 1], 0, 1, 0], [[-GLASS, -1], [0, -1], 0, -1, 2], [[0, 1], [-GLASS, 1], 0, 1, 2]];
  function strip(material, parent, more = 0) { // more: mm wider on each side, and as much thinner that the layers do not meet
    const V = SIDES.length * 2 * N + 8, g = new BufferGeometry(), pos = new Float32Array(V * 3), nor = new Float32Array(V * 3), at = new Float32Array(V * 4), idx = [], w = WIDE / 2 + more, slim = (d) => (more ? 0.12 + d * 0.95 : d), S = Array.from({ length: N }, (_, i) => (i === 0 ? -HELD : (FREE * (i - 1)) / (N - 2)));
    SIDES.forEach(([a, b, , , gl], q) => { for (let i = 0; i < N; i++) [a, b].forEach((c, j) => { const v = q * 2 * N + i * 2 + j; at.set([S[i], c[1] * w, c[0], gl], v * 4); if (i < N - 1 && !j) idx.push(v, v + 2, v + 1, v + 1, v + 2, v + 3); }); });
    const T = SIDES.length * 2 * N; [[0, -1, 0], [WOOD, -1, 0], [WOOD, 1, 0], [0, 1, 0], [-GLASS, -1, 2], [0, -1, 2], [0, 1, 2], [-GLASS, 1, 2]].forEach(([d, y, gl], i) => at.set([FREE, y * w, d, gl], (T + i) * 4)); for (const o of [T, T + 4]) idx.push(o, o + 2, o + 1, o, o + 3, o + 2);
    g.setIndex(idx); g.setAttribute('position', new BufferAttribute(pos, 3).setUsage(DynamicDrawUsage)); g.setAttribute('normal', new BufferAttribute(nor, 3).setUsage(DynamicDrawUsage)); g.setAttribute('aAt', new BufferAttribute(at, 4));
    const m = new Mesh(g, material); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; parent.add(m); let was = NaN, tilt = NaN;
    return { mesh: m, set(k, a0) {
      if (k === was && a0 === tilt) return; was = k; tilt = a0;
      const P = S.map((s) => { const [x, z, a] = bend(s, k, a0); return [x, z, Math.cos(a), Math.sin(a)]; }); // normal to the wood side: (-cos a, -sin a); along the strip: (-sin a, cos a)
      SIDES.forEach(([a, b, nd, ny], q) => { for (let i = 0; i < N; i++) { const [x, z, c, s] = P[i]; [a, b].forEach((e, j) => { const v = (q * 2 * N + i * 2 + j) * 3, d = slim(e[0]); pos[v] = x - c * d; pos[v + 1] = e[1] * w; pos[v + 2] = z - s * d; nor[v] = -c * nd; nor[v + 1] = ny; nor[v + 2] = -s * nd; }); } });
      const [x, z, c, s] = P[N - 1]; for (let i = 0; i < 8; i++) { const d = slim(at[(T + i) * 4 + 2]), v = (T + i) * 3; pos[v] = x - c * d; pos[v + 1] = at[(T + i) * 4 + 1]; pos[v + 2] = z - s * d; nor[v] = -s; nor[v + 1] = 0; nor[v + 2] = c; }
      g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true;
    } };
  }
  const { sheet: clipG, lip: lipG } = clipShapes();
  function clip(group, parent) {
    const m = skins[`clip-${group}`] ??= skin(group, { color: 0x131417, roughness: 0.78, metalness: 0, envMapIntensity: 0.45, side: DoubleSide }); const o = new Group(); o.position.x = -WOOD / 2; const a = new Mesh(clipG, m); o.add(a);
    for (const s of [-1, 1]) { const c = new Mesh(lipG, m); c.position.set(s * (WOOD / 2 + 1.85), 0, TOP - 2.2); o.add(c); } o.traverse((q) => { q.castShadow = q.receiveShadow = true; }); parent.add(o);
  }
  const skins = {};

  const { lines, line, reading } = lineKit();

  const six = X.map((_, i) => { const g = new Group(); G.six.g.add(g); clip('six', g); const b = new Group(); b.position.z = TOP; g.add(b); const s = strip(wood('six', i + 1.3), b), r = reading(g, BLUE, -WIDE / 2 - 0.7); return { g, s, r, k: 0 }; });
  const held = (() => { const g = new Group(); g.position.set(...HERE, 0); G.pair.g.add(g); clip('pair', g); const b = new Group(); b.position.z = TOP; g.add(b); const s = strip(wood('pair', 9.1), b); s.set(1 / MEASURED, 0.01); return { g, b, s, r: reading(g, BLUE, -WIDE / 2 - MORE - 0.5), k: 1 / MEASURED }; })();
  const guess = (() => { const { g, b } = held, y = -WIDE / 2 - MORE - 0.4, m = new MeshPhysicalMaterial({ color: GOLD, roughness: 0.3, metalness: 0, transparent: true, opacity: 0.5, emissive: GOLD, emissiveIntensity: 0.16 }); return { g, m, s: strip(m, b, MORE), r: reading(g, GOLD, y), y, curl: line(g, 96, GOLD, 2.6, { dash: 5 }), k: 0, on: 0, off: 0, tight: 0 }; })(); guess.s.mesh.castShadow = false; // same start, same tangent. curl: a prediction that would close to a ring, only as a dashed line

  await rest();
  // ---- chamber: clear panels, milky joints, sensors, mist makers, wires, boards
  clearBox(G.box.show, (g, m, p, order) => { add('box', g, m, p, false).renderOrder = order; }, CUBE);

  const dark = skin('elec', { color: 0x2c4a55, roughness: 0.5, metalness: 0.1 }), chip = skin('elec', { color: 0x17191d, roughness: 0.4, metalness: 0.1 }), steel = skin('elec', { color: 0xb4b9c2, roughness: 0.32, metalness: 0.85 }), cube = skin('elec', { color: 0x4a6b86, roughness: 0.45, metalness: 0.05 });
  const white = skin('box', { color: 0xdfe2e6, roughness: 0.55, metalness: 0 }), slot = skin('box', { color: 0x30343b, roughness: 0.8 });
  for (const [x, y, z] of PROBES) { // DHT22: a white grille on a small dark board, taped to the wall
    const s = Math.sign(-x), o = new Group(); o.position.set(x, y, z); G.box.g.add(o); const part = (g, m, p) => { const q = new Mesh(g, m); q.position.set(...p); q.castShadow = q.receiveShadow = true; o.add(q); }; part(box(7.5, 15.5, 25, 1), white, [s * 3, 0, 0]); part(box(1.6, 17, 34), slot, [-s * 1.4, 0, -3]); for (let i = 0; i < 4; i++) for (let j = 0; j < 6; j++) part(box(0.8, 2.3, 2.3), slot, [s * 6.75, -4.8 + i * 3.2, -8.5 + j * 3.4]);
  }
  const tankM = skin('tanks', { color: 0x8b9099, roughness: 0.42, metalness: 0.05 }), ringM = skin('tanks', { color: 0xd8dce2, roughness: 0.25, metalness: 0.7 }), discM = skin('tanks', { color: 0x1a1c20, roughness: 0.5 });
  for (const [x, y] of TANKS) { add('tanks', rod(23, 52, 48), tankM, [x, y, 26]); add('tanks', rod(24.4, 7, 48), tankM, [x, y, 53]); add('tanks', rod(10.5, 2.4, 36), ringM, [x, y, 57.4]); add('tanks', rod(6.6, 0.8, 30), discM, [x, y, 58.8]); }

  await rest(); const E = [258, -62]; // boards on the bench, right of the box
  const board = (x, y, turn) => { const o = new Group(); o.position.set(x, y, 0); o.rotation.z = turn; G.elec.g.add(o); const part = (g, m, p) => { const q = new Mesh(g, m); q.position.set(...p); q.castShadow = q.receiveShadow = true; o.add(q); return q; }; part(box(68.6, 53.4, 1.6, 0.6), dark, [0, 0, 6]); part(box(14, 12, 10.5, 0.6), steel, [-31, 14, 12]); part(box(13.5, 9, 10.5, 1), chip, [-29.5, -17, 12]); part(box(35, 9.5, 4), chip, [10, -12, 8.8]); part(box(38, 2.6, 8.5), chip, [6, 24.8, 11]); part(box(28, 2.6, 8.5), chip, [14, -24.8, 11]); part(box(6.5, 6.5, 2), chip, [-6, 6, 7.6]); for (const [a, b] of [[-30, 23], [31, 23], [31, -23], [-30, -23]]) part(rod(1.6, 5, 12), steel, [a, b, 2.5]); return o; };
  board(E[0], E[1], 0); board(E[0] + 18, E[1] + 78, 0.06);
  const relay = new Group(); relay.position.set(E[0] - 62, E[1] - 58, 0); G.elec.g.add(relay); const rp = (g, m, p) => { const q = new Mesh(g, m); q.position.set(...p); q.castShadow = q.receiveShadow = true; relay.add(q); return q; }; rp(box(50, 38, 1.6, 0.6), dark, [0, 0, 5]); for (const y of [-9, 9]) { rp(box(19, 15, 15.5, 0.8), cube, [4, y, 13.5]); rp(box(9, 14, 10), chip, [-18, y, 10.8]); }
  const ledM = skin('elec', { color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0 }); for (const y of [-9, 9]) { const q = new Mesh(new BoxGeometry(2.4, 1.6, 1.4), ledM); q.position.set(20, y, 6.6); relay.add(q); }
  // display: what the two sensors read
  const oled = document.createElement('canvas'); oled.width = 256; oled.height = 128; const og = oled.getContext('2d'), oT = new CanvasTexture(oled); const face = new Group(); face.position.set(E[0] + 84, E[1] - 48, 24); face.rotation.set(-0.42, 0, 0.16); G.elec.g.add(face);
  { const q = new Mesh(box(46, 3, 38, 0.8), dark); q.castShadow = true; face.add(q); const p = new Mesh(new PlaneGeometry(39, 19.5), new ShaderMaterial({ transparent: true, uniforms: { t: { value: oT }, uShow: G.elec.show }, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'uniform sampler2D t; uniform float uShow; varying vec2 u; void main(){ gl_FragColor = vec4(texture2D(t, u).rgb * 1.15 + .012, uShow); }' })); p.renderOrder = -1; p.position.set(0, -1.75, 2); p.rotation.x = Math.PI / 2; face.add(p); const l = new Mesh(box(30, 26, 1.4), dark); l.position.set(0, 12, -17); face.add(l); }
  function screen(a, b, on) { og.fillStyle = '#02050a'; og.fillRect(0, 0, 256, 128); og.fillStyle = '#a3c8ff'; og.font = '600 27px "Archivo Variable", Arial, sans-serif'; og.fillText(`RH1 ${a.toFixed(1)}%`, 10, 32); og.fillText(`RH2 ${b.toFixed(1)}%`, 10, 66); og.fillText(`Avg ${((a + b) / 2).toFixed(1)}%`, 10, 100); og.fillStyle = on ? '#ffffff' : '#46566e'; og.fillRect(214, 12, 30, 104); og.fillStyle = '#02050a'; og.font = '700 17px Arial'; og.save(); og.translate(235, 100); og.rotate(-Math.PI / 2); og.fillText(on ? 'MIST ON' : 'mist off', 0, 0); og.restore(); oT.needsUpdate = true; }
  await rest();
  // wires; a spot of light runs along them when a reading or a switching signal passes
  const wire = (group, pts, r, color, key) => { const c = new CatmullRomCurve3(pts.map((p) => new Vector3(...p)), false, 'catmullrom', 0.35), g = new TubeGeometry(c, 90, r, 7), u = { value: -1 }; const m = skin(group, { color, roughness: 0.55, metalness: 0 }, { key: 'wire', uniforms: { uAt: u }, v: 'varying float vU;', vb: 'vU = uv.x;', f: 'varying float vU; uniform float uAt;', at: { emissivemap_fragment: 'totalEmissiveRadiance += vec3(1.) * exp(-pow((vU - uAt) / .035, 2.)) * 3. * step(0., uAt);' } }); add(group, g, m); return { u, key }; };
  const R = HALF + 3, wires = [
    ...[0, 1, 2].map((i) => wire('elec', [[E[0] + 2 + i * 5, E[1] + 24, 15], [E[0] - 10 + i * 4, E[1] + 32, 50 + i * 4], [R + 26 + i * 3, -96 + i * 3, 168], [R + 5 + i * 1.5, -140, 262 - i * 3], [R - 6, -HALF - 4 - i * 2.4, 283 - i * 3.2], [30, -HALF - 4 - i * 2.2, 268 - i * 4], [-96, -HALF - 4 - i * 2, 288 - i * 3.4], [-HALF + 13 + i * 2, -HALF - 1, 302], [-HALF + 7, -HALF + 13 + i * 2, 284], [-HALF + 6, -124 + i * 3, 190], [-HALF + 7, -115 + i * 3, 86]], 1.15, [0xc9cdd4, 0x7a808a, 0x4c5159][i], 'sense')),
    ...[0, 1].map((i) => wire('elec', [[E[0] + 16 + i * 5, E[1] + 24, 15], [E[0] + 6 + i * 5, E[1] + 46, 58], [R + 34, 34 + i * 4, 150], [R + 7, 62 + i * 4, 284], [HALF - 1, 66 + i * 4, 302.5], [HALF - 8, 68 + i * 4, 280], [HALF - 7, 68 + i * 4, 88]], 1.15, [0xc9cdd4, 0x5c626c][i], 'sense')),
    ...[0, 1].map((i) => wire('elec', [[E[0] - 10 + i * 5, E[1] - 24, 14], [E[0] - 16 + i * 5, E[1] - 42, 36], [E[0] - 34 + i * 4, E[1] - 56, 34], [E[0] - 44, E[1] - 62 + i * 6, 12]], 1.15, [0xc9cdd4, 0x5c626c][i], 'switch')),
    ...[0, 1, 2, 3].map((i) => wire('elec', [[E[0] + 40 + i * 2.6, E[1] + 54, 15], [E[0] + 48 + i * 2.6, E[1] + 38, 40], [E[0] + 78 + i * 2.6, E[1] - 4, 30], [E[0] + 80 + i * 2.6, E[1] - 38, 12]], 0.8, [0xc9cdd4, 0x7a808a, 0x4c5159, 0x9aa0aa][i], 'show')),
    wire('elec', [[E[0] - 82, E[1] - 67, 12], [E[0] - 100, E[1] - 66, 20], [R + 4, -122, 14], [HALF - 12, -120, 5], [TANKS[0][0] + 22, TANKS[0][1], 14]], 1.5, 0x9aa0aa, 'power'),
    wire('elec', [[E[0] - 82, E[1] - 49, 12], [E[0] - 98, E[1] - 46, 22], [R + 8, -60, 8], [R + 10, 60, 4], [R + 4, HALF + 8, 4], [0, HALF + 10, 4], [-108, HALF + 6, 6], [TANKS[1][0], TANKS[1][1] + 22, 14]], 1.5, 0x9aa0aa, 'power'),
  ];

  await rest();
  // mist: torn sprites that leave the two discs, rise, turn slowly with the air in the box and thin out
  const FOG = quality.shadow > 1500 ? 560 : 320, fog = Array.from({ length: FOG }, () => ({ a: 9, life: 1, p: new Vector3(0, 0, -99), v: new Vector3() })), fogG = new InstancedBufferGeometry(), quad = new PlaneGeometry(1, 1); fogG.index = quad.index; fogG.setAttribute('position', quad.attributes.position); fogG.setAttribute('uv', quad.attributes.uv);
  const fA = new InstancedBufferAttribute(new Float32Array(FOG * 4), 4).setUsage(DynamicDrawUsage), fB = new InstancedBufferAttribute(new Float32Array(FOG * 3), 3).setUsage(DynamicDrawUsage); fogG.setAttribute('aP', fA); fogG.setAttribute('aQ', fB);
  const puff = (() => { // four different wisps on one sheet
    const n = 96, N2 = n * 2, d = new Uint8Array(N2 * N2), hash = (i, j, o) => { const q = Math.sin(i * 127.1 + j * 311.7 + o * 74.7) * 43758.5453; return q - Math.floor(q); }, noise = (x, y, o0) => { let v = 0, a = 0.5; for (let o = 0; o < 5; o++) { const X0 = Math.floor(x), Y0 = Math.floor(y), fx = x - X0, fy = y - Y0, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy), k = o + o0 * 9; v += a * lerp(lerp(hash(X0, Y0, k), hash(X0 + 1, Y0, k), sx), lerp(hash(X0, Y0 + 1, k), hash(X0 + 1, Y0 + 1, k), sx), sy); a *= 0.5; x *= 2.07; y *= 2.07; } return v; };
    for (let q = 0; q < 4; q++) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = ((i + 0.5) / n) * 2 - 1, y = ((j + 0.5) / n) * 2 - 1, wx = noise(x * 1.3 + 7, y * 1.3 + 2, q + 5) - 0.5, wy = noise(x * 1.3 + 1, y * 1.3 + 8, q + 6) - 0.5, r = Math.hypot(x + wx * 0.5, y + wy * 0.5), edge = smooth((1 - Math.hypot(x, y)) * 4); d[(j + (q >> 1) * n) * N2 + i + (q & 1) * n] = 255 * clamp(edge * Math.pow(Math.max(0, 1 - r * r), 1.3) * smooth((noise(x * 2.1 + wx * 3 + 9, y * 2.1 + wy * 3 + 3, q) - 0.26) / 0.42)); }
    const t = new DataTexture(d, N2, N2, 1028); t.magFilter = 1006; t.minFilter = 1008; t.generateMipmaps = true; t.needsUpdate = true; return t; })();
  const fogM = new ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: puff }, uShow: G.box.show }, vertexShader: 'attribute vec4 aP; attribute vec3 aQ; varying vec2 u; varying float vA, vZ; void main(){ u = (uv + vec2(mod(aQ.z, 2.), floor(aQ.z / 2.))) * .5; vA = aQ.y; vZ = aP.z; float c = cos(aQ.x), s = sin(aQ.x); vec4 q = modelViewMatrix * vec4(aP.xyz, 1.); q.xy += mat2(c, s, -s, c) * position.xy * aP.w; gl_Position = projectionMatrix * q; }', fragmentShader: 'uniform sampler2D t; uniform float uShow; varying vec2 u; varying float vA, vZ; void main(){ float a = texture2D(t, u).r * vA * uShow; gl_FragColor = vec4(mix(vec3(.54, .58, .64), vec3(.93, .96, 1.), smoothstep(10., 210., vZ)), a); }' });
  const mist = new Mesh(fogG, fogM); mist.frustumCulled = false; mist.renderOrder = 2; G.box.g.add(mist); let spawn = 0, seed = 1, free = 0; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  function breathe(dt, on) {
    spawn += dt * on * FOG * 0.2;
    for (; spawn >= 1; spawn -= 1) { const f = fog[free], [x, y] = TANKS[free % 2], q = rnd() * 6.283; free = (free + 1) % FOG; if (f.a < f.life) continue; f.a = 0; f.life = 4.6 + rnd() * 4; f.p.set(x + Math.cos(q) * 5, y + Math.sin(q) * 5, 58); f.v.set((rnd() - 0.5) * 26 - Math.sign(x) * 12, (rnd() - 0.5) * 26 - Math.sign(y) * 12, 70 + rnd() * 75); f.r = q; f.w = (rnd() - 0.5) * 0.5; f.n = Math.floor(rnd() * 4); f.s = 0.75 + rnd() * 0.6; f.z = 24 + rnd() * 150; }
    fog.forEach((f, i) => {
      f.a += dt; const u = f.a / f.life; if (u >= 1) { fA.setXYZW(i, 0, 0, -999, 0); fB.setXYZ(i, 0, 0, 0); return; }
      const late = smooth(f.a / 2.2), rr = Math.hypot(f.p.x, f.p.y) + 1, turn = 24 * late, pull = (44 - rr) * 0.24 * late, tx = (-f.p.y / rr) * turn + (f.p.x / rr) * pull + Math.sin(f.p.y * 0.035 + f.r * 3 + f.a * 0.9) * 13, ty = (f.p.x / rr) * turn + (f.p.y / rr) * pull + Math.cos(f.p.x * 0.035 + f.r * 5 + f.a * 0.8) * 13, tz = (f.z - f.p.z) * 0.32 * late + Math.sin(f.a * 0.7 + f.r) * 6, k = Math.min(1, dt * 1.15);
      f.v.x += (tx - f.v.x) * k; f.v.y += (ty - f.v.y) * k; f.v.z += (tz - f.v.z) * k; f.p.addScaledVector(f.v, dt); const size = (12 + 98 * Math.pow(u, 0.6)) * f.s, lim = HALF - 4 - size * 0.38; f.p.x = clamp(f.p.x, -lim, lim); f.p.y = clamp(f.p.y, -lim, lim); f.p.z = clamp(f.p.z, 4 + size * 0.3, CUBE - 4 - size * 0.38);
      fA.setXYZW(i, f.p.x, f.p.y, f.p.z, size); fB.setXYZ(i, f.r + f.w * f.a, 0.36 * smooth(u * 10) * Math.pow(1 - u, 1.1), f.n);
    }); fA.needsUpdate = fB.needsUpdate = true;
  }

  await rest();
  // ---- webcam on its stand, its computer, the squared sheet behind the strips
  const camD = skin('cam', { color: 0x2a2d33, roughness: 0.42, metalness: 0.25 }), camG = skin('cam', { color: 0x0a1424, roughness: 0.08, metalness: 0.2 }), camS = skin('cam', { color: 0x9da3ad, roughness: 0.35, metalness: 0.7 }), CAM = [0, -650, 128];
  add('cam', box(74, 26, 28, 9), camD, CAM); { const c = new CylinderGeometry(9.5, 10.5, 6, 36), l = new CylinderGeometry(6.6, 6.6, 1.4, 30), a = new CylinderGeometry(3, 3, 1, 18); add('cam', c, camD, [CAM[0], CAM[1] + 14.5, CAM[2]]); add('cam', l, camG, [CAM[0], CAM[1] + 18, CAM[2]]); add('cam', a, camS, [CAM[0] + 25, CAM[1] + 13.2, CAM[2]]); }
  add('cam', rod(4, 96, 20), camS, [CAM[0], CAM[1], 66]); for (let i = 0; i < 3; i++) { const a = (i / 3) * 6.283 + 0.5, g = new CatmullRomCurve3([new Vector3(CAM[0], CAM[1], 30), new Vector3(CAM[0] + Math.cos(a) * 22, CAM[1] + Math.sin(a) * 22, 14), new Vector3(CAM[0] + Math.cos(a) * 44, CAM[1] + Math.sin(a) * 44, 3)]); add('cam', new TubeGeometry(g, 16, 3, 8), camD); }
  { const o = new Group(); o.position.set(118, -655, 0); o.rotation.z = -0.25; G.cam.g.add(o); const part = (g, m, p) => { const q = new Mesh(g, m); q.position.set(...p); q.castShadow = q.receiveShadow = true; o.add(q); }; part(box(85, 56, 1.6, 0.6), camD, [0, 0, 6]); part(box(15, 15, 2.4), camS, [-10, 2, 8]); for (const y of [-19, 0, 19]) part(box(17, 13.5, 15), camS, [35, y, 14.5]); part(box(51, 5, 8.5), camD, [-9, 24.5, 11]); part(box(10, 12, 2), camS, [12, 4, 8]); }
  add('cam', new TubeGeometry(new CatmullRomCurve3([[CAM[0], CAM[1] - 13, CAM[2]], [CAM[0] + 4, CAM[1] - 52, 92], [CAM[0] + 52, CAM[1] - 58, 8], [96, -640, 4], [150, -640, 14]].map((p) => new Vector3(...p))), 60, 1.8, 8), camD);
  const FRAME = [-321, 372, 6, 396]; // what the picture covers at the strips
  const sight = (() => { const v = [], y = -WIDE / 2, [a, b, c, d] = FRAME, q = [[a, y, c], [b, y, c], [b, y, d], [a, y, d]], o = [CAM[0], CAM[1] + 19, CAM[2]]; q.forEach((p, i) => v.push(...o, ...p, ...q[(i + 1) % 4])); const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(v), 3)); g.setAttribute('aF', new BufferAttribute(new Float32Array(q.flatMap(() => [1, 0, 0])), 1));
    const m = new ShaderMaterial({ transparent: true, depthWrite: false, side: DoubleSide, blending: 2, uniforms: { uA: { value: 0 } }, vertexShader: 'attribute float aF; varying float vF; void main(){ vF = aF; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'uniform float uA; varying float vF; void main(){ gl_FragColor = vec4(vec3(.366, .578, 1.) * mix(.035, .20, vF * vF) * uA, 1.); }' }), mesh = new Mesh(g, m); mesh.renderOrder = 6; mesh.frustumCulled = false; mesh.layers.set(1); scene.add(mesh);
    const edge = line(scene, 4, BLUE, 1.4, { opacity: 0.8 }); edge.set((u) => { const i = Math.round(u * 4) % 4; return q[i]; }); const rays = q.map((p) => { const l = line(scene, 1, BLUE, 1, { opacity: 0.45 }); l.set((u) => p.map((e, j) => lerp(o[j], e, u))); return l; });
    return { set(a, f) { m.uniforms.uA.value = a; mesh.visible = a > 0.01; edge.show(f); rays.forEach((l) => l.show(a)); } }; })();
  const uGrid = { value: 1 }, sheet = add('sheet', new PlaneGeometry(1240, 470), skin('sheet', { color: 0x26272c, roughness: 0.85, metalness: 0 }, squared(pool.wallMid, pool.wall, uGrid)), [-90, 120, 236], false); sheet.rotation.x = Math.PI / 2;

  G.cam.g.traverse((o) => o.layers.set(1)); stage.camera.layers.enable(1);
  Object.values(G).forEach((q) => { q.cast = []; q.mats = new Set(); q.g.traverse((o) => { if (o.material?.userData.fade) { o.renderOrder = o === sheet ? -2 : -1; q.mats.add(o.material); } if (o.castShadow) q.cast.push(o); }); q.dark = q.solid = true; });

  await rest();
  // ---- the webcam's picture in a corner of the stage: the scene from its place, the edges found in it (gradient, thinned) and the fitted circles
  const eye = (() => {
    const cam = new PerspectiveCamera(), at = [CAM[0], CAM[1] + 19, CAM[2]], far = -WIDE / 2 - at[1], n = 20, [a, b, c, d] = FRAME; cam.position.set(...at); cam.up.set(0, 0, 1); cam.lookAt(at[0], 0, at[2]); cam.updateMatrixWorld(); cam.projectionMatrix.makePerspective(((a - at[0]) * n) / far, ((b - at[0]) * n) / far, ((d - at[2]) * n) / far, ((c - at[2]) * n) / far, n, 3000); cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    const rt = new WebGLRenderTarget(320, 180, { type: HalfFloatType, samples: 4 }), U = { t: { value: rt.texture }, uPx: { value: new Vector3(1 / 320, 1 / 180, 0) }, uA: { value: 0 }, uSize: { value: new Vector3(200, 112, 8) }, uFrame: { value: FRAME.slice() }, uC: { value: Array.from({ length: 6 }, () => new Vector3()) }, uE: { value: Array.from({ length: 6 }, () => new Vector3()) }, uFit: { value: 0 } };
    const m = new ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: U, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: `uniform sampler2D t; uniform float uA, uFit, uFrame[4]; uniform vec3 uSize, uPx, uC[6], uE[6]; varying vec2 u;
      float lum(vec2 p){ vec3 c = texture2D(t, p).rgb; return pow(clamp(dot(c, vec3(.3, .59, .11)) * 1.25, 0., 1.), .4545); }
      vec2 grad(vec2 p, vec2 e){ float a = lum(p + e * vec2(-1., -1.)), b = lum(p + e * vec2(0., -1.)), c = lum(p + e * vec2(1., -1.)), d = lum(p + e * vec2(-1., 0.)), f = lum(p + e * vec2(1., 0.)), g = lum(p + e * vec2(-1., 1.)), h = lum(p + e * vec2(0., 1.)), i = lum(p + e * vec2(1., 1.)); return vec2(c + 2. * f + i - a - 2. * d - g, g + 2. * h + i - a - 2. * b - c); }
      void main(){
        vec2 q = abs(u - .5) * uSize.xy - uSize.xy * .5 + uSize.z; float round_ = length(max(q, 0.)) - uSize.z; if (round_ > 0.) discard;
        vec2 e = uPx.xy, g = grad(u, e); float s = length(g), k = 0.; if (s > .16) { vec2 n = g / s * e; float side = max(length(grad(u + n, e)), length(grad(u - n, e))); k = smoothstep(-.10, .06, s - side) * smoothstep(.16, .42, s); }
        vec3 c = vec3(lum(u) * .34) + vec3(.92) * k * .8; vec2 p = vec2(mix(uFrame[0], uFrame[1], u.x), mix(uFrame[2], uFrame[3], u.y)); float px = (uFrame[1] - uFrame[0]) / uSize.x;
        for (int i = 0; i < 6; i++) { vec2 v = p - uC[i].xy; float r = uC[i].z, off = abs(length(v) - r) / px, a = atan(v.y, v.x), on = step(uE[i].x, a) * step(a, uE[i].y); float w = max(on * (1. - smoothstep(.7, 1.6, off)), (1. - on) * .55 * (1. - smoothstep(.2, 1., off)) * step(.45, fract(a * r / 16.)) * step(0., a)); c = mix(c, vec3(.64, .785, 1.), w * uFit * step(1., r)); }
        gl_FragColor = vec4(c, uA); }` }), quad = new Mesh(new PlaneGeometry(2, 2), m), own = new Scene(), flat = new Camera(); quad.frustumCulled = false; own.add(quad);
    return { rect: null, U, fit([, , w, h]) { const q = Math.min(2, stage.renderer.getPixelRatio()), a = Math.max(16, Math.round(w * q)), b = Math.max(9, Math.round(h * q)); rt.setSize(a, b); U.uPx.value.set(1 / a, 1 / b, 0); }, draw(alpha, fit) {
      if (!this.rect || alpha < 0.01) return; const { renderer: r } = stage, [x, y, w, h] = this.rect, [W, H] = stage.size; U.uA.value = alpha; U.uFit.value = fit; U.uSize.value.set(w, h, 8);
      six.forEach((q, i) => { const k = q.k, [cx, cz] = centre(Math.max(Math.abs(k), 1e-5) * (k < 0 ? -1 : 1), LEAN[i]); U.uC.value[i].set(q.g.position.x + cx, TOP + cz, k > 4e-4 ? 1 / k : 0); U.uE.value[i].set(LEAN[i], LEAN[i] + k * FREE, 0); });
      uGrid.value = 0; r.shadowMap.autoUpdate = false; r.setRenderTarget(rt); r.render(scene, cam); r.setRenderTarget(null); r.shadowMap.autoUpdate = true; uGrid.value = 1;
      r.autoClear = false; r.setViewport(x, H - y - h, w, h); r.render(own, flat); r.setViewport(0, 0, W, H); r.autoClear = true;
    }, looks: [[scene, scene, null, { eye: cam, to: rt }], [own, own, null, { eye: flat }]], dispose() { rt.dispose(); m.dispose(); quad.geometry.dispose(); } };
  })();

  // ---- a detail in a corner of the stage while the bending starts: the maple and the glass fibre of the last strip, seen close to its edge
  const lens = (() => {
    const cam = new PerspectiveCamera(22, 4 / 3, 4, 1500), rt = new WebGLRenderTarget(16, 16, { type: HalfFloatType, samples: 4 }), U = { t: { value: rt.texture }, uA: { value: 0 }, uSize: { value: new Vector3(200, 150, 8) } }, to = new Vector3(), from = new Vector3(Math.cos(0.2) * Math.cos(-1.98), Math.cos(0.2) * Math.sin(-1.98), Math.sin(0.2)).multiplyScalar(74); cam.up.set(0, 0, 1);
    const m = new ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: U, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: `uniform sampler2D t; uniform float uA; uniform vec3 uSize; varying vec2 u;
      void main(){ vec2 q = abs(u - .5) * uSize.xy - uSize.xy * .5 + uSize.z; if (length(max(q, 0.)) > uSize.z) discard; gl_FragColor = vec4(texture2D(t, u).rgb, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor.a = uA; }` }), quad = new Mesh(new PlaneGeometry(2, 2), m), own = new Scene(), flat = new Camera(); quad.frustumCulled = false; own.add(quad);
    return { rect: null, spot: () => api.edge(5, 97, 2.4), fit([, , w, h]) { const q = Math.min(2, stage.renderer.getPixelRatio()); rt.setSize(Math.max(16, Math.round(w * q)), Math.max(16, Math.round(h * q))); cam.aspect = w / h; cam.updateProjectionMatrix(); }, draw(alpha) {
      if (!this.rect || alpha < 0.01) return; const { renderer: r } = stage, [x, y, w, h] = this.rect, [W, H] = stage.size; U.uA.value = alpha; U.uSize.value.set(w, h, 8); to.set(...this.spot()); cam.position.copy(to).add(from); cam.lookAt(to); cam.updateMatrixWorld();
      uGrid.value = 0; r.shadowMap.autoUpdate = false; r.setRenderTarget(rt); r.render(scene, cam); r.setRenderTarget(null); r.shadowMap.autoUpdate = true; uGrid.value = 1;
      r.autoClear = false; r.setViewport(x, H - y - h, w, h); r.render(own, flat); r.setViewport(0, 0, W, H); r.autoClear = true;
    }, project(p) { const v = new Vector3(...p).project(cam), [x, y, w, h] = this.rect; return [x + (v.x + 1) * 0.5 * w, y + (1 - v.y) * 0.5 * h]; }, looks: [[own, own, null, { eye: flat }]], dispose() { rt.dispose(); m.dispose(); quad.geometry.dispose(); } };
  })();

  // ---- the ground is darker where clamps, tanks and boards stand on it
  const contact = createContact(stage.renderer, { at: [40, -200, 0], size: [1400, 1300], reach: 18, soft: 16, dark: 0.9, px: quality.shadow > 1500 ? 1024 : 512 }); for (const q of Object.values(G)) if (q !== G.sheet) contact.add(q.g, () => q.show.value); scene.add(contact.film);

  // ---- lights that keep their place relative to the viewer
  const light = sideLight(stage);

  const VIEW = {
    chamber: { target: new Vector3(46, 0, 150), az: -1.93, el: 0.25, dist: 1080, reach: 440, span: [540, 420] },
    wide: { target: new Vector3(-10, -230, 100), az: -2.3, el: 0.4, dist: 1500, reach: 620, span: [620, 760] },
    close: { target: new Vector3(-14, 0, 98), az: -1.86, el: 0.15, dist: 830, reach: 420, span: [500, 330] },
    front: { target: new Vector3(-120, 0, 130), az: -1.76, el: 0.14, dist: 1130, reach: 520, span: [620, 330] },
    prediction: { target: new Vector3(-49, 0, 93), az: -1.72, el: 0.08, dist: 421, reach: 230, span: [330, 300] }, // from the side: the two edges lie in one plane
  };
  const PHONE = { chamber: { target: new Vector3(64, 0, 120), dist: 930 }, wide: { target: new Vector3(0, -240, 90), dist: 1180 }, close: { target: new Vector3(-22, 0, 106), dist: 830 }, front: { target: new Vector3(-62, 0, 126), dist: 1010 }, prediction: { target: new Vector3(-13, 0, 87), dist: 286 } }; // portrait pictures: closer
  const S = { step: 'chamber', hours: 0, out: 0, pull: 0, pair: 0, told: 0, rh: 89.2, read: 89.2, wet: 0, on: true, model: 112, ring: 0, room: 0 }, cur = { target: VIEW.chamber.target.clone(), az: VIEW.chamber.az, el: VIEW.chamber.el, dist: VIEW.chamber.dist, fov: 30, fit: 1.35 }, from = { target: new Vector3(), az: 0, el: 0, dist: 0 }, V1 = { target: new Vector3() };
  let fly = 1, pace = 1, clock = 0, sway = 0, tick = 0, shown = '', signal = { sense: -1, switch: -1, power: -1 }; const near = (v, to, k) => { const n = v + (to - v) * k; return Math.abs(n - to) < 1e-4 ? to : n; }, move = (v, to, d) => v + clamp(to - v, -d, d);

  const turnIn = () => smooth((S.hours - 0.15) / 1.05); // share of the way from the webcam's side to the front of the strips
  function look() { // the view of the current step; while the strips bend it glides from beside the webcam to the front, then back for the circles
    const small = stage.camera.aspect < 1, pick = (n) => (small ? { ...VIEW[n], ...PHONE[n] } : VIEW[n]), P = pick(S.step !== 'bending' ? S.step : S.direct ? 'front' : 'wide'); V1.target.copy(P.target); for (const k of ['az', 'el', 'dist', 'reach']) V1[k] = P[k]; V1.span = P.span; if (S.step !== 'bending' || S.direct) { if (stage.size[1] < 500 && !small && S.step === 'chamber') { V1.dist *= 1.09; V1.target.z += 14; } return V1; }
    for (const [q, u] of [[pick('close'), turnIn()], [pick('front'), smooth((S.hours - 2.5) / 0.8)]]) { for (const k of ['az', 'el', 'dist', 'reach']) V1[k] = lerp(V1[k], q[k], u); V1.target.lerp(q.target, u); V1.span = V1.span.map((a, i) => lerp(a, q.span[i], u)); } return V1;
  }
  const api = {
    stage, S, views: [VIEW, PHONE],
    get flying() { return fly < 1; },
    go(step, seconds = 1.8, direct = false) { const u = stage.user; S.step = step; S.direct = direct; const v = look(); /* direct: the bending is seen from the front at once, not past the webcam first */ from.target.copy(cur.target); from.dist = cur.dist / u.zoom; from.el = cur.el + u.el; from.az = cur.az + u.az; from.az = v.az + Math.atan2(Math.sin(from.az - v.az), Math.cos(from.az - v.az)); u.az = u.el = u.vaz = u.vel = 0; u.zoom = 1; fly = 0; pace = 1 / Math.max(0.01, seconds + Math.abs(from.az - v.az) * 0.3); },
    humidity(dt) { // illustrative, but by the rule in the text: a reading below 90% starts the mist, one of 90% or more stops it. The mist needs some seconds to spread and to fade, so the curve swings about the limit
      tick += dt; S.room += dt; if (tick > 1) { tick = 0; S.read = Math.round(S.rh * 10) / 10; S.on = S.read < 90; signal.sense = 0; } S.wet = move(S.wet, S.on ? 1 : 0, dt / 5); S.rh += dt * lerp(-0.42, 0.44, S.wet); return S;
    },
    mist() { for (let i = 0; i < 100; i++) breathe(0.05, 1); }, // the chamber is full of it when the tour comes back
    strip: (i) => six[i],
    edge(i, s, d) { const [x, z, a] = bend(s, six[i].k, LEAN[i]), g = six[i].g.position; return [g.x + x - Math.cos(a) * d, g.y - WIDE / 2, TOP + z - Math.sin(a) * d]; }, // on the edge that faces the webcam, d mm from the glass fibre
    frame(dt, { moving = true, drift = 1, instant = false } = {}) {
      clock += dt; const k = (r) => (instant ? 1 : 1 - Math.exp(-dt * r)), stepIs = (n) => S.step === n, d = instant ? 9 : dt;
      S.out = move(S.out, stepIs('chamber') ? 0 : 1, d / 1.4); const lid = smooth((S.out - 0.1) / 0.55), row = smooth((S.out - 0.34) / 0.66); S.pair = stepIs('prediction') ? 1 : 0; // the held-out strip is none of the six: mount.js dissolves from one picture to the other
      G.box.show.value = 1 - smooth((S.out - 0.14) / 0.42); G.elec.show.value = 1 - smooth(S.out / 0.3); G.tanks.show.value = 1 - smooth(S.out / 0.3); G.box.g.position.z = lid * 240; G.six.show.value = 1 - S.pair; G.pair.show.value = S.pair; G.sheet.show.value = smooth((S.out - 0.45) / 0.5);
      if (stepIs('bending')) S.turned = S.direct ? 1 : turnIn(); const bendU = S.turned ?? 0; S.camOn = near(S.camOn ?? 0, stepIs('bending') ? 1 : 0, k(4)); G.cam.show.value = S.camOn * smooth((S.out - 0.4) / 0.4) * (1 - smooth((bendU - 0.45) / 0.35)); Object.values(G).forEach((q) => { q.g.visible = q.show.value > 0.004; const dark = q.show.value > 0.4; if (dark !== q.dark) { q.dark = dark; q.cast.forEach((o) => { o.castShadow = dark; }); } const solid = q.show.value > 0.85; if (solid !== q.solid) { q.solid = solid; q.mats.forEach((m) => { m.depthWrite = solid; }); } });
      // strips
      S.row = row; const t = S.hours * row, late = stepIs('bending') ? smooth((S.hours - 0.25) / 0.3) : 0, all = stepIs('bending') ? smooth(S.direct ? (S.hours - 2.2) / 1.2 : (S.hours - 3.0) / 0.6) : 0; S.arc = near(S.arc ?? 0, late, k(5)); S.ring = near(S.ring, stepIs('bending') ? clamp(0.10 * late + 0.9 * all) : 0, k(4));
      six.forEach((q, i) => { q.k = curvature(i, t); q.g.position.set(lerp(INSIDE[i][0], X[i], row), lerp(INSIDE[i][1], 0, row), 0); q.s.set(q.k, LEAN[i]); q.r.set(q.k, LEAN[i], { arc: S.arc, sweep: S.ring, spoke: all * S.arc }); });
      S.told = S.pair ? Math.min(1, S.told + d / 0.8) : 0; if (S.pair) { // the measured strip stands bent; the prediction starts straight and bends as far as the model says
        held.r.set(held.k, 0.01, { sweep: 0.8, spoke: 1 }); const want = S.model ? 1 / S.model : 0, rolls = api.rolls; guess.on = near(guess.on, S.model && !rolls ? 1 : 0, k(rolls ? 9 : 6)); guess.off = near(guess.off, rolls ? 1 : 0, k(rolls ? 5 : 9)); if (rolls) guess.tight = want; if (S.model && !rolls) guess.k += (want - guess.k) * k(5); else if (guess.on < 0.02) guess.k = 0;
        guess.s.set(guess.k, 0.01); guess.m.opacity = 0.5 * guess.on; guess.s.mesh.visible = guess.on > 0.02; guess.r.set(guess.k, 0.01, { arc: guess.on, sweep: 0.8 * smooth((S.told - 0.5) / 0.5) * clamp(guess.k * 900 - 0.6), spoke: guess.on * smooth((S.told - 0.6) / 0.4) });
        guess.curl.show(guess.off); if (guess.off > 0.01) { const l = FREE * smooth(guess.off / 0.9); guess.curl.set((u) => { const [x, z] = bend(u * l, guess.tight, 0.01); return [x, guess.y, TOP + z]; }); }
      }
      // chamber loop
      const live = stepIs('chamber') ? 1 : 0; if (moving || instant) { for (const n of ['sense', 'switch', 'power']) if (signal[n] >= 0) { signal[n] += dt * (n === 'sense' ? 1.7 : n === 'switch' ? 4 : 2); if (signal[n] > 1.1) { signal[n] = -1; if (n === 'sense') signal.switch = 0; else if (n === 'switch' && S.on) signal.power = 0; } } breathe(Math.min(dt, 0.05), S.on ? live : 0); }
      wires.forEach((w) => { w.u.value = w.key === 'sense' ? (signal.sense < 0 ? -1 : 1 - signal.sense) : signal[w.key] ?? -1; }); ledM.emissiveIntensity = S.on ? 3 : 0.05; const a = S.read - 0.7, b = S.read + 0.7, txt = `${a.toFixed(1)}${b.toFixed(1)}${S.on}`; if (txt !== shown && G.elec.g.visible) { shown = txt; screen(a, b, S.on); }
      const open = smooth((S.out - 0.75) / 0.25) * smooth((fly - 0.55) / 0.45); sight.set(G.cam.show.value * open, stepIs('bending') ? open * (0.35 + 0.65 * (1 - bendU)) : 0);
      // camera and light
      const v1 = look(); fly = instant ? 1 : Math.min(1, fly + dt * pace); const e = fly * fly * fly * (fly * (6 * fly - 15) + 10); for (const q of ['az', 'el', 'dist']) cur[q] = lerp(fly < 1 ? from[q] : v1[q], v1[q], e); if (fly >= 1) cur.target.copy(v1.target); else cur.target.lerpVectors(from.target, v1.target, e);
      const kk = k(3.5); cur.reach = near(cur.reach ?? v1.reach, v1.reach, kk); pool.mid.value.lerp(V.set(v1.target.x, Math.min(0, v1.target.y), 0), kk); pool.span.value.x = near(pool.span.value.x, v1.span[0], kk); pool.span.value.y = near(pool.span.value.y, v1.span[1], kk); pool.wallMid.value.x = pool.mid.value.x; pool.wall.value.x = pool.span.value.x * 1.02;
      sway += ((fly < 1 || stepIs('bending') ? 0 : drift) - sway) * (1 - Math.exp(-dt * 1.5)); const v = { ...cur, az: cur.az + Math.sin(clock * 0.3) * (S.pair ? 0.04 : 0.13) * sway }, turn = v.az + stage.user.az - HOME;
      light(V.set(cur.target.x, Math.max(-120, cur.target.y), 60), cur.reach, turn); stage.look(v, dt); scene.updateMatrixWorld(); contact.update(); stage.render(); S.eye = near(S.eye ?? 0, stepIs('bending') && S.out > 0.95 ? smooth((S.hours - 0.3) / 0.25) : 0, k(6)); eye.draw(S.eye, smooth((S.hours - 0.2) / 0.4));
      S.lens = near(S.lens ?? 0, stepIs('bending') && S.pair < 0.05 && S.out > (S.direct ? 0.6 : 0.88) && S.hours < (S.direct ? 1.9 : stage.camera.aspect < 1 ? 0.65 : 0.85) ? 1 : 0, k(5)); lens.draw(S.lens);
    },
    tip(i) { const [x, z] = bend(FREE, six[i].k, LEAN[i]), g = six[i].g.position; return [g.x + x, g.y - WIDE / 2, TOP + z]; },
    beside: (x, z) => [HERE[0] + x, HERE[1] - WIDE / 2, z], // a place in the plane of the front edges; x: mm from the clamp
    get rolls() { return Boolean(S.model) && FREE / S.model > Math.PI; }, // the strip would close to a ring
    fresh() { guess.k = guess.on = guess.off = S.told = 0; }, // the prediction starts again from the straight strip
    set inset(r) { eye.rect = r; if (r) eye.fit(r); }, // place of the webcam's picture on the stage, css px: [x, y, w, h]
    lens, set detail(r) { lens.rect = r; if (r) lens.fit(r); },
    thin(small) { lines.forEach((m) => { m.linewidth = m.userData.w * (small ? 0.68 : 1); }); },
    project(p) { const v = new Vector3(...p).project(stage.camera), [W, H] = stage.size; return [(v.x + 1) * 0.5 * W, (1 - v.y) * 0.5 * H]; },
    warm: () => stage.prepare([[scene], ...contact.looks, ...eye.looks, ...lens.looks]),
    dispose() { oT.dispose(); puff.dispose(); lines.forEach((m) => m.dispose()); eye.dispose(); lens.dispose(); contact.dispose(); stage.dispose(); },
  };
  const V = new Vector3(); screen(S.read - 0.7, S.read + 0.7, true); for (let i = 0; i < 240; i++) { if (i % 60 === 0) await rest(); breathe(1 / 40, i < 170 ? 1 : 0.6); }
  return api;
}
export { HOURS };
