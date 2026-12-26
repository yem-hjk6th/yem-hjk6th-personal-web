// The paste extruder, drawn by code from its main dimensions and the photograph. Frame: nozzle tip at 0, z up, x away from the robot's flange. Units: mm.
import { BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, CatmullRomCurve3, CylinderGeometry, DoubleSide, ExtrudeGeometry, Group, LatheGeometry, Mesh, MeshStandardMaterial, Shape, SRGBColorSpace, TubeGeometry, Vector2, Vector3 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const FLANGE = 118, REACH = 71; // flange centre above the tip; distance from the nozzle axis to the flange face
const LOOK = {
  blue: { color: 0x1c3596, roughness: 0.36, metalness: 0.45 }, steel: { color: 0xb4b7bd, roughness: 0.3, metalness: 0.9 }, plate: { color: 0x9da1a8, roughness: 0.48, metalness: 0.75 },
  brass: { color: 0xb08a48, roughness: 0.34, metalness: 0.85 }, black: { color: 0x17181b, roughness: 0.5, metalness: 0.1 }, tip: { color: 0x9b9ea4, roughness: 0.34, metalness: 0.9 },
};
const lathe = (pts, n = 48) => { const g = new LatheGeometry(pts.map(([r, z]) => new Vector2(r, z)), n); g.rotateX(Math.PI / 2); return g; };
const box = (sx, sy, sz, x, y, z, turn = 0) => { const g = new BoxGeometry(sx, sy, sz); if (turn) g.rotateZ(turn); g.translate(x, y, z); return g; };
const prism = (pts, z0, h, bevel = 0.5) => { const s = new Shape(pts.map(([x, y]) => new Vector2(x, y))), g = new ExtrudeGeometry(s, { depth: h - 2 * bevel, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1, curveSegments: 12 }); g.translate(0, 0, z0 + bevel); return g; };
const ngon = (n, r, turn = 0) => Array.from({ length: n }, (_, i) => [r * Math.cos(turn + (i / n) * 2 * Math.PI), r * Math.sin(turn + (i / n) * 2 * Math.PI)]);
const rod = (r, a, b, n = 20) => { const A = new Vector3(...a), d = new Vector3(...b).sub(A), g = new CylinderGeometry(r, r, d.length(), n); g.translate(0, d.length() / 2, 0); g.applyQuaternion(new Mesh().quaternion.setFromUnitVectors(new Vector3(0, 1, 0), d.normalize())); g.translate(A.x, A.y, A.z); return g; };
const tube = (pts, r, n = 40, m = 14) => new TubeGeometry(new CatmullRomCurve3(pts.map((p) => new Vector3(...p))), n, r, m);

export const INLET = (() => { const a = (116 * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a); return { a, at: (r, side, z) => [r * c - side * s, r * s + side * c, z] }; })(); // the paste comes in from the side of the viewer
export const HOSE_START = INLET.at(66, 55, 153); // end of the brass nut

export function buildExtruder() {
  const root = new Group(), P = { blue: [], steel: [], plate: [], brass: [], black: [], tip: [] }, I = INLET.at, oct = (x, y, c) => [[-x + c, -y], [x - c, -y], [x, -y + c], [x, y - c], [x - c, y], [-x + c, y], [-x, y - c], [-x, -y + c]];
  P.tip.push(lathe([[1.9, 0.02], [2.55, 0.02], [2.7, 0.3], [2.7, 8.4], [3.1, 9.2], [11.6, 23.4], [13.9, 24.6], [14.6, 25.3], [14.7, 38.4], [14.2, 39]]));
  P.steel.push(prism(ngon(6, 17, 0.26), 39.1, 13.7, 0.8), lathe([[12, 52.6], [15, 52.6], [15, 53.4]]));
  P.blue.push(lathe([[14.8, 53], [15.7, 53.4], [16, 54], [16, 73]]), lathe([[21.8, 82], [22.5, 82.8], [22.5, 176.4], [21.9, 177]], 64));
  P.plate.push(prism(oct(43.5, 50, 24), 78, 4), prism(oct(43.5, 50, 24), 73, 4.8));
  for (const [x, y] of [[33, 30], [33, -30], [-14, 41], [-14, -41], [12, 41], [12, -41]]) P.steel.push(rod(3.4, [x, y, 82], [x, y, 86.6], 6), rod(2, [x, y, 66.5], [x, y, 73], 12), rod(3.6, [x, y, 69.6], [x, y, 73], 6));
  // pad, polished elbow, brass nut
  P.plate.push(box(6, 34, 60, ...I(23.5, 0, 127), INLET.a)); for (const [s, z] of [[13, 102], [-13, 102], [13, 152], [-13, 152]]) P.steel.push(rod(2.6, I(26, s, z), I(29.5, s, z), 12));
  P.steel.push(tube([I(24, 0, 117), I(33, 1, 119), I(44, 6, 127), I(53, 17, 137), I(58, 29, 144), I(61, 38, 147.5)], 10.6, 44, 22));
  const n0 = new Vector3(...I(60.6, 36.5, 147)), n1 = new Vector3(...HOSE_START); P.brass.push(rod(14.4, n0.toArray(), n0.clone().lerp(n1, 0.62).toArray(), 6)); P.steel.push(rod(12.9, n0.clone().lerp(n1, 0.62).toArray(), n1.toArray(), 24));
  // clamp ring, neck, motor
  P.plate.push(lathe([[22.4, 177], [28.4, 177], [29, 177.6], [29, 186.4], [26.2, 186.9], [26.2, 189.1], [29, 189.6], [29, 198.4], [28.4, 199], [18, 199]], 64), box(13, 16, 20, 34, 0, 188), box(13, 16, 20, -34, 0, 188), lathe([[18, 199], [18, 221]]));
  P.steel.push(rod(2.6, [35, -10.5, 188], [35, 10.5, 188], 12)); P.black.push(lathe([[18.6, 203], [19.4, 203.6], [19.4, 217.4], [18.6, 218]]), box(42, 42, 43, 0, 0, 255.5), box(16, 9, 11, -4, 24, 240)); P.plate.push(box(42, 42, 12.6, 0, 0, 227.4), box(42, 42, 9, 0, 0, 281.6));
  for (const x of [-15.5, 15.5]) for (const y of [-15.5, 15.5]) P.steel.push(rod(2.4, [x, y, 286], [x, y, 287.6], 12));
  // bracket to the flange: foot, round-topped plate, four screws; black adapter
  const up = (() => { const s = new Shape(); s.moveTo(-23, -35); s.lineTo(23, -35); s.lineTo(23, 0); s.absarc(0, 0, 23, 0, Math.PI, false); s.lineTo(-23, -35); const g = new ExtrudeGeometry(s, { depth: 7, bevelEnabled: true, bevelSize: 0.5, bevelThickness: 0.5, bevelSegments: 1, curveSegments: 24 }); g.rotateX(Math.PI / 2); g.rotateZ(Math.PI / 2); g.translate(-54.5, 0, FLANGE); return g; })();
  P.plate.push(up, box(20, 46, 9.6, -45, 0, 77.9)); for (const [y, z] of [[-10, 10], [10, 10], [-10, -10], [10, -10]]) P.steel.push(rod(3.9, [-47, y, FLANGE + z], [-42.6, y, FLANGE + z], 18));
  P.black.push(rod(31.5, [-REACH, 0, FLANGE], [-55.2, 0, FLANGE], 48));
  P.black.push(tube([[-4, 28, 240], [-10, 44, 236], [-34, 52, 214], [-60, 44, 186], [-76, 36, 168]], 2.4, 30, 8));
  const mats = {};
  for (const k in P) { const g = mergeGeometries(P[k].map((q) => { const o = q.index ? q.toNonIndexed() : q; o.deleteAttribute('uv'); return o; })), m = new Mesh(g, (mats[k] = new MeshStandardMaterial(LOOK[k]))); m.castShadow = m.receiveShadow = true; m.name = k; root.add(m); }
  mats.tip.side = DoubleSide;
  // label on the collar, as on the real nozzle
  const c = document.createElement('canvas'); c.width = 256; c.height = 96; const x = c.getContext('2d'); x.fillStyle = '#d9dadb'; x.fillRect(0, 0, 256, 96); x.fillStyle = '#16171a'; x.font = '600 58px "Archivo Variable", Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('4 MM', 128, 51);
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 4; const lg = new CylinderGeometry(14.85, 14.85, 9.4, 24, 1, true, 0, 1.75); lg.rotateX(Math.PI / 2); lg.rotateZ(1.42); lg.translate(0, 0, 31.6); const label = new Mesh(lg, new MeshStandardMaterial({ map: t, roughness: 0.7 })); label.receiveShadow = true; root.add(label);
  return { root, label, texture: t, mats };
}

// braided hose: from the elbow to a holder on the arm, then to the floor behind it; its shape follows the arm
export function buildHose(points = 5, rows = 72, sides = 12) {
  const n = (rows + 1) * (sides + 1), pos = new BufferAttribute(new Float32Array(n * 3), 3), nor = new BufferAttribute(new Float32Array(n * 3), 3), uv = new BufferAttribute(new Float32Array(n * 2), 2), idx = [], g = new BufferGeometry();
  for (let i = 0; i < rows; i++) for (let j = 0; j < sides; j++) { const a = i * (sides + 1) + j, b = a + sides + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  g.setAttribute('position', pos); g.setAttribute('normal', nor); g.setAttribute('uv', uv); g.setIndex(idx);
  const m = new MeshStandardMaterial({ color: 0xb9bcc0, roughness: 0.32, metalness: 0.05 });
  m.customProgramCacheKey = () => 'myco hose';
  m.onBeforeCompile = (s) => { // braid: two families of light yarns over the grey paste seen through the wall
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vB;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvB = uv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vB;').replace('#include <color_fragment>', `#include <color_fragment>
      { vec2 b = vec2(vB.x / 9. + vB.y * 8., vB.x / 9. - vB.y * 8.), f = abs(fract(b) - .5) * 2., w = fwidth(b) * 2.; float k = max(smoothstep(.72 - w.x, .72 + w.x, f.x), smoothstep(.72 - w.y, .72 + w.y, f.y)); k = mix(k, .42, clamp(max(w.x, w.y) * .8, 0., 1.)); diffuseColor.rgb = mix(vec3(.21, .195, .175), vec3(.68, .69, .70), k); }`);
  };
  const mesh = new Mesh(g, m); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; const curve = new CatmullRomCurve3(Array.from({ length: points }, () => new Vector3()), false, 'centripetal'), p = new Vector3(), q = new Vector3(), t = new Vector3(), u = new Vector3(0, 1, 0), v = new Vector3();
  return {
    mesh, points: curve.points,
    update(r = 9.6) {
      u.set(0, 1, 0); let len = 0;
      for (let i = 0; i <= rows; i++) {
        curve.getPoint(i / rows, p); curve.getPoint(Math.min(1, i / rows + 0.004), t); if (i === rows) { curve.getPoint(0.996, q); t.copy(p).sub(q); } else t.sub(p); t.normalize(); if (i) len += p.distanceTo(q); q.copy(p); u.addScaledVector(t, -u.dot(t)).normalize(); v.crossVectors(t, u);
        for (let j = 0; j <= sides; j++) { const a = (j / sides) * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a), k = i * (sides + 1) + j, nx = u.x * c + v.x * s, ny = u.y * c + v.y * s, nz = u.z * c + v.z * s; pos.setXYZ(k, p.x + nx * r, p.y + ny * r, p.z + nz * r); nor.setXYZ(k, nx, ny, nz); uv.setXY(k, len, j / sides); }
      }
      pos.needsUpdate = nor.needsUpdate = uv.needsUpdate = true;
    },
  };
}
