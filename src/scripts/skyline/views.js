// Camera places of the station figure and the place of the aerial render (measured from the picture's own edges).
import { lerp, soft, STEPS, TOTAL } from './model.js';

// middle x, y, z (m), direction and height of the eye (degrees), distance, width the picture needs
// The view at the end of the facade is where the eye of the film sets out (way.js): both change together.
const S = STEPS, HOME = [-6, -38, 4, 126, 33, 770, 1.6], TRIP = [
  [0, [-10, 10, 0, 118, 40, 1180, 1.6]], [S.lines[0], [-10, 10, 0, 118, 40, 1180, 1.6]], [S.lines[0] + 1.6, [-14, 84, 8, 92, 29, 1180, 1.6]], [S.lines[1] - 0.3, [-14, 88, 8, 90, 27, 1160, 1.6]],
  [S.screens[1] - 0.4, [-16, -48, 8, 104, 30, 640, 1.6]], [S.shell[0] + 1.8, [-18, -54, 8, 108, 28, 520, 1.6]], [S.shell[1], [-18, -54, 6, 122, 31, 540, 1.6]], [S.blocks[1] - 0.6, [8, -44, 4, 127, 33, 720, 1.6]],
  [S.facade[0] + 1.6, [-14, -46, 6, 111, 20, 316, 1.6]], [S.facade[1] - 0.3, [-15, -46, 6, 104, 19, 312, 1.6]], [S.facade[1], [-15, -46, 6, 104, 19, 312, 1.6]], [S.park[0] + 2.4, [-2, -30, 2, 125, 36, 760, 1.6]], [TOTAL, HOME],
];
const VIEWS = { whole: HOME, rails: [-34, -56, 8, 177, 15, 236, 1.6], facade: [-17, -20, 9, 101, 12, 150, 1.6] };
const OPEN = [[-6, -88, 8, 109, 19, 411, 1.6], [-11, -74, 8, 140, 32, 473, 1.12]]; // the first picture, wide and for phones: near enough to the front to read the steps of the lines
const slimmer = { whole: 0.94, rails: 1, facade: 1 };
export function pose(T, name, drift, slim, out, open) {
  if (open) { OPEN[slim ? 1 : 0].forEach((v, k) => { out[k] = v; }); out[3] += (3.6 * drift * drift) / (drift + 0.4); return out; } // and turns slowly
  let a, b, u = 0; if (name) a = b = VIEWS[name]; else if (T >= TOTAL) a = b = HOME; else { let i = 0; while (i < TRIP.length - 2 && T >= TRIP[i + 1][0]) i++; a = TRIP[i][1]; b = TRIP[i + 1][1]; u = soft((T - TRIP[i][0]) / (TRIP[i + 1][0] - TRIP[i][0])); }
  for (let k = 0; k < 7; k++) out[k] = lerp(a[k], b[k], u); if (slim) { out[6] = 1.12; out[5] *= slimmer[name] ?? 1; if (!name || name === 'whole') { const e = name ? 1 : soft((T - S.blocks[0]) / 3); out[3] += 17 * e; out[4] += 5 * e; out[0] += 10 * e; } }
  if (drift) { out[3] += (name === 'rails' ? 4 : name === 'facade' ? 11 : 9) * Math.sin(drift * 0.17); out[4] += 2 * (1 - Math.cos(drift * 0.17)); } return out;
}
// the render: 2400 x 1350 pixels; f in its pixels, the middle of the picture is the middle of the lens
export const RENDER = { w: 2400, h: 1350, f: 3318.3, pos: [-561.40, 528.97, 564.73], quat: [0.158797, -0.424816, -0.833923, 0.314463] };
/** part of the render that a stage of this shape shows, as large as the picture allows and with the whole station in it */
const KEEP = [380, 1790, 230, 1010];
export function window_(aspect) {
  let w = Math.min(RENDER.w, RENDER.h * aspect); w = Math.max(w, KEEP[1] - KEEP[0]); const h = w / aspect, u0 = Math.max(0, Math.min(RENDER.w - w, (KEEP[0] + KEEP[1]) / 2 - w / 2)), v0 = h <= RENDER.h ? Math.max(0, Math.min(RENDER.h - h, (KEEP[2] + KEEP[3]) / 2 - h / 2)) : (RENDER.h - h) / 2; return { u0, u1: u0 + w, v0, v1: v0 + h };
}
