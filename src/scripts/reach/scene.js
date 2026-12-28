// The KR 120 on its rail lays the last layer of a long printed wall. The part of the wall that the nozzle reaches at every height stays gold, the rest goes grey (kin.js: edge()).
// Units: mm, z up, rail along y, as in ../railprint/.
// Everything stands in one group that is turned by half a turn: so the studio light grazes the side of the wall that faces the rail, and the camera looks over the rail.
import { AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, Color, Group, HemisphereLight, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, ShaderMaterial, Vector2, Vector3 } from 'three';
import { openStage } from '../printcell/stage.js';
import { createContact } from '../printcell/contact.js';
import { lerp } from '../printcell/pack.js';
import { buildRobot } from '../railprint/robot.js';
import { D, FOOT, RAIL, WALL, pose, reader, wallAt } from './kin.js';

const H = WALL.high, HALF = WALL.thick / 2;
const WAVE = `float wave(float y) { return ${WALL.x.toFixed(1)} + ${WALL.wave.toFixed(1)} * sin(${WALL.k.toExponential(8)} * (y - ${WALL.mid.toFixed(1)})); }`;

/** the plan of the wall as a closed outline with round ends, pulled up from z0 to z1. aOff: distance from the middle line */
function outline(z0, z1, n) {
  const P = [], R = 9, { left, right } = WALL, at = (y, o) => { const s = WALL.wave * WALL.k * Math.cos(WALL.k * (y - WALL.mid)), l = Math.hypot(1, s); return [wallAt(y) + o / l, y - (o * s) / l, 1 / l, -s / l]; };
  for (let i = 0; i <= n; i++) { const [x, y, nx, ny] = at(lerp(left - HALF, right + HALF, i / n), -HALF); P.push([x, y, -nx, -ny, -HALF]); }
  const cap = (y, a0) => { const [, , nx, ny] = at(y, 0); a0 += Math.atan2(ny, nx); for (let i = 1; i < R; i++) { const a = a0 + (Math.PI * i) / R, c = Math.cos(a), s = Math.sin(a); P.push([wallAt(y) + HALF * c, y + HALF * s, c, s, HALF * c]); } };
  cap(right + HALF, Math.PI); for (let i = n; i >= 0; i--) { const [x, y, nx, ny] = at(lerp(left - HALF, right + HALF, i / n), HALF); P.push([x, y, nx, ny, HALF]); } cap(left - HALF, 0);
  const m = P.length, pos = [], nor = [], off = [], idx = [], put = (x, y, z, a, b, c, o) => { pos.push(x, y, z); nor.push(a, b, c); off.push(o); return off.length - 1; };
  for (const [x, y, a, b, o] of [...P, P[0]]) { put(x, y, z0, a, b, 0, o); put(x, y, z1, a, b, 0, o); }
  for (let i = 0; i < m; i++) { const a = 2 * i; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  const top = P.map(([x, y, , , o]) => put(x, y, z1, 0, 0, 1, o)), row = (i) => top[((i % m) + m) % m]; // the top: strips across the wall, then the two round ends
  for (let i = 0; i < n; i++) { const a = row(i), b = row(i + 1), c = row(2 * n + R - i), d = row(2 * n + R - i - 1); idx.push(a, b, c, b, d, c); }
  for (let i = 1; i < R; i++) { idx.push(row(n), row(n + i), row(n + i + 1), row(2 * n + R), row(2 * n + R + i), row(2 * n + R + i + 1)); }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3)); g.setAttribute('aOff', new BufferAttribute(new Float32Array(off), 1)); g.setIndex(idx); return g;
}

/** Printed gold: beads with round sides, `lay` mm high. The part that the nozzle reaches keeps its color, up to a blue line at each end; the rest turns to dark grey. bead: the last layer, which ends in a round nose at the nozzle and glows there */
function printed(u, lay, bead) {
  const m = new MeshStandardMaterial({ color: 0xf3bb42, roughness: 0.4, metalness: 0.03, envMapIntensity: 0.55 }); m.customProgramCacheKey = () => `reach wall ${bead}`; if (bead) m.side = 2;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vP; attribute float aOff; uniform float uTip; ${WAVE}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${bead ? `float past = clamp((uTip - transformed.y) / ${HALF.toFixed(1)}, 0., 1.) * 1.5708; if (past > 0.) { transformed.y = uTip - ${HALF.toFixed(1)} * sin(past); transformed.x = wave(transformed.y) + aOff * cos(past); }` : ''} vP = transformed;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vP; uniform vec2 uEdge; uniform float uPen, uTip, uHot; uniform vec3 uBlue; float hash(float n) { return fract(sin(n * 12.9898) * 43758.5453); }')
      .replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
        vec3 upV = normalize((viewMatrix * vec4(0., 0., 1., 0.)).xyz); float lay = vP.z / ${lay.toFixed(2)}, bulge = fract(lay) * 2. - 1., fine = 1. - smoothstep(.3, .75, fwidth(lay)), seam = smoothstep(0., 1.4, min(fract(lay), 1. - fract(lay)) / max(fwidth(lay), 1e-4)), side = 1. - smoothstep(.4, .8, abs(dot(normalize(vNormal), upV))), id = floor(lay);
        float ripple = sin(vP.y * .011 + id * 2.3) * sin(vP.y * .0043 + id * 5.1); diffuseColor.rgb *= 1. + side * ((hash(id) - .5) * .10 + ripple * .035); // no two beads are quite the same
        diffuseColor.rgb *= mix(1., mix(.72, (1. - .7 * smoothstep(.62, 1., abs(bulge))) * (1. - .42 * mix(.5, smoothstep(.25, -.9, bulge), seam)), fine), side); // the groove between two beads, and the shade on the lower half of each; seam: soft over a pixel, against steps`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nfloat tilt = bulge * .86 * fine * side * seam; normal = normalize(normal * sqrt(1. - tilt * tilt) + upV * tilt);')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${bead ? 'float back = max(vP.y - uTip, 0.); totalEmissiveRadiance += (vec3(1., .62, .20) * exp(-back / 95.) * 1.5 + diffuseColor.rgb * exp(-back / 420.) * .55) * uHot;' : ''}`)
      .replace('#include <opaque_fragment>', /* glsl */`
        float d = min(vP.y - uEdge.x, uEdge.y - vP.y), px = length(vec2(dFdx(vP.y), dFdy(vP.y))) + 1e-3, now = smoothstep(-.7, .7, d / px); // d: mm inside the part in reach
        vec3 dull = dot(outgoingLight, vec3(.2126, .7152, .0722)) * vec3(.150, .155, .166); // the same light and the same beads without the color of the material: about #2a2c30 on the screen
        outgoingLight = mix(dull, outgoingLight * 1.05, now);
        outgoingLight += uBlue * now * exp(-max(d, 0.) / 110.) * (.03 + .5 * dot(outgoingLight, vec3(.3, .6, .1)));
        outgoingLight = mix(outgoingLight, uBlue * 1.1, 1. - smoothstep(uPen * .5, uPen * .5 + 1., abs(d) / px));
        #include <opaque_fragment>`);
  };
  return m;
}

/** the floor lies in a pool of light and ends in the dark */
function ground() {
  const m = new MeshStandardMaterial({ color: 0x222327, roughness: 0.88 }); m.customProgramCacheKey = () => 'reach floor';
  m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position.xy;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vP;').replace('#include <opaque_fragment>', 'outgoingLight *= 1. - smoothstep(.35, 1., length((vP - vec2(1300., 2700.)) / vec2(4700., 7600.)));\n#include <opaque_fragment>'); };
  return m;
}

/** The cable chain lies in the rail: its loop travels half as fast as the carriage. 59 links, 46 mm each */
function cableChain() {
  const PITCH = 46, RB = 206, LOW = FOOT - 150 - RB, FIX = 1400, m = new MeshStandardMaterial({ color: 0x1d1e22, roughness: 0.45, metalness: 0.15 }), links = new InstancedMesh(new BoxGeometry(300, PITCH - 5, 50), m, 59), M = new Matrix4(), X = new Vector3(1, 0, 0), up = new Vector3(), way = new Vector3();
  links.castShadow = links.receiveShadow = true; links.frustumCulled = false; links.name = 'chain';
  return { links, set(s) {
    const c = s - 520 - (s - RAIL[0]) / 2, low = FIX - c, bend = Math.PI * RB; // middle of the loop, length on the floor of the rail
    for (let i = 0; i < links.count; i++) { const v = (i + 0.5) * PITCH; let y, z, a = 0; if (v < low) { y = FIX - v; z = LOW; } else if (v < low + bend) { a = (v - low) / RB; y = c - RB * Math.sin(a); z = LOW + RB - RB * Math.cos(a); } else { y = c + v - low - bend; z = LOW + 2 * RB; a = Math.PI; }
      way.set(0, -Math.cos(a), Math.sin(a)); up.crossVectors(X, way); M.makeBasis(X, way, up).setPosition(-75, y, z); links.setMatrixAt(i, M); }
    links.instanceMatrix.needsUpdate = true;
  } };
}

/** the rail of the chair figure, longer at both ends, so that the carriage stands on it over its whole travel */
function lengthen(mesh) {
  const p = mesh.geometry.attributes.position, feet = /feet|foot/.test(mesh.name); for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setY(i, y + (feet ? 175 * Math.round((y + 420) / 1060) - 400 : y < 1700 ? -400 : 300)); } p.needsUpdate = true; mesh.geometry.computeBoundingSphere(); mesh.geometry.computeBoundingBox();
}

function somebody({ p, n, i, g }) {
  const geo = new BufferGeometry(), col = new Float32Array(p.length), c = new Color(); for (const [from, count, hex] of g) { c.set(hex); for (let k = from; k < from + count; k++) c.toArray(col, i[k] * 3); }
  geo.setAttribute('position', new BufferAttribute(Float32Array.from(p, (v) => v / 2), 3)); geo.setAttribute('normal', new BufferAttribute(Float32Array.from(n, (v) => v / 127), 3)); geo.setAttribute('color', new BufferAttribute(col, 3)); geo.setIndex(i);
  const m = new Mesh(geo, new MeshStandardMaterial({ vertexColors: true, roughness: 0.92, envMapIntensity: 0.8, side: 2 })); m.castShadow = m.receiveShadow = true; return m;
}

export async function createReach(canvas, quality, cellPack, data) {
  const stage = await openStage(canvas, quality), { scene, camera } = stage, world = new Group(), far = reader(data), robot = buildRobot(cellPack); camera.near = 200; camera.far = 40000; stage.renderer.shadowMap.autoUpdate = false; world.rotation.z = Math.PI; world.updateMatrixWorld(true);
  for (const c of [...robot.cell.children]) { if (/^table/.test(c.name)) { robot.cell.remove(c); c.geometry.dispose(); } else if (/^rail/.test(c.name)) lengthen(c); }
  const old = robot.base.children.find((c) => c.name === 'chain'); robot.base.remove(old); old?.geometry.dispose(); const chain = cableChain(); robot.cell.add(chain.links);
  const hose = robot.hose.mesh; hose.matrixAutoUpdate = false; hose.matrix.makeRotationZ(-Math.PI); // the hose is worked out in the room, not in the turned group
  const u = { uEdge: { value: new Vector2(-9e3, 9e3) }, uPen: { value: 2.4 }, uBlue: { value: new Color(0xa3c8ff) }, uTip: { value: 3000 }, uHot: { value: 1 } };
  const lay = H / (quality.layers ?? 64), wall = new Mesh(outline(0, H - lay, 260), printed(u, lay, false)), bead = new Mesh(outline(H - lay, H, 620), printed(u, lay, true)), floor = new Mesh(new PlaneGeometry(9400, 15200), ground()), who = somebody(data.person);
  wall.castShadow = wall.receiveShadow = bead.receiveShadow = floor.receiveShadow = true; who.position.set(2600, 6950, 0); who.rotation.z = 3; bead.frustumCulled = false; floor.geometry.translate(1300, 2700, 0);
  world.add(robot.cell, wall, bead, floor, who); scene.add(world, new HemisphereLight(0x000000, 0x8f97a8, 0.7));
  const contact = createContact(stage.renderer, { at: [-1000, -2300, 0], size: [5200, 11200], reach: 130, soft: 90, dark: 0.85, px: 512 }); contact.add(world); scene.add(contact.film);
  // the dimension above the wall: a line, two ends, two strokes
  const blue = new MeshBasicMaterial({ color: 0xa3c8ff, transparent: true, depthWrite: false }), rod = () => { const m = new Mesh(new BoxGeometry(1, 1, 1), blue); m.renderOrder = 5; dim.add(m); return m; }, dim = new Group(), line = rod(), ends = [rod(), rod()], strokes = [rod(), rod()]; world.add(dim);
  const glow = new Mesh(new PlaneGeometry(1, 1), new ShaderMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { uA: { value: 0 } }, vertexShader: 'varying vec2 v; void main() { v = position.xy * 2.; vec4 p = modelViewMatrix * vec4(0., 0., 0., 1.); p.xy += position.xy * 620.; p.z += 60.; gl_Position = projectionMatrix * p; }', fragmentShader: 'varying vec2 v; uniform float uA; void main() { float r = length(v); gl_FragColor = vec4(vec3(1., .66, .26) * (exp(-r * r * 26.) * .8 + exp(-r * r * 5.) * .2) * (1. - smoothstep(.8, 1., r)) * uA, 1.); }' })); glow.renderOrder = 6; glow.frustumCulled = false; world.add(glow);

  const S = { s: RAIL[1], y: 3180, lift: 0, lean: 0, to: 0, end: 3180, hot: 1, edge: [-9e3, 9e3], a: 0, b: 0, q: new Float64Array(6) }, { q } = S, v3 = new Vector3(), view = { target: new Vector3(), az: 0, el: 0, dist: 0, fov: 27, fit: 1.6 }; let narrow = false, time = 0, shade = '', fresh = 4;
  const DIM = H + 270; // height of the dimension above the wall
  /** to: direction of the lean, 0: the head leans away from the robot */
  function set(next) {
    Object.assign(S, next); const x = wallAt(S.y), tip = [x, S.y - S.s, H + S.lift - FOOT]; S.ok = pose(tip, S.lean * D, Math.atan2(tip[1], tip[0]) + S.to, q); if (S.ok) robot.pose(q);
    robot.base.position.y = S.s; chain.set(S.s); robot.cell.updateMatrixWorld(true); robot.hose.update(); u.uTip.value = S.end; u.uHot.value = S.hot;
    const [r, l] = S.edge; u.uEdge.value.set(r + 8 * Math.min(0, r - WALL.right), l + 8 * Math.max(0, l - WALL.left)); // beyond the end of the wall the line and its glow are gone at once
    glow.position.set(x, S.y, H + S.lift + 6); glow.material.uniforms.uA.value = S.hot; glow.visible = S.hot > 0.01;
  }
  function measure(mm) { // one pixel covers so many mm: the lines keep their width on the screen
    const w = 1.7 * mm, x = WALL.x; line.position.set(x, (S.a + S.b) / 2, DIM); line.scale.set(w, Math.abs(S.b - S.a), w);
    [S.a, S.b].forEach((y, i) => { ends[i].position.set(x, y, DIM - 110); ends[i].scale.set(w * 0.8, w * 0.8, 330); strokes[i].position.set(x, y, DIM); strokes[i].rotation.x = -Math.PI / 4; strokes[i].scale.set(w * 1.4, w * 1.6, 10.5 * mm + 60); });
  }
  /** the view and its light; go: 0 the carriage stands at the left end of the rail, 1 at the right one */
  function look(dt, go) {
    const n = narrow; view.target.set(-900, -lerp(n ? 2000 : 1600, n ? 1420 : 1200, go), n ? 1200 : 1560); view.az = lerp(n ? 0.7 : 0.49, n ? 0.76 : 0.56, go) + 0.03 * Math.sin(time * 0.2); view.el = n ? 0.27 : 0.22; view.dist = lerp(n ? 13900 : 10500, n ? 14500 : 10800, go); view.fit = n ? 1.25 : 1.6;
    stage.light(v3.set(-1000, -2300, 900), 5400); stage.look(view, dt); measure((2 * camera.position.distanceTo(view.target) * Math.tan((camera.fov * D) / 2)) / stage.size[1]); u.uPen.value = (n ? 1.7 : 2.2) * stage.renderer.getPixelRatio(); scene.updateMatrixWorld();
  }
  const seen = (p) => { const [W, h] = stage.size; v3.fromArray(p).applyMatrix4(world.matrixWorld).project(camera); return [(v3.x * 0.5 + 0.5) * W, (0.5 - v3.y * 0.5) * h, v3.z < 1]; };
  return {
    stage, S, far, robot, set, seen, view, who, dim, /** the middle of the dimension, a share f of the way from its left end */ mark: (f = 0.5) => seen([WALL.x, lerp(S.b, S.a, f), DIM]),
    shape(aspect) { narrow = aspect < 1.4; who.position.set(2600, narrow ? 7900 : 7300, 0); shade = ''; }, get narrow() { return narrow; },
    frame(dt, { drift = 0, go = 0 } = {}) {
      time += dt * drift; look(dt, go); contact.update();
      const cast = [S.s, S.y, S.lean, S.to * 50, S.lift, S.end].map((v) => v.toFixed(1)).join(); if (cast !== shade || fresh > 0) { shade = cast; fresh -= 1; stage.renderer.shadowMap.needsUpdate = true; } stage.render();
    },
    async warm() { look(1, 0); await stage.prepare([[scene], ...contact.looks]); fresh = 4; },
    dispose() { contact.dispose(); stage.dispose(); },
  };
}
