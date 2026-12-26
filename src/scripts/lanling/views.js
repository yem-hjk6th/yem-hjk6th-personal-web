// Camera places of the figure and the place of the bid render, measured from the lines of the picture.
import { EYE, H } from './data.js';
import { AHEAD, lerp, soft } from './model.js';

const [k, u0, v0, d, cx, cy] = EYE;
/** the render: 2400 x 1350 pixels, eye level with the lens shifted up; f, cx, cy in its pixels */
export const RENDER = { w: 2400, h: 1350, f: k * d, cx, cy, pos: [(cx - u0) / k, -d, H - (cy - v0) / k] };
const KEEP = { u: [150, 2256], v: [640, 1010] }; // the station in the picture
/** part of the render that a stage of this shape shows: the whole station, and no more than the picture has where that is possible */
export function crop(aspect) {
  const w = Math.max(Math.min(RENDER.w, RENDER.h * aspect), KEEP.u[1] - KEEP.u[0]), h = w / aspect, mid = (KEEP.u[0] + KEEP.u[1]) / 2;
  const a = Math.max(0, Math.min(RENDER.w - w, mid - w / 2)), b = h <= RENDER.h ? Math.max(0, Math.min(RENDER.h - h, 860 - h * 0.62)) : 860 - h * 0.62; return { u0: a, u1: a + w, v0: b, v1: b + h };
}

// middle x, y, z, direction and height of the eye (degrees), distance, width the picture needs: the two cups, the flat halves, with depth, joined, finished
const AT = {
  wide: [[0, -AHEAD, 21, -90, 2.2, 196, 1.6], [0, 0, 12, -90, 2.2, 262, 1.6], [3, 14, 10, -62, 13, 258, 1.6], [4, 12, 11, -66, 10, 250, 1.6], [5, 9, 14.5, -66, 7.2, 240, 1.6]],
  tall: [[0, -AHEAD, 21, -90, 2.2, 240, 1.11], [0, 0, 11, -90, 2.2, 376, 1.11], [7, 15, 9, -52, 13, 330, 1.11], [8, 14, 11, -52, 10.5, 326, 1.11], [8.5, 14, 14, -52, 8.5, 322, 1.11]],
}, FRONT = { wide: [0, 0, 18, -90, 2.2, 262, 1.6], tall: [0, 0, 18, -90, 2.2, 372, 1.11] };
export const SWING = { station: 8, cups: 5, square: 3 }; // degrees to each side while the finished station is shown
/** pose for a place in the story (0..4) as seven numbers; at 'start' = the two cups, at 'cups' = front of the finished station; sway: -1 to 1 */
export function pose(s, at, slim, sway, out) {
  const n = slim ? 'tall' : 'wide', P = AT[n], i = Math.max(0, Math.min(P.length - 2, Math.floor(s))), u = at ? 0 : soft(s - i), a = at === 'cups' ? FRONT[n] : at ? P[0] : P[i], b = P[i + 1]; for (let k = 0; k < 7; k++) out[k] = lerp(a[k], b[k], u); if (sway) { out[3] += (at === 'cups' ? SWING.cups : SWING.station) * sway; out[4] += 1.2 * sway * sway; } return out;
}
