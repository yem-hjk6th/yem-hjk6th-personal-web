// Paste strands: a centre line with rounded corners, swept with the profile of a pressed bead. The front end is where the nozzle stands.
import { BufferAttribute, BufferGeometry, MeshDepthMaterial, MeshLambertMaterial, MeshStandardMaterial, RGBADepthPacking } from 'three';

/** corners of a path replaced by arcs of radius r (smaller where the sides are short) -> [[x, y], ...] */
export function rounded(pts, r, closed = false) {
  const n = pts.length, out = closed ? [] : [pts[0]], seg = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
  for (let i = closed ? 0 : 1; i < (closed ? n : n - 1); i++) {
    const a = pts[(i + n - 1) % n], b = pts[i], c = pts[(i + 1) % n], la = seg(a, b), lc = seg(b, c), ux = (a[0] - b[0]) / la, uy = (a[1] - b[1]) / la, vx = (c[0] - b[0]) / lc, vy = (c[1] - b[1]) / lc, cos = ux * vx + uy * vy, ang = Math.acos(Math.max(-1, Math.min(1, cos)));
    if (ang > 3.1) { if (ang < 3.1415) out.push(b); continue; }
    const cut = Math.min(r / Math.tan(ang / 2), la * 0.48, lc * 0.48), R = cut * Math.tan(ang / 2), bx = ux + vx, by = uy + vy, bl = Math.hypot(bx, by) || 1, h = R / Math.sin(ang / 2), cx = b[0] + (bx / bl) * h, cy = b[1] + (by / bl) * h, turn = Math.PI - ang, m = Math.max(2, Math.ceil(turn / 0.36));
    let a0 = Math.atan2(b[1] + uy * cut - cy, b[0] + ux * cut - cx), a1 = Math.atan2(b[1] + vy * cut - cy, b[0] + vx * cut - cx); while (a1 - a0 > Math.PI) a1 -= 2 * Math.PI; while (a1 - a0 < -Math.PI) a1 += 2 * Math.PI;
    for (let k = 0; k <= m; k++) { const t = a0 + ((a1 - a0) * k) / m; out.push([cx + R * Math.cos(t), cy + R * Math.sin(t)]); }
  }
  if (!closed) out.push(pts[n - 1]); else out.push(out[0]);
  return out;
}
// both ends of an open path are rounded: a few extra points there, each with its own thickness
const CAP = [[0, 0.05], [0.25, 0.45], [0.7, 0.7], [1.4, 0.89], [2.4, 1]];
function capped(p, r) {
  const end = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), f = Math.min(1, (l * 0.96) / (2.4 * r)); return CAP.map(([d, k]) => [a[0] + ((b[0] - a[0]) / l) * d * r * f, a[1] + ((b[1] - a[1]) / l) * d * r * f, k]); }, n = p.length;
  return [...end(p[0], p[1]), ...p.slice(1, n - 1).map((q) => [q[0], q[1], 1]), ...end(p[n - 1], p[n - 2]).reverse()];
}
const dedupe = (p) => p.filter((q, i) => !i || Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) > 1e-3);

// across (in half widths) and up (in layer heights); the sides bulge as paste does under the nozzle
const PROFILE = [[-0.84, 0], [-1, 0.34], [-0.98, 0.66], [-0.76, 0.93], [-0.36, 1.03], [0.36, 1.03], [0.76, 0.93], [0.98, 0.66], [1, 0.34], [0.84, 0]], M = PROFILE.length;
const NORMAL = PROFILE.map((_, i) => { const a = PROFILE[Math.max(0, i - 1)], b = PROFILE[Math.min(M - 1, i + 1)], x = b[1] - a[1], y = -(b[0] - a[0]) * 1.2, l = Math.hypot(x, y); return [-x / l, -y / l]; });

/** layers: [[[x, y], ...], ...] in printing order; -> geometry, running length s at every ring, and the path for the nozzle */
export function strandGeometry(layers, { half, height, z0 = 0 }) {
  const rings = []; let s = 0;
  layers.forEach((raw, l) => {
    const q = dedupe(raw), shut = Math.hypot(q[0][0] - q[q.length - 1][0], q[0][1] - q[q.length - 1][1]) < 1e-3, p = shut ? q : capped(q, half / 2.5), n = p.length; if (l) s += 0.01;
    for (let i = 0; i < n; i++) {
      if (i) s += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); const a = p[i ? i - 1 : shut ? n - 2 : 0], b = p[i < n - 1 ? i + 1 : shut ? 1 : n - 1], c = p[i];
      let ax = c[0] - a[0], ay = c[1] - a[1], bx = b[0] - c[0], by = b[1] - c[1]; const la = Math.hypot(ax, ay), lb = Math.hypot(bx, by); if (la) { ax /= la; ay /= la; } else { ax = bx / lb; ay = by / lb; } if (lb) { bx /= lb; by /= lb; } else { bx = ax; by = ay; }
      const tx = ax + bx, ty = ay + by, t = Math.hypot(tx, ty) || 1, k = Math.min(1.35, 1 / Math.max(0.5, Math.sqrt((1 + ax * bx + ay * by) / 2)));
      rings.push([c[0], c[1], tx / t, ty / t, k, s, l, i === n - 1 ? 1 : 0, c[2] ?? 1]);
    }
  });
  const R = rings.length, pos = new Float32Array(R * M * 3), nor = new Int8Array(R * M * 4), mid = new Float32Array(R * M * 4), idx = new Uint32Array((R - layers.length) * (M - 1) * 6); let q = 0; const first = new Uint32Array(R);
  rings.forEach(([x, y, tx, ty, k, S, l, end, cap], i) => {
    for (let j = 0; j < M; j++) { const v = i * M + j, [a, u] = PROFILE[j], [na, nu] = NORMAL[j], w = a * half * k * cap; pos[v * 3] = x + ty * w; pos[v * 3 + 1] = y - tx * w; pos[v * 3 + 2] = z0 + (l + 0.45 + (u - 0.45) * cap) * height; nor[v * 4] = ty * na * 127; nor[v * 4 + 1] = -tx * na * 127; nor[v * 4 + 2] = nu * 127; mid[v * 4] = x; mid[v * 4 + 1] = y; mid[v * 4 + 2] = z0 + l * height; mid[v * 4 + 3] = S; }
    first[i] = q; if (!end) for (let j = 0; j < M - 1; j++) { const a = i * M + j, b = a + M; idx[q++] = a; idx[q++] = a + 1; idx[q++] = b; idx[q++] = b; idx[q++] = a + 1; idx[q++] = b + 1; }
  });
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(pos, 3)); g.setAttribute('normal', new BufferAttribute(nor, 4, true)); g.setAttribute('aMid', new BufferAttribute(mid, 4)); g.setIndex(new BufferAttribute(idx, 1));
  const S = Float32Array.from(rings, (r) => r[5]);
  return {
    geometry: g, length: s, rings, S,
    /** strand laid up to length u: index range, and the point where it ends */
    cut(u, out) { let a = 0, b = R - 1; while (a < b) { const m = (a + b + 1) >> 1; if (S[m] <= u) a = m; else b = m - 1; } const A = rings[a], B = rings[Math.min(R - 1, a + 1)], w = A[6] !== B[6] || a === R - 1 ? 0 : Math.min(1, (u - A[5]) / Math.max(1e-6, B[5] - A[5])); out.set(A[0] + (B[0] - A[0]) * w, A[1] + (B[1] - A[1]) * w, z0 + (A[6] + 1) * height); g.setDrawRange(0, a >= R - 1 ? idx.length : first[a] + (A[7] ? 0 : (M - 1) * 6)); return A[6]; },
  };
}

// the last millimetres before the nozzle taper off, and everything after it folds into the end point
const REVEAL = /* glsl */ `
  float past = step(uEnd.w, aMid.w), tail = clamp((uEnd.w - aMid.w) / uNose, 0., 1.), slim = mix(sqrt(tail * (2. - tail)), 0., past); vec2 axis = mix(aMid.xy, uEnd.xy, past);
  transformed.xy = axis + (transformed.xy - aMid.xy) * slim; transformed.z = aMid.z + (transformed.z - aMid.z) * mix(.55 + .45 * slim, .5, past);`;
export function strandMaterial({ key, uniforms, decl = '', color = '', normal = '', light = '', vertex = '', matt = false, ...look }) {
  const own = { uEnd: { value: null }, uNose: { value: 3.2 }, ...uniforms }, m = matt ? new MeshLambertMaterial(look) : new MeshStandardMaterial({ roughness: 0.86, metalness: 0, ...look }), depth = new MeshDepthMaterial({ depthPacking: RGBADepthPacking });
  m.customProgramCacheKey = () => `strand ${key}`; depth.customProgramCacheKey = () => 'strand depth';
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, own);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 aMid; uniform vec4 uEnd; uniform float uNose; varying vec4 vAt; varying vec3 vN0;\n${decl}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${REVEAL}\n${vertex}\nvAt = vec4(transformed, uEnd.w - aMid.w); vN0 = normal;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n#define PIXEL\nvarying vec4 vAt; varying vec3 vN0; float mycoRough = 1.;\n${decl}`).replace('#include <color_fragment>', `#include <color_fragment>\n${color}`).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor *= mycoRough;').replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${normal}`).replace('#include <opaque_fragment>', `${light}\n#include <opaque_fragment>`);
  };
  depth.onBeforeCompile = (s) => { s.uniforms.uEnd = own.uEnd; s.uniforms.uNose = own.uNose; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aMid; uniform vec4 uEnd; uniform float uNose;').replace('#include <begin_vertex>', `#include <begin_vertex>\n${REVEAL}`); };
  return { material: m, depth, uniforms: own };
}
