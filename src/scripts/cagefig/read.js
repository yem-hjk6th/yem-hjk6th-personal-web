// cages.bin: positions, normals, occlusion and indices as running differences (layout as in the head model's v2). -> { name: BufferGeometry }
import { BufferAttribute, BufferGeometry } from 'three';

export function readCages({ head, buf, at }) {
  const B = new Uint8Array(buf, at), z = (u) => (u >>> 1) ^ -(u & 1), out = {};
  for (const { name, p, n, i, s, nv, ni, min, max } of head.parts) {
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), occ = new Float32Array(nv), idx = new Uint16Array(ni);
    for (let a = 0; a < 3; a++) {
      const f = ((max[a] - min[a]) / 65535) * s[a];
      for (let k = 0, v = 0, c = p + a * nv; k < nv; k++) { v += z(B[c + k] | (B[c + 3 * nv + k] << 8)); pos[k * 3 + a] = min[a] + v * f; }
      for (let k = 0, v = 0, c = n + a * nv; k < nv; k++) { v += z(B[c + k]); nor[k * 3 + a] = v / 63.5; }
    }
    for (let k = 0, v = 0, c = n + 3 * nv; k < nv; k++) { v += z(B[c + k]); occ[k] = v / 127; }
    for (let k = 0, h = 0; k < ni; k++) { const c = B[i + k] | (B[i + ni + k] << 8); idx[k] = h - c; if (!c) h++; }
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(pos, 3)); g.setAttribute('normal', new BufferAttribute(nor, 3)); g.setAttribute('aOcc', new BufferAttribute(occ, 1)); g.setIndex(new BufferAttribute(idx, 1)); out[name] = g;
  }
  return out;
}
