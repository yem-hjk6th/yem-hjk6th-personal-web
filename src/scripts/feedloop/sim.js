// One bead printed at a constant or a controlled robot speed. The controller follows the update rule of the public ROS 2 port
// (src/cl_controller/cl_controller/law.py, gated integral) on a straight line with one camera; the process is simplified:
// width = W (v_ref q / v)^a, q = plastic flow relative to normal.
export const P = { W: 5.25, vRef: 12, a: 0.72, every: 0.25, dead: 0.02, step: 0.4, vMax: 30, vMin: 3.6, lag: 0.28, near: 12.5, far: 24.5, delay: 0.057 };
const DS = 0.5, KEEP = 640; // bins of 0.5 mm, 320 mm of bead

export function createLane(controlled) {
  const w = new Float32Array(KEEP).fill(P.W), v = new Float32Array(KEEP).fill(P.vRef);
  const L = { s: 0, v: P.vRef, cmd: P.vRef, u: 0, clock: 0, read: P.W, w, head: 0, fixes: 0 }, past = [];
  const at = (b) => ((b % KEEP) + KEEP) % KEEP;
  L.width = (s) => w[at(Math.floor(s / DS))]; // width of the bead laid at distance s
  L.step = (dt, q) => {
    L.v += ((L.cmd - L.v) * dt) / P.lag; const s0 = Math.floor(L.s / DS); L.s += L.v * dt; const s1 = Math.floor(L.s / DS), now = P.W * ((P.vRef * q) / L.v) ** P.a;
    for (let b = s0 + 1; b <= s1; b++) { w[at(b)] = now; v[at(b)] = L.v; } L.now = now;
    past.push([dt, L.s]); let d = 0, k = past.length - 1; while (k > 0 && d < P.delay) d += past[k--][0]; const seen = past[Math.max(0, k)][1]; if (k > 4) past.splice(0, k - 4); // the picture is a little old
    L.clock += dt; if (L.clock < P.every - 1e-9) return; L.clock -= P.every;
    let r = 0, m = 0, sum = 0; for (let x = seen - P.far; x < seen - P.near; x += DS) { if (x < 0) continue; const b = at(Math.floor(x / DS)); r += (Math.log(w[b] / P.W) + P.a * Math.log(v[b] / P.vRef)) / P.a; sum += w[b]; m++; }
    if (m < 3) return; r /= m; L.r = r; L.read = sum / m; if (!controlled) return;
    const e = r - L.u; if (Math.abs(e) > P.dead) { L.u += Math.max(-P.step, Math.min(P.step, e)); L.fixes++; }
    L.cmd = Math.max(P.vMin, Math.min(P.vMax, P.vRef * Math.exp(L.u)));
  };
  return L;
}
