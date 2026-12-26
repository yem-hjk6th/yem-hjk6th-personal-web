// Width and speed over the whole print; the picture under the time slider.
import { clamp, lerp } from './pack.js';

const GOLD = '#F2C14E', INK = '#F2F2F2', MUTED = '#C8C8C8', BLUE = '#A3C8FF';
const median = (a) => { const b = [...a].sort((x, y) => x - y); return b[b.length >> 1]; };

export function createChart(canvas, { D, H, words }) {
  const g = canvas.getContext('2d'), hz = H.hz, N = D.v[0].length, t0 = H.tPrint, t1 = H.tEnd;
  // half-second steps; a gap stays a gap
  const S = []; for (let t = t0; t < t1; t += 0.5) { const a = Math.round((t - 0.4) * hz), b = Math.min(N, Math.round((t + 0.5) * hz)), w = []; let v = 0; for (let i = a; i < b; i++) { if (D.w[0][i] > 0) w.push(D.w[0][i]); v += D.v[0][i]; } S.push([t, w.length > 3 ? median(w) : 0, v / (b - a)]); }
  let W = 0, HH = 0, layers = null, narrow = false;
  const X = (t) => ((t - t0) / (t1 - t0)) * W, yw = (w) => 20 + HH * 0.36 * (1 - clamp((w - 4.6) / (8.1 - 4.6)));
  function paint(c, bright) {
    const a = bright ? 1 : 0.36, top = 20, hW = HH * 0.36, gap = 18, y0 = top + hW + gap, hV = HH - y0 - 3;
    const yv = (v) => y0 + hV * (1 - clamp(v / 21.5));
    c.lineJoin = 'round'; c.lineCap = 'round'; c.globalAlpha = a;
    c.strokeStyle = GOLD; c.globalAlpha = a * 0.55; c.setLineDash([2, 5]); c.lineWidth = 1; c.beginPath(); c.moveTo(0, yw(H.target)); c.lineTo(W, yw(H.target)); c.stroke(); c.setLineDash([]); c.globalAlpha = a;
    c.lineWidth = 1.8; c.beginPath(); let pen = false; for (const [t, w] of S) { if (!w) { pen = false; continue; } if (pen) c.lineTo(X(t), yw(w)); else c.moveTo(X(t), yw(w)); pen = true; } c.stroke();
    const fill = c.createLinearGradient(0, y0, 0, y0 + hV); fill.addColorStop(0, 'rgba(242,242,242,.30)'); fill.addColorStop(1, 'rgba(242,242,242,.02)');
    c.beginPath(); c.moveTo(0, y0 + hV); for (const [t, , v] of S) c.lineTo(X(t), yv(v)); c.lineTo(W, y0 + hV); c.closePath(); c.fillStyle = fill; c.fill();
    c.strokeStyle = INK; c.lineWidth = 1.4; c.beginPath(); S.forEach(([t, , v], i) => (i ? c.lineTo(X(t), yv(v)) : c.moveTo(X(t), yv(v)))); c.stroke();
    c.globalAlpha = 1;
  }
  function words2(c) {
    const f = (w) => `${w} ${narrow ? 14 : 13}px "Archivo Variable", system-ui, sans-serif`, x = X(H.tLoop);
    c.textBaseline = 'alphabetic'; c.font = f(600); c.fillStyle = MUTED; if (x > 96) c.fillText(words.preset, 0, 12); c.fillStyle = BLUE; c.fillText(words.loop, x + 8, 12);
    c.fillStyle = GOLD; c.fillText(words.target, 0, yw(H.target) + (narrow ? 16 : 15)); // under the dotted line, where the bead was still far too wide and the curve runs above it
    c.textAlign = 'right'; if (narrow) { c.fillStyle = GOLD; c.fillText(words.short_width, W, 30); c.fillStyle = INK; c.fillText(words.short_speed, W, 20 + HH * 0.36 + 20); }
    else { const k = c.measureText(words.short_speed).width; c.fillStyle = INK; c.fillText(words.short_speed, W, 12); c.fillRect(W - k - 20, 7, 14, 1.6); c.fillStyle = GOLD; const k2 = c.measureText(words.short_width).width; c.fillText(words.short_width, W - k - 36, 12); c.fillRect(W - k - k2 - 56, 7, 14, 1.8); }
    c.textAlign = 'left';
    c.strokeStyle = BLUE; c.globalAlpha = 0.7; c.lineWidth = 1; c.beginPath(); c.moveTo(x + 0.5, 2); c.lineTo(x + 0.5, HH); c.stroke(); c.globalAlpha = 1;
  }
  return {
    resize() {
      const b = canvas.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2); if (!b.width) return; W = b.width; HH = b.height; narrow = W < 460;
      canvas.width = Math.round(W * d); canvas.height = Math.round(HH * d);
      layers = [false, true].map((br) => { const o = document.createElement('canvas'); o.width = canvas.width; o.height = canvas.height; const c = o.getContext('2d'); c.scale(d, d); paint(c, br); return o; });
      const o = document.createElement('canvas'); o.width = canvas.width; o.height = canvas.height; const c = o.getContext('2d'); c.scale(d, d); words2(c); layers.push(o); this.d = d;
    },
    draw(t) {
      if (!layers) return; const [dim, br, txt] = layers, x = clamp(X(t), 0, W), px = Math.round(x * this.d);
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, canvas.width, canvas.height); g.drawImage(dim, 0, 0); if (px > 0) g.drawImage(br, 0, 0, px, canvas.height, 0, 0, px, canvas.height);
      g.drawImage(txt, 0, 0); g.setTransform(this.d, 0, 0, this.d, 0, 0); g.fillStyle = INK; g.fillRect(clamp(x, 1, W - 1) - 1, 18, 2, HH - 18); g.beginPath(); g.arc(clamp(x, 5, W - 5), 18, 5, 0, 7); g.fill();
    },
  };
}
export { lerp };
