// Reads scan.bin and mount.bin. Columns are stored as differences, 16-bit numbers with the high bytes first;
// a triangle corner is stored as its distance from the highest point number so far. World of the figure: mm, z up, the axis of the barrel is
// x = y = 0, the tip of the nozzle z = 0. Everything is turned by half a turn about that axis, so that the studio light falls on the side with the cables.
import { BufferAttribute, BufferGeometry, Data3DTexture, LinearFilter, RedFormat } from 'three';
import { loadPack } from '../printcell/pack.js';

const column8 = (b, at, n) => { const o = new Uint8Array(n), s = new Uint8Array(b, at, n); let v = 0; for (let i = 0; i < n; i++) { v = (v + s[i]) & 255; o[i] = v; } return o; };
const column16 = (b, at, n) => { const o = new Uint16Array(n), s = new Uint8Array(b, at, n * 2); let v = 0; for (let i = 0; i < n; i++) { v = (v + (s[i] << 8) + s[n + i]) & 65535; o[i] = v; } return o; };

/** -> { name: { n, at: Float32Array, nrm: Int8Array, index?: Uint16Array, <bytes> }, ... } */
export async function load(url, signal) {
  const { head, buf, at } = await loadPack(url, signal), move = [-head.axis[0], -head.axis[1], 129.683], parts = {};
  for (const e of head.parts) {
    const { n } = e, pos = new Float32Array(n * 3), out = { n, at: pos };
    e.pos.forEach((o, k) => { const c = column16(buf, at + o, n); const turn = k < 2 ? -1 : 1; for (let i = 0; i < n; i++) pos[i * 3 + k] = turn * (c[i] * e.step + e.lo[k] + move[k]); });
    const [a, b] = e.nrm.map((o) => new Int8Array(column8(buf, at + o, n).buffer)), nrm = new Int8Array(n * 4); // octahedral, two bytes -> three
    for (let i = 0; i < n; i++) { let x = a[i] / 127, y = b[i] / 127; const z = 1 - Math.abs(x) - Math.abs(y); if (z < 0) { const t = x; x = (1 - Math.abs(y)) * (t < 0 ? -1 : 1); y = (1 - Math.abs(t)) * (y < 0 ? -1 : 1); } const l = 127 / Math.hypot(x, y, z); nrm[i * 4] = -x * l; nrm[i * 4 + 1] = -y * l; nrm[i * 4 + 2] = z * l; }
    out.nrm = nrm;
    for (const k of ['ao', 'new', 'gone', 'kind']) if (e[k]) out[k] = column8(buf, at + e[k][0], n);
    if (e.t) { const m = e.t * 3, s = new Uint8Array(buf, at + e.idx, m * 2), index = new Uint16Array(m); let top = 0; for (let i = 0; i < m; i++) { const v = top - ((s[i] << 8) + s[m + i]); index[i] = v; if (v === top) top += 1; } out.index = index; }
    parts[e.name] = out;
  }
  if (head.field) { const f = head.field, [x, y, z] = f.n, flat = x * y, bytes = column8(buf, at + f.at, flat * z); for (let k = 0; k < z; k++) bytes.subarray(k * flat, (k + 1) * flat).reverse(); parts.field = { n: f.n, lo: f.lo.map((v, k) => (k < 2 ? -(v + move[k] + (f.n[k] - 1) * f.step) : v + move[k])), step: f.step, zero: f.zero, per: f.per, bytes }; }
  return parts;
}

export function solid(p) {
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(p.at, 3)); g.setAttribute('normal', new BufferAttribute(p.nrm, 4, true));
  if (p.ao) g.setAttribute('ao', new BufferAttribute(p.ao, 1, true)); if (p.new) { g.setAttribute('fresh', new BufferAttribute(p.new, 1)); g.setAttribute('gone', new BufferAttribute(p.gone, 1)); }
  if (p.index) g.setIndex(new BufferAttribute(p.index, 1)); return g;
}

export function volume(f) { const t = new Data3DTexture(f.bytes, ...f.n); t.format = RedFormat; t.minFilter = t.magFilter = LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t; }

/** Room around the machine: value(p) is the distance to the scan where the ball can be, and falls on through 0 into the machine. */
export function room(f) {
  const [nx, ny, nz] = f.n, at = (i, j, k) => f.bytes[i + nx * (j + ny * k)], hold = (v, n) => Math.max(0, Math.min(n - 1.001, v));
  return (x, y, z) => {
    const a = hold((x - f.lo[0]) / f.step, nx), b = hold((y - f.lo[1]) / f.step, ny), c = hold((z - f.lo[2]) / f.step, nz), i = a | 0, j = b | 0, k = c | 0, u = a - i, v = b - j, w = c - k;
    const m = (s, t, q) => s + (t - s) * q, q = (kk) => m(m(at(i, j, kk), at(i + 1, j, kk), u), m(at(i, j + 1, kk), at(i + 1, j + 1, kk), u), v); return m(q(k), q(k + 1), w) / f.per - f.zero;
  };
}

/** Nearest point of the simplified scan, exact on its triangles: near(p) -> { d, at: [x, y, z] }. Triangles are kept in cells of 8 mm. */
export function nearest(p, lo, hi, cell = 8) {
  const { at, index } = p, n = lo.map((v, k) => Math.ceil((hi[k] - v) / cell)), cells = new Map(), key = (i, j, k) => i + n[0] * (j + n[1] * k), T = index.length / 3, seen = new Uint32Array(T); let turn = 0;
  for (let t = 0; t < T; t++) {
    const a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9]; for (let c = 0; c < 3; c++) for (let k = 0; k < 3; k++) { const v = at[index[t * 3 + c] * 3 + k]; if (v < a[k]) a[k] = v; if (v > b[k]) b[k] = v; }
    if (a.some((v, k) => v > hi[k]) || b.some((v, k) => v < lo[k])) continue;
    const r = [0, 1, 2].map((k) => [Math.max(0, Math.floor((a[k] - lo[k]) / cell)), Math.min(n[k] - 1, Math.floor((b[k] - lo[k]) / cell))]);
    for (let i = r[0][0]; i <= r[0][1]; i++) for (let j = r[1][0]; j <= r[1][1]; j++) for (let k = r[2][0]; k <= r[2][1]; k++) { const q = key(i, j, k), l = cells.get(q); if (l) l.push(t); else cells.set(q, [t]); }
  }
  const best = { d: 0, at: [0, 0, 0] };
  const point = (px, py, pz, t) => { // closest point of a triangle (Ericson, Real-Time Collision Detection)
    const A = index[t * 3] * 3, B = index[t * 3 + 1] * 3, C = index[t * 3 + 2] * 3, ax = at[A], ay = at[A + 1], az = at[A + 2], abx = at[B] - ax, aby = at[B + 1] - ay, abz = at[B + 2] - az, acx = at[C] - ax, acy = at[C + 1] - ay, acz = at[C + 2] - az;
    const apx = px - ax, apy = py - ay, apz = pz - az, d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz; let v = 0, w = 0;
    if (d1 > 0 || d2 > 0) {
      const bpx = apx - abx, bpy = apy - aby, bpz = apz - abz, d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz;
      if (d3 >= 0 && d4 <= d3) v = 1; else {
        const vc = d1 * d4 - d3 * d2;
        if (vc <= 0 && d1 >= 0 && d3 <= 0) v = d1 / (d1 - d3); else {
          const cpx = apx - acx, cpy = apy - acy, cpz = apz - acz, d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz;
          if (d6 >= 0 && d5 <= d6) w = 1; else {
            const vb = d5 * d2 - d1 * d6;
            if (vb <= 0 && d2 >= 0 && d6 <= 0) w = d2 / (d2 - d6); else { const va = d3 * d6 - d5 * d4; if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { w = (d4 - d3) / (d4 - d3 + d5 - d6); v = 1 - w; } else { const q = 1 / (va + vb + vc); v = vb * q; w = vc * q; } }
          }
        }
      }
    }
    const x = ax + abx * v + acx * w, y = ay + aby * v + acy * w, z = az + abz * v + acz * w, d = (px - x) ** 2 + (py - y) ** 2 + (pz - z) ** 2; if (d < best.d) { best.d = d; best.at = [x, y, z]; }
  };
  return (x, y, z) => { // rings of cells around the point until no nearer one can come
    best.d = Infinity; turn += 1; const c = [x, y, z].map((v, k) => Math.floor((v - lo[k]) / cell));
    for (let r = 0; r < 24; r++) {
      if (r > 1 && Math.sqrt(best.d) < (r - 1) * cell) break;
      for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) for (let k = -r; k <= r; k++) {
        if (Math.max(Math.abs(i), Math.abs(j), Math.abs(k)) !== r) { k = r - 1; continue; } // only the shell: jump over its inside
        const a = c[0] + i, b = c[1] + j, e = c[2] + k; if (a < 0 || b < 0 || e < 0 || a >= n[0] || b >= n[1] || e >= n[2]) continue;
        const l = cells.get(key(a, b, e)); if (l) for (const t of l) if (seen[t] !== turn) { seen[t] = turn; point(x, y, z, t); }
      }
    }
    return { d: Math.sqrt(best.d), at: best.at };
  };
}
