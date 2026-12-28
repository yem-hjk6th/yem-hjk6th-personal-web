// One dome-shaped layer, ten nozzle tilts per point, planned by dynamic programming. No drawing here.
// Kinematics, limits and motion costs as in github.com/yem-hjk6th/kuka-sim (URDF of the KR10 R1100-2, TOOL 3, config/planner.yaml).
// Units: mm, radians. Frame: robot base. The nozzle direction is tool +X; the rotation about the nozzle stays fixed (flange towards the robot).
const D = Math.PI / 180, TAU = 2 * Math.PI;
export const TOOL = [225.55, -0.6, 72.83]; // nozzle tip in the flange frame
const D1 = 400, A1 = 25, A2 = 560, A3 = Math.hypot(515, 25), DELTA3 = Math.atan2(25, 515), D6 = 90; // from the joint origins
export const LIMITS = [[-170, 170], [-190, 45], [-120, 156], [-185, 185], [-120, 120], [-350, 350]].map((l) => l.map((x) => x * D));
export const VMAX = [300, 225, 330, 360, 360, 433].map((x) => x * D); // rad/s, URDF values
export const COST = { margin: 2 * D, limitZone: 30 * D, wristZone: 20 * D, speed: 12 }; // planner.yaml: weights of limits, wrist and smoothness are 1
export const ARM = { forearm: 65, keep: 10, motor: [[-43, 43, -44, 44, 318, 491], [-29, 13, -57, -37, 438, 482]] }; // radius of the forearm as in planner.yaml; free distance to it; gearbox with motor and the terminal box as boxes in the head's frame (x towards the hopper, z up along the nozzle)
export const PART = { x: 713, y: -410, a: 120, base: 10, height: 70, board: 0.95 }; // place and size of the repository's dome test; 70 mm high (there 80), so that the heater also clears the slope with a vertical nozzle
export const NOZZLE = { r: 2.92, layer: 1.06 }; // flat end of the nozzle in the model and height of the new layer
export const N = 301, K = 10, STEP = 5 * D, LINES = 6;
export const REACH = 2; // from one point to the next the tilt changes by two steps (10 degrees) at most, in the plan as in the learner's trials: a change of 15 led the motion between two points through tilts that the motor rules out

/** height of the layer above the patch's flat rim and its slope: a smooth bump, level at r = a and at the top */
export const bump = (u, v, H = PART.height) => { const w = Math.max(0, 1 - (u * u + v * v) / (PART.a * PART.a)); return H * w * w; };
export const slope = (r, H = PART.height) => (r >= PART.a ? 0 : Math.atan((4 * H * r * (1 - (r * r) / (PART.a * PART.a))) / (PART.a * PART.a)));

/** 301 points at equal distance along a raster of six lines over the patch */
export function makeTask(H = PART.height) {
  const { a } = PART, fine = [[-a, -a]]; const walk = (u1, v1) => { const [u0, v0] = fine[fine.length - 1], n = Math.ceil(Math.hypot(u1 - u0, v1 - v0) / 0.1); for (let i = 1; i <= n; i++) fine.push([u0 + ((u1 - u0) * i) / n, v0 + ((v1 - v0) * i) / n]); };
  for (let l = 0; l < LINES; l++) { const v = -a + (2 * a * l) / (LINES - 1); if (l) walk(l % 2 ? a : -a, v); walk(l % 2 ? -a : a, v); }
  const s = new Float64Array(fine.length); for (let i = 1; i < fine.length; i++) s[i] = s[i - 1] + Math.hypot(fine[i][0] - fine[i - 1][0], fine[i][1] - fine[i - 1][1], bump(...fine[i], H) - bump(...fine[i - 1], H));
  const L = s[s.length - 1], ds = L / (N - 1), P = { n: N, H, ds, length: L, u: new Float64Array(N), v: new Float64Array(N), z: new Float64Array(N), s: new Float64Array(N), slope: new Float64Array(N), az: new Float64Array(N) };
  for (let i = 0, j = 0; i < N; i++) {
    const at = Math.min(L, i * ds); while (j < s.length - 2 && s[j + 1] < at) j++; const f = Math.min(1, Math.max(0, (at - s[j]) / (s[j + 1] - s[j])));
    const u = fine[j][0] + f * (fine[j + 1][0] - fine[j][0]), v = fine[j][1] + f * (fine[j + 1][1] - fine[j][1]);
    P.u[i] = u; P.v[i] = v; P.z[i] = PART.board + PART.base + bump(u, v, H); P.s[i] = at; P.slope[i] = slope(Math.hypot(u, v), H); P.az[i] = Math.atan2(v, u); // the surface normal leans away from the dome's axis
  }
  return P;
}

/** nozzle axis (unit vector from the tip up into the nozzle) for a tilt towards azimuth az */
export const axisOf = (tilt, az) => [Math.sin(tilt) * Math.cos(az), Math.sin(tilt) * Math.sin(az), Math.cos(tilt)];

const wrap = (x) => x - TAU * Math.round(x / TAU);
/** joint angles for the tip at p with the nozzle axis n: front shoulder, elbow up, wrist not flipped (the pose of the print programs); null if out of reach */
export function solve(p, n, out = new Float64Array(6)) {
  // tool frame: x = -n, z = base +X at right angles to it, y = z cross x
  const dx = -n[0], dy = -n[1], dz = -n[2]; let zx = 1 - dx * dx, zy = -dx * dy, zz = -dx * dz; const l = Math.hypot(zx, zy, zz); zx /= l; zy /= l; zz /= l;
  const yx = zy * dz - zz * dy, yy = zz * dx - zx * dz, yz = zx * dy - zy * dx, [tx, ty, tz] = TOOL;
  const wx = p[0] - (dx * tx + yx * ty + zx * tz) - D6 * zx, wy = p[1] - (dy * tx + yy * ty + zy * tz) - D6 * zy, wz = p[2] - (dz * tx + yz * ty + zz * tz) - D6 * zz; // wrist centre
  const q1 = Math.atan2(-wy, wx), u = Math.hypot(wx, wy) - A1, v = D1 - wz, c2 = (u * u + v * v - A2 * A2 - A3 * A3) / (2 * A2 * A3); if (c2 > 1 || c2 < -1) return null;
  const t2 = Math.acos(c2), q2 = Math.atan2(v, u) - Math.atan2(A3 * Math.sin(t2), A2 + A3 * Math.cos(t2)), q3 = t2 + DELTA3;
  const c = Math.cos(q1), s = Math.sin(q1), C = Math.cos(q2 + q3), S = Math.sin(q2 + q3); // R03 = Rz(-q1) Ry(q2 + q3), M = R03' R
  const r = (x, y, z) => { const h = c * x - s * y; return [C * h - S * z, s * x + c * y, S * h + C * z]; }, X = r(dx, dy, dz), Y = r(yx, yy, yz), Z = r(zx, zy, zz);
  const a = Math.atan2(-Z[1], Z[2]), ca = Math.cos(a), sa = Math.sin(a), g = Math.atan2(ca * X[1] + sa * X[2], ca * Y[1] + sa * Y[2]), b = Math.atan2(Z[0], ca * Z[2] - sa * Z[1]);
  out[0] = q1; out[1] = wrap(q2); out[2] = wrap(q3); out[3] = wrap(-a); out[4] = wrap(b - Math.PI / 2); out[5] = wrap(-g); if (out[1] > LIMITS[1][1]) out[1] -= TAU;
  return out;
}

/** free distance between the motor and the robot's own forearm (a capsule from the wrist to the elbow) for the joint angles q and the nozzle axis n */
export function armGap(n, q) {
  const l = Math.hypot(1 - n[0] * n[0], n[0] * n[1], n[0] * n[2]), zx = (1 - n[0] * n[0]) / l, zy = (-n[0] * n[1]) / l, zz = (-n[0] * n[2]) / l, yx = zz * n[1] - zy * n[2], yy = zx * n[2] - zz * n[0], yz = zy * n[0] - zx * n[1]; // head frame: x = z of the tool, y, z = n
  const C = Math.cos(q[1] + q[2]), fx = C * Math.cos(q[0]), fy = -C * Math.sin(q[0]), fz = -Math.sin(q[1] + q[2]), a = fx * zx + fy * zy + fz * zz, b = fx * yx + fy * yy + fz * yz, c = fx * n[0] + fy * n[1] + fz * n[2]; let best = Infinity; // forearm axis
  for (let t = 0; t <= 515; t += 5) { const X = -TOOL[2] - D6 - t * a, Y = -TOOL[1] - t * b, Z = TOOL[0] - t * c; for (const m of ARM.motor) { const x = Math.max(m[0] - X, X - m[1], 0), y = Math.max(m[2] - Y, Y - m[3], 0), z = Math.max(m[4] - Z, Z - m[5], 0), d = x * x + y * y + z * z; if (d < best) best = d; } }
  return Math.sqrt(best) - ARM.forearm;
}

/** how deep the edge of the nozzle's flat end stands in the finished surface below the new layer (mm; below 0: clear of it). The dome is round and the tilt
 *  leans away from its axis, so the distance r from the axis and the tilt are enough. Only shown, not part of the plan. */
export function edgeDepth(r, tilt) {
  const c = NOZZLE.r * Math.cos(tilt), s = NOZZLE.r * Math.sin(tilt), z = bump(r, 0); let deep = -Infinity;
  for (let k = 0; k < 24; k++) { const a = (k * TAU) / 24, q = Math.hypot(r + c * Math.cos(a), NOZZLE.r * Math.sin(a)); deep = Math.max(deep, (bump(q, 0) - z + s * Math.cos(a)) * Math.cos(slope(q)) - NOZZLE.layer); }
  return deep;
}
/** the smallest tilt at which that edge is clear of the surface */
export function clearTilt(r) { let lo = 0, hi = slope(r); if (edgeDepth(r, 0) <= 0) return 0; for (let k = 0; k < 14; k++) { const t = (lo + hi) / 2; if (edgeDepth(r, t) > 0) lo = t; else hi = t; } return hi; }
/** the largest one: with more tilt the other side of the edge cuts in */
export function mostTilt(r) { let lo = slope(r), hi = lo + 45 * D; for (let k = 0; k < 14; k++) { const t = (lo + hi) / 2; if (edgeDepth(r, t) > 0) hi = t; else lo = t; } return lo; }
/** the tilt at which the motor comes to within ARM.keep of the forearm at point i, between the last free tilt k - 1 and the first one ruled out, k */
export function motorTilt(P, i, k) { let lo = (k - 1) * STEP, hi = k * STEP; const q = new Float64Array(6), p = [PART.x + P.u[i], PART.y + P.v[i], P.z[i]]; for (let j = 0; j < 12; j++) { const t = (lo + hi) / 2, n = axisOf(t, P.az[i]); if (!solve(p, n, q) || armGap(n, q) < ARM.keep) hi = t; else lo = t; } return lo; }

/** every pose of the task with its cost, and the cost of every change of tilt between neighbouring points */
export function tabulate(P) {
  const q = new Float64Array(N * K * 6), node = new Float64Array(N * K), off = new Float64Array(N * K), step = new Float64Array(N * K * K), o = new Float64Array(6); let blocked = 0, touch = 0, margin = Infinity, a5 = Infinity;
  for (let i = 0; i < N; i++) for (let k = 0; k < K; k++) {
    const j = i * K + k, n = axisOf(k * STEP, P.az[i]), ok = solve([PART.x + P.u[i], PART.y + P.v[i], P.z[i]], n, o); let cost = 0;
    if (ok) { for (let m = 0; m < 6; m++) { q[j * 6 + m] = o[m]; const d = Math.min(o[m] - LIMITS[m][0], LIMITS[m][1] - o[m]) - COST.margin; if (d < 0) cost = Infinity; margin = Math.min(margin, d); cost += Math.max(0, 1 - d / COST.limitZone) ** 2; } cost += Math.max(0, 1 - Math.abs(o[4]) / COST.wristZone) ** 2; a5 = Math.min(a5, Math.abs(o[4])); if (armGap(n, o) < ARM.keep) { cost = Infinity; touch++; } } else cost = Infinity;
    if (cost === Infinity) blocked++; node[j] = cost; off[j] = ((k * STEP - P.slope[i]) / (45 * D)) ** 2; // placeholder for print quality: squared angle between nozzle and surface normal
  }
  const most = VMAX.map((v) => (v * P.ds) / COST.speed);
  for (let i = 1; i < N; i++) for (let a = 0; a < K; a++) for (let b = 0; b < K; b++) { let c = Math.abs(a - b) > REACH ? Infinity : 0; for (let m = 0; m < 6; m++) { const d = (q[(i * K + b) * 6 + m] - q[((i - 1) * K + a) * 6 + m]) / most[m]; c += d * d; if (d > 1 || d < -1) c = Infinity; } step[(i * K + a) * K + b] = c; }
  return { q, node, off, step, blocked, touch, margin, a5 };
}

/** dynamic programming: the tilt (0..9) at every point with the lowest total cost, for a weight of the print-quality term */
export function plan(T, weight, out = new Uint8Array(N)) {
  let cost = new Float64Array(K), next = new Float64Array(K); const from = new Uint8Array(N * K);
  for (let k = 0; k < K; k++) cost[k] = T.node[k] + weight * T.off[k];
  for (let i = 1; i < N; i++) {
    for (let b = 0; b < K; b++) { let best = Infinity, at = 0; for (let a = 0; a < K; a++) { const c = cost[a] + T.step[(i * K + a) * K + b]; if (c < best) { best = c; at = a; } } next[b] = best + T.node[i * K + b] + weight * T.off[i * K + b]; from[i * K + b] = at; }
    [cost, next] = [next, cost];
  }
  let k = 0; for (let j = 1; j < K; j++) if (cost[j] < cost[k]) k = j; const total = cost[k];
  for (let i = N - 1; i >= 0; i--) { out[i] = k; k = from[i * K + k]; }
  return { tilt: out, cost: total };
}

/** what a plan costs: motion (as in the planner), print-quality term without its weight */
export function measure(T, tilt) {
  let motion = 0, off = 0; for (let i = 0; i < N; i++) { const j = i * K + tilt[i]; motion += T.node[j]; off += T.off[j]; if (i) motion += T.step[(i * K + tilt[i - 1]) * K + tilt[i]]; }
  return { motion, off };
}

/** The course that is shown, by the arm, the needles and the chart: the steps of a plan (rad) rounded over five points. Checked every 0.1 mm of the layer, at all 101 settings of the slider and for
 *  everything between the lowest and the highest of these courses: the motor stays 11.0 mm or more from the forearm. */
export function course(tilt, out = new Float64Array(N)) { const at = (i) => tilt[Math.min(N - 1, Math.max(0, i))]; for (let i = 0; i < N; i++) out[i] = 0.06 * (at(i - 2) + at(i + 2)) + 0.24 * (at(i - 1) + at(i + 1)) + 0.4 * at(i); return out; }
/** degrees turned by the six joints along a course */
export function turned(P, tilt) { const q = new Float64Array(6), was = new Float64Array(6); let turn = 0; for (let i = 0; i < N; i++) { solve([PART.x + P.u[i], PART.y + P.v[i], P.z[i]], axisOf(tilt[i], P.az[i]), q); for (let m = 0; i && m < 6; m++) turn += Math.abs(q[m] - was[m]); was.set(q); } return turn / D; }

/** Tabular reinforcement learning on the same task. Each trial is one simulated layer from the first point to the last. The learner is not given the costs: it only sees
 *  what each step it tries has cost, the print-quality term with 30 % noise. An action changes the tilt by at most REACH steps, as in the plan; half of the steps are random.
 *  The cost of a step is averaged over its trials; the value of a step is that mean plus the best value known at the next point. Steps never tried are not counted on. */
export function createLearner(T, weight, seed = 1) {
  const A = 2 * REACH + 1, EXPLORE = 0.5, NOISE = 0.3, Q = new Float64Array(N * K * A).fill(-Infinity), mean = new Float64Array(N * K * A), tried = new Uint32Array(N * K * A), first = new Float64Array(K).fill(-Infinity), live = new Uint8Array(N * K), S = new Uint8Array(N), act = new Uint8Array(N), R = new Float64Array(N); let trials = 0, z = seed | 0;
  const rnd = () => { z = (z + 0x6d2b79f5) | 0; let t = Math.imul(z ^ (z >>> 15), 1 | z); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }, gauss = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(TAU * rnd());
  const open = (i, k, a) => { const b = k + a - REACH; return b >= 0 && b < K && live[i * K + b] && T.step[(i * K + k) * K + b] < Infinity; };
  for (let i = N - 1; i >= 0; i--) for (let k = 0; k < K; k++) { let way = i === N - 1; for (let a = 0; a < A && !way; a++) way = open(i + 1, k, a); live[i * K + k] = way && T.node[i * K + k] < Infinity ? 1 : 0; } // a step into a blocked tilt, or into one without a way on, is not available
  const start = () => { let m = 0; for (let k = 1; k < K; k++) if (first[k] > first[m]) m = k; return m; }, best = (i, k) => { const o = (i * K + k) * A; let m = -1; for (let a = 0; a < A; a++) if (Q[o + a] > (m < 0 ? -Infinity : Q[o + m])) m = a; return m; };
  return {
    get trials() { return trials; },
    trial() {
      trials++; S[0] = start(); if (rnd() < EXPLORE) do S[0] = (rnd() * K) | 0; while (!live[S[0]]);
      for (let i = 0; i < N - 1; i++) { const k = S[i]; let a = rnd() < EXPLORE ? -1 : best(i, k); if (a < 0) do a = (rnd() * A) | 0; while (!open(i + 1, k, a)); const b = k + a - REACH, j = (i + 1) * K + b; act[i] = a; S[i + 1] = b; R[i] = -(T.step[((i + 1) * K + k) * K + b] + T.node[j] + weight * T.off[j] * (1 + NOISE * gauss())); }
      let v = 0; for (let i = N - 2; i >= 0; i--) { const o = (i * K + S[i]) * A, q = o + act[i]; mean[q] += (R[i] - mean[q]) / ++tried[q]; Q[q] = mean[q] + v; v = Q[o + best(i, S[i])]; } first[S[0]] = v - T.node[S[0]] - weight * T.off[S[0]];
    },
    /** the tilts it would choose now */
    choice(out) { out[0] = start(); for (let i = 0; i < N - 1; i++) { const a = best(i, out[i]); out[i + 1] = out[i] + (a < 0 ? 0 : a - REACH); } return out; },
  };
}
