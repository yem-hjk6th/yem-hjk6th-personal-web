// The panel, the line as a printed bead, the points and a bead of light that runs along the line. One strand is one instance: its body is bent in the
// vertex shader from its two ends, the direction of the line there and the point where a changing pair meets. Units: the files give none; 1 = 40 mm here, z up.
import { BufferAttribute, DynamicDrawUsage, ExtrudeGeometry, DoubleSide, Group, InstancedBufferAttribute, InstancedBufferGeometry, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshDepthMaterial, MeshStandardMaterial, MultiplyBlending, PlaneGeometry, PointLight, ShaderMaterial, Shape, SphereGeometry, Vector2, Vector3 } from 'three';
import { createStage } from '../printcell/stage.js';
import { clamp } from '../printcell/pack.js';

export const U = 40, WIDE = 0.108 * U, HIGH = 0.082 * U, LIFT = 1.35 * HIGH; // mm: one unit of the files, width and height of the bead, one step up for a strand that crosses others
const N = 13, HALF = 5.55 * U, MID = 5;
const PROFILE = [-1, -0.94, -0.78, -0.5, -0.18, 0.18, 0.5, 0.78, 0.94, 1].map((u) => [u, (1 - Math.abs(u) ** 2.6) ** (1 / 2.2)]);
const STRAND = `attribute vec4 iA, iB, iX, iC; attribute vec2 iS; varying float vMix, vWay, vPull, vNew; vec3 lineP, lineN;
  vec2 bez(vec2 a, vec2 b, vec2 c, vec2 d, float t) { vec2 e = mix(a, b, t), f = mix(b, c, t), g = mix(c, d, t); return mix(mix(e, f, t), mix(f, g, t), t); }
  vec3 way(float t) {
    vec2 A = iA.xy, B = iB.xy, X = iX.xy; float L = distance(A, B), h = min(.36 * L, HANDLE); vec2 p = bez(A, A + iA.zw * h, B + iB.zw * h, B, t); vec3 r = vec3(p, iC.z * smoothstep(0., min(RISE, .48 * L), min(distance(p, A), distance(p, B)))); if (iX.w == 0.) return r;
    float la = distance(A, X), lb = distance(B, X); bool near = t < .5; vec2 q = near ? bez(A, A + iA.zw * min(.36 * la, HANDLE), mix(X, A, .36), X, 2. * t) : bez(X, mix(X, B, .36), B + iB.zw * min(.36 * lb, HANDLE), B, 2. * t - 1.);
    return mix(r, vec3(q, iX.z * (near ? smoothstep(0., min(RISE, .95 * la), distance(q, A)) : smoothstep(0., min(RISE, .95 * lb), distance(q, B)))), iX.w);
  }
  void strand(vec3 q, vec3 n) {
    float t = q.x; vec3 p = way(t), d = way(min(1., t + .012)) - way(max(0., t - .012)); if (t < .001) d = vec3(iA.zw, 0.); if (t > .999) d = vec3(-iB.zw, 0.); d = normalize(d); vec3 s = normalize(vec3(-d.y, d.x, 0.)), u = cross(d, s);
    lineP = p + s * q.y * WIDE + u * q.z * HIGH; lineN = normalize(s * n.y + u * n.z); vMix = mix(iC.x, iC.y, smoothstep(.35, .65, t)); vWay = mix(iS.x, iS.y, t); vPull = max(iX.w, 0.); vNew = iC.w;
  }`.replaceAll('HANDLE', (0.2 * U).toFixed(2)).replaceAll('RISE', (0.6 * U).toFixed(1)).replaceAll('WIDE', (WIDE / 2).toFixed(3)).replaceAll('HIGH', HIGH.toFixed(3));

export function createRouteScene(canvas, quality, n) {
  const stage = createStage(canvas, quality), { scene } = stage, all = new Group(); scene.add(all);
  // ---- panel and ground
  const plate = (() => { const s = new Shape(), r = 9, h = HALF; s.moveTo(-h + r, -h); s.lineTo(h - r, -h); s.absarc(h - r, -h + r, r, -Math.PI / 2, 0); s.lineTo(h, h - r); s.absarc(h - r, h - r, r, 0, Math.PI / 2); s.lineTo(-h + r, h); s.absarc(-h + r, h - r, r, Math.PI / 2, Math.PI); s.lineTo(-h, -h + r); s.absarc(-h + r, -h + r, r, Math.PI, 1.5 * Math.PI); return new Mesh(new ExtrudeGeometry(s, { depth: 11, bevelEnabled: true, bevelThickness: 1.2, bevelSize: 1.2, bevelSegments: 3, curveSegments: 10 }), new MeshStandardMaterial({ color: 0x141519, roughness: 0.55, metalness: 0 })); })();
  plate.position.z = -12.2; plate.castShadow = plate.receiveShadow = true; all.add(plate);
  const edge = { size: { value: new Vector2(1, 1) }, left: { value: 0.3 } }, ground = new Mesh(new PlaneGeometry(2600, 2600), new MeshStandardMaterial({ color: 0x131416, roughness: 0.85, metalness: 0 })); ground.position.z = -34; ground.receiveShadow = true; ground.onBeforeRender = (r) => r.getDrawingBufferSize(edge.size.value);
  ground.material.onBeforeCompile = (s) => { s.uniforms.uSize = edge.size; s.uniforms.uLeft = edge.left; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position.xy;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vAt; uniform vec2 uSize; uniform float uLeft;').replace('#include <opaque_fragment>', 'vec2 q = gl_FragCoord.xy / uSize, m = smoothstep(vec2(uLeft * .2, 0.), vec2(uLeft + .16, .16), q) * smoothstep(vec2(0.), vec2(.16), 1. - q); outgoingLight *= (1. - smoothstep(150., 470., length(vAt))) * m.x * m.y;\n#include <opaque_fragment>'); }; ground.material.customProgramCacheKey = () => 'line-ground'; all.add(ground);

  // ---- the line
  const geo = new InstancedBufferGeometry(), pos = [], nor = [], idx = [], m = PROFILE.length;
  for (let i = 0; i < N; i++) { const t = i / (N - 1); PROFILE.forEach(([u, v], j) => { const p = PROFILE[Math.max(0, j - 1)], q = PROFILE[Math.min(m - 1, j + 1)], a = -(q[1] - p[1]) * HIGH, b = ((q[0] - p[0]) * WIDE) / 2, l = Math.hypot(a, b) || 1; pos.push(t, u, v); nor.push(0, a / l, b / l); }); if (i) for (let j = 0; j < m; j++) { const k = (j + 1) % m, A = (i - 1) * m, B = i * m; idx.push(A + j, B + j, A + k, A + k, B + j, B + k); } }
  geo.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); geo.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3)); geo.setIndex(idx);
  const inst = (k, size) => { const a = new InstancedBufferAttribute(new Float32Array(n * size), size).setUsage(DynamicDrawUsage); geo.setAttribute(k, a); return a; }, iA = inst('iA', 4), iB = inst('iB', 4), iX = inst('iX', 4), iC = inst('iC', 4), iS = inst('iS', 2); geo.instanceCount = n;
  const glow = { head: { value: -1 }, tail: { value: 26 * U }, on: { value: 0 } }, gold = new MeshStandardMaterial({ color: 0xd9a628, roughness: 0.34, metalness: 0.04 });
  gold.customProgramCacheKey = () => 'line-gold';
  gold.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uHead: glow.head, uTail: glow.tail, uOn: glow.on }); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${STRAND}`).replace('#include <beginnormal_vertex>', 'strand(position, normal); vec3 objectNormal = lineN;').replace('#include <begin_vertex>', 'vec3 transformed = lineP;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vMix, vWay, vPull, vNew; uniform float uHead, uTail, uOn;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(mix(diffuseColor.rgb, vec3(1., .84, .5), vNew), vec3(.19, .42, 1.), vMix);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nfloat back = uHead - vWay, front = max(back, 0.); totalEmissiveRadiance += uOn * step(0., back) * (vec3(1., .9, .66) * 2.6 * exp(-front / 26.) + vec3(1., .7, .24) * .62 * exp(-front / uTail)); totalEmissiveRadiance += vMix * vec3(.05, .12, .32) + vPull * vec3(.44, .42, .33) + vNew * vec3(.36, .3, .16);');
  };
  const line = new Mesh(geo, gold); line.frustumCulled = false; line.receiveShadow = true; all.add(line);
  const shade = new MeshDepthMaterial(); shade.customProgramCacheKey = () => 'line-shade'; shade.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${STRAND}`).replace('#include <begin_vertex>', 'strand(position, vec3(0., 0., 1.)); vec3 transformed = lineP;'); }; 
  const thin = new InstancedBufferGeometry(), tp = [], ti = []; for (let i = 0; i < N; i++) { tp.push(i / (N - 1), -0.96, 0.5, i / (N - 1), 0.96, 0.5); if (i) { const a = 2 * i - 2; ti.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } } // the shadow comes from a flat band inside the bead: a fifth of the work
  thin.setAttribute('position', new BufferAttribute(new Float32Array(tp), 3)); thin.setIndex(ti); for (const [k, a] of Object.entries({ iA, iB, iX, iC, iS })) thin.setAttribute(k, a); thin.instanceCount = n;
  const caster = new Mesh(thin, new MeshBasicMaterial({ side: DoubleSide, colorWrite: false, depthWrite: false })); caster.frustumCulled = false; caster.castShadow = true; caster.customDepthMaterial = shade; all.add(caster);

  const strip = new InstancedBufferGeometry(), sp = [], si = []; for (let i = 0; i < N; i++) { for (const u of [-1, -0.4, 0.4, 1]) sp.push(i / (N - 1), u, 0); if (i) for (let j = 0; j < 3; j++) { const a = (i - 1) * 4 + j, b = i * 4 + j; si.push(a, b, a + 1, a + 1, b, b + 1); } }
  strip.setAttribute('position', new BufferAttribute(new Float32Array(sp), 3)); strip.setIndex(si); for (const [k, a] of Object.entries({ iA, iB, iX, iC, iS })) strip.setAttribute(k, a); strip.instanceCount = n;
  const foot = new Mesh(strip, new ShaderMaterial({ transparent: true, depthWrite: false, side: DoubleSide, blending: MultiplyBlending, premultipliedAlpha: true, vertexShader: `${STRAND} varying float vU, vH; void main() { strand(vec3(position.x, position.y * 2.5, 0.), vec3(0., 0., 1.)); vU = position.y; vH = lineP.z; gl_Position = projectionMatrix * modelViewMatrix * vec4(lineP.xy, .12, 1.); }`,
    fragmentShader: 'varying float vU, vH; void main() { float a = 1. - abs(vU); a = a * a * (3. - 2. * a) * .85 * exp(-vH / 3.); gl_FragColor = vec4(vec3(1. - a), 1.); }' })); foot.frustumCulled = false; foot.renderOrder = -1; all.add(foot);

  // ---- the points
  const dots = new InstancedMesh(new SphereGeometry(1, 12, 4, 0, 2 * Math.PI, 0, 0.55 * Math.PI).rotateX(Math.PI / 2), new MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, emissive: 0xffffff, emissiveIntensity: 0.22 }), n); dots.frustumCulled = false; dots.castShadow = false; dots.instanceMatrix.setUsage(DynamicDrawUsage); all.add(dots);
  const lamp = new PointLight(0xffd488, 0, 1.45 * U, 1.1); lamp.position.z = 0.55 * U; all.add(lamp);

  const V = new Vector3(), M = new Matrix4(), dir = new Float32Array(2 * n), view = { target: new Vector3(0, 0, -5), az: -Math.PI / 2 + 0.44, el: 0.88, dist: 980, fov: 30, fit: 0.01 }, x = (q) => (q - MID) * U;
  stage.light(new Vector3(0, 0, 0), 330);
  // The whole panel stays in the picture, also while it turns: the distance and a shift of the lens follow from its eight corners. room: the part of the picture it may fill.
  const EDGE = 220, CORNERS = [-1, 1].flatMap((a) => [-1, 1].flatMap((b) => [[a * EDGE, b * EDGE, 5], [a * EDGE, b * EDGE, -8.5]])), room = { x: [0.2, 0.985], y: [0.045, 0.955] }, box = [0, 0, 0, 0]; let dot = 0.034, seen = NaN; stage.renderer.shadowMap.autoUpdate = false;
  function frameUp() {
    const az = view.az + stage.user.az, el = clamp(view.el + stage.user.el, 0.06, 1.45), [w, h] = stage.size, tv = Math.tan((view.fov * Math.PI) / 360), th = (tv * w) / h, sa = Math.sin(az), ca = Math.cos(az), se = Math.sin(el), ce = Math.cos(el); let d = 900;
    for (let i = 0; i < 7; i++) { box[0] = box[2] = Infinity; box[1] = box[3] = -Infinity; for (const [a, b, c] of CORNERS) { const z = d - (a * ce * ca + b * ce * sa + c * se), u = (-a * sa + b * ca) / z, v = (-a * ca * se - b * sa * se + c * ce) / z; box[0] = Math.min(box[0], u); box[1] = Math.max(box[1], u); box[2] = Math.min(box[2], v); box[3] = Math.max(box[3], v); } if (i < 6) d *= Math.max((box[1] - box[0]) / (2 * th * (room.x[1] - room.x[0])), (box[3] - box[2]) / (2 * tv * (room.y[1] - room.y[0]))); }
    view.dist = d; return [(0.5 + (box[0] + box[1]) / (4 * th) - (room.x[0] + room.x[1]) / 2) * w, (0.5 - (box[2] + box[3]) / (4 * tv) - (room.y[0] + room.y[1]) / 2) * h];
  }
  function aim(dt) { const [ox, oy] = frameUp(), [w, h] = stage.size; stage.look(view, dt); stage.camera.setViewOffset(w, h, ox, oy, w, h); stage.camera.updateMatrixWorld(); }
  return {
    stage, view, glow, U, room,
    /** the bead of light: distance along the line (-1: none), brightness, place in the units of the files */
    shine(head, on, at) { glow.head.value = head * U; glow.on.value = on; lamp.intensity = at ? on * 330 : 0; if (at) lamp.position.set(x(at[0]), x(at[1]), 0.5 * U); },
    /** the strands, the points and the light as the net has them now; way: distance along the line at both ends of each strand; big: larger points; fresh: strands in a lighter gold */
    put(net, way = null, big = null, fresh = null) {
      const { P, ends, col, up } = net; for (let p = 0; p < n; p++) { const a = net.angle(p); dir[2 * p] = Math.cos(a); dir[2 * p + 1] = Math.sin(a); }
      for (let k = 0; k < n; k++) {
        const a = ends[4 * k], b = ends[4 * k + 2], sa = ends[4 * k + 1] ? 1 : -1, sb = ends[4 * k + 3] ? 1 : -1, q = net.pull(k); iA.setXYZW(k, x(P[2 * a]), x(P[2 * a + 1]), sa * dir[2 * a], sa * dir[2 * a + 1]); iB.setXYZW(k, x(P[2 * b]), x(P[2 * b + 1]), sb * dir[2 * b], sb * dir[2 * b + 1]);
        iX.setXYZW(k, x(q[0]), x(q[1]), q[2] * LIFT, q[3]); iC.setXYZW(k, col[2 * k], col[2 * k + 1], up[k] * LIFT, fresh ? fresh[k] : 0); if (way) iS.setXY(k, way[2 * k] * U, way[2 * k + 1] * U);
      }
      for (const a of [iA, iB, iX, iC, iS]) a.needsUpdate = true;
      let sum = 0; for (const { array: v } of [iA, iB, iX, iC]) for (let i = 0; i < v.length; i++) sum += v[i] * (1 + (i % 11)); if (sum !== seen) { seen = sum; stage.renderer.shadowMap.needsUpdate = true; } // new shadows only when a strand has moved
      for (let p = 0; p < n; p++) { const r = (dot + 0.05 * (big ? big[p] : 0)) * U; M.makeScale(r, r, r * 0.8).setPosition(x(P[2 * p]), x(P[2 * p + 1]), HIGH + r * 0.1); dots.setMatrixAt(p, M); } dots.instanceMatrix.needsUpdate = true;
    },
    frame(dt) { aim(dt); stage.render(); },
    /** compact: the words stand below the picture, which then belongs to the panel alone */
    layout(compact) { room.x = compact ? [0.015, 0.985] : [0.2, 0.985]; room.y = compact ? [0.02, 0.98] : [0.045, 0.955]; dot = compact ? 0.05 : 0.034; edge.left.value = compact ? 0 : 0.3; },
    /** place in the picture (px) of a place on the panel, and back */
    project(a, b) { V.set(x(a), x(b), HIGH).project(stage.camera); const [w, h] = stage.size; return [((V.x + 1) / 2) * w, ((1 - V.y) / 2) * h]; },
    under(px, py) { const [w, h] = stage.size, o = stage.camera.position; V.set((2 * px) / w - 1, 1 - (2 * py) / h, 0.5).unproject(stage.camera).sub(o); const k = (HIGH - o.z) / V.z; return k > 0 ? [(o.x + V.x * k) / U + MID, (o.y + V.y * k) / U + MID] : null; },
    async warm() { aim(1); await stage.renderer.compileAsync(scene, stage.camera); }, dispose() { stage.dispose(); },
  };
}
