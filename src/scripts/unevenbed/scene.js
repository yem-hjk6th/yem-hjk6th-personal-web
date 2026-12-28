// The measured bed as a landscape: its heights are drawn many times larger than they are (uN), every touched place carries a pin, the nozzle and its path
// float over it at the same scale. The nozzle itself is drawn at its own size. Units: mm, z up; z = 0 is a gap of 1.1 mm under the flat path.
import { BufferAttribute, BufferGeometry, CylinderGeometry, DirectionalLight, DoubleSide, Group, InstancedMesh, LatheGeometry, Matrix4, Mesh, MeshBasicMaterial, MeshDepthMaterial, MeshStandardMaterial, PlaneGeometry, RGBADepthPacking, ShaderMaterial, SphereGeometry, Vector2, Vector3 } from 'three';
import { openStage } from '../printcell/stage.js';
import { clamp, lerp, smooth } from '../printcell/pack.js';
import { CORNERS, known, LOW, MORE, onPath, outline, PATH, PINS, REACH, RISE, SETTLE, shape, SIZE, TOUCH, TOUCHES, touching } from './course.js';

const HERE = 11 /* the pin under the nozzle in the first picture */, BLUE = 0xa3c8ff, GOLD = 0xf2c14e, STEM = 21, CELLS = 176; // mm: length of a pin; squares along the plate
const VIEW = { // az, el: from where; dist: how far; the names are the steps
  bed: { target: new Vector3(0, 0, 14), az: 1.12, el: 0.52, dist: 1230, fov: 26, fit: 1.5, phone: { el: 0.74, dist: 1500, fit: 1.06, target: new Vector3(0, 0, 0) } },
  touch: { target: new Vector3(0, 0, 18), az: 1.12, el: 0.56, dist: 1290, fov: 26, fit: 1.5, phone: { el: 0.78, dist: 1500, fit: 1.06, target: new Vector3(0, 0, 4) } },
  flat: { target: new Vector3(62, -11, 108), az: 1.02, el: 0.27, dist: 1200, fov: 26, fit: 1.5, phone: { el: 0.34, dist: 1240, fit: 1.0, target: new Vector3(50, 0, 80) } },
  follow: { target: new Vector3(62, -11, 108), az: 1.02, el: 0.27, dist: 1200, fov: 26, fit: 1.5, phone: { el: 0.34, dist: 1240, fit: 1.0, target: new Vector3(50, 0, 80) } },
};
const RAKE = { turn: 2.5, el: 0.3 }; // the main light comes in low from the side, so that small slopes show; turn: against the direction of the view

export async function createBedScene(canvas, quality) {
  const stage = await openStage(canvas, quality), { scene, renderer, camera } = stage, V = new Vector3(), W = new Vector3(), M = new Matrix4();
  const [key, rim] = [true, false].map((k) => scene.children.find((l) => l.isDirectionalLight && l.castShadow === k)); key.intensity = 6; rim.intensity = 1.1; scene.environmentIntensity = 0.5; key.shadow.normalBias = 1.6; key.shadow.radius = 6;
  const fill = new DirectionalLight(0xdfe8fa, 0.9); scene.add(fill, fill.target); // from the viewer's side, for the walls of the plate and the nozzle
  const U = { touch: { value: TOUCH.map((p, i) => new Vector3(p.x, p.y, TOUCHES.down[i] - RISE[0])) }, t: { value: 99 }, n: { value: 150 }, lines: { value: 1 }, s: { value: 0 }, bend: { value: 0 }, show: { value: 0 }, frame: { value: new Vector2(1, 1) } };
  const patch = (m, name, vert, { normal = '', body = '', frag = '', more = [] } = {}) => { m.customProgramCacheKey = () => `bed-${name}`; m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uTouch: U.touch, uT: U.t, uN: U.n, uFrame: U.frame, uLines: U.lines, uS: U.s, uBend: U.bend, uShow: U.show }); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${vert}`).replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${normal}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${body}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${frag}`); for (const [at, code] of more) s.fragmentShader = s.fragmentShader.replace(`#include <${at}>`, `#include <${at}>\n${code}`);
  }; return m; };

  // ---- the ground: one grid, its height and slope per corner; walls on the four sides that run down into the dark
  let relief; const ground = (() => {
    const n = CELLS + 1, pos = [], b = [], g = [], inn = [], wall = [], idx = [], X = (i) => (i / CELLS - 0.5) * SIZE[0], Y = (j) => (j / CELLS - 0.5) * SIZE[1], to = (i) => clamp(i, 0, CELLS);
    let H = new Float32Array(n * n), out = new Float32Array(n * n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { H[j * n + i] = shape(X(i), Y(j)); [out[j * n + i]] = outline(X(i), Y(j)); }
    for (let k = 0; k < 160; k++) { const N = H.slice(); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const c = j * n + i; if (out[c] > 0) N[c] += 0.9 * smooth(out[c] / 30) * ((H[j * n + to(i - 1)] + H[j * n + to(i + 1)] + H[to(j - 1) * n + i] + H[to(j + 1) * n + i]) / 4 - H[c]); } H = N; } relief = H; // beyond the measured part the ground runs out without creases
    const add = (i, j, side, nx, ny) => { const c = j * n + i, dx = SIZE[0] / CELLS, dy = SIZE[1] / CELLS; pos.push(X(i), Y(j), 0); b.push(H[c]); inn.push(1 - smooth((out[c] - 2) / 22)); wall.push(side); if (side) g.push(nx, ny); else g.push((H[j * n + to(i + 1)] - H[j * n + to(i - 1)]) / ((to(i + 1) - to(i - 1)) * dx), (H[to(j + 1) * n + i] - H[to(j - 1) * n + i]) / ((to(j + 1) - to(j - 1)) * dy)); };
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) add(i, j, 0);
    for (let j = 0; j < CELLS; j++) for (let i = 0; i < CELLS; i++) { const c = j * n + i; idx.push(c, c + 1, c + n, c + n, c + 1, c + n + 1); }
    for (const [f, nx, ny] of [[(i) => [i, 0], 0, -1], [(i) => [CELLS, i], 1, 0], [(i) => [CELLS - i, CELLS], 0, 1], [(i) => [0, CELLS - i], -1, 0]]) { const o = pos.length / 3; for (let i = 0; i < n; i++) { add(...f(i), 1, nx, ny); add(...f(i), 2, nx, ny); } for (let i = 0; i < CELLS; i++) { const c = o + i * 2; idx.push(c, c + 1, c + 2, c + 2, c + 1, c + 3); } }
    const q = new BufferGeometry(), put = (k, v, s) => q.setAttribute(k, new BufferAttribute(new Float32Array(v), s)); put('position', pos, 3); put('normal', pos.map((_, i) => (i % 3 === 2 ? 1 : 0)), 3); put('aB', b, 1); put('aG', g, 2); put('aIn', inn, 1); put('aWall', wall, 1); q.setIndex(idx); return q;
  })();
  const KNOWN = `uniform vec3 uTouch[${TOUCH.length}]; uniform float uT, uN; float soft(float q, out float d) { q = clamp(q, 0., 1.); d = 6. * q * (1. - q); return q * q * (3. - 2. * q); }
    float known(vec2 at, out vec2 g) { float p = 1.; g = vec2(0.); if (uT > 90.) return 1.; for (int i = 0; i < ${TOUCH.length}; i++) { float t = uT - uTouch[i].z; if (t <= 0.) break; vec2 v = at - uTouch[i].xy; float d = max(length(v), 1e-3), da, ds, r = ${RISE[0].toFixed(3)} + ${RISE[1].toFixed(4)} * d, a = 1. - soft((d - ${REACH[0].toFixed(1)}) / ${(REACH[1] - REACH[0]).toFixed(1)}, da), s = soft(t / r, ds);
        float dk = -da / ${(REACH[1] - REACH[0]).toFixed(1)} * s - a * ds * step(t, r) * t * ${RISE[1].toFixed(4)} / (r * r); g = g * (1. - a * s) + p * dk * v / d; p *= 1. - a * s; } float o, end = 1. - soft((uT - ${SETTLE[0].toFixed(3)}) / ${SETTLE[1].toFixed(2)}, o); g *= end; return 1. - p * end; }`;
  const FORM = `attribute float aB, aIn, aWall; attribute vec2 aG; varying float vB, vIn, vK, vDown, vSide; varying vec3 vP; ${KNOWN}
    void form(out vec3 p, out vec3 n) { vec2 g; vK = known(position.xy, g); float z = uN * aB * vK; vB = aB; vIn = aIn; vDown = aWall > 1.5 ? 1. : 0.; vSide = aWall > .5 ? 1. : 0.;
      p = vec3(position.xy, aWall > 1.5 ? z - 78. : z); n = aWall > .5 ? vec3(aG, 0.) : normalize(vec3(-uN * (vK * aG + aB * g), 1.)); vP = p; }`;
  const LINES = `uniform float uLines; uniform vec2 uFrame; varying float vB, vIn, vK, vDown, vSide; varying vec3 vP;
    float level(float step, float px) { float f = (vB - ${LOW.toFixed(4)}) / step, w = max(fwidth(f), 1e-5); return (1. - smoothstep(px - .7, px + .7, abs(fract(f - .5) - .5) / w)) * (1. - smoothstep(.18, .5, w)); }`;
  const plate = new Mesh(ground, patch(new MeshStandardMaterial({ color: 0x303238, roughness: 0.56, metalness: 0.25 }), 'ground', FORM, {
    normal: 'vec3 bedP, bedN; form(bedP, bedN); objectNormal = bedN;', body: 'transformed = bedP;', frag: LINES,
    more: [['emissivemap_fragment', 'float up = 1. - step(.5, vSide); totalEmissiveRadiance += vec3(.366, .578, 1.) * (.34 * level(.05, .55) + .5 * level(.2, .9)) * vIn * vK * uLines * up;'], ['opaque_fragment', 'gl_FragColor.rgb *= mix(1., 2.4 * pow(1. - vDown, 2.2), step(.5, vSide)) * mix(.3, 1., smoothstep(440., 170., length(vP.xy))); { vec2 q = gl_FragCoord.xy / uFrame; q = min(q, 1. - q); gl_FragColor.rgb *= smoothstep(.015, .15, q.x) * smoothstep(.02, .24, q.y); }']],
  }));
  plate.receiveShadow = plate.castShadow = true; plate.frustumCulled = false; scene.add(plate);
  const cast = new MeshDepthMaterial({ depthPacking: RGBADepthPacking }); cast.customProgramCacheKey = () => 'bed-cast'; cast.onBeforeCompile = (s) => { Object.assign(s.uniforms, { uTouch: U.touch, uT: U.t, uN: U.n }); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${FORM}`).replace('#include <begin_vertex>', '#include <begin_vertex>\nvec3 bedN; form(transformed, bedN);'); }; plate.customDepthMaterial = cast;

  // ---- pins: the head stands the same length over every measured height. Small dots: places touched on earlier days
  const blue = new MeshStandardMaterial({ color: BLUE, roughness: 0.34, metalness: 0.05, emissive: BLUE, emissiveIntensity: 0.16 }), heads = new InstancedMesh(new SphereGeometry(4.6, 20, 14), blue, PINS.length), stems = new InstancedMesh(new CylinderGeometry(0.85, 0.85, 1, 8).rotateX(Math.PI / 2).translate(0, 0, 0.5), blue, PINS.length), dots = new InstancedMesh(new SphereGeometry(2, 10, 8), blue, MORE.length);
  for (const m of [heads, stems, dots]) { m.frustumCulled = false; m.castShadow = m !== dots; scene.add(m); }
  const set = (m, i, x, y, z, a, c = a) => { m.setMatrixAt(i, M.makeScale(Math.max(a, 1e-4), Math.max(a, 1e-4), Math.max(c, 1e-4)).setPosition(x, y, z)); };
  const pinZ = PINS.map((p) => p.z), grown = PINS.map(() => 1), base = PINS.map((p) => shape(p.x, p.y)), low = MORE.map((p) => shape(p.x, p.y));
  let marked = -1, glow = 0; const lamp = new Mesh(new SphereGeometry(6.4, 24, 16), new MeshBasicMaterial({ color: 0xdfeaff })); lamp.visible = false; scene.add(lamp);
  function pins(show, now, touch, least = 0) {
    const n = U.n.value; PINS.forEach((p, i) => {
      let a = show, z = p.z; if (touch >= 0) { const k = i ? now - TOUCHES.down[i] : now > TOUCHES.at[30] ? now - TOUCHES.down[30] : now - TOUCHES.down[0]; if (i >= least || (!i && now > TOUCHES.at[30])) a *= smooth((k - 0.08) / 0.25); if (!i && now <= TOUCHES.down[30]) { z = TOUCH[0].z; if (now > TOUCHES.at[30]) a = show * (1 - smooth((now - TOUCHES.at[30]) / 0.12)); } }
      grown[i] = a; pinZ[i] = z; const foot = Math.min(z, base[i]) * n - 3, top = z * n + STEM * a; set(heads, i, p.x, p.y, top, a); set(stems, i, p.x, p.y, foot, a, Math.max(0.01, top - foot));
    }); MORE.forEach((p, i) => set(dots, i, p.x, p.y, low[i] * n * (touch >= 0 ? known(p.x, p.y, now) : 1) + 0.6, show * (touch >= 0 ? smooth(now / 0.6) : 1)));
    for (const m of [heads, stems, dots]) { m.instanceMatrix.needsUpdate = true; m.visible = show > 0.004; }
  }

  // ---- the end of the extruder, at its own size (outline from the model of the print head); it fades into the dark above the heater
  const tool = new Group(), far = { value: 1 }, steel = (p) => { const m = new MeshStandardMaterial({ side: DoubleSide, ...p }); m.customProgramCacheKey = () => 'bed-tool'; m.onBeforeCompile = (s) => { s.uniforms.uAlpha = far; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vH;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvH = position.z;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vH; uniform float uAlpha;').replace('#include <opaque_fragment>', '#include <opaque_fragment>\n{ vec3 e = normalize(normal); float k = pow(1. - abs(dot(e, normalize(vViewPosition))), 2.4); gl_FragColor.rgb += k * (vec3(.95, .97, 1.) * 1.5 * smoothstep(-.1, .75, e.x) + vec3(.6, .72, 1.) * .5 * smoothstep(.1, .8, -e.x)); } gl_FragColor.rgb *= smoothstep(176., 62., vH); gl_FragColor.a = uAlpha * smoothstep(178., 120., vH);'); }; m.transparent = true; return m; };
  const turned = (p, m, n = 56) => { const g = new LatheGeometry(p.map(([r, z]) => new Vector2(r, z)), n); g.rotateX(Math.PI / 2); const o = new Mesh(g, m); o.frustumCulled = false; tool.add(o); return o; };
  const bright = steel({ color: 0xd2d5db, roughness: 0.3, metalness: 0.5, envMapIntensity: 4 }), sleeve = steel({ color: 0xb0b3ba, roughness: 0.34, metalness: 0.5, envMapIntensity: 4 });
  turned([[0.01, 3], [1.5, 3], [1.5, 0.15], [1.7, 0], [2.9, 0], [3.3, 0.35], [5.6, 3.9], [8.2, 7.9], [9.9, 10.5], [10.3, 11.3], [10.3, 12.4]], bright); { const hex = new Mesh(new CylinderGeometry(13.2, 13.2, 5.2, 6).rotateX(Math.PI / 2).translate(0, 0, 14.8).toNonIndexed(), bright); hex.geometry.computeVertexNormals(); tool.add(hex); }
  turned([[8, 17.4], [15.5, 17.4], [15.5, 18.4], [21.4, 18.4], [22, 19], [22, 27.4], [23.2, 27.9], [23.2, 30.1], [22, 30.6], [22, 111.2], [23.2, 111.7], [23.2, 113.9], [22, 114.4], [22, 121.4], [21.4, 122], [13.2, 122], [13.2, 180]], sleeve); scene.add(tool);
  const hush = new Mesh(new CylinderGeometry(19, 4, 40, 24).rotateX(Math.PI / 2).translate(0, 0, 21), new MeshBasicMaterial({ colorWrite: false, depthWrite: false })); hush.castShadow = true; tool.add(hush); // only the lower end throws a shadow: in this low light the one of the whole head would lie across the bed

  // ---- the sheet of paper, its free end lifted a little by the hand that pulls it
  const sheet = new PlaneGeometry(118, 78, 36, 6); { const p = sheet.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), u = clamp((x + 12) / 71); p.setZ(i, 1.2 + 19 * u * u); p.setX(i, x + 27 - 3 * u * u); } sheet.computeVertexNormals(); }
  const paper = new Mesh(sheet, new MeshStandardMaterial({ color: 0xf5f1e8, roughness: 0.92, metalness: 0, side: DoubleSide, transparent: true })); paper.castShadow = paper.receiveShadow = true; paper.frustumCulled = false; scene.add(paper);
  const lift = (x, y) => { const n = CELLS + 1, a = clamp((x / SIZE[0] + 0.5) * CELLS, 0, CELLS - 1e-3), b = clamp((y / SIZE[1] + 0.5) * CELLS, 0, CELLS - 1e-3), i = Math.floor(a), j = Math.floor(b), u = a - i, v = b - j, c = j * n + i; return (relief[c] * (1 - u) + relief[c + 1] * u) * (1 - v) + (relief[c + n] * (1 - u) + relief[c + n + 1] * u) * v; };
  let now = 99; const floor = (x, y) => lift(x, y) * U.n.value * (now > 90 ? 1 : known(x, y, now)); // the ground as it is drawn at this moment
  const still = Float32Array.from(sheet.attributes.position.array), YAW = [Math.cos(0.72), Math.sin(0.72)];
  function lay(x, y, pull, a, up = 0) { // the sheet lies on the ground as it is drawn; between two touches it is lifted
    paper.visible = a > 0.01; paper.material.opacity = a; if (!paper.visible) return; const p = sheet.attributes.position; for (let i = 0; i < p.count; i++) { const u = still[3 * i] + pull, v = still[3 * i + 1], px = x + YAW[0] * u - YAW[1] * v, py = y + YAW[1] * u + YAW[0] * v; p.setXYZ(i, px, py, floor(px, py) + still[3 * i + 2] + up); } p.needsUpdate = true; sheet.computeVertexNormals();
  }

  // ---- the path of the nozzle as a gold line, and the light between nozzle and bed
  const side = PATH.map((p, i) => { const a = PATH[Math.max(0, i - 1)], b = PATH[Math.min(PATH.length - 1, i + 1)], n = (q, r) => { const l = Math.hypot(r.x - q.x, r.y - q.y) || 1; return [-(r.y - q.y) / l, (r.x - q.x) / l]; }, u = i ? n(a, p) : n(p, b), v = i < PATH.length - 1 ? n(p, b) : n(a, p), m = [u[0] + v[0], u[1] + v[1]], k = 2 / Math.max(0.5, m[0] ** 2 + m[1] ** 2); return [m[0] * k, m[1] * k]; });
  const RING = 10, tube = new BufferGeometry(); {
    const c = [], h = [], o = [], idx = []; PATH.forEach((p, i) => { for (let j = 0; j < RING; j++) { const a = (j / RING) * 2 * Math.PI; c.push(p.x, p.y, 0); h.push(p.flat, p.bed, p.s); o.push(side[i][0] * Math.cos(a), side[i][1] * Math.cos(a), Math.sin(a)); if (i) { const A = (i - 1) * RING + j, B = (i - 1) * RING + ((j + 1) % RING); idx.push(A, A + RING, B, B, A + RING, B + RING); } } });
    tube.setAttribute('position', new BufferAttribute(new Float32Array(c), 3)); tube.setAttribute('normal', new BufferAttribute(new Float32Array(o), 3)); tube.setAttribute('aH', new BufferAttribute(new Float32Array(h), 3)); tube.setIndex(idx);
  }
  const wire = new Mesh(tube, patch(new MeshStandardMaterial({ color: GOLD, roughness: 0.34, metalness: 0.08, side: DoubleSide, transparent: true }), 'path', 'attribute vec3 aH; uniform float uN, uS, uBend; varying float vDone;', { body: 'vDone = 1. - smoothstep(uS - 1.5, uS + 1.5, aH.z); transformed += vec3(0., 0., uN * mix(aH.x, aH.y, uBend)) + normal * mix(.75, 2.2, vDone);', frag: 'varying float vDone; uniform float uShow;', more: [['color_fragment', 'diffuseColor.rgb *= mix(.5, 1., vDone); diffuseColor.a = uShow;'], ['emissivemap_fragment', 'totalEmissiveRadiance += diffuseColor.rgb * mix(.10, .16, vDone);']] })); wire.frustumCulled = false; scene.add(wire);
  const veil = new BufferGeometry(); { const c = [], h = [], idx = []; PATH.forEach((p, i) => { for (const top of [0, 1]) { c.push(p.x, p.y, top); h.push(p.flat, p.bed, p.floor, p.s); } if (i) { const a = i * 2 - 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } }); veil.setAttribute('position', new BufferAttribute(new Float32Array(c), 3)); veil.setAttribute('aH', new BufferAttribute(new Float32Array(h), 4)); veil.setIndex(idx); }
  const light = new Mesh(veil, new ShaderMaterial({ transparent: true, depthWrite: false, side: DoubleSide, uniforms: { uN: U.n, uS: U.s, uBend: U.bend, uShow: U.show, uLap: { value: CORNERS[4] } }, vertexShader: 'attribute vec4 aH; uniform float uN, uBend; varying float vU, vS, vG; void main() { float top = uN * mix(aH.x, aH.y, uBend), low = uN * aH.z; vU = position.z; vG = top - low; vS = aH.w; gl_Position = projectionMatrix * modelViewMatrix * vec4(position.xy, mix(low + .8, top, position.z), 1.); }',
    fragmentShader: 'uniform float uS, uShow, uLap; varying float vU, vS, vG; void main() { float back = uS - vS; if (back < 0.) discard; float tail = max(1. - smoothstep(60., 620., back), vS < uLap ? .7 : 0.), foot = vU * vG; float a = .13 + .75 * (1. - smoothstep(0., 2.2, foot)) + .16 * exp(-foot / 26.); gl_FragColor = vec4(.52, .70, 1., a * tail * uShow); }' })); light.renderOrder = 3; light.frustumCulled = false; scene.add(light);

  const post = new Mesh(new CylinderGeometry(0.75, 0.75, 1, 8).rotateX(Math.PI / 2).translate(0, 0, 0.5), new MeshBasicMaterial({ color: BLUE, transparent: true })); post.renderOrder = 4; scene.add(post); // the gap right under the nozzle
  const corner = CORNERS.slice(0, 4).map((s) => ({ s: s + 0.01, tip: new Vector3(), foot: new Vector3(), gap: 0, on: 0 })), edges = new InstancedMesh(post.geometry, new MeshBasicMaterial({ color: BLUE }), 4); edges.frustumCulled = false; scene.add(edges); // the gap at the four corners stays to be seen
  const lap = new BufferGeometry(); for (const k in tube.attributes) lap.setAttribute(k, tube.attributes[k]); lap.setIndex(tube.index); lap.setDrawRange(0, PATH.findIndex((p) => p.s > CORNERS[4]) * RING * 6);
  const ring = new Mesh(lap, patch(new MeshBasicMaterial({ color: 0x9a9da4, transparent: true, side: DoubleSide }), 'ring', 'attribute vec3 aH; uniform float uN;', { body: 'transformed += vec3(0., 0., uN * aH.x) + normal * .62;' })); ring.frustumCulled = false; scene.add(ring); // where the flat path was, once the path is bent

  const at = { tip: new Vector3(), foot: new Vector3(), gap: 0, s: 0 }, eye = { target: new Vector3(), fov: 26, fit: 1.5 }; let w = 0, h = 0, narrow = false, sun = null, clear = null; // sun: the lights go with the view, rad; clear: how clear the paper is
  const api = {
    stage, at, corner,
    /** o: the picture as the clock gives it (course.js); view: name of the view; drift: slow turn, rad */
    frame(dt, o, view, drift = 0) {
      U.n.value = o.times; U.t.value = o.known; U.lines.value = o.lines; U.s.value = o.s; U.bend.value = o.follow; U.show.value = o.path; now = o.known;
      pins(o.pins, o.known, o.touch, o.least); const n = o.times; let on = o.tool;
      if (o.id === 'flat' && !o.path) { const p = touching(TOUCHES.total); at.tip.set(p.x, p.y, floor(p.x, p.y) + 1.6 + 50 * p.lift + 60 * (1 - on)); lay(p.x, p.y, 0, on); at.gap = 0; }
      else if (o.id === 'flat' || o.id === 'follow') { const p = onPath(o.s), z = lerp(p.flat, p.bed, o.follow); at.tip.set(p.x, p.y, z * n + 2.4 + (1 - o.path) * 60); at.foot.set(p.x, p.y, p.floor * n); at.gap = z - p.floor; at.s = o.s; on = Math.max(o.path, 0); }
      else if (o.touch >= 0) { const p = touching(o.touch); at.tip.set(p.x, p.y, floor(p.x, p.y) + 1.6 + 50 * p.lift + 40 * (1 - on)); at.gap = 0; const want = o.quiet ? 1 : p.clear; clear = clear === null ? want : clear + (want - clear) * (1 - Math.exp(-dt * 12)); lay(p.x, p.y, (1 - p.hold) * 5 * Math.sin(o.touch * 9), on * clear, 16 * Math.min(1, p.lift)); }
      else { const p = PINS[HERE]; at.tip.set(p.x, p.y, floor(p.x, p.y) + 1.6 + (1 - on) * 60); lay(p.x, p.y, o.pull ?? 0, on); }
      tool.position.copy(at.tip); far.value = on; tool.visible = on > 0.01; if (o.path > 0) paper.visible = false;
      wire.visible = light.visible = o.path > 0.01; post.visible = o.path > 0.5; post.position.copy(at.foot); post.scale.set(1, 1, Math.max(0.1, at.tip.z - at.foot.z - 2)); post.material.opacity = smooth((o.path - 0.5) * 2);
      edges.visible = wire.visible; ring.visible = wire.visible && o.follow > 0.01; ring.material.opacity = 0.85 * smooth(o.follow * 1.6) * o.path; if (!edges.visible) corner.forEach((c) => { c.on = 0; }); else { corner.forEach((c, i) => { const p = onPath(c.s), z = lerp(p.flat, p.bed, o.follow); c.tip.set(p.x, p.y, z * n); c.foot.set(p.x, p.y, p.floor * n); c.gap = z - p.floor; c.on = smooth((o.s - c.s) / 30) * o.path; set(edges, i, p.x, p.y, c.foot.z, 0.8 * c.on, c.tip.z - c.foot.z); }); edges.instanceMatrix.needsUpdate = true; }
      lamp.visible = marked >= 0 && glow > 0; if (lamp.visible) { const p = PINS[marked]; lamp.position.set(p.x, p.y, pinZ[marked] * n + STEM); lamp.scale.setScalar(1.02); }
      const v = VIEW[view], u = stage.user; Object.assign(eye, v, { az: v.az + drift }); if (narrow && v.phone) Object.assign(eye, v.phone, { az: (v.phone.az ?? v.az) + drift }); u.el = clamp(u.el, 0.05 - eye.el, 1.45 - eye.el);
      const to = eye.az + u.az; sun = sun === null ? to : sun + (to - sun) * (1 - Math.exp(-dt * (stage.blending ? 2.2 : 14)));
      const turn = sun + RAKE.turn, c = Math.cos(RAKE.el); stage.light(V.set(0, 0, 20), 430); key.position.copy(key.target.position).add(W.set(c * Math.cos(turn), c * Math.sin(turn), Math.sin(RAKE.el)).multiplyScalar(1290));
      rim.position.set(Math.cos(sun + 2.6) * 1500, Math.sin(sun + 2.6) * 1500, 700); fill.position.set(Math.cos(sun - 0.5) * 900, Math.sin(sun - 0.5) * 900, 420); scene.environmentRotation.set(0, 0, sun + 1.2); stage.look(eye, dt); scene.updateMatrixWorld(); renderer.getDrawingBufferSize(U.frame.value); stage.render();
    },
    settle() { sun = clear = null; }, // a cut: the lights stand where the new view wants them
    resize(a, b) { w = a; h = b; narrow = a / b < 1.2; },
    project(p) { const q = W.copy(p).project(camera); return [(q.x + 1) * 0.5 * w, (1 - q.y) * 0.5 * h, q.z < 1]; },
    head(i) { const p = PINS[i]; return V.set(p.x, p.y, pinZ[i] * U.n.value + STEM * grown[i]); },
    reading: (i) => pinZ[i], // the height at which the pin stands now: the first place has two readings
    nearest(px, py, reach) { let best = -1, least = reach; PINS.forEach((_, i) => { if (grown[i] < 0.9) return; const [x, y] = api.project(api.head(i)), d = Math.hypot(x - px, y - py); if (d < least) { least = d; best = i; } }); return best; },
    mark(i) { marked = i; glow = i >= 0 ? 1 : 0; },
    async warm() { for (const o of [wire, light, post, edges, ring, lamp, paper, tool]) o.visible = true; await stage.prepare(); },
    dispose() { [plate, wire, light, paper, post, edges, ring, lamp, hush].forEach((o) => o.material.dispose()); cast.dispose(); blue.dispose(); bright.dispose(); sleeve.dispose(); [heads, stems, dots, edges].forEach((m) => m.dispose()); stage.dispose(); },
  };
  return api;
}
