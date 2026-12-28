// Names in the pictures of the opening. While the unit is open each group has its name beside it; on a phone at most four at a time. In the casting they stand beside cage, mold and concrete.
// In a near view a thin line leads from a point on the layer to its name; the names stand in steps, so that none covers another.
import { clamp, smooth } from '../../printcell/pack.js';
import { CAST, H, layout, LIE, T, TIMES, X, C } from './film.js';

const OUT = CAST - 0.15, B1 = 1.25, B2 = 1.65, B3 = 2.1, HALF = 3.4; // HALF: an upright picture shows at most four names at a time; here two of them change
// group -> from, until (s) on a wide picture, then on an upright one, then for a wide and for an upright picture: layer, point on it, shift right and down (px of a picture 1920 or 1080 px wide), side (1 = the name starts there, -1 = it ends there), 'edge' = at the edge of the picture
const GROUPS = {
  wall: [B1, OUT, B1, HALF, ['E8', [2.1, 4.1, 1.9], 30, 0, 1], ['E8', [0, 4.1, 3.7], 44, -52, -1, 'edge']],
  window: [B1, OUT, B1, HALF, ['D18', [0, -0.5, 1.7], -30, 0, -1], ['D18', [2.1, -0.5, 0.2], 44, 58, 1, 'edge']],
  roof: [B2, OUT, B2, OUT, ['R1', [2.1, 3.8, 3.54], 34, -6, 1], ['R1', [2.1, 3.8, 3.54], 34, -6, 1]],
  floor: [B2, OUT, B2, OUT, ['F7', [0, -0.4, -1.6], -30, 0, -1], ['F7', [0, -0.4, -1.6], -34, -6, -1]],
  doors: [B3, OUT, HALF + 0.15, OUT, ['D2', [-0.4, 3.88, 3.33], 36, 2, 1], ['D1', [-0.4, 2.1, 3.33], 44, -48, 1, 'edge']],
  cage: [B3, OUT, HALF + 0.15, OUT, ['S5', [3.7, 4.2, 2.1], 132, -192, -1], ['S5', [3.7, -0.3, 0], 44, 74, -1, 'edge']],
};
// the same for the casting; the points are given by the state of the casting
const PARTS = {
  cage: [0.2, TIMES.free[0], (c) => [c.cx + H / 2, C + T, c.cz + X / 2], [44, 40, 1], [44, -190, -1, 'edge']],
  mold: [0.45, TIMES.pour[0], (c, x) => [x + H + 0.08, C + T + 0.1, LIE + 0.9], [44, 0, 1], [44, 290, -1, 'edge']],
  concrete: [TIMES.pour[0] + 0.1, TIMES.stand[0], (c, x) => [x + H, C + T, LIE + 0.55], [44, 0, 1], [44, 370, -1, 'edge']],
};

export function labels(box, W) {
  const NS = 'http://www.w3.org/2000/svg', svg = box.querySelector('svg'), all = []; let was = 0, top = 0;
  const put = (kind, key, text, lead) => { const el = document.createElement('span'); el.textContent = text; el.style.opacity = 0; box.append(el); const t = { kind, key, el, a: 0, line: null, dot: null }; if (lead) { t.line = document.createElementNS(NS, 'line'); t.dot = document.createElementNS(NS, 'circle'); t.dot.setAttribute('r', 3); svg.append(t.line, t.dot); t.line.style.opacity = t.dot.style.opacity = 0; } all.push(t); };
  for (const k in GROUPS) { put('group', k, W.arms[k].name); if (W.arms[k].name.length > 16) all.at(-1).el.className = 'two'; } /* two lines on an upright picture */ for (const k in PARTS) put('part', k, W.parts[k]); for (const k in W.arms) for (const [id, text] of Object.entries(W.arms[k].parts)) put(k, id, text, true);
  return {
    /** S: scene; near: name of the near view that has been reached, or ''; still: at once, without a fade; quiet: no names now */
    place(S, T, near, dt, w, h, quiet, still) {
      const slim = w / h < 1.12, wide = Math.min(w, h * (slim ? 0.8 : 1.6)), tiny = !slim && wide < 480; box.classList.toggle('is-slim', slim); if (wide !== was) { was = wide; box.style.setProperty('--u', `${wide / 100}px`); top = box.parentElement.querySelector('.fs-btn')?.offsetHeight ? 72 : 0; /* the button for full screen stands in the upper right corner */ } /* wide: the width that the parts take; the picture itself can be wider or taller, as in full screen */ const u = S.unit, c = u.state, k = wide / (slim ? 1080 : 1920), x0 = layout(slim).S5, t = T - CAST, steps = []; svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
      const place = (at, dx, s, edge) => (edge ? (s > 0 ? dx : w - dx) : at + dx), keep = (q, x, s) => { const m = 0.014 * w, room = `${w} ${h}`; if (q.room !== room) { q.room = room; q.wide = q.el.offsetWidth; } return s > 0 ? Math.min(x, w - m - q.wide) : Math.max(x, m + q.wide); }, free = Math.abs(S.stage.user.az) < 0.3 && Math.abs(S.stage.user.el) < 0.22; // once the model is turned far the names no longer stand beside their groups
      for (const q of all) {
        let on = false, x = 0, y = 0, side = 1;
        if (q.kind === 'group') { const [a0, a1, b0, b1, flat, tall] = GROUPS[q.key], [id, at, dx, dy, s, edge] = slim ? tall : flat; on = !near && free && !tiny && T > (slim ? b0 : a0) && T < (slim ? b1 : a1); if (on || q.a > 0) { const p = S.project(u.at(id, at)); side = s; x = place(p.x, dx * k, s, edge); y = p.y + dy * k; } }
        else if (q.kind === 'part') { const [from, to, at, flat, tall] = PARTS[q.key]; on = !near && free && t > from && t < to; if (on || q.a > 0) { const p = S.project(u.at('', at(c, x0))), [dx, dy, s, edge] = slim ? tall : flat; side = s; x = place(p.x, dx * k, s, edge); y = Math.max(edge ? top : 0, p.y + dy * k); } }
        else { on = near === q.kind; if (on || q.a > 0) { const v = S.near(q.kind), [id, at] = v.names.find((n) => n[0] === q.key), p = S.project(u.at(id, at)); steps.push([q, v.side, p.x, p.y, v.first]); } }
        on &&= !quiet; q.a = still ? Number(on) : clamp(q.a + (on ? dt * 3 : -dt * 5)); if (q.line) continue; const a = smooth(q.a); q.el.style.opacity = a.toFixed(2); if (a > 0) q.el.style.transform = `translate(${keep(q, x, side).toFixed(1)}px,${y.toFixed(1)}px) translate(${side > 0 ? '0' : side < 0 ? '-100%' : '-50%'},-50%)`;
      }
      // names with a line, one step after the other: to the right of the parts from the top; below them from the right to the left, each name beside the end of its line; under or above them from the left to the right, each name ends at its line
      const row = Math.max(tiny ? 18 : 24, 52 * wide / 1920), away = Math.max(16, 40 * wide / 1920); let last = null; steps.sort(([, way, x, y], [, , p, q]) => (way === 'right' ? y - q : way === 'below' ? p - x : x - p)).forEach(([q, way, x, y, first], i) => {
        const a = smooth(q.a); q.el.style.opacity = q.line.style.opacity = q.dot.style.opacity = a.toFixed(2); if (!a) return; const flat = way === 'right', up = way === 'above' ? -1 : 1, left = way === 'above' || way === 'under', to = flat ? y : y + up * (i || !first ? away : first * wide / 1080), tx = flat ? x + away : x, ty = last = last === null ? to : up < 0 ? Math.min(last - row, to) : Math.max(last + row, to);
        if (ty < 10 || ty > h - 10) q.el.style.opacity = q.line.style.opacity = q.dot.style.opacity = 0; /* a very low picture has no room for all of them */ q.el.style.transform = `translate(${keep(q, tx + (left ? -8 : 8), left ? -1 : 1).toFixed(1)}px,${(flat ? ty : ty - 4 * up).toFixed(1)}px) translate(${left ? '-100%' : '0'},-50%)`; [['x1', x], ['y1', y], ['x2', tx], ['y2', ty]].forEach(([k, v]) => q.line.setAttribute(k, v.toFixed(1))); q.dot.setAttribute('cx', x.toFixed(1)); q.dot.setAttribute('cy', y.toFixed(1));
      });
    },
  };
}
