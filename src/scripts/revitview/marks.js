// The signs on a model and on a sheet, as US drawings have them: grid bubbles, level heads, tags with leaders, dimensions with ticks, section boxes with grips, callouts, revision clouds, view titles.
// They are drawn on a second canvas above the model. Every sign hangs on points of the model (feet), so it stays in its place while the camera moves.
import { ftin, inches, mm, scaleName } from './format.js';
import { CANVAS, CLASH } from './data.js';

const TAU = Math.PI * 2, mix = (a, b, t) => a + (b - a) * t, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

/** Lines and letters on a canvas, in CSS pixels. ink and paper change when a sheet is drawn. */
export function pencil(canvas, { font = '"Archivo Variable", Archivo, system-ui, sans-serif' } = {}) {
  const c = canvas.getContext('2d'); let W = 0, H = 0;
  const D = {
    taken: [], area: null, slim: '', seat: 0, // taken: places of the picture that signs already use [x0, y0, x1, y1]; area: the free picture; seat: which of the four places around its point the name of a clash has; slim: 'semi-condensed ' or 'condensed ' letters for a small sheet
    calm: null, dt: Infinity, busy: false, turn: 0, // calm: what a moving picture remembers of its signs (a Map; null on a sheet: all at once); dt: seconds since the last picture, Infinity: all at once; busy: a sign is on its way; turn: number of the picture
    c, canvas, ink: '#eef2f7', soft: '#aab4c2', paper: CANVAS, mark: '#7dbbff', gold: '#f2c14e', size: 13, get w() { return W; }, get h() { return H; },
    /** new picture; ratio: pixels of the screen for one CSS pixel */
    begin(w, h, ratio) { const x = Math.round(w * ratio), y = Math.round(h * ratio); if (canvas.width !== x || canvas.height !== y) { canvas.width = x; canvas.height = y; } W = w; H = h; c.setTransform(ratio, 0, 0, ratio, 0, 0); c.clearRect(0, 0, w, h); c.lineJoin = 'round'; c.lineCap = 'butt'; c.globalAlpha = 1; D.taken.length = 0; D.turn += 1; },
    faint(a, f) { if (a < 0.004) return; const o = c.globalAlpha; c.globalAlpha = o * a; f(); c.globalAlpha = o; },
    /** a sign that comes or goes takes a sixth of a second, so that names do not flicker while the camera moves. on: it has its place in this picture; draw(P): how it is drawn */
    comes(key, on, P, draw) { if (!D.calm) { if (on) draw(P); return; } const a = D.dt < 1 ? clamp((D.calm.get(key)?.a ?? 0) + (on ? 6 : -6) * D.dt) : +on, n = D.taken.length; D.calm.set(key, { a, draw, turn: D.turn }); if (a !== +on) D.busy = true; D.faint(a, () => draw(P)); if (!on) D.taken.length = n; },
    /** signs of the last picture that have no place at all in this one */
    goes(P) { if (D.calm) for (const [key, o] of D.calm) if (o.turn !== D.turn) { o.a = o.draw && D.dt < 1 ? o.a - 6 * D.dt : 0; if (o.a <= 0) { D.calm.delete(key); continue; } const n = D.taken.length; D.busy = true; D.faint(o.a, () => o.draw(P)); D.taken.length = n; } },
    /** a number that follows its goal; speed: per second */
    follows(key, goal, speed) { if (!D.calm) return goal; const o = D.calm.get(key), v = o && D.dt < 1 ? o.v + clamp(goal - o.v, -speed * D.dt, speed * D.dt) : goal; D.calm.set(key, { v, turn: D.turn }); if (v !== goal) D.busy = true; return v; },
    path(P, { w = 1, color = D.ink, dash = null, close = false, fill = null } = {}) { c.beginPath(); P.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); if (close) c.closePath(); if (fill) { c.fillStyle = fill; c.fill(); } if (w) { c.setLineDash(dash ?? []); c.lineWidth = w; c.strokeStyle = color; c.stroke(); c.setLineDash([]); } },
    ring(x, y, r, { w = 1, color = D.ink, fill = null, dash = null } = {}) { c.beginPath(); c.arc(x, y, r, 0, TAU); if (fill) { c.fillStyle = fill; c.fill(); } if (w) { c.setLineDash(dash ?? []); c.lineWidth = w; c.strokeStyle = color; c.stroke(); c.setLineDash([]); } },
    font(size = D.size, weight = 500) { c.font = `${D.slim}${weight} ${size}px ${font}`; },
    width(s, size, weight) { D.font(size, weight); return c.measureText(s).width; },
    /** halo: a quiet plate in the color of the paper behind the letters, so that no line crosses them */
    text(s, x, y, { size = D.size, weight = 500, align = 'left', base = 'middle', color = D.ink, halo = 3, turn = 0 } = {}) { D.font(size, weight); c.textAlign = align; c.textBaseline = base === 'middle' ? 'alphabetic' : base; const dy = base === 'middle' ? size * 0.355 : 0; if (turn) { c.save(); c.translate(x, y); c.rotate(turn); x = 0; y = 0; } if (halo) { const w = c.measureText(s).width + 6, l = x - 3 - (align === 'center' ? w / 2 - 3 : align === 'right' ? w - 6 : 0), t = y - size * 0.62, g = c.globalAlpha; c.globalAlpha = g * 0.88; c.fillStyle = D.paper; c.beginPath(); c.roundRect(l, t, w, size * 1.24, 2); c.fill(); c.globalAlpha = g; } c.fillStyle = color; c.fillText(s, x, y + dy); if (turn) c.restore(); },
    /** text in lines of a width; gives back the height */
    lines(s, x, y, room, { size = D.size, weight = 500, gap = 1.32, draw = true, ...o } = {}) { D.font(size, weight); const out = []; for (const part of String(s).split('\n')) { let l = ''; for (const word of part.split(' ')) { const t = l ? `${l} ${word}` : word; if (l && c.measureText(t).width > room) { out.push(l); l = word; } else l = t; } out.push(l); } if (draw) out.forEach((l, i) => D.text(l, x, y + (i + 0.5) * size * gap, { size, weight, halo: 0, ...o })); return out.length * size * gap; },

    /** circle with a name, on the end of a grid line */
    bubble(x, y, name, { r = 11.5, color = D.ink, w = 1.1 } = {}) { r = Math.max(r, D.width(name, 13, 600) / 2 + 3.5); D.taken.push([x - r, y - r, x + r, y + r, 'circle']); D.ring(x, y, r, { fill: D.paper, color, w }); D.text(name, x, y, { size: 13, weight: 600, align: 'center', color, halo: 0 }); },
    /** a level head steps aside when another sign stands in its place, and its words keep clear of the circles of the grid: [x, 0 no room, 1 room for the name, 2 room for name and height] */
    levelRoom(x, y, name, height, { side = 1, two = true, r = 6.5, size = D.size } = {}) {
      const A = D.area ?? [0, 0, W, H], a = D.width(name, size, 600), b = height ? D.width(height, size, 500) : 0, all = two ? Math.max(a, b) : a + (b && 7 + b), tall = size * (two && b ? 1.2 : 0.6), hit = (t, v, near, far, high) => (side > 0 ? t[0] < v + far && t[2] > v - near : t[2] > v - far && t[0] < v + near) && t[1] < y + high && t[3] > y - high;
      const head = (v) => D.taken.some((t) => hit(t, v, r + 4, r + 4, r)), words = (v) => D.taken.some((t) => t[4] && hit(t, v, 0, r + 10 + all, tall)), go = (bad) => { let v = x; while (bad(v) && Math.abs(v - x) < 60) v += side * 4; return v; }, to = go((v) => head(v) || words(v)), at = head(to) || words(to) ? go(head) : to, free = (w) => (side > 0 ? A[2] - 4 - (at + r + 8 + w) : at - r - 8 - w - (A[0] + 4)) >= 0; return [at, free(a) ? (free(all) ? 2 : 1) : 0];
    },
    /** round target with two dark quarters, name and height beside it; side: 1 = text to the right; far: where the head stands when it stepped aside; rise: how much of the height is there, 0..1 */
    level(x, y, name, height, { side = 1, two = true, r = 6.5, far = x, rise = 1, color = D.ink, size = D.size } = {}) {
      if (Math.abs(far - x) > 0.5) { let from = x; for (const t of D.taken) if (t[4] && t[1] < y && t[3] > y) { const m = (t[0] + t[2]) / 2, c0 = (t[2] - t[0]) / 2, half = Math.sqrt(Math.max(0, c0 * c0 - (y - (t[1] + t[3]) / 2) ** 2)), e = m + side * half; if ((e - from) * side > 0 && (far - e) * side > 0) from = e; } D.path([[from, y], [far, y]], { w: 1, color: D.soft }); } // the line goes behind the circles of the grid
      x = far; if (!height) rise = 0; D.ring(x, y, r, { fill: D.paper, color, w: 1.1 }); for (const q of [0, 2]) { c.beginPath(); c.moveTo(x, y); c.arc(x, y, r, (q * TAU) / 4, ((q + 1) * TAU) / 4); c.closePath(); c.fillStyle = color; c.fill(); }
      const tx = x + side * (r + 6), align = side > 0 ? 'left' : 'right', a = D.width(name, size, 600), b = height ? D.width(height, size, 500) : 0, tall = two && rise > 0.5 ? size * 1.3 : size * 0.7, all = rise > 0.5 ? (two ? Math.max(a, b) : a + 7 + b) : a; D.taken.push(side > 0 ? [x - r - 24, y - tall, tx + all + 8, y + tall] : [tx - all - 8, y - tall, x + r + 24, y + tall]);
      D.text(name, two || side > 0 ? tx : tx - (b + 7) * rise, two ? y - size * 0.62 * rise : y, { size, weight: 600, align, color }); D.faint(rise, () => D.text(height, two || side < 0 ? tx : tx + a + 7, two ? y + size * 0.66 : y, { size, align, color: D.soft }));
    },
    /** dimension from p to q (pixels), moved by off; witness lines, ticks at 45 degrees, text along the line; from, to: only this part is drawn (0..1) */
    dim(p, q, off, text, { color = D.ink, size = D.size, tick = 4.6, gap = 4, past = 5, grow = 1, sub = null, under = false } = {}) {
      const L = Math.hypot(off[0], off[1]) || 1, n = [off[0] / L, off[1] / L], a = [p[0] + off[0], p[1] + off[1]], b0 = [q[0] + off[0], q[1] + off[1]], b = [mix(a[0], b0[0], grow), mix(a[1], b0[1], grow)], l = Math.hypot(b0[0] - a[0], b0[1] - a[1]); if (l < 2) return; const u = [(b0[0] - a[0]) / l, (b0[1] - a[1]) / l];
      for (const [s, e] of grow > 0.98 ? [[p, a], [q, b0]] : [[p, a]]) D.path([[s[0] + n[0] * gap, s[1] + n[1] * gap], [e[0] + n[0] * past, e[1] + n[1] * past]], { w: 0.8, color });
      D.path([a, b], { w: 1, color }); for (const e of grow > 0.98 ? [a, b0] : [a]) { const t = [(u[0] - u[1]) * 0.7071 * tick, (u[1] + u[0]) * 0.7071 * tick]; D.path([[e[0] - t[0], e[1] - t[1]], [e[0] + t[0], e[1] + t[1]]], { w: 2, color }); }
      if (grow < 0.6 || !text) return; const flip = u[0] < -1e-3 || (Math.abs(u[0]) <= 1e-3 && u[1] > 0), turn = Math.atan2(u[1], u[0]) + (flip ? Math.PI : 0), up = [Math.sin(turn), -Math.cos(turn)], s = under ? -1 : 1, w = Math.max(D.width(text, size, 600), sub ? D.width(sub, size, 500) : 0), m = w + 12 < l ? [(a[0] + b0[0]) / 2, (a[1] + b0[1]) / 2] : [b0[0] + u[0] * (w / 2 + 9), b0[1] + u[1] * (w / 2 + 9)], d = w + 12 < l ? size * 0.78 : size * 0.78;
      D.faint(clamp((grow - 0.6) / 0.35), () => { D.text(text, m[0] + up[0] * d * s, m[1] + up[1] * d * s, { size, weight: 600, align: 'center', color, turn }); if (sub) D.text(sub, m[0] - up[0] * d * s, m[1] - up[1] * d * s, { size, align: 'center', color: D.soft, turn }); if (w + 12 >= l) D.path([b0, [b0[0] + u[0] * (w + 12), b0[1] + u[1] * (w + 12)]], { w: 1, color }); }); // the number comes when the line is nearly there
    },
    /** text with a leader; at: the part (pixels), to: where the text stands, as a step from there */
    tag(at, to, text, { color = D.ink, size = D.size, dot = 'arrow', sub = null, box = false, swatch = null } = {}) {
      const side = to[0] < 0 ? -1 : 1, e = [at[0] + to[0], at[1] + to[1]], s = [e[0] + side * 13, e[1]], l = Math.hypot(to[0], to[1]) || 1, u = [to[0] / l, to[1] / l]; D.path([at, e, s], { w: 1, color });
      if (dot === 'arrow') D.path([at, [at[0] + u[0] * 9 - u[1] * 2.6, at[1] + u[1] * 9 + u[0] * 2.6], [at[0] + u[0] * 9 + u[1] * 2.6, at[1] + u[1] * 9 - u[0] * 2.6]], { w: 0, fill: color, close: true }); else if (dot === 'dot') D.ring(at[0], at[1], 2.6, { w: 0, fill: color });
      const w = Math.max(D.width(text, size, 600), sub ? D.width(sub, size, 500) : 0), x = s[0] + side * (box ? 9 : 5) + (swatch ? side * 13 : 0), align = side > 0 ? 'left' : 'right'; if (box) { const h = sub ? size * 2.9 : size * 1.75, x0 = side > 0 ? s[0] : s[0] - w - 18 - (swatch ? 13 : 0); D.path([[x0, e[1] - h / 2], [x0 + w + 18 + (swatch ? 13 : 0), e[1] - h / 2], [x0 + w + 18 + (swatch ? 13 : 0), e[1] + h / 2], [x0, e[1] + h / 2]], { close: true, fill: D.paper, color, w: 1 }); }
      if (swatch) { c.fillStyle = swatch; c.fillRect(side > 0 ? s[0] + (box ? 9 : 5) : s[0] - (box ? 9 : 5) - 8, e[1] - (sub ? size * 0.66 : 0) - 4, 8, 8); } D.text(text, x, e[1] - (sub ? size * 0.66 : 0), { size, weight: 600, align, color, halo: box ? 0 : 3 }); if (sub) D.text(sub, s[0] + side * (box ? 9 : 5), e[1] + size * 0.68, { size, align, color: D.soft, halo: box ? 0 : 3 });
    },
    /** round head of a callout or of a view title: number above, sheet below */
    head(x, y, top, below, { r = 18, color = D.ink, size = 13 } = {}) { D.ring(x, y, r, { fill: D.paper, color, w: 1.2 }); if (below) { D.path([[x - r, y], [x + r, y]], { w: 1.2, color }); D.text(top, x, y - r * 0.44, { size, weight: 600, align: 'center', color, halo: 0 }); D.text(below, x, y + r * 0.46, { size: Math.min(size, (r * 2 - 5) / Math.max(1, D.width(below, 1, 600))), weight: 600, align: 'center', color, halo: 0 }); } else D.text(top, x, y, { size: size * 1.1, weight: 600, align: 'center', color, halo: 0 }); },
    /** dashed frame with round corners around a place that is drawn larger elsewhere */
    callout([x0, y0, x1, y1], top, below, { color = D.ink, side = 1, r = 9, dash = [9, 3, 2, 3] } = {}) { c.beginPath(); c.roundRect(x0, y0, x1 - x0, y1 - y0, r); c.setLineDash(dash); c.lineWidth = 1.5; c.strokeStyle = color; c.stroke(); c.setLineDash([]); const h = [side > 0 ? x1 + 42 : x0 - 42, y0 - 4]; D.path([[side > 0 ? x1 : x0, y0 + 12], h], { w: 1.2, color }); D.head(h[0], h[1], top, below, { color }); return h; },
    /** cloud around what changed, with the number of the revision in a triangle */
    cloud([x0, y0, x1, y1], number, { color = D.gold, w = 1.6, bow = 13, corner = [1, 0] } = {}) {
      const side = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(2, Math.round(l / bow)); return Array.from({ length: n }, (_, i) => [mix(a[0], b[0], i / n), mix(a[1], b[1], i / n), l / n]); }, P = [...side([x0, y0], [x1, y0]), ...side([x1, y0], [x1, y1]), ...side([x1, y1], [x0, y1]), ...side([x0, y1], [x0, y0])];
      c.beginPath(); P.forEach((p, i) => { const q = P[(i + 1) % P.length], a = Math.atan2(q[1] - p[1], q[0] - p[0]), r = Math.hypot(q[0] - p[0], q[1] - p[1]) / 2; c.moveTo(p[0], p[1]); c.arc((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, r, a + Math.PI, a + TAU); }); c.lineWidth = w; c.strokeStyle = color; c.stroke(); if (number) D.delta(corner[0] ? x1 + 15 : x0 - 15, corner[1] ? y1 + 12 : y0 - 10, number, { color });
    },
    delta(x, y, number, { color = D.gold, r = 11.5 } = {}) { D.path([[x, y - r], [x + r * 0.95, y + r * 0.62], [x - r * 0.95, y + r * 0.62]], { close: true, w: 1.4, color, fill: D.paper }); D.text(String(number), x, y + r * 0.12, { size: 13, weight: 700, align: 'center', color, halo: 0 }); },
    /** number, name and scale of a view, below it; x, y: left end of the line */
    title(x, y, { n, sheet, name, scale, detail }, { width = 0, size = D.size, r = 14.5 } = {}) { const s = [scale && (typeof scale === 'number' ? scaleName(scale) : scale), detail].filter(Boolean).join('   '), w = Math.max(width, D.width(name, size * 1.12, 700) + 16, D.width(s, size, 500) + 16); D.path([[x + r, y], [x + 2 * r + w, y]], { w: 1.6 }); D.head(x + r, y, String(n), sheet, { r, size: 13 }); D.text(name, x + 2 * r + 7, y - size * 0.95, { size: size * 1.12, weight: 700 }); D.text(s, x + 2 * r + 7, y + size * 1.0, { size, color: D.soft }); },
    /** which way something falls: a line with a head at its end, the words above it; p, q: pixels */
    arrow(p, q, text, { color = D.ink, size = D.size, w = 1.4 } = {}) { const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, u = [(q[0] - p[0]) / l, (q[1] - p[1]) / l], h = 9, flip = u[0] < -1e-3 || (Math.abs(u[0]) <= 1e-3 && u[1] > 0), turn = Math.atan2(u[1], u[0]) + (flip ? Math.PI : 0), up = [Math.sin(turn), -Math.cos(turn)]; D.path([p, [q[0] - u[0] * h * 0.8, q[1] - u[1] * h * 0.8]], { w, color }); D.path([q, [q[0] - u[0] * h - u[1] * 3.4, q[1] - u[1] * h + u[0] * 3.4], [q[0] - u[0] * h + u[1] * 3.4, q[1] - u[1] * h - u[0] * 3.4]], { w: 0, fill: color, close: true }); if (text) D.text(text, (p[0] + q[0]) / 2 + up[0] * size * 0.86, (p[1] + q[1]) / 2 + up[1] * size * 0.86, { size, weight: 600, align: 'center', color, turn }); },
    /** the mark of a section on a plan: the line of the cut and a head with the number of the view at each end; look: [x, y], where the view looks, in pixels */
    cutmark(p, q, n, look, { color = D.ink, r = 11.5, ends = 2 } = {}) { const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, u = [(q[0] - p[0]) / l, (q[1] - p[1]) / l], k = Math.hypot(...look) || 1, d = [look[0] / k, look[1] / k]; D.path([p, q], { w: 1.3, color, dash: [14, 4, 3, 4] }); for (const [e, s] of [[p, -1], [q, 1]].slice(0, ends)) { const m = [e[0] + u[0] * s * r, e[1] + u[1] * s * r], t = r * 1.42; D.path([[m[0] + d[0] * t, m[1] + d[1] * t], [m[0] - d[1] * t, m[1] + d[0] * t], [m[0] + d[1] * t, m[1] - d[0] * t]], { w: 0, fill: color, close: true }); D.ring(m[0], m[1], r, { fill: D.paper, color, w: 1.2 }); D.text(String(n), m[0], m[1], { size: 13, weight: 700, align: 'center', color, halo: 0 }); } },
    /** a small triangle on the side of a section box */
    grip(x, y, dx, dy, { r = 6, color = D.mark } = {}) { const l = Math.hypot(dx, dy) || 1, u = [dx / l, dy / l], n = [-u[1], u[0]]; for (const s of [1, -1]) D.path([[x + u[0] * s * (r + 2.5), y + u[1] * s * (r + 2.5)], [x + u[0] * s * 2 + n[0] * r * 0.7, y + u[1] * s * 2 + n[1] * r * 0.7], [x + u[0] * s * 2 - n[0] * r * 0.7, y + u[1] * s * 2 - n[1] * r * 0.7]], { close: true, w: 0, fill: color }); },
  };
  return D;
}

/** Which way a camera looks: 'plan', 'side' (elevation or section) or 'space' */
export const kind = (cam) => (cam.el > 1.4 ? 'plan' : Math.abs(cam.el) < 0.14 ? 'side' : 'space');
/** the part of a grid line that lies over a box, or null */
const span = (g, B) => { let t0 = 0, t1 = 1; for (const [p, d, lo, hi] of [[g.a[0], g.b[0] - g.a[0], B[0], B[1]], [g.a[1], g.b[1] - g.a[1], B[2], B[3]]]) { if (Math.abs(d) < 1e-6) { if (p < lo - 0.5 || p > hi + 0.5) return null; continue; } const u = (lo - p) / d, v = (hi - p) / d; t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v)); } return t1 > t0 ? [t0, t1].map((t) => [g.a[0] + (g.b[0] - g.a[0]) * t, g.a[1] + (g.b[1] - g.a[1]) * t]) : null; };
const cross = (B) => [[0, 1], [2, 3], [4, 5]].map(([a, b]) => (B[a] + B[b]) / 2);

/** The grid lines and levels of one view: where they run (feet) and where their signs stand. B: the box they go around; past: how far they reach beyond it (feet) */
export function datums(M, S, P, { box = M.box, past = 5, side = 1, only = null } = {}) {
  const k = kind(S.cam), out = { grids: [], levels: [] }, d = P.d, near = (a, b) => (P.to(a)[2] >= P.to(b)[2] ? 1 : 0), G = only?.grids ? M.grids.filter((g) => only.grids.includes(g.name)) : M.grids, L = only?.levels ? M.levels.filter((l) => only.levels.includes(l.name)) : M.levels;
  for (const g of G) {
    const cut = span(g, box); if (!cut) continue; const l = Math.hypot(g.b[0] - g.a[0], g.b[1] - g.a[1]), u = [(g.b[0] - g.a[0]) / l, (g.b[1] - g.a[1]) / l], a = [cut[0][0] - u[0] * past, cut[0][1] - u[1] * past], b = [cut[1][0] + u[0] * past, cut[1][1] + u[1] * past];
    if (k === 'side') { if (Math.abs(u[0] * d[0] + u[1] * d[1]) < 0.98) continue; const p = [g.a[0], g.a[1]]; out.grids.push({ name: g.name, a: [...p, box[4] - past * 0.5], b: [...p, box[5] + past], head: 1 }); continue; }
    const z = k === 'plan' ? S.box[5] > 9e3 ? box[5] : S.box[5] : box[4], A = [...a, z], B = [...b, z], up = (p) => P.to(p)[1], left = (p) => P.to(p)[0], flat = Math.abs(P.to(A)[0] - P.to(B)[0]) > Math.abs(P.to(A)[1] - P.to(B)[1]);
    out.grids.push({ name: g.name, a: A, b: B, head: k === 'plan' ? (flat ? (left(A) < left(B) ? 0 : 1) : up(A) < up(B) ? 0 : 1) : near(B, A) });
  }
  if (k === 'plan') return out;
  // levels: in space a short line at the outer corner of the building, in an elevation across the whole of it
  const corners = [[0, 2], [1, 2], [1, 3], [0, 3]].map(([i, j]) => [box[i], box[j]]), sx = (c) => P.to([...c, box[4]])[0], c0 = corners.reduce((a, b) => ((side > 0 ? sx(b) > sx(a) : sx(b) < sx(a)) ? b : a)), long = Math.abs(P.r[0]) > Math.abs(P.r[1]) ? 0 : 1, dir = Math.sign(P.r[long]) * side;
  for (const v of L) {
    if (v.z < box[4] - 0.1 || v.z > box[5] + 0.1) continue;
    if (k === 'side') { const p = [0, 0, v.z], q = [0, 0, v.z]; p[long] = box[2 * long] - past; q[long] = box[2 * long + 1] + past; const o = 1 - long; p[o] = q[o] = d[o] > 0 ? box[2 * o + 1] : box[2 * o]; out.levels.push({ ...v, a: dir > 0 ? p : q, b: dir > 0 ? q : p, side }); continue; }
    const a = [c0[0], c0[1], v.z], b = [...a]; b[long] += dir * past; a[long] += dir * 0.4; out.levels.push({ ...v, a, b, side });
  }
  return out;
}
/** the lines of the datums, drawn with the model so that walls hide them */
export function datumLines(pen, Q, S, { color = [0.62, 0.68, 0.76], w = 1 } = {}) { for (const g of Q.grids) if (S.grids > 0.01) pen.line(g.a, g.b, { w, dash: 1, color, a: S.grids * 0.9, near: 0 }); for (const v of Q.levels) if (S.levels > 0.01) pen.line(v.a, v.b, { w, dash: 1, color, a: S.levels * 0.9, near: 0 }); }
/** their signs; crowded ones step back, the first and the last stay. The heights stand at all levels or, where one has no room, at none */
export function datumSigns(D, Q, S, P, { r = 11.5, feet = true, keep = null } = {}) {
  for (const list of [Q.grids.filter((g) => /^\d/.test(g.name)), Q.grids.filter((g) => !/^\d/.test(g.name))]) {
    const at = list.map((g) => P.to(g.head ? g.b : g.a)), z = at.length - 1, touch = (i, j) => Math.hypot(at[i][0] - at[j][0], at[i][1] - at[j][1]) < 2 * r + 2; let last = 0;
    list.forEach((g, i) => { const on = !(i && (touch(i, last) || (i < z && touch(i, z)))); if (on) last = i; D.comes(`grid ${g.name}`, on, P, (P1) => D.faint(S.grids, () => { const e = P1.to(g.head ? g.b : g.a), o = P1.to(g.head ? g.a : g.b), l = Math.hypot(e[0] - o[0], e[1] - o[1]) || 1; D.bubble(e[0] + ((e[0] - o[0]) / l) * r, e[1] + ((e[1] - o[1]) / l) * r, g.name, { r }); })); });
  }
  if (S.levels > 0.004) {
    let last = -1e9; const L = Q.levels.map((v) => ({ v, p: P.to(v.b), high: ftin(v.z) })), two = L.reduce((m, { p }, i) => (i ? Math.min(m, Math.abs(p[1] - L[i - 1].p[1])) : m), 1e9) > 33, room = ({ v, p }, h) => D.levelRoom(p[0] + v.side * 6.5, p[1], v.name, h, { side: v.side, two });
    for (const l of L) { l.on = Math.abs(l.p[1] - last) >= 17 || keep?.includes(l.v.name); if (l.on) last = l.p[1]; } const high = feet && L.every((l) => !l.on || room(l, l.high)[1] !== 1), rise = D.follows('heights', +high, 6);
    for (const l of L) { const { v, p } = l, [at, fits] = room(l, high ? l.high : ''), on = !!(l.on && fits), key = `level ${v.name}`, was = D.calm?.get(key)?.a > 0 ? D.calm.get(`aside ${key}`)?.v : undefined, goal = on ? at - p[0] - v.side * 6.5 : was ?? 0; if (was === undefined) D.calm?.delete(`aside ${key}`); const aside = D.follows(`aside ${key}`, goal, 240); D.comes(key, on, P, (P1) => D.faint(S.levels, () => { const q = P1.to(v.b), x = q[0] + v.side * 6.5; D.level(x, q[1], v.name, l.high, { side: v.side, two, far: x + aside, rise }); })); }
  }
  D.goes(P);
}
/** the four grips of a section box: on the middle of the sides that face the viewer */
export function boxGrips(D, S, P) { if (S.frame < 0.02 || Math.abs(S.box[0]) > 9e3) return; D.faint(S.frame, () => { const m = cross(S.box); for (let a = 0; a < 3; a++) { const s = P.d[a] > 0 ? 1 : 0, p = [...m]; p[a] = S.box[2 * a + s]; const q = [...p]; q[a] += (s ? 1 : -1); const x = P.to(p), y = P.to(q); if (Math.hypot(y[0] - x[0], y[1] - x[1]) > 1) D.grip(x[0], x[1], y[0] - x[0], y[1] - x[1]); } }); }
/** the frame of a box of the model on the picture: [x0, y0, x1, y1] */
export function frame(P, B, pad = 0) { const o = [1e9, 1e9, -1e9, -1e9]; for (let i = 0; i < 8; i++) { const p = P.to([B[i & 1], B[2 + ((i >> 1) & 1)], B[4 + ((i >> 2) & 1)]]); o[0] = Math.min(o[0], p[0] - pad); o[1] = Math.min(o[1], p[1] - pad); o[2] = Math.max(o[2], p[0] + pad); o[3] = Math.max(o[3], p[1] + pad); } return o; }

/** the middle of a run and its words as a drafter writes them: 14"x8" SA. after: on the second route */
export function ofPart(M, id, after) {
  const e = M.byId.get(id); if (!e) throw new Error(`revitview: no part ${id}`); const S = after && e.s2 ? e.s2 : e.s, t = S.find((s) => s.t)?.t, size = (e.size ?? '').replace(/ ?in\b/g, '"').replace(/ ?x ?/, 'x'), text = [/Pipe|Conduit/.test(e.cat) && size ? `${size}ø` : size, e.sys].filter(Boolean).join(' ') || e.name; if (!t) return { at: [0, 1, 2].map((a) => (e.box[2 * a] + e.box[2 * a + 1]) / 2), text };
  const L = t.slice(1).map((p, i) => Math.hypot(...p.map((v, a) => v - t[i][a]))), k = L.indexOf(Math.max(...L)); return { at: t[k].map((v, a) => (v + t[k + 1][a]) / 2), text };
}
/** One sign from the data. at, a, b: points in feet; off: a step in feet, or px: a step in pixels.
 *  { k: 'tag', of: id, after: true } takes place and words from a part of the model.
 *  { k: 'arrow', a, b, text } falls from a to b; { k: 'section', a, b, n, look: [1, 0, 0] } the line of a cut on a plan, look: which way its view looks
 *  { k: 'tag', at, px: [40, -30], text, sub } { k: 'dim', a, b, off: [0, -2, 0], text?, metric? } { k: 'clash', id } { k: 'callout', box, n, sheet } { k: 'cloud', box, n } { k: 'title', at, n, name, scale } { k: 'note', at, text, turn: -90 } { k: 'grid', a, b, n } */
export function sign(D, M, P, m, { a: alpha = 1, small = false } = {}) {
  const free = D.area ? D.area[2] - D.area[0] : D.w; if (alpha < 0.004 || (m.wide && (m.wide === true ? small : free < m.wide)) || (m.narrow && (m.narrow === true ? !small : free >= m.narrow))) return; if (m.of) m = { ...ofPart(M, m.of, m.after), ...m }; const at = m.at && P.to(m.at), color = m.color === 'gold' ? D.gold : m.color === 'mark' ? D.mark : m.color ?? D.ink;
  D.faint(alpha, () => {
    if (m.k === 'tag') D.tag(at, inside(D, at, small && m.small ? m.small : m.px ?? [34, -30], Math.max(D.width(m.text, D.size, 600), m.sub ? D.width(m.sub, D.size, 500) : 0) + (m.box ? 32 : 20) + (m.swatch ? 13 : 0)), m.text, { color, sub: m.sub, box: m.box, dot: m.dot, swatch: m.swatch });
    else if (m.k === 'note') D.text(m.text, at[0] + (m.px?.[0] ?? 0), at[1] + (m.px?.[1] ?? 0), { color, align: m.align ?? 'left', weight: m.weight ?? 600, turn: ((m.turn ?? 0) * Math.PI) / 180 });
    else if (m.k === 'dim') { const p = P.to(m.a), q = P.to(m.b), o = m.px ?? (() => { const e = P.to(m.a.map((v, i) => v + m.off[i])); return [e[0] - p[0], e[1] - p[1]]; })(), l = Math.hypot(...m.a.map((v, i) => v - m.b[i])); const t = m.text ?? (l < 1 ? inches(l) : ftin(l)), g = m.grow ?? 1; if (!m.lead) D.dim(p, q, o, t, { color, grow: g, sub: m.metric ? mm(l) : m.sub, under: m.under }); else { D.dim(p, q, o, '', { color, grow: g }); const n = m.on ?? 0.5, c = [p[0] + (q[0] - p[0]) * n + o[0], p[1] + (q[1] - p[1]) * n + o[1]]; D.faint(clamp((g - 0.6) / 0.35), () => D.tag(c, inside(D, c, small && m.small ? m.small : m.lead, Math.max(D.width(t, D.size, 600), m.sub ? D.width(m.sub, D.size, 500) : 0) + 20), t, { color, sub: m.sub, dot: '' })); } } // lead: the words stand aside, on a leader from the middle of the line, or from the share of it that `on` names (0 at a, 1 at b)
    else if (m.k === 'line') { for (const l of Array.isArray(m.pts[0][0]) ? m.pts : [m.pts]) D.path(l.map((p) => P.to(p)), { w: m.w ?? 1.4, color, dash: m.dash === undefined ? [6, 4] : m.dash, close: m.close }); } // pts: a line through points of the model, or several of them; dashed where something stood before or lies out of sight
    else if (m.k === 'grid') { const p = P.to(m.a), q = P.to(m.b), l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, r = m.r ?? 11.5; D.path([p, q], { w: 1, color: D.soft, dash: [16, 4, 3, 4] }); D.bubble(q[0] + ((q[0] - p[0]) / l) * r, q[1] + ((q[1] - p[1]) / l) * r, m.n, { r }); } // one grid line with its name at b
    else if (m.k === 'arrow') D.arrow(P.to(m.a), P.to(m.b), m.text, { color, w: m.w });
    else if (m.k === 'section') { const p = P.to(m.a), q = P.to(m.b), t = P.to(m.a.map((v, i) => v + m.look[i])); D.cutmark(p, q, m.n, [t[0] - p[0], t[1] - p[1]], { color, ends: m.ends }); }
    else if (m.k === 'clash') { const c = M.clashes.find((x) => x.id === m.id), p = P.to(c.at); D.ring(p[0], p[1], m.r ?? 17, { color: D.ink, w: 1.6 }); const label = m.text ?? `${c.grid} : ${c.level}`, to = clear(D, p, (small && m.small) || (m.px ?? (small ? [44, -52] : [84, -76])), D.width(label, D.size, 600)), l = Math.hypot(to[0], to[1]), r = m.r ?? 17; D.tag([p[0] + (to[0] / l) * r, p[1] + (to[1] / l) * r], [to[0] - (to[0] / l) * r, to[1] - (to[1] / l) * r], label, { dot: '', sub: m.sub ?? (c.distance ? (m.over ? `${inches(Math.abs(c.distance))} ${m.over}` : `-${inches(Math.abs(c.distance))}`) : null) }); }
    else if (m.k === 'callout') D.callout(m.rect ?? frame(P, m.box, m.pad ?? 6), m.n, m.sheet, { color, side: m.side ?? 1 });
    else if (m.k === 'cloud') D.cloud(frame(P, m.box, m.pad ?? 8), m.n, { color: m.color ? color : D.gold, corner: m.corner });
    else if (m.k === 'title') D.title(at[0] + (m.px?.[0] ?? 0), at[1] + (m.px?.[1] ?? 0), m);
  });
}
/** a step to a sign that would touch the upper or lower edge of the picture ends at the edge */
const level = (D, at, y) => { const A = D.area ?? [0, 0, D.w, D.h]; return A[3] - A[1] < 40 || at[1] < A[1] || at[1] > A[3] ? y : clamp(y, A[1] + 19 - at[1], A[3] - 19 - at[1]); };
/** a tag that would leave the picture goes to the other side of its part, or comes closer */
function inside(D, at, [dx, dy], width) { const to = [dx, level(D, at, dy)], A = D.area ?? [0, 0, D.w, D.h], fits = (q) => (q[0] < 0 ? at[0] + q[0] - width > A[0] + 3 : at[0] + q[0] + width < A[2] - 3); if (fits(to)) return to; const other = [-to[0], to[1]]; if (fits(other)) return other; const x = to[0] < 0 ? A[0] + 4 + width - at[0] : A[2] - 4 - width - at[0]; return [x, to[1]]; }
/** where the name of a point can stand without lying on another sign or outside the picture; the last place is kept as long as it is free */
function clear(D, p, step, width) { const to = [step[0], level(D, p, step[1])], T = [to, [-to[0], to[1]], [to[0], -to[1]], [-to[0], -to[1]]], A = D.area ?? [0, 0, D.w, D.h], free = (q) => { const x = p[0] + q[0], s = Math.sign(q[0]), a = Math.min(x, x + s * (width + 24)), b = Math.max(x, x + s * (width + 24)), y = p[1] + q[1]; return a > A[0] + 4 && b < A[2] - 4 && y > A[1] + 18 && y < A[3] - 18 && !D.taken.some((t) => t[0] < b && t[2] > a && t[1] < y + 18 && t[3] > y - 18); }; D.seat ??= 0; if (!free(T[D.seat])) { const i = T.findIndex(free); D.seat = i < 0 ? 0 : i; } return T[D.seat]; }
export { CLASH };
