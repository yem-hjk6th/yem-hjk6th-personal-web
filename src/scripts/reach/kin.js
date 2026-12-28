// Joint angles of the KR 120 with its print head for a nozzle that stands straight or leans; the wall that it prints; how much of the wall it reaches. Units: mm, radians, z up, rail along y.
// Same chain and numbers as ../railprint/robot.js. The forearm never rolls (axis 4 stays at 0): arm, wrist and head stand in one upright plane, which is also the pose that reaches farthest.
import { clamp, lerp } from '../printcell/pack.js';

export const D = Math.PI / 180, FOOT = 689, RAIL = [-154, 3680]; // height of the robot's foot; travel of the carriage, as set on the controller
const WRIST = [-508.30704, 2.69226, 386.98365], AXIS = [0.9999956, 0, 0.00296585], SIDE = [0.00052028, 0.98449278, -0.17542435]; // nozzle straight down: wrist seen from the nozzle, direction of axis 6, second direction of the flange
const L2 = 1150, L3 = Math.hypot(1220, 115), BETA = Math.atan2(115, 1220);
const turnZ = (v, a) => { const c = Math.cos(a), s = Math.sin(a); return [c * v[0] - s * v[1], s * v[0] + c * v[1], v[2]]; }, turnY = (v, a) => { const c = Math.cos(a), s = Math.sin(a); return [c * v[0] + s * v[2], v[1], c * v[2] - s * v[0]]; };

/** tip: nozzle seen from the robot's foot; lean: its upper end leans by so much toward the direction `to` (0: away from the rail); q: the six joint angles. false: out of reach */
export function pose(tip, lean, to, q) {
  const turned = (v, psi) => turnZ(turnY(turnZ(v, psi - to), lean), to); let psi = Math.atan2(tip[1], tip[0]), w, a, r;
  const off = (p) => { const o = turned(WRIST, p); w = [tip[0] + o[0], tip[1] + o[1], tip[2] + o[2]]; a = turned(AXIS, p); r = Math.hypot(w[0], w[1]); return (a[1] * w[0] - a[0] * w[1]) / r; }; // how far axis 6 points out of the plane of the arm
  for (let i = 0; i < 8; i++) { const e = off(psi); if (Math.abs(e) < 1e-9) break; const k = (off(psi + 1e-4) - e) / 1e-4; psi -= clamp(e / k, -0.4, 0.4); } off(psi);
  const c = w[0] / r, s = w[1] / r, u = r - 330, v = 645 - w[2], k = (u * u + v * v - L2 * L2 - L3 * L3) / (2 * L2 * L3); if (Math.abs(k) > 1) return false;
  const g = Math.acos(k), t = g + BETA + Math.atan2(v, u) - Math.atan2(L3 * Math.sin(g), L2 + L3 * Math.cos(g)), ct = Math.cos(t), st = Math.sin(t), along = (n) => (c * n[0] + s * n[1]) * ct - n[2] * st, up = (n) => (c * n[0] + s * n[1]) * st + n[2] * ct;
  const b = turned(SIDE, psi), q5 = Math.atan2(-up(a), along(a));
  q[0] = -Math.atan2(w[1], w[0]); q[1] = t - g - BETA; q[2] = g + BETA; q[3] = 0; q[4] = q5; q[5] = -Math.atan2(Math.sin(q5) * along(b) + Math.cos(q5) * up(b), c * b[1] - s * b[0]); return true;
}

/** the wall: 23 ft long, 8 ft high, 4 in thick, a soft wave of 3 in; its middle line runs 6 ft 1 in from the middle of the rail */
export const WALL = { mid: 1763, long: 7010.4, high: 2438.4, thick: 101.6, x: 1854.2, wave: 76.2, waves: 3 };
WALL.right = WALL.mid - WALL.long / 2; WALL.left = WALL.mid + WALL.long / 2; WALL.k = (2 * Math.PI * WALL.waves) / WALL.long;
export const wallAt = (y) => WALL.x + WALL.wave * Math.sin(WALL.k * (y - WALL.mid)); // its middle line; the side away from the rail is the hardest to reach, so that side counts

/** reach.json: how far from the robot's own axis the nozzle gets to every height of the wall, for a lean of so many degrees to any side */
export const reader = ({ lean, full }) => (deg) => { const f = clamp(deg / (lean[1] - lean[0]), 0, lean.length - 1), i = Math.min(lean.length - 2, Math.floor(f)); return lerp(full[i], full[i + 1], f - i); };
/** the last place along the wall that the nozzle reaches from a carriage at s; side -1: to the right, 1: to the left */
export function edge(s, far, side) { let a = 0, b = far; for (let i = 0; i < 26; i++) { const m = (a + b) / 2; if (Math.hypot(wallAt(s + side * m) + WALL.thick / 2, m) < far) a = m; else b = m; } return s + side * a; }
