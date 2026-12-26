// Which camera sets the speed, over the whole print: one row per camera, robot speed underneath. The picture under the time slider.
import { clamp } from '../printcell/pack.js';

const INK = '#F2F2F2', MUTED = '#C8C8C8', BLUE = '#A3C8FF';

export function createRoll(canvas, { D, H, words }) {
  const g = canvas.getContext('2d'), hz = H.hz, N = D.v[0].length, t0 = H.t0, t1 = H.tEnd, runs = [];
  for (let i = 0, a = 0; i <= N; i++) if (i === N || D.lead[0][i] !== D.lead[0][a] || D.mode[0][i] !== D.mode[0][a]) { if (D.lead[0][a]) runs.push({ a: t0 + a / hz, b: t0 + i / hz, k: D.lead[0][a], on: D.mode[0][a] === 1 }); a = i; }
  let W = 0, HH = 0, L = 0, layers = null, narrow = false, d = 1;
  const X = (t) => L + ((t - t0) / (t1 - t0)) * (W - L), rowH = () => (HH * 0.62) / 4, vmax = 1.08 * Math.max(...D.v[0].subarray(Math.round((H.tLoop - t0) * hz)));
  function paint(c, bright) {
    const r = rowH(), y0 = HH * 0.62 + 10, hV = HH - y0 - 2, k = bright ? 1 : 0.34;
    for (const q of runs) { const x = X(q.a), w = Math.max(1, X(q.b) - x - 0.6), y = (q.k - 1) * r + 3; c.globalAlpha = k * (q.on ? 1 : 0.34); c.fillStyle = q.on ? BLUE : INK; c.fillRect(x, y + (q.on ? 0 : (r - 6) * 0.38), w, q.on ? r - 6 : (r - 6) * 0.24); }
    c.globalAlpha = k; const f = c.createLinearGradient(0, y0, 0, y0 + hV); f.addColorStop(0, 'rgba(242,242,242,.28)'); f.addColorStop(1, 'rgba(242,242,242,.02)');
    const y = (v) => y0 + hV * (1 - clamp(v / vmax)), step = Math.max(1, Math.floor(N / (W * 1.5))); c.beginPath(); c.moveTo(X(t0), y0 + hV); for (let i = 0; i < N; i += step) c.lineTo(X(t0 + i / hz), y(D.v[0][i])); c.lineTo(W, y0 + hV); c.closePath(); c.fillStyle = f; c.fill();
    c.beginPath(); for (let i = 0; i < N; i += step) c[i ? 'lineTo' : 'moveTo'](X(t0 + i / hz), y(D.v[0][i])); c.strokeStyle = INK; c.lineWidth = 1.3; c.lineJoin = 'round'; c.stroke(); c.globalAlpha = 1;
  }
  function names(c) {
    const r = rowH(), f = (s) => `600 ${s}px "Archivo Variable", system-ui, sans-serif`; c.textBaseline = 'middle'; c.fillStyle = MUTED; c.font = f(narrow ? 12 : 13);
    for (let k = 1; k <= 4; k++) c.fillText(narrow ? String(k) : words.camera.replace('%', k), 0, (k - 0.5) * r + 0.5); c.fillText(words.short_speed, 0, HH * 0.62 + 10 + (HH * 0.38 - 12) / 2);
  }
  return {
    resize() {
      const b = canvas.getBoundingClientRect(); d = Math.min(devicePixelRatio || 1, 2); if (!b.width) return; W = b.width; HH = b.height; narrow = W < 460; L = narrow ? 46 : 78; canvas.width = Math.round(W * d); canvas.height = Math.round(HH * d);
      layers = [(c) => paint(c, false), (c) => paint(c, true), names].map((f) => { const o = document.createElement('canvas'); o.width = canvas.width; o.height = canvas.height; const c = o.getContext('2d'); c.scale(d, d); f(c); return o; });
    },
    get left() { return L; },
    draw(t) {
      if (!layers) return; const x = clamp(X(t), L, W), px = Math.round(x * d); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, canvas.width, canvas.height); g.drawImage(layers[0], 0, 0); if (px > 0) g.drawImage(layers[1], 0, 0, px, canvas.height, 0, 0, px, canvas.height); g.drawImage(layers[2], 0, 0);
      g.setTransform(d, 0, 0, d, 0, 0); g.fillStyle = INK; g.fillRect(clamp(x, L, W - 1) - 1, 4, 2, HH - 4); g.beginPath(); g.arc(clamp(x, L + 4, W - 5), 5, 5, 0, 7); g.fill();
    },
  };
}
