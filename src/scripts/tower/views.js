// Camera places of the tower figure and the place of the dusk render of 2021 (measured from the picture's own edges).
import { lerp, soft, STEPS, TOTAL } from './model.js';

// middle x, y, z (dm), direction and height of the eye (degrees), distance, width the picture needs
const WIDE = [
  [0, [-12, -10, 345, -52, 19, 2200, 1.5]], [STEPS.corner[0] + 0.4, [-12, -10, 345, -52, 19, 2200, 1.5]], [STEPS.corner[1] - 0.8, [10, 10, 372, -45, 17, 2090, 1.5]],
  [STEPS.surface[0] + 0.6, [10, 10, 372, -44, 20, 2090, 1.5]], [STEPS.surface[1] - 0.9, [-2, -30, 345, -36, 22, 2170, 1.5]], [STEPS.arch[0] + 0.6, [-2, -30, 345, -36, 20, 2170, 1.5]], [STEPS.arch[1] - 0.4, [0, -20, 352, -43, 13, 2060, 1.5]], [STEPS.fins[1] - 0.4, [-4, -20, 345, -38, 17, 2110, 1.5]], [TOTAL, [-14, -20, 338, -47, 11.5, 2030, 1.5]],
];
const TALL = WIDE.map(([t, k]) => [t, [k[0] - 6, k[1], k[2] + 6, k[3], k[4], k[5] * 1.0, 1.05]]);
export function poses(T, tour, slim, out) {
  const P = slim ? TALL : WIDE; let i = 0; while (i < P.length - 2 && T >= P[i + 1][0]) i++; const [t0, a] = P[i], [t1, b] = P[i + 1], u = soft((T - t0) / (t1 - t0)); for (let k = 0; k < 7; k++) out[k] = lerp(a[k], b[k], u);
  if (tour > 0) { out[3] += 9 * Math.sin(tour * 0.185); out[4] += 2.2 * (1 - Math.cos(tour * 0.185)); } return out;
}

// the render: 2400 x 1350 pixels, level camera with a shifted lens; f, cx, cy in its pixels
export const RENDER = { w: 2400, h: 1350, f: 841.1, cx: 1200, cy: 1229.9, pos: [472.8, -379.85, 15.1], dir: [Math.cos((128.884 * Math.PI) / 180), Math.sin((128.884 * Math.PI) / 180)] };
const KEEP = { u: [235, 1545], v: [120, 1335] }; // the building in the picture
/** part of the render that a stage of this shape shows: as large as the picture allows, the building always whole */
export function crop(aspect) {
  let w = Math.min(RENDER.w, RENDER.h * aspect); const need = Math.max(KEEP.u[1] - KEEP.u[0], (KEEP.v[1] - KEEP.v[0]) * aspect); if (w < need) w = need; const h = w / aspect, mid = (KEEP.u[0] + KEEP.u[1]) / 2;
  const u0 = w <= RENDER.w ? Math.max(0, Math.min(RENDER.w - w, mid - w / 2)) : (RENDER.w - w) / 2, v0 = h <= RENDER.h ? Math.max(0, Math.min(RENDER.h - h, KEEP.v[0] - 40)) : (RENDER.h - h) / 2; return { u0, u1: u0 + w, v0, v1: v0 + h };
}
