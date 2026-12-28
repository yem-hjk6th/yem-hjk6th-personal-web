// What closes the building: the metal on the roofs, window panels, fins and the glass behind them. The panels come from outside, right behind the plane that turns the plain volumes into timber.
// Every panel is a shallow funnel of four folded faces with its pane at the back, as in the corner (corner-parts.js).
import { builder } from './build.js';
import { ROOFS } from './building-model.js';
import { BAR, BY, CLOSE, FT, lay, over } from './building.js';
import { CLOSED, FINS, LIGHTS, RAILS, TALL, WALLS } from './facade.js';
import { PASSES } from './massing.js';

const COME = 15, STYLE = { panel: [0, 0x9aa1a6, 1.5], fin: [14, 0xb9bfc3, 1.5], sheet: [7, 0x8d959b, 1.2], closed: [14, 0x959ca1, 2.4], pane: [0, 0x5b706b, 0.3], rail: [0, 0x7d908c, 0.2], light: [1, 0x7d908c, 0.2] }; // how far outside a panel sets off (feet); the third number: density of glass, or for metal its share of the evening light, more on the walls, so that the outline of the three volumes shows
const style = (key) => { const [k, c, d] = STYLE[key]; return [k, c, d * (d < 1 ? 255 : 100)]; };
const inside = (x, y) => { let on = false; for (let i = 0, j = BAR.length - 1; i < BAR.length; j = i++) { const [a, b] = BAR[i], [c, d] = BAR[j]; if ((b > y) !== (d > y) && x < ((c - a) * (y - b)) / (d - b) + a) on = !on; } return on; };
/** When a part sets off: after the plane has passed it; the walls below the mixing bar, the bar, the walls above it. */
const when = (zone, y) => PASSES(y) + 0.1 + zone * 0.09;

export function* layShell() {
  const b = builder({ by: BY, style }), { quad, block, plate } = b; b.scale(FT); const out = ([x, y]) => [x * COME * FT, y * COME * FT, 0]; let last = 0;
  const P = (key, at, o, glass = false) => { last = Math.max(last, at + CLOSE); b.P(key, { d: at, o, glass }); };

  // ---- window panels ----
  for (const [zone, u, v, du, dv, side, mods] of WALLS) {
    yield; const n = [-dv * side, du * side], at = (s, h, d) => [u + du * s + n[0] * d, v + dv * s + n[1] * d, h];
    for (const [l, r, foot, ...rows] of mods) {
      const s0 = l / 10, s1 = r / 10, t = when(zone * 2, v + (dv * (s0 + s1)) / 2), far = out(n); let z = foot / 10; const panes = []; P('panel', t, far);
      for (const [top, a, c, lo, hi, top2 = top, hi2 = hi] of rows) {
        const O = [[s0, z], [s1, z], [s1, top2 / 10], [s0, top / 10]], B = [[s0 + a / 10, lo / 10], [s0 + c / 10, lo / 10], [s0 + c / 10, hi2 / 10], [s0 + a / 10, hi / 10]], mid = at((s0 + s1) / 2, z + 1, -3);
        for (let e = 0; e < 4; e++) { const g = (e + 1) % 4; quad([at(...O[e], 0.25), at(...O[g], 0.25), at(...B[g], -0.22), at(...B[e], -0.22)], mid); } panes.push(B); z = Math.max(top, top2) / 10;
      }
      P('pane', t, far, true); for (const B of panes) quad(B.map((q) => at(...q, -0.24)), at((s0 + s1) / 2, z, -3));
    }
  }
  // ---- mixing bar: half-round fins before tall panes, a band below and above ----
  let count = 0; for (const [u, v, du, dv, r, parts] of FINS) {
    if (++count % 20 === 0) yield;
    const n = [-dv, du], N = 4, pt = (k, deep, z) => { const x = (2 * k) / N - 1; return [u + du * r * x + n[0] * deep * (1 - x * x), v + dv * r * x + n[1] * deep * (1 - x * x), z]; }, nr = (k, deep) => { const x = (2 * k) / N - 1, p = [(du * 2 * x * deep) / r + n[0], (dv * 2 * x * deep) / r + n[1]], l = Math.hypot(...p); return [p[0] / l, p[1] / l, 0]; };
    P('fin', when(1, v), out(n)); let z = 28.1; for (const [top, deep] of parts) { const c = Math.min(top / 10, 57.4); if (c - z > 0.1) for (let k = 0; k < N; k++) quad([pt(k, deep, z), pt(k + 1, deep, z), pt(k + 1, deep, c), pt(k, deep, c)], [u - n[0] * 3, v - n[1] * 3, (z + c) / 2], [nr(k, deep), nr(k + 1, deep), nr(k + 1, deep), nr(k, deep)], (k ? 8 : 0) | (k < N - 1 ? 2 : 0)); z = top / 10; }
  }
  yield; for (const [x0, y0, x1, y1] of TALL) {
    const l = Math.hypot(x1 - x0, y1 - y0), d = [(x1 - x0) / l, (y1 - y0) / l]; let n = [-d[1], d[0]]; if (inside((x0 + x1) / 2 + n[0] * 1.5, (y0 + y1) / 2 + n[1] * 1.5)) n = [-n[0], -n[1]]; const t = when(1, (y0 + y1) / 2), at = (e, w, z) => [e ? x1 + n[0] * w : x0 + n[0] * w, e ? y1 + n[1] * w : y0 + n[1] * w, z];
    P('pane', t, out(n), true); quad([at(0, -0.1, 28.1), at(1, -0.1, 28.1), at(1, -0.1, 57.4), at(0, -0.1, 57.4)], at(0, -4, 40)); for (const [z0, z1, w] of [[27.5, 28.1, 0.5], [57.4, 58, 0.75]]) { P('fin', t, out(n)); block([z0, z1].flatMap((z) => [at(0, 0, z), at(1, 0, z), at(1, w, z), at(0, w, z)])); }
  }
  // ---- closed walls, balustrades, roofs with their skylights ----
  const along = (x0, y0, x1, y1, w) => { const l = Math.hypot(x1 - x0, y1 - y0), n = [-(y1 - y0) / l, (x1 - x0) / l], m = [(x0 + x1) / 2, (y0 + y1) / 2], s = n[0] * (m[0] - 5) + n[1] * (m[1] - 10) > 0 ? 1 : -1; return { n: [n[0] * s, n[1] * s], at: (e, t, z) => [(e ? x1 : x0) + n[0] * w * t, (e ? y1 : y0) + n[1] * w * t, z] }; };
  for (const [x0, y0, x1, y1, w, z, z1, z2] of CLOSED) { const { n, at } = along(x0, y0, x1, y1, w), c = [[0, -0.5], [1, -0.5], [1, 0.5], [0, 0.5]]; P('closed', when(z > 57 ? 2 : z > 26 ? 1 : 0, (y0 + y1) / 2), out(n)); block([...c.map(([e, t]) => at(e, t, z)), ...c.map(([e, t]) => at(e, t, e ? z2 : z1))]); }
  for (const [x0, y0, x1, y1, z0, z1] of RAILS) { const { n, at } = along(x0, y0, x1, y1, 0); P('rail', when(z0 > 57 ? 2 : 1, (y0 + y1) / 2), out(n), true); quad([at(0, 0, z0), at(1, 0, z0), at(1, 0, z1), at(0, 0, z1)]); }
  yield; ROOFS.forEach((r, i) => { P('sheet', when(3, [-59, 2, 77][i]), [0, 0, COME * FT]); lay(plate, r, r[3], r[4]); });
  for (const [i, line] of LIGHTS) { P('light', when(4, [-59, 2, 77][i]), [0, 0, COME * FT], true); quad(line.map(([x, y]) => [x, y, over(ROOFS[i], ROOFS[i][4] - (i ? 0.3 : -0.1))(x, y)])); }
  return { solid: b.solid, clear: b.clear, pieces: b.pieces, last };
}
