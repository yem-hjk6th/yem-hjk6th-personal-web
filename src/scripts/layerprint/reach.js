// Joint angles for a given nozzle pose, found from nearby angles by Newton steps on the arm's own chain (six equations, six joints).
import { Quaternion, Vector3 } from 'three';
import { JOINTS } from '../printcell/arm.js';

const MM = 1 / 300; // position errors count in units of 300 mm, angles in rad
function linear(A, b) { // Gaussian elimination with pivoting
  for (let i = 0; i < 6; i++) {
    let p = i; for (let r = i + 1; r < 6; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r;
    [A[i], A[p]] = [A[p], A[i]]; [b[i], b[p]] = [b[p], b[i]]; if (Math.abs(A[i][i]) < 1e-9) return null;
    for (let r = i + 1; r < 6; r++) { const f = A[r][i] / A[i][i]; for (let c = i; c < 6; c++) A[r][c] -= f * A[i][c]; b[r] -= f * b[i]; }
  }
  const x = Array(6); for (let i = 5; i >= 0; i--) { let s = b[i]; for (let c = i + 1; c < 6; c++) s -= A[i][c] * x[c]; x[i] = s / A[i][i]; }
  return x;
}
const p = new Vector3(), s = new Vector3(), r = new Quaternion(), d = new Quaternion(), o = new Vector3(), a = new Vector3(), v = new Vector3();
/** arm: from buildArm; q: start values, changed in place; returns true when the pose is met */
export function reach(arm, q, pos, quat) {
  for (let n = 0; n < 12; n++) {
    arm.pose(q); arm.tool.updateWorldMatrix(true, false); arm.tool.matrixWorld.decompose(p, r, s);
    d.copy(quat).multiply(r.invert()); if (d.w < 0) d.set(-d.x, -d.y, -d.z, -d.w);
    const l = Math.hypot(d.x, d.y, d.z), k = l < 1e-9 ? 2 : (2 * Math.atan2(l, d.w)) / l, e = [(pos.x - p.x) * MM, (pos.y - p.y) * MM, (pos.z - p.z) * MM, d.x * k, d.y * k, d.z * k];
    if (Math.max(...e.map(Math.abs)) < 1e-5) return true;
    const A = Array.from({ length: 6 }, () => Array(6));
    JOINTS.forEach(([, axis], i) => { const m = arm.nodes[`link_${i + 1}`].matrixWorld; o.setFromMatrixPosition(m); a.copy(axis).transformDirection(m); v.copy(p).sub(o).cross(a).negate(); [v.x * MM, v.y * MM, v.z * MM, a.x, a.y, a.z].forEach((x, j) => { A[j][i] = x; }); });
    const x = linear(A, e); if (!x) return false; const big = Math.max(1, Math.max(...x.map(Math.abs)) / 0.4); for (let i = 0; i < 6; i++) q[i] += x[i] / big;
  }
  return false;
}
