// The KR 120 R2700-2 on its rail: joints, joint angles for a nozzle position, meshes. Units: mm, radians.
// Mesh: KUKA's public description (kroshu/kuka_robot_descriptions, Apache-2.0), reduced. Extruder, rail and table: own drawings.
import { BufferAttribute, BufferGeometry, Group, Matrix4, Mesh, MeshStandardMaterial, Quaternion, Vector3 } from 'three';
import { material } from '../printcell/arm.js';

const X = new Vector3(-1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, -1), D = Math.PI / 180;
const JOINTS = [[[0, 0, 0], Z], [[330, 0, 645], Y], [[1150, 0, 0], Y], [[0, 0, 115], X], [[1220, 0, 0], Y], [[0, 0, 0], X]]; // place in the previous link, axis
export const LIMITS = [[-110, 110], [-140, -5], [-120, 168], [-350, 350], [-105, 96], [-350, 350]].map((l) => l.map((v) => v * D)); // set on the lab's controller
export const RAIL = { now: 1935, from: -154, to: 3680, base: 689 }, HOME = [0, -100, 100, 1, 0, 0].map((v) => v * D); // start and end pose of the program
// The program keeps the nozzle straight down (A 0, B 90, C 0). With the calibrated tool frame, wrist centre and wrist direction are the same everywhere:
const WRIST = [-508.30704, 2.69226, 386.98365], R = [[0.9999956, 0.00052028, -0.00291985], [0, 0.98449278, 0.17542512], [0.00296585, -0.17542435, 0.98448845]];

/** joint angles for a nozzle position in the cell; closed form */
export function solve(x, y, z, q) {
  const wx = x + WRIST[0], wy = y + WRIST[1] - RAIL.now, wz = z + WRIST[2] - RAIL.base, a1 = -Math.atan2(wy, wx), c = Math.cos(a1), s = Math.sin(a1), u = c * wx - s * wy - 330, v = 645 - wz, L3 = Math.hypot(1220, 115), k = (u * u + v * v - 1150 * 1150 - L3 * L3) / (2 * 1150 * L3);
  if (Math.abs(k) > 1) return false; const g = Math.acos(k), a3 = g + Math.atan2(115, 1220), a2 = Math.atan2(v, u) - Math.atan2(L3 * Math.sin(g), 1150 + L3 * Math.cos(g)), t = a2 + a3, ct = Math.cos(t), st = Math.sin(t);
  const row = (i, j) => (i === 0 ? ct * (c * R[0][j] - s * R[1][j]) - st * R[2][j] : i === 1 ? s * R[0][j] + c * R[1][j] : st * (c * R[0][j] - s * R[1][j]) + ct * R[2][j]), b = -Math.acos(Math.min(1, Math.max(-1, row(0, 0)))), sb = Math.sin(b);
  q[0] = a1; q[1] = a2; q[2] = a3; q[3] = -Math.atan2(row(1, 0) / sb, -row(2, 0) / sb); q[4] = b; q[5] = -Math.atan2(row(0, 1) / sb, row(0, 2) / sb); return true;
}

function unpack(q, buf, at) { // running sums of zigzag differences, low bytes then high bytes
  const { nv, ni } = q, B = new Uint8Array(buf, at), z = (u) => (u >>> 1) ^ -(u & 1), pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), occ = new Float32Array(nv), idx = new Uint16Array(ni);
  for (let k = 0; k < 3; k++) { const f = ((q.max[k] - q.min[k]) / 65535) * q.s[k], c = q.p + k * nv, d = q.n + k * nv; for (let i = 0, v = 0, w = 0; i < nv; i++) { v += z(B[c + i] | (B[c + 3 * nv + i] << 8)); pos[i * 3 + k] = q.min[k] + v * f; w += z(B[d + i]); nor[i * 3 + k] = (w * 2) / 127; } }
  for (let i = 0, v = 0, c = q.n + 3 * nv; i < nv; i++) { v += z(B[c + i]); occ[i] = Math.min(1, v / 127); }
  for (let i = 0, h = 0; i < ni; i++) { const c = B[q.i + i] | (B[q.i + ni + i] << 8); idx[i] = h - c; if (!c) h++; }
  return { pos, nor, occ, idx };
}

export function buildRobot({ head, buf, at }) {
  const cell = new Group(), base = new Group(), links = [base]; base.position.set(0, RAIL.now, RAIL.base); cell.add(base); let p = base;
  for (const [o] of JOINTS) { const g = new Group(); g.position.fromArray(o); p.add(g); links.push(g); p = g; }
  const tool = new Group(); p.add(tool); tool.matrixAutoUpdate = false; const nodes = { cell, head: tool, ...Object.fromEntries(links.map((g, i) => [`link_${i}`, g])) }, rot = new Quaternion();
  for (const q of head.parts) {
    const g = new BufferGeometry(), { pos, nor, occ, idx } = unpack(q, buf, at); g.setAttribute('position', new BufferAttribute(pos, 3)); g.setAttribute('normal', new BufferAttribute(nor, 3)); g.setAttribute('aOcc', new BufferAttribute(occ, 1)); g.setIndex(new BufferAttribute(idx, 1));
    const m = new Mesh(g, material(q.mat)); m.name = q.name; m.castShadow = m.receiveShadow = true; nodes[q.node].add(m);
  }
  const pose = (q) => { for (let i = 0; i < 6; i++) links[i + 1].quaternion.copy(rot.setFromAxisAngle(JOINTS[i][1], q[i])); };
  // the head hangs on the flange; its place there follows from any one pose of the program
  const q = new Float64Array(6), tip = [2100, 1700, 900]; solve(...tip, q); pose(q); cell.updateMatrixWorld(true); tool.matrix.copy(links[6].matrixWorld).invert().multiply(new Matrix4().makeTranslation(...tip)); tool.matrixWorldNeedsUpdate = true;
  return { cell, base, links, tool, nodes, pose, hose: hose(links, tool, cell) };
}

// Pellet hose: from the turntable over the forearm to the inlet of the extruder; it follows the arm. [node, point, direction, pull before, pull after]
function hose(links, tool, cell) {
  const N = 72, S = 10, r = 21, A = [[links[1], [-440, 0, 790], [0, 0, 1], 0, 900], [links[3], [-340, 0, 300], [1, 0, 0], 1050, 330], [links[3], [560, 0, 285], [1, 0, 0], 330, 420], [tool, [76, 4, 616], [0, 0, -1], 420, 0]], P = A.map(() => new Vector3()), T = A.map(() => new Vector3());
  const pos = new Float32Array(N * S * 3), nor = new Float32Array(N * S * 3), idx = []; for (let i = 0; i < N - 1; i++) for (let j = 0; j < S; j++) { const a = i * S + j, b = i * S + ((j + 1) % S); idx.push(a, b, a + S, b, b + S, a + S); }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(pos, 3)); g.setAttribute('normal', new BufferAttribute(nor, 3)); g.setIndex(idx);
  const mesh = new Mesh(g, new MeshStandardMaterial({ color: 0x868b94, roughness: 0.62, metalness: 0.05, envMapIntensity: 0.7 })); mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true; cell.add(mesh);
  const c = Array.from({ length: N }, () => new Vector3()), t = new Vector3(), u = new Vector3(), w = new Vector3(), d = new Vector3(), segs = [30, 12, N - 42];
  return { mesh, update() {
    A.forEach(([n, p, v], i) => { P[i].set(...p).applyMatrix4(n.matrixWorld); T[i].set(...v).transformDirection(n.matrixWorld); }); let k = 0;
    for (let i = 0; i < 3; i++) { const n = segs[i], a = A[i][4], b = A[i + 1][3], last = i === 2; for (let j = 0; j < n; j++) { const f = j / (last ? n - 1 : n), f2 = f * f, f3 = f2 * f; c[k++].set(0, 0, 0).addScaledVector(P[i], 2 * f3 - 3 * f2 + 1).addScaledVector(T[i], (f3 - 2 * f2 + f) * a).addScaledVector(P[i + 1], 3 * f2 - 2 * f3).addScaledVector(T[i + 1], (f3 - f2) * b); } }
    for (let i = 0; i < N; i++) {
      t.subVectors(c[Math.min(N - 1, i + 1)], c[Math.max(0, i - 1)]).normalize(); if (!i) { u.set(0, 1, 0); } u.addScaledVector(t, -u.dot(t)).normalize(); w.crossVectors(t, u);
      for (let j = 0; j < S; j++) { const a = (2 * Math.PI * j) / S, q = (i * S + j) * 3; d.set(0, 0, 0).addScaledVector(u, Math.cos(a)).addScaledVector(w, Math.sin(a)); nor[q] = d.x; nor[q + 1] = d.y; nor[q + 2] = d.z; pos[q] = c[i].x + d.x * r; pos[q + 1] = c[i].y + d.y * r; pos[q + 2] = c[i].z + d.z * r; }
    }
    g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true;
  }, path: c };
}
