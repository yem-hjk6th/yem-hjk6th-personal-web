// Map of the predicted extrusion speed over the tested settings: brighter gold = faster. It ends where the tests end. Blue: what was timed.
import { clamp, lerp } from '../printcell/pack.js';
import { LENGTH, pressureFor, speed } from './model.js';

const SCALE = [[27, 20, 14], [96, 71, 28], [174, 137, 55], [242, 193, 78]]; // dark to the site's gold
const gold = (u) => { const x = clamp(u) * (SCALE.length - 1), i = Math.min(SCALE.length - 2, Math.floor(x)); return SCALE[i].map((v, c) => lerp(v, SCALE[i + 1][c], x - i)); };

export function createMap(canvas, { k, runs, bars, motors, lo, hi, pad, lead, font }) { // px around the map: pad on three sides, lead above it
  const g = canvas.getContext('2d'), still = document.createElement('canvas'), P = [bars[0], bars.at(-1)], M = [motors[0], motors.at(-1)];
  let W = 0, H = 0, dpr = 1;
  const x = (p) => ((p - P[0]) / (P[1] - P[0])) * W, y = (m) => (1 - (m - M[0]) / (M[1] - M[0])) * H;
  const line = (c, v) => { c.beginPath(); for (let i = 0; i <= 60; i++) { const m = lerp(M[0], M[1], i / 60), px = clamp(x(pressureFor(k, v, m)), -W, 2 * W); if (i) c.lineTo(px, y(m)); else c.moveTo(px, y(m)); } c.stroke(); };
  function paint() { // everything that does not move
    const c = still.getContext('2d'), w = Math.round(W * dpr), h = Math.round(H * dpr), im = c.createImageData(w, h); let s = 7, q = 0;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const v = speed(k, lerp(P[0], P[1], (i + 0.5) / w), lerp(M[1], M[0], (j + 0.5) / h)), rgb = gold((v - lo) / (hi - lo)); s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff; const d = s / 0x7fffffff - 0.5; // a little noise against banding
      for (const u of rgb) im.data[q++] = u + d; im.data[q++] = 255;
    }
    const o = Math.round(pad * dpr), up = Math.round(lead * dpr); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, still.width, still.height); c.putImageData(im, o, up);
    c.setTransform(dpr, 0, 0, dpr, o, up); c.save(); c.beginPath(); c.rect(0, 0, W, H); c.clip(); c.lineWidth = 1;
    for (let v = 4; v < hi; v += 2) { c.strokeStyle = v < 7 ? 'rgba(255,226,160,.17)' : 'rgba(0,0,0,.34)'; line(c, v); } // steps of 2 mm/s
    c.restore();
  }
  const top = (v) => clamp((pressureFor(k, v, M[1]) - P[0]) / (P[1] - P[0]));
  const dots = (c) => { for (const r of runs) { c.beginPath(); c.arc(x(r.bar), y(r.motor), 5, 0, 7); c.fillStyle = '#A3C8FF'; c.fill(); c.lineWidth = 1.5; c.strokeStyle = '#000'; c.stroke(); } };
  const mean = (r) => r.seconds.reduce((s, t) => s + LENGTH / t, 0) / r.seconds.length;
  function edge(c, near) { const X = near.map((r) => x(r.bar)), Y = near.map((r) => y(r.motor)), l = Math.min(...X), t = Math.min(...Y); c.strokeStyle = '#A3C8FF'; c.lineWidth = 1.5; c.strokeRect(l, t, Math.max(...X) - l, Math.max(...Y) - t); }
  function speeds(c, near) { // beside each test the mean speed of its three timed runs, on the side away from the ring
    const l = Math.min(...near.map((r) => x(r.bar))), alone = near.every((r) => x(r.bar) === l); c.font = `600 14px ${font}`; c.textBaseline = 'middle'; c.textAlign = 'center';
    for (const r of near) {
      const s = mean(r).toFixed(1), w = c.measureText(s).width + 10, gap = near.length === 1 ? 21 : 10, dx = x(r.bar), left = alone ? dx + gap + w > W : dx === l, cx = dx + (left ? -1 : 1) * (gap + w / 2), cy = clamp(y(r.motor), 10, H - 10);
      c.fillStyle = 'rgba(0,0,0,.72)'; c.beginPath(); c.roundRect(cx - w / 2, cy - 10, w, 20, 5); c.fill(); c.fillStyle = '#A3C8FF'; c.fillText(s, cx, cy + 1);
    }
  }
  return {
    x, y, get width() { return W; },
    bar: (px) => lerp(P[0], P[1], clamp(px / W)), motor: (py) => lerp(M[1], M[0], clamp(py / H)),
    resize(w, h) { if (!w || !h) return; W = w; H = h; dpr = Math.min(devicePixelRatio || 1, 2); canvas.width = still.width = Math.round((W + 2 * pad) * dpr); canvas.height = still.height = Math.round((H + pad + lead) * dpr); paint(); },
    /** v: the speed that the white line stands for; a thin lead goes up from its end to its name. near: the tests around the ring, lit from 0 to 1 */
    draw(v, near = [], glow = 0) {
      if (!W) return; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, canvas.width, canvas.height); g.drawImage(still, 0, 0);
      g.setTransform(dpr, 0, 0, dpr, Math.round(pad * dpr), Math.round(lead * dpr)); g.save(); g.beginPath(); g.rect(0, 0, W, H); g.clip(); g.lineJoin = 'round';
      g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 5.5; line(g, v); g.strokeStyle = '#F2F2F2'; g.lineWidth = 2.5; line(g, v); g.restore(); const t = top(v) * W; g.strokeStyle = '#F2F2F2'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(t, 0); g.lineTo(t, 1 - lead); g.stroke();
      if (glow) { g.globalAlpha = glow; edge(g, near); g.globalAlpha = 1; } dots(g); if (glow) { g.globalAlpha = glow; speeds(g, near); g.globalAlpha = 1; }
    },
    /** where the line meets the upper edge, 0..1 */
    top,
  };
}
