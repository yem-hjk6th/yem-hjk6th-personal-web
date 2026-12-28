// The strand beside the Work list.
// One thick gold strand (the printed bead) runs out of the rule above the project in view and, beside the list,
// takes the shape of that project: print path, Hilbert path, column, clay coil, bending wood strip, robot arm,
// curved layers, station roof, stair of a timber corner, point-cloud chair, bellows lying down, printed panel under a scanner. Neighbouring projects share a shape, so each change is one quick morph.
// Ink (white) = the object around it, blue = what is being measured, gold = the strand. Plain canvas 2D.

const N = 720;            // points of the strand inside the drawing
const LEAD = 70;          // points of the lead-in from the list rule
const TAU = Math.PI * 2;
const GOLD = '#F2C14E', TURN = Array.from({ length: 9 }, (_, i) => `rgb(${[[111, 242], [86, 193], [32, 78]].map(([a, b]) => Math.round(a + ((b - a) * i) / 8)).join()})`), GOLD_D = '#A87C1C', GOLD_L = '#FFE7A6', GOLD_B = '#6F5620';
const INK = '#F2F2F2', BLUE = '#A3C8FF', BG = '#000000';

const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
// Desktop fade: the canvas is opaque while the Work list's bottom edge is below FADE_START of the viewport height and transparent once it is above FADE_END.
const FADE_START = 0.22, FADE_END = 0.04;
const lerp = (a, b, u) => a + (b - a) * u;
const ease = (u) => { u = clamp(u); return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2; };
const soft = (u) => u * u * (3 - 2 * u); // calmer than ease: half its top speed
const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
// smooth 1-D value noise in [-1, 1]
const noise = (x, seed) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return lerp(hash(i + seed * 57.3), hash(i + 1 + seed * 57.3), u) * 2 - 1; };

// equal arc-length resampling of [[x, y, z?, m?], ...] to n points -> Float32Array n*3, with
// .m: the material coordinate of each sample (the input's 4th value, or the arc length): the wobble is keyed to it, so laid strand keeps its wobble
// .vi: the (fractional) sample index of each input point, for ink hung on the strand
function resample(p, n) {
  const L = new Float64Array(p.length);
  for (let i = 1; i < p.length; i++) L[i] = L[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
  const out = new Float32Array(n * 3), T = L[p.length - 1] || 1, m = new Float32Array(n), mat = p[0].length > 3;
  for (let i = 0, j = 0; i < n; i++) {
    const s = (i / (n - 1)) * T;
    while (j < p.length - 2 && L[j + 1] < s) j++;
    const u = clamp((s - L[j]) / (L[j + 1] - L[j] || 1));
    out[i * 3] = lerp(p[j][0], p[j + 1][0], u); out[i * 3 + 1] = lerp(p[j][1], p[j + 1][1], u);
    out[i * 3 + 2] = lerp(p[j][2] || 0, p[j + 1][2] || 0, u);
    m[i] = mat ? lerp(p[j][3], p[j + 1][3], u) : s;
  }
  out.m = m; out.vi = Array.from(L, (l) => (l / T) * (n - 1));
  return out;
}
// a strand laid up to the fractional sample ih of a fixed, once-sampled path: laid samples never move; the ones past the head wait on it
const memo = {};
function laid(full, ih) {
  const n = full.length / 3, out = new Float32Array(n * 3), m = new Float32Array(n), i0 = Math.min(n - 1, Math.floor(ih)), i1 = Math.min(n - 1, i0 + 1), f = ih - i0;
  const hx = lerp(full[i0 * 3], full[i1 * 3], f), hy = lerp(full[i0 * 3 + 1], full[i1 * 3 + 1], f), hz = lerp(full[i0 * 3 + 2], full[i1 * 3 + 2], f), hm = lerp(full.m[i0], full.m[i1], f);
  out.set(full.subarray(0, (i0 + 1) * 3)); m.set(full.m.subarray(0, i0 + 1));
  for (let i = i0 + 1; i < n; i++) { out[i * 3] = hx; out[i * 3 + 1] = hy; out[i * 3 + 2] = hz; m[i] = hm; }
  out.m = m; return out;
}
// corner rounding (Chaikin)
function round(p, k = 2) {
  for (let r = 0; r < k; r++) {
    const q = [p[0]];
    for (let i = 0; i < p.length - 1; i++) {
      const a = p[i], b = p[i + 1];
      q.push([lerp(a[0], b[0], 0.25), lerp(a[1], b[1], 0.25), lerp(a[2] || 0, b[2] || 0, 0.25)], [lerp(a[0], b[0], 0.75), lerp(a[1], b[1], 0.75), lerp(a[2] || 0, b[2] || 0, 0.75)]);
    }
    q.push(p[p.length - 1]); p = q;
  }
  return p;
}
// every corner of a line turned with a radius r (at most half a side)
const bends = (p, r) => { const near = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.min(r, l / 2) / l; return a.map((v, i) => v + (b[i] - v) * k); }; return p.flatMap((q, i) => (i && i < p.length - 1 ? [near(q, p[i - 1]), near(q, p[i + 1])] : [q])); };
// orthographic view: turn az about the vertical, look down by el. World z is up. Returns [x, y(down), depth toward the eye]
const view = (az, el, cx = 0, cy = 0) => {
  const ca = Math.cos(az), sa = Math.sin(az), ce = Math.cos(el), se = Math.sin(el);
  return (x, y, z) => { const X = x * ca - y * sa, Y = x * sa + y * ca; return [cx + X, cy - z * ce - Y * se, -Y]; };
};
const ellipse = (P, r, z, a0 = 0, a1 = TAU, n = 40) => Array.from({ length: n + 1 }, (_, i) => { const a = lerp(a0, a1, i / n); return P(r * Math.cos(a), r * Math.sin(a), z); });

// ---- ink vocabulary: an item is { p: points, w: width factor, fill, close, c: colour, a: alpha, front: drawn over the strand }
const ink = (p, o = {}) => ({ p, w: 1, c: INK, a: 1, ...o });
const poly = (p, o = {}) => ink(p, { close: true, fill: BG, ...o });
const boxItems = (P, x0, y0, z0, x1, y1, z1, o = {}) => [
  poly([P(x0, y0, z0), P(x1, y0, z0), P(x1, y0, z1), P(x0, y0, z1)], o),
  poly([P(x1, y0, z0), P(x1, y1, z0), P(x1, y1, z1), P(x1, y0, z1)], o),
  poly([P(x0, y0, z1), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z1)], o),
];
// nozzle like the one in the cell photo: a square housing, a long steel barrel, a short tip. (x, y) = tip
function nozzle(x, y, s = 1, o = {}) {
  const q = (a) => a.map(([u, v]) => [x + u * s, y + v * s]);
  return [
    poly(q([[-0.1, -0.2], [0.1, -0.2], [0.1, -0.62], [-0.1, -0.62]]), o),
    ink(q([[0.05, -0.24], [0.05, -0.58]]), { w: 0.5, ...o }), ink(q([[0.075, -0.24], [0.075, -0.5]]), { w: 0.5, ...o }),
    poly(q([[-0.1, -0.2], [0.1, -0.2], [0.035, -0.04], [-0.035, -0.04]]), o),
    poly(q([[-0.2, -0.62], [0.2, -0.62], [0.2, -0.98], [-0.2, -0.98]]), o),
    poly(q([[0.2, -0.62], [0.29, -0.7], [0.29, -1.06], [0.2, -0.98]]), o), poly(q([[-0.2, -0.98], [-0.11, -1.06], [0.29, -1.06], [0.2, -0.98]]), o),
    ink(q([[-0.2, -0.74], [0.2, -0.74]]), { w: 0.6, ...o }), ink(q([[0.2, -0.74], [0.29, -0.82]]), { w: 0.6, ...o }), ink(q([[-0.12, -0.8], [-0.12, -0.92]]), { w: 0.6, ...o }), ink(q([[-0.04, -0.8], [-0.04, -0.92]]), { w: 0.6, ...o }),
  ];
}
const ring = (x, y, r, n = 18) => Array.from({ length: n + 1 }, (_, i) => [x + r * Math.cos((i / n) * TAU), y + r * Math.sin((i / n) * TAU)]);
function camera(x, y, ang, s = 1) {
  const c = Math.cos(ang), d = Math.sin(ang), q = (a) => a.map(([u, v]) => [x + (u * c - v * d) * s, y + (u * d + v * c) * s]);
  return [poly(q([[-0.19, -0.07], [0.0, -0.07], [0.0, 0.07], [-0.19, 0.07]])), poly(q([[0, -0.045], [0.07, -0.06], [0.07, 0.06], [0, 0.045]])),
    ink(q([[0.07, -0.06], [0.07, 0.06]]), { c: BLUE, w: 1.6 })];
}

// the chair of the 3D-vision project, as in pointloss.js: 0.94 high, z up, front toward -y: [x0, x1, y0, y1, z0, z1, backward lean per height]
const CHAIR = [
  [-0.23, 0.23, -0.22, 0.22, 0.43, 0.475, 0],
  ...[-0.21, 0.17].map((x) => [x, x + 0.04, -0.2, -0.16, 0, 0.43, 0]),
  ...[-0.22, 0.18].map((x) => [x, x + 0.04, 0.17, 0.21, 0, 0.94, 0.16]),
  [-0.18, 0.18, 0.18, 0.2, 0.8, 0.93, 0.16], [-0.18, 0.18, 0.18, 0.2, 0.64, 0.72, 0.16],
  [-0.17, 0.17, -0.19, -0.17, 0.2, 0.235, 0], [-0.2, -0.18, -0.16, 0.17, 0.14, 0.175, 0], [0.18, 0.2, -0.16, 0.17, 0.14, 0.175, 0],
];
const CUT = [0.5, 0.28, 0.82].map((v, _, a) => v / Math.hypot(...a)); // the planar cut takes the points farthest along this direction (as on the project page)
let chairMemo = null;
// 300 points spread evenly over the chair's surface (made once, on first use), their place along the cut, and where each lands on the floor
function chair() {
  if (chairMemo) return chairMemo;
  let sd = 7; const r = () => { sd = (sd + 0x6D2B79F5) | 0; let q = Math.imul(sd ^ (sd >>> 15), 1 | sd); q = (q + Math.imul(q ^ (q >>> 7), 61 | q)) ^ q; return ((q ^ (q >>> 14)) >>> 0) / 4294967296; };
  const faces = []; let A = 0;
  for (const [x0, x1, y0, y1, z0, z1, k] of CHAIR) for (let f = 0; f < 6; f++) {
    const d = [x1 - x0, y1 - y0, z1 - z0], a = f >> 1, [u, v] = [0, 1, 2].filter((i) => i !== a); A += d[u] * d[v];
    faces.push([A, () => { const q = [x0, y0, z0]; q[a] += f % 2 ? d[a] : 0; q[u] += r() * d[u]; q[v] += r() * d[v]; q[1] += k * Math.max(0, q[2] - 0.45); return q; }]);
  }
  const pool = Array.from({ length: 2400 }, () => { const s = r() * A; return faces.find((f) => f[0] >= s)[1](); });
  const dd = new Float64Array(pool.length).fill(1e9), P = []; let i = 0;
  for (let k = 0; k < 300; k++) { const c = pool[i]; P.push(c); let best = -1; for (let j = 0; j < pool.length; j++) { const p = pool[j], e = (p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2 + (p[2] - c[2]) ** 2; if (e < dd[j]) dd[j] = e; if (dd[j] > best) { best = dd[j]; i = j; } } }
  const key = P.map((p) => p[0] * CUT[0] + p[1] * CUT[1] + p[2] * CUT[2]);
  return (chairMemo = { P, key, sorted: [...key].sort((a, b) => a - b), land: P.map((p, j) => [p[0] * 1.3 + (hash(j) - 0.5) * 0.14, p[1] * 1.3 + (hash(j + 40) - 0.5) * 0.14]) });
}

// ---- the shapes. Each returns { s: strand points (Float32Array N*3), w: strand width factor, ctx: ink items }
const SHAPES = {
  // printing: the bed moves away row by row, the nozzle lays the strand
  'vision-guided-pellet-extrusion'(t) {
    // view centre x -0.06 -> -0.01 and bed half-width 0.92 -> 0.84 (round 3): the bed's far corner stayed 24 px inside the list's text column
    const W = 1.3, P = 0.25, R = P / 2, U = Math.PI * R, per = W + U, V = view(0.3, 0.66, -0.01, 0.46);
    const at = (s) => { const k = Math.floor(s / per), f = s - k * per, dir = k % 2 ? -1 : 1;
      if (f < W) return [dir * (f - W / 2), k * P]; const a = (f - W) / R; return [dir * (W / 2 + R * Math.sin(a)), k * P + R - R * Math.cos(a)]; };
    const head = 40 * per + t * 0.52, hp = at(head), p = [];
    const L = per * 5.3, n = 260;
    // 4th value: the place along the print path, so the strand's wobble stays on the material while the window slides
    for (let i = 0; i <= n; i++) { const sp = head - L + (L * i) / n, q = at(sp); p.push([...V(q[0], hp[1] - q[1], 0).slice(0, 2), 0, sp]); }
    const h = V(hp[0], 0, 0);
    const bed = [[-0.84, -0.26], [0.84, -0.26], [0.84, 1.5], [-0.84, 1.5]].map(([x, y]) => V(x, y, -0.03));
    const cam = [0.88, -0.84], aim = [h[0], h[1]];
    const ang = Math.atan2(aim[1] - cam[1], aim[0] - cam[0]);
    // h / hv: hung on the strand's sample (the tip: N - 1), so the tool and the sight cone ride on the drawn strand, morph included
    // rise (phone): the lead from the band's lower edge rises along the left margin first and comes in from above the print (pass 2: it ran up through
    // the printed rows to their oldest end, at the back)
    return { s: resample(p, N), w: 1.15, rise: true, ctx: [
      ink([...bed, bed[0]], { w: 0.8, a: 0.55 }),
      { tri: [[cam[0] + 0.07 * Math.cos(ang), cam[1] + 0.07 * Math.sin(ang)], [aim[0] - Math.sin(ang) * 0.1, aim[1] + Math.cos(ang) * 0.1 - 0.03], [aim[0] + Math.sin(ang) * 0.13, aim[1] - Math.cos(ang) * 0.13 - 0.03]], c: BLUE, front: true, hv: [null, N - 1, N - 1] },
      ...camera(cam[0], cam[1], ang, 1.15).map((o) => ({ ...o, front: true })), ...nozzle(h[0], h[1] - 0.02, 0.86, { front: true, h: N - 1 })] };
  },
  // mycelium panel: the strand is a Hilbert path on a panel, hyphae grow from it
  'mycelium-mineral-panels'(t) {
    const pts = []; const n = 8;
    for (let d = 0; d < n * n; d++) { let x = 0, y = 0, r = d; for (let s = 1; s < n; s *= 2) { const rx = 1 & (r >> 1), ry = 1 & (r ^ rx); if (!ry) { if (rx) { x = s - 1 - x; y = s - 1 - y; } [x, y] = [y, x]; } x += s * rx; y += s * ry; r >>= 2; } pts.push([x, y]); }
    const a = -0.1, c = Math.cos(a), d = Math.sin(a), T = (x, y) => [x * c - y * d, x * d + y * c + 0.02], m = (v) => (v / (n - 1) - 0.5) * 1.36;
    const path = round(pts.map(([x, y]) => T(m(x), m(y))), 2), s = resample(path, N), ctx = [], e = 0.86, th = 0.1;
    ctx.push(poly([T(-e, -e), T(e, -e), T(e, e), T(-e, e)]), poly([T(-e, e), T(e, e), T(e + th * 0.4, e + th), T(-e + th * 0.4, e + th)]), poly([T(e, -e), T(e + th * 0.4, -e + th), T(e + th * 0.4, e + th), T(e, e)]));
    for (let k = 0; k < 92; k++) {
      const i = 4 + Math.floor(hash(k + 3) * (N - 10)), x = s[i * 3], y = s[i * 3 + 1], tx = s[i * 3 + 3] - x, ty = s[i * 3 + 4] - y, l = Math.hypot(tx, ty) || 1;
      const side = hash(k + 91) > 0.5 ? 1 : -1, g = clamp((t - 0.5 - hash(k + 7) * 1.6) / 1.6), an = Math.atan2(tx * side, -ty * side) + (hash(k + 17) - 0.5) * 0.9; if (g <= 0) continue;
      const len = (0.06 + 0.09 * hash(k + 5)) * ease(g), q = (u, b) => [x + Math.cos(an + b) * len * u, y + Math.sin(an + b) * len * u];
      // h: hung on sample i; seed: fixed per hypha (the item count grows while they appear, so the index would re-seed the others)
      ctx.push(ink([q(0.15, 0), q(0.6, 0.12 * side), q(1, 0.02)], { w: 0.55, front: true, h: i, seed: 50 + k * 3 }));
      if (g > 0.45) { ctx.push(ink([q(0.6, 0.12 * side), q(1.05, 0.55)], { w: 0.4, front: true, h: i, seed: 51 + k * 3 })); ctx.push(ink([q(0.6, 0.12 * side), q(1.0, -0.45)], { w: 0.4, front: true, h: i, seed: 52 + k * 3 })); }
    }
    return { s, w: 1.0, ctx };
  },
  // clay: a fat coil laid by a cartridge extruder.
  // the laid coil stays still and the extruder goes round laying the top lap (7 s a lap, the old turning
  // speed); then the top lap fades while the extruder steps down one layer to where the lap began, and lays it again. Before: the whole coil turned
  'clay-paste-extruder'(t) {
    const V = view(0.2, 0.42, 0.02, 0.4), K = 7, n = 900, NC = N - 6, LAP = TAU / 0.9, FADE = 0.5, A0 = 0.6, u0 = (K - 1) / K;
    const z = (u) => lerp(-0.42, 0.46, u), r = (u) => 0.45 + 0.23 * Math.sin(0.25 + u * 2.5), at = (u) => { const a = (u - 1) * K * TAU + A0; return V(r(u) * Math.cos(a), r(u) * Math.sin(a), z(u)); };
    // the whole coil, sampled once: the samples stay on the material (no sliding along a turning coil)
    const full = memo.clay || (memo.clay = resample(Array.from({ length: n + 1 }, (_, i) => at(i / n)), NC));
    const ph = (t + 0.3 * LAP) % (LAP + FADE), fd = ph > LAP ? ease((ph - LAP) / FADE) : 0, uh = u0 + Math.min(1, ph / LAP) / K;
    const iAt = (u) => { const k = u * n, k0 = Math.min(n - 1, Math.floor(k)); return lerp(full.vi[k0], full.vi[k0 + 1], k - k0); };
    const lay = laid(full, iAt(uh)), h = fd ? at(1).map((v, i) => lerp(v, at(u0)[i], fd)) : at(uh), s = new Float32Array(N * 3), m = new Float32Array(N);
    s.set(lay); m.set(lay.m);
    // the bead rises into the nozzle (hidden by it); it takes the head's side, so a head behind the coil draws it with the far layers
    for (let i = 0; i < 6; i++) { const j = (NC + i) * 3; if (fd) { s[j] = lay[NC * 3 - 3]; s[j + 1] = lay[NC * 3 - 2]; } else { s[j] = h[0]; s[j + 1] = h[1] - (i + 1) * 0.02; } s[j + 2] = h[2]; m[NC + i] = lay.m[NC - 1] + (i + 1) * 0.02; }
    s.m = m;
    const q = (a) => a.map(([u, v]) => [h[0] + u, h[1] + v]), f = 0.02 + 0.22 * (fd ? 1 - fd : Math.min(1, ph / LAP)) /* the plunger goes down with the lap and back up while the head returns */, side = h[2] < 0 ? { mid: true } : { front: true };
    // ext: the drawing's height in box units, extruder included (phone: the band's top cut it, round 3)
    return { s, w: 2.35, zcut: 0.0, ext: [-1.16, 1.33], fade: fd ? { i: Math.ceil(iAt(u0)), a: 1 - fd } : null, ctx: [
      ink(ellipse(V, 0.95, -0.5), { w: 0.8, a: 0.6 }), ink(ellipse(V, 0.95, -0.56, Math.PI + 0.2, TAU - 0.2 + 0.3), { w: 0.8, a: 0.6 }),
      ...[poly(q([[-0.05, -0.02], [0.05, -0.02], [0.13, -0.16], [-0.13, -0.16]])), poly(q([[-0.15, -0.16], [0.15, -0.16], [0.15, -0.78], [-0.15, -0.78]])),
        poly(q([[-0.18, -0.16], [0.18, -0.16], [0.18, -0.22], [-0.18, -0.22]])), ink(q([[-0.15, -0.74 + f], [0.15, -0.74 + f]]), { w: 1 }), ink(q([[0, -0.74 + f], [0, -0.95]]), { w: 1.6 }),
        poly(q([[-0.18, -0.78], [0.18, -0.78], [0.18, -0.84], [-0.18, -0.84]])), ink(q([[0.1, -0.28], [0.1, -0.66]]), { w: 0.5 })].map((o) => ({ ...o, ...side, h: N - 1 }))] }; // h: rides on the bead's end in the nozzle
  },
  // wood: a clamped strip curls as moisture changes; the camera follows points on it
  'wood-hygroscopic-ml'(t) {
    const bx = -0.34, by = 0.78, L = 1.72, KM = 1.88, arc = (k, n = 120) => { let x = bx, y = by; const p = [[x, y]]; for (let i = 1; i <= n; i++) { const a = -Math.PI / 2 - 0.12 + k * ((i - 0.5) / n) * L; x += (Math.cos(a) * L) / n; y += (Math.sin(a) * L) / n; p.push([x, y]); } return p; };
    const m = 0.5 - 0.5 * Math.cos(t * 0.9), k = lerp(0.35, KM, soft(m)), p = arc(k), ctx = [];
    for (let g = 0; g < 6; g++) { const kg = lerp(0.35, KM, g / 5); ctx.push(ink(arc(kg, 40), { w: 0.55, a: 0.2 + 0.5 * clamp(1 - Math.abs(kg - k) * 0.9) })); }
    ctx.push(...[[-0.24, 0.66, 0.02, 0.94], [0.02, 0.66, 0.24, 0.94]].map(([x0, y0, x1, y1]) => poly([[bx + x0, y0], [bx + x1, y0], [bx + x1, y1], [bx + x0, y1]], { front: true })), ink(ring(bx + 0.13, 0.8, 0.035), { front: true }), ink([[bx - 0.5, 0.94], [0.95, 0.94]], { w: 1 }));
    for (let d = 0; d < 9; d++) { const u = (t * 0.22 + hash(d)) % 1, x = -0.98 + hash(d + 20) * 0.55, y = -0.75 + u * 1.2, s = 0.035, a = Math.sin(u * Math.PI) * (0.35 + 0.65 * m);
      ctx.push(ink([[x, y - s * 1.5], [x - s * 0.8, y + s * 0.3], [x, y + s], [x + s * 0.8, y + s * 0.3], [x, y - s * 1.5]], { w: 0.6, a })); }
    const s = resample([[-1, 0.87], [bx - 0.12, 0.87], [bx - 0.03, 0.85], ...p], N), dots = [], hv = [];
    for (let i = 12; i <= 120; i += 12) { dots.push(p[i]); hv.push(s.vi[i + 3]); } // the tracked points ride on the strip (hv: their samples)
    ctx.push({ dots, c: BLUE, front: true, hv });
    return { s, w: 1.35, ctx };
  },
  // system design: the strand is the arm; quiet arms behind it try other nozzle tilts
  'system-design'(t) {
    const B = [-0.5, 0.62], l1 = 1.0, l2 = 0.92, tl = 0.3;
    const arm = (tx, ty, tilt) => { const wx = tx + Math.sin(tilt) * tl, wy = ty - Math.cos(tilt) * tl, dx = wx - B[0], dy = wy - (B[1] - 0.22), D = clamp(Math.hypot(dx, dy), 0.2, l1 + l2 - 0.01);
      const a = Math.atan2(dy, dx), g = Math.acos(clamp((l1 * l1 + D * D - l2 * l2) / (2 * l1 * D), -1, 1)), e = [B[0] + l1 * Math.cos(a - g), B[1] - 0.22 + l1 * Math.sin(a - g)]; return [B.slice(), [B[0], B[1] - 0.22], e, [wx, wy], [tx, ty]]; };
    const u = t * 0.8, arcY = (x) => 0.66 - 0.34 * Math.cos((x - 0.42) * 2.2), x = 0.42 + 0.34 * Math.sin(u), y = arcY(x), slope = Math.atan(0.34 * 2.2 * Math.sin((x - 0.42) * 2.2));
    const A = arm(x, y - 0.06, slope), ctx = [], S = resample([[-1, 0.87], [B[0] - 0.1, 0.87], [B[0], 0.87], ...A.slice(1)], N);
    // h: the joints, the end effector and the quiet arms ride on the strand's samples at the shoulder, elbow, wrist and tip
    for (let g = 0; g < 3; g++) { const q = arm(x, y - 0.06, slope + (g - 1) * 0.6); ctx.push(ink(q.slice(1), { w: 0.8, a: 0.34, h: S.vi[3] })); }
    for (let k = 0; k < 5; k++) { const c = []; for (let i = 0; i <= 24; i++) { const X = 0.42 + lerp(-0.5, 0.5, i / 24); c.push([X, arcY(X) + k * 0.055]); } ctx.push(ink(c, { w: 0.9, a: 0.95 - k * 0.14 })); }
    ctx.push(poly([[B[0] - 0.26, 0.94], [B[0] + 0.26, 0.94], [B[0] + 0.2, 0.7], [B[0] - 0.2, 0.7]]), poly([[B[0] - 0.14, 0.7], [B[0] + 0.14, 0.7], [B[0] + 0.12, 0.6], [B[0] - 0.12, 0.6]]), ink([[-0.98, 0.94], [0.98, 0.94]], { w: 0.8 }));
    A.slice(1, 4).forEach(([px, py], i) => { const r = [0.15, 0.125, 0.085][i]; ctx.push(poly(ring(px, py, r), { front: true, h: S.vi[3 + i] }), ink(ring(px, py, r * 0.45), { w: 0.8, front: true, h: S.vi[3 + i] })); });
    const c = Math.cos(slope), s = Math.sin(slope), q = (a) => a.map(([m, n]) => [A[4][0] + m * c - n * s, A[4][1] + m * s + n * c]);
    ctx.push(poly(q([[-0.05, -0.14], [0.05, -0.14], [0.018, 0.02], [-0.018, 0.02]]), { front: true, h: N - 1 }));
    return { s: S, w: 2.1, ctx };
  },
  // robotic printing, from setup to inspection: the same arm prints, and a fixed camera sweeps over the layers that are done
  'robotic-printing'(t) {
    const o = SHAPES['system-design'](t), top = (x) => 0.66 - 0.34 * Math.cos((x - 0.42) * 2.2), cam = [0.82, -0.6], v = 0.42 - 0.4 * Math.sin(t * 0.8 - 0.5), aim = [v, top(v) + 0.02], g = Math.atan2(aim[1] - cam[1], aim[0] - cam[0]);
    const dots = []; for (let k = 0; k < 13; k++) { const x = lerp(-0.06, 0.9, k / 12); if (Math.abs(x - v) < 0.17) dots.push([x, top(x) + 0.02]); }
    o.ctx.push({ tri: [[cam[0] + 0.07 * Math.cos(g), cam[1] + 0.07 * Math.sin(g)], [v - 0.17, top(v - 0.17) + 0.02], [v + 0.17, top(v + 0.17) + 0.02]], c: BLUE, seed: 600 }, ...camera(cam[0], cam[1], g, 1.1), { dots, c: BLUE, r: 0.8 });
    return o;
  },
  // non-planar slicing: a stem in flat layers grows into a capital whose layers rise and fall; the nozzle leans with the wall
  'non-planar-slicing'(t) {
    const V = view(0.5, 0.34, -0.03, 0.17), K = 9, n = 1320, U = K + 1, sm = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
    // g = 0 at the bed, 1 at the rim: the wall flares, and two lobes lift the layers out of the plane
    const at = (g, a) => { const f = sm(0.34, 1, g), lobe = Math.cos(2 * (a - 0.35)), r = 0.31 - 0.05 * sm(0, 0.4, g) + f * (0.41 + 0.15 * lobe); return V(r * Math.cos(a), r * Math.sin(a), lerp(-0.62, 0.36, g) + f * 0.28 * lobe); };
    // material: u laps from the start, at the left; the first lap lies on the bed, then each lap rises one layer (g = 1/K) up to the rim at u = K + 1.
    // the laid layers stay still; the nozzle lays the top lap (6.7 s, the old speed), then the top lap fades
    // while the nozzle steps down one layer to where the lap began, and lays it again. Before: every layer was placed from the head, so all of them sank
    const a0 = Math.PI, P = (u) => at(Math.max(0, (u - 1) / K), a0 + u * TAU), LAP = 1 / 0.15, FADE = 0.5;
    const full = memo.np || (memo.np = (() => { // the whole part with its lead, sampled once (samples stay on the material)
      const p = Array.from({ length: n + 1 }, (_, i) => P((i / n) * U));
      // front of the wall: 1; back: below 0, close to 0 where the strand turns round the edge
      for (let i = 0; i <= n; i++) { const a = p[Math.max(0, i - 1)], b = p[Math.min(n, i + 1)], k = (b[0] - a[0]) / (Math.hypot(b[0] - a[0], b[1] - a[1]) || 1); p[i][2] = k > 0 ? 1 : Math.min(-0.02, k / 0.75); }
      const q = p[0], e = Math.hypot(p[4][0] - q[0], p[4][1] - q[1]), lead = Array.from({ length: 30 }, (_, i) => { const u = i / 30, v = 1 - u, k = (j, a, b) => v * v * v * a + 3 * v * v * u * b + 3 * v * u * u * (q[j] - ((p[4][j] - q[j]) / e) * 0.22) + u * u * u * q[j]; return [k(0, -1, -0.72), k(1, 0.5, 0.5), 1]; });
      return resample([...lead, ...p], N); })());
    const ph = (t + 0.4 * LAP) % (LAP + FADE), fd = ph > LAP ? ease((ph - LAP) / FADE) : 0, uh = K + Math.min(1, ph / LAP);
    const iAt = (u) => { const k = (u / U) * n, k0 = Math.min(n - 1, Math.floor(k)); return lerp(full.vi[30 + k0], full.vi[31 + k0], k - k0); };
    const s = laid(full, iAt(uh)), ih = iAt(uh), behind = lerp(full[Math.floor(ih) * 3 + 2], full[Math.min(N - 1, Math.ceil(ih)) * 3 + 2], ih % 1) < 0;
    const h = fd ? P(U).map((v, i) => lerp(v, P(K)[i], fd)) : P(uh), o = at(0.84, a0 + uh * TAU), tip = [h[0], h[1] - 0.015], lean = clamp(Math.atan2(h[0] - o[0], o[1] - h[1]) * 0.8, -0.8, 0.8), c = Math.cos(lean), d = Math.sin(lean);
    // h: rides on the tip sample; behind the wall the nozzle goes between the far and the near layers (mid), in front of it over everything
    const tilt = (it) => ({ ...it, ...(behind ? { mid: true } : { front: true }), h: N - 1, p: it.p.map(([x, y]) => [tip[0] + (x - tip[0]) * c - (y - tip[1]) * d, tip[1] + (x - tip[0]) * d + (y - tip[1]) * c]) });
    // ext: the drawing's height in box units, nozzle included (phone: the band's top cut it, round 3)
    return { s, w: 1.12, soft: true, ext: [-1.35, 1.17], fade: fd ? { i: Math.ceil(iAt(K)), a: 1 - fd } : null, ctx: [
      ink(ellipse(V, 0.86, -0.67), { w: 0.8, a: 0.6 }), ink(ellipse(V, 0.86, -0.73, Math.PI + 0.1, TAU - 0.1), { w: 0.8, a: 0.6 }),
      ...nozzle(tip[0], tip[1], 0.66).map(tilt)] };
  },
  // practice work: the strand is the station roof; a train passes under it
  'hsr-station-competitions'(t) {
    const n = 5, p = [], cols = [], pr = (u) => Math.pow(u, 0.8), X = (u) => lerp(-1.0, 1.0, pr(u)), S = (u) => lerp(1, 0.46, u), base = (u) => lerp(0.02, 0.1, u);
    for (let k = 0; k < n; k++) for (let i = 0; i <= 30; i++) { const u = (k + i / 30) / n, v = i / 30; p.push([X(u), base(u) - 0.46 * S(u) * Math.pow(Math.sin(Math.PI * v), 0.72)]); }
    const gy = (u) => base(u) + 0.6 * S(u), ctx = [], sr = resample(p, N);
    // hv: the roof's far edges ride on the roof's samples, and the column heads on the eaves (their feet stay on the ground)
    for (const off of [0.2, 0.1]) ctx.push(ink(p.filter((_, i) => i % 3 === 0).map(([x, y], i, a) => [x * (1 - off * 0.35) + off * 0.5, y - off * 0.55 * S(i / a.length)]), { w: 0.6, a: 0.75 - off * 1.5, hv: p.filter((_, i) => i % 3 === 0).map((_, i) => sr.vi[3 * i]) }));
    const gl = (d, o) => ink([[X(0), gy(0) + d], [X(1), gy(1) + d * 0.46]], o);
    // seed: fixed per item (the train's windows come and go, so the item index would re-seed the outlines after them)
    const tr = (u) => { const uu = clamp(u); return [X(uu), gy(uu)]; }, q = (t * 0.16) % 1.85, a = q - 0.75, b = q;
    if (b > 0.004 && a < 1) { const A = tr(a), C = tr(b), sa = S(clamp(a)), sb = S(clamp(b)), nose = 0.1 * sb * clamp(b / 0.08) * clamp((1 - b) / 0.06); // comes in and leaves behind the end columns
      ctx.push(poly([[A[0], A[1] - 0.33 * sa], [C[0] - nose, C[1] - 0.33 * sb], [C[0] + nose * 0.6, C[1] - 0.12 * sb], [C[0], C[1] - 0.04 * sb], [A[0], A[1] - 0.04 * sa]], { seed: 200 }));
      for (let k = 0; k < 11; k++) { const v = a + ((k + 0.25) / 11) * (b - a), u0 = Math.max(0.01, v), u1 = Math.min(0.975, v + 0.035); if (u1 - u0 < 0.002) continue; const P0 = tr(u0), P1 = tr(u1), s0 = S(u0), s1 = S(u1); ctx.push(poly([[P0[0], P0[1] - 0.26 * s0], [P1[0], P1[1] - 0.26 * s1], [P1[0], P1[1] - 0.18 * s1], [P0[0], P0[1] - 0.18 * s0]], { w: 0.6, a: clamp((u1 - u0) / 0.02), fill: null, seed: 210 + k })); } }
    for (let k = 0; k <= n; k++) { const u = k / n, x = X(u), s = S(u), e = sr.vi[Math.min(p.length - 1, k * 31)]; cols.push(poly([[x - 0.022 * s, base(u)], [x + 0.022 * s, base(u)], [x + 0.03 * s, gy(u) + 0.1 * s], [x - 0.03 * s, gy(u) + 0.1 * s]], { hv: [e, e, null, null], seed: 300 + k })); }
    ctx.push(...cols, gl(0.1, { w: 1.1, seed: 320 }), gl(0.16, { w: 0.7, a: 0.6, seed: 321 }), gl(0.34, { w: 0.7, a: 0.35, seed: 322 }));
    return { s: sr, w: 1.5, ctx };
  },
  // VDC work: three pipe runs meet a steel beam, seen from below like a ceiling. One after the other they go under it, then the gap is measured
  'selected-vdc-work'(t) {
    const P = view(0.42, -0.42, -0.02, 0.3), zc = 0.34, zd = -0.16, x0 = -0.66, x1 = 0.62, ys = [0.4, 0, -0.4], R = 0.2;
    const q = t % 9, f = ys.map((_, k) => soft(clamp((q - 1.3 - 0.25 * k) / 0.7)) * (1 - soft(clamp((q - 8.1) / 0.8))));
    const dip = (x) => { const u = clamp((0.52 - Math.abs(x)) / 0.27); return lerp(u, soft(u), 0.55); };
    const p = []; let m = 0, last = null; // m: length in plan, so the wobble stays on its piece of pipe while the run moves down
    const add = (x, y, k) => { if (last) m += Math.hypot(x - last[0], y - last[1]); last = [x, y]; const [a, b] = P(x, y, lerp(zc, zd, f[k] * dip(x))); p.push([a, b, x > 0 ? -0.01 : 0.01, m]); }; // right of the web: behind the beam
    const run = (a, b, k) => { for (let i = 0; i <= 60; i++) add(lerp(a, b, i / 60), ys[k], k); };
    const turn = (x, y, dir, k) => { for (let i = 1; i < 16; i++) { const w = (i / 16) * Math.PI; add(x + dir * R * Math.sin(w), y + R * Math.cos(w), k); } };
    run(x0 - 0.2, x1, 0); turn(x1, R, 1, 0); run(x1, x0, 1); turn(x0, -R, -1, 1); run(x0, x1 + 0.2, 2);
    const zb = 0.05, zt = 0.62, tf = 0.07, bf = 0.17, tw = 0.025, ya = -0.68, yb = 0.66, ctx = [], F = (a, o = {}) => poly(a.map((v) => P(...v)), o), zs = 0.72;
    ctx.push(F([[-0.84, ya, zs], [0.84, ya, zs], [0.84, yb, zs], [-0.84, yb, zs]], { w: 0.6, a: 0.5, fill: null }));
    for (const y of ys) for (const x of [-0.6, 0.6]) ctx.push(ink([P(x, y, zs), P(x, y, zc)], { w: 0.6, a: 0.7 }));
    ctx.push(F([[-bf, ya, zt - tf], [-tw, ya, zt - tf], [-tw, yb, zt - tf], [-bf, yb, zt - tf]], { mid: true, w: 0.7 }), F([[-tw, ya, zb + tf], [-tw, yb, zb + tf], [-tw, yb, zt - tf], [-tw, ya, zt - tf]], { mid: true, w: 0.7 }),
      F([[-bf, ya, zt - tf], [-bf, yb, zt - tf], [-bf, yb, zt], [-bf, ya, zt]], { mid: true }), F([[-bf, ya, zb], [-bf, yb, zb], [-bf, yb, zb + tf], [-bf, ya, zb + tf]], { mid: true }), F([[-bf, ya, zb], [bf, ya, zb], [bf, yb, zb], [-bf, yb, zb]], { mid: true }),
      F([[-bf, ya, zb], [bf, ya, zb], [bf, ya, zb + tf], [tw, ya, zb + tf], [tw, ya, zt - tf], [bf, ya, zt - tf], [bf, ya, zt], [-bf, ya, zt], [-bf, ya, zt - tf], [-tw, ya, zt - tf], [-tw, ya, zb + tf], [-bf, ya, zb + tf]], { mid: true }));
    ys.forEach((y, k) => { const c = P(-tw, y, zc), a = 1 - clamp(f[k] * 4), g = clamp((f[k] - 0.92) / 0.08), z1 = zd + 0.055; // blue: where a run hits the web, later the gap under the flange
      if (a > 0.02) ctx.push(ink(ring(c[0], c[1], 0.105, 22), { c: BLUE, w: 1.7, a, front: true, seed: 400 + k }));
      if (g > 0.02) ctx.push(...[[P(0, y, zb), P(0, y, z1)], [P(-0.1, y, zb), P(0.1, y, zb)], [P(-0.1, y, z1), P(0.1, y, z1)]].map((l, i) => ink(l, { c: BLUE, w: 1.5, a: g, front: true, seed: 410 + 4 * k + i }))); });
    return { s: resample(p, N), w: 1.2, ctx, ext: [-0.88, 0.74] };
  },
  // student work, Parallel (2020): one timber corner of the building, five floors high. Its two glass walls and its roof come off and close again.
  // The strand is the showcase stair: in at the ground floor, up a flight, back along the floor to the next one, up to the fifth floor
  'student-work'(t) {
    const V = view(0.72, 0.5, -0.23, 0.23), w = 0.96, d = 0.4, h = 0.24, z = (k) => k * h - 0.62, a = 0.27 * w, b = 0.8 * w, q = 0.15, top = (y) => z(5) + 0.35 * y;
    const f = t % 8, e = f < 6.4 ? ease((f - 1) / 0.9) : 1 - ease((f - 6.4) / 0.9), p = [], ctx = [], go = (x, y, k, far = 0) => p.push([...V(x, y, z(k)).slice(0, 2), far]); go(-0.14, 0.07, 0); // far: -1 = behind the flights
    for (let k = 0; k < 4; k++) { go(a, 0.07, k); go(b, 0.07, k + 1); go(b + 0.08, 0.07, k + 1, -0.2); go(b + 0.08, q + 0.06, k + 1, -1); if (k < 3) { go(a - 0.08, q + 0.06, k + 1, -1); go(a - 0.08, 0.07, k + 1, -0.2); } }
    const plate = (line, at, th, o) => [th, 0].map((s) => poly(line.map(([x, y]) => V(x, y, at(y) - s)), o)), post = (x, y, z0, z1, o) => poly([[-1, z0], [1, z0], [1, z1], [-1, z1]].map(([s, v]) => { const c = V(x, y, v); return [c[0] + 0.011 * s, c[1]]; }), { w: 0.6, ...o });
    const open = (x0, x1, y1) => [[0, 0], [x0, 0], [x0, y1], [x1, y1], [x1, 0], [w, 0], [w, d], [0, d]], roof = open(0.12 * w, 0.88 * w, 0.17);
    for (let k = 0; k < 5; k++) ctx.push(...plate(k ? open(a, b, q) : [[0, 0], [w, 0], [w, d], [0, d]], () => z(k), 0.035, { w: 0.75 }), ...[0, 0.5, 1].map((u) => post(u * w, d, z(k), k < 4 ? z(k + 1) - 0.035 : top(d) - 0.03, { a: 0.7 }))); // floors with the opening of the stair, columns at the back
    for (const [lift, th] of [[0.1, 0.03], [0.21, 0.012]]) ctx.push(...plate(roof, (y) => top(y) + lift * e, th, { w: 0.75 }));
    const pane = (y) => top(y) + 0.3 * e; ctx.push(poly([[0.12 * w, 0], [0.88 * w, 0], [0.88 * w, 0.17], [0.12 * w, 0.17]].map(([x, y]) => V(x, y, pane(y))), { w: 0.6, fill: null }), ...[1, 2, 3, 4].map((k) => { const x = (0.12 + 0.152 * k) * w; return ink([V(x, 0, pane(0)), V(x, 0.17, pane(0.17))], { w: 0.45, a: 0.7 }); })); // glass of the skylight
    for (const u of [0, 0.36, 0.68, 1]) ctx.push(post(u * w, 0, z(0), z(5), { front: true })); // columns in front of the stair
    const wall = (at, height, lines) => [ink([at(0, z(0)), at(1, z(0)), at(1, height(1)), at(0, height(0))], { close: true, w: 0.7, front: true }), ...[2, 4].map((k) => ink([at(0, z(k)), at(1, z(k))], { w: 0.6, a: 0.8, front: true })), ...lines.map((u) => ink([at(u, z(0)), at(u, height(u))], { w: 0.4, a: 0.5, front: true }))];
    ctx.push(...wall((u, v) => V(u * w, -0.42 * e, v), () => z(5), [0.07, 0.13, 0.22, 0.28, 0.36, 0.45, 0.51, 0.6, 0.66, 0.75, 0.82, 0.92]), ...wall((u, v) => V(-0.36 * e, u * d, v), (u) => top(u * d), [0.2, 0.42, 0.6, 0.82])); // the two glass walls
    return { s: resample(round(bends(p, 0.07)), N), w: 0.8, ctx, ext: [-1.03, 0.97] };
  },
  // computer science, 3D vision: the chair of the point-cloud project, made of points; the strand outlines it. A plane cuts it, and the points
  // beyond the plane turn blue and fall to the floor, as in the clip on the project page (gold: points kept, blue: points removed)
  'cs-projects'(t) {
    const { P, key, sorted, land } = chair(), S = 1.6, V = view(-0.5, 0.3, 0.03, 0.8), at = (x, y, z) => V(x * S, y * S, z * S);
    const f = t % 6.5, rho = 0.5 * (f < 4 ? ease((f - 0.3) / 2.2) : 1 - ease((f - 4) / 1.3)); // share of the points cut
    // the plane's place: between the point keys (pass 2: it stepped from key to key, and from "no cut" straight to the last key, so the dimmed
    // corner of the outline popped in and grew in steps); at rho = 0 it lies beyond the chair's farthest point and outline corner
    const ks = [...sorted, Math.max(sorted[sorted.length - 1], 0.2 * CUT[0] + 0.19 * CUT[1] + 0.95 * CUT[2]) + 0.02], xk = (1 - rho) * (ks.length - 1), k0 = Math.min(ks.length - 2, Math.floor(xk));
    const h = lerp(ks[k0], ks[k0 + 1], xk - k0), cutAt = (x, y, z) => h - (x * CUT[0] + y * CUT[1] + z * CUT[2]);
    const keep = [], gone = [];
    P.forEach((p, j) => { const u = ease((key[j] - h) / 0.12); if (u <= 0) keep.push(at(p[0], p[1], p[2])); else gone.push(at(lerp(p[0], land[j][0], u), lerp(p[1], land[j][1], u), p[2] * (1 - u * u))); });
    // the outline, one line: front-left leg up, left seat edge, back-left post, top rail, back-right post down, right seat edge, front-right leg down
    const lean = (z) => 0.16 * Math.max(0, z - 0.45), x = 0.2, yf = -0.18, yb = 0.19, zs = 0.46, zt = 0.92;
    const W3 = [[-x, yf, 0], [-x, yf, zs], [-x, yb, zs], [-x, yb + lean(zt), zt], [x, yb + lean(zt), zt], [x, yb, zs], [x, yf, zs], [x, yf, 0]];
    const q0 = at(...W3[0]), path = [[-0.98, q0[1], 1], [q0[0] - 0.12, q0[1], 1], ...W3.map((w) => [...at(...w).slice(0, 2), cutAt(...w)])];
    const ctx = [ink(ellipse(at, 0.41, 0), { w: 0.6, a: 0.35 }), { dots: keep, c: GOLD, r: 0.42 }, { dots: gone, c: BLUE, r: 0.4 }];
    const r0 = 2 / (ks.length - 1); // the plane is drawn from the second-farthest point on (as before pass 2), fading in from there
    if (rho > r0) { // the cutting plane: a square around the chair's middle, in the plane
      const m = [0, 0, 0.47], e = h - (m[0] * CUT[0] + m[1] * CUT[1] + m[2] * CUT[2]), o = m.map((v, i) => v + CUT[i] * e), l = Math.hypot(CUT[0], CUT[1]), a = [-CUT[1] / l, CUT[0] / l, 0];
      const b = [CUT[1] * a[2] - CUT[2] * a[1], CUT[2] * a[0] - CUT[0] * a[2], CUT[0] * a[1] - CUT[1] * a[0]];
      ctx.push(ink([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => at(...o.map((c, i) => c + (a[i] * u + b[i] * v) * 0.31))), { close: true, w: 0.6, a: 0.75 * clamp((rho - r0) / 0.06) }));
    }
    return { s: resample(path, N), w: 0.8, ctx, zcut: 0 };
  },
  // bellows, lying on its side: the strand runs along the upper pleated side, down the end plate and back along the lower side; the fold opens and closes.
  // Built upright as before (base plate at the bottom), then turned a quarter turn so the base plate stands on the left and the bellows lies along the floor
  'tachi-miura-bellows'(t) {
    const n = 7, l = 0.2, c = 0.5 - 0.5 * Math.cos(t * 1.15 + 2.1), h = lerp(0.035, 0.115, soft(c)), o = Math.sqrt(l * l - h * h), b = 0.86, w = 0.42, z = (i) => b - 0.06 - i * h * 2, L = [], R = [];
    const lay = ([x, y]) => [-y, x + 0.02], layItem = (it) => ({ ...it, p: it.p.map(lay) });
    for (let i = 0; i <= n; i++) { L.push([-w, z(i)]); R.push([w, z(i)]); if (i < n) { L.push([-w - o, z(i) - h]); R.push([w + o, z(i) - h]); } }
    // pass 2: the strand starts past the base plate's end and comes round it to the first pleat corner; before, the lead from the rule ran through the plate
    const top = z(n), p = [[-0.7, b + 0.14], [-0.7, b - 0.02], ...L, [-w, top - 0.005], [w, top - 0.005], ...R.slice().reverse()], S = resample(p.map(lay), N);
    const iL = (i) => S.vi[i + 2], iR = (i) => S.vi[2 * L.length + 3 - i]; // hv: every facet corner rides on the sample of the pleat corner it hangs from
    const ctx = [], mid = 0.13; // facets: a hexagonal tube seen slightly from above
    for (let i = L.length - 1; i > 0; i--) { const a = L[i], d = L[i - 1], e = R[i - 1], f = R[i], out = i % 2; const sk = 0.16;
      ctx.push(poly([a, [a[0] + w * 0.72 + (out ? sk : 0), a[1] + mid * 0.45], [d[0] + w * 0.72 + (out ? 0 : sk), d[1] + mid * 0.45], d], { w: 0.75, hv: [iL(i), iL(i), iL(i - 1), iL(i - 1)] }), poly([f, [f[0] - w * 0.72 - (out ? sk : 0), f[1] + mid * 0.45], [e[0] - w * 0.72 - (out ? 0 : sk), e[1] + mid * 0.45], e], { w: 0.75, hv: [iR(i), iR(i), iR(i - 1), iR(i - 1)] }),
        poly([[a[0] + w * 0.72 + (out ? sk : 0), a[1] + mid * 0.45], [f[0] - w * 0.72 - (out ? sk : 0), f[1] + mid * 0.45], [e[0] - w * 0.72 - (out ? 0 : sk), e[1] + mid * 0.45], [d[0] + w * 0.72 + (out ? 0 : sk), d[1] + mid * 0.45]], { w: 0.75, hv: [iL(i), iR(i), iR(i - 1), iL(i - 1)] })); }
    ctx.push(poly([[-0.62, b + 0.05], [0.62, b + 0.05], [0.62, b + 0.1], [-0.62, b + 0.1]], { hv: [iL(0), iR(0), iR(0), iL(0)] }));
    ctx.push(poly([[-w - 0.04, top], [w + 0.04, top], [w - 0.12, top - 0.1], [-w + 0.12, top - 0.1]], { hv: [iL(2 * n), iR(2 * n), iR(2 * n), iL(2 * n)] })); // end plate; no rod through the middle
    // ext: the drawing's height in box units (it lies low): at the list's last stop the box keeps all of it in the viewport (round 3; pass 2: the
    // start over the plate's end reaches 0.08 higher)
    return { s: S, w: 1.1, ext: [-0.74, 0.72], ctx: [ink([[-1, 0.665], [1, 0.665]], { w: 0.7, a: 0.5 }), ...ctx.map(layItem)] };
  },
  // one print, measured three ways: the strand is the printed panel, a square spiral on its board. A scanner goes over it, and its blue line
  // rises over every bead (blue: what is measured)
  'one-print-three-scans'(t) {
    const a = 0.6, d = 0.15, V = view(0.62, 0.72, 0.04, 0.24), hb = 0.075, z = (x, y) => { const r = Math.max(Math.abs(x), Math.abs(y)); return r > a + d / 2 ? 0 : hb * (0.5 + 0.5 * Math.cos((TAU * (a - r)) / d)); };
    const p = [], turns = Math.floor(a / d); for (let k = 0; k < turns; k++) { const r = a - k * d; p.push([-r, r + (k ? d : 0)], [-r, -r], [r, -r], [r, r]); }
    const W3 = bends(p, 0.05).map(([x, y]) => V(x, y, hb * 0.5)), S = resample([[-0.99, W3[0][1]], ...W3], N);
    const f = t % 7.2, go = f < 3.3 ? ease(f / 3.3) : f < 3.9 ? 1 : f < 6.9 ? 1 - ease((f - 3.9) / 3) : 0, x = lerp(-a - 0.05, a + 0.05, go), b = a + 0.1, top = V(x, 0, 0.92);
    const line = Array.from({ length: 91 }, (_, i) => { const y = lerp(-b, b, i / 90); return V(x, y, z(x, y) * 1.5 + 0.035); });
    const board = [[-b, -b], [b, -b], [b, b], [-b, b]].map(([u, v]) => V(u, v, 0)), box = boxItems((u, v, w) => V(x + u, v, 0.92 + w), -0.07, -0.13, 0, 0.07, 0.13, 0.12, { w: 0.8, front: true, seed: 500 });
    return { s: S, w: 0.8, ctx: [poly(board, { w: 0.7, a: 0.7 }), ink(line, { c: BLUE, w: 1.3, front: true, seed: 510 }), ink([top, V(x, -b, 0.03)], { c: BLUE, w: 0.6, a: 0.7, front: true, seed: 511 }), ink([top, V(x, b, 0.03)], { c: BLUE, w: 0.6, a: 0.7, front: true, seed: 512 }), ...box] };
  },
};
SHAPES['robotic-printing'] = SHAPES['system-design']; // the arm that tilts its nozzle stands for the whole collection
const ORDER = Object.keys(SHAPES);

// ---- drawing
// an ink line: wobbling, slightly uneven, tapered ends. The wobble is fixed to the line (round 3: it was re-seeded every 130 ms, so every outline shook)
function ribbon(g, p, w, seed, prog = 1) {
  const n = p.length; if (n < 2) return;
  const q = []; let L = 0; const step = 9;            // resample in px so wobble is even
  for (let i = 1; i < n; i++) { const dx = p[i][0] - p[i - 1][0], dy = p[i][1] - p[i - 1][1], l = Math.hypot(dx, dy), m = Math.max(1, Math.ceil(l / step)); for (let k = i === 1 ? 0 : 1; k <= m; k++) q.push([p[i - 1][0] + (dx * k) / m, p[i - 1][1] + (dy * k) / m, L + (l * k) / m]); L += l; }
  const end = L * prog, up = [], dn = []; let m = q.length;
  while (m > 2 && q[m - 1][2] > end) m--;
  for (let i = 0; i < m; i++) {
    const a = q[Math.max(0, i - 1)], b = q[Math.min(m - 1, i + 1)], tx = b[0] - a[0], ty = b[1] - a[1], l = Math.hypot(tx, ty) || 1, s = q[i][2];
    const wob = noise(s / 46, seed) * 1.15, hw = (w / 2) * (0.82 + 0.34 * noise(s / 30, seed + 9)) * Math.min(1, 0.45 + s / 16, 0.45 + (end - s) / 16);
    const nx = -ty / l, ny = tx / l, x = q[i][0] + nx * wob, y = q[i][1] + ny * wob;
    up.push([x + nx * hw, y + ny * hw]); dn.push([x - nx * hw, y - ny * hw]);
  }
  g.beginPath(); g.moveTo(up[0][0], up[0][1]); for (let i = 1; i < up.length; i++) g.lineTo(up[i][0], up[i][1]); for (let i = dn.length - 1; i >= 0; i--) g.lineTo(dn[i][0], dn[i][1]); g.closePath(); g.fill();
}

// ---- the morph: 0.62 s in all; each sample moves for MT = 0.42 s, the first one leaves first, the last one MD = 0.2 s later, with a sideways whip
// (pass 2: whip 0.22 -> 0.08 of the travel: the whip folded samples that travel in different directions across each other; tools/bench/cross_sim.mjs,
// crossings neither drawing has, mean per morph frame over the 20 list neighbour changes: 1.27 -> 0.98)
const MT = 0.42, MD = 0.2, WHIP = 0.08;
// the drawn strand at time t after a change (t >= MT + MD: the shape itself) into pts, and del = drawn minus target per sample (the hung ink is
// moved by it). still: no wobble. o: bench only (cross_sim.mjs tries other whips and staggers)
function morphPts(from, sh, t, still, pts, del, o = {}) {
  const D = o.D ?? MD, T = MT + MD - D, wk = o.whip ?? WHIP, s = sh.s;
  for (let i = 0; i < N; i++) {
    const u = t >= MT + MD ? 1 : ease((t - (D * i) / N) / T), j = i * 3;
    pts[j] = lerp(from[j], s[j], u); pts[j + 1] = lerp(from[j + 1], s[j + 1], u);
    pts[j + 2] = u > 0.5 ? sh.soft ? (s[j + 2] < 0 ? Math.max(-1, s[j + 2]) : 1) : (sh.zcut !== undefined && s[j + 2] < sh.zcut ? -1 : 1) : from[j + 2];
    if (u < 1) { const dx = s[j] - from[j], dy = s[j + 1] - from[j + 1], k = Math.sin(Math.PI * u) * wk; pts[j] += -dy * k; pts[j + 1] += dx * k; }
    // hand-drawn wobble keyed to the material (sh.s.m) and fixed in time, so laid strand never moves on its own (round 3: it was re-seeded every
    // 130 ms and keyed to the sample index, so every laid layer shook). It comes in with the morph: the old strand carries its own
    const b = still ? 0 : 0.0032 * u, mt = s.m[i] / 0.25; pts[j] += noise(mt, 3) * b; pts[j + 1] += noise(mt, 11) * b;
    if (del) { del[i * 2] = pts[j] - s[j]; del[i * 2 + 1] = pts[j + 1] - s[j + 1]; }
  }
  return pts;
}

export function mountStrand({ section, list }) {
  const rows = [...list.children].map((el) => ({ el, link: el.querySelector('a'), title: el.querySelector('.layer-title'), slug: el.querySelector('a').getAttribute('href').split('/').filter(Boolean).pop() })).filter((r) => SHAPES[r.slug]);
  if (!rows.length) return () => {};
  const stage = section.querySelector('.strand-stage'), cv = stage.querySelector('canvas'); // made with the layout of the list (arrange.ts)
  const g = cv.getContext('2d'), rm = matchMedia('(prefers-reduced-motion: reduce)');
  const ac = new AbortController(), on = (el, ev, fn) => el.addEventListener(ev, fn, { signal: ac.signal, passive: true });
  let W = 0, H = 0, LW = 0, dpr = 1, box = null, phone = false, raf = 0, vis = false, active = -1, mouse = -1, focus = -1, tShape = 0, t0 = 0, dirty = true;
  let from = new Float32Array(N * 3), cur = null, fromW = 1, wNow = 1, prevCtx = null, hist = [], push = 0;
  // cand/candT: the pick waiting out its dwell; tg0: start of the first appearance (the strand extruding out of the rule); mor: this change is a morph
  // hidden/quick: the stage was hidden (Grid view); the first appearance right after it is shown at once, without waiting or extruding
  let cand = -1, candT = 0, tg0 = -1e9, mor = false, lastScroll = -1e9, skip = false, above = null, hidden = false, quick = false, extPrev = null;

  function size() {
    const r = stage.getBoundingClientRect(); dpr = Math.min(devicePixelRatio || 1, 2); phone = innerWidth < 768; LW = r.width; W = phone ? LW : LW + Math.min(40, parseFloat(getComputedStyle(section).paddingRight) * 0.7); H = r.height;
    if (phone) cv.style.opacity = ''; // the fade is desktop only; the next desktop frame sets it again
    if (!H) hidden = true; else if (hidden) { hidden = false; quick = true; } // Grid view: back in List view the strand returns as it was
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); cv.style.width = W + 'px'; cv.style.height = H + 'px';
    // s0: the box's full size; s: this frame's (smaller only when the drawing must fit a tight space, see fit())
    if (phone) { const s = Math.min(W * 0.42, H * 0.405); box = { cx: W * 0.54, cy: H * 0.44, s, s0: s }; } // C6: keep the drawing clear of the band's lower edge, where list rows slide under
    else { const x0 = LW * 0.6, w = W - x0; const s = Math.min(w * 0.455, H * 0.37); box = { cx: x0 + w * 0.505, cy: H * 0.5, s, s0: s }; }
    dirty = true;
  }
  const X = (x) => box.cx + x * box.s, Y = (y) => box.cy + y * box.s;
  // a row counts only while some of it is on screen (on phones: below the band)
  const seen = (i) => { if (i < 0 || rows[i].el.offsetParent === null) return false; const b = rows[i].el.getBoundingClientRect(); return b.bottom > (phone ? H : 0) && b.top < innerHeight; };
  // order: keyboard focus, then the row under the mouse, then the scroll position
  const pick = (band) => { // band: bottom of the phone band, not pushed
    if (seen(focus)) return focus; if (seen(mouse)) return mouse;
    if (phone) { const lim = band + 18; let k = -1; // first project whose title is clear of the band
      for (let i = 0; i < rows.length; i++) { if (rows[i].el.offsetParent === null) continue; k = i; if (rows[i].title.getBoundingClientRect().top >= lim) break; } return k; }
    const lr = list.getBoundingClientRect(), vh = innerHeight, q = clamp((vh * 0.5 - lr.top) / lr.height), ref = vh * (0.36 + 0.34 * q); let best = -1, bd = 1e9;
    rows.forEach((r, i) => { if (r.el.offsetParent === null) return; const b = r.el.getBoundingClientRect(), d = ref < b.top ? b.top - ref : ref > b.bottom ? ref - b.bottom : 0; if (d < bd) { bd = d; best = i; } });
    return best;
  };
  rows.forEach((r) => {
    const i = () => rows.indexOf(r);
    on(r.el, 'pointerenter', (e) => { if (e.pointerType === 'mouse') { mouse = i(); kick(); } }); on(r.el, 'pointerleave', () => { if (mouse === i()) { mouse = -1; kick(); } });
    on(r.link, 'focus', () => { if (r.link.matches(':focus-visible')) { focus = i(); kick(); } }); on(r.link, 'blur', () => { if (focus === i()) { focus = -1; kick(); } });
  });
  // a filter can set the list in another order
  on(document, 'audiencechange', () => { const a = rows[active], all = [...list.children]; rows.sort((p, q) => all.indexOf(p.el) - all.indexOf(q.el)); active = a ? rows.indexOf(a) : -1; mouse = focus = cand = -1; dirty = true; kick(); });
  // a wheel, a finger or a real mouse move takes over from the keyboard
  const free = () => { if (focus >= 0) { focus = -1; kick(); } };
  on(window, 'wheel', free); on(window, 'touchmove', free); on(window, 'pointermove', (e) => { if (e.pointerType === 'mouse' && (e.movementX || e.movementY)) free(); });

  function setActive(i, now) {
    // prevCtx keeps the old shape's strand (s) too, so its fading ink rides on the drawn strand; extPrev: the old shape's height, mixed over the morph
    mor = !!cur; if (cur) { from.set(cur); fromW = wNow; const o = rows[active] && SHAPES[rows[active].slug](tShape); prevCtx = o && { ctx: o.ctx, s: o.s, t: now }; extPrev = o ? [o.ext, o.rise] : null; } else tg0 = quick ? -1e9 : now;
    quick = false;
    rows.forEach((r, k) => r.el.classList.toggle('is-strand', k === i));
    active = i; t0 = now; hist = [];
  }
  // the rule above a row: the bottom rule of the nearest shown row before it, or the top rule of the list. CSS turns it gold (.is-above)
  const ruleAbove = (i) => { let e = rows[i].el.previousElementSibling; while (e && e.offsetParent === null) e = e.previousElementSibling; return e || list; };
  function mark(el) { if (el === above) return; above?.classList.remove('is-above'); el?.classList.add('is-above'); above = el; }
  const px = (p) => p.map((q) => [X(q[0]), Y(q[1])]);
  // ink hung on the strand (it.h: one sample for the whole item, it.hv: one per point, null = not hung) is moved by the strand's own displacement
  // at that sample (d: drawn minus target, box units, per sample), so tools and hung parts sit on the strand as drawn, in a morph too (round 3)
  const dAt = (d, fi) => { const i = clamp(fi, 0, N - 1), i0 = Math.floor(i), i1 = Math.min(N - 1, i0 + 1), f = i - i0; return [lerp(d[i0 * 2], d[i1 * 2], f), lerp(d[i0 * 2 + 1], d[i1 * 2 + 1], f)]; };
  const hang = (it, pts, d) => { if (!d || (it.h === undefined && !it.hv)) return pts; const one = it.h !== undefined ? dAt(d, it.h) : null;
    return pts.map((q, k) => { const o = one || (it.hv[k] == null ? null : dAt(d, it.hv[k])); return o ? [q[0] + o[0], q[1] + o[1]] : q; }); };
  // the old ink while it fades (pass 2): each item moves as one piece, by the mean displacement of its hung points. Moved point by point, items
  // hung on several samples were torn apart while the strand left (bellows facets, roof edges, beam faces)
  const rigid = (it, pts, d) => { if (!d || (it.h === undefined && !it.hv)) return pts; let ox = 0, oy = 0, n = 0;
    for (const fi of it.h !== undefined ? [it.h] : it.hv) if (fi != null) { const o = dAt(d, fi); ox += o[0]; oy += o[1]; n++; }
    return n ? pts.map((q) => [q[0] + ox / n, q[1] + oy / n]) : pts; };
  // the sample an item hangs on (the mean of its hung points), or 0
  const hungAt = (it) => { if (it.h !== undefined) return it.h; if (!it.hv) return 0; let s = 0, n = 0; for (const v of it.hv) if (v != null) { s += v; n++; } return n ? s / n : 0; };
  // layer 0: under the strand; 1 (it.mid): between its far and its near runs; 2 (it.front): over it.
  // Pass 2: every item is drawn whole and fades in. Before, items were drawn on stroke by stroke (part of each outline) with the fill popping in at
  // a quarter: tools, plates and boxes read as white shards changing every frame. out: the old ink; prog is then the time since the change (s), and
  // each item fades in 0.15 s from when the strand under it starts to leave (MD * sample / N; not hung: at once), riding rigidly. Before, all old
  // ink was gone by 0.15 s, so the bead in the clay nozzle showed bare until its sample left at 0.2 s
  function drawItems(items, layer, prog, d, out) {
    const lw = Math.max(1.15, box.s * 0.0092); let k = 0;
    for (const it of items) {
      k++; if ((it.mid ? 1 : it.front ? 2 : 0) !== layer) continue;
      const u = out ? clamp(1 - (prog - (MD * hungAt(it)) / N) / 0.15) : prog >= 1 ? 1 : clamp(prog * 1.6 - (k / items.length) * 0.6); if (u <= 0) continue;
      const e = u * u * (3 - 2 * u), at = (p) => (out ? rigid : hang)(it, p, d);
      const sd = it.seed ?? k * 3.1; // it.seed: fixed seed for items that come and go (the index would shift)
      g.globalAlpha = (it.a ?? 1) * e;
      if (it.tri) { const q = px(at(it.tri)); g.globalAlpha = 0.13 * e; g.fillStyle = it.c; g.beginPath(); q.forEach((a, i) => (i ? g.lineTo(a[0], a[1]) : g.moveTo(a[0], a[1]))); g.closePath(); g.fill(); g.globalAlpha = 0.75 * e; if (q.length === 3) { ribbon(g, [q[0], q[1]], lw * 0.7, it.seed ?? k); ribbon(g, [q[0], q[2]], lw * 0.7, (it.seed ?? k) + 1); } continue; }
      if (it.dots) { g.fillStyle = it.c; const r = Math.max(2.4, box.s * 0.02) * (it.r ?? 1); /* it.r: size factor (the chair's points are small) */ for (const q of at(it.dots)) { g.globalAlpha = e; g.beginPath(); g.arc(X(q[0]), Y(q[1]), r, 0, TAU); g.lineWidth = r * 0.8; g.strokeStyle = BG; g.stroke(); g.fill(); } continue; }
      const q = px(at(it.p));
      if (it.fill) { g.fillStyle = it.fill; const a = g.globalAlpha; g.globalAlpha = Math.min(1, (it.a ?? 1) * 4) * e; g.beginPath(); q.forEach((b, i) => (i ? g.lineTo(b[0], b[1]) : g.moveTo(b[0], b[1]))); g.closePath(); g.fill(); g.globalAlpha = a; }
      if (it.w > 0) { if (it.close) q.push(q[0]); g.fillStyle = it.c; ribbon(g, q, lw * it.w * 1.35, sd); }
    }
    g.globalAlpha = 1;
  }
  function path(pts, i0, i1, off) { g.beginPath(); for (let i = i0; i <= i1; i++) { let x = pts[i * 3], y = pts[i * 3 + 1]; if (off) { const a = Math.max(i0, i - 1), b = Math.min(i1, i + 1), tx = pts[b * 3] - pts[a * 3], ty = pts[b * 3 + 1] - pts[a * 3 + 1], l = Math.hypot(tx, ty) || 1, nx = -ty / l, ny = tx / l, d = (nx * 0.45 + ny * 0.89) * off; x += nx * d; y += ny * d; } if (i === i0) g.moveTo(x, y); else g.lineTo(x, y); } }
  // joined: the run starts where the lead ends. Its dark outline then gets no round cap there (pass 2: the cap cut a dark notch across the lead)
  function strandRun(pts, i0, i1, w, back, joined) {
    g.lineCap = 'round'; g.lineJoin = 'round';
    const turns = (i) => pts[i * 3 + 2] < 0 && pts[i * 3 + 2] > -1; // the end goes on round an edge: no cap there
    if (turns(i0) || turns(i1) || joined) g.lineCap = 'butt';
    path(pts, i0, i1); g.strokeStyle = BG; g.lineWidth = w + Math.max(3, w * 0.34); g.stroke(); g.lineCap = 'round';
    path(pts, i0, i1); g.strokeStyle = back ? GOLD_B : GOLD; g.lineWidth = w; g.stroke();
    if (back) for (let i = i0; i < i1; i++) { const z = Math.max(pts[i * 3 + 2], pts[i * 3 + 5]); if (z > -1) { path(pts, i, i + 1); g.strokeStyle = TURN[Math.round((1 + Math.min(0, z)) * 8)]; g.stroke(); } }
    if (back || w < 5) return;
    path(pts, i0, i1, w * 0.3); g.strokeStyle = GOLD_D; g.lineWidth = w * 0.24; g.stroke();
    path(pts, i0, i1, -w * 0.26); g.strokeStyle = GOLD_L; g.lineWidth = Math.max(1, w * 0.1); g.stroke();
  }

  function frame(now) {
    raf = 0; if (!vis || !H) return; // H is 0 in Grid view; the ResizeObserver starts the loop again in List view
    const still = rm.matches;
    // phone, settled (no morph, no draw-in, no scroll for 0.3 s): every other frame is enough
    if (phone && !still && active >= 0 && cand === active && now - t0 > 1200 && now - tg0 > 1600 && now - lastScroll > 300 && (skip = !skip)) { raf = requestAnimationFrame(frame); return; }
    // all reads first, then the writes (band transform, classes), so the browser lays out once per frame
    const sr = stage.getBoundingClientRect(), band = sr.bottom - push, lr = phone ? null : list.getBoundingClientRect();
    // desktop: fade the canvas out as the list ends, so no sketch hangs over the next section (1 while the list bottom is below 47 % of the viewport, 0 above 22 %)
    if (!phone) { const o = clamp((lr.bottom - FADE_END * innerHeight) / ((FADE_START - FADE_END) * innerHeight)), s = o >= 1 ? '' : o.toFixed(3); if (cv.style.opacity !== s) cv.style.opacity = s; }
    box.s = box.s0; if (!phone) box.cy = Math.min(clamp(innerHeight * 0.5 - sr.top, box.s * 1.06, H - box.s * 1.06), lr.bottom - sr.top - box.s * 1.04); // first guess, for the in-view test below
    let p = 0; // phone: the last project pushes the band off the screen, so the band never covers its text
    if (phone) { const end = rows.filter((r) => r.el.offsetParent !== null).pop(); p = end ? Math.round(clamp(end.el.getBoundingClientRect().top - band, -H, 0)) : 0; }
    // the strand first appears only once its drawing is mostly on screen; later a scroll or hover pick must hold for 110 ms (keyboard focus: at once)
    let want = pick(band);
    if (active < 0 && want >= 0 && !quick && sr.top + box.cy + box.s * 0.3 > innerHeight) want = -1;
    if (want !== cand) { cand = want; candT = now; }
    const go = want >= 0 && want !== active && (active < 0 || still || want === focus || now - candT >= 110), na = go ? want : active;
    const rule = na >= 0 ? ruleAbove(na) : null, row = na >= 0 && !phone ? rows[na].el.getBoundingClientRect() : null;
    if (p !== push) { push = p; stage.style.transform = p ? `translateY(${p}px)` : ''; }
    if (go) setActive(want, still ? now - 5000 : now);
    mark(rule);
    if (active < 0) return;
    const t = (now - t0) / 1000, tg = still ? 9 : (now - tg0) / 1000; tShape = still ? 2.6 : t;
    const sh = SHAPES[rows[active].slug](tShape), T = 0.42, D = 0.2, morph = !still && mor && t < T + D;
    // vertical fit (round 3): the drawing's height (sh.ext, box units; default the box's) stays inside the stage, the viewport and above the end of
    // the list (desktop: at the last stop the lying bellows' top was cut by the viewport), and inside the band (phone, only shapes that declare ext:
    // the tools of clay and non-planar were cut by its top). A tight space shrinks the box; the old and the new shape's fit are mixed over the morph
    const fit = (e) => { const s0 = box.s0;
      if (phone) { if (!e) return [H * 0.44, 1]; const k = Math.min(1, (H - 14) / ((e[1] - e[0]) * s0)), s = s0 * k; return [clamp(H * 0.44, 4 - e[0] * s, H - 10 - e[1] * s), k]; }
      e = e || [-1.06, 1.04]; const vt = Math.max(0, -sr.top), lb = Math.min(H, lr.bottom - sr.top), k = clamp((lb - vt) / ((e[1] - e[0]) * s0), 0.5, 1), s = s0 * k;
      return [Math.max(vt - e[0] * s, Math.min(innerHeight * 0.5 - sr.top, lb - e[1] * s)), k]; };
    const fB = fit(sh.ext), fA = morph && extPrev ? fit(extPrev[0]) : fB, um = morph ? ease(t / (T + D)) : 1;
    box.cy = lerp(fA[0], fB[0], um); box.s = box.s0 * lerp(fA[1], fB[1], um);
    // morph: the strand moves from its first point to its last, 0.62 s in all, with a sideways whip (not on first appearance: there it extrudes)
    // del: the drawn strand minus the target, per sample; the hung ink is moved by it
    const pts = new Float32Array(N * 3), del = new Float32Array(N * 2);
    morphPts(from, sh, morph ? t : 9, still, pts, del);
    cur = pts; wNow = morph ? lerp(fromW, sh.w, ease(t / (T + D))) * (1 - 0.3 * Math.sin(Math.PI * clamp(t / (T + D)))) : sh.w;

    // lead-in from the rule above the active row (row: read above, before the writes)
    const wpx = Math.max(phone ? 4 : 5, box.s * 0.052) * wNow, all = new Float32Array((LEAD + N) * 3);
    const sx = X(pts[0]), sy = Y(pts[1]), tx0 = X(pts[6]) - sx, ty0 = Y(pts[7]) - sy, tl = Math.hypot(tx0, ty0) || 1;
    // between the two rules; the first row has them inside its top edge. Read from the row every frame, no smoothing: a smoothed copy lagged behind a fast scroll
    // and slid across the row text; on a change of project it now jumps to the new rule
    const ry = clamp(phone ? H - 5 : row.top - sr.top + (row.top - lr.top < 2 ? 4 : -4), -40, H + 40);
    const x1 = phone ? W * 0.02 : LW * 0.565, k = phone ? 0.5 : 0.9, far = Math.max(30, Math.abs(sx - x1) * k);
    // sh.rise (phone, pellet): the first control point high on the left margin, so the lead climbs there and comes in from above; mixed over the morph
    const c1At = (r) => (phone && r ? [x1 + 6, Math.min(ry, sy - box.s * 0.3)] : [x1 + far, ry]), cA = c1At(morph && extPrev ? extPrev[1] : sh.rise), cB = c1At(sh.rise);
    const c1 = [lerp(cA[0], cB[0], um), lerp(cA[1], cB[1], um)], c2 = [sx - (tx0 / tl) * Math.min(70, far * 0.8), sy - (ty0 / tl) * Math.min(70, far * 0.8)];
    const L1 = phone ? 2 : 24;
    for (let i = 0; i < LEAD; i++) {
      let x, y; if (i < L1) { x = lerp(phone ? -10 : 0, x1, i / L1); y = ry; } else { const u = (i - L1) / (LEAD - L1), v = 1 - u; x = v * v * v * x1 + 3 * v * v * u * c1[0] + 3 * v * u * u * c2[0] + u * u * u * sx; y = v * v * v * ry + 3 * v * v * u * c1[1] + 3 * v * u * u * c2[1] + u * u * u * sy; }
      all[i * 3] = x; all[i * 3 + 1] = y; all[i * 3 + 2] = 1;
    }
    for (let i = 0; i < N; i++) { all[(LEAD + i) * 3] = X(pts[i * 3]); all[(LEAD + i) * 3 + 1] = Y(pts[i * 3 + 1]); all[(LEAD + i) * 3 + 2] = pts[i * 3 + 2]; }
    // first appearance: the strand runs out of the rule and extrudes into the shape in 0.8 s (paced by length, eased); the ink follows.
    // cut = points drawn, part = share of the segment after them
    let cut = LEAD + N, part = 1;
    if (tg < 0.8) { const len = new Float32Array(LEAD + N); for (let i = 1; i < LEAD + N; i++) len[i] = len[i - 1] + Math.hypot(all[i * 3] - all[i * 3 - 3], all[i * 3 + 1] - all[i * 3 - 2]);
      const d = len[LEAD + N - 1] * ease(tg / 0.8); cut = 1; while (cut < LEAD + N && len[cut] <= d) cut++; part = cut < LEAD + N ? (d - len[cut - 1]) / (len[cut] - len[cut - 1] || 1) : 1; }

    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    // smear: the last two positions, a faint solid trail (pass 2: it was four dashed copies at up to 0.4 alpha, which read as broken debris)
    if (morph) { hist.push(all.slice(LEAD * 3)); if (hist.length > 3) hist.shift(); const e = Math.min(N - 1, cut - LEAD - 1); if (e > 0) hist.slice(0, -1).forEach((h, i, A) => { g.globalAlpha = 0.06 + (0.08 * (i + 1)) / A.length; g.strokeStyle = GOLD_D; g.lineWidth = wpx * 0.6; g.lineCap = 'round'; g.lineJoin = 'round'; path(h, 0, e); g.stroke(); }); g.globalAlpha = 1; }
    if (prevCtx && (now - prevCtx.t) < 1000 * (MD + 0.15) && !still) { // the old ink fades as whole items, riding on the drawn strand (its own target: prevCtx.s)
      const dO = new Float32Array(N * 2);
      for (let i = 0; i < N; i++) { dO[i * 2] = pts[i * 3] - prevCtx.s[i * 3]; dO[i * 2 + 1] = pts[i * 3 + 1] - prevCtx.s[i * 3 + 1]; }
      g.globalAlpha = 1; for (const l of [0, 1, 2]) drawItems(prevCtx.ctx, l, (now - prevCtx.t) / 1000, dO, true); }
    // ink: after a change it fades in from 0.5 s, when every sample of the strand is within a tenth of its travel from its place (before: from
    // 0.3 s, while the strand still flew), done by 1.0 s; on first appearance after the extrusion, as before
    const prog = still ? 1 : clamp(Math.min((t - 0.5) / 0.5, (tg - 0.8) / 0.7));
    // lead: thin rule growing to full width
    g.lineCap = 'round'; for (let i = 0; i < LEAD - 1 && i < cut; i++) { const u = clamp((i - L1) / (LEAD - L1)), w = lerp(phone ? 3 : 8, wpx, u * u * (3 - 2 * u)), f = i + 1 < cut ? 1 : part; g.strokeStyle = GOLD; g.lineWidth = w; g.beginPath(); g.moveTo(all[i * 3], all[i * 3 + 1]); g.lineTo(lerp(all[i * 3], all[i * 3 + 3], f), lerp(all[i * 3 + 1], all[i * 3 + 4], f)); g.stroke(); }
    // runs of samples on the far side (back) or the near side, between a and b; F: start of the top lap that fades out (non-planar, clay; sh.fade)
    const M = cut, F = sh.fade && !still ? Math.min(M, LEAD + sh.fade.i) : M;
    const runs = (back, a, b) => { let i0 = -1; for (let i = a; i < b; i++) { const hit = (all[i * 3 + 2] < 0) === back; if (hit && i0 < 0) i0 = Math.max(a, i - 1); if ((!hit || i === b - 1) && i0 >= 0) { strandRun(all, i0, i, wpx, back, i0 === LEAD - 1); i0 = -1; } } };
    const both = (back) => { runs(back, LEAD - 1, F); if (F < M) { g.globalAlpha = sh.fade.a; runs(back, F - 1, M); g.globalAlpha = 1; } };
    drawItems(sh.ctx, 0, prog, del); both(true); drawItems(sh.ctx, 1, prog, del); both(false); drawItems(sh.ctx, 2, prog, del);
    if (!still) raf = requestAnimationFrame(frame);
  }
  const kick = () => { if (!raf && vis) raf = requestAnimationFrame(frame); };
  const io = new IntersectionObserver((l) => { const e = l[l.length - 1]; vis = e.isIntersecting; kick(); }); io.observe(section);
  const ro = new ResizeObserver(() => { size(); kick(); }); ro.observe(stage);
  on(window, 'scroll', () => { lastScroll = performance.now(); kick(); }); on(document, 'visibilitychange', kick); size();
  on(rm, 'change', kick); // reduced motion switched on or off: redraw at once (a still, or the loop again)
  return () => { ac.abort(); io.disconnect(); ro.disconnect(); cancelAnimationFrame(raf); stage.remove(); section.classList.remove('has-strand'); };
}
