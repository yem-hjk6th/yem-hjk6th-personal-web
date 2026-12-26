// The six-axis arm and the print head: geometry from cell_model.bin (own model), joints as in the robot's kinematic chain. Units: mm.
import { BufferAttribute, BufferGeometry, Color, Group, InstancedMesh, Matrix4, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, Quaternion, IcosahedronGeometry, Vector3 } from 'three';

const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1), neg = (v) => v.clone().negate();
const TURN = new Quaternion().setFromAxisAngle(Y, Math.PI / 2); // flange frame at the wrist
export const JOINTS = [ // origin in the previous link, axis
  [[0, 0, 229.7], neg(Z)], [[25, 0, 170.3], Y], [[560, -4.5, 0], Y], [[215, 4.5, 25], neg(X)], [[300, -3.25, 0], Y], [[90, 3.25, 0], neg(Z), TURN],
];
export const TIP = new Vector3(225.55, -0.6, 72.83); // nozzle tip in the flange frame

export const LOOK = {
  cast: { color: 0x858992, roughness: 0.42, metalness: 0.35 },
  cover: { color: 0x45484f, roughness: 0.6, metalness: 0.2 },
  steel: { color: 0x9a9da3, roughness: 0.32, metalness: 0.95 },
  printed: { color: 0x8f9196, roughness: 0.62, metalness: 0 },
  black: { color: 0x1d1e22, roughness: 0.45, metalness: 0.15 },
  glass: { color: 0x0a1424, roughness: 0.06, metalness: 0.1, emissive: 0x16305c, emissiveIntensity: 0.6 },
  clear: { color: 0xcfd6df, roughness: 0.08, metalness: 0, transparent: true, opacity: 0.16, depthWrite: false },
  pellet: { color: 0xe3ad3a, roughness: 0.42, metalness: 0.05 },
  screw: { color: 0xb8bbc1, roughness: 0.28, metalness: 0.95 },
};
export const materials = {}; // shared by the figures of one page. Every renderer leaves a listener on them, so they must not outlive the page: they would keep all its canvases in memory
if (typeof document !== 'undefined') document.addEventListener('astro:before-swap', () => { for (const k of Object.keys(materials)) delete materials[k]; });
export function material(name) {
  if (materials[name]) return materials[name];
  const M = name === 'glass' ? MeshPhysicalMaterial : MeshStandardMaterial, m = new M({ ...LOOK[name] });
  // baked ambient occlusion (vertex attribute) darkens every light that reaches the part
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aOcc; varying float vOcc;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOcc = aOcc;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vOcc;').replace('#include <opaque_fragment>', 'outgoingLight *= mix(.12, 1., vOcc * vOcc);\n#include <opaque_fragment>');
  };
  return (materials[name] = m);
}

// part arrays: v1 as they are, v2 as running sums of zigzag differences (low bytes, then high bytes)
function plain(q, buf, at) {
  const P = new Uint16Array(buf, at + q.p, q.nv * 4), N = new Int8Array(buf, at + q.n, q.nv * 4), pos = new Float32Array(q.nv * 3), nor = new Float32Array(q.nv * 3), occ = new Float32Array(q.nv);
  for (let i = 0; i < q.nv; i++) { for (let k = 0; k < 3; k++) { pos[i * 3 + k] = q.min[k] + (P[i * 4 + k] / 65535) * (q.max[k] - q.min[k]); nor[i * 3 + k] = N[i * 4 + k] / 127; } occ[i] = P[i * 4 + 3] / 65535; }
  return { pos, nor, occ, idx: new Uint16Array(buf, at + q.i, q.ni) };
}
function coded(q, buf, at) {
  const { nv, ni } = q, B = new Uint8Array(buf, at), z = (u) => (u >>> 1) ^ -(u & 1), pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), occ = new Float32Array(nv), idx = new Uint16Array(ni);
  for (let k = 0; k < 3; k++) { const f = ((q.max[k] - q.min[k]) / 65535) * q.s[k], c = q.p + k * nv, d = q.n + k * nv; for (let i = 0, v = 0, w = 0; i < nv; i++) { v += z(B[c + i] | (B[c + 3 * nv + i] << 8)); pos[i * 3 + k] = q.min[k] + v * f; w += z(B[d + i]); nor[i * 3 + k] = (w * 2) / 127; } }
  for (let i = 0, v = 0, c = q.n + 3 * nv; i < nv; i++) { v += z(B[c + i]); occ[i] = Math.min(1, v / 127); }
  for (let i = 0, h = 0; i < ni; i++) { const c = B[q.i + i] | (B[q.i + ni + i] << 8); idx[i] = h - c; if (!c) h++; }
  return { pos, nor, occ, idx };
}

export function buildArm({ head, buf, at }) {
  const root = new Group(), links = [root]; let p = root;
  for (const [o, , turn] of JOINTS) { const g = new Group(); g.position.fromArray(o); if (turn) g.quaternion.copy(turn); p.add(g); links.push(g); p = g; }
  const tool = new Group(); tool.position.copy(TIP); tool.quaternion.copy(TURN).invert(); p.add(tool);
  const nodes = Object.fromEntries(links.map((g, i) => [`link_${i}`, g])); nodes.head = tool;
  const parts = [];
  for (const q of head.parts) {
    if (q.inst) {
      const m = new InstancedMesh(new IcosahedronGeometry(q.r, 1), material('pellet'), q.inst.length), M = new Matrix4(), c = new Color();
      m.geometry.setAttribute('aOcc', new BufferAttribute(new Float32Array(m.geometry.attributes.position.count).fill(1), 1));
      q.inst.forEach((v, i) => { m.setMatrixAt(i, M.makeTranslation(...v)); const k = 0.82 + 0.3 * ((i * 0.61803) % 1); m.setColorAt(i, c.setRGB(k, k, k)); });
      m.name = q.name; nodes[q.node].add(m); parts.push(m); continue;
    }
    const g = new BufferGeometry(), { pos, nor, occ, idx } = q.s ? coded(q, buf, at) : plain(q, buf, at);
    g.setAttribute('position', new BufferAttribute(pos, 3)); g.setAttribute('normal', new BufferAttribute(nor, 3)); g.setAttribute('aOcc', new BufferAttribute(occ, 1)); g.setIndex(new BufferAttribute(idx, 1));
    const m = new Mesh(g, material(q.mat)); m.name = q.name; m.castShadow = q.mat !== 'clear' && q.mat !== 'glass'; m.receiveShadow = q.mat !== 'clear';
    if (q.mat === 'clear') m.renderOrder = 5;
    nodes[q.node].add(m); parts.push(m);
  }
  const rot = new Quaternion();
  return {
    root, tool, nodes, parts,
    pose(q) { JOINTS.forEach(([, axis, turn], i) => { rot.setFromAxisAngle(axis, q[i]); if (turn) links[i + 1].quaternion.copy(turn).multiply(rot); else links[i + 1].quaternion.copy(rot); }); },
  };
}
