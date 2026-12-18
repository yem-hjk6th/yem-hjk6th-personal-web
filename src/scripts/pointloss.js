// The same chair four times: complete, and losing points at random, in patches and behind a planar cut.
// Gold = the points that are left, blue = the points taken away; they fall to the floor and stay there.
// The chair is made here from boxes, with 1,024 points spread over its surface. Plain canvas 2D.

const TAU = Math.PI * 2, COUNT = 1024, PATCH = 32;
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const lerp = (a, b, u) => a + (b - a) * u;
const smooth = (u) => { u = clamp(u); return u * u * (3 - 2 * u); };
const rng = (s) => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const mix = (a, b, u) => `rgb(${a.map((v, i) => Math.round(lerp(v, b[i], u))).join()})`;
const SHADES = 12; // far to near
const GOLD = Array.from({ length: SHADES }, (_, i) => (i < 7 ? mix([104, 80, 28], [242, 193, 78], i / 6) : mix([242, 193, 78], [255, 231, 166], (i - 6) / 5)));
const BLUE = Array.from({ length: SHADES }, (_, i) => mix([58, 82, 118], [163, 200, 255], i / (SHADES - 1)));

// a chair 0.94 high, z up, front toward -y: [x0, x1, y0, y1, z0, z1, backward lean per height]
const BOXES = [
  [-0.23, 0.23, -0.22, 0.22, 0.43, 0.475, 0],
  ...[-0.21, 0.17].map((x) => [x, x + 0.04, -0.2, -0.16, 0, 0.43, 0]),
  ...[-0.22, 0.18].map((x) => [x, x + 0.04, 0.17, 0.21, 0, 0.94, 0.16]),
  [-0.18, 0.18, 0.18, 0.2, 0.8, 0.93, 0.16], [-0.18, 0.18, 0.18, 0.2, 0.64, 0.72, 0.16],
  [-0.17, 0.17, -0.19, -0.17, 0.2, 0.235, 0], [-0.2, -0.18, -0.16, 0.17, 0.14, 0.175, 0], [0.18, 0.2, -0.16, 0.17, 0.14, 0.175, 0],
];
function chair() {
  const r = rng(7), faces = []; let A = 0;
  for (const [x0, x1, y0, y1, z0, z1, k] of BOXES) for (let f = 0; f < 6; f++) {
    const d = [x1 - x0, y1 - y0, z1 - z0], a = f >> 1, [u, v] = [0, 1, 2].filter((i) => i !== a); A += d[u] * d[v];
    faces.push([A, () => { const q = [x0, y0, z0]; q[a] += f % 2 ? d[a] : 0; q[u] += r() * d[u]; q[v] += r() * d[v]; q[1] += k * Math.max(0, q[2] - 0.45); return q; }]);
  }
  const pool = Array.from({ length: 7000 }, () => { const s = r() * A; return faces.find((f) => f[0] >= s)[1](); });
  return farthest(pool, COUNT, 0);
}
// farthest point sampling: n points spread evenly over the pool
function farthest(pool, n, i) {
  const d = new Float64Array(pool.length).fill(1e9), out = [];
  for (let k = 0; k < n; k++) {
    const c = pool[i]; out.push(c); let best = -1;
    for (let j = 0; j < pool.length; j++) { const p = pool[j], e = (p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2 + (p[2] - c[2]) ** 2; if (e < d[j]) d[j] = e; if (d[j] > best) { best = d[j]; i = j; } }
  }
  return out;
}
const unit = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const CUT = unit([0.5, 0.28, 0.82]); // the planar cut takes the points farthest along this direction
// the order in which the points go, as [key, point]: smallest key first
const ORDERS = {
  none: () => [],
  random: (P) => { const r = rng(11); return P.map((_, i) => [r(), i]); },
  patch: (P) => { // local holes of 32 points around spread-out centres, taken in random order
    const r = rng(23), left = new Set(P.keys()), o = [];
    const centres = farthest(P, COUNT / PATCH, 5).map((c) => [r(), c]).sort((a, b) => a[0] - b[0]);
    for (const [, c] of centres) [...left].map((i) => [Math.hypot(P[i][0] - c[0], P[i][1] - c[1], P[i][2] - c[2]), i]).sort((a, b) => a[0] - b[0]).slice(0, PATCH).forEach(([, i]) => { left.delete(i); o.push([o.length, i]); });
    return o;
  },
  plane: (P) => P.map((p, i) => [-dot(p, CUT), i]),
};

export function mountPointLoss(fig) {
  const levels = JSON.parse(fig.dataset.levels), n = levels.length, rm = matchMedia('(prefers-reduced-motion: reduce)');
  const play = fig.querySelector('[data-act="play"]'), slider = fig.querySelector('input'), share = fig.querySelector('[data-share]');
  const P = chair(), r = rng(3), ac = new AbortController(), sx = new Float32Array(COUNT), sy = new Float32Array(COUNT);
  const drift = P.map(() => { const a = r() * TAU, d = 0.05 + 0.13 * Math.sqrt(r()); return [Math.cos(a) * d, Math.sin(a) * d, r()]; });
  const heights = P.map((p) => dot(p, CUT)).sort((a, b) => b - a);
  const panels = [...fig.querySelectorAll('[data-removal]')].map((el) => {
    const kind = el.dataset.removal, rank = new Float32Array(COUNT).fill(2), cv = el.querySelector('canvas'); // rank: the removed share at which a point goes
    ORDERS[kind](P).sort((a, b) => a[0] - b[0]).forEach(([, i], k) => { rank[i] = k / COUNT; });
    const push = kind === 'plane' ? 0.1 : 0; // cut points slide off the plane first
    const land = P.map((q, i) => { const x = q[0] + drift[i][0] + CUT[0] * push, y = q[1] + drift[i][1] + CUT[1] * push, k = Math.min(1, (0.31 + 0.09 * drift[i][2]) / Math.hypot(x, y)); return [x * k, y * k]; }); // inside the ring on the floor
    return { el, kind, rank, land, cv, g: cv.getContext('2d'), out: el.querySelector('output'), acc: JSON.parse(el.dataset.accuracy), f: new Float32Array(COUNT), ids: [...P.keys()], depth: new Float32Array(COUNT), W: 0, H: 0 };
  });

  // one lap: complete, one level after the other, a rest at the last one, and back
  const FIRST = 1.5, MOVE = 0.6, HOLD = 0.75, LAST = 3.4, BACK = 1.1, LAP = FIRST + (n - 1) * MOVE + (n - 2) * HOLD + LAST + BACK;
  const lap = (T) => { // -> [removed share, level shown]; on the way back the numbers are hidden
    let s = T - FIRST; if (s < 0) return [0, 0];
    for (let k = 1; k < n; k++) {
      if (s < MOVE) return [lerp(levels[k - 1], levels[k], smooth(s / MOVE)) / 100, s < MOVE * 0.6 ? k - 1 : k]; s -= MOVE;
      const h = k === n - 1 ? LAST : HOLD; if (s < h) return [levels[k] / 100, k]; s -= h;
    }
    return [(levels[n - 1] / 100) * (1 - smooth(s / 0.55)), 0];
  };
  let playing = !rm.matches, level = -1, rho = rm.matches ? levels[n - 1] / 100 : 0, t = 0, turn = 0, last = 0, raf = 0, vis = false, jump = true;

  function show(k) {
    if (k === level) return; level = k; slider.value = String(k); share.textContent = `${levels[k]}%`;
    for (const p of panels) p.out.textContent = `${(p.acc[k] ?? p.acc[0]).toFixed(1)}%`;
    slider.setAttribute('aria-valuetext', `${levels[k]}%. Accuracy: ${panels.filter((p) => p.kind !== 'none').map((p) => `${p.el.dataset.name} ${p.out.textContent}`).join(', ')}`);
  }
  const label = () => { play.textContent = playing ? 'Pause' : 'Play'; };
  function size() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    for (const p of panels) { const b = p.cv.getBoundingClientRect(); p.W = b.width; p.H = b.height; p.cv.width = Math.round(b.width * dpr); p.cv.height = Math.round(b.height * dpr); p.g.setTransform(dpr, 0, 0, dpr, 0, 0); }
  }

  function draw(p, dt, az) {
    const { g, W, H, f, rank, land, ids, depth } = p; if (!W) return;
    const el = 0.3, ce = Math.cos(el), se = Math.sin(el), ca = Math.cos(az), sa = Math.sin(az), s = Math.min(W / 0.86, H / 1.3), cx = W / 2, cy = H * 0.5 + s * 0.435;
    const at = (x, y, z) => { const X = x * ca - y * sa, Y = x * sa + y * ca; return [cx + X * s, cy - (z * ce + Y * se) * s, z * se - Y * ce]; };
    g.clearRect(0, 0, W, H);
    g.strokeStyle = 'rgba(242,242,242,.28)'; g.lineWidth = 1; g.beginPath(); g.ellipse(cx, cy, 0.41 * s, 0.41 * s * se, 0, 0, TAU); g.stroke();
    for (let i = 0; i < COUNT; i++) { // f: 0 = on the chair, 1 = on the floor
      const gone = rank[i] < rho, q = P[i], d = land[i];
      const u = f[i] = jump ? +gone : clamp(f[i] + (gone ? dt / (0.16 + 0.5 * Math.sqrt(q[2])) : -dt / 0.5));
      const a = at(lerp(q[0], d[0], u), lerp(q[1], d[1], u), q[2] * (1 - u * u) + 0.02 * drift[i][2] * u);
      sx[i] = a[0]; sy[i] = a[1]; depth[i] = a[2];
    }
    ids.sort((a, b) => depth[a] - depth[b]);
    const R = Math.max(1.15, s * 0.0092);
    for (const i of ids) {
      const k = clamp(Math.floor(((depth[i] + 0.3) / 0.85) * SHADES), 0, SHADES - 1), gone = f[i] > 0.02;
      g.fillStyle = (gone ? BLUE : GOLD)[k]; g.beginPath(); g.arc(sx[i], sy[i], R * (0.8 + 0.035 * k) * (gone ? 0.85 : 1), 0, TAU); g.fill();
    }
    if (p.kind === 'plane' && rho > 0.004 && !(playing && t > LAP - BACK)) { // the cut itself
      const mid = [0, 0, 0.47], e = heights[clamp(Math.round(rho * COUNT), 0, COUNT - 1)] - dot(mid, CUT), o = mid.map((v, i) => v + CUT[i] * e);
      const a = unit([-CUT[1], CUT[0], 0]), b = [CUT[1] * a[2] - CUT[2] * a[1], CUT[2] * a[0] - CUT[0] * a[2], CUT[0] * a[1] - CUT[1] * a[0]];
      g.globalAlpha = smooth(rho / 0.06); g.strokeStyle = 'rgba(242,242,242,.75)'; g.lineWidth = 1.1; g.beginPath();
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([u, v], i) => { const q = at(...o.map((c, j) => c + (a[j] * u + b[j] * v) * 0.31)); if (i) g.lineTo(q[0], q[1]); else g.moveTo(q[0], q[1]); });
      g.closePath(); g.stroke(); g.globalAlpha = 1;
    }
  }
  function frame(now) {
    raf = 0; if (!vis) { last = 0; return; }
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0; last = now;
    if (playing) { t = (t + dt) % LAP; const [q, k] = lap(t); rho = q; show(k); }
    fig.classList.toggle('is-back', playing && t > LAP - BACK);
    if (!rm.matches) turn += dt;
    for (const p of panels) draw(p, dt, 0.62 + 0.34 * Math.sin(turn * 0.45));
    jump = rm.matches; // reduced motion: a still picture, redrawn when the slider moves
    if (!rm.matches) raf = requestAnimationFrame(frame);
  }
  const kick = () => { if (!raf && vis) raf = requestAnimationFrame(frame); };
  play.addEventListener('click', () => {
    playing = !playing; if (playing) t = level < 1 || level === n - 1 ? 0 : FIRST + level * MOVE + (level - 1) * HOLD; // go on from the level on screen
    label(); kick();
  }, { signal: ac.signal });
  slider.addEventListener('input', () => { playing = false; label(); const k = Number(slider.value); rho = levels[k] / 100; show(k); kick(); }, { signal: ac.signal });
  const io = new IntersectionObserver(([e]) => { vis = e.isIntersecting; kick(); }, { rootMargin: '80px 0px' }); io.observe(fig);
  const ro = new ResizeObserver(() => { size(); kick(); }); ro.observe(fig.querySelector('.panels'));
  size(); show(rm.matches ? n - 1 : 0); label(); play.hidden = rm.matches; fig.classList.add('is-live');
  return () => { ac.abort(); io.disconnect(); ro.disconnect(); cancelAnimationFrame(raf); };
}
